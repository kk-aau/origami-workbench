use super::{documents, Host};
use serde_json::{json, Value};
use std::collections::VecDeque;
use tauri::{AppHandle, Manager, State, Webview};
use uuid::Uuid;

const QUEUE_BYTE_LIMIT: usize = 32 * 1024 * 1024;
#[derive(Default)]
struct Inbox {
    messages: VecDeque<Value>,
    bytes: usize,
}
impl Inbox {
    fn push(&mut self, message: Value, size: usize) -> Result<(), String> {
        if self.messages.len() >= 256 || size > QUEUE_BYTE_LIMIT.saturating_sub(self.bytes) {
            return Err("教学消息积压，请重试".into());
        }
        self.bytes += size;
        self.messages.push_back(message);
        Ok(())
    }
    fn drain(&mut self) -> Vec<Value> {
        self.bytes = 0;
        self.messages.drain(..).collect()
    }
}
pub(super) struct Relay {
    owner: String,
    child: String,
    token: String,
    to_child: Inbox,
    to_owner: Inbox,
    last_owner: u64,
    last_child: u64,
    pick_entry: Option<String>,
}
pub(super) fn reserve(app:&AppHandle,host:&Host,owner:&str,child:&str,token:&str)->Result<(),String>{
    if Uuid::parse_str(token).is_err(){return Err("练习窗口令牌无效".into());}
    let mut slot=host.tutorial.lock().map_err(|_|"教学宿主不可用")?;
    if let Some(old)=slot.as_ref(){
        if app.get_webview(&old.owner).is_some()&&app.get_webview_window(&old.child).is_some(){return Err("另一个教学窗口正在使用".into());}
    }
    if let Some(old)=slot.take(){if old.child!=child&&app.get_webview(&old.owner).is_none(){if let Some(orphan)=app.get_webview_window(&old.child){let _=orphan.destroy();}}}
    *slot=Some(Relay{owner:owner.into(),child:child.into(),token:token.into(),to_owner:Inbox::default(),to_child:Inbox::default(),last_owner:0,last_child:0,pick_entry:None});
    Ok(())
}
fn packet(owner:bool,body:&Value,last:u64)->Result<(u64,usize),String>{
 let kind=body["kind"].as_str().ok_or("缺少消息类型")?;
 let seq=body["seq"].as_u64().filter(|n|last.checked_add(1)==Some(*n)).ok_or("窗口消息序号无效")?;
 let data=&body["data"];
 let shape=match (owner,kind){
  (true,"setup"|"pick")=>data["preview"].is_object()&&data["address"].is_object()&&data["refs"].is_array(),
  (true,"subscribe")=>data["stepEntryId"].is_string()&&data["windowId"].is_string(),
  (true,"layer")=>data["id"].is_string()&&data["ids"].is_array()&&data["spec"].is_object()&&data["ticket"].is_object(),
  (true,"remove")|(false,"error")=>data.as_str().is_some_and(|s|!s.is_empty()),
  (true,"status")=>data["status"].is_string()||data["feedback"].is_object(),
  (false,"ready")=>data["context"].is_object()&&data["targets"].is_object()&&data["capabilities"].is_array(),
  (false,"input")=>data["eventId"].is_string()&&data["actionId"].is_string()&&data["payload"].is_object(),
  (false,"control")=>data["request"].is_string()&&data["generation"].is_u64()&&data["action"].is_string(),
  (false,"pickResult")=>data["rows"].is_array()&&data["id"].is_string()&&data["revision"].is_string(),
  _=>false
 };
 let size=body.to_string().len();
 if !shape||body["v"]!=1||!body["entry"].as_str().is_some_and(|v|!v.is_empty()&&v.len()<=128)||
   size>if matches!(kind,"setup"|"pick"){24*1024*1024}else{1024*1024}{return Err("无效的教学消息".into());}
 Ok((seq,size))
}

