//! Zip Notes' own part: the terms, and what Zip's intro needs from the app.
//!
//! Until the current terms are agreed to, `gate` refuses every command except the few the
//! intro uses, so nothing can record, import, download or send anything before that.

use std::sync::atomic::{AtomicBool, Ordering};

use serde_json::{json, Value};
use tauri::{ipc::Invoke, AppHandle, Runtime, State, Wry};
use tauri_plugin_store::StoreExt;

use crate::database::repositories::setting::SettingsRepository;
use crate::state::AppState;

const STORE: &str = "zip-notes.json";
const TERMS: &str = include_str!("../../public/legal/terms.md");
const DEFAULT_MODEL: &str = "anthropic/claude-haiku-5.5";
const BEFORE_TERMS: &[&str] = &["zip_state", "zip_agree", "zip_at", "open_external_url", "get_onboarding_status"];

static AGREED: AtomicBool = AtomicBool::new(false);

/// The version line in terms.md. A new version means everyone is asked again.
pub fn terms_version() -> &'static str {
    TERMS.lines().find_map(|line| line.strip_prefix("Version ")).map(str::trim).unwrap_or("unknown")
}

fn allowed(command: &str, agreed: bool) -> bool {
    agreed || BEFORE_TERMS.contains(&command)
}

pub fn agreed() -> bool {
    AGREED.load(Ordering::Acquire)
}

