//! Stable document WebViews and their native hosts. Geometry never crosses this registry.
use super::*;
use std::collections::{BTreeMap,HashSet};
use serde::{Serialize,Deserialize};
use tauri::{Webview,WindowBuilder,webview::WebviewBuilder,PhysicalPosition,PhysicalSize};

#[derive(Clone,Serialize)]
#[serde(rename_all="camelCase")]
pub(super) struct Document {
    #[serde(rename="hasEditorCP")]pub has_editor_cp:bool,
    #[serde(skip_serializing_if="Option::is_none")]save_context:Option<SaveContext>,
    #[serde(skip_serializing_if="Option::is_none")]saved_at:Option<u64>,
    pub home:bool,pub id:String,pub title:String,pub window_id:String,pub active:bool,pub dirty:bool,pub busy:bool,pub saving:bool,pub ready:bool,pub workspace:String,pub visible:bool,pub bounds:Option<Bounds>,
    #[serde(skip)]pub library_key:Option<String>,
    #[serde(skip)]return_to:Option<ReturnOrigin>,
    #[serde(skip)]pub handler_ready:bool,
    #[serde(skip)]pub pending_command:Option<String>,
}
#[derive(Clone)]
pub(super) enum ReturnOrigin { Diagram(String), LocalCP(String) }
impl ReturnOrigin {
    fn id(&self)->&str { match self { Self::Diagram(id)|Self::LocalCP(id)=>id } }
}
impl Document {
    fn is_local_cp_from(&self,origin:&str)->bool {
        !self.home && self.workspace=="edit" && matches!(&self.return_to,Some(ReturnOrigin::LocalCP(id)) if id==origin)
    }
}
#[derive(Clone,Serialize,Deserialize,Debug,PartialEq)]
pub(super) struct Bounds {pub x:f64,pub y:f64,pub width:f64,pub height:f64}
#[derive(Clone,Default)]
enum ShellRecovery { #[default] Healthy, Reloading, Restored(std::time::Instant) }
impl ShellRecovery {
    fn begin(&mut self, now:std::time::Instant)->bool {
        let automatic=match self {
            Self::Healthy=>true,
            Self::Reloading=>false,
            Self::Restored(ready)=>now.duration_since(*ready)>=Duration::from_secs(30),
        };
        *self=Self::Reloading;
        automatic
    }
    fn mark_ready(&mut self, now:std::time::Instant) {
        if matches!(self,Self::Reloading){*self=Self::Restored(now);}
    }
}
#[derive(Clone,Serialize)]
#[serde(rename_all="camelCase")]
pub(super) struct HostWindow {pub workspace:String,pub id:String,pub title:String,pub document_ids:Vec<String>,pub active_id:Option<String>,pub layout:String,#[serde(skip)]pub ready:bool,#[serde(skip)]recovery:ShellRecovery}
#[derive(Default)]
pub(super) struct Registry {pub windows:BTreeMap<String,HostWindow>,pub documents:BTreeMap<String,Document>,pub revision:u64,pub closing_windows:HashSet<String>,pub closing_documents:HashSet<String>,pub closing_application:bool,
    decisions: HashMap<String, CloseQuestion>,
}
pub(super) struct CloseReply {pub owner:String,pub sender:oneshot::Sender<bool>}
pub(super) fn acknowledge_close(replies:&Mutex<HashMap<String,CloseReply>>,owner:&str,request_id:&str,dirty:bool)->bool{
    let mut replies=replies.lock().unwrap();if !replies.get(request_id).is_some_and(|reply|reply.owner==owner){return false;}if let Some(reply)=replies.remove(request_id){let _=reply.sender.send(dirty);}true
}
struct CloseReservation {app:AppHandle,ids:Vec<String>,windows:Vec<String>,all:bool,token:String}
impl Drop for CloseReservation {
    fn drop(&mut self) {
        let host=self.app.state::<Host>();
        {
            let mut r=host.documents.lock().unwrap();
            for id in &self.ids {r.closing_documents.remove(id);}
            for id in &self.windows {r.closing_windows.remove(id);}
            if self.all {r.closing_application=false;}
            r.decisions.retain(|_,question|question.token!=self.token);
        }
        for id in &self.ids {
            if let Some(view)=self.app.get_webview(&label(id)) {
                let _=view.eval(format!("window.__zhezhiReleaseClose?.({});",json!(self.token)));
            }
        }
    }
}
// Presentation only. Never forward paths or native write receipts in tab snapshots.
#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all="kebab-case")]
enum SaveContext {
    CreaseLibrary, CreaseFile, DiagramLibrary, DiagramFile, DesignLibrary, DesignFile,
    PrecreaseLibrary, PrecreaseFile, GenerateFile, ArtworkLibrary, ArtworkFile, ArtworkJson, Practice,
}
#[derive(Deserialize)]#[serde(deny_unknown_fields)]struct Metadata {#[serde(rename="savedAt")]saved_at:Option<u64>,#[serde(rename="saveContext")]save_context:Option<SaveContext>,#[serde(rename="hasEditorCP")]has_editor_cp:Option<bool>,title:Option<String>,workspace:Option<String>,dirty:Option<bool>,busy:Option<bool>,saving:Option<bool>,ready:Option<bool>}
fn apply_metadata(document:&mut Document,input:Value)->Result<bool,String>{
    if input.get("saveContext").is_some_and(|value|!value.is_string()){return Err("保存提示类型无效。".into());}
    if input.get("savedAt").is_some_and(|value|!matches!(value.as_u64(),Some(1..=253_402_300_799_999))){
        return Err("上次保存时间无效。".into());
    }
    let data:Metadata=serde_json::from_value(input).map_err(|_|"作品状态字段或类型无效。")?;
    if data.saved_at.is_some()&&matches!(data.save_context,None|Some(SaveContext::Practice|SaveContext::PrecreaseLibrary)){
        return Err("当前保存位置不支持保存时间。".into());
    }
    if data.title.as_ref().is_some_and(|v|v.is_empty()||v.len()>1000||v.chars().any(char::is_control)){return Err("作品名称无效。".into());}
    if data.workspace.as_ref().is_some_and(|v|v!=&document.workspace){return Err("工作区无效。".into());}
    let previous=serde_json::to_value(&*document).unwrap();if let Some(v)=data.title{document.title=v;}
    // Workspace reports describe the full active document. Partial updates
    // (such as a close acknowledgement) must not erase a previously sent hint.
    if data.workspace.is_some()||data.save_context.is_some(){
        document.save_context=data.save_context;
        document.saved_at=data.saved_at;
    }
    for (v,target) in [(data.has_editor_cp,&mut document.has_editor_cp),(data.dirty,&mut document.dirty),(data.busy,&mut document.busy),(data.saving,&mut document.saving),(data.ready,&mut document.ready)]{if let Some(value)=v{*target=value;}}
    Ok(serde_json::to_value(&*document).unwrap()!=previous)
}
#[derive(Clone,Copy,PartialEq)]pub(super) enum Role {Startup,Shell,Document}
pub(super) fn label(id:&str)->String{format!("doc-{id}")}
fn shell_label(id:&str)->String{format!("shell-{id}")}
fn document_id(view:&Webview)->Option<&str>{view.label().strip_prefix("doc-")}
fn valid_id(id:&str)->bool{Uuid::parse_str(id).is_ok_and(|v|v.to_string()==id)}
pub(super) fn role(view:&Webview,host:&Host)->Result<Role,String>{
    let url=view.url().map_err(|e|e.to_string())?;
    if url.origin().ascii_serialization()!=host.origin{return Err("不允许此桌面来源。".into());}
    if view.label()=="startup"&&url.path()=="/_desktop/startup.html"{return Ok(Role::Startup);}
    if url.path()!="/"{return Err("不允许此桌面页面。".into());}
    let window_id=view.window().label().to_string();let registry=host.documents.lock().unwrap();
    if !registry.windows.contains_key(&window_id){return Err("作品窗口已关闭。".into());}
    if view.label()==shell_label(&window_id)&&!url.query_pairs().any(|(k,_)|k=="workspace"){return Ok(Role::Shell);}
    if let Some(id)=document_id(view){
        if valid_id(id)&&registry.documents.get(id).is_some_and(|d|d.window_id==window_id)&&url.query_pairs().any(|(k,v)|k=="workspace"&&v==id){return Ok(Role::Document);}
    }
    Err("不允许此作品请求。".into())
}
fn snapshot(host:&Host,window_id:&str)->Value{let r=host.documents.lock().unwrap();json!({"windowId":window_id,"revision":r.revision,"windows":r.windows.values().collect::<Vec<_>>(),"documents":r.documents.values().collect::<Vec<_>>()})}
pub(super) fn publish(app:&AppHandle){
    let host=app.state::<Host>();
    let targets={let r=host.documents.lock().unwrap();let mut targets=r.windows.keys().map(|id|shell_label(id)).collect::<Vec<_>>();targets.extend(r.documents.keys().map(|id|label(id)));targets};
    for name in targets{if let Some(view)=app.get_webview(&name){let data=snapshot(&host,view.window().label());let _=view.eval(format!("window.__zhezhiDocumentsChanged?.({data});"));}}
}
fn context(view:&Webview,host:&Host)->Result<Value,String>{let kind=role(view,host)?;Ok(json!({"role":if kind==Role::Shell{"shell"}else{"document"},"documentId":document_id(view),"windowId":view.window().label()}))}
fn open_host(host:&Host,id:&str)->Result<(),String>{let r=host.documents.lock().unwrap();if r.closing_application||!r.windows.contains_key(id)||r.closing_windows.contains(id){return Err("窗口正在关闭或已关闭。".into());}Ok(())}
fn library_key(input:&Value)->Result<Option<&str>,String>{
    if input.is_null(){return Ok(None);}
    input.as_str().filter(|key|!key.is_empty()&&key.len()<=512&&!key.chars().any(char::is_control))
        .map(Some).ok_or_else(||"文档标识无效。".into())
}
fn generator_in_window(registry:&Registry,window_id:&str)->Option<Document>{
    registry.documents.values().find(|d|!d.home&&d.workspace=="generate"&&d.window_id==window_id).cloned()
}
fn focus_document(app:&AppHandle,doc:&Document)->Result<(),String>{
    let changed={let host=app.state::<Host>();let mut r=host.documents.lock().unwrap();mark_active(&mut r,&doc.id)?};
    if changed{publish(app);}
    let view=app.get_webview(&label(&doc.id)).ok_or("作品窗口已关闭。")?;
    let window=view.window();if window.is_minimized().map_err(|e|e.to_string())?{window.unminimize().map_err(|e|e.to_string())?;}
    window.set_focus().map_err(|e|e.to_string())?;
    if doc.visible{view.set_focus().map_err(|e|e.to_string())?;}Ok(())
}
fn mutable_document(host:&Host,id:&str)->Result<Document,String>{let r=host.documents.lock().unwrap();let d=r.documents.get(id).ok_or("作品已关闭。")?;if r.closing_application||r.closing_documents.contains(id)||r.closing_windows.contains(&d.window_id){return Err("作品窗口正在关闭。".into());}Ok(d.clone())}
fn shell_only(view:&Webview,host:&Host)->Result<(),String>{if role(view,host)?!=Role::Shell{return Err("此操作只能从作品窗口栏执行。".into());}Ok(())}
fn initialization(kind:&str,id:Option<&str>)->String{format!("Object.defineProperty(window,'__zhezhiHostContext',{{value:Object.freeze({}),writable:false,configurable:false}});\n{}",json!({"role":kind,"documentId":id}),include_str!("bridge.js"))}
fn native_phase(id:&str,phase:&str){
    #[cfg(debug_assertions)]if std::env::var("ZHEZHI_TAURI_DOCUMENT_TRACE").as_deref()==Ok("1"){eprintln!("[document-native] {} {:?} {id} {phase}",chrono::Utc::now().to_rfc3339(),std::thread::current().id());}
    #[cfg(not(debug_assertions))]let _=(id,phase);
}
fn builder(host:&Host,name:&str,url:&str,kind:&str,id:Option<&str>)->Result<WebviewBuilder<tauri::Wry>,String>{
    let origin=host.origin.clone();let expected=id.map(str::to_owned);
    let mut b=WebviewBuilder::new(name,WebviewUrl::External(url.parse().map_err(|_|"作品地址无效。")?))
        .data_directory(runtime_root().join("profile")).initialization_script(&initialization(kind,id)).disable_drag_drop_handler()
        .on_navigation(move|url|url.origin().ascii_serialization()==origin&&url.path()=="/"&&match &expected{Some(id)=>url.query_pairs().any(|(k,v)|k=="workspace"&&v==id.as_str()),None=>!url.query_pairs().any(|(k,_)|k=="workspace")})
        .on_new_window(|_,_|tauri::webview::NewWindowResponse::Deny).on_permission_request(|_,_|tauri::webview::PermissionResponse::Deny).on_download(|_,_|false);
    if let Some(args)=browser_args(){b=b.additional_browser_args(&args);}Ok(b)
}
#[cfg(windows)]
fn monitor_shell_renderer(shell:&Webview,id:&str)->tauri::Result<()> {
    use webview2_com::{ProcessFailedEventHandler, Microsoft::Web::WebView2::Win32::*};
    let app=shell.app_handle().clone();
    let id=id.to_owned();
    shell.with_webview(move |platform| unsafe {
        let register=|| {
            let core=platform.controller().CoreWebView2()?;
            let handler=ProcessFailedEventHandler::create(Box::new(move |_,args| {
                let Some(args)=args else{return Ok(())};
                let mut kind=COREWEBVIEW2_PROCESS_FAILED_KIND_UNKNOWN_PROCESS_EXITED;
                args.ProcessFailedKind(&mut kind)?;
                if kind!=COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED{return Ok(())}
                let app=app.clone();
                let id=id.clone();
                // Leave the WebView2 event callback before displaying native UI.
                tauri::async_runtime::spawn_blocking(move || {
                    let host=app.state::<Host>();
                    let automatic={
                        let mut registry=host.documents.lock().unwrap();
                        if registry.closing_application||registry.closing_windows.contains(&id){return}
                        let Some(window)=registry.windows.get_mut(&id) else{return};
                        window.recovery.begin(std::time::Instant::now())
                    };
                    activity(&host,"desktop.shell.renderer-exited",json!({"target":id,"mode":if automatic{"automatic"}else{"confirm"}}));
                    if !automatic {
                        let Some(parent)=app.get_window(&id) else{return};
                        let decision=rfd::MessageDialog::new().set_parent(&parent)
                            .set_title("窗口工具栏需要恢复").set_description("工具栏连续停止显示。是否重新载入此窗口的工具栏？")
                            .set_level(rfd::MessageLevel::Warning).set_buttons(rfd::MessageButtons::OkCancel).show();
                        if decision!=rfd::MessageDialogResult::Ok{return}
                    }
                    if let Some(shell)=app.get_webview(&shell_label(&id)){
                        if let Err(error)=shell.reload(){eprintln!("重载窗口工具栏失败：{error}");}
                    }
                });
                Ok(())
            }));
            let mut token=0;
            core.add_ProcessFailed(&handler,&mut token)
        };
        if let Err(error)=register(){eprintln!("监听窗口工具栏渲染状态失败：{error}");}
    })
}
pub(super) fn create_host(app:&AppHandle,id:&str,workspace:&str)->Result<(),String>{
    let host=app.state::<Host>();
    {let mut r=host.documents.lock().unwrap();if r.windows.contains_key(id){return Err("窗口标识重复。".into());}r.windows.insert(id.into(),HostWindow{workspace:workspace.into(),id:id.into(),title:if id=="main"{"主窗口"}else{"独立窗口"}.into(),document_ids:vec![],active_id:None,layout:"tabs".into(),ready:false,recovery:ShellRecovery::default()});r.revision+=1;}
    let result=(||{
        native_phase(id,"host.window.build.begin");let window=WindowBuilder::new(app,id).title(MAIN_TITLE).inner_size(1440.,1000.).min_inner_size(600.,420.).decorations(false).shadow(true).visible(false).build().map_err(|e|e.to_string())?;native_phase(id,"host.window.build.end");
        let handle=app.clone();let window_id=id.to_string();window.on_window_event(move|event|match event{
            WindowEvent::CloseRequested{api,..}=>{api.prevent_close();request_host_close(handle.clone(),window_id.clone());},
            WindowEvent::Resized(_)|WindowEvent::ScaleFactorChanged{..}=>{
                // Wry holds the moving view's dispatcher mutex while SetParent
                // synchronously emits native events. Query/eval must run after
                // this UI callback returns, otherwise reparent cannot complete.
                native_phase(&window_id,"host.ui.state.schedule.begin");let app=handle.clone();let id=window_id.clone();
                tauri::async_runtime::spawn_blocking(move||{native_phase(&id,"host.state.publish.begin");if let Some(window)=app.get_window(&id){
                    if let (Ok(size),Some(shell))=(window.inner_size(),app.get_webview(&shell_label(&id))){
                        if size.width>0&&size.height>0{let _=shell.set_size(size);}
                    }
                    publish_window_state(&window);
                }native_phase(&id,"host.state.publish.end");});native_phase(&window_id,"host.ui.state.schedule.end");
            },
            _=>{}
        });
        native_phase(id,"host.shell.add_child.begin");
        let _shell=window.add_child(builder(&host,&shell_label(id),&format!("{}/",host.origin),"shell",None)?,PhysicalPosition::new(0,0),window.inner_size().map_err(|e|e.to_string())?).map_err(|e|e.to_string())?;
        #[cfg(windows)] monitor_shell_renderer(&_shell,id).map_err(|e|e.to_string())?;
        native_phase(id,"host.shell.add_child.end");
        Ok::<(),String>(())
    })();
    if result.is_err(){host.documents.lock().unwrap().windows.remove(id);if let Some(w)=app.get_window(id){let _=w.destroy();}}
    result
}
pub(super) fn create_document(app:&AppHandle,window_id:&str,workspace:&str,home:bool,initial_command:Option<String>,transfer:Option<&str>,library_key:Option<&str>,return_to:Option<ReturnOrigin>)->Result<String,String>{
    let host=app.state::<Host>();open_host(&host,window_id)?;let window=app.get_window(window_id).ok_or("窗口已关闭。")?;let id=Uuid::new_v4().to_string();
    let previous_active={
        let mut r=host.documents.lock().unwrap();
        let previous=r.windows[window_id].active_id.clone();
        if !home{
            if let Some(doc)=previous.as_ref().and_then(|id|r.documents.get_mut(id)){doc.active=false;}
            let w=r.windows.get_mut(window_id).unwrap();
            w.document_ids.push(id.clone());
            w.active_id=Some(id.clone());
        }
        let title=if home{"文档区"}else if workspace=="generate"{"创作工具"}else{"未命名作品"};
        r.documents.insert(id.clone(),Document{save_context:None,saved_at:None,has_editor_cp:false,home,id:id.clone(),title:title.into(),window_id:window_id.into(),active:!home,dirty:false,busy:false,saving:false,ready:false,workspace:workspace.into(),visible:false,bounds:None,library_key:library_key.map(str::to_owned),return_to,handler_ready:false,pending_command:initial_command});
        r.revision+=1;
        previous
    };
    let home_query=if home{"&home=1"}else{""};
    let transfer_query=transfer.map(|token|format!("&transfer={token}")).unwrap_or_default();
    let result=(||{
        let size=window.inner_size().map_err(|e|e.to_string())?;
        // Wry shows the new native view while WebView2 is initializing. Keep
        // its startup viewport, but outside the client area until measured.
        let parked=PhysicalPosition::new(-i32::try_from(size.width).map_err(|_|"窗口尺寸无效。")?,0);
        let view=window.add_child(builder(&host,&label(&id),&format!("{}/?workspace={id}&mode={workspace}{home_query}{transfer_query}",host.origin),"document",Some(&id))?,parked,size).map_err(|e|e.to_string())?;
        #[cfg(windows)] super::script_dialogs::install(&view, &host.origin).map_err(|e|e.to_string())?;
        view.hide().map_err(|e|e.to_string())?;Ok::<(),String>(())})();
    if let Err(error)=result{let mut r=host.documents.lock().unwrap();r.documents.remove(&id);if let Some(w)=r.windows.get_mut(window_id){w.document_ids.retain(|v|v!=&id);w.active_id=previous_active;if let Some(active)=w.active_id.clone(){if let Some(d)=r.documents.get_mut(&active){d.active=true;}}}return Err(error);}
    publish(app);Ok(id)
}
pub(super) fn ready(app:&AppHandle,view:&Webview,error_page:bool)->Result<(),String>{
    let host=app.state::<Host>();let caller=role(view,&host)?;let parent=view.window();
    if error_page {
        // Reveal the retry UI without publishing command-handler readiness.
        if !test_hidden()&&!parent.is_visible().map_err(|e|e.to_string())? {
            parent.show().map_err(|e|e.to_string())?;
            parent.set_focus().map_err(|e|e.to_string())?;
        }
        if parent.label()=="main" {if let Some(startup)=app.get_webview_window("startup"){let _=startup.destroy();}}
        return Ok(());
    }
    // Handler readiness shows onboarding/errors. Public command readiness is only
    // the App's report.ready and may remain false while onboarding is visible.
    let changed={let mut r=host.documents.lock().unwrap();let changed=if caller==Role::Shell{if let Some(w)=r.windows.get_mut(parent.label()){let changed=!w.ready;w.ready=true;w.recovery.mark_ready(std::time::Instant::now());changed}else{false}}else if let Some(id)=document_id(view){if let Some(d)=r.documents.get_mut(id){let changed=!d.handler_ready;d.handler_ready=true;changed}else{false}}else{false};if changed{r.revision+=1;}changed};
    if changed{
        let visible={let r=host.documents.lock().unwrap();r.windows.get(parent.label()).is_some_and(|w|w.ready&&r.documents.values().any(|d|d.window_id==w.id&&d.handler_ready))};
        if visible&&!test_hidden(){parent.show().map_err(|e|e.to_string())?;parent.set_focus().map_err(|e|e.to_string())?;}
        if visible&&!host.ready.swap(true,Ordering::SeqCst){if let Some(startup)=app.get_webview_window("startup"){let _=startup.destroy();}activity(&host,"desktop.startup.ready",json!({"runtime":"tauri-webview2","version":host.backend.version}));}
        publish(app);
    }
    deliver_ready_commands(app);Ok(())
}

fn validate_bounds(b:&Bounds,visible:bool,size:(f64,f64))->Result<(),String>{
    if ![b.x,b.y,b.width,b.height].into_iter().all(f64::is_finite)||b.x<0.||b.y<0.||b.width<0.||b.height<0.||b.x+b.width>size.0+1.||b.y+b.height>size.1+1.||(visible&&(b.width<1.||b.height<1.)){return Err("作品视口范围无效。".into());}Ok(())
}
#[derive(Deserialize)]#[serde(deny_unknown_fields,rename_all="camelCase")]
struct CreateInput {initial_command:Option<String>}
fn initial_command(input:Value)->Result<Option<String>,String>{
    let input:CreateInput=serde_json::from_value(input).map_err(|_|"新作品初始操作无效。")?;
    if input.initial_command.as_deref().is_some_and(|c|!["open","new"].contains(&c)){return Err("新作品只能执行新建或打开。".into());}
    Ok(input.initial_command)
}
fn mark_active(registry:&mut Registry,id:&str)->Result<bool,String>{
    let document=registry.documents.get(id).ok_or("作品已关闭。")?;
    if document.home{return Ok(false);}
    let window_id=document.window_id.clone();let window=registry.windows.get(&window_id).ok_or("作品窗口已关闭。")?;
    if document.active&&window.active_id.as_deref()==Some(id){return Ok(false);}
    for document in registry.documents.values_mut().filter(|d|d.window_id==window_id){document.active=document.id==id;}
    registry.windows.get_mut(&window_id).unwrap().active_id=Some(id.into());registry.revision+=1;Ok(true)
}

/// Called under the document operation gate, after the existing WebView changed parent.
fn record_tab_move(registry:&mut Registry,id:&str,from:&str,to:&str) {
    let source=registry.windows.get_mut(from).unwrap();
    let at=source.document_ids.iter().position(|tab|tab==id).unwrap();
    source.document_ids.remove(at);
    if source.active_id.as_deref()==Some(id) {
        source.active_id=source.document_ids.get(at).or_else(||source.document_ids.last()).cloned();
    }
    let next=source.active_id.clone();
    let target=registry.windows.get_mut(to).unwrap();
    target.document_ids.push(id.to_owned());
    target.active_id=Some(id.to_owned());
    for other in registry.documents.values_mut() {
        if other.window_id==from {other.active=next.as_ref()==Some(&other.id);}
        if other.window_id==to {other.active=false;}
    }
    let doc=registry.documents.get_mut(id).unwrap();
    doc.window_id=to.to_owned();
    doc.active=true;
    doc.visible=false;
    doc.bounds=None;
    registry.revision+=1;
}

fn floating_rect(origin:PhysicalPosition<i32>,area:PhysicalSize<u32>,scale:f64,pointer:PhysicalPosition<f64>)->(PhysicalPosition<i32>,PhysicalSize<u32>) {
    let dimension=|available:u32,desired:f64,minimum:f64| {
        ((available as f64*0.8).min(desired*scale).max(minimum*scale).round() as u32).min(available)
    };
    let size=PhysicalSize::new(dimension(area.width,960.,600.),dimension(area.height,700.,420.));
    let place=|p:f64,min:i32,space:u32,extent:u32,offset:f64| {
        (p-offset*scale).round().clamp(min as f64,min as f64+(space-extent) as f64) as i32
    };
    let position=PhysicalPosition::new(place(pointer.x,origin.x,area.width,size.width,100.),place(pointer.y,origin.y,area.height,size.height,24.));
    (position,size)
}

fn place_floating_window(app:&AppHandle,target:&Window,source:&Window)->Result<(),String> {
    let pointer=app.cursor_position().map_err(|e|e.to_string())?;
    let monitor=match app.monitor_from_point(pointer.x,pointer.y).map_err(|e|e.to_string())? {
        Some(monitor)=>monitor,
        None=>source.current_monitor().map_err(|e|e.to_string())?.ok_or("找不到作品窗口所在的显示器。")?,
    };
    let area=monitor.work_area();
    let scale=monitor.scale_factor();
    let (position,size)=floating_rect(area.position,area.size,scale,pointer);
    target.set_position(position).map_err(|e|e.to_string())?;
    // Very small high-DPI displays can have less than 600 × 420 logical pixels.
    let min_size=tauri::LogicalSize::new(600.0_f64.min(area.size.width as f64/scale),420.0_f64.min(area.size.height as f64/scale));
    target.set_min_size(Some(min_size)).map_err(|e|e.to_string())?;
    target.set_size(size).map_err(|e|e.to_string())
}

async fn move_tab(app:&AppHandle,id:&str,caller_window:&str,requested_target:Option<&str>)->Result<Value,String> {
    let host=app.state::<Host>();
    let doc=mutable_document(&host,id)?;
    if doc.home||!host.documents.lock().unwrap().windows[&doc.window_id].document_ids.iter().any(|tab|tab==id) {
        return Err("文档库不能作为作品标签移动。".into());
    }
    if doc.window_id!=caller_window && requested_target!=Some(caller_window) {
        return Err("只能通过来源或目标窗口移动作品。".into());
    }
    let child=app.get_webview(&label(id)).ok_or("作品视图已关闭。")?;
    let source=app.get_window(&doc.window_id).ok_or("来源窗口已关闭。")?;
    if host.picker_owner.lock().unwrap().as_deref()==Some(child.label()) {
        return Err("请先完成此作品的文件对话框。".into());
    }
    let new_window=requested_target.is_none();
    let target_id=if let Some(target)=requested_target {
        open_host(&host,target)?;
        if doc.window_id==target {return Ok(json!({"id":id,"windowId":target}));}
        target.to_owned()
    } else {
        let target=format!("window-{}",Uuid::new_v4());
        create_host(app,&target,&doc.workspace)?;
        target
    };
    let target=app.get_window(&target_id).ok_or("目标窗口已关闭。")?;
    let moved=async {
        if new_window {place_floating_window(app,&target,&source)?;}
        let (tx,rx)=oneshot::channel();
        let old_window=source.clone();
        let new_parent=target.clone();
        let was_visible=doc.visible;
        // On Windows SetParent synchronously sends window messages. Do not hold
        // a worker-side dispatcher lock while waiting for the UI thread.
        app.run_on_main_thread(move || {
            let result=child.hide().and_then(|()|child.reparent(&new_parent));
            if result.is_err() {
                // Tauri updates its parent reference before Wry confirms SetParent.
                if child.window().label()!=old_window.label() {let _=child.reparent(&old_window);}
                if was_visible {let _=child.show();}
            }
            let _=tx.send(result.map_err(|e|e.to_string()));
        }).map_err(|e|e.to_string())?;
        rx.await.map_err(|_|"移动作品窗口时未收到响应。".to_string())?
    }.await;
    if let Err(error)=moved {
        if new_window {host.documents.lock().unwrap().windows.remove(&target_id);let _=target.destroy();}
        publish(app);
        return Err(error);
    }
    let (empty_source,ready)={
        let mut r=host.documents.lock().unwrap();
        record_tab_move(&mut r,id,&doc.window_id,&target_id);
        let empty=doc.window_id!="main" && !r.documents.values().any(|d|d.window_id==doc.window_id);
        (empty,r.windows[&target_id].ready&&r.documents[id].handler_ready)
    };
    if empty_source && source.destroy().is_ok() {host.documents.lock().unwrap().windows.remove(&doc.window_id);}
    publish(app);
    if ready&&!test_hidden() {
        let _=target.unminimize();
        let _=target.show();
        let _=target.set_focus();
    }
    Ok(json!({"id":id,"windowId":target_id}))
}
fn take_ready_commands(registry:&mut Registry)->Vec<(String,String)>{
    if registry.closing_application{return vec![];}
    let windows=registry.windows.values().filter(|w|w.ready&&!registry.closing_windows.contains(&w.id)).map(|w|w.id.clone()).collect::<HashSet<_>>();
    let closing=&registry.closing_documents;
    registry.documents.values_mut().filter(|d|d.handler_ready&&d.ready&&windows.contains(&d.window_id)&&!closing.contains(&d.id)).filter_map(|d|d.pending_command.take().map(|command|(label(&d.id),command))).collect()
}
fn deliver_ready_commands(app:&AppHandle){
    let pending={let host=app.state::<Host>();let mut r=host.documents.lock().unwrap();take_ready_commands(&mut r)};
    for (label,command) in pending{if let Some(view)=app.get_webview(&label){let _=view.eval(format!("window.__zhezhiDocumentCommand?.({});",json!(command)));}}
}
fn command_valid(command:&str)->bool{matches!(command,"open"|"new"|"save"|"save-file"|"save-file-as"|"save-artwork"|"save-crease"|"undo"|"redo"|"library"|"artwork-overview"|"export"|"settings"|"print"|"workspace:edit"|"workspace:design"|"workspace:tess"|"workspace:sim"|"workspace:diagram"|"workspace:precrease"|"workspace:generate")}
#[derive(Clone,Copy,Deserialize)]
struct CssViewport {width:f64,height:f64}

impl CssViewport {
    fn read(input:&Value)->Result<Self,String>{
        let viewport:Self=serde_json::from_value(input["viewport"].clone()).map_err(|_|"缺少窗口视口尺寸。")?;
        if ![viewport.width,viewport.height].into_iter().all(|n|n.is_finite()&&n>=1.){return Err("窗口视口尺寸无效。".into());}
        Ok(viewport)
    }

