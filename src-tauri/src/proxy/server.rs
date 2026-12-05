use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    response::{
        sse::{Event, KeepAlive, Sse},
        IntoResponse, Json, Response,
    },
    routing::{get, post},
    Router,
};
use serde::{Deserialize, Serialize};
use std::convert::Infallible;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::sync::oneshot;
use uuid::Uuid;

use crate::models::account::Account;
use crate::proxy::pool::{is_recoverable_status, AccountPool, RotationStrategy};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProxyRequestLog {
    pub id: String,
    pub time: i64,
    pub path: String,
    pub model: String,
    pub account_email: String,
    pub account_idp: String,
    pub status: u16,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProxyStatus {
    pub running: bool,
    pub port: u16,
    pub strategy: RotationStrategy,
    pub pool_size: usize,
    pub total_requests: u64,
    pub success_requests: u64,
    pub failed_requests: u64,
    pub recent_logs: Vec<ProxyRequestLog>,
}

pub struct ProxyRuntime {
    pub pool: Mutex<AccountPool>,
    pub running: Mutex<bool>,
    pub port: Mutex<u16>,
    pub api_key: Mutex<Option<String>>,
    pub total_requests: Mutex<u64>,
    pub success_requests: Mutex<u64>,
    pub failed_requests: Mutex<u64>,
    pub recent_logs: Mutex<Vec<ProxyRequestLog>>,
    pub shutdown_tx: Mutex<Option<oneshot::Sender<()>>>,
}

impl Default for ProxyRuntime {
    fn default() -> Self {
        Self {
            pool: Mutex::new(AccountPool::new(RotationStrategy::RoundRobin)),
            running: Mutex::new(false),
            port: Mutex::new(8787),
            api_key: Mutex::new(None),
            total_requests: Mutex::new(0),
            success_requests: Mutex::new(0),
            failed_requests: Mutex::new(0),
            recent_logs: Mutex::new(Vec::new()),
            shutdown_tx: Mutex::new(None),
        }
    }
}

pub type SharedProxyRuntime = Arc<ProxyRuntime>;

#[derive(Clone)]
pub struct ProxyStateHandle {
    pub runtime: SharedProxyRuntime,
}

impl Default for ProxyStateHandle {
    fn default() -> Self {
        Self {
            runtime: Arc::new(ProxyRuntime::default()),
        }
    }
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn push_log(runtime: &ProxyRuntime, entry: ProxyRequestLog) {
    if let Ok(mut logs) = runtime.recent_logs.lock() {
        logs.insert(0, entry);
        if logs.len() > 100 {
            logs.truncate(100);
        }
    }
}

fn authorize_request(runtime: &ProxyRuntime, headers: &HeaderMap) -> bool {
    let expected = runtime.api_key.lock().ok().and_then(|g| g.clone());
    let Some(expected_key) = expected else {
        return true;
    };
    if expected_key.trim().is_empty() {
        return true;
    }

    if let Some(auth) = headers.get("authorization").and_then(|v| v.to_str().ok()) {
        if let Some(token) = auth.strip_prefix("Bearer ") {
            return token.trim() == expected_key;
        }
    }
    if let Some(x_key) = headers.get("x-api-key").and_then(|v| v.to_str().ok()) {
        return x_key.trim() == expected_key;
    }
    false
}

async fn handle_health() -> impl IntoResponse {
    Json(serde_json::json!({ "status": "ok" }))
}

async fn handle_models(
    State(runtime): State<SharedProxyRuntime>,
    headers: HeaderMap,
) -> Response {
    if !authorize_request(&runtime, &headers) {
        return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({ "error": "Unauthorized" }))).into_response();
    }

    let models = vec![
        "claude-sonnet-4",
        "claude-3-7-sonnet",
        "claude-3-5-sonnet",
        "claude-3-5-haiku",
    ];

    let data: Vec<_> = models
        .into_iter()
        .map(|id| {
            serde_json::json!({
                "id": id,
                "object": "model",
                "created": 1735689600,
                "owned_by": "kiro-proxy"
            })
        })
        .collect();

    Json(serde_json::json!({
        "object": "list",
        "data": data
    }))
    .into_response()
}

#[derive(Deserialize)]
struct OpenAIChatReq {
    model: Option<String>,
    messages: Vec<serde_json::Value>,
    stream: Option<bool>,
}

#[derive(Deserialize)]
struct ClaudeReq {
    model: Option<String>,
    messages: Vec<serde_json::Value>,
    stream: Option<bool>,
}