/// Every command from the window passes through here.
pub fn gate(handler: impl Fn(Invoke<Wry>) -> bool + Send + Sync + 'static) -> impl Fn(Invoke<Wry>) -> bool + Send + Sync + 'static {
    move |invoke| {
        if allowed(invoke.message.command(), agreed()) {
            return handler(invoke);
        }
        invoke.resolver.reject("Agree to the Zip Notes terms first.");
        true
    }
}

fn read<R: Runtime>(app: &AppHandle<R>, key: &str) -> Option<Value> {
    app.store(STORE).ok()?.get(key)
}

fn write<R: Runtime>(app: &AppHandle<R>, key: &str, value: Value) -> Result<(), String> {
    let store = app.store(STORE).map_err(|e| e.to_string())?;
    store.set(key, value);
    store.save().map_err(|e| e.to_string())
}

pub fn load<R: Runtime>(app: &AppHandle<R>) {
    let current = read(app, "agreed").is_some_and(|v| v["version"] == terms_version());
    AGREED.store(current, Ordering::Release);
}

// ---- Mac permissions

/// macOS keeps answering "not asked yet" to a running app even after the person said yes, so the
/// answer that came back from the question itself is remembered here until the app closes.
#[cfg(target_os = "macos")]
mod permission {
    use cidre::{av, blocks::SendBlock, cf};
    use std::ffi::{c_char, c_int, c_void};
    use std::sync::atomic::{AtomicU8, Ordering};
    use std::sync::mpsc;
    use std::time::Duration;

    #[derive(Clone, Copy, PartialEq)]
    pub enum What { Mic, Audio }

    static MIC: AtomicU8 = AtomicU8::new(0);
    static AUDIO: AtomicU8 = AtomicU8::new(0);
    const YES: u8 = 1;
    const NO: u8 = 2;

    impl What {
        fn answer(self) -> &'static AtomicU8 { if self == What::Mic { &MIC } else { &AUDIO } }
        fn service(self) -> &'static cf::String {
            if self == What::Mic { cf::str!(c"kTCCServiceMicrophone") } else { cf::str!(c"kTCCServiceAudioCapture") }
        }
    }

    /// macOS has no public way to ask about "System Audio Recording", so this uses the system library
    /// behind the switch in System Settings. If it ever goes away, nothing breaks: the Mac then asks
    /// at the first recording instead.
    fn tcc(name: &std::ffi::CStr) -> Option<*mut c_void> {
        extern "C" {
            fn dlopen(path: *const c_char, mode: c_int) -> *mut c_void;
            fn dlsym(handle: *mut c_void, name: *const c_char) -> *mut c_void;
        }
        // SAFETY: plain lookups, and the library is never closed.
        unsafe {
            let library = dlopen(c"/System/Library/PrivateFrameworks/TCC.framework/TCC".as_ptr(), 1);
            if library.is_null() { return None; }
            let found = dlsym(library, name.as_ptr());
            (!found.is_null()).then_some(found)
        }
    }

    fn mac_says(what: What) -> &'static str {
        if what == What::Mic {
            return match av::CaptureDevice::authorization_status_for_media_type(av::MediaType::audio()) {
                Ok(av::AuthorizationStatus::Authorized) => "on",
                Ok(av::AuthorizationStatus::NotDetermined) => "ask",
                _ => "off",
            };
        }
        type Preflight = unsafe extern "C" fn(service: *const c_void, options: *const c_void) -> c_int;
        let Some(check) = tcc(c"TCCAccessPreflight") else { return "ask" };
        // SAFETY: the signature is the system's.
        match unsafe { std::mem::transmute::<*mut c_void, Preflight>(check)(what.service() as *const _ as *const c_void, std::ptr::null()) } {
            0 => "on",
            1 => "off",
            _ => "ask",
        }
    }

    pub fn status(what: What) -> &'static str {
        match (mac_says(what), what.answer().load(Ordering::Relaxed)) {
            ("on", _) | (_, YES) => "on",
            ("off", _) | (_, NO) => "off",
            _ => "ask",
        }
    }

    /// Shows the Mac's own question and waits for the answer. Once it has been answered, the Mac
    /// replies right away without asking again. Run it off the main thread.
    pub fn request(what: What) -> Result<bool, String> {
        let (tell, answer) = mpsc::channel::<bool>();
        if what == What::Mic {
            let mut block = SendBlock::<fn(bool)>::new1(move |yes: bool| { let _ = tell.send(yes); });
            av::CaptureDevice::request_access_for_media_type_ch(av::MediaType::audio(), &mut block)
                .map_err(|_| "Your Mac could not ask about the microphone.".to_string())?;
        } else {
            type Request = unsafe extern "C" fn(service: *const c_void, options: *const c_void, answer: *const c_void);
            let ask = tcc(c"TCCAccessRequest").ok_or("Your Mac will ask at your first recording.")?;
            let block = SendBlock::<fn(u8)>::new1(move |yes: u8| { let _ = tell.send(yes != 0); });
            // SAFETY: the signature is the system's, and it copies the block before returning.
            unsafe { std::mem::transmute::<*mut c_void, Request>(ask)(what.service() as *const _ as *const c_void, std::ptr::null(), &*block as *const _ as *const c_void) };
        }
        let yes = answer.recv_timeout(Duration::from_secs(180)).map_err(|_| "Your Mac did not answer. Try again.".to_string())?;
        what.answer().store(if yes { YES } else { NO }, Ordering::Relaxed);
        log::info!("Permission for {}: {}", if what == What::Mic { "microphone" } else { "system audio" }, if yes { "yes" } else { "no" });
        Ok(yes)
    }
}

/// Asks for System Audio Recording and waits for the answer.
#[cfg(target_os = "macos")]
pub fn request_system_audio() -> Result<bool, String> { permission::request(permission::What::Audio) }

#[cfg(target_os = "macos")]
fn mic_status() -> &'static str { permission::status(permission::What::Mic) }
#[cfg(target_os = "macos")]
fn audio_status() -> &'static str { permission::status(permission::What::Audio) }
#[cfg(not(target_os = "macos"))]
fn mic_status() -> &'static str { "on" }
#[cfg(not(target_os = "macos"))]
fn audio_status() -> &'static str { "on" }

// ---- what the intro can ask for

