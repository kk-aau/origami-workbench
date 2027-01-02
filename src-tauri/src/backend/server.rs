use super::{ApiError,activity::ActivityLog,artwork::ArtworkRecovery,projects::ProjectStore,storage::Storage,tess::TessWorker};
use axum::{body::{Body,to_bytes},extract::{DefaultBodyLimit,Request,State},http::{header,HeaderMap,HeaderValue,Method,StatusCode},response::{IntoResponse,Response},routing::any,Json,Router};
use serde_json::{json,Value};
use std::{collections::HashMap,net::SocketAddr,path::{Component,PathBuf},sync::Arc};
use tokio::{net::TcpListener,sync::{oneshot,Mutex},task::JoinHandle};
use uuid::Uuid;
use super::document_workers::DocumentWorkers;
use super::diagram_open_cache;

const CORIGAMI_WORKER: &str = "/corigami/worker.js";
const JS_MIME: &str = "text/javascript; charset=utf-8";
const WASM_WORKER_CSP: &str = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'";
const APP_CSP: &str = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' ipc: http://ipc.localhost; object-src 'none'; base-uri 'none'; frame-src 'self'";

// Match the emitted Vite entry, never a chunk, source map or nested path.
fn cp_detect_worker_name(name: &str) -> bool {
    name.strip_prefix("cpDetect.worker-")
        .and_then(|s| s.strip_suffix(".js"))
        .is_some_and(|hash| hash.len() == 8 && hash.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-')))
}

fn wasm_worker_route(route: &str) -> bool {
    route == CORIGAMI_WORKER || route.strip_prefix("/assets/").is_some_and(cp_detect_worker_name)
}

#[derive(Clone,Debug)]
pub struct ServerConfig{pub data_root:PathBuf,pub dist_dir:PathBuf,pub engine_executable:PathBuf,pub engine_args:Vec<String>,pub version:String,pub native_dialogs:bool,pub port:u16}
pub struct AppState{
    diagram_cache_dir:PathBuf,diagram_cache_gate:Mutex<()>,
    pub storage:Storage,pub activity:ActivityLog,pub tess:TessWorker,pub design:TessWorker,pub token:String,
    pub version:String,pub native_dialogs:bool,pub port:u16,pub dist_dir:PathBuf,
    projects:ProjectStore,artwork:ArtworkRecovery,document_gate:Mutex<()>,library_gate:Mutex<()>,document_workers:DocumentWorkers,
}
impl AppState {
    /// Called only after a native document is actually closed, never on a tab
    /// switch or reparent. Retired UUIDs reject delayed requests permanently.
    pub fn release_document_workers(&self,owner:&str){self.document_workers.release(owner);}
}
pub struct RunningServer{pub address:SocketAddr,pub state:Arc<AppState>,shutdown:Option<oneshot::Sender<()>>,task:Option<JoinHandle<()>>}
impl RunningServer{
    pub async fn shutdown(&mut self){
        if self.shutdown.is_none()&&self.task.is_none(){return;}
        // Stop accepting work before draining existing requests or closing logs.
        if let Some(tx)=self.shutdown.take(){let _=tx.send(());}
        self.state.document_workers.shutdown().await;
        self.state.tess.stop().await;
        self.state.design.stop().await;
        if let Some(mut task)=self.task.take(){if tokio::time::timeout(std::time::Duration::from_secs(3),&mut task).await.is_err(){task.abort();let _=task.await;}}
        finish_shutdown_log(self.state.activity.clone()).await;
    }
}

async fn finish_shutdown_log(activity:ActivityLog){
    let (finished,completion)=oneshot::channel();
    // A native thread is intentional: Tokio waits for started spawn_blocking
    // tasks when its runtime drops. A mutex or disk stall in such a task could
    // otherwise make the headless CLI hang after shutdown() had timed out.
    // This worker is detached only after its bounded wait; process teardown
    // never waits for it, while the ordinary path still writes and flushes.
    let worker=std::thread::Builder::new().name("zhezhi-shutdown-log".into()).spawn(move||{
        let append_error=activity.append(&json!({"action":"service.stop","level":"info","details":{"status":"stopped"}})).err();
        let flush_error=activity.flush().err();
        let _=finished.send(append_error.or(flush_error));
    });
    match worker{
        Ok(_worker)=>match tokio::time::timeout(std::time::Duration::from_millis(750),completion).await{
            Ok(Ok(Some(error)))=>eprintln!("关闭日志暂不可用：{error}"),
            Ok(Ok(None))=>{},
            Ok(Err(_))=>eprintln!("关闭日志任务意外结束，程序继续退出。"),
            Err(_)=>eprintln!("关闭日志等待已超时，程序继续退出；已提交的工程与日志仍保留。"),
        },
        Err(error)=>eprintln!("无法启动关闭日志任务，程序继续退出：{error}"),
    }
}
pub async fn start(config:ServerConfig)->Result<RunningServer,Box<dyn std::error::Error+Send+Sync>>{
    let diagram_cache_dir=config.data_root.join("cache").join("diagram-contacts");
    let storage=Storage::new(config.data_root,config.native_dialogs)?;
    let token=format!("{}{}",Uuid::new_v4().simple(),Uuid::new_v4().simple());
    let activity=ActivityLog::new(storage.clone(),config.version.clone(),vec![token.clone()]);
    let listener=TcpListener::bind(("127.0.0.1",config.port)).await?;let address=listener.local_addr()?;
    let tess=TessWorker::new(config.engine_executable,config.engine_args);let design=TessWorker::design(std::env::current_exe()?);
    let document_workers=DocumentWorkers::new(tess.clone(),design.clone());
    let state=Arc::new(AppState{projects:ProjectStore::new(storage.clone()),artwork:ArtworkRecovery::new(storage.clone()),document_gate:Mutex::new(()),library_gate:Mutex::new(()),document_workers,storage,activity,
        diagram_cache_dir,diagram_cache_gate:Mutex::new(()),tess,design,token,version:config.version,native_dialogs:config.native_dialogs,port:address.port(),dist_dir:config.dist_dir});
    let app=Router::new().fallback(any(handle)).layer(DefaultBodyLimit::disable()).with_state(state.clone());
    let (stop,stopped)=oneshot::channel();
    let task=tokio::spawn(async move{let _=axum::serve(listener,app).with_graceful_shutdown(async{let _=stopped.await;}).await;});
    let _=state.activity.append(&json!({"action":"service.start","level":"info","details":{"version":state.version,"runtime":"rust"}}));
    println!("折纸工坊已启动：http://127.0.0.1:{}",address.port());
    Ok(RunningServer{address,state,shutdown:Some(stop),task:Some(task)})
}

fn json_response(v:Value)->Response{let mut r=Json(v).into_response();r.headers_mut().insert(header::CACHE_CONTROL,HeaderValue::from_static("no-store"));r}
fn token(headers:&HeaderMap)->Option<&str>{headers.get("x-zhezhi-token").and_then(|v|v.to_str().ok())}
async fn body(request:Request,limit:Option<usize>,activity:bool)->Result<Value,ApiError>{
    let bytes=to_bytes(request.into_body(),limit.unwrap_or(usize::MAX)).await.map_err(|_|ApiError::new(413,if activity{"操作日志请求超过 16 KiB，请缩短诊断字段。"}else{"请求超过容量。"}))?;
    tokio::task::spawn_blocking(move||serde_json::from_slice(&bytes).map_err(|_|ApiError::new(400,"请求不是有效的 JSON 数据。"))).await.map_err(|_|ApiError::new(500,"请求解析任务意外结束，当前工程未改变。"))?
}
async fn blocking<F>(work:F)->Result<Value,ApiError>where F:FnOnce()->Result<Value,ApiError>+Send+'static{
    tokio::task::spawn_blocking(work).await.map_err(|_|ApiError::new(500,"本地操作任务意外结束，当前工程未改变。"))?
}
/// Keep both encoding and destruction of large JSON trees off Tokio's request
/// threads. The document permit is still held until the bytes are complete.
async fn blocking_json<F>(work:F)->Result<Response,ApiError>where F:FnOnce()->Result<Value,ApiError>+Send+'static{
    let bytes=tokio::task::spawn_blocking(move||serde_json::to_vec(&work()?).map_err(ApiError::from)).await.map_err(|_|ApiError::new(500,"本地响应任务意外结束，当前工程未改变。"))??;
    Ok(([(header::CONTENT_TYPE,"application/json"),(header::CACHE_CONTROL,"no-store")],bytes).into_response())
}
async fn handle(State(state):State<Arc<AppState>>,request:Request)->Response{
    let method=request.method().clone();let uri=request.uri().clone();let route=uri.path().to_owned();
    let page_request = method == Method::GET && !route.starts_with("/api/") && (
        matches!(request.headers().get("sec-fetch-dest").and_then(|v| v.to_str().ok()), Some("document" | "iframe"))
        || ((route == "/" || route.ends_with(".html")) && request.headers().get(header::ACCEPT)
            .and_then(|v| v.to_str().ok()).is_some_and(|s| s.split(',').any(|item| item.trim() == "text/html")))
    );
    let response=dispatch(state.clone(),request).await;
    let mut response=match response{Ok(response)=>response,Err(error)=>{
        if route.starts_with("/api/")&&!route.starts_with("/api/activity"){
            let _=state.activity.append(&json!({"action":"api.failure","level":if error.status>=500{"error"}else{"warning"},"details":{"method":method.as_str(),"status":error.status,"operation":route.split('/').nth(2).unwrap_or("unknown"),"reason":error.message}}));
        }
        if page_request {
            let status = StatusCode::from_u16(error.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
            (status, [(header::CONTENT_TYPE, "text/html; charset=utf-8"), (header::CACHE_CONTROL, "no-store")],
                include_str!("../page-unavailable.html")).into_response()
        } else { error.into_response() }
    }};
    // A dedicated worker inherits the policy on its own script response.
    // Error pages and every other asset keep the original application policy.
    let csp = if wasm_worker_route(&route) && uri.query().is_none()
        && response.status() == StatusCode::OK
        && response.headers().get(header::CONTENT_TYPE).is_some_and(|mime| mime == JS_MIME)
    {
        WASM_WORKER_CSP
    } else {
        APP_CSP
    };
    let headers=response.headers_mut();headers.insert("X-Content-Type-Options",HeaderValue::from_static("nosniff"));headers.insert("Referrer-Policy",HeaderValue::from_static("no-referrer"));headers.insert("Cross-Origin-Resource-Policy",HeaderValue::from_static("same-origin"));
    // The app, simulator iframe and computation workers all use this origin.
    // Isolation enables shared read-only calculation buffers without relaxing
    // the existing CSP, origin checks or native command permissions.
    headers.insert("Cross-Origin-Opener-Policy",HeaderValue::from_static("same-origin"));
    headers.insert("Cross-Origin-Embedder-Policy",HeaderValue::from_static("require-corp"));
    headers.insert(header::CONTENT_SECURITY_POLICY, HeaderValue::from_static(csp));
    response
}

async fn dispatch(state:Arc<AppState>,request:Request)->Result<Response,ApiError>{
    let method=request.method().clone();let route=request.uri().path().to_owned();
    let query:HashMap<String,String>=url::form_urlencoded::parse(request.uri().query().unwrap_or("").as_bytes()).into_owned().collect();
    let host=request.headers().get(header::HOST).and_then(|v|v.to_str().ok()).unwrap_or("");
    if host!=format!("127.0.0.1:{}",state.port)&&host!=format!("localhost:{}",state.port){return Err(ApiError::new(403,"只允许本机访问。"))}
    if let Some(origin)=request.headers().get(header::ORIGIN){let origin=origin.to_str().unwrap_or("");if origin!=format!("http://127.0.0.1:{}",state.port)&&origin!=format!("http://localhost:{}",state.port)&&origin!="http://127.0.0.1:5173"{return Err(ApiError::new(403,"已拒绝外部网页访问本地工作台。"))}}
    if route=="/api/health"&&method==Method::GET{return Ok(json_response(json!({"ok":true,"app":"zhezhi-workbench","version":state.version.split("-tauri.").next(),"releaseVersion":state.version,"publicUpdates":crate::public_update_channel(),"runtime":"rust","token":state.token,"tessAvailable":state.tess.available()})))}
    if route.starts_with("/api/"){
        let activity_route=route.starts_with("/api/activity");
        if activity_route&&token(request.headers())!=Some(state.token.as_str()){return Err(ApiError::new(403,"操作日志需要当前本机会话，请刷新页面后重试。"))}
        if method!=Method::GET&&token(request.headers())!=Some(state.token.as_str()){return Err(ApiError::new(403,"会话已更新，请刷新页面后重试。"))}
        if route.starts_with("/api/storage")&&token(request.headers())!=Some(state.token.as_str()){return Err(ApiError::new(403,"保存设置需要当前本机会话，请刷新页面后重试。"))}
        if let Some(key)=route.strip_prefix("/api/diagram-open-cache/"){
            if token(request.headers())!=Some(state.token.as_str()){return Err(ApiError::new(403,"读取缓存需要当前本机会话。"))}
            if !diagram_open_cache::valid_key(key){return Err(ApiError::new(400,"缓存标识无效。"))}
            let _guard=state.diagram_cache_gate.lock().await;
            let dir=state.diagram_cache_dir.clone();
            let key=key.to_owned();
            if method==Method::GET{
                let hit=tokio::task::spawn_blocking(move||diagram_open_cache::read(&dir,&key)).await.map_err(|_|ApiError::new(503,"读取缓存失败。"))??;
                return Ok(match hit{
                    Some(bytes)=>([(header::CACHE_CONTROL,"no-store"),(header::CONTENT_TYPE,"application/json")],bytes).into_response(),
                    None=>(StatusCode::NO_CONTENT,[(header::CACHE_CONTROL,"no-store")]).into_response(),
                });
            }
            if method==Method::POST{
                let bytes=to_bytes(request.into_body(),diagram_open_cache::ENTRY_LIMIT).await.map_err(|_|ApiError::new(413,"缓存过大。"))?;
                tokio::task::spawn_blocking(move||diagram_open_cache::write(&dir,&key,&bytes)).await.map_err(|_|ApiError::new(503,"写入缓存失败。"))??;
                return Ok(StatusCode::NO_CONTENT.into_response());
            }
            return Err(ApiError::new(405,"不支持此缓存操作。"))
        }
        let worker_owner=request.headers().get("x-zhezhi-document").map(|value|value.to_str().map(str::to_owned).map_err(|_|ApiError::new(400,"作品计算标识无效。"))).transpose()?;
        if worker_owner.as_ref().is_some_and(|owner|Uuid::parse_str(owner).map(|id|id.to_string()!=*owner).unwrap_or(true)){return Err(ApiError::new(400,"作品标识无效。"))}
        // Backpressure starts before reading/decoding the HTTP body. The disk
        // mutex alone cannot prevent concurrent million-segment Value trees.
        // Waiting requests retain their streaming bodies and are never dropped.
        let cached_list=method==Method::GET&&route=="/api/artwork-recovery"&&query.get("cached").is_some_and(|value|value=="1");
        let recovery_summary=method==Method::GET&&route=="/api/recovery"&&query.get("summary").is_some_and(|value|value=="1");
        // This is a queue shortcut, not a file-size limit. Ordinary larger or
        // streamed requests retain the complete document queue and body support.
        let small_preference=method==Method::POST&&route=="/api/storage/preferences"&&request.headers().get(header::CONTENT_LENGTH).and_then(|value|value.to_str().ok()).and_then(|value|value.parse::<usize>().ok()).is_some_and(|length|length<=16384);
        let list_route=method==Method::GET&&(route=="/api/projects"||route=="/api/pattern-solutions"||route=="/api/artwork-recovery"&&!cached_list);
        let document_route=!list_route&&!cached_list&&!recovery_summary&&!small_preference&&(route=="/api/recovery"||route=="/api/projects"||route.starts_with("/api/projects/")||route=="/api/pattern-solutions"||route.starts_with("/api/pattern-solutions/")||route=="/api/artwork-recovery"||route.starts_with("/api/artwork-recovery/")||route=="/api/storage/preferences"&&method!=Method::GET);
        // A bounded library queue keeps cache misses from creating parallel
        // large trees. It does not hold the document/prefs write queue.
        let _library_guard=if list_route{Some(state.library_gate.lock().await)}else{None};
        let _document_guard=if document_route{Some(state.document_gate.lock().await)}else{None};
        if route=="/api/export/pdf-page"&&method==Method::POST{
            // Hold the permit through rendering, including after the client
            // cancels. Repeated cancellations cannot accumulate parallel pages.
            static PDF_GATE:std::sync::OnceLock<Arc<tokio::sync::Semaphore>>=std::sync::OnceLock::new();
            let permit=PDF_GATE.get_or_init(||Arc::new(tokio::sync::Semaphore::new(1))).clone().acquire_owned().await.map_err(|_|ApiError::new(503,"PDF 导出服务不可用。"))?;
            let input=body(request,None,false).await?;
            if !input.as_object().is_some_and(|o|o.len()==1&&o.contains_key("svg")){return Err(ApiError::new(400,"PDF 页面请求无效。"))}
            let svg=input["svg"].as_str().ok_or_else(||ApiError::new(400,"PDF 页面缺少 SVG。"))?.to_owned();drop(input);
            let bytes=tokio::task::spawn_blocking(move||{let _permit=permit;super::pdf::convert(&svg)}).await.map_err(|_|ApiError::new(500,"PDF 转换任务意外结束，未保存文件。"))??;
            return Ok(([(header::CONTENT_TYPE,"application/pdf"),(header::CACHE_CONTROL,"no-store")],bytes).into_response());
        }
        if route=="/api/activity"&&method==Method::GET{let log=state.activity.clone();let limit=query.get("limit").and_then(|s|s.parse::<f64>().ok()).filter(|n|n.is_finite()).map(|n|n.max(0.0)as usize).unwrap_or(100);return Ok(json_response(blocking(move||log.read(limit)).await?))}
        if route=="/api/activity"&&method==Method::POST{let input=body(request,Some(16384),true).await?;let log=state.activity.clone();let entry=blocking(move||log.append(&input)).await?;return Ok(json_response(json!({"ok":true,"entry":entry})))}
        if route=="/api/activity/export"&&method==Method::GET{let log=state.activity.clone();let mut response=json_response(blocking(move||log.export()).await?);response.headers_mut().insert(header::CONTENT_DISPOSITION,HeaderValue::from_static("attachment; filename=\"zhezhi-activity-log.json\""));return Ok(response)}
        if route=="/api/storage"&&method==Method::GET{return Ok(json_response(state.storage.status()))}
        if route=="/api/storage/pick"&&method==Method::POST{
            let input=body(request,Some(16384),false).await?;
            if !input.as_object().is_some_and(|o|o.keys().all(|k|k=="kind")){return Err(ApiError::new(400,"目录选择请求无效。"))}
            let kind=input["kind"].as_str().filter(|k|["projectsDir","diagramsDir","dataDir"].contains(k)).ok_or_else(||ApiError::new(400,"保存目录类别无效。"))?.to_owned();
            if !state.native_dialogs{return Err(ApiError::new(501,"浏览器模式不能直接选择系统目录，请使用桌面版。"))}
            #[cfg(feature="desktop")]{let storage=state.storage.clone();return Ok(json_response(blocking(move||match rfd::FileDialog::new().set_title("选择折纸工坊保存目录").pick_folder(){Some(path)=>storage.register_selection(&kind,path),None=>Ok(json!({"cancelled":true}))}).await?))}
            #[cfg(not(feature="desktop"))]{let _=kind;return Err(ApiError::new(501,"当前构建不能打开系统目录选择器。"))}
        }
        if route=="/api/storage/apply"&&method==Method::POST{let input=body(request,Some(16384),false).await?;let storage=state.storage.clone();let log=state.activity.clone();log.flush()?;return Ok(json_response(blocking(move||storage.apply(&input)).await?))}
        if route=="/api/storage/tutorial" {
            let storage=state.storage.clone();
            let key=query.get("key").cloned().unwrap_or_default();
            if method==Method::GET{return Ok(json_response(blocking(move||storage.tutorial_read(&key)).await?))}
            if method==Method::POST{
                let v=body(request,Some(64*1024*1024),false).await?;
                let epoch=v["epoch"].as_str().ok_or_else(||ApiError::new(400,"缺少教学存储身份。"))?.to_owned();
                let expected=match v.get("expected"){Some(Value::Null)=>None,Some(Value::String(s)) if s.len()==64=>Some(s.clone()),_=>return Err(ApiError::new(400,"缺少教学并发校验。"))};
                return Ok(json_response(blocking(move||storage.tutorial_commit(&key,&epoch,expected.as_deref(),v["text"].as_str().ok_or_else(||ApiError::new(400,"缺少教学记录。"))?)).await?))
            }
        }
        if route=="/api/storage/preferences/snapshot"&&method==Method::GET{let storage=state.storage.clone();return Ok(json_response(blocking(move||storage.preferences_snapshot()).await?))}
        if route=="/api/storage/thumbnail"&&method==Method::GET{let key=query.get("key").cloned().unwrap_or_default();let storage=state.storage.clone();return Ok(json_response(blocking(move||storage.diagram_thumbnail(&key)).await?))}
        if route=="/api/storage/preferences"&&method==Method::GET{let key=query.get("key").cloned().unwrap_or_default();let storage=state.storage.clone();return blocking_json(move||Ok(json!({"value":storage.get_item(&key)?}))).await}
        if route=="/api/storage/preferences"&&method==Method::POST{
            let mut input=body(request,if small_preference{Some(16384)}else{None},false).await?;
            if !input.as_object().is_some_and(|o|o.keys().all(|k|["key","value","expectedValue"].contains(&k.as_str())))||input.get("expectedValue").is_some_and(|v|!v.is_null()&&!v.is_string()){return Err(ApiError::new(400,"设置写入请求无效。"))}
            let key=input["key"].as_str().ok_or_else(||ApiError::new(400,"设置写入请求无效。"))?.to_owned();
            // Move the potentially large snapshot out of the parsed request;
            // keep null CAS distinct from a missing expectedValue field.
            let value=match input["value"].take(){Value::String(value)=>value,_=>return Err(ApiError::new(400,"设置写入请求无效。"))};
            let expected=input.get_mut("expectedValue").map(Value::take);drop(input);let storage=state.storage.clone();
            let changed=blocking(move||{let changed=if let Some(expected)=expected{storage.compare_and_set(&key,expected.as_str(),&value)?}else if key=="zhezhi.diagram-library.v1"{storage.compare_and_set(&key,None,&value)?}else{storage.set_item(&key,&value)?;true};Ok(json!(changed))}).await?;
            if changed!=true{return Err(ApiError::new(409,"绘图库已在其他窗口修改，请重新打开或另存当前绘图。"))}return Ok(json_response(json!({"ok":true})))
        }
        if route=="/api/artwork-recovery"&&method==Method::GET{let s=state.clone();return blocking_json(move||if cached_list{s.artwork.list_cached()}else{s.artwork.list()}).await}
        if route=="/api/artwork-recovery"&&method==Method::POST{let input=body(request,None,false).await?;let s=state.clone();return Ok(json_response(blocking(move||s.artwork.put(&input)).await?))}
        if let Some(path)=route.strip_prefix("/api/artwork-recovery/"){
            if method==Method::GET&&!path.contains('/') {let id=path.to_owned();let s=state.clone();return blocking_json(move||s.artwork.get(&id)).await}
            if method==Method::POST&&path.ends_with("/delete")&&!path[..path.len()-7].contains('/') {let mut input=body(request,Some(16384),false).await?;if !input.as_object().is_some_and(|o|o.len()==1&&o.contains_key("expectedRevision")){return Err(ApiError::new(400,"完整作品恢复删除请求无效。"))}input["id"]=json!(&path[..path.len()-7]);let s=state.clone();return Ok(json_response(blocking(move||s.artwork.delete(&input)).await?))}
        }
        if route=="/api/pattern-solutions" {
            let store=state.projects.clone();
            if method==Method::GET{return blocking_json(move||store.list_solutions()).await}
            if method==Method::POST{
                let item=body(request,Some(super::projects::solutions::MAX_BYTES),false).await?;
                return blocking_json(move||store.save_solution(item)).await
            }
        }
        if let Some(path)=route.strip_prefix("/api/pattern-solutions/"){
            let store=state.projects.clone();
            if method==Method::GET&&!path.contains('/'){
                let id=path.to_owned();
                let revision=query.get("revision").cloned();
                return blocking_json(move||store.get_solution(&id,revision.as_deref())).await
            }
            if let Some(id)=path.strip_suffix("/archive").filter(|id|method==Method::POST&&!id.contains('/')){
                let id=id.to_owned();
                let input=body(request,Some(16384),false).await?;
                return blocking_json(move||store.archive_solution(&id,&input)).await
            }
        }
        if route=="/api/projects"&&method==Method::GET{let s=state.clone();let library=query.get("library").is_some_and(|v|v=="1");return blocking_json(move||match worker_owner{Some(owner)=>s.projects.list_workspace(library,&owner),None=>s.projects.list(library)}).await}
        if (route=="/api/projects"||route=="/api/projects/draft")&&method==Method::POST{let input=body(request,None,false).await?;let draft=route.ends_with("/draft");let s=state.clone();return Ok(json_response(blocking(move||match worker_owner{Some(owner)=>s.projects.save_workspace(&input,draft,&owner),None=>s.projects.save(&input,draft)}).await?))}
        if let Some(path)=route.strip_prefix("/api/projects/"){
            if method==Method::GET{if let Some(id)=path.strip_suffix("/revision").filter(|id|!id.contains('/')){let id=id.to_owned();let s=state.clone();return Ok(json_response(blocking(move||s.projects.get_revision(&id)).await?))}}
            if let Some(id)=path.strip_suffix("/rename").filter(|id|!id.contains('/')){if method==Method::POST{let id=id.to_owned();let input=body(request,Some(16384),false).await?;let s=state.clone();return Ok(json_response(blocking(move||match worker_owner{Some(owner)=>s.projects.rename_workspace(&id,&input,&owner),None=>s.projects.rename(&id,&input)}).await?))}}
            if !path.contains('/'){
                let id=path.to_owned();if method==Method::GET{let s=state.clone();let draft=query.get("draft").is_some_and(|v|v=="1");return blocking_json(move||match worker_owner{Some(owner)=>s.projects.get_workspace(&id,draft,&owner),None=>s.projects.get(&id,draft)}).await}
                if method==Method::DELETE{let s=state.clone();let value=blocking(move||s.projects.delete(&id,worker_owner.as_deref())).await?;let _=state.activity.append(&json!({"action":"project.delete","level":if value.get("warning").is_some(){"warning"}else{"info"},"details":{"target":value["id"],"files":value["files"],"result":if value.get("warning").is_some(){"deleted-with-cleanup-warning"}else if value["deleted"]==true{"deleted"}else{"already-absent"}}}));let mut result=value;result.as_object_mut().unwrap().remove("files");return Ok(json_response(result))}
            }
        }
        if route=="/api/recovery"&&method==Method::GET{
            let s=state.clone();if recovery_summary{return blocking_json(move||s.projects.recovery_summary()).await}
            let expected=query.get("expectedRevision").cloned();if expected.as_ref().is_some_and(|value|value.len()!=64||!value.bytes().all(|byte|byte.is_ascii_digit()||(b'a'..=b'f').contains(&byte))){return Err(ApiError::new(400,"折痕恢复修订格式无效。"))}
            return blocking_json(move||s.projects.read_recovery_at(expected.as_deref())).await
        }
        if route=="/api/recovery"&&method==Method::POST{let input=body(request,None,false).await?;let s=state.clone();return Ok(json_response(blocking(move||s.projects.save_recovery(&input)).await?))}
        // A view carries its stable UUID across all native windows. Legacy
        // callers without this header retain the existing single-worker path.
        if route=="/api/design/cancel"&&method==Method::POST{state.document_workers.worker(worker_owner.as_deref(),true)?.stop().await;return Ok(json_response(json!({"cancelled":true})));}
        if route=="/api/precrease/cancel"&&method==Method::POST{state.document_workers.precrease(worker_owner.as_deref())?.stop().await;return Ok(json_response(json!({"cancelled":true})));}
        if route=="/api/precrease/compute"&&method==Method::POST{
            let worker=state.document_workers.precrease(worker_owner.as_deref())?;
            let mut input=body(request,Some(128*1024*1024),false).await?;
            if !input.is_object(){return Err(ApiError::new(400,"自动预折输入须为对象。"));}
            input["kind"]=json!("precrease");
            return Ok(json_response(worker.run(input).await?));
        }
        if route=="/api/design/compute"&&method==Method::POST{
            let worker=state.document_workers.worker(worker_owner.as_deref(),true)?;
            let input=body(request,Some(128*1024*1024),false).await?;
            return Ok(json_response(worker.run(input).await?));
        }
        if method==Method::POST{if let Some(operation)=super::operations::operation(&route){
            let mut input=body(request,None,false).await?;
            if operation.is_none()&&input.get("operation").is_some(){return Err(ApiError::new(400,"折痕构造接口不接受分析操作。"))}
            if let Some(operation)=operation{if operation=="curved-canonical-generic"{input=json!({"operation":operation,"canonicalInput":input});}else{if !input.is_object(){input=json!({});}input["operation"]=json!(operation);}}
            let worker=state.document_workers.worker(worker_owner.as_deref(),false)?;
            if !worker.available(){return Err(ApiError::new(503,"镶嵌计算环境尚未就绪。请运行安装脚本后重试；其他工作区仍可使用。"))}
            return Ok(json_response(worker.run(input).await?))
        }}
        return Err(ApiError::new(404,"未找到请求的本地接口。"))
    }
    if method!=Method::GET&&method!=Method::HEAD{return Err(ApiError::new(405,"不支持此操作。"))}
    if route=="/_desktop/startup.html"{let content=include_str!("../startup.html");return Ok(([(header::CONTENT_TYPE,"text/html; charset=utf-8")],if method==Method::HEAD{""}else{content}).into_response())}
    let decoded=percent_encoding::percent_decode_str(&route).decode_utf8().map_err(|_|ApiError::new(400,"无效文件路径。"))?;
    if decoded.contains('\\')||decoded.contains('\0'){return Err(ApiError::new(403,"无效文件路径。"))}
    let relative=if decoded=="/"{"index.html"}else{decoded.trim_start_matches('/')};let path=std::path::Path::new(relative);
    if path.components().any(|c|!matches!(c,Component::Normal(_))){return Err(ApiError::new(403,"无效文件路径。"))}
    let root=std::fs::canonicalize(&state.dist_dir)?;let file=tokio::fs::canonicalize(root.join(path)).await?;if !file.starts_with(&root){return Err(ApiError::new(403,"无效文件路径。"))}
    let corigami = root.join("corigami");
    let requested_worker = wasm_worker_route(&route);
    let resolved_worker = file == corigami.join("worker.js")
        || (file.file_name().and_then(|s| s.to_str()).is_some_and(cp_detect_worker_name)
            && file.parent() == Some(root.join("assets").as_path()));
    // Check the raw URL and the resolved file. Windows also accepts aliases
    // via case folding, extra separators and short names.
    if (requested_worker || resolved_worker)
        && (!requested_worker || !resolved_worker || file != root.join(relative) || request.uri().query().is_some())
    {
        return Err(ApiError::new(403, "无效的离线计算脚本路径。"));
    }
    let offline_asset = file.starts_with(corigami);
    if (offline_asset || resolved_worker) && request.headers().get(header::ORIGIN).is_some_and(|origin| origin != format!("http://{host}").as_str()) {
        return Err(ApiError::new(403, "离线计算资源仅允许同源访问。"));
    }
    let info=tokio::fs::metadata(&file).await?;if !info.is_file(){return Err(ApiError::new(404,"页面不存在。"))}
    let bytes=if method==Method::HEAD{Vec::new()}else{tokio::fs::read(&file).await?};
    let mime = match file.extension().and_then(|s| s.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => JS_MIME,
        "css" => "text/css; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "wasm" => "application/wasm",
        "md" => "text/plain; charset=utf-8",
        "zip" if offline_asset => "application/zip",
        "py" if offline_asset => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    };
    let mut response=Response::new(Body::from(bytes));*response.status_mut()=StatusCode::OK;response.headers_mut().insert(header::CONTENT_TYPE,HeaderValue::from_str(mime).unwrap());response.headers_mut().insert(header::CACHE_CONTROL,HeaderValue::from_static("no-cache"));response.headers_mut().insert(header::CONTENT_LENGTH,HeaderValue::from_str(&info.len().to_string()).unwrap());Ok(response)
}

#[cfg(test)]
mod shutdown_tests{
    use super::*;
    use std::{fs,sync::{atomic::{AtomicBool,Ordering},mpsc},time::{Duration,Instant}};
    use tempfile::tempdir;

    async fn service(root:&std::path::Path)->RunningServer{
        start(ServerConfig{data_root:root.join("data"),dist_dir:root.join("dist"),engine_executable:root.join("absent-engine.exe"),engine_args:vec![],version:"shutdown-tests".into(),native_dialogs:false,port:0}).await.unwrap()
    }

    #[tokio::test]
    async fn corigami_wasm_is_limited_to_the_offline_worker() {
        let dir = tempdir().unwrap();
        let mut server = service(dir.path()).await;
        let dist = &server.state.dist_dir;
        fs::create_dir_all(dist.join("corigami/runtime")).unwrap();
        let host = server.address.to_string();
        let origin = format!("http://{host}");
        let request = |method: Method, uri: &str, origin: &str| {
            let req = Request::builder().method(method).uri(uri)
                .header(header::HOST, &host).header(header::ORIGIN, origin)
                .body(Body::empty()).unwrap();
            handle(State(server.state.clone()), req)
        };
        let worker = "/corigami/worker.js";
        for (uri, mime) in [
            ("/index.html", "text/html; charset=utf-8"),
            ("/worker.js", "text/javascript; charset=utf-8"),
            (worker, "text/javascript; charset=utf-8"),
            ("/corigami/runtime/pyodide.asm.js", "text/javascript; charset=utf-8"),
            ("/corigami/runtime/pyodide.asm.wasm", "application/wasm"),
            ("/corigami/runtime/pyodide-lock.json", "application/json; charset=utf-8"),
            ("/corigami/runtime/numpy.whl", "application/octet-stream"),
            ("/corigami/bp_pipeline.zip", "application/zip"),
            ("/corigami/bootstrap.py", "text/plain; charset=utf-8"),
        ] {
            fs::write(dist.join(&uri[1..]), b"asset").unwrap();
            for method in [Method::GET, Method::HEAD] {
                let response = request(method.clone(), uri, &origin).await;
                assert_eq!(response.status(), StatusCode::OK, "{uri}");
                let headers = response.headers();
                assert_eq!(headers[header::CONTENT_TYPE], mime, "{uri}");
                assert_eq!(headers[header::CONTENT_LENGTH], "5");
                assert_eq!(headers["cross-origin-resource-policy"], "same-origin");
                assert_eq!(headers["x-content-type-options"], "nosniff");
                let csp = headers[header::CONTENT_SECURITY_POLICY].to_str().unwrap();
                assert!(!csp.contains("'unsafe-eval'"));
                assert_eq!(csp.contains("'wasm-unsafe-eval'"), uri == worker, "{uri}");
                if uri == worker {
                    assert!(csp.contains("script-src 'self' 'wasm-unsafe-eval';"));
                    assert!(csp.contains("connect-src 'self';"));
                } else {
                    assert!(csp.contains("script-src 'self';"));
                }
                let body = to_bytes(response.into_body(), 5).await.unwrap();
                assert_eq!(body.is_empty(), method == Method::HEAD);
            }
        }
        for (method, uri, source) in [
            (Method::GET, "/corigami/%77orker.js", origin.as_str()),
            (Method::GET, "/corigami//worker.js", &origin),
            (Method::GET, "/corigami/./worker.js", &origin),
            (Method::GET, "/corigami/worker.js?other", &origin),
            (Method::GET, "/corigami/worker.JS", &origin),
            (Method::GET, "/corigami/../worker.js", &origin),
            (Method::GET, worker, "https://example.invalid"),
            (Method::GET, worker, "http://127.0.0.1:5173"),
            (Method::POST, worker, &origin),
        ] {
            let response = request(method, uri, source).await;
            assert!(response.status().is_client_error(), "{uri} {source}");
            assert!(!response.headers()[header::CONTENT_SECURITY_POLICY]
                .to_str().unwrap().contains("wasm-unsafe-eval"));
        }
        fs::remove_file(dist.join("corigami/worker.js")).unwrap();
        let response = request(Method::GET, worker, &origin).await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
        assert!(!response.headers()[header::CONTENT_SECURITY_POLICY]
            .to_str().unwrap().contains("wasm-unsafe-eval"));
        server.shutdown().await;
    }

    #[tokio::test]
    async fn cp_detect_wasm_is_limited_to_the_exact_vite_entry() {
        let dir = tempdir().unwrap();
        let mut server = service(dir.path()).await;
        let dist = &server.state.dist_dir;
        let host = server.address.to_string();
        let origin = format!("http://{host}");
        let request = |method: Method, uri: &str, source: &str| {
            let req = Request::builder().method(method).uri(uri)
                .header(header::HOST, &host).header(header::ORIGIN, source)
                .body(Body::empty()).unwrap();
            handle(State(server.state.clone()), req)
        };
        let worker = "/assets/cpDetect.worker-aB_9-xY0.js";
        for (uri, mime) in [
            (worker, "text/javascript; charset=utf-8"),
            ("/assets/designKernel.worker-aB_9-xY0.js", "text/javascript; charset=utf-8"),
            ("/assets/precreaseKernel.worker-aB_9-xY0.js", "text/javascript; charset=utf-8"),
            ("/assets/cpDetect.worker-aB_9-xY.js", "text/javascript; charset=utf-8"),
            ("/assets/cpDetect.worker-aB_9-xY00.js", "text/javascript; charset=utf-8"),
            ("/assets/cpDetect.worker-aB.9-xY0.js", "text/javascript; charset=utf-8"),
            ("/assets/sub/cpDetect.worker-aB_9-xY0.js", "text/javascript; charset=utf-8"),
            ("/assets/cpDetect.worker-aB_9-xY0.mjs", "text/javascript; charset=utf-8"),
            ("/assets/ort-wasm-simd-threaded.wasm", "application/wasm"),
            ("/models/cp-detector/workbench-synthetic-v1/model.onnx", "application/octet-stream"),
        ] {
            let file = dist.join(&uri[1..]);
            fs::create_dir_all(file.parent().unwrap()).unwrap();
            fs::write(file, b"asset").unwrap();
            for method in [Method::GET, Method::HEAD] {
                let response = request(method, uri, &origin).await;
                assert_eq!(response.status(), StatusCode::OK, "{uri}");
                let headers = response.headers();
                assert_eq!(headers[header::CONTENT_TYPE], mime, "{uri}");
                assert_eq!(headers["cross-origin-resource-policy"], "same-origin");
                assert_eq!(headers["x-content-type-options"], "nosniff");
                let csp = headers[header::CONTENT_SECURITY_POLICY].to_str().unwrap();
                assert_eq!(csp.contains("'wasm-unsafe-eval'"), uri == worker, "{uri}");
                assert_eq!(csp, if uri == worker { WASM_WORKER_CSP } else { APP_CSP });
            }
        }
        for (method, uri, source) in [
            (Method::GET, "/assets/%63pDetect.worker-aB_9-xY0.js", origin.as_str()),
            (Method::GET, "/assets//cpDetect.worker-aB_9-xY0.js", &origin),
            (Method::GET, "/assets/./cpDetect.worker-aB_9-xY0.js", &origin),
            (Method::GET, "/assets/cpDetect.worker-aB_9-xY0.js?other", &origin),
            (Method::GET, "/assets/cpDetect.worker-aB_9-xY0.JS", &origin),
            (Method::GET, "/assets/cpDetect.worker-AB_9-xY0.js", &origin),
            (Method::GET, "/assets/../assets/cpDetect.worker-aB_9-xY0.js", &origin),
            (Method::GET, worker, "https://example.invalid"),
            (Method::GET, worker, "http://127.0.0.1:5173"),
            (Method::POST, worker, &origin),
        ] {
            let response = request(method, uri, source).await;
            assert!(response.status().is_client_error(), "{uri} {source}");
            assert_eq!(response.headers()[header::CONTENT_SECURITY_POLICY], APP_CSP);
        }
        fs::remove_file(dist.join(&worker[1..])).unwrap();
        let missing = request(Method::GET, worker, &origin).await;
        assert_eq!(missing.status(), StatusCode::NOT_FOUND);
        assert_eq!(missing.headers()[header::CONTENT_SECURITY_POLICY], APP_CSP);
        server.shutdown().await;
    }

    #[tokio::test]
    async fn kernel_worker_posts_keep_session_and_document_guards() {
        let dir = tempdir().unwrap();
        let mut server = service(dir.path()).await;
        let host = server.address.to_string();
        let origin = format!("http://{host}");
        let post = |path: &str, source: &str, token: &str, owner: &str| {
            let req = Request::builder().method(Method::POST).uri(path)
                .header(header::HOST, &host).header(header::ORIGIN, source)
                .header("x-zhezhi-token", token).header("x-zhezhi-document", owner)
                .body(Body::empty()).unwrap();
            handle(State(server.state.clone()), req)
        };
        let token = &server.state.token;
        let owner = Uuid::new_v4().to_string();
        let peer = Uuid::new_v4().to_string();
        for kernel in ["design", "precrease"] {
            let compute = format!("/api/{kernel}/compute");
            let cancel = format!("/api/{kernel}/cancel");
            for path in [&compute, &cancel] {
                assert_eq!(post(path, "https://example.invalid", token, &owner).await.status(), 403);
                assert_eq!(post(path, &origin, "expired", &owner).await.status(), 403);
                assert_eq!(post(path, &origin, token, "invalid").await.status(), 400);
            }
            // Reach body validation without starting a native solver in the test binary.
            assert_eq!(post(&compute, &origin, token, &owner).await.status(), 400);
            assert_eq!(post(&cancel, &origin, token, &owner).await.status(), 200);
        }
        server.state.release_document_workers(&owner);
        for kernel in ["design", "precrease"] {
            let cancel = format!("/api/{kernel}/cancel");
            assert_eq!(post(&cancel, &origin, token, &owner).await.status(), 410);
            assert_eq!(post(&cancel, &origin, token, &peer).await.status(), 200);
        }
        server.shutdown().await;
    }

    #[tokio::test]
    async fn pattern_solution_routes_check_write_session_size_and_revisions() {
        use crate::backend::projects::solutions::{MAX_BYTES,tests::solution};
        async fn read(response:Response)->Value {
            let bytes=to_bytes(response.into_body(),MAX_BYTES).await.unwrap();
            serde_json::from_slice(&bytes).unwrap()
        }
        let dir=tempdir().unwrap();
        let mut server=service(dir.path()).await;
        let state=server.state.clone();
        let request=|method:Method,path:&str,payload:Body,authorized:bool| {
            let mut req=Request::builder().method(method).uri(format!("/api/pattern-solutions{path}"))
                .header(header::HOST,format!("127.0.0.1:{}",state.port));
            if authorized { req=req.header("x-zhezhi-token",&state.token); }
            dispatch(state.clone(),req.body(payload).unwrap())
        };
        let item=solution();
        let path=format!("/{}",item["id"].as_str().unwrap());
        assert_eq!(request(Method::POST,"",Body::from(item.to_string()),false).await.unwrap_err().status,403);
        assert_eq!(request(Method::POST,"",Body::from(vec![b' ';MAX_BYTES+1]),true).await.unwrap_err().status,413);
        let first=read(request(Method::POST,"",Body::from(item.to_string()),true).await.unwrap()).await;
        let list=read(request(Method::GET,"",Body::empty(),true).await.unwrap()).await;
        assert_eq!(list,json!({"items":[first],"invalid":0}));
        let url=format!("{path}?revision={}",first["revision"].as_str().unwrap());
        let loaded=read(request(Method::GET,&url,Body::empty(),true).await.unwrap()).await;
        assert_eq!(loaded,json!({"summary":first,"item":item}));
        let archive=format!("{path}/archive");
        let edit=json!({"revision":first["revision"],"archived":true}).to_string();
        let saved=read(request(Method::POST,&archive,Body::from(edit.clone()),true).await.unwrap()).await;
        assert_eq!(saved["archived"],true);
        assert_eq!(request(Method::POST,&archive,Body::from(edit),true).await.unwrap_err().status,409);
        assert_eq!(request(Method::GET,&url,Body::empty(),true).await.unwrap_err().status,409);
        assert_eq!(request(Method::DELETE,&path,Body::empty(),true).await.unwrap_err().status,404);
        let opened=read(request(Method::GET,&path,Body::empty(),true).await.unwrap()).await;
        assert_eq!(opened,json!({"summary":saved,"item":item}));
        server.shutdown().await;
    }

    #[tokio::test]
    async fn missing_pages_render_recovery_while_api_and_module_errors_keep_their_protocol() {
        use http_body_util::BodyExt;
        let dir = tempdir().unwrap();
        let mut server = service(dir.path()).await;
        for (path, destination, accept, html) in [
            ("/", "document", "text/html", true),
            ("/simulator/index.html", "iframe", "text/html", true),
            ("/missing.html", "", "text/html,application/xhtml+xml", true),
            ("/assets/missing.js", "script", "*/*", false),
            ("/api/missing", "document", "text/html", false),
        ] {
            let req = Request::builder().uri(path)
                .header(header::HOST, format!("127.0.0.1:{}", server.state.port))
                .header("sec-fetch-dest", destination).header(header::ACCEPT, accept)
                .body(Body::empty()).unwrap();
            let response = handle(State(server.state.clone()), req).await;
            assert_eq!(response.status(), StatusCode::NOT_FOUND, "{path}");
            let content_type = response.headers()[header::CONTENT_TYPE].to_str().unwrap();
            assert!(content_type.starts_with(if html { "text/html" } else { "application/json" }), "{path}");
            let bytes = response.into_body().collect().await.unwrap().to_bytes();
            assert_eq!(String::from_utf8_lossy(&bytes).contains("重新载入页面"), html, "{path}");
        }
        server.shutdown().await;
    }

    #[tokio::test(flavor="multi_thread",worker_threads=2)]
    async fn small_preference_reads_do_not_wait_for_library_or_document_queues(){
        use http_body_util::BodyExt;
        let dir=tempdir().unwrap();let mut server=service(dir.path()).await;
        server.state.storage.set_item("zhezhi.theme.v1","green").unwrap();
        let document=server.state.document_gate.lock().await;let library=server.state.library_gate.lock().await;
        for route in ["/api/storage/preferences?key=zhezhi.theme.v1","/api/storage/preferences/snapshot"]{
            let request=Request::builder().uri(route).header(header::HOST,format!("127.0.0.1:{}",server.state.port)).header("x-zhezhi-token",&server.state.token).body(Body::empty()).unwrap();
            let response=tokio::time::timeout(Duration::from_millis(500),dispatch(server.state.clone(),request)).await.expect("small reads must bypass the heavy queues").unwrap();
            assert_eq!(response.status(),StatusCode::OK);let bytes=response.into_body().collect().await.unwrap().to_bytes();assert!(String::from_utf8_lossy(&bytes).contains("green"));
        }
        let cached=Request::builder().uri("/api/artwork-recovery?cached=1").header(header::HOST,format!("127.0.0.1:{}",server.state.port)).body(Body::empty()).unwrap();
        assert_eq!(tokio::time::timeout(Duration::from_millis(500),dispatch(server.state.clone(),cached)).await.expect("cached startup summaries must bypass both heavy queues").unwrap().status(),StatusCode::OK);
        drop(library);drop(document);server.shutdown().await;
    }

    #[tokio::test(flavor="multi_thread",worker_threads=2)]
    async fn recovery_heads_and_small_cas_bypass_heavy_queue_but_large_bodies_still_wait(){
        use http_body_util::BodyExt;
        let dir=tempdir().unwrap();let mut server=service(dir.path()).await;let guard=server.state.document_gate.lock().await;
        let host=format!("127.0.0.1:{}",server.state.port);
        let request=Request::builder().uri("/api/recovery?summary=1").header(header::HOST,&host).body(Body::empty()).unwrap();
        let response=tokio::time::timeout(Duration::from_millis(500),dispatch(server.state.clone(),request)).await.unwrap().unwrap();
        let bytes=response.into_body().collect().await.unwrap().to_bytes();assert_eq!(serde_json::from_slice::<Value>(&bytes).unwrap(),json!({"exists":false,"revision":null}));
        let payload=json!({"key":"zhezhi.theme.v1","value":"green","expectedValue":null}).to_string();
        let request=Request::builder().method(Method::POST).uri("/api/storage/preferences").header(header::HOST,&host).header("x-zhezhi-token",&server.state.token).header(header::CONTENT_LENGTH,payload.len()).body(Body::from(payload)).unwrap();
        assert_eq!(tokio::time::timeout(Duration::from_millis(500),dispatch(server.state.clone(),request)).await.unwrap().unwrap().status(),StatusCode::OK);
        let read=Arc::new(AtomicBool::new(false));let observed=read.clone();let value="a".repeat(20000);let payload=json!({"key":"zhezhi.theme.v1","value":value,"expectedValue":"green"}).to_string();
        let body=Body::new(Body::from(payload.clone()).map_frame(move|frame|{observed.store(true,Ordering::SeqCst);frame}));
        let request=Request::builder().method(Method::POST).uri("/api/storage/preferences").header(header::HOST,&host).header("x-zhezhi-token",&server.state.token).header(header::CONTENT_LENGTH,payload.len()).body(body).unwrap();
        let state=server.state.clone();let pending=tokio::spawn(dispatch(state,request));tokio::time::sleep(Duration::from_millis(20)).await;assert!(!read.load(Ordering::SeqCst));
        drop(guard);assert_eq!(pending.await.unwrap().unwrap().status(),StatusCode::OK);assert_eq!(server.state.storage.get_item("zhezhi.theme.v1").unwrap().as_deref(),Some(value.as_str()),"16KiB queue shortcut does not limit larger valid preferences");
        server.shutdown().await;
    }

    #[tokio::test(flavor="multi_thread",worker_threads=2)]
    async fn document_queue_waits_before_polling_bodies_and_keeps_every_save(){
        use http_body_util::BodyExt;
        let dir=tempdir().unwrap();let mut server=service(dir.path()).await;let guard=server.state.document_gate.lock().await;
        let mut pending=Vec::new();let mut reads=Vec::new();
        for route in ["/api/recovery","/api/projects/draft"]{
            let read=Arc::new(AtomicBool::new(false));reads.push(read.clone());let payload=json!({"doc":{"name":route,"paper":{"width":200,"height":200},"segments":[]}}).to_string();
            let body=Body::new(Body::from(payload).map_frame(move|frame|{read.store(true,Ordering::SeqCst);frame}));
            let request=Request::builder().method(Method::POST).uri(route).header(header::HOST,format!("127.0.0.1:{}",server.state.port)).header("x-zhezhi-token",&server.state.token).body(body).unwrap();
            pending.push(tokio::spawn(dispatch(server.state.clone(),request)));
        }
        tokio::time::sleep(Duration::from_millis(20)).await;assert!(reads.iter().all(|read|!read.load(Ordering::SeqCst)),"waiting saves must not collect or parse their complete bodies");
        let health=Request::builder().uri("/api/health").header(header::HOST,format!("127.0.0.1:{}",server.state.port)).body(Body::empty()).unwrap();assert!(tokio::time::timeout(Duration::from_millis(500),dispatch(server.state.clone(),health)).await.unwrap().is_ok());
        drop(guard);for task in pending{assert_eq!(tokio::time::timeout(Duration::from_secs(2),task).await.unwrap().unwrap().unwrap().status(),StatusCode::OK);}
        assert!(reads.iter().all(|read|read.load(Ordering::SeqCst)));assert_eq!(server.state.projects.read_recovery().unwrap()["doc"]["name"],"/api/recovery");assert_eq!(server.state.projects.list(true).unwrap()["projects"].as_array().unwrap().len(),1);server.shutdown().await;
    }

    #[tokio::test(flavor="multi_thread",worker_threads=2)]
    async fn vector_pdf_endpoint_requires_session_and_returns_pdf_bytes(){
        let dir=tempdir().unwrap();let mut server=service(dir.path()).await;
        let svg=r#"<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><path d="M10 10L90 90" stroke="black"/></svg>"#;
        let make=|authorised:bool,svg:&str|{
            let mut request=Request::builder().method(Method::POST).uri("/api/export/pdf-page").header(header::HOST,format!("127.0.0.1:{}",server.state.port));
            if authorised{request=request.header("x-zhezhi-token",&server.state.token);}
            request.body(Body::from(json!({"svg":svg}).to_string())).unwrap()
        };
        assert_eq!(dispatch(server.state.clone(),make(false,svg)).await.unwrap_err().status,403);
        let response=dispatch(server.state.clone(),make(true,svg)).await.unwrap();
        assert_eq!(response.headers()[header::CONTENT_TYPE],"application/pdf");
        let bytes=to_bytes(response.into_body(),usize::MAX).await.unwrap();assert!(bytes.starts_with(b"%PDF-"));
        let external=r#"<svg xmlns="http://www.w3.org/2000/svg"><image href="file:///private.png"/></svg>"#;
        assert_eq!(dispatch(server.state.clone(),make(true,external)).await.unwrap_err().status,400);
        server.shutdown().await;
    }

    #[tokio::test(flavor="multi_thread",worker_threads=2)]
    async fn normal_shutdown_writes_stop_log_and_closes_listener_once(){
        let dir=tempdir().unwrap();let mut server=service(dir.path()).await;let file=server.state.storage.paths().data_dir.join("activity.ndjson");
        server.shutdown().await;server.shutdown().await;
        let text=fs::read_to_string(file).unwrap();let stops=text.lines().map(|line|serde_json::from_str::<Value>(line).unwrap()).filter(|entry|entry["action"]=="service.stop").count();
        assert_eq!(stops,1,"ordinary shutdown must persist exactly one stop record");
        assert!(TcpListener::bind(server.address).await.is_ok(),"the service port must be released");
    }

    #[tokio::test(flavor="multi_thread",worker_threads=2)]
    async fn actual_storage_mutex_contention_cannot_block_shutdown_timeout(){
        let dir=tempdir().unwrap();let mut server=service(dir.path()).await;let storage=server.state.storage.clone();
        let held=Arc::new(AtomicBool::new(false));let held_by_worker=held.clone();let (locked,entered)=mpsc::sync_channel(0);let (release,released)=mpsc::channel();
        let locker=std::thread::spawn(move||storage.with_write(|_|{
            held_by_worker.store(true,Ordering::SeqCst);locked.send(()).unwrap();
            // A fail-safe releases the real filesystem-write mutex even if the
            // assertion fails, so a regression cannot hang the test process.
            let _=released.recv_timeout(Duration::from_secs(6));
            held_by_worker.store(false,Ordering::SeqCst);Ok(())
        }));
        entered.recv_timeout(Duration::from_secs(2)).unwrap();let started=Instant::now();
        let completed=tokio::time::timeout(Duration::from_secs(2),server.shutdown()).await;
        let elapsed=started.elapsed();let held_after_shutdown=held.load(Ordering::SeqCst);
        let _=release.send(());locker.join().unwrap().unwrap();
        assert!(completed.is_ok(),"real storage-lock contention must not prevent the outer timeout");
        assert!(elapsed<Duration::from_secs(2),"shutdown waited {elapsed:?}");
        assert!(held_after_shutdown,"shutdown must return while the real storage-write mutex is still held");
        assert!(TcpListener::bind(server.address).await.is_ok(),"stop accepting requests before waiting for logging");
        // Let the detached normal writer finish after the test releases the
        // contention; its only work is the original append/flush sequence.
        let file=server.state.storage.paths().data_dir.join("activity.ndjson");
        tokio::time::timeout(Duration::from_secs(2),async{
            loop{if fs::read_to_string(&file).is_ok_and(|text|text.lines().filter_map(|line|serde_json::from_str::<Value>(line).ok()).any(|entry|entry["action"]=="service.stop")){break}tokio::time::sleep(Duration::from_millis(10)).await;}
        }).await.expect("released disk work should retain the ordinary stop log");
        let activity=server.state.activity.clone();tokio::task::spawn_blocking(move||activity.flush()).await.unwrap().unwrap();
    }
}