    // DOM edges are measured in the shell WebView's CSS pixels. Map each edge
    // onto the parent client rectangle once, including fractional display zoom.
    fn point(self,x:f64,y:f64,client:PhysicalSize<u32>)->PhysicalPosition<i32>{
        let edge=|value:f64,extent:f64,pixels:u32| ((value/extent).clamp(0.,1.)*pixels as f64).round() as i32;
        PhysicalPosition::new(edge(x,self.width,client.width),edge(y,self.height,client.height))
    }

    fn rect(self,b:&Bounds,client:PhysicalSize<u32>)->tauri::Rect{
        let start=self.point(b.x,b.y,client);
        let end=self.point(b.x+b.width,b.y+b.height,client);
        tauri::Rect{position:start.into(),size:PhysicalSize::new((end.x-start.x) as u32,(end.y-start.y) as u32).into()}
    }
}

#[derive(Deserialize)]#[serde(deny_unknown_fields)]struct RectInput{id:String,x:f64,y:f64,width:f64,height:f64,visible:bool}
#[derive(Deserialize)]#[serde(deny_unknown_fields)]struct MenuInput{id:String,label:String,enabled:Option<bool>,checked:Option<bool>,separator:Option<bool>}
fn validate_menu(items:&[MenuInput])->Result<(),String>{let mut ids=HashSet::new();if items.is_empty()||items.len()>128{return Err("菜单项目数量无效。".into());}for item in items{if item.separator==Some(true){continue;}if item.id.is_empty()||item.id.len()>160||!item.id.bytes().all(|b|b.is_ascii_alphanumeric()||b"-_:./".contains(&b))||!ids.insert(&item.id)||item.label.is_empty()||item.label.chars().count()>160||item.label.chars().any(|c|c.is_control()&&c!='\t'){return Err("菜单项目无效。".into());}}Ok(())}
async fn popup(view:&Webview,input:Value)->Result<Value,String>{
    let items:Vec<MenuInput>=serde_json::from_value(input["items"].clone()).map_err(|_|"菜单项目无效。")?;validate_menu(&items)?;
    let x=input["x"].as_f64().ok_or("菜单位置无效。")?;let y=input["y"].as_f64().ok_or("菜单位置无效。")?;if !x.is_finite()||!y.is_finite()||x<0.||y<0.{return Err("菜单位置无效。".into());}
    let viewport=CssViewport::read(&input)?;
    let window=view.window();let (tx,rx)=oneshot::channel();let native=window.clone();
    window.run_on_main_thread(move||{
        #[cfg(windows)]let result=(||{use windows_sys::Win32::UI::WindowsAndMessaging::*;
            let point=native.inner_position().map_err(|e|e.to_string())?;let size=native.inner_size().map_err(|e|e.to_string())?;let anchor=viewport.point(x,y,size);if x>viewport.width+1.||y>viewport.height+1.{return Err("菜单位置超出窗口。".into());}
            let hwnd=native.hwnd().map_err(|e|e.to_string())?.0 as _;
            unsafe{let menu=CreatePopupMenu();if menu.is_null(){return Err("无法创建系统菜单。".into());}
                for (i,item) in items.iter().enumerate(){let text:Vec<u16>=item.label.replace('&',"&&").encode_utf16().chain(Some(0)).collect();let flags=if item.separator==Some(true){MF_SEPARATOR}else{MF_STRING|if item.enabled==Some(false){MF_GRAYED}else{0}|if item.checked==Some(true){MF_CHECKED}else{0}};
                    if AppendMenuW(menu,flags,1000+i,text.as_ptr())==0{DestroyMenu(menu);return Err("无法创建系统菜单项目。".into());}}
                let selected=TrackPopupMenu(menu,TPM_RETURNCMD|TPM_NONOTIFY,point.x+anchor.x,point.y+anchor.y,0,hwnd,std::ptr::null());DestroyMenu(menu);
                Ok(items.get((selected as usize).wrapping_sub(1000)).filter(|v|v.enabled!=Some(false)&&v.separator!=Some(true)).map(|v|v.id.clone()))}
        })();
        #[cfg(not(windows))]let result:Result<Option<String>,String>=Err("此构建暂不支持原生菜单。".into());
        let _=tx.send(result);
    }).map_err(|e|e.to_string())?;
    rx.await.map_err(|_|"菜单窗口已关闭。")?.map(|id|json!(id))
}
#[tauri::command]
pub(super) async fn desktop_documents(app:AppHandle,view:Webview,host:State<'_,Host>,action:String,input:Value)->Result<Value,String>{
    let caller=role(&view,&host)?;if caller==Role::Startup{return Err("启动窗口不能操作作品。".into());}
    if action=="context"{return context(&view,&host);}
    if action=="check-update" {
        shell_only(&view,&host)?;
        return tauri::async_runtime::spawn_blocking(update::check).await.map_err(|e| e.to_string())?;
    }
    if action=="open-release-page" {
        shell_only(&view,&host)?;
        update::open_page()?;
        return Ok(Value::Null);
    }
    if action=="list"{return Ok(snapshot(&host,view.window().label()));}
    if action=="close-decision" {
        if caller!=Role::Document{return Err("只能由待关闭的作品确认。".into());}
        let key=input["requestId"].as_str().ok_or("缺少关闭确认标识。")?;
        let answer=input["choice"].as_str().ok_or("缺少关闭选择。")?;
        answer_question(&mut host.documents.lock().unwrap(),view.label(),key,answer)?;
        return Ok(Value::Null);
    }
    if action=="report"{
        if caller!=Role::Document{return Err("只有作品可以上报自身状态。".into());}let id=document_id(&view).unwrap();let changed={let mut r=host.documents.lock().unwrap();let d=r.documents.get_mut(id).ok_or("作品已关闭。")?;let changed=apply_metadata(d,input)?;if changed{r.revision+=1;}changed};
        if changed{publish(&app);}deliver_ready_commands(&app);return Ok(Value::Null);
    }
    if action=="popup"{shell_only(&view,&host)?;return popup(&view,input).await;}
    if action=="close"{let id=input["id"].as_str().ok_or("缺少作品标识。")?;if caller==Role::Document&&document_id(&view)!=Some(id){return Err("不能关闭其它作品。".into());}let target=mutable_document(&host,id)?;if caller==Role::Shell&&target.window_id!=view.window().label(){return Err("只能关闭当前窗口的作品。".into());}if !target.home{close_documents(app.clone(),CloseTarget::Document(id.into())).await?;}return Ok(Value::Null);}
    if action=="return-local-cp"{
        let id=document_id(&view).ok_or("需要局部 CP 编辑窗口。")?;
        let origin=input["origin"].as_str().ok_or("缺少局部 CP 来源。")?;
        close_documents(app,CloseTarget::LocalReturn{id:id.into(),origin:origin.into()}).await?;
        return Ok(Value::Null);
    }
    let _operation=host.document_gate.lock().await;
    if host.closing.load(Ordering::SeqCst){return Err("应用正在关闭。".into());}
    if action=="cp-preview"{
        if caller!=Role::Document{return Err("只能从作品打开 CP 预览。".into());}
        let id=document_id(&view).ok_or("作品已关闭。")?;
        mutable_document(&host,id)?;
        let phase=match input["phase"].as_str(){Some("before")=>"before",Some("after")=>"after",_=>return Err("CP 类型无效。".into())};
        let token=input["token"].as_str().filter(|s|valid_id(s)).ok_or("预览标识无效。")?;
        let guide=input["tutorial"].as_bool()==Some(true);
        let name=if guide{format!("cp-guide-{token}")}else{format!("cp-{id}-{phase}")};
        if guide{super::tutorial::reserve(&app,&host,view.label(),&name,token)?;}
        let url:tauri::Url=format!("{}/?cpPreview={token}{}",host.origin,if guide{"&tutorial=1"}else{""}).parse().map_err(|_|"预览地址无效。")?;
        if let Some(existing)=app.get_webview_window(&name){
            if existing.url().map_err(|e|e.to_string())?==url{
                existing.unminimize().map_err(|e|e.to_string())?;
                existing.set_focus().map_err(|e|e.to_string())?;
                return Ok(Value::Null);
            }
            existing.destroy().map_err(|e|e.to_string())?;
        }
        let allowed=url.clone();
        let mut builder=WebviewWindowBuilder::new(&app,&name,WebviewUrl::External(url))
            .title(if phase=="before"{"操作前 CP"}else{"操作后 CP"}).inner_size(620.,640.).min_inner_size(260.,240.)
            .data_directory(runtime_root().join("profile")).disable_drag_drop_handler()
            .on_navigation(move|u|*u==allowed)
            .on_new_window(|_,_|tauri::webview::NewWindowResponse::Deny)
            .on_permission_request(|_,_|tauri::webview::PermissionResponse::Deny).on_download(|_,_|false);
        if let Some(args)=browser_args(){builder=builder.additional_browser_args(&args);}
        let preview=builder.decorations(false).shadow(true).always_on_top(true)
            .initialization_script("window.cpWindowAction=(action)=>window.__TAURI_INTERNALS__.invoke('desktop_cp_window',{action});")
            .build().map_err(|e|e.to_string())?;
        let owner=view.clone();
        let notification=format!("window.dispatchEvent(new CustomEvent('cp-preview-closed',{{detail:{}}}))",json!(token));
        preview.on_window_event(move |event|if matches!(event,WindowEvent::Destroyed){let _=owner.eval(&notification);});
        return Ok(Value::Null);
    }
    if action=="activate"{let id=input["id"].as_str().ok_or("缺少作品标识。")?;if caller==Role::Document&&document_id(&view)!=Some(id){return Err("不能激活其它作品。".into());}let d=mutable_document(&host,id)?;
        if caller==Role::Document&&!d.active{return Ok(Value::Null);}
        let changed={let mut r=host.documents.lock().unwrap();mark_active(&mut r,id)?};
        // A native focus event from the active child is an acknowledgement, not a
        // new activation: avoid focus -> invoke -> focus and global broadcasts.
        if !changed&&caller==Role::Document{return Ok(Value::Null);}
        if let Some(v)=app.get_webview(&label(id)){let _=v.window().set_focus();if d.visible{let _=v.set_focus();}}
        if changed{publish(&app);}return Ok(Value::Null);
    }
    let window_id=view.window().label().to_string();
    // The shell must be able to reveal an inactive tab's confirmation while
    // its membership and business commands are locked by CloseReservation.
    if action!="bounds"{open_host(&host,&window_id)?;}
    if action=="library-identity"{
        let id=document_id(&view).ok_or("文档窗口未就绪。")?;
        let key=library_key(&input["key"])?;
        let mut r=host.documents.lock().unwrap();
        if key.is_some()&&r.documents.values().any(|d|d.id!=id&&d.library_key.as_deref()==key){return Err("该文件已打开。".into());}
        r.documents.get_mut(id).ok_or("作品已关闭。")?.library_key=key.map(str::to_owned);
        return Ok(Value::Null);
    }
    if action=="focus-origin"{
        let doc=mutable_document(&host,document_id(&view).ok_or("需要 CP 编辑窗口。")?)?;
        let origin=mutable_document(&host,doc.return_to.as_ref().ok_or("此编辑器没有关联来源窗口。")?.id())?;
        focus_document(&app,&origin)?;return Ok(Value::Null);
    }
    if action=="open-workspace" {
        if caller==Role::Document {mutable_document(&host,document_id(&view).unwrap())?;}
        let workspace=input["workspace"].as_str().filter(|v|matches!(*v,"edit"|"design"|"tess"|"sim"|"diagram"|"precrease"|"generate")).ok_or("工作区无效。")?;
        let transfer=input["transfer"].as_str();
        if transfer.is_some_and(|token|!valid_id(token)){return Err("工作区传递标识无效。".into());}
        let key=library_key(&input["libraryKey"])?;
        if let Some(key)=key{
            let existing={let r=host.documents.lock().unwrap();r.documents.values().find(|d|d.library_key.as_deref()==Some(key)).cloned()};
            if let Some(existing)=existing{
                mutable_document(&host,&existing.id)?;
                focus_document(&app,&existing)?;
                if let Some(child)=app.get_webview(&label(&existing.id)){let _=child.eval("window.dispatchEvent(new Event('zhezhi-file-already-open'))");}
                return Ok(json!({"id":existing.id,"windowId":existing.window_id,"alreadyOpen":true}));
            }
        }
        let required_source=match &input["returnToOrigin"] {
            Value::Null|Value::Bool(false)=>None,
            Value::Bool(true)=>Some("diagram"),
            Value::String(kind) if kind=="local-cp"=>Some("edit"),
            _=>return Err("CP 返回类型无效。".into()),
        };
        let origin=if let Some(required)=required_source {
            let id=document_id(&view).ok_or("需要来源作品窗口。")?;
            let source=mutable_document(&host,id)?;
            if workspace!="edit"||source.workspace!=required||(required=="edit"&&source.home){return Err("CP 返回目标无效。".into());}
            Some(if required=="edit"{ReturnOrigin::LocalCP(id.into())}else{ReturnOrigin::Diagram(id.into())})
        }else{None};
        let initial=initial_command(json!({"initialCommand":input["initialCommand"]}))?;
        // Only plain navigation may reactivate a tool. Transfers and startup
        // commands must be delivered to a newly created view.
        if workspace=="generate"&&initial.is_none()&&transfer.is_none()&&key.is_none()&&origin.is_none(){
            let existing=generator_in_window(&host.documents.lock().unwrap(),&window_id);
            if let Some(existing)=existing{
                mutable_document(&host,&existing.id)?;
                focus_document(&app,&existing)?;
                // Re-enter the tool even if its library overlay was showing when the user left.
                if let Some(child)=app.get_webview(&label(&existing.id)){let _=child.eval("window.dispatchEvent(new Event('zhezhi-file-already-open'))");}
                return Ok(json!({"id":existing.id,"windowId":existing.window_id,"alreadyOpen":true}));
            }
        }
        let new_host=origin.is_some();
        let target=if new_host{
            let id=format!("window-{}",Uuid::new_v4());
            create_host(&app,&id,workspace)?;
            id
        }else{window_id};
        match create_document(&app,&target,workspace,false,initial,transfer,key,origin) {
            Ok(id)=>return Ok(json!({"id":id,"windowId":target})),
            Err(error)=>{
                if new_host{
                    host.documents.lock().unwrap().windows.remove(&target);
                    if let Some(window)=app.get_window(&target){let _=window.destroy();}
                }
                publish(&app);return Err(error);
            }
        }
    }
    shell_only(&view,&host)?;
    match action.as_str(){
        "detach"|"attach"=>{
            let id=input["id"].as_str().ok_or("缺少作品标识。")?;
            let target=if action=="attach"{Some(input["targetWindowId"].as_str().ok_or("缺少目标窗口标识。")?)}else{None};
            move_tab(&app,id,&window_id,target).await
        },
        "bounds"=>{let rects:Vec<RectInput>=serde_json::from_value(input["rects"].clone()).map_err(|_|"作品视口无效。")?;let parent=view.window();let physical=parent.inner_size().map_err(|e|e.to_string())?;if physical.width==0||physical.height==0{return Ok(Value::Null);}let viewport=CssViewport::read(&input)?;let mut seen=HashSet::new();
            for rect in &rects{let r=host.documents.lock().unwrap();let d=r.documents.get(&rect.id).ok_or("作品已关闭。")?;if d.window_id!=window_id||!seen.insert(rect.id.clone()){return Err("作品不属于当前窗口或重复出现。".into());}validate_bounds(&Bounds{x:rect.x,y:rect.y,width:rect.width,height:rect.height},rect.visible,(viewport.width,viewport.height))?;}
            let mut changed=false;
            for rect in rects{let b=Bounds{x:rect.x,y:rect.y,width:rect.width,height:rect.height};let existing={host.documents.lock().unwrap().documents.get(&rect.id).cloned().unwrap()};let metadata_changed=existing.bounds.as_ref()!=Some(&b)||existing.visible!=rect.visible;
                let child=app.get_webview(&label(&rect.id)).ok_or("作品视图已关闭。")?;
                if !rect.visible{child.hide().map_err(|e|e.to_string())?;}if rect.width>=1.&&rect.height>=1.{child.set_bounds(viewport.rect(&b,physical)).map_err(|e|e.to_string())?;}if rect.visible{
                    child.show().map_err(|e|e.to_string())?;
                    if !existing.visible&&(existing.active||existing.home)&&parent.is_focused().unwrap_or(false){let _=child.set_focus();}
                }
                if metadata_changed{let mut r=host.documents.lock().unwrap();if let Some(d)=r.documents.get_mut(&rect.id){d.visible=rect.visible;d.bounds=Some(b);changed=true;}}}
            if changed{host.documents.lock().unwrap().revision+=1;publish(&app);}Ok(Value::Null)},
        "command"=>{let id=input["id"].as_str().ok_or("缺少作品标识。")?;let command=input["command"].as_str().filter(|v|command_valid(v)).ok_or("不支持此作品操作。")?;let d=mutable_document(&host,id)?;if d.window_id!=window_id{return Err("只能操作当前窗口的作品。".into());}if !d.ready||!d.handler_ready{return Err("作品仍在准备，请稍后操作。".into());}let child=app.get_webview(&label(id)).ok_or("作品已关闭。")?;child.eval(format!("window.__zhezhiDocumentCommand?.({});",json!(command))).map_err(|e|e.to_string())?;Ok(Value::Null)},
        _=>Err("不支持此作品窗口操作。".into())
    }
}
#[derive(Debug,Copy,Clone,PartialEq,Eq)]
enum CloseAnswer { Waiting, Cancel, Saved, Discard, Unavailable }

