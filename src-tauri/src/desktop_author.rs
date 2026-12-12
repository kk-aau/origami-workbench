//! The native window label grants a role. The request URL never grants a lease.
use super::*;
use std::collections::VecDeque;

const LABEL:&str="tutorial-author";
const MAX_BYTES:usize=512*1024;
const LIMIT:usize=24;
pub(super) struct AuthorLink {
    session:String,owner:String,generation:u64,offer:Option<String>, compact:bool, suspended:bool, ready:bool,
    seq:u64, pending:Option<Value>, requests:VecDeque<Value>, replies:VecDeque<Value>
}
impl AuthorLink {
    fn new(owner:&str)->Self{Self{session:Uuid::new_v4().to_string(),owner:owner.into(),generation:1,offer:None,compact:false,suspended:false,ready:false,seq:0,pending:None,requests:VecDeque::new(),replies:VecDeque::new()}}
    fn reset(&mut self,owner:String){self.owner=owner;self.generation+=1;self.pending=None;self.seq=0;self.requests.clear();self.replies.clear();self.offer=None;}
    fn status(&self,online:bool)->Value{json!({"session":self.session,"generation":self.generation,"owner":self.owner,"online":online,"seq":self.seq,"offer":self.offer})}
    fn verify(&self,v:&Value)->Result<(),String>{
        if v["version"]!=1||v["session"]!=self.session||v["generation"].as_u64()!=Some(self.generation)||v["owner"]!=self.owner{Err("作者会话或连接代数已过期".into())}else{Ok(())}
    }
    fn request(&mut self,v:&Value)->Result<(),String>{
        self.verify(v)?;
        if !matches!(v["kind"].as_str(),Some("surfaces"|"pick"|"inspect"|"preview"|"debug"|"learn"|"stop"|"runtime"|"legacy"|"record"))||
            !v["requestId"].as_str().is_some_and(|s|Uuid::parse_str(s).is_ok())||
            !v["draftId"].as_str().is_some_and(|s|!s.is_empty()&&s.len()<=512)||v["revision"].as_u64().is_none()||
            v["seq"].as_u64()!=Some(self.seq+1)||!v["payload"].is_object()||v.to_string().len()>MAX_BYTES{return Err("作者请求格式、顺序或大小无效".into());}
        let allowed:&[&str]=match v["kind"].as_str().unwrap(){
            "record"=>&["recordId","epoch","command","cursor"],"surfaces"|"stop"|"legacy"=>&[],"runtime"=>&["control","run","stamp","cursor","serial"],"pick"=>&["recordId","epoch","routes","protocol","intent","draft","key","surfaceRevision","stepId","moduleId","targetId"],"preview"=>&["draft","key","surfaceRevision","stepId","moduleId","targetId"],
            "inspect"=>&["draft","key","surfaceRevision","stepId","moduleId"],"debug"=>&["draft","stepId","sources","trial"],"learn"=>&["draft","stepId","entry","release","resume"],_=>unreachable!()
        };
        let payload=v["payload"].as_object().unwrap();
        if v.as_object().is_none_or(|row|row.len()!=10)||payload.keys().any(|key|!allowed.contains(&key.as_str())){return Err("作者请求包含未知字段".into());}
        for (key,value) in payload{
            let valid=match key.as_str(){
                "recordId"|"run"|"stamp"=>value.as_str().is_some_and(|s|Uuid::parse_str(s).is_ok()),
                "epoch"=>value.as_u64().is_some_and(|n|n<=100000),
                "cursor"=>value.as_u64().is_some_and(|n|n<=if v["kind"]=="runtime"{9007199254740991}else{100000}),
                "command"=>matches!(value.as_str(),Some("start"|"pause"|"resume"|"stop"|"cancel"|"page"|"status")),
                "routes"=>value.as_array().is_some_and(|rows|rows.len()<=24&&rows.iter().all(|r|r.as_object().is_some_and(|o|o.len()==2)&&["key","revision"].iter().all(|k|r[*k].as_str().is_some_and(|s|!s.is_empty()&&s.len()<=4096)))),
                "protocol"=>value=="semantic-v2",
                "intent"=>matches!(value.as_str(),Some("bind"|"library")) ||
                    (value=="guide-point" && payload.get("protocol").is_some_and(|v|v=="semantic-v2") &&
                     ["moduleId","stepId","surfaceRevision","key","draft"].iter().all(|k|payload.contains_key(*k)) &&
                     !["recordId","epoch","targetId"].iter().any(|k|payload.contains_key(*k)) &&
                     payload.get("routes").is_none_or(|v|v.as_array().is_some_and(|r|r.is_empty()))),
                "resume"|"trial"=>value.is_boolean(),
                "serial"=>value.as_u64().is_some(),
                "control"=>matches!(value.as_str(),Some("pause"|"resume"|"observe"|"back"|"replay"|"retry"|"debug-skip"|"stop")),
                "draft"|"sources"=>value.as_str().is_some_and(|s|s.len()==64&&s.bytes().all(|b|b.is_ascii_hexdigit())),
                _=>value.as_str().is_some_and(|s|!s.is_empty()&&s.len()<=4096)
            };
            if !valid{return Err("作者请求字段类型不正确".into());}
        }
        if v["kind"]=="runtime" && !(payload.is_empty() ||
            (payload.len()==3 && ["control","run","stamp"].iter().all(|k|payload.contains_key(*k))) ||
            (payload.len()==3 && ["cursor","run","serial"].iter().all(|k|payload.contains_key(*k)))) {return Err("调试请求缺少当前控制凭据或分页地址".into());}
        if v["kind"]=="record" && (!["recordId","command","epoch"].iter().all(|k|payload.contains_key(*k)) || (payload.contains_key("cursor") != (payload["command"]=="page"))) {return Err("录制事务字段无效".into());}
        if self.pending.is_some()||self.requests.len()>=LIMIT||!self.replies.is_empty(){return Err("作者工作台请求尚未结束".into());}
        self.seq+=1;let mut ticket=v.clone();ticket.as_object_mut().unwrap().remove("payload");self.pending=Some(ticket);self.requests.push_back(v.clone());Ok(())
    }
    fn reply(&mut self,v:&Value)->Result<(),String>{
        self.verify(v)?;
        let mut ticket=v.clone();let row=ticket.as_object_mut().ok_or("回执格式无效")?;
        row.remove("result");row.remove("error");
        if self.pending.as_ref()!=Some(&ticket)||v.to_string().len()>MAX_BYTES||v.get("result").is_some()==v.get("error").is_some(){return Err("工作台回执过期或不匹配".into());}
        if v["kind"]=="runtime" && v.get("result").is_some() && !valid_run_page(&v["result"]) {return Err("调试回执的字段或分页无效".into());}
        self.pending=None;self.replies.push_back(v.clone());Ok(())
    }
}
fn valid_run_page(page:&Value)->bool{
    let keys=|v:&Value,fields:&[&str]|v.as_object().is_some_and(|o|o.len()==fields.len() && fields.iter().all(|k|o.contains_key(*k)));
    let id=|v:&Value|v.as_str().is_some_and(|s|Uuid::parse_str(s).is_ok());
    let text=|v:&Value|v.as_str().is_some_and(|s|s.len()<=32768&&!s.chars().any(char::is_control));
    if !keys(page,&["header","rows","cursor","next"])||page.to_string().len()>128*1024{return false;}
    let Some(rows)=page["rows"].as_array() else{return false;};
    let Some(cursor)=page["cursor"].as_u64() else{return false;};
    let h=&page["header"];
    if h.is_null(){return rows.is_empty()&&cursor==0&&page["next"].is_null();}
    if !keys(h,&["version","mode","run","digest","serial","status","step","entry","visit","workspace","document","generation","viewport","window","count","timers","actions","stamp"])||
        h["version"]!=1||!id(&h["run"])||!id(&h["stamp"])||h.to_string().len()>32768||
        !matches!(h["mode"].as_str(),Some("preview"|"debug"|"trial"|"learn"))||
        !matches!(h["status"].as_str(),Some("idle"|"entering"|"saving"|"active"|"paused"|"blocked"|"finished"|"stopped"))||
        !h["digest"].as_str().is_some_and(|s|s.len()==64&&s.bytes().all(|b|b.is_ascii_hexdigit()))||
        !["step","entry","workspace","document","viewport","window"].iter().all(|k|text(&h[*k]))||
        !["count","serial","timers","visit","generation"].iter().all(|k|h[*k].as_u64().is_some())||
        !h["actions"].as_array().is_some_and(|a|a.len()<=8&&a.iter().all(|v|matches!(v.as_str(),Some("pause"|"resume"|"observe"|"back"|"replay"|"retry"|"debug-skip"|"stop")))){return false;}
    let count=h["count"].as_u64().unwrap();let Some(end)=cursor.checked_add(rows.len() as u64) else{return false;};
    end<=count && (if end==count{page["next"].is_null()}else{!rows.is_empty()&&page["next"].as_u64()==Some(end)})&&rows.len()<=64&&rows.iter().all(|r|
        keys(r,&["kind","id","step","state","value","count"])&&matches!(r["kind"].as_str(),Some("step"|"edge"|"visit"|"guard"|"module"|"condition"|"slot"|"member"|"diagnostic"|"lease"|"target"))&&
        matches!(r["state"].as_str(),Some("active"|"entering"|"saving"|"paused"|"blocked"|"finished"|"stopped"|"idle"|"starting"|"waiting"|"delayed"|"completed"|"skipped"|"debug-skipped"|"back"|"replay"|"retry"|"error"|"exited"|"true"|"false"|"unknown"|"available"|"matched"|"resolved"))&&
        ["id","step","value"].iter().all(|k|text(&r[*k]))&&r["count"].as_u64().is_some())
}
fn focus(view:&Webview)->Result<(),String>{let w=view.window();w.unminimize().map_err(|e|e.to_string())?;w.set_focus().map_err(|e|e.to_string())?;view.set_focus().map_err(|e|e.to_string())}
fn build(app:&AppHandle,host:&Host)->Result<(),String>{
    let url:tauri::Url=format!("{}/?author=1",host.origin).parse().map_err(|_|"作者地址无效")?;let allowed=url.clone();
    let mut builder=WebviewWindowBuilder::new(app,LABEL,WebviewUrl::External(url))
        .title("教学编排器 · 折纸工坊").inner_size(1260.,800.).min_inner_size(650.,480.)
        .data_directory(runtime_root().join("profile")).disable_drag_drop_handler()
        .initialization_script("Object.defineProperty(window,'__origamiAuthorRole',{value:'author'});")
        .on_navigation(move|u|*u==allowed)
        .on_new_window(|_,_|tauri::webview::NewWindowResponse::Deny).on_permission_request(|_,_|tauri::webview::PermissionResponse::Deny)
        .on_download(|_,_|false);
    if let Some(args)=browser_args(){builder=builder.additional_browser_args(&args);}
    let w=builder.build().map_err(|e|e.to_string())?;let app=app.clone();
    w.on_window_event(move|event|match event{
        WindowEvent::CloseRequested{api,..}=>{
            if app.state::<Host>().author.lock().unwrap().as_ref().is_some_and(|l|l.ready){
                api.prevent_close();if let Some(v)=app.get_webview(LABEL){let _=v.eval("window.dispatchEvent(new Event('author-close-request'))");}
            }
        }
        WindowEvent::Destroyed=>{app.state::<Host>().author.lock().unwrap().take();
            if app.state::<Host>().documents.lock().unwrap().windows.is_empty(){request_exit(app.clone());}}
        _=>{}
    });Ok(())
}
#[tauri::command]
pub(super) async fn desktop_author(app:AppHandle,view:Webview,host:State<'_,Host>,action:String,input:Value)->Result<Value,String>{
    let url=view.url().map_err(|e|e.to_string())?;
    let author=view.label()==LABEL&&view.window().label()==LABEL&&url.origin().ascii_serialization()==host.origin&&url.path()=="/"&&url.query()==Some("author=1");
    if !author&&documents::role(&view,&host)?!=documents::Role::Document{return Err("需要已登记的作者窗或作品窗".into());}
    if !author&&matches!(action.as_str(),"compact"|"end-compact"|"open"){
        let mut slot=host.author.lock().unwrap();
        if slot.as_ref().is_some_and(|link|link.compact&&app.get_webview(&link.owner).is_none()){slot.take();}
        if action=="compact"{
            if slot.is_some(){return Err("已有可写作者实例，请返回该窗口".into());}
            let mut link=AuthorLink::new(view.label());link.compact=true;let status=link.status(true);*slot=Some(link);return Ok(status);
        }
        if action=="end-compact"{
            if slot.as_ref().is_some_and(|l|l.compact&&l.owner==view.label()&&input["session"]==l.session){slot.take();return Ok(Value::Null);}
            return Err("紧凑作者租约已过期".into());
        }
        if let Some(link)=slot.as_ref().filter(|l|l.compact){
            let owner=app.get_webview(&link.owner).ok_or("作者工作台已离线")?;drop(slot);focus(&owner)?;return Ok(json!({"compact":true}));
        }
    }
    if action=="open"&&!author{
        let create={
            let mut slot=host.author.lock().unwrap();
            if let Some(link)=slot.as_mut(){if link.owner!=view.label(){link.offer=Some(view.label().into());}false}
            else{*slot=Some(AuthorLink::new(view.label()));true}
        };
        if create{if let Err(e)=build(&app,&host){host.author.lock().unwrap().take();return Err(e);}}
        if let Some(v)=app.get_webview(LABEL){focus(&v)?;}
        let slot=host.author.lock().unwrap();let link=slot.as_ref().ok_or("作者窗口已关闭")?;
        return Ok(if link.owner==view.label(){link.status(true)}else{json!({"offered":true,"session":link.session})});
    }
    if action=="export"&&(author||host.author.lock().unwrap().as_ref().is_some_and(|l|l.compact&&l.owner==view.label())){
        let name=input["name"].as_str().ok_or("缺少文件名")?.to_owned();
        if name.len()>220||!name.ends_with(".json")||name.contains(['/', '\\', ':']){return Err("无效的教程文件名".into());}
        let data=input["text"].as_str().filter(|s|s.len()<=8*1024*1024).ok_or("教程文件过大")?.to_owned();
        let parent=view.window();
        return tauri::async_runtime::spawn_blocking(move||{
            let path=rfd::FileDialog::new().set_parent(&parent).add_filter("教程 JSON",&["json"]).set_file_name(name).save_file();
            let Some(path)=path else{return Ok(json!(false));};
            let dir=path.parent().ok_or("无效的目标目录")?;
            let mut tmp=tempfile::NamedTempFile::new_in(dir).map_err(|e|e.to_string())?;
            use std::io::Write;tmp.write_all(data.as_bytes()).map_err(|e|e.to_string())?;tmp.as_file().sync_all().map_err(|e|e.to_string())?;tmp.persist(path).map_err(|e|e.to_string())?;
            Ok(json!(true))
        }).await.map_err(|e|e.to_string())?;
    }
    let mut slot=host.author.lock().unwrap();let link=slot.as_mut().ok_or("作者窗口已离线")?;
    if link.compact{return Err("该草稿由紧凑作者窗口写入".into());}
    if !author&&view.label()!=link.owner{return Err("此工作台未获得作者连接".into());}
    let online=app.get_webview(&link.owner).is_some()&&link.owner.strip_prefix("doc-").is_some_and(|id|host.documents.lock().unwrap().documents.get(id).is_some_and(|d|d.visible&&d.ready));
    if !online&&!link.suspended{let offer=link.offer.take();link.reset(link.owner.clone());link.offer=offer;}
    link.suspended=!online;
    match (author,action.as_str()){
        (true,"ready")=>{if link.ready{link.reset(link.owner.clone());}link.ready=true;Ok(link.status(online))}
        (_,"status")=>Ok(link.status(online)),
        (true,"accept")=>{let offered=link.offer.clone().filter(|n|input["offer"]==n.as_str()&&app.get_webview(n).is_some()).ok_or("工作台连接邀请已失效")?;link.reset(offered);Ok(link.status(true))}
        (true,"disconnect")=>{link.reset(String::new());Ok(link.status(false))}
        (true,"close")=>{link.ready=false;drop(slot);view.window().destroy().map_err(|e|e.to_string())?;Ok(Value::Null)}
        (true,"focus-owner") if online=>{let other=app.get_webview(&link.owner).ok_or("工作台已关闭")?;drop(slot);focus(&other)?;Ok(Value::Null)}
        (false,"focus-workbench")=>{drop(slot);focus(&view)?;Ok(Value::Null)}
        (false,"focus-author")=>{let other=app.get_webview(LABEL).ok_or("作者窗已关闭")?;drop(slot);focus(&other)?;Ok(Value::Null)}
        (true,"request") if online=>{link.request(&input)?;Ok(Value::Null)}
        (false,"reply") if online=>{link.reply(&input)?;Ok(Value::Null)}
        (true,"cancel")=>{link.verify(&input)?;if link.pending.as_ref().is_some_and(|p|p["requestId"]==input["requestId"]){link.pending=None;link.requests.clear();}link.replies.retain(|p|p["requestId"]!=input["requestId"]);Ok(Value::Null)}
        (_,"poll")=>{link.verify(&input)?;let packets:Vec<_>=if author{link.replies.drain(..).collect()}else{link.requests.drain(..).collect()};Ok(json!({"packets":packets,"pending":link.pending.as_ref().map(|p|&p["requestId"]),"online":online}))}
        _=>Err("当前窗口或连接不支持该作者操作".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn packet(link: &AuthorLink) -> Value {
        json!({"version":1,"session":link.session,"owner":link.owner,"generation":link.generation,
            "seq":1,"requestId":Uuid::new_v4().to_string(),"draftId":"draft","revision":3,"kind":"surfaces","payload":{}})
    }
    #[test]
    fn record_commands_require_bound_ticket_and_separate_pages() {
        let mut link=AuthorLink::new("doc-real");
        let mut msg=packet(&link);
        msg["kind"]=json!("record");
        let id=Uuid::new_v4().to_string();
        msg["payload"]=json!({"recordId":id,"epoch":2,"command":"page","cursor":0});
        for (key,value) in [("command",json!("start")),("recordId",json!("forged")),("epoch",json!(-1)),("cursor",json!(100001)),("path",json!("private"))] {
            let mut wrong=msg.clone();wrong["payload"][key]=value;
            assert!(link.request(&wrong).is_err());assert!(link.pending.is_none());
        }
        link.request(&msg).unwrap();
        let mut ack=link.pending.clone().unwrap();ack["result"]=json!({"rows":[]});
        let mut wrong=ack.clone();wrong["draftId"]=json!("second");assert!(link.reply(&wrong).is_err());
        link.reset("next".into());assert!(link.reply(&ack).is_err());
    }
    #[test]
    fn guide_point_is_scoped_to_the_author_module_and_one_surface() {
        let mut link=AuthorLink::new("doc-edit");
        let mut msg=packet(&link);msg["kind"]=json!("pick");
        msg["payload"]=json!({"protocol":"semantic-v2","intent":"guide-point","moduleId":"guide","stepId":"step","surfaceRevision":"r1","key":"one","draft":"a".repeat(64),"routes":[]});
        for (key,value) in [("targetId",json!("other")),("moduleId",json!("")),("routes",json!([{"key":"two","revision":"r1"}])),("recordId",json!(Uuid::new_v4().to_string()))]{
            let mut bad=msg.clone();bad["payload"][key]=value;assert!(link.request(&bad).is_err());assert!(link.pending.is_none());
        }
        link.request(&msg).unwrap();
    }
    #[test]
    fn pick_requests_validate_semantic_routes_and_utf8_reply_size() {
        let mut link=AuthorLink::new("doc-edit");
        let mut msg=packet(&link);msg["kind"]=json!("pick");
        msg["payload"]=json!({"protocol":"semantic-v2","intent":"bind","routes":[{"key":"real-cp","revision":"r1"}]});
        for (key,value) in [("protocol",json!("unknown")),("intent",json!("run")),("routes",json!([{"key":"x","revision":"r1","extra":true}])),("routes",json!(vec![json!({"key":"x","revision":"r"});25]))]{
            let mut bad=msg.clone();bad["payload"][key]=value;assert!(link.request(&bad).is_err());assert!(link.pending.is_none());
        }
        link.request(&msg).unwrap();let mut ack=link.pending.clone().unwrap();ack["result"]=json!("字".repeat(MAX_BYTES/3+1));
        assert!(link.reply(&ack).is_err());assert!(link.pending.is_some());
        ack["result"]=json!({"id":"x","rows":[]});link.reply(&ack).unwrap();assert!(link.reply(&ack).is_err());
    }
    #[test]
    fn author_rejects_wrong_scope_replays_and_unrecognized_commands() {
        let mut link=AuthorLink::new("doc-real"); let message=packet(&link);
        for (k,value) in [("owner",json!("doc-other")),("generation",json!(7)),("seq",json!(2)),("kind",json!("operate")),("extra",json!("no")),("payload",json!({"command":"dispatch"}))] {
            let mut wrong=message.clone();wrong[k]=value;assert!(link.request(&wrong).is_err());assert!(link.pending.is_none());
        }
        link.request(&message).unwrap();assert!(link.request(&message).is_err());
        let mut ack=link.pending.clone().unwrap();ack["result"]=json!([]);
        let mut wrong=ack.clone();wrong["revision"]=json!(4);assert!(link.reply(&wrong).is_err());link.reply(&ack).unwrap();assert!(link.reply(&ack).is_err());
        link.reset("doc-new".into());assert!(link.replies.is_empty());assert!(link.reply(&ack).is_err());
    }
}
