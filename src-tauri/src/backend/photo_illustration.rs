use super::ApiError;
use axum::body::Body;
use http_body_util::BodyExt;
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, path::PathBuf, process::Stdio, sync::Mutex};
use tokio::{io::AsyncWriteExt, process::Command};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all="lowercase")]
enum PhotoMode {
    #[default]
    Structure,
    Classic,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all="camelCase", deny_unknown_fields)]
pub struct Options {
    name:String,
    #[serde(default)]
    mode:PhotoMode,
    resolution:u32,
    colors:u8,
    brightness:f64,
    paper_edges:bool,
}
impl Options {
    pub fn parse(encoded:&str)->Result<Self,ApiError>{
        let decoded=percent_encoding::percent_decode_str(encoded).decode_utf8()
            .map_err(|_|ApiError::new(400,"照片参数编码无效。"))?;
        let opts:Self=serde_json::from_str(&decoded).map_err(|_|ApiError::new(400,"照片转换参数无效。"))?;
        if !(320..=1600).contains(&opts.resolution) || !(2..=24).contains(&opts.colors) || !(0.0..=2.0).contains(&opts.brightness) {
            return Err(ApiError::new(400,"照片转换参数超出范围。"));
        }
        Ok(opts)
    }
}

#[cfg(test)]
mod tests {
    use super::Options;
    use serde_json::json;

    #[test]
    fn photo_mode_is_validated_and_forwarded_to_the_worker() {
        let mut input=json!({"name":"折纸.png","resolution":800,"colors":8,"brightness":1.0,"paperEdges":true});
        for (mode,expected) in [(None,"structure"),(Some("structure"),"structure"),(Some("classic"),"classic")] {
            if let Some(mode)=mode { input["mode"]=mode.into(); }
            let options=Options::parse(&input.to_string()).unwrap();
            assert_eq!(serde_json::to_value(options).unwrap()["mode"],expected);
        }
        input["mode"]="unknown".into();
        assert!(Options::parse(&input.to_string()).is_err());
    }
}

struct Active {owner:Option<String>, stop:CancellationToken}
pub struct PhotoJobs {engine:PathBuf, active:Mutex<HashMap<Uuid,Active>>}
struct Lease<'a>{jobs:&'a PhotoJobs,id:Uuid}
impl Drop for Lease<'_>{
    fn drop(&mut self){self.jobs.active.lock().unwrap().remove(&self.id);}
}
impl PhotoJobs {
    pub fn new(engine:PathBuf)->Self{Self{engine,active:Mutex::new(HashMap::new())}}
    pub fn cancel(&self,id:Uuid,owner:Option<&str>){
        if let Some(job)=self.active.lock().unwrap().get(&id){
            if job.owner.as_deref()==owner{job.stop.cancel();}
        }
    }
    pub fn close(&self,owner:Option<&str>){
        for job in self.active.lock().unwrap().values(){
            if owner.is_none()||job.owner.as_deref()==owner{job.stop.cancel();}
        }
    }
    pub async fn run(&self,id:Uuid,owner:Option<String>,options:Options,body:Body)->Result<Vec<u8>,ApiError>{
        let stop=CancellationToken::new();
        {
            use std::collections::hash_map::Entry;
            match self.active.lock().unwrap().entry(id){
                Entry::Vacant(slot)=>{slot.insert(Active{owner,stop:stop.clone()});}
                Entry::Occupied(_)=>return Err(ApiError::new(409,"这项照片转换已经在运行。")),
            }
        }
        let _lease=Lease{jobs:self,id};
        let mut command=Command::new(&self.engine);
        command.arg("--photo-illustration").env("PYTHONUTF8","1").env("OPENBLAS_NUM_THREADS","1")
            .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).kill_on_drop(true);
        #[cfg(windows)] command.creation_flags(0x08000000);
        let mut child=command.spawn().map_err(|_|ApiError::new(503,"无法启动离线照片引擎，请检查桌面版计算组件。"))?;
        let mut pipe=child.stdin.take().unwrap();
        let send=async move {
            let mut header=serde_json::to_vec(&options)?;
            header.push(b'\n');
            pipe.write_all(&header).await?;
            let mut body=body;
            while let Some(frame)=body.frame().await {
                let frame=frame.map_err(|_|ApiError::new(400,"照片读取中断。"))?;
                if let Ok(chunk)=frame.into_data(){pipe.write_all(&chunk).await?;}
            }
            pipe.shutdown().await?;
            Ok::<_,ApiError>(())
        };
        let collect=async move {child.wait_with_output().await.map_err(ApiError::from)};
        let output=tokio::select!{
            _=stop.cancelled()=>return Err(ApiError::new(409,"照片转换已取消。")),
            result=async {tokio::try_join!(send,collect)}=>result?.1,
        };
        if !output.status.success(){
            let message=String::from_utf8_lossy(&output.stderr);
            let detail=message.lines().rev().find(|s|!s.trim().is_empty()).unwrap_or("本机照片转换失败。");
            return Err(ApiError::new(422,detail));
        }
        // Only accept the fixed engine's structured result. The bytes can
        // then go directly to the WebView without serializing the SVG again.
        let result:serde_json::Value=serde_json::from_slice(&output.stdout).map_err(|_|ApiError::new(502,"照片引擎返回的数据无效。"))?;
        if result["svg"].as_str().is_none()||result["width"].as_u64().unwrap_or(0)==0||result["height"].as_u64().unwrap_or(0)==0 {
            return Err(ApiError::new(502,"照片引擎未返回完整插图。"));
        }
        Ok(output.stdout)
    }
}