struct CloseQuestion {
    token: String,
    owner: String,
    sender: tokio::sync::watch::Sender<CloseAnswer>,
    save_picker_used: bool,
}

#[derive(serde::Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub(super) struct CloseSave {
    request_id: String,
    token: String,
}

// Saving a generated design always requires a destination. During close only
// this live question's owner may acquire that picker, exactly once. A picker
// grant is never a close decision or evidence that a write succeeded.
pub(super) fn take_generator_close_save(r:&mut Registry,owner:&str,request:&CloseSave)->bool{
    let Some(id)=owner.strip_prefix("doc-") else {return false;};
    if !r.closing_documents.contains(id)||!r.documents.get(id).is_some_and(|d|d.workspace=="generate"&&!d.home){return false;}
    let Some(question)=r.decisions.get_mut(&request.request_id) else {return false;};
    if question.owner!=owner||question.token!=request.token||question.save_picker_used||question.sender.is_closed(){return false;}
    question.save_picker_used=true;
    true
}

// The probe and the user's decision have different types and independent IDs.
// A "clean" probe, a heartbeat or a message from a sibling can never discard.
fn answer_question(r:&mut Registry,owner:&str,key:&str,value:&str)->Result<(),String>{
    let question=r.decisions.get(key).filter(|q|q.owner==owner)
        .ok_or("关闭确认已过期，或不属于当前作品。")?;
    let answer=match value {
        "waiting"=>CloseAnswer::Waiting, "cancel"=>CloseAnswer::Cancel,
        "discard"=>CloseAnswer::Discard, "saved"=>CloseAnswer::Saved,
        "unavailable"=>CloseAnswer::Unavailable,
        _=>return Err("不支持的关闭选择。".into()),
    };
    question.sender.send(answer).map_err(|_|"关闭确认已经结束。")?;
    if answer!=CloseAnswer::Waiting {r.decisions.remove(key);}
    Ok(())
}

