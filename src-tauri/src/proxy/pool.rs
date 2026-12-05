use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};

use crate::models::account::{Account, AccountStatus};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum RotationStrategy {
    RoundRobin,
    Sticky,
}

impl Default for RotationStrategy {
    fn default() -> Self {
        Self::RoundRobin
    }
}

#[derive(Debug, Clone)]
struct CooldownEntry {
    until_ms: i64,
    error_count: u32,
}

#[derive(Debug, Default)]
pub struct AccountPool {
    accounts: Vec<Account>,
    cooldowns: HashMap<String, CooldownEntry>,
    strategy: RotationStrategy,
    rr_index: usize,
    sticky_index: usize,
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn is_recoverable_status(status: u16) -> bool {
    matches!(status, 402 | 403 | 429)
}

impl AccountPool {
    pub fn new(strategy: RotationStrategy) -> Self {
        Self {
            accounts: Vec::new(),
            cooldowns: HashMap::new(),
            strategy,
            rr_index: 0,
            sticky_index: 0,
        }
    }

    pub fn set_accounts(&mut self, accounts: Vec<Account>) {
        self.accounts = accounts;
        if self.rr_index >= self.accounts.len() {
            self.rr_index = 0;
        }
        if self.sticky_index >= self.accounts.len() {
            self.sticky_index = 0;
        }
    }

    pub fn set_strategy(&mut self, strategy: RotationStrategy) {
        self.strategy = strategy;
    }

    pub fn strategy(&self) -> RotationStrategy {
        self.strategy
    }

    pub fn available_count(&self) -> usize {
        let now = now_ms();
        self.accounts
            .iter()
            .filter(|a| self.is_eligible(a, now))
            .count()
    }

    fn is_eligible(&self, acc: &Account, now: i64) -> bool {
        if matches!(acc.status, AccountStatus::Banned | AccountStatus::Exhausted) {
            return false;
        }
        if acc.credentials.access_token.is_empty() {
            return false;
        }
        if let Some(cd) = self.cooldowns.get(&acc.id) {
            if cd.until_ms > now {
                return false;
            }
        }
        true
    }

    pub fn select_account(&mut self) -> Option<Account> {
        let len = self.accounts.len();
        if len == 0 {
            return None;
        }
        let now = now_ms();

        match self.strategy {
            RotationStrategy::Sticky => {
                for offset in 0..len {
                    let idx = (self.sticky_index + offset) % len;
                    if self.is_eligible(&self.accounts[idx], now) {
                        self.sticky_index = idx;
                        return Some(self.accounts[idx].clone());
                    }
                }
                None
            }
            RotationStrategy::RoundRobin => {
                for offset in 0..len {
                    let idx = (self.rr_index + offset) % len;
                    if self.is_eligible(&self.accounts[idx], now) {
                        self.rr_index = (idx + 1) % len;
                        return Some(self.accounts[idx].clone());
                    }
                }
                None
            }
        }
    }

    pub fn report_success(&mut self, account_id: &str) {
        self.cooldowns.remove(account_id);
    }

    /// 402/403/429 hatalarında circuit breaker ile üstel geri çekilme uygular.
    pub fn report_error(&mut self, account_id: &str, status_code: u16) {
        if !is_recoverable_status(status_code) {
            return;
        }
        let prev = self
            .cooldowns
            .get(account_id)
            .map(|c| c.error_count)
            .unwrap_or(0);
        let next_count = prev + 1;
        // 60s * 2^(n-1), en fazla 1 saat
        let backoff_ms = (60_000i64.saturating_mul(1i64 << (next_count - 1).min(6))).min(3_600_000);
        self.cooldowns.insert(
            account_id.to_string(),
            CooldownEntry {
                until_ms: now_ms() + backoff_ms,
                error_count: next_count,
            },
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::account::{AccountCredentials, IdpType};

    fn dummy_account(id: &str, email: &str, idp: IdpType) -> Account {
        Account {
            id: id.to_string(),
            email: email.to_string(),
            idp: idp.clone(),
            user_id: None,
            status: AccountStatus::Active,
            credentials: AccountCredentials {
                access_token: format!("tok-{}", id),
                refresh_token: "rt".to_string(),
                expires_at: i64::MAX,
                client_id: None,
                client_secret: None,
                region: Some("us-east-1".to_string()),
                start_url: None,
                auth_method: "social".to_string(),
                provider: idp,
                profile_arn: None,
            },
            usage: None,
            subscription: None,
            machine_id: None,
            group_id: None,
            tags: vec![],
            last_error: None,
            created_at: 0,
            updated_at: 0,
        }
    }

    #[test]
    fn round_robin_and_failover_work() {
        let mut pool = AccountPool::new(RotationStrategy::RoundRobin);
        pool.set_accounts(vec![
            dummy_account("1", "a@gmail.com", IdpType::Google),
            dummy_account("2", "a@gmail.com", IdpType::BuilderId),
            dummy_account("3", "a@gmail.com", IdpType::Github),
        ]);

        assert_eq!(pool.select_account().unwrap().id, "1");
        assert_eq!(pool.select_account().unwrap().id, "2");
        pool.report_error("3", 429);
        // 3 cooldown'a girdiği için 1'e döner
        assert_eq!(pool.select_account().unwrap().id, "1");
    }

    #[test]
    fn sticky_stays_until_error() {
        let mut pool = AccountPool::new(RotationStrategy::Sticky);
        pool.set_accounts(vec![
            dummy_account("1", "a@gmail.com", IdpType::Google),
            dummy_account("2", "a@gmail.com", IdpType::Github),
        ]);

        assert_eq!(pool.select_account().unwrap().id, "1");
        assert_eq!(pool.select_account().unwrap().id, "1");
        pool.report_error("1", 402);
        assert_eq!(pool.select_account().unwrap().id, "2");
    }
}