#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn queue_refuses_over_budget_and_releases_on_poll(){
   let mut inbox=Inbox::default();
   inbox.push(json!("first"),QUEUE_BYTE_LIMIT).unwrap();
   assert!(inbox.push(json!("second"),1).is_err());
   assert_eq!(inbox.drain(),vec![json!("first")]);
   assert!(inbox.push(json!("retry"),5).is_ok());
 }
 #[test]fn relay_accepts_only_expected_sender_shape_and_sequence(){
  let good=json!({"kind":"remove","entry":"1","v":1,"seq":1,"data":"lease"});
  assert_eq!(packet(true,&good,0),Ok((1,good.to_string().len())));assert!(packet(false,&good,0).is_err());assert!(packet(true,&good,1).is_err());assert!(packet(true,&good,3).is_err());
  for (key,value) in [("entry",json!("")),("v",json!(2)),("data",Value::Null),("seq",json!(-1)),("data",json!("x".repeat(1024*1024)))]{let mut row=good.clone();row[key]=value;assert!(packet(true,&row,0).is_err());}
 }
}
#[tauri::command]
pub(super) async fn desktop_tutorial(app:AppHandle,view:Webview,host:State<'_,Host>,token:String,action:String,body:Value)->Result<Value,String>{
    let url=view.url().map_err(|e|e.to_string())?;
    if url.origin().ascii_serialization()!=host.origin||url.path()!="/"{return Err("教学窗口来源无效".into());}
    let mut slot=host.tutorial.lock().map_err(|_|"教学宿主不可用")?;
    let link=slot.as_mut().ok_or("教学窗口已释放")?;
    if token!=link.token{return Err("教学窗口代数已失效".into());}
    let owner=view.label()==link.owner;
    if owner{
        if documents::role(&view,&host)?!=documents::Role::Document{return Err("需要来源作品窗口".into());}
    }else if view.label()!=link.child||view.window().label()!=link.child||!url.query_pairs().any(|(k,v)|k=="cpPreview"&&v==token){
        return Err("调用者不属于此教学窗口".into());
    }
    if !owner&&app.get_webview(&link.owner).is_none(){
        let label=link.child.clone();*slot=None;drop(slot);
        if let Some(child)=app.get_webview_window(&label){let _=child.destroy();}
        return Err("教学来源窗口已关闭".into());
    }
    if owner&&action=="dispose"{
        let label=link.child.clone();*slot=None;drop(slot);
        if let Some(child)=app.get_webview_window(&label){child.destroy().map_err(|e|e.to_string())?;}
        return Ok(Value::Null);
    }
    if owner&&app.get_webview_window(&link.child).is_none(){return Err("独立 CP 窗口已关闭，请重试此步".into());}
    if action=="poll"{
        let queue=if owner{&mut link.to_owner}else{&mut link.to_child};
        return Ok(Value::Array(queue.drain()));
    }
    if action!="send"{return Err("未知教学操作".into());}
    let kind=body["kind"].as_str().unwrap_or("");
    if let Some(entry)=&link.pick_entry{
        if owner||link.last_child!=0||body["entry"].as_str()!=Some(entry.as_str())||!matches!(kind,"error"|"pickResult"){return Err("独立拾取票据或消息方向不符".into());}
    }else if kind=="pick"&&(!owner||link.last_owner!=0||link.last_child!=0)||kind=="pickResult"{return Err("独立拾取票据未授权".into());}
    let first_pick=if owner&&kind=="pick"{body["entry"].as_str().map(str::to_owned)}else{None};
    let last=if owner{&mut link.last_owner}else{&mut link.last_child};
    let (seq,size)=packet(owner,&body,*last)?;
    if kind=="pickResult"&&size>512*1024{return Err("独立拾取回执超出大小限制".into());}
    let queue=if owner{&mut link.to_child}else{&mut link.to_owner};
    queue.push(body,size)?;
    *last=seq;if first_pick.is_some(){link.pick_entry=first_pick;}Ok(json!(true))
}