async fn ask_document(app:&AppHandle,id:&str,token:&str)->CloseAnswer{
    let host=app.state::<Host>();
    let Some(doc)=host.documents.lock().unwrap().documents.get(id).cloned() else {return CloseAnswer::Cancel};
    let owner=label(id);
    let Some(view)=app.get_webview(&owner) else {return CloseAnswer::Unavailable};
    // Do not require native keyboard focus (another app can own it).
    let _=focus_document(app,&doc);
    let key=Uuid::new_v4().to_string();
    let (sender,mut rx)=tokio::sync::watch::channel(CloseAnswer::Waiting);
    host.documents.lock().unwrap().decisions.insert(key.clone(),CloseQuestion{token:token.into(),owner,sender,save_picker_used:false});
    let request=json!({"requestId":key,"token":token,"busy":document_has_active_work(&host,id),"title":doc.title});
    let result=if view.eval(format!("window.__zhezhiDecideClose?.({request});")).is_err(){
        CloseAnswer::Unavailable
    }else{
        // No user deadline. The owner pulses while a prompt or a save is live.
        // A crashed or navigated view releases the reservation without consent.
        loop{
            if !matches!(tokio::time::timeout(Duration::from_secs(45),rx.changed()).await,Ok(Ok(()))){
                break CloseAnswer::Cancel;
            }
            let value=*rx.borrow_and_update();
            if value!=CloseAnswer::Waiting{break value;}
        }
    };
    host.documents.lock().unwrap().decisions.remove(&key);
    result
}