/// Never includes the key itself, only whether one is saved.
#[tauri::command]
pub async fn zip_state<R: Runtime>(app: AppHandle<R>, state: State<'_, AppState>) -> Result<Value, String> {
    let pool = state.db_manager.pool();
    let config = SettingsRepository::get_model_config(pool).await.map_err(|e| e.to_string())?;
    let key = SettingsRepository::get_api_key(pool, "openrouter").await.map_err(|e| e.to_string())?;
    let (provider, model) = config.map(|c| (c.provider, c.model)).unwrap_or_default();
    Ok(json!({
        "agreed": agreed(),
        "version": terms_version(),
        "at": read(&app, "at"),
        "key": key.is_some_and(|k| !k.trim().is_empty()),
        "provider": provider,
        "model": model,
        "mic": mic_status(),
        "audio": audio_status(),
    }))
}

#[tauri::command]
pub async fn zip_agree<R: Runtime>(app: AppHandle<R>, version: String) -> Result<(), String> {
    if version != terms_version() {
        return Err("Those are not the current terms.".into());
    }
    write(&app, "agreed", json!({ "version": version, "when": chrono::Utc::now().to_rfc3339() }))?;
    AGREED.store(true, Ordering::Release);
    Ok(())
}

#[tauri::command]
pub async fn zip_at<R: Runtime>(app: AppHandle<R>, step: String) -> Result<(), String> {
    write(&app, "at", json!(step))
}

async fn openrouter(path: &str, key: Option<&str>) -> Result<reqwest::Response, String> {
    let client = reqwest::Client::builder().timeout(std::time::Duration::from_secs(20)).build().map_err(|e| e.to_string())?;
    let request = client.get(format!("https://openrouter.ai/api/v1/{path}"));
    let request = match key { Some(key) => request.bearer_auth(key), None => request };
    request.send().await.map_err(|_| "Couldn't reach OpenRouter. Check your internet.".to_string())
}

/// Checks the key with OpenRouter, then saves it and switches summaries to OpenRouter.
#[tauri::command]
pub async fn zip_save_key(state: State<'_, AppState>, key: String) -> Result<(), String> {
    let key = key.trim();
    if !key.starts_with("sk-or-") || !key.chars().all(|c| c.is_ascii_graphic()) {
        return Err("That doesn't look like an OpenRouter key. It starts with sk-or-.".into());
    }
    let reply = openrouter("key", Some(key)).await?;
    match reply.status().as_u16() {
        200..=299 => {}
        401 | 403 => return Err("OpenRouter says that key doesn't work. Copy it again.".into()),
        other => return Err(format!("OpenRouter had a problem ({other}). Try again.")),
    }
    let pool = state.db_manager.pool();
    SettingsRepository::save_api_key(pool, "openrouter", key).await.map_err(|e| e.to_string())?;
    let kept = SettingsRepository::get_model_config(pool).await.map_err(|e| e.to_string())?
        .filter(|c| c.provider == "openrouter" && !c.model.is_empty()).map(|c| c.model);
    use_model(&state, "openrouter", kept.as_deref().unwrap_or(DEFAULT_MODEL)).await
}

async fn use_model(state: &State<'_, AppState>, provider: &str, model: &str) -> Result<(), String> {
    SettingsRepository::save_model_config(state.db_manager.pool(), provider, model, "large-v3", None).await.map_err(|e| e.to_string())
}

/// OpenRouter's own list, untouched, for the model picker.
#[tauri::command]
pub async fn zip_models() -> Result<String, String> {
    let reply = openrouter("models", None).await?.error_for_status().map_err(|_| "Couldn't get the list.".to_string())?;
    reply.text().await.map_err(|_| "Couldn't get the list.".to_string())
}

#[tauri::command]
pub async fn zip_model(state: State<'_, AppState>, provider: String, model: String) -> Result<(), String> {
    let model = if provider == "openrouter" && model.is_empty() { DEFAULT_MODEL.to_string() } else { model };
    if !matches!(provider.as_str(), "openrouter" | "builtin-ai") || model.is_empty() {
        return Err("Pick a model from the list.".into());
    }
    use_model(&state, &provider, &model).await
}

