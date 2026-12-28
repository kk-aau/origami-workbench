pub mod backend;
pub mod process_tree;

#[cfg(feature = "desktop")]
pub mod desktop;
#[cfg(feature = "desktop")]
mod desktop_export;

use std::path::PathBuf;

/// The migration has its own data tree, never the existing Electron profile.
pub fn project_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent().unwrap().to_path_buf()
}

fn packaged_resources(executable: &std::path::Path, development_root: &std::path::Path) -> Option<PathBuf> {
    let resources = executable.parent()?.join("resources");
    if resources.join("runtime-layout.json").is_file() || !executable.starts_with(development_root.join("src-tauri/target")) {
        Some(resources)
    } else {
        None
    }
}

fn resources_root() -> Option<PathBuf> {
    std::env::current_exe().ok().and_then(|exe| packaged_resources(&exe, &project_root()))
}

// Both a local release build and a debug host can serve a separate UI tree.
// Only a packaged host serving its own resources belongs to the public channel.
fn public_build(debug: bool, resources: Option<&std::path::Path>, dist: Option<&std::path::Path>) -> bool {
    if debug { return false; }
    let Some(dir) = resources else { return false; };
    dir.join("runtime-layout.json").is_file()
        && dist.is_none_or(|path| path == dir.join("dist"))
}

pub(crate) fn public_update_channel() -> bool {
    let dist = std::env::var_os("ZHEZHI_DIST_DIR").map(PathBuf::from);
    public_build(cfg!(debug_assertions), resources_root().as_deref(), dist.as_deref())
}

pub(crate) fn current_version() -> Result<String,String> {
    #[derive(serde::Deserialize)]
    struct Release { candidate: String, version: Option<String> }
    let release: Release = if let Some(dir) = crate::resources_root() {
        let bytes = std::fs::read(dir.join("runtime-layout.json")).map_err(|_| "无法读取当前安装版本。")?;
        serde_json::from_slice(&bytes).map_err(|_| "安装版本信息损坏。")?
    } else {
        serde_json::from_str(include_str!("../../desktop-tauri/release.json")).map_err(|_| "发行版本号无法识别。")?
    };
    Ok(format!("{}-{}",release.version.as_deref().unwrap_or(env!("CARGO_PKG_VERSION")),release.candidate))
}

pub fn runtime_root() -> PathBuf {
    std::env::var_os("ZHEZHI_TAURI_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| resources_root().map(|resources| resources.parent().unwrap().join("user-data")).unwrap_or_else(|| project_root().join(".runtime")))
}

pub fn server_config(native_dialogs: bool) -> backend::ServerConfig {
    let root = project_root();
    let resources = resources_root();
    backend::ServerConfig {
        data_root: std::env::var_os("ZHEZHI_DATA_DIR").map(PathBuf::from).unwrap_or_else(|| runtime_root().join("data")),
        dist_dir: std::env::var_os("ZHEZHI_DIST_DIR").map(PathBuf::from).unwrap_or_else(|| resources.as_ref().map(|p|p.join("dist")).unwrap_or_else(|| root.join("dist"))),
        engine_executable: std::env::var_os("ZHEZHI_TESS_EXECUTABLE").map(PathBuf::from).unwrap_or_else(|| resources.as_ref().map(|p|p.join("engine/zhezhi-tess.exe")).unwrap_or_else(|| root.join("build/tessellation/zhezhi-tess/zhezhi-tess.exe"))),
        engine_args: vec!["--worker".into()],
        version: current_version().unwrap_or_else(|_|env!("CARGO_PKG_VERSION").into()),
        native_dialogs,
        port: std::env::var("ZHEZHI_PORT").ok().and_then(|s| s.parse().ok()).unwrap_or(0),
    }
}

#[cfg(test)]
mod layout_tests {
    use super::*;
    #[test]
    fn public_updates_require_bundled_release_resources() {
        let base=tempfile::tempdir().unwrap();
        let dir=base.path();
        assert!(!public_build(false,None,None));
        assert!(!public_build(false,Some(dir),None));
        std::fs::write(dir.join("runtime-layout.json"),b"{}").unwrap();
        assert!(!public_build(true,Some(dir),None));
        assert!(!public_build(false,Some(dir),Some(&dir.join("preview"))));
        assert!(public_build(false,Some(dir),None));
        assert!(public_build(false,Some(dir),Some(&dir.join("dist"))));
    }
    #[test]
    fn relocated_package_never_falls_back_to_build_machine_sources() {
        let base=tempfile::tempdir().unwrap();let development=base.path().join("development");
        let installed=base.path().join("中文 安装/app.exe");
        assert_eq!(packaged_resources(&installed,&development),Some(base.path().join("中文 安装/resources")));
        assert_eq!(packaged_resources(&development.join("src-tauri/target/release/app.exe"),&development),None);
    }
    #[test]
    fn bundle_marker_takes_precedence_even_below_development_target() {
        let base=tempfile::tempdir().unwrap();let folder=base.path().join("src-tauri/target/test-package");
        std::fs::create_dir_all(folder.join("resources")).unwrap();
        std::fs::write(folder.join("resources/runtime-layout.json"),b"{}").unwrap();
        assert_eq!(packaged_resources(&folder.join("app.exe"),base.path()),Some(folder.join("resources")));
    }
}