#[derive(Default)]
struct Attention { dirty:Vec<String>,unresponsive:bool }
async fn probe(app:&AppHandle,ids:&[String],token:&str)->Attention{
    let host=app.state::<Host>();let mut tasks=tokio::task::JoinSet::new();let mut requests=Vec::new();
    for id in ids{
        let owner=label(id);let request=Uuid::new_v4().to_string();let (tx,rx)=oneshot::channel();
        host.close_replies.lock().unwrap().insert(request.clone(),CloseReply{owner:owner.clone(),sender:tx});
        requests.push(request.clone());
        if let Some(view)=app.get_webview(&owner){
            let _=view.eval(format!("window.__zhezhiBeforeClose?.({},{});",json!(request),json!(token)));
        }
        let id=id.clone();
        tasks.spawn(async move{(id,tokio::time::timeout(Duration::from_secs(4),rx).await.ok().and_then(Result::ok))});
    }
    let mut needs=Attention::default();
    while let Some(result)=tasks.join_next().await{
        match result{
            Ok((id,Some(dirty)))=>if dirty||document_has_active_work(&host,&id){needs.dirty.push(id);},
            _=>needs.unresponsive=true,
        }
    }
    for request in requests{host.close_replies.lock().unwrap().remove(&request);}
    // Prompt visibly active documents first, regardless of the order of replies.
    let r=host.documents.lock().unwrap();
    needs.dirty.sort_by_key(|id|(!r.documents.get(id).is_some_and(|d|d.active),id.clone()));
    needs
}