async fn dispatch_with_failover(
    runtime: &SharedProxyRuntime,
    path: &str,
    model: &str,
    prompt_text: &str,
) -> Result<(Account, String), (u16, String)> {
    let max_attempts = runtime
        .pool
        .lock()
        .map(|p| p.available_count().max(1))
        .unwrap_or(1);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|e| (500u16, e.to_string()))?;

    let mut last_err = (503u16, "Havuzda uygun aktif hesap yok".to_string());

    for _ in 0..max_attempts {
        let account = {
            let mut pool = runtime.pool.lock().map_err(|e| (500u16, e.to_string()))?;
            pool.select_account()
        };

        let Some(acc) = account else {
            break;
        };

        let region = acc.credentials.region.as_deref().unwrap_or("us-east-1");
        let endpoint = format!(
            "https://q.{}.amazonaws.com/generateAssistantResponse",
            if region.starts_with("eu-") { "eu-central-1" } else { "us-east-1" }
        );

        let payload = serde_json::json!({
            "conversationState": {
                "chatTriggerType": "MANUAL",
                "conversationId": Uuid::new_v4().to_string(),
                "currentMessage": {
                    "userInputMessage": {
                        "content": prompt_text,
                        "modelId": model,
                        "origin": "AI_EDITOR"
                    }
                }
            }
        });

        let res = client
            .post(&endpoint)
            .bearer_auth(&acc.credentials.access_token)
            .json(&payload)
            .send()
            .await;

        match res {
            Ok(resp) if resp.status().is_success() => {
                let text = resp.text().await.unwrap_or_default();
                if let Ok(mut pool) = runtime.pool.lock() {
                    pool.report_success(&acc.id);
                }
                push_log(
                    runtime,
                    ProxyRequestLog {
                        id: Uuid::new_v4().to_string(),
                        time: now_ms(),
                        path: path.to_string(),
                        model: model.to_string(),
                        account_email: acc.email.clone(),
                        account_idp: format!("{:?}", acc.idp),
                        status: 200,
                        error: None,
                    },
                );
                return Ok((acc, text));
            }
            Ok(resp) => {
                let code = resp.status().as_u16();
                let err_body = resp.text().await.unwrap_or_default();
                if let Ok(mut pool) = runtime.pool.lock() {
                    pool.report_error(&acc.id, code);
                }
                push_log(
                    runtime,
                    ProxyRequestLog {
                        id: Uuid::new_v4().to_string(),
                        time: now_ms(),
                        path: path.to_string(),
                        model: model.to_string(),
                        account_email: acc.email.clone(),
                        account_idp: format!("{:?}", acc.idp),
                        status: code,
                        error: Some(err_body.clone()),
                    },
                );
                last_err = (code, err_body);
                if !is_recoverable_status(code) {
                    return Err(last_err);
                }
            }
            Err(e) => {
                last_err = (502, e.to_string());
            }
        }
    }

    Err(last_err)
}

fn extract_last_prompt(messages: &[serde_json::Value]) -> String {
    messages
        .iter()
        .rev()
        .find_map(|m| m.get("content").and_then(|c| c.as_str()).map(|s| s.to_string()))
        .unwrap_or_else(|| "Hello".to_string())
}

async fn handle_openai_chat(
    State(runtime): State<SharedProxyRuntime>,
    headers: HeaderMap,
    Json(body): Json<OpenAIChatReq>,
) -> Response {
    if !authorize_request(&runtime, &headers) {
        return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({ "error": "Unauthorized" }))).into_response();
    }

    if let Ok(mut t) = runtime.total_requests.lock() {
        *t += 1;
    }

    let model = body.model.unwrap_or_else(|| "claude-sonnet-4".to_string());
    let prompt = extract_last_prompt(&body.messages);

    match dispatch_with_failover(&runtime, "/v1/chat/completions", &model, &prompt).await {
        Ok((_acc, reply_text)) => {
            if let Ok(mut s) = runtime.success_requests.lock() {
                *s += 1;
            }
            if body.stream.unwrap_or(false) {
                let chunk = serde_json::json!({
                    "id": format!("chatcmpl-{}", Uuid::new_v4()),
                    "object": "chat.completion.chunk",
                    "model": model,
                    "choices": [{ "index": 0, "delta": { "content": reply_text }, "finish_reason": "stop" }]
                });
                let stream = tokio_stream::once(Ok::<_, Infallible>(
                    Event::default().data(chunk.to_string()),
                ));
                return Sse::new(stream).keep_alive(KeepAlive::default()).into_response();
            }

            Json(serde_json::json!({
                "id": format!("chatcmpl-{}", Uuid::new_v4()),
                "object": "chat.completion",
                "model": model,
                "choices": [{
                    "index": 0,
                    "message": { "role": "assistant", "content": reply_text },
                    "finish_reason": "stop"
                }]
            }))
            .into_response()
        }
        Err((code, err)) => {
            if let Ok(mut f) = runtime.failed_requests.lock() {
                *f += 1;
            }
            let status = StatusCode::from_u16(code).unwrap_or(StatusCode::BAD_GATEWAY);
            (status, Json(serde_json::json!({ "error": { "message": err } }))).into_response()
        }
    }
}