/// Shows the Mac's question the first time. After a "no", only System Settings can change it.
#[tauri::command]
pub async fn zip_allow(what: String) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        use permission::What;
        let (which, pane) = match what.as_str() {
            "mic" => (What::Mic, "Privacy_Microphone"),
            "audio" => (What::Audio, "Privacy_AudioCapture"),
            _ => return Err("Unknown permission.".into()),
        };
        let was_off = permission::status(which) == "off";
        // After a no, the Mac answers without asking again, so this also notices a switch flipped in System Settings.
        let yes = tokio::task::spawn_blocking(move || permission::request(which)).await.map_err(|e| e.to_string())??;
        if was_off && !yes {
            return crate::utils::open_system_settings(pane.to_string()).await;
        }
    }
    #[cfg(not(target_os = "macos"))]
    let _ = what;
    Ok(())
}

#[tauri::command]
pub async fn zip_finish<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    let mut status = crate::onboarding::load_onboarding_status(&app).await.map_err(|e| e.to_string())?;
    status.completed = true;
    crate::onboarding::save_onboarding_status(&app, &status).await.map_err(|e| e.to_string())?;
    write(&app, "at", Value::Null)?;
    crate::tray::update_tray_menu(&app);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn terms_have_a_version() {
        assert!(terms_version().starts_with("20"), "terms.md needs a line like: Version 2026-12-28.1");
        assert!(include_str!("../../public/legal/privacy.md").contains(&format!("Version {}", terms_version())));
    }

    #[test]
    fn nothing_but_the_intro_works_before_the_terms() {
        for command in ["start_recording", "start_recording_with_devices_and_meeting", "start_import_audio_command", "api_process_transcript",
            "parakeet_download_model", "builtin_ai_download_model", "zip_save_key", "zip_model", "zip_models", "zip_allow", "zip_finish", "api_get_api_key", "trigger_microphone_permission"] {
            assert!(!allowed(command, false), "{command} must wait for the terms");
            assert!(allowed(command, true));
        }
        for command in BEFORE_TERMS {
            assert!(allowed(command, false));
        }
    }

    /// The real thing, with the real models (about 1.9 GB, kept in ZIP_TEST_DIR):
    /// ZIP_TEST_DIR=/folder TEST_AUDIO_PATH=/talk.mp4 cargo test --release --lib hears_and_sums_up -- --ignored --nocapture
    #[tokio::test]
    #[ignore]
    async fn hears_and_sums_up() {
        let dir = std::path::PathBuf::from(std::env::var("ZIP_TEST_DIR").expect("set ZIP_TEST_DIR"));
        let sound = std::env::var("TEST_AUDIO_PATH").expect("set TEST_AUDIO_PATH");
        let ears = "parakeet-tdt-0.6b-v3-int8";
        let engine = crate::parakeet_engine::ParakeetEngine::new_with_models_dir(Some(dir.join("models"))).unwrap();
        engine.discover_models().await.unwrap();
        if engine.load_model(ears).await.is_err() {
            engine.download_model(ears, None).await.unwrap();
            engine.discover_models().await.unwrap();
            engine.load_model(ears).await.unwrap();
        }
        let samples = crate::audio::decoder::decode_audio_file(std::path::Path::new(&sound)).unwrap().to_whisper_format();
        let started = std::time::Instant::now();
        let words = engine.transcribe_audio(samples).await.unwrap();
        println!("HEARD in {:?}: {words}", started.elapsed());
        assert!(words.to_lowercase().contains("quote"));
        engine.unload_model().await;

        let started = std::time::Instant::now();
        let summary = crate::summary::summary_engine::client::generate_with_builtin(
            &dir, "qwen3.5:2b", "You write short meeting notes. List the to-dos with who and when.", &words, None).await.unwrap();
        println!("SUMMARY in {:?}: {summary}", started.elapsed());
        assert!(!summary.trim().is_empty());
        let _ = crate::summary::summary_engine::client::force_shutdown_sidecar().await;
    }
}