async fn confirm_pending(app:&AppHandle,ids:&[String],token:&str)->bool{
    let needs=probe(app,ids,token).await;
    if !needs.unresponsive&&needs.dirty.is_empty(){return true;}
    #[cfg(debug_assertions)]match std::env::var("ZHEZHI_TAURI_TEST_CLOSE_CHOICE").as_deref(){
        Ok("accept")=>return true,Ok("cancel")=>return false,_=>{}
    }
    let mut emergency=needs.unresponsive;
    for id in &needs.dirty{
        match ask_document(app,id,token).await {
            CloseAnswer::Discard=>{},
            CloseAnswer::Saved=>{
                // Re-run every beforeunload guard. A save request or a button
                // click by itself is never evidence that all work was saved.
                let check=probe(app,std::slice::from_ref(id),token).await;
                if check.unresponsive||!check.dirty.is_empty(){return false;}
            },
            CloseAnswer::Unavailable=>emergency=true,
            CloseAnswer::Cancel|CloseAnswer::Waiting=>return false,
        }
    }
    if !emergency{return true;}
    // Only a genuinely unavailable renderer needs the native escape hatch.
    let host=app.state::<Host>();
    let parent={let r=host.documents.lock().unwrap();ids.iter().find_map(|id|r.documents.get(id).map(|d|d.window_id.clone()))}.and_then(|id|app.get_window(&id));
    tauri::async_runtime::spawn_blocking(move||{
        let mut dialog=rfd::MessageDialog::new().set_title("作品暂时未响应")
            .set_description("部分作品无法显示确认窗口。强制关闭会停止计算，未保存的修改可能丢失。\n\n是否不保存并关闭？")
            .set_level(rfd::MessageLevel::Warning).set_buttons(rfd::MessageButtons::OkCancelCustom(CLOSE_CONFIRM_LABEL.into(),"继续编辑".into()));
        if let Some(parent)=&parent{dialog=dialog.set_parent(parent);}
        close_confirmation_accepted(&dialog.show())
    }).await.unwrap_or(false)
}
fn document_has_active_work(host:&Host,id:&str)->bool{
    let owner=label(id);
    host.exports.has_owner(&owner)||host.picker_owner.lock().unwrap().as_deref()==Some(owner.as_str())||
        host.documents.lock().unwrap().documents.get(id).is_some_and(|d|d.busy||d.saving)
}
enum CloseTarget { Document(String), Window(String), Application, LocalReturn{id:String,origin:String} }
async fn close_documents(app:AppHandle,target:CloseTarget)->Result<(),String>{
    let host=app.state::<Host>();
    let (mut ids,mut windows,all,return_origin)=match target {
        CloseTarget::Document(id)=>(vec![id],vec![],false,None),
        CloseTarget::Window(id)=>(vec![],vec![id],false,None),
        CloseTarget::Application=>(vec![],vec![],true,None),
        CloseTarget::LocalReturn{id,origin}=>(vec![id],vec![],false,Some(origin)),
    };
    {let _gate=host.document_gate.lock().await;let mut r=host.documents.lock().unwrap();
        if r.closing_application{return Err("应用正在等待关闭确认。".into());}
        if let Some(origin)=&return_origin{
            if !r.documents.get(&ids[0]).is_some_and(|doc|doc.is_local_cp_from(origin)){
                return Err("当前作品与局部 CP 来源不匹配。".into());
            }
        }
        if all{windows=r.windows.keys().cloned().collect();}
        if !windows.is_empty(){if windows.iter().any(|id|!r.windows.contains_key(id)){return Err("窗口已关闭。".into());}ids=r.documents.values().filter(|d|windows.contains(&d.window_id)).map(|d|d.id.clone()).collect();}
        if ids.iter().any(|id|r.closing_documents.contains(id))||windows.iter().any(|id|r.closing_windows.contains(id)){return Err("窗口正在等待关闭确认。".into());}
        if all{r.closing_application=true;}for id in &ids{r.closing_documents.insert(id.clone());}for id in &windows{r.closing_windows.insert(id.clone());}}
    let token=Uuid::new_v4().to_string();
    let _reservation=CloseReservation{app:app.clone(),ids:ids.clone(),windows:windows.clone(),all,token:token.clone()};
    let accepted=if return_origin.is_some(){
        // Both return buttons explicitly dispose of this temporary document.
        // No other tab can be included, and active file work must finish first.
        if document_has_active_work(&host,&ids[0]){return Err("请在当前操作结束后返回。".into());}
        true
    }else{confirm_pending(&app,&ids,&token).await};
    let _gate=host.document_gate.lock().await;
    if accepted{
        for id in &ids{
            for phase in ["before","after"]{if let Some(preview)=app.get_webview_window(&format!("cp-{id}-{phase}")){preview.destroy().map_err(|e|e.to_string())?;}}
            let owner=label(id);let exports=host.exports.clone();let _=tauri::async_runtime::spawn_blocking(move||exports.cancel_owner(&owner)).await;if let Some(view)=app.get_webview(&label(id)){view.close().map_err(|e|e.to_string())?;}host.backend.release_document_workers(id);
            let mut r=host.documents.lock().unwrap();if let Some(d)=r.documents.remove(id){if let Some(w)=r.windows.get_mut(&d.window_id){w.document_ids.retain(|v|v!=id);if w.active_id.as_ref()==Some(id){w.active_id=w.document_ids.last().cloned();}}}}
        // Decide after removing the tabs under the operation lock. A second tab
        // may have opened or finished closing while the confirmation was pending.
        if windows.is_empty(){
            let r=host.documents.lock().unwrap();
            windows.extend(r.windows.values().filter(|w|w.id!="main"&&w.document_ids.is_empty()).map(|w|w.id.clone()));
        }
        for id in &windows{host.documents.lock().unwrap().windows.remove(id);if let Some(window)=app.get_window(id){window.destroy().map_err(|e|e.to_string())?;}}
    }else{activity(&host,"desktop.close.wait",json!({"reason":"unsaved-or-unresponsive","result":"cancelled"}));}
    {let mut r=host.documents.lock().unwrap();for id in &ids{r.closing_documents.remove(id);}for id in &windows{r.closing_windows.remove(id);}r.revision+=1;
        let active=r.windows.values().filter_map(|w|w.active_id.clone()).collect::<HashSet<_>>();for doc in r.documents.values_mut(){doc.active=active.contains(&doc.id);}}
    drop(_reservation);
    if let Some(origin)=return_origin{
        if let Ok(doc)=mutable_document(&host,&origin){let _=focus_document(&app,&doc);}
    }
    if host.documents.lock().unwrap().windows.is_empty(){if app.get_webview_window("tutorial-author").is_none(){request_exit(app.clone());}}else{publish(&app);deliver_ready_commands(&app);}Ok(())
}
pub(super) fn request_host_close(app:AppHandle,id:String){tauri::async_runtime::spawn(async move{let _=close_documents(app,CloseTarget::Window(id)).await;});}
pub(super) fn request_app_close(app:AppHandle){tauri::async_runtime::spawn(async move{let _=close_documents(app,CloseTarget::Application).await;});}