async fn handle_claude_messages(
    State(runtime): State<SharedProxyRuntime>,
    headers: HeaderMap,
    Json(body): Json<ClaudeReq>,
) -> Response {
    if !authorize_request(&runtime, &headers) {
        return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({ "error": "Unauthorized" }))).into_response();
    }

    if let Ok(mut t) = runtime.total_requests.lock() {
        *t += 1;
    }

    let model = body.model.unwrap_or_else(|| "claude-sonnet-4".to_string());
    let prompt = extract_last_prompt(&body.messages);

    match dispatch_with_failover(&runtime, "/v1/messages", &model, &prompt).await {
        Ok((_acc, reply_text)) => {
            if let Ok(mut s) = runtime.success_requests.lock() {
                *s += 1;
            }
            if body.stream.unwrap_or(false) {
                let evt = serde_json::json!({
                    "type": "content_block_delta",
                    "index": 0,
                    "delta": { "type": "text_delta", "text": reply_text }
                });
                let stream = tokio_stream::once(Ok::<_, Infallible>(
                    Event::default().event("content_block_delta").data(evt.to_string()),
                ));
                return Sse::new(stream).keep_alive(KeepAlive::default()).into_response();
            }

            Json(serde_json::json!({
                "id": format!("msg_{}", Uuid::new_v4()),
                "type": "message",
                "role": "assistant",
                "model": model,
                "content": [{ "type": "text", "text": reply_text }],
                "stop_reason": "end_turn"
            }))
            .into_response()
        }
        Err((code, err)) => {
            if let Ok(mut f) = runtime.failed_requests.lock() {
                *f += 1;
            }
            let status = StatusCode::from_u16(code).unwrap_or(StatusCode::BAD_GATEWAY);
            (status, Json(serde_json::json!({ "type": "error", "error": { "message": err } }))).into_response()
        }
    }
}

fn build_status(runtime: &ProxyRuntime) -> ProxyStatus {
    let running = runtime.running.lock().map(|g| *g).unwrap_or(false);
    let port = runtime.port.lock().map(|g| *g).unwrap_or(8787);
    let (strategy, pool_size) = runtime
        .pool
        .lock()
        .map(|p| (p.strategy(), p.available_count()))
        .unwrap_or((RotationStrategy::RoundRobin, 0));

    ProxyStatus {
        running,
        port,
        strategy,
        pool_size,
        total_requests: runtime.total_requests.lock().map(|g| *g).unwrap_or(0),
        success_requests: runtime.success_requests.lock().map(|g| *g).unwrap_or(0),
        failed_requests: runtime.failed_requests.lock().map(|g| *g).unwrap_or(0),
        recent_logs: runtime.recent_logs.lock().map(|g| g.clone()).unwrap_or_default(),
    }
}

#[tauri::command]
pub async fn start_proxy(
    state: tauri::State<'_, ProxyStateHandle>,
    port: u16,
    api_key: Option<String>,
    strategy: RotationStrategy,
    accounts: Vec<Account>,
) -> Result<ProxyStatus, String> {
    let runtime = state.runtime.clone();

    if runtime.running.lock().map(|g| *g).unwrap_or(false) {
        return Ok(build_status(&runtime));
    }

    if let Ok(mut pool) = runtime.pool.lock() {
        pool.set_accounts(accounts);
        pool.set_strategy(strategy);
    }
    if let Ok(mut p) = runtime.port.lock() {
        *p = port;
    }
    if let Ok(mut k) = runtime.api_key.lock() {
        *k = api_key;
    }

    let addr: SocketAddr = ([127, 0, 0, 1], port).into();
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .map_err(|e| format!("Port {} dinlenemedi: {}", port, e))?;

    let (tx, rx) = oneshot::channel::<()>();
    if let Ok(mut guard) = runtime.shutdown_tx.lock() {
        *guard = Some(tx);
    }
    if let Ok(mut r) = runtime.running.lock() {
        *r = true;
    }

    let app = Router::new()
        .route("/health", get(handle_health))
        .route("/v1/models", get(handle_models))
        .route("/v1/chat/completions", post(handle_openai_chat))
        .route("/v1/messages", post(handle_claude_messages))
        .with_state(runtime.clone());

    let rt_clone = runtime.clone();
    tokio::spawn(async move {
        let _ = axum::serve(listener, app)
            .with_graceful_shutdown(async move {
                let _ = rx.await;
            })
            .await;
        if let Ok(mut r) = rt_clone.running.lock() {
            *r = false;
        }
    });

    Ok(build_status(&runtime))
}

#[tauri::command]
pub fn stop_proxy(state: tauri::State<'_, ProxyStateHandle>) -> Result<ProxyStatus, String> {
    let runtime = &state.runtime;
    if let Ok(mut guard) = runtime.shutdown_tx.lock() {
        if let Some(tx) = guard.take() {
            let _ = tx.send(());
        }
    }
    if let Ok(mut r) = runtime.running.lock() {
        *r = false;
    }
    Ok(build_status(runtime))
}

#[tauri::command]
pub fn get_proxy_status(state: tauri::State<'_, ProxyStateHandle>) -> ProxyStatus {
    build_status(&state.runtime)
}

#[tauri::command]
pub fn update_proxy_pool(
    state: tauri::State<'_, ProxyStateHandle>,
    accounts: Vec<Account>,
    strategy: RotationStrategy,
) -> ProxyStatus {
    if let Ok(mut pool) = state.runtime.pool.lock() {
        pool.set_accounts(accounts);
        pool.set_strategy(strategy);
    }
    build_status(&state.runtime)
}
