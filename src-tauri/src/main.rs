// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::Write;
use std::net::TcpStream;

fn try_forward_oauth_callback() -> bool {
    let args: Vec<String> = std::env::args().collect();
    let Some(pos) = args.iter().position(|a| a == "--oauth-callback") else {
        return false;
    };
    let Some(uri) = args.get(pos + 1) else {
        return true;
    };

    let port_file = std::env::temp_dir().join("kiro_mgr_oauth_port.txt");
    if let Ok(port_str) = std::fs::read_to_string(&port_file) {
        if let Ok(port) = port_str.trim().parse::<u16>() {
            if let Ok(mut stream) = TcpStream::connect(("127.0.0.1", port)) {
                let body = uri.as_bytes();
                let req = format!(
                    "POST /callback HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nContent-Type: text/plain\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    port,
                    body.len()
                );
                let _ = stream.write_all(req.as_bytes());
                let _ = stream.write_all(body);
                let _ = stream.flush();
            }
        }
    }
    true
}

fn main() {
    if try_forward_oauth_callback() {
        return;
    }
    kiro_account_manager_lib::run()
}
