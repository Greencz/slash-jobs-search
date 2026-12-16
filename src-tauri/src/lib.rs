use rusqlite::Connection;
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;
#[cfg(desktop)]
mod agents;

fn database(app: &AppHandle) -> Result<Connection, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    open_database(&dir)
}
fn open_database(dir: &std::path::Path) -> Result<Connection, String> {
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let db = Connection::open(dir.join("search.db")).map_err(|e| e.to_string())?;
    db.execute_batch("PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS profile(id INTEGER PRIMARY KEY, body TEXT NOT NULL);").map_err(|e|e.to_string())?;
    Ok(db)
}
#[tauri::command]
fn load(app: AppHandle) -> Result<Option<String>, String> {
    read_profile(&database(&app)?)
}
fn read_profile(db: &Connection) -> Result<Option<String>, String> {
    use rusqlite::OptionalExtension;
    db.query_row("SELECT body FROM profile WHERE id=1", [], |row| row.get(0))
        .optional()
        .map_err(|e| e.to_string())
}
#[tauri::command]
fn save(app: AppHandle, body: String) -> Result<(), String> {
    write_profile(&database(&app)?, &body)
}
fn write_profile(db: &Connection, body: &str) -> Result<(), String> {
    db.execute(
        "INSERT OR REPLACE INTO profile(id,body) VALUES(1,?1)",
        [body],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}
#[tauri::command]
async fn export_data(app: AppHandle, body: String) -> Result<(), String> {
    use tauri_plugin_dialog::DialogExt;
    let file = app
        .dialog()
        .file()
        .set_file_name("slash-jobs.json")
        .blocking_save_file()
        .ok_or("Export cancelled")?;
    std::fs::write(file.into_path().map_err(|_| "Select a local folder")?, body)
        .map_err(|e| e.to_string())
}
#[tauri::command]
fn open(app: AppHandle, url: String) -> Result<(), String> {
    let u = reqwest::Url::parse(&url).map_err(|_| "Invalid URL")?;
    if u.scheme() != "https" || !u.username().is_empty() || u.password().is_some() {
        return Err("Use an HTTPS listing".into());
    }
    app.opener()
        .open_url(u.as_str(), None::<&str>)
        .map_err(|e| e.to_string())
}
fn endpoint(kind: &str, board: &str) -> Result<String, String> {
    if kind == "Arbeitnow" {
        return Ok("https://www.arbeitnow.com/api/job-board-api".into());
    }
    if board.is_empty()
        || board.len() > 100
        || !board
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"_-".contains(&c))
    {
        return Err("Enter the employer board slug".into());
    }
    match kind {
        "Greenhouse" => Ok(format!(
            "https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true"
        )),
        "Lever" => Ok(format!(
            "https://api.lever.co/v0/postings/{board}?mode=json"
        )),
        "Lever EU" => Ok(format!(
            "https://api.eu.lever.co/v0/postings/{board}?mode=json"
        )),
        "Ashby" => Ok(format!(
            "https://api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true"
        )),
        _ => Err("Unknown source".into()),
    }
}
#[tauri::command]
async fn fetch_jobs(kind: String, board: String) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .user_agent("SlashJobsSearch/0.1")
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;
    let mut res = client
        .get(endpoint(&kind, &board)?)
        .send()
        .await
        .map_err(|_| "Feed unreachable")?;
    if !res.status().is_success() {
        return Err(format!("Feed returned {}", res.status()));
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(|_| "Read interrupted")? {
        if bytes.len() + chunk.len() > 32_000_000 {
            return Err("Board exceeds 32 MB".into());
        }
        bytes.extend_from_slice(&chunk)
    }
    String::from_utf8(bytes).map_err(|_| "Invalid feed".into())
}
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init());
    #[cfg(desktop)]
    let app = app.invoke_handler(tauri::generate_handler![
        load,
        save,
        open,
        export_data,
        fetch_jobs,
        agents::agent
    ]);
    #[cfg(mobile)]
    let app = app.invoke_handler(tauri::generate_handler![
        load,
        save,
        open,
        export_data,
        fetch_jobs
    ]);
    app.run(tauri::generate_context!())
        .expect("Could not launch Slash Jobs Search")
}
#[test]
fn restrict_boards() {
    assert!(endpoint("Lever", "valid-name").is_ok());
    for x in ["", "https://example.org", "../token", "foo?bar"] {
        assert!(endpoint("Ashby", x).is_err())
    }
    assert!(endpoint("Custom", "test").is_err())
}

#[cfg(all(test, desktop))]
#[test]
fn profile_survives_restart_and_can_be_replaced() {
    let dir = tempfile::tempdir().unwrap();
    let open = || open_database(dir.path()).unwrap();
    assert_eq!(read_profile(&open()).unwrap(), None);
    let sample = r#"{"skills":["Copy editing"],"cutoff":100}"#;
    write_profile(&open(), sample).unwrap();
    assert_eq!(read_profile(&open()).unwrap().as_deref(), Some(sample));
    write_profile(&open(), "{}").unwrap();
    assert_eq!(read_profile(&open()).unwrap().as_deref(), Some("{}"));
    let bytes = std::fs::read(dir.path().join("search.db")).unwrap();
    assert!(!bytes.windows(sample.len()).any(|x| x == sample.as_bytes()));
}
