use std::{
    fs,
    io::Write,
    net::{SocketAddr, TcpListener, TcpStream},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::Mutex,
    thread,
    time::Duration,
};

use tauri::{Manager, RunEvent, WebviewUrl, WebviewWindowBuilder, WindowEvent};

struct ServerChild(Mutex<Option<Child>>);

fn free_port() -> std::io::Result<u16> {
    let listener = TcpListener::bind("127.0.0.1:0")?;
    let port = listener.local_addr()?.port();
    drop(listener);
    Ok(port)
}

fn ensure_config(config_dir: &Path, documents: &Path) -> std::io::Result<PathBuf> {
    fs::create_dir_all(config_dir)?;
    let path = config_dir.join("hearth.config.json");
    if !path.exists() {
        let data_dir = documents.join("Hearth");
        fs::create_dir_all(&data_dir)?;
        let body = serde_json::json!({
            "dataDir": data_dir.to_string_lossy(),
            "siteDir": ""
        });
        fs::write(&path, serde_json::to_vec_pretty(&body)?)?;
    }
    Ok(path)
}

fn sidecar_path() -> std::io::Result<PathBuf> {
    if let Ok(explicit) = std::env::var("HEARTH_NODE") {
        if !explicit.is_empty() {
            return Ok(PathBuf::from(explicit));
        }
    }
    let exe = std::env::current_exe()?;
    let dir = exe.parent().unwrap_or(Path::new("."));
    let name = if cfg!(windows) { "hearth-node.exe" } else { "hearth-node" };
    Ok(dir.join(name))
}

fn wait_for_server(port: u16, child: &mut Child) -> bool {
    let address = SocketAddr::from(([127, 0, 0, 1], port));
    for _ in 0..160 {
        if let Ok(Some(_)) = child.try_wait() {
            return false;
        }
        if TcpStream::connect_timeout(&address, Duration::from_millis(200)).is_ok() {
            return true;
        }
        thread::sleep(Duration::from_millis(250));
    }
    false
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
            }
        }))
        .manage(ServerChild(Mutex::new(None)))
        .setup(|app| {
            let menu = tauri::menu::Menu::default(app.handle())?;
            app.set_menu(menu)?;

            let resource_dir = app.path().resource_dir()?;
            let runtime_dir = resource_dir.join("runtime");
            let config_dir = app.path().app_config_dir()?;
            let documents = app.path().document_dir()?;
            let config_path = ensure_config(&config_dir, &documents)?;

            let log_path = config_dir.join("hearth.log");
            let mut log = fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(&log_path)?;
            let _ = writeln!(log, "\n--- Hearth app launched ---");

            let port = free_port()?;
            let node = sidecar_path()?;
            let server_js = runtime_dir.join("server").join("index.js");

            let mut command = Command::new(&node);
            command
                .arg("--disable-warning=ExperimentalWarning")
                .arg(&server_js)
                .current_dir(&runtime_dir)
                .env("HEARTH_PORT", port.to_string())
                .env("HEARTH_DIST", runtime_dir.join("dist"))
                .env("HEARTH_CONFIG_PATH", &config_path)
                .env("HEARTH_PACKAGED", "1")
                .env("HEARTH_PARENT_PID", std::process::id().to_string())
                .stdout(Stdio::from(log.try_clone()?))
                .stderr(Stdio::from(log));

            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
            }

            let mut child = command.spawn()?;
            if !wait_for_server(port, &mut child) {
                let _ = child.kill();
                return Err(format!(
                    "The local server did not start. See {}",
                    log_path.display()
                )
                .into());
            }

            *app.state::<ServerChild>().0.lock().unwrap() = Some(child);

            let url = format!("http://127.0.0.1:{}/", port);
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url.parse()?))
                .title("Hearth")
                .inner_size(1440.0, 900.0)
                .min_inner_size(900.0, 620.0)
                .on_page_load(|window, payload| {
                    if let Ok(dir) = window.app_handle().path().app_config_dir() {
                        if let Ok(mut file) = fs::OpenOptions::new()
                            .create(true)
                            .append(true)
                            .open(dir.join("hearth.log"))
                        {
                            let _ = writeln!(file, "[webview] {:?} {}", payload.event(), payload.url());
                        }
                    }
                })
                .build()?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { .. } = event {
                window.app_handle().exit(0);
            }
        })
        .build(tauri::generate_context!())
        .expect("error while running Hearth")
        .run(|app_handle, event| {
            if matches!(event, RunEvent::Exit | RunEvent::ExitRequested { .. }) {
                if let Some(mut child) = app_handle.state::<ServerChild>().0.lock().unwrap().take() {
                    let _ = child.kill();
                    let _ = child.wait();
                }
            }
        });
}
