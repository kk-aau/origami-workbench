//! WebView2 pauses JavaScript until its dialog receives a decision. Keep that
//! transaction synchronous for the editor, but show a window owned by the app.
use std::{cell::RefCell, collections::HashMap};
use tauri::{Manager, Webview};
use uuid::Uuid;
use webview2_com::{take_pwstr, ScriptDialogOpeningEventHandler, Microsoft::Web::WebView2::Win32::*};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    MessageBoxW, IDCANCEL, IDOK, MB_DEFBUTTON2, MB_ICONINFORMATION, MB_ICONWARNING, MB_OK, MB_OKCANCEL,
};

type Decision = (ICoreWebView2ScriptDialogOpeningEventArgs, ICoreWebView2Deferral);
// The COM interfaces belong to WebView2's UI apartment. Only the key travels
// through the dispatcher, and the modal loop starts after the COM event returns.
thread_local! { static PENDING: RefCell<HashMap<Uuid, Decision>> = RefCell::new(HashMap::new()); }

pub(super) fn install(view: &Webview, origin: &str) -> tauri::Result<()> {
    let app = view.app_handle().clone();
    let label = view.label().to_owned();
    let origin = origin.to_owned();
    view.with_webview(move |platform| unsafe {
        let register = || {
            let core = platform.controller().CoreWebView2()?;
            let handler = ScriptDialogOpeningEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let mut uri = Default::default();
                args.Uri(&mut uri)?;
                if !url::Url::parse(&take_pwstr(uri)).is_ok_and(|u| u.origin().ascii_serialization() == origin) {
                    return Ok(());
                }
                let mut kind = COREWEBVIEW2_SCRIPT_DIALOG_KIND_ALERT;
                args.Kind(&mut kind)?;
                let (title, flags, message) = match kind {
                    COREWEBVIEW2_SCRIPT_DIALOG_KIND_ALERT | COREWEBVIEW2_SCRIPT_DIALOG_KIND_CONFIRM => {
                        let mut raw = Default::default();
                        args.Message(&mut raw)?;
                        let message = take_pwstr(raw);
                        if kind == COREWEBVIEW2_SCRIPT_DIALOG_KIND_ALERT {
                            ("折纸工坊 · 提示", MB_OK | MB_ICONINFORMATION, message)
                        } else {
                            ("折纸工坊 · 操作确认", MB_OKCANCEL | MB_DEFBUTTON2 | MB_ICONWARNING, message)
                        }
                    }
                    COREWEBVIEW2_SCRIPT_DIALOG_KIND_BEFOREUNLOAD => (
                        "折纸工坊 · 离开工作区", MB_OKCANCEL | MB_DEFBUTTON2 | MB_ICONWARNING,
                        "离开此工作区可能丢失尚未保存的修改。确定离开吗？".to_owned(),
                    ),
                    // The workbench's text-entry flows use their own forms.
                    _ => return Ok(()),
                };
                let key = Uuid::new_v4();
                let deferral = args.GetDeferral()?;
                PENDING.with_borrow_mut(|pending| pending.insert(key, (args, deferral)));
                let dispatcher = app.clone();
                let app = app.clone();
                let label = label.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = dispatcher.run_on_main_thread(move || {
                        let Some((args, deferral)) = PENDING.with_borrow_mut(|pending| pending.remove(&key)) else { return };
                        // Resolve the owner at display time, including detached and reattached tabs.
                        let answer = app.get_webview(&label).and_then(|v| v.window().hwnd().ok()).map_or(IDCANCEL, |owner| {
                            let title: Vec<_> = title.encode_utf16().chain([0]).collect();
                            let text: Vec<_> = message.replace('\0', " ").encode_utf16().chain([0]).collect();
                            MessageBoxW(owner.0, text.as_ptr(), title.as_ptr(), flags)
                        });
                        if answer == IDOK { let _ = args.Accept(); }
                        let _ = deferral.Complete();
                    });
                });
                Ok(())
            }));
            let mut token = 0;
            core.add_ScriptDialogOpening(&handler, &mut token)?;
            core.Settings()?.SetAreDefaultScriptDialogsEnabled(false)
        };
        if let Err(error) = register() {
            eprintln!("设置折纸工坊确认窗口失败：{error}");
        }
    })
}