#[cfg(test)]mod tests{
    use super::*;
    #[tokio::test]
    async fn close_decisions_require_the_owning_webview_and_are_consumed_once(){
        let mut r=Registry::default();
        let (sender,mut rx)=tokio::sync::watch::channel(CloseAnswer::Waiting);
        r.decisions.insert("first".into(),CloseQuestion{owner:"doc-a".into(),token:"group".into(),sender,save_picker_used:false});
        assert!(answer_question(&mut r,"doc-b","first","discard").is_err());
        assert!(answer_question(&mut r,"doc-a","stale","saved").is_err());
        assert!(answer_question(&mut r,"doc-a","first","ok").is_err());
        assert!(!rx.has_changed().unwrap());
        answer_question(&mut r,"doc-a","first","waiting").unwrap();
        rx.changed().await.unwrap();
        assert_eq!(*rx.borrow_and_update(),CloseAnswer::Waiting);
        answer_question(&mut r,"doc-a","first","cancel").unwrap();
        rx.changed().await.unwrap();
        assert_eq!(*rx.borrow_and_update(),CloseAnswer::Cancel);
        assert!(answer_question(&mut r,"doc-a","first","discard").is_err());
        assert!(r.decisions.is_empty());
    }
    #[test]fn bounds_reject_nonfinite_outside_and_visible_empty_without_limiting_documents(){for b in [Bounds{x:f64::NAN,y:0.,width:1.,height:1.},Bounds{x:0.,y:0.,width:2000.,height:1.},Bounds{x:0.,y:0.,width:0.,height:0.}]{assert!(validate_bounds(&b,true,(1440.,1000.)).is_err());}assert!(validate_bounds(&Bounds{x:0.,y:96.,width:1440.,height:904.},true,(1440.,1000.)).is_ok());}
    #[test]
    fn css_panes_cover_client_pixels_across_zoom_and_dpi_changes(){
        for (width,height,client_width,client_height) in [(1920.,1080.,3840,2160),(1280.,720.,1920,1080),(1920.,1080.,1920,1080),(901.,601.,1577,1052)]{
            let viewport=CssViewport{width,height};
            let client=PhysicalSize::new(client_width,client_height);
            let r=viewport.rect(&Bounds{x:0.,y:46.,width,height:height-66.},client);
            let p=r.position.to_physical::<i32>(1.);
            let s=r.size.to_physical::<u32>(1.);
            assert_eq!(s.width,client.width);
            assert_eq!(p.y,(46./height*client_height as f64).round() as i32);
            assert_eq!(p.y+s.height as i32,((height-20.)/height*client.height as f64).round() as i32);
            let edge=width/3.;
            let left=viewport.rect(&Bounds{x:0.,y:0.,width:edge,height},client);
            let right=viewport.rect(&Bounds{x:edge,y:0.,width:width-edge,height},client);
            assert_eq!(left.size.to_physical::<u32>(1.).width,right.position.to_physical::<i32>(1.).x as u32);
        }
        assert!(CssViewport::read(&json!({"viewport":{"width":0,"height":720}})).is_err());
    }
    #[test]
    fn only_the_pending_generator_close_can_select_one_save_destination(){
        let mut r=fixture_registry();
        let (sender,_rx)=tokio::sync::watch::channel(CloseAnswer::Waiting);
        r.decisions.insert("live".into(),CloseQuestion{owner:"doc-two".into(),token:"group".into(),sender,save_picker_used:false});
        let request=CloseSave{request_id:"live".into(),token:"group".into()};
        r.closing_documents.insert("two".into());
        assert!(!take_generator_close_save(&mut r,"doc-two",&request));
        r.documents.get_mut("two").unwrap().workspace="generate".into();
        assert!(!take_generator_close_save(&mut r,"doc-one",&request));
        assert!(!take_generator_close_save(&mut r,"doc-two",&CloseSave{token:"other".into(),request_id:"live".into()}));
        assert!(!take_generator_close_save(&mut r,"doc-two",&CloseSave{token:"group".into(),request_id:"old".into()}));
        r.closing_documents.clear();
        assert!(!take_generator_close_save(&mut r,"doc-two",&request));
        r.closing_documents.insert("two".into());
        assert!(take_generator_close_save(&mut r,"doc-two",&request));
        assert!(!take_generator_close_save(&mut r,"doc-two",&request));
        assert_eq!(*r.decisions["live"].sender.borrow(),CloseAnswer::Waiting);
        answer_question(&mut r,"doc-two","live","cancel").unwrap();
        assert!(!take_generator_close_save(&mut r,"doc-two",&request));
    }
    #[test]fn generator_reuses_only_a_tool_in_the_same_window(){
        let mut registry=fixture_registry();
        assert!(command_valid("workspace:generate"));
        assert!(generator_in_window(&registry,"main").is_none());
        let doc=registry.documents.get_mut("two").unwrap();
        doc.workspace="generate".into();
        assert!(apply_metadata(doc,json!({"workspace":"generate","title":"创作工具","saveContext":"generate-file","hasEditorCP":false})).unwrap());
        assert_eq!(serde_json::to_value(&*doc).unwrap()["saveContext"],"generate-file");
        assert!(generator_in_window(&registry,"other").is_none());
        let tool=generator_in_window(&registry,"main").unwrap();
        assert!(mark_active(&mut registry,&tool.id).unwrap());
        assert_eq!(registry.windows["main"].active_id.as_deref(),Some("two"));
        assert!(!mark_active(&mut registry,&tool.id).unwrap());
    }
    #[test]fn document_commands_are_a_closed_vocabulary(){assert!(command_valid("workspace:diagram"));assert!(command_valid("workspace:precrease"));assert!(command_valid("save-artwork"));for c in ["eval","destroy","exit","workspace:other",""]{assert!(!command_valid(c));}}
    #[test]fn menu_rejects_duplicate_or_executable_payloads(){let item=|id:&str|MenuInput{id:id.into(),label:"项目".into(),enabled:None,checked:None,separator:None};assert!(validate_menu(&[item("save"),item("save")]).is_err());assert!(validate_menu(&[item("javascript:alert(1)")]).is_err());assert!(validate_menu(&[item("merge:11111111-1111-4111-8111-111111111111")]).is_ok());let mut shortcut=item("save");shortcut.label="保存\tCtrl+S".into();assert!(validate_menu(&[shortcut]).is_ok());let mut unsafe_label=item("save");unsafe_label.label="保存\n其它".into();assert!(validate_menu(&[unsafe_label]).is_err());}
    #[test]fn stable_document_id_and_label_are_not_native_parent_names(){let id=Uuid::new_v4().to_string();assert!(valid_id(&id));assert_eq!(label(&id),format!("doc-{id}"));assert!(!valid_id("main"));}
    #[tokio::test]async fn close_ack_cannot_consume_another_document_request(){let (tx,mut rx)=oneshot::channel();let replies=Mutex::new(HashMap::from([("request".into(),CloseReply{owner:"doc-owner".into(),sender:tx})]));assert!(!acknowledge_close(&replies,"doc-foreign","request",false));assert!(matches!(rx.try_recv(),Err(oneshot::error::TryRecvError::Empty)));assert!(acknowledge_close(&replies,"doc-owner","request",true));assert!(rx.await.unwrap());}
    #[test]fn invalid_metadata_is_atomic_and_cannot_change_document_identity(){let mut d=Document{save_context:None,saved_at:None,has_editor_cp:false,home:false,id:"id".into(),title:"before".into(),window_id:"main".into(),active:true,dirty:false,busy:false,saving:false,ready:true,workspace:"edit".into(),visible:true,bounds:None,library_key:None,return_to:None,handler_ready:true,pending_command:None};assert!(apply_metadata(&mut d,json!({"title":"after","workspace":"invalid"})).is_err());assert_eq!(d.title,"before");assert!(apply_metadata(&mut d,json!({"workspace":"diagram","dirty":true})).is_err());assert_eq!(d.workspace,"edit");assert!(!d.dirty);assert!(apply_metadata(&mut d,json!({"id":"other"})).is_err());assert_eq!(d.id,"id");assert!(!apply_metadata(&mut d,json!({"title":"before","workspace":"edit"})).unwrap());}
    fn fixture_document(id:&str,active:bool)->Document{Document{save_context:None,saved_at:None,has_editor_cp:false,home:false,id:id.into(),title:"作品".into(),window_id:"main".into(),active,dirty:false,busy:false,saving:false,ready:false,workspace:"edit".into(),visible:false,bounds:None,library_key:None,return_to:None,handler_ready:false,pending_command:None}}
    #[test]
    fn save_time_respects_context_replacement_and_partial_updates(){
        let mut doc=fixture_document("test",true);
        let time=1_800_000_000_000_u64;
        assert!(apply_metadata(&mut doc,json!({"saveContext":"crease-file","savedAt":time,"dirty":true})).unwrap());
        assert!(apply_metadata(&mut doc,json!({"busy":true})).unwrap());
        assert_eq!(serde_json::to_value(&doc).unwrap()["savedAt"],time);
        assert!(doc.dirty);
        assert!(apply_metadata(&mut doc,json!({"saveContext":"crease-file"})).unwrap());
        assert!(serde_json::to_value(&doc).unwrap().get("savedAt").is_none());
        assert!(apply_metadata(&mut doc,json!({"saveContext":"diagram-library","savedAt":time})).unwrap());
        assert!(apply_metadata(&mut doc,json!({"workspace":"edit"})).unwrap());
        assert!(doc.saved_at.is_none()&&doc.save_context.is_none()&&doc.dirty);
    }
    #[test]
    fn save_time_payload_cannot_smuggle_paths_or_mark_practice_as_saved(){
        let mut doc=fixture_document("test",true);
        for bad in [json!(null),json!(0),json!(-1),json!(false),json!(1.2),json!(253_402_300_800_000_u64),json!("C:/test.oriw"),json!({"path":"file"})]{
            assert!(apply_metadata(&mut doc,json!({"saveContext":"crease-file","savedAt":bad,"dirty":true})).is_err());
        }
        for bad in [json!({"savedAt":123}),json!({"savedAt":123,"saveContext":"practice"}),json!({"savedAt":123,"saveContext":"precrease-library"}),json!({"saveContext":"crease-file","savedAt":123,"path":"C:/test.zcp"})]{
            assert!(apply_metadata(&mut doc,bad).is_err());
        }
        assert!(doc.saved_at.is_none()&&doc.save_context.is_none()&&!doc.dirty);
    }
    #[test]
    fn save_context_roundtrips_without_changing_save_or_close_flags(){
        let mut doc=fixture_document("test",true);
        assert!(!apply_metadata(&mut doc,json!({"workspace":"edit","dirty":false})).unwrap());
        assert!(serde_json::to_value(&doc).unwrap().get("saveContext").is_none());
        for key in ["crease-library","crease-file","diagram-library","diagram-file","design-library","design-file",
                    "precrease-library","precrease-file","generate-file","artwork-library","artwork-file","artwork-json","practice"] {
            assert!(apply_metadata(&mut doc,json!({"saveContext":key})).unwrap());
            assert_eq!(serde_json::to_value(&doc).unwrap()["saveContext"],key);
            assert!(!apply_metadata(&mut doc,json!({"saveContext":key})).unwrap());
            assert!(!doc.saving&&!doc.dirty&&!doc.busy);
        }
        assert!(apply_metadata(&mut doc,json!({"dirty":true})).unwrap());
        assert_eq!(serde_json::to_value(&doc).unwrap()["saveContext"],"practice");
        assert!(apply_metadata(&mut doc,json!({"workspace":"edit"})).unwrap());
        assert!(serde_json::to_value(&doc).unwrap().get("saveContext").is_none());
        assert!(doc.dirty);
    }
    #[test]
    fn save_context_rejects_arbitrary_payloads_before_any_mutation(){
        let mut doc=fixture_document("test",true);
        apply_metadata(&mut doc,json!({"saveContext":"crease-file"})).unwrap();
        let before=serde_json::to_value(&doc).unwrap();
        for invalid in [json!("C:/private/test.oriw"),json!("artwork"),json!(false),json!(null),json!({"practice":null})]{
            assert!(apply_metadata(&mut doc,json!({"saveContext":invalid,"title":"changed","dirty":true})).is_err());
        }
        assert!(apply_metadata(&mut doc,json!({"saveContext":"practice","path":"file"})).is_err());
        assert_eq!(serde_json::to_value(&doc).unwrap(),before);
    }
    #[test]
    fn editor_cp_presence_is_published_and_cleared_independently_of_the_tab_title(){
        let mut doc=fixture_document("test",false);
        assert_eq!(serde_json::to_value(&doc).unwrap()["hasEditorCP"],false);
        assert!(apply_metadata(&mut doc,json!({"hasEditorCP":true})).unwrap());
        assert_eq!(serde_json::to_value(&doc).unwrap()["hasEditorCP"],true);
        assert!(apply_metadata(&mut doc,json!({"hasEditorCP":false})).unwrap());
        assert!(!doc.has_editor_cp);
    }
    fn fixture_registry()->Registry{let mut r=Registry::default();r.windows.insert("main".into(),HostWindow{workspace:"edit".into(),id:"main".into(),title:"主窗口".into(),document_ids:vec!["one".into(),"two".into()],active_id:Some("one".into()),layout:"tabs".into(),ready:false,recovery:ShellRecovery::default()});r.documents.insert("one".into(),fixture_document("one",true));r.documents.insert("two".into(),fixture_document("two",false));r}
    #[test]
    fn explicit_return_is_limited_to_the_local_cp_child_and_its_recorded_origin(){
        let mut d=fixture_document("child",true);
        assert!(!d.is_local_cp_from("parent"));
        d.return_to=Some(ReturnOrigin::Diagram("parent".into()));
        assert!(!d.is_local_cp_from("parent"));
        d.return_to=Some(ReturnOrigin::LocalCP("parent".into()));
        assert!(!d.is_local_cp_from("other"));
        assert!(d.is_local_cp_from("parent"));
        d.home=true;
        assert!(!d.is_local_cp_from("parent"));
    }
    #[test]
    fn moving_a_tab_back_and_forth_preserves_its_session_and_updates_both_active_tabs() {
        let mut r=fixture_registry();
        let mut second=r.windows["main"].clone();
        second.id="small".into();second.active_id=None;second.document_ids.clear();
        r.windows.insert("small".into(),second);
        let d=r.documents.get_mut("one").unwrap();
        d.dirty=true;d.busy=true;d.handler_ready=true;d.ready=true;d.visible=true;
        d.library_key=Some("bound-file".into());
        d.bounds=Some(Bounds{x:0.,y:80.,width:900.,height:600.});
        record_tab_move(&mut r,"one","main","small");
        assert_eq!(r.windows["main"].active_id.as_deref(),Some("two"));
        assert!(r.documents["two"].active);
        assert_eq!(r.windows["small"].active_id.as_deref(),Some("one"));
        let moved=&r.documents["one"];
        assert!(moved.active&&moved.dirty&&moved.busy&&moved.ready&&moved.handler_ready);
        assert_eq!(moved.library_key.as_deref(),Some("bound-file"));
        assert!(!moved.visible&&moved.bounds.is_none());
        record_tab_move(&mut r,"one","small","main");
        assert!(r.windows["small"].active_id.is_none()&&r.windows["small"].document_ids.is_empty());
        assert_eq!(r.windows["main"].document_ids,["two","one"]);
        assert_eq!(r.windows["main"].active_id.as_deref(),Some("one"));
        assert!(!r.documents["two"].active);
        assert_eq!(r.documents["one"].window_id,"main");
        assert_eq!(r.revision,2);
    }
    #[test]
    fn floating_tabs_fit_negative_coordinate_and_mixed_dpi_work_areas() {
        let origin=PhysicalPosition::new(-1920,-300);
        let (pos,size)=floating_rect(origin,PhysicalSize::new(1920,1040),1.5,PhysicalPosition::new(-2.,738.));
        assert_eq!(size,PhysicalSize::new(1440,832));
        assert_eq!(pos,PhysicalPosition::new(-1440,-92));
        let (pos,size)=floating_rect(origin,PhysicalSize::new(750,520),2.,PhysicalPosition::new(-1919.,-300.));
        assert_eq!(pos,origin);assert_eq!(size,PhysicalSize::new(750,520));
    }
    #[test]
    fn shell_crashes_require_a_healthy_interval_before_another_automatic_reload(){
        let start=std::time::Instant::now();
        let mut recovery=ShellRecovery::default();
        assert!(recovery.begin(start));
        assert!(!recovery.begin(start+Duration::from_secs(60)));
        recovery.mark_ready(start+Duration::from_secs(61));
        assert!(!recovery.begin(start+Duration::from_secs(62)));
        recovery.mark_ready(start+Duration::from_secs(65));
        recovery.mark_ready(start+Duration::from_secs(94));
        assert!(recovery.begin(start+Duration::from_secs(95)));
    }
    #[test]fn library_focus_does_not_create_or_select_a_file_tab(){
        let mut r=fixture_registry();
        let mut home=fixture_document("library",false);home.home=true;
        r.documents.insert("library".into(),home);
        assert!(!mark_active(&mut r,"library").unwrap());
        assert_eq!(r.windows["main"].active_id.as_deref(),Some("one"));
        let w=r.windows.get_mut("main").unwrap();
        w.document_ids.clear();w.active_id=None;
        assert!(!mark_active(&mut r,"library").unwrap());
        assert!(r.windows["main"].active_id.is_none());
        assert!(r.windows["main"].document_ids.is_empty());
    }
    #[test]fn unchanged_activation_is_idempotent_and_cannot_advance_global_revision(){let mut r=fixture_registry();assert!(!mark_active(&mut r,"one").unwrap());assert_eq!(r.revision,0);assert!(mark_active(&mut r,"two").unwrap());assert_eq!(r.revision,1);assert!(!r.documents["one"].active);assert!(r.documents["two"].active);for _ in 0..1000{assert!(!mark_active(&mut r,"two").unwrap());}assert_eq!(r.revision,1);}
    #[test]fn initial_commands_wait_for_listener_public_readiness_and_native_shell_then_deliver_once(){let mut r=fixture_registry();r.documents.get_mut("one").unwrap().pending_command=Some("open".into());assert!(take_ready_commands(&mut r).is_empty());r.documents.get_mut("one").unwrap().handler_ready=true;assert!(take_ready_commands(&mut r).is_empty());r.windows.get_mut("main").unwrap().ready=true;assert!(take_ready_commands(&mut r).is_empty());r.documents.get_mut("one").unwrap().ready=true;assert_eq!(take_ready_commands(&mut r),vec![("doc-one".into(),"open".into())]);assert!(take_ready_commands(&mut r).is_empty());let json=serde_json::to_value(&r.documents["one"]).unwrap();assert!(json.get("handler_ready").is_none()&&json.get("pending_command").is_none());}
    #[test]fn initial_command_input_is_closed_and_closing_documents_keep_their_pending_action(){assert_eq!(initial_command(json!({"initialCommand":"new"})).unwrap(),Some("new".into()));assert_eq!(initial_command(json!({})).unwrap(),None);for input in [json!({"initialCommand":"eval"}),json!({"initialCommand":"save"}),json!({"targetWindowId":"other"})]{assert!(initial_command(input).is_err());}let mut r=fixture_registry();r.windows.get_mut("main").unwrap().ready=true;let d=r.documents.get_mut("one").unwrap();d.ready=true;d.handler_ready=true;d.pending_command=Some("new".into());r.closing_documents.insert("one".into());assert!(take_ready_commands(&mut r).is_empty());r.closing_documents.clear();assert_eq!(take_ready_commands(&mut r).len(),1);}
}
