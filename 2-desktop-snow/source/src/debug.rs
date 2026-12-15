//! Optional localhost control socket (`--debug <port>`) used for automated verification.
//! It is only started when the flag is passed.

use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::sync::mpsc::{self, Receiver, Sender};
use std::thread;
use std::time::Duration;

pub type DebugRequest = (String, Sender<String>);

pub fn start_debug_server(port: u16) -> Option<Receiver<DebugRequest>> {
    let listener = TcpListener::bind(("127.0.0.1", port)).ok()?;
    let (tx, rx) = mpsc::channel::<DebugRequest>();
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let tx = tx.clone();
            thread::spawn(move || {
                let _ = stream.set_read_timeout(Some(Duration::from_secs(30)));
                let Ok(reader_stream) = stream.try_clone() else { return };
                let mut writer = stream;
                let reader = BufReader::new(reader_stream);
                for line in reader.lines() {
                    let Ok(line) = line else { break };
                    let cmd = line.trim().to_string();
                    if cmd.is_empty() {
                        continue;
                    }
                    let (rtx, rrx) = mpsc::channel::<String>();
                    if tx.send((cmd.clone(), rtx)).is_err() {
                        break;
                    }
                    let resp = match rrx.recv_timeout(Duration::from_secs(4)) {
                        Ok(r) => r,
                        Err(_) => "ERR timeout".to_string(),
                    };
                    if writeln!(writer, "{}", resp).is_err() {
                        break;
                    }
                    let _ = writer.flush();
                    if cmd.eq_ignore_ascii_case("QUIT") {
                        break;
                    }
                }
            });
        }
    });
    Some(rx)
}
