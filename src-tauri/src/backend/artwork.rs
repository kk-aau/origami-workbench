use super::{ApiError, storage::{Storage,SummaryCache,CachedSummary,file_stamp,atomic_bytes,atomic_json,digest,intent_lock,now,regex,regular_bytes},validation::validate_doc};
use chrono::{DateTime, Utc};
use serde::Serialize;
use serde::de::{Deserialize,Deserializer,MapAccess,SeqAccess,Visitor};
use serde_json::{json, value::RawValue, Value};
use std::{collections::{HashMap,HashSet}, fs, io::Write, path::Path};

const CONFLICT_MESSAGE:&str="此完整作品恢复副本已在其他窗口更新或删除，当前作品仍保留，请另存完整作品后重试。";
fn error(status:u16,message:impl Into<String>,code:&str)->ApiError{let mut e=ApiError::new(status,message);e.data=json!({"code":code});e}
fn invalid(message:impl Into<String>)->ApiError{error(400,message,"artwork_recovery_invalid")}
fn conflict()->ApiError{error(409,CONFLICT_MESSAGE,"artwork_recovery_conflict")}
fn exact(value:&Value,keys:&[&str])->bool{value.as_object().is_some_and(|map|map.len()==keys.len()&&keys.iter().all(|k|map.contains_key(*k)))}
fn validate_id(id:&str)->Result<(),ApiError>{if regex(r"^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$").is_match(id){Ok(())}else{Err(invalid("完整作品恢复编号无效。"))}}
pub fn is_record_file(name:&str)->bool{regex(r"^artwork-recovery-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.json$").is_match(name)}
fn filename(id:&str)->String{format!("artwork-recovery-{id}.json")}

/// Match the original local-service envelope boundary. Detailed model and pose
/// geometry validation remains in the unchanged renderer restore codecs.
pub fn validate_artwork(text:&str)->Result<Value,ApiError>{
    let value:Value=serde_json::from_str(text).map_err(|_|invalid("完整作品恢复副本不是有效 JSON。"))?;
    validate_artwork_value(&value)?;Ok(value)
}
/// Keep the optional drawing settings aligned with the renderer's validator.
/// Older drawings omit these settings; geometry is still checked independently.
fn validate_diagram_basic_settings(settings:&Value)->Result<(),ApiError>{
    let bad=||invalid("完整作品折序基本设置无效。");let paper=&settings["paper"];
    let shape=paper["shape"].as_str().filter(|shape|["square","rectangle","triangle","regular","custom"].contains(shape)).ok_or_else(bad)?;
    let limit=if shape=="custom"{1_000_000.0}else{100_000.0};
    if !settings.is_object()||!["width","height"].iter().all(|key|paper[*key].as_f64().is_some_and(|n|n.is_finite()&&n>0.0&&n<=limit))
        ||!paper["sides"].as_f64().is_some_and(|n|n.fract()==0.0&&(3.0..=64.0).contains(&n))||!settings["adaptiveLines"].is_boolean(){return Err(bad())}
    let color=|value:&Value,short:bool|value.as_str().is_some_and(|s|regex(if short{r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$"}else{r"^#[0-9a-fA-F]{6}$"}).is_match(s));
    let colors=&settings["colors"];if !exact(colors,&["front","back","line"])||!["front","back","line"].iter().all(|key|color(&colors[*key],false)){return Err(bad())}
    let defaults=&settings["lineDefaults"];let styles=["valley","mountain","crease","auxiliary","boundary"];
    if !exact(defaults,&styles){return Err(bad())}
    for style in styles{
        let line=&defaults[style];let fields=if line.get("globalFields").is_some(){&["color","width","strokePattern","globalFields"][..]}else{&["color","width","strokePattern"][..]};
        if !exact(line,fields)||!color(&line["color"],true)||!line["width"].as_f64().is_some_and(|n|n.is_finite()&&(1e-6..=1000.0).contains(&n))
            ||!line["strokePattern"].as_str().is_some_and(|s|["solid","dashed","dash-dot","dotted"].contains(&s)){return Err(bad())}
        if let Some(fields)=line.get("globalFields"){
            let fields=fields.as_array().filter(|fields|fields.len()<=3).ok_or_else(bad)?;let mut seen=HashSet::new();
            for field in fields{let field=field.as_str().filter(|s|["color","width","strokePattern"].contains(s)).ok_or_else(bad)?;if !seen.insert(field){return Err(bad())}}
        }
    }
    Ok(())
}
fn validate_diagram_state(state:&Value)->Result<(),ApiError>{
    if !exact(state,&["id","doc","revision"])||!state["id"].is_string()||!state["revision"].as_u64().is_some_and(|n|n<=9_007_199_254_740_991){return Err(invalid("完整作品折序源记录无效。"))}
    validate_doc(&state["doc"])
}

fn validate_diagram_branches(diagram:&Value)->Result<(),ApiError>{
    let bad=||invalid("完整作品的分支步骤或编号无效。");
    if let Some(order)=diagram.get("branchOrder"){
        let mut seen=HashSet::new();
        for id in order.as_array().ok_or_else(bad)?{if !seen.insert(id.as_str().ok_or_else(bad)?){return Err(bad())}}
    }
    if diagram.get("branchSteps").is_none()&&diagram.get("branchLabels").is_none(){return Ok(())}
    let mut outputs=HashMap::new();
    let mut children:HashMap<&str,HashSet<&str>>=HashMap::new();
    let mut previous=None;
    for step in diagram["steps"].as_array().ok_or_else(bad)?{
        let id=step["id"].as_str().ok_or_else(bad)?;
        if outputs.insert(id,step["afterId"].as_str().ok_or_else(bad)?).is_some(){return Err(bad())}
        if let Some(parent)=previous{children.entry(parent).or_default().insert(id);}
        previous=Some(id);
    }
    if let Some(others)=diagram.get("branchSteps"){
        let entries=others.as_array().ok_or_else(bad)?;
        for entry in entries{
            if !exact(entry,&["parentId","step","after"]){return Err(bad())}
            validate_diagram_state(&entry["after"])?;
            let id=entry["step"]["id"].as_str().ok_or_else(bad)?;
            let after=entry["after"]["id"].as_str().ok_or_else(bad)?;
            if entry["step"]["afterId"].as_str()!=Some(after)||outputs.insert(id,after).is_some(){return Err(bad())}
            children.entry(entry["parentId"].as_str().ok_or_else(bad)?).or_default().insert(id);
        }
        for entry in entries{
            let parent=entry["parentId"].as_str().ok_or_else(bad)?;
            if outputs.get(parent).copied()!=Some(entry["step"]["beforeId"].as_str().ok_or_else(bad)?){return Err(bad())}
        }
    }
    if let Some(rules)=diagram.get("branchLabels"){
        for (parent,rule) in rules.as_object().ok_or_else(bad)?{
            let arms=children.get(parent.as_str()).filter(|arms|arms.len()>1).ok_or_else(bad)?;
            let mode=rule["mode"].as_str().ok_or_else(bad)?;
            if !matches!(mode,"upper"|"lower"|"number"|"custom"){return Err(bad())}
            if let Some(labels)=rule.get("labels"){
                if mode!="custom"||!exact(rule,&["mode","labels"]){return Err(bad())}
                let mut used=HashSet::new();
                for (id,text) in labels.as_object().ok_or_else(bad)?{
                    let label=text.as_str().ok_or_else(bad)?;
                    if !arms.contains(id.as_str())||label.trim().is_empty()||label.trim()!=label||label.chars().any(|c|c<='\u{1f}'||c=='\u{7f}')||!used.insert(label){return Err(bad())}
                }
            }else if !exact(rule,&["mode"]){return Err(bad())}
        }
    }
    Ok(())
}
fn validate_diagram_record(diagram:&Value)->Result<(),ApiError>{
    let mut fields=vec!["format","version","name","states","steps","activeStepId"];
    for optional in ["basicSettings","exportSettings","spatialContactSolutions","branchSteps","branchOrder","branchLabels","thumbnails","insertion"] {
        if diagram.get(optional).is_some(){fields.push(optional);}
    }
    if !exact(diagram,&fields)||diagram["format"]!="zhezhi-diagram"||diagram["version"]!=1||!diagram["states"].is_array()||!diagram["steps"].as_array().is_some_and(|x|!x.is_empty())||diagram["states"].as_array().unwrap().len()!=diagram["steps"].as_array().unwrap().len()+1{return Err(invalid("完整作品折序记录无效。"))}
    if let Some(thumbs)=diagram.get("thumbnails"){
        let png=regex(r"^data:image/png;base64,[A-Za-z0-9+/]+=*$");
        if !thumbs.as_object().is_some_and(|items|items.values().all(|t|exact(t,&["key","src"])&&t["key"].is_string()&&t["src"].as_str().is_some_and(|s|png.is_match(s)))){return Err(invalid("完整作品折序缩略图无效。"))}
    }
    if let Some(settings)=diagram.get("basicSettings"){validate_diagram_basic_settings(settings)?;}
    if let Some(settings)=diagram.get("exportSettings"){
        let bad=||invalid("完整作品中的折序导出设置无效。");
        if !settings.is_object()||["pdf","cp"].iter().any(|key|settings.get(*key).is_some_and(|v|!v.is_object()))
            ||settings.get("format").is_some_and(|v|!matches!(v.as_str(),Some("pdf"|"images")))
            ||settings.get("coverCPSource").is_some_and(|v|!matches!(v.as_str(),Some("last"|"editor"|"file"))){return Err(bad())}
        if let Some(doc)=settings.pointer("/pdf/coverCPDoc"){validate_doc(doc)?;}
        if let Some(doc)=settings.pointer("/cp/snapshot/doc"){validate_doc(doc)?;}
    }
    for state in diagram["states"].as_array().unwrap(){validate_diagram_state(state)?;}
    validate_diagram_branches(diagram)?;
    Ok(())
}
fn validate_diagram_insertion(draft:&Value,session:&Value)->Result<(),ApiError>{
    let bad=||invalid("完整作品的折序插入草稿无效。");
    let mut fields=vec!["original","targetStepId"];
    for key in ["leafId","continuationId"]{if session.get(key).is_some(){fields.push(key);}}
    let original=&session["original"];
    if !exact(session,&fields)||original.get("insertion").is_some()
        ||draft["branchSteps"].as_array().is_some_and(|entries|!entries.is_empty()){return Err(bad())}
    validate_diagram_record(original)?;
    for diagram in [draft,original]{
        let states=diagram["states"].as_array().unwrap();
        let steps=diagram["steps"].as_array().unwrap();
        if !diagram["name"].is_string()||!steps.iter().any(|step|step["id"]==diagram["activeStepId"])
            ||steps.iter().enumerate().any(|(i,step)|step["beforeId"]!=states[i]["id"]||step["afterId"]!=states[i+1]["id"]){return Err(bad())}
    }
    let target=session["targetStepId"].as_str().ok_or_else(bad)?;
    let steps=original["steps"].as_array().unwrap();
    let states=original["states"].as_array().unwrap();
    let branches=original["branchSteps"].as_array().into_iter().flatten();
    let mut reserved=HashSet::new();
    let mut parents=HashMap::new();
    let mut target_start=None;
    let identifier=|value:&Value|value.as_str().is_some_and(|s|!s.trim().is_empty());
    for state in states.iter().chain(branches.clone().map(|entry|&entry["after"])){
        if !identifier(&state["id"])||!reserved.insert(state["id"].as_str().unwrap()){return Err(bad())}
    }
    let route=steps.iter().enumerate().map(|(i,step)|(step,i.checked_sub(1).and_then(|n|steps[n]["id"].as_str())));
    for (step,parent) in route.chain(branches.map(|entry|(&entry["step"],entry["parentId"].as_str()))){
        if !identifier(&step["id"]){return Err(bad())}
        let id=step["id"].as_str().unwrap();
        if !reserved.insert(id){return Err(bad())}
        parents.insert(id,parent);
        if id==target{target_start=step["beforeId"].as_str();}
    }
    if target_start.is_none()||target_start!=draft["states"][0]["id"].as_str(){return Err(bad())}
    if let Some(leaf)=session.get("leafId"){
        let mut cursor=leaf.as_str().ok_or_else(bad)?;
        let mut visited=HashSet::new();
        while cursor!=target{
            if !visited.insert(cursor){return Err(bad())}
            cursor=parents.get(cursor).copied().flatten().ok_or_else(bad)?;
        }
    }
    let draft_steps=draft["steps"].as_array().unwrap();
    if let Some(continuation)=session.get("continuationId"){
        if !identifier(continuation)||draft_steps.last().and_then(|s|s.get("id"))!=Some(continuation){return Err(bad())}
    }
    for item in draft_steps.iter().chain(draft["states"].as_array().unwrap().iter().skip(1)){
        if !identifier(&item["id"])||!reserved.insert(item["id"].as_str().unwrap()){return Err(bad())}
    }
    Ok(())
}
mod corigami;
mod pattern;

/// Validate v1 drafts before replacing disk records. Formula evaluation and
/// geometry remain generation-time checks, including for dormant rules.
pub(super) fn validate_pattern(pattern:&Value)->Result<(),ApiError>{
    use self::pattern::{fields,identifier,tile_key};
    let bad=||invalid("完整作品的镶嵌设计源稿无效。");
    if !fields(pattern,&["format","version","name","source","variables","points","edges","circles","faces","constraints","array","spiral","fold","layout"],&["detachedSpiral"])
        ||pattern["format"]!="zhezhi-pattern"||pattern["version"]!=1
        ||!pattern["name"].as_str().is_some_and(|s|pattern::text(s,256))
        ||!matches!(pattern["source"].as_str(),Some("sketch"|"spiral")){return Err(bad())}
    if let Some(base)=pattern.get("detachedSpiral"){
        if !exact(base,&["arms","shift","layers","turn","subdivide"])||!base["subdivide"].is_boolean(){return Err(bad())}
        let arms=base["arms"].as_u64().filter(|v|(3..=24).contains(v)).ok_or_else(bad)?;
        let shift=base["shift"].as_u64().filter(|v|*v<=21).ok_or_else(bad)?;
        let layers=base["layers"].as_u64().filter(|v|(1..=3000).contains(v)).ok_or_else(bad)?;
        if !pattern::spiral_size(arms,shift,layers,base["subdivide"]==true)||
           !base["turn"].as_f64().is_some_and(|v|v>0.&&v<360./(arms*(shift+1)) as f64){return Err(bad())}
    }
    let scalar=pattern::variables(&pattern["variables"]).ok_or_else(bad)?;
    let parameters=|value:&Value,keys:&[&str]|keys.iter().all(|k|scalar(&value[*k]));
    let mut ids=HashSet::new();
    let mut points=HashSet::new();
    let mut face_points=0;
    for group in ["points","edges","circles","faces","constraints"]{
        for item in pattern[group].as_array().filter(|v|v.len()<=4096).ok_or_else(bad)?{
            let id=item["id"].as_str().filter(|s|identifier(s)).ok_or_else(bad)?;
            if !ids.insert(id){return Err(bad())}
            let valid=match group{
                "points"=>fields(item,&["id","x","y"],&["locked"])&&parameters(item,&["x","y"])
                    &&item.get("locked").is_none_or(Value::is_boolean)&&points.insert(id),
                "edges"|"circles"=>{
                    let (a,b)=if group=="edges"{
                        if !exact(item,&["id","a","b","kind"])||!matches!(item["kind"].as_str(),Some("segment"|"line")){return Err(bad())}
                        ("a","b")
                    }else{
                        if !exact(item,&["id","center","through"]){return Err(bad())}
                        ("center","through")
                    };
                    item[a]!=item[b]&&[a,b].iter().all(|k|item[*k].as_str().is_some_and(|s|points.contains(s)))
                },
                "faces"|"constraints"=>{
                    let refs=item["points"].as_array().ok_or_else(bad)?;
                    if !refs.iter().all(|p|p.as_str().is_some_and(|s|points.contains(s))){return Err(bad())}
                    if group=="faces"{
                        face_points+=refs.len();
                        exact(item,&["id","points"])&&(3..=256).contains(&refs.len())&&face_points<=32768
                            &&refs.iter().filter_map(Value::as_str).collect::<HashSet<_>>().len()==refs.len()
                    }else{
                        let arity=match item["kind"].as_str(){
                            Some("coincident"|"distance"|"horizontal"|"vertical")=>2,
                            Some("collinear"|"angle")=>3,
                            Some("cocircular"|"equalLength"|"parallel"|"perpendicular"|"symmetric")=>4,
                            Some("equalAngle")=>6,_=>return Err(bad()),
                        };
                        fields(item,&["id","kind","points"],&["value"])&&refs.len()==arity
                            &&matches!(item["kind"].as_str(),Some("angle"|"distance"))==item.get("value").is_some()
                            &&item.get("value").is_none_or(&scalar)
                    }
                },
                _=>false,
            };
            if !valid{return Err(bad())}
        }
    }
    let array=&pattern["array"];
    let spiral=&pattern["spiral"];
    let fold=&pattern["fold"];
    if !exact(array,&["kind","columns","rows","ux","uy","vx","vy","cx","cy","count","turn","scale","mirror"])
        ||!matches!(array["kind"].as_str(),Some("single"|"grid"|"radial"|"spiral"))||!array["mirror"].is_boolean()
        ||!parameters(array,&["columns","rows","ux","uy","vx","vy","cx","cy","count","turn","scale"])
        ||!exact(spiral,&["arms","shift","layers","turn","align","subdivide"])
        ||!parameters(spiral,&["arms","shift","layers","turn"])||!spiral["align"].is_boolean()||!spiral["subdivide"].is_boolean()
        ||!fields(fold,&["method","angle","scale","width","overrides"],&["paper","remembered","seamOrder","design"])||!parameters(fold,&["angle","scale","width"])
        ||fold.get("seamOrder").is_some_and(|v|!matches!(v.as_str(),Some("rows"|"columns")))
        ||!matches!(fold["method"].as_str(),Some("uniform"|"local"|"weave"|"tile"|"dual"|"flagstone"|"woven"|"pleat"|"tiling")){return Err(bad())}
    let design_nodes=match fold.get("design"){
        Some(design)=>pattern::design_nodes(design,&scalar).ok_or_else(bad)?,
        None=>0,
    };
    if let Some(saved)=fold.get("remembered"){
        let method=fold["method"].as_str().ok_or_else(bad)?;
        for (id,value) in saved.as_object().filter(|m|m.len()<=16).ok_or_else(bad)?{
            let (owner,key)=id.split_once('.').ok_or_else(bad)?;
            let (allowed,default):(&[&str],_)=match key{
                "angle"=>(&["uniform","local","weave","dual","pleat"],"uniform"),
                "scale"=>(&["uniform","local","weave","dual"],"uniform"),
                "width"=>(&["tile","weave","flagstone","woven","pleat"],"tile"),
                "rows"|"columns"=>(&["grid","woven","pleat"],"grid"),
                _=>return Err(bad())
            };
            let active=if allowed.contains(&method){method}else{default};
            if !allowed.contains(&owner)||owner==active||!scalar(value){return Err(bad());}
        }
    }
    if let Some(paper)=fold.get("paper"){
        if !fields(paper,&["shape","margin"],&["fit","sides","aspect"])||!paper["margin"].is_number()
            ||!matches!(paper["shape"].as_str(),Some("square"|"rectangle"|"regular"))
            ||paper.get("fit").is_some_and(|v|!matches!(v.as_str(),Some("extend"|"inscribed")))
            ||["sides","aspect"].iter().any(|k|paper.get(*k).is_some_and(|v|!v.is_number())){return Err(bad())}
    }
    for (key,tile) in fold["overrides"].as_object().filter(|m|m.len()<=4096).ok_or_else(bad)?{
        if !tile_key(key)||!exact(tile,&["width","tilt","offset","assignment"])||!parameters(tile,&["width","tilt","offset"])
            ||!matches!(tile["assignment"].as_str(),Some("M"|"V"|"auto")){return Err(bad())}
    }
    for (key,xy) in pattern["layout"].as_object().filter(|m|m.len()<=16384+design_nodes).ok_or_else(bad)?{
        if !pattern::layout_key(key)||!xy.as_array().is_some_and(|v|v.len()==2&&v.iter().all(Value::is_number)){return Err(bad())}
    }
    if serialized_size(pattern)>8*1024*1024{return Err(bad())}
    Ok(())
}
pub(super) fn validate_artwork_value(value:&Value)->Result<(),ApiError>{
    let v2=value["version"]==2;
    let fields=if v2{&["format","version","editor","models","diagram","simulation","construction","design"][..]}else{&["format","version","editor","models","diagram","simulation","construction"][..]};
    if !exact(value,fields)||value["format"]!="zhezhi-artwork"||(!v2&&value["version"]!=1){return Err(invalid("完整作品恢复副本的格式或版本不支持。"))}
    let design=&value["design"];
    if v2&&!design.is_null(){
        let extension=design.get("corigami");
        let keys=if extension.is_some(){&["format","version","name","kind","model","corigami"][..]}else{&["format","version","name","kind","model"][..]};
        if !exact(design,keys)||design["format"]!="zhezhi-base-design"||design["version"]!=1||!design["name"].as_str().is_some_and(|s|!s.trim().is_empty()){return Err(invalid("完整作品基础形设计格式无效。"))}
        // Envelope/type validation only; restoring the renderer performs the
        // full editable-source checks. Autosave must not run an optimizer.
        let valid=match design["kind"].as_str(){
            Some("tree") if extension.is_none()=>serde_json::from_value::<treemaker_core::TreeDesign>(design["model"].clone()).is_ok(),
            Some("box")=>oristudio_bp::Project::deserialize(&design["model"])
                .is_ok_and(|model|extension.is_none_or(|ext|corigami::valid(ext,&model))),
            _=>false,
        };
        if !valid{return Err(invalid("完整作品基础形模型不完整。"))}
    }
    validate_doc(&value["editor"])?;
    let construction=&value["construction"];
    let pattern=construction.get("pattern");
    let keys=if pattern.is_some(){&["tessellation","curve","pattern"][..]}else{&["tessellation","curve"][..]};
    if !exact(construction,keys)||!construction["tessellation"].is_object(){return Err(invalid("完整作品构造参数无效。"))}
    if let Some(pattern)=pattern{validate_pattern(pattern)?;}
    let curve=&value["construction"]["curve"];
    if !curve.is_null()&&(!exact(curve,&["format","version","name","millimetersPerUnit","query","result"])||curve["format"]!="zhezhi-curve-design"||curve["version"]!=1){return Err(invalid("曲面设计恢复格式无效。"))}
    let models=&value["models"];
    if !models.is_null(){
        let entries=models["entries"].as_array().filter(|x|!x.is_empty()).ok_or_else(||invalid("完整作品模型集合无效。"))?;
        if !exact(models,&["activeId","entries"]){return Err(invalid("完整作品模型集合无效。"))}
        let mut ids=HashSet::new();
        for entry in entries{
            let id=entry["id"].as_str().filter(|s|!s.is_empty()).ok_or_else(||invalid("完整作品模型记录无效。"))?;
            let name=entry["name"].as_str().filter(|s|!s.trim().is_empty()&&s.encode_utf16().count()<=200).ok_or_else(||invalid("完整作品模型记录无效。"))?;
            let _=name;let snapshot=&entry["snapshot"];
            let fields=if entry.get("cpKey").is_some(){&["id","name","snapshot","view","cpKey"][..]}else{&["id","name","snapshot","view"][..]};
            if let Some(key)=entry.get("cpKey"){if !key.as_str().is_some_and(|s|!s.trim().is_empty()&&!s.chars().any(|c|c<='\u{001f}')){return Err(invalid("完整作品 CP 来源标识无效。"))}}
            if !exact(entry,fields)||!ids.insert(id.to_owned())||!exact(snapshot,&["format","version","source","model"])||snapshot["format"]!="zhezhi-folded-model"||!snapshot["version"].as_u64().is_some_and(|x|(1..=4).contains(&x))||!snapshot["model"]["vertices"].is_array()||(!entry["view"].is_object()&&!entry["view"].is_array()){return Err(invalid("完整作品模型记录无效。"))}
            validate_doc(&snapshot["source"])?;
        }
        if !models["activeId"].is_null()&&!models["activeId"].as_str().is_some_and(|id|ids.contains(id)){return Err(invalid("完整作品活动模型不存在。"))}
    }
    let diagram=&value["diagram"];
    if !diagram.is_null(){
        validate_diagram_record(diagram)?;
        if let Some(session)=diagram.get("insertion"){validate_diagram_insertion(diagram,session)?;}
    }
    let simulation=&value["simulation"];
    if !simulation.is_null(){
        let mut fields=vec!["version","source","solver","progress","settings","view"];
        if let Some(mesh)=simulation.get("mesh"){
            if !matches!(mesh.as_str(),Some("original"|"standard"|"fine")){return Err(invalid("完整作品三维网格级别无效。"))}
            fields.push("mesh");
        }
        if let Some(collision)=simulation.get("collision"){
            if !collision.is_boolean(){return Err(invalid("完整作品三维碰撞选项无效。"))}
            fields.push("collision");
        }
        if !exact(simulation,&fields)||simulation["version"]!=1||simulation["source"].is_null()||simulation["solver"]["version"]!=1||!simulation["progress"].as_f64().is_some_and(|x|x.is_finite()&&x.abs()<=1.){return Err(invalid("完整作品三维姿态记录无效。"))}
    }
    Ok(())
}

struct Saved { text:String, revision:String, bytes:usize, updated:String }
fn read(root:&Path,id:&str)->Result<Option<Saved>,ApiError>{
    Ok(read_snapshot(root,id)?.map(|(bytes,updated)|saved_snapshot(bytes,updated)))
}
fn read_snapshot(root:&Path,id:&str)->Result<Option<(Vec<u8>,String)>,ApiError>{
    validate_id(id)?;let path=root.join(filename(id));
    let Some(bytes)=regular_bytes(&path,"完整作品恢复文件")? else{return Ok(None)};
    let updated:DateTime<Utc>=fs::metadata(path)?.modified()?.into();
    Ok(Some((bytes,updated.to_rfc3339_opts(chrono::SecondsFormat::Millis,true))))
}
fn saved_snapshot(bytes:Vec<u8>,updated:String)->Saved{
    let revision=digest(&bytes);let length=bytes.len();let text=String::from_utf8(bytes).unwrap_or_else(|e|String::from_utf8_lossy(e.as_bytes()).into_owned());Saved{text,revision,bytes:length,updated}
}
/// Saving needs only the existing envelope/tombstone, not another parsed copy
/// of its complete artwork geometry. Raw fields borrow the existing file text.
/// RawValue alone skips numeric conversion and nesting checks. Traverse without
/// retaining values first, so corrupt old files keep Value's rejection rules,
/// including overflow in a duplicate field that would later be overwritten.
struct CheckedJson;
impl<'de> Deserialize<'de> for CheckedJson{
    fn deserialize<D:Deserializer<'de>>(deserializer:D)->Result<Self,D::Error>{
        struct Check;
        impl<'de> Visitor<'de> for Check{
            type Value=CheckedJson;
            fn expecting(&self,formatter:&mut std::fmt::Formatter)->std::fmt::Result{formatter.write_str("valid JSON")}
            fn visit_bool<E:serde::de::Error>(self,_:bool)->Result<CheckedJson,E>{Ok(CheckedJson)}
            fn visit_i64<E:serde::de::Error>(self,_:i64)->Result<CheckedJson,E>{Ok(CheckedJson)}
            fn visit_u64<E:serde::de::Error>(self,_:u64)->Result<CheckedJson,E>{Ok(CheckedJson)}
            fn visit_f64<E:serde::de::Error>(self,_:f64)->Result<CheckedJson,E>{Ok(CheckedJson)}
            fn visit_str<E:serde::de::Error>(self,_:&str)->Result<CheckedJson,E>{Ok(CheckedJson)}
            fn visit_unit<E:serde::de::Error>(self)->Result<CheckedJson,E>{Ok(CheckedJson)}
            fn visit_seq<A:SeqAccess<'de>>(self,mut sequence:A)->Result<CheckedJson,A::Error>{while sequence.next_element::<CheckedJson>()?.is_some(){}Ok(CheckedJson)}
            fn visit_map<A:MapAccess<'de>>(self,mut map:A)->Result<CheckedJson,A::Error>{while map.next_key::<CheckedJson>()?.is_some(){map.next_value::<CheckedJson>()?;}Ok(CheckedJson)}
        }
        deserializer.deserialize_any(Check)
    }
}
fn existing_deleted(saved:&Saved,id:&str)->Result<bool,ApiError>{
    let _:CheckedJson=serde_json::from_str(&saved.text).map_err(|_|invalid("完整作品恢复文件损坏，原文件已保留。"))?;
    let fields:HashMap<String,&RawValue>=serde_json::from_str(&saved.text).map_err(|_|invalid("完整作品恢复文件损坏，原文件已保留。"))?;
    let matches=|key:&str,wanted:Value|fields.get(key).is_some_and(|raw|serde_json::from_str::<Value>(raw.get()).is_ok_and(|v|v==wanted));
    let common=matches("format",json!("zhezhi-artwork-recovery"))&&matches("version",json!(1))&&matches("id",json!(id));
    if common&&fields.len()==4&&matches("deleted",json!(true)){return Ok(true)}
    let updated=fields.get("updated").and_then(|raw|serde_json::from_str::<String>(raw.get()).ok());
    if !common||fields.len()!=5||!fields.contains_key("artwork")||!updated.as_deref().is_some_and(|text|DateTime::parse_from_rfc3339(text).is_ok()){return Err(invalid("完整作品恢复文件格式无效，原文件已保留。"))}Ok(false)
}
fn decode(saved:&Saved,id:&str)->Result<Option<Value>,ApiError>{
    let value:Value=serde_json::from_str(&saved.text).map_err(|_|invalid("完整作品恢复文件损坏，原文件已保留。"))?;
    if exact(&value,&["format","version","id","deleted"])&&value["format"]=="zhezhi-artwork-recovery"&&value["version"]==1&&value["id"]==id&&value["deleted"]==true{return Ok(None)}
    if !exact(&value,&["format","version","id","updated","artwork"])||value["format"]!="zhezhi-artwork-recovery"||value["version"]!=1||value["id"]!=id||!value["updated"].as_str().is_some_and(|s|DateTime::parse_from_rfc3339(s).is_ok()){return Err(invalid("完整作品恢复文件格式无效，原文件已保留。"))}Ok(Some(value))
}
#[derive(Default)]
struct ByteCount(usize);
impl Write for ByteCount{fn write(&mut self,bytes:&[u8])->std::io::Result<usize>{self.0+=bytes.len();Ok(bytes.len())}fn flush(&mut self)->std::io::Result<()>{Ok(())}}
fn serialized_size(value:&Value)->usize{let mut count=ByteCount::default();serde_json::to_writer(&mut count,value).map(|_|count.0).unwrap_or(0)}
fn artwork_summary(id:&str,revision:&str,updated:&str,artwork:&Value)->Value{
    artwork_summary_bytes(id,revision,updated,artwork,serialized_size(artwork))
}
fn artwork_summary_bytes(id:&str,revision:&str,updated:&str,artwork:&Value,bytes:usize)->Value{
    let name=artwork.pointer("/construction/pattern/name").and_then(Value::as_str)
        .or_else(||artwork["editor"]["name"].as_str()).unwrap_or("");
    let mut used=0;let name:String=name.chars().take_while(|ch|{used+=ch.len_utf16();used<=160}).collect();
    let step_count=|diagram:&Value|diagram["steps"].as_array().map_or(0,Vec::len)+diagram["branchSteps"].as_array().map_or(0,Vec::len);
    let diagram=&artwork["diagram"];
    let steps=step_count(diagram)+diagram.pointer("/insertion/original").map_or(0,step_count);
    json!({"id":id,"name":name,"updated":updated,"revision":revision,"bytes":bytes,"models":artwork["models"]["entries"].as_array().map_or(0,Vec::len),"steps":steps,"simulation":!artwork["simulation"].is_null()})
}
fn summary(id:&str,saved:&Saved,record:&Value)->Value{artwork_summary(id,&saved.revision,record["updated"].as_str().unwrap_or(""),&record["artwork"])}
fn cached_summary_valid(id:&str,value:&Value)->bool{
    value["id"]==id&&value["name"].is_string()&&value["updated"].as_str().is_some_and(|s|DateTime::parse_from_rfc3339(s).is_ok())
        &&value["revision"].as_str().is_some_and(|s|regex(r"^[a-f0-9]{64}$").is_match(s))
        &&["bytes","models","steps"].iter().all(|key|value[*key].as_u64().is_some())&&value["simulation"].is_boolean()
        &&(exact(value,&["id","name","updated","revision","bytes","models","steps","simulation"])||exact(value,&["id","name","updated","revision","bytes","models","steps","simulation","damaged"])&&value["damaged"]==true)
}
#[derive(Serialize)]
struct ArtworkRecord<'a>{format:&'static str,version:u8,id:&'a str,updated:&'a str,artwork:&'a Value}

#[derive(Clone)]
pub struct ArtworkRecovery { storage:Storage }
impl ArtworkRecovery {
    pub fn new(storage:Storage)->Self{Self{storage}}
    pub fn list(&self)->Result<Value,ApiError>{self.list_mode(false)}
    pub fn list_cached(&self)->Result<Value,ApiError>{self.list_mode(true)}
    fn list_mode(&self,cached_only:bool)->Result<Value,ApiError>{
        let paths=self.storage.snapshot_paths("dataDir")?;
        let cache_file=paths.data_dir.join(".zhezhi-artwork-list-cache.v1.json");let old=SummaryCache::read(&cache_file);let mut next=SummaryCache::default();
            let mut entries=vec![];let mut warnings=vec![];
            let names=match fs::read_dir(&paths.data_dir){Ok(names)=>names,Err(e)if e.kind()==std::io::ErrorKind::NotFound=>return Ok(json!({"entries":entries,"warnings":warnings})),Err(e)=>return Err(e.into())};
            for entry in names{
                let name=entry?.file_name().to_string_lossy().into_owned();if !is_record_file(&name){continue}let id=&name["artwork-recovery-".len()..name.len()-5];let mut saved=None;
                let stamp=match file_stamp(&paths.data_dir.join(&name)){Ok(Some(stamp))=>stamp,Ok(None)=>continue,Err(error)=>{warnings.push(format!("{name}：{}",error.message));continue}};
                if let Some(hit)=old.entries.get(&name).filter(|entry|entry.stamp==stamp&&entry.value.as_ref().is_none_or(|value|cached_summary_valid(id,value))){
                    if let Some(value)=&hit.value{entries.push(value.clone());}if let Some(warning)=&hit.warning{warnings.push(warning.clone());}next.entries.insert(name,hit.clone());continue;
                }
                if cached_only{continue;}
                let result=(||{saved=read(&paths.data_dir,id)?;let Some(saved)=saved.as_ref()else{return Ok(None)};let Some(record)=decode(saved,id)?else{return Ok(None)};validate_artwork_value(&record["artwork"])?;Ok::<_,ApiError>(Some(summary(id,saved,&record)))})();
                let (value,warning)=match result{Ok(value)=>(value,None),Err(error)=>{let value=saved.map(|saved|json!({"id":id,"name":"损坏的完整作品恢复副本","updated":saved.updated,"revision":saved.revision,"bytes":saved.bytes,"models":0,"steps":0,"simulation":false,"damaged":true}));(value,Some(format!("{name}：{}",error.message)))}};
                if file_stamp(&paths.data_dir.join(&name))?.as_ref()!=Some(&stamp){warnings.push(format!("{name}：恢复副本在读取期间更新，请刷新列表。"));continue;}
                if let Some(value)=&value{entries.push(value.clone());}if let Some(warning)=&warning{warnings.push(warning.clone());}
                next.entries.insert(name,CachedSummary{stamp,value,warning});
            }
            entries.sort_by(|a,b|b["updated"].as_str().unwrap_or("").cmp(a["updated"].as_str().unwrap_or("")).then_with(||a["id"].as_str().cmp(&b["id"].as_str())));
            self.storage.check_snapshot_paths("dataDir",&paths)?;if !cached_only&&next!=old{next.write(&cache_file);}
            Ok(json!({"entries":entries,"warnings":warnings}))
    }
    pub fn get(&self,id:&str)->Result<Value,ApiError>{
        let (paths,(bytes,updated))=self.storage.with_read("dataDir",|paths|Ok((paths.clone(),read_snapshot(&paths.data_dir,id)?.ok_or_else(||error(404,"找不到完整作品恢复副本。","artwork_recovery_invalid"))?)))?;
        let saved=saved_snapshot(bytes,updated);
            let record=decode(&saved,id)?.ok_or_else(||error(404,"完整作品恢复副本已删除。","artwork_recovery_invalid"))?;
            validate_artwork_value(&record["artwork"])?;let text=serde_json::to_string(&record["artwork"])?;
            let mut result=json!({"summary":artwork_summary_bytes(id,&saved.revision,record["updated"].as_str().unwrap_or(""),&record["artwork"],text.len())});result["text"]=Value::String(text);
            self.storage.check_snapshot_paths("dataDir",&paths)?;Ok(result)
    }
    pub fn put(&self,input:&Value)->Result<Value,ApiError>{
        if !exact(input,&["id","expectedRevision","text"]){return Err(invalid("完整作品恢复保存请求无效。"))}
        let id=input["id"].as_str().ok_or_else(||invalid("完整作品恢复编号无效。"))?;validate_id(id)?;
        let expected=if input["expectedRevision"].is_null(){None}else{Some(input["expectedRevision"].as_str().filter(|s|regex(r"^[a-f0-9]{64}$").is_match(s)).ok_or_else(||invalid("完整作品恢复修订无效。"))?)};
        let text=input["text"].as_str().ok_or_else(||invalid("完整作品恢复副本必须是 JSON 文本。"))?;let artwork=validate_artwork(text)?;
        self.storage.with_write(|paths|{
            let _guard=intent_lock(&paths.data_dir,"artwork-recovery.lock.",CONFLICT_MESSAGE).map_err(|e|if e.status==409{conflict()}else{e})?;
            let saved=read(&paths.data_dir,id)?;
            if saved.as_ref().map(|s|s.revision.as_str())!=expected{return Err(conflict())}
            if let Some(saved)=saved.as_ref(){if existing_deleted(saved,id)?{return Err(conflict())}}
            drop(saved);
            let updated=now();let record=ArtworkRecord{format:"zhezhi-artwork-recovery",version:1,id,updated:&updated,artwork:&artwork};
            let file=paths.data_dir.join(filename(id));atomic_json(&file,&record)?;
            let mut hash=sha2::Sha256::new();let mut source=fs::File::open(&file)?;let mut buffer=[0u8;64*1024];
            use sha2::Digest;use std::io::Read;
            loop{let count=source.read(&mut buffer)?;if count==0{break}hash.update(&buffer[..count]);}
            let value=artwork_summary(id,&hex::encode(hash.finalize()),&updated,&artwork);
            if let Ok(Some(stamp))=file_stamp(&file){let cache_file=paths.data_dir.join(".zhezhi-artwork-list-cache.v1.json");let mut cache=SummaryCache::read(&cache_file);cache.entries.insert(filename(id),CachedSummary{stamp,value:Some(value.clone()),warning:None});cache.write(&cache_file);}
            Ok(value)
        })
    }
    pub fn delete(&self,input:&Value)->Result<Value,ApiError>{
        if !exact(input,&["id","expectedRevision"]){return Err(invalid("完整作品恢复删除请求无效。"))}
        let id=input["id"].as_str().ok_or_else(||invalid("完整作品恢复编号无效。"))?;validate_id(id)?;
        let expected=input["expectedRevision"].as_str().filter(|s|regex(r"^[a-f0-9]{64}$").is_match(s)).ok_or_else(||invalid("完整作品恢复删除请求无效。"))?;
        self.storage.with_write(|paths|{
            let _guard=intent_lock(&paths.data_dir,"artwork-recovery.lock.",CONFLICT_MESSAGE).map_err(|e|if e.status==409{conflict()}else{e})?;
            let saved=read(&paths.data_dir,id)?.ok_or_else(conflict)?;if saved.revision!=expected{return Err(conflict())}
            atomic_bytes(&paths.data_dir.join(filename(id)),serde_json::to_string(&json!({"format":"zhezhi-artwork-recovery","version":1,"id":id,"deleted":true}))?.as_bytes())?;Ok(json!({"id":id,"deleted":true}))
        })
    }
    pub fn save(&self,input:&Value)->Result<Value,ApiError>{self.put(input)}
    pub fn load(&self,id:&str)->Result<Value,ApiError>{self.get(id)}
    pub fn remove(&self,input:&Value)->Result<Value,ApiError>{self.delete(input)}
}

#[cfg(test)]
mod tests{
    use super::*;
    fn artwork()->Value{json!({"format":"zhezhi-artwork","version":1,"editor":{"name":"恢复作品","paper":{"width":200,"height":200},"segments":[]},"models":null,"diagram":null,"simulation":null,"construction":{"tessellation":{},"curve":null}})}
    fn corigami_artwork()->Value{
        let mut value=artwork();
        value["version"]=json!(2);
        value["design"]=json!({"format":"zhezhi-base-design","version":1,"name":"立体骨架","kind":"box","model":oristudio_bp::Project::sample()});
        assert!(validate_artwork_value(&value).is_ok());
        value["design"]["corigami"]=json!({"version":1,"root":null,"nextId":0,"z":{},"width":{},"paperWidth":210,"strategy":"auto","operations":[]});
        assert!(validate_artwork_value(&value).is_ok());
        let tree=&mut value["design"]["model"]["design"]["tree"];
        tree["nodes"]=json!([{"id":0,"name":"根","x":0,"y":0},{"id":3,"name":"枝","x":1.25,"y":2}]);
        tree["edges"]=json!([{"n1":3,"n2":0,"length":4}]);
        let mesh=json!({"grid":4,"xy":[[0,0],[1,0],[1,1],[0,1]],"xyz":[[0,1,0],[1,1,0],[1,0,0],[0,0,0]],
            "edges":[[0,1],[1,2],[2,3],[3,0]],"assignments":["B","B","B","B"],"angles":[0,0,0,0],
            "faces":[[0,1,2,3]],"faceRegions":[0],"regions":[{"kind":"flap","sticks":["s0_3"],"rects":[[0,0,4,4]]}]});
        value["design"]["corigami"]=json!({"version":1,"root":0,"nextId":4,"z":{"0":0,"3":-0.5},"width":{"s0_3":1},
            "paperWidth":210,"strategy":"auto","operations":[{"kind":"bend","target":"s0_3","at":0.5,"angle":60,"enabled":true,"id":"op1"}],
            "solution":{"sourceKey":"[1,\"auto\",0,[[0,0,0,0],[3,1.25,2,-0.5]],[[3,0,4,1]]]","operationKey":"[[\"bend\",\"s0_3\",0.5,60]]",
                "strategy":"pack","global":null,"warnings":[],"base":mesh,"shaped":mesh},
            "manual":{"source":"shaped","lines":[{"a":[0,0],"b":[1,1],"angle":-180,"border":false}],"issue":"未闭合"}});
        value
    }
    #[test]fn corigami_tuning_restores_snapshots_and_preserves_previous_data_on_invalid_overwrite(){
        let mut value=corigami_artwork();
        let ext=&mut value["design"]["corigami"];
        ext["options"]=json!({"solver.num_workers":1,"task.grid_mode":"v2","packing.use_level_shifter":true,
            "shaping.fold_strategy_3d":"ROTATE_BEND","shaping.cp_tolerance":0.002});
        ext["operations"][0]=json!({"kind":"pose","target":"","at":0,"angle":0,"enabled":true,"id":"op1"});
        let mut source:Value=serde_json::from_str(ext["solution"]["sourceKey"].as_str().unwrap()).unwrap();
        source.as_array_mut().unwrap().push(json!([["packing.use_level_shifter",true],["solver.num_workers",1],["task.grid_mode","v2"]]));
        let operation=json!({"actions":[["pose","",0,0]],"shaping":[["shaping.cp_tolerance",0.002],["shaping.fold_strategy_3d","ROTATE_BEND"]]});
        ext["solution"]["sourceKey"]=json!(source.to_string());
        ext["solution"]["operationKey"]=json!(operation.to_string());
        let dir=tempfile::tempdir().unwrap();
        let store=ArtworkRecovery::new(Storage::new(dir.path().join("data"),false).unwrap());
        let id="44444444-4444-4444-8444-444444444444";
        let saved=store.put(&json!({"id":id,"expectedRevision":null,"text":value.to_string()})).unwrap();
        for (key,bad) in [
            ("task.grid_mode",json!("v3")),("task.extra_grid_size",json!(-1)),("packing.max_delta_combinations",json!(1_000_001)),
            ("packing.local_tiling_config.use_river_tiling",json!(true)),("packing.easy_mode",json!(true)),
            ("solver.num_workers",json!(2)),("solver.use_python_flat_folder",json!(false)),("solver.max_steps",json!(1.5)),
            ("shaping.cp_tolerance",json!(0)),("shaping.fold_strategy_3d",json!("FOLD")),("other",json!(0)),
            ("__proto__",json!({})),("task.grid_mode",json!("v4")),("shaping.cp_tolerance",json!(0.003)),
        ]{
            let mut invalid=value.clone();
            invalid["design"]["corigami"]["options"][key]=bad;
            assert_eq!(store.put(&json!({"id":id,"expectedRevision":saved["revision"],"text":invalid.to_string()})).unwrap_err().status,400,"{key}");
        }
        let mut stale=value.clone();
        stale["design"]["corigami"].as_object_mut().unwrap().remove("manual");
        stale["design"]["corigami"]["options"]=json!({});
        assert!(validate_artwork_value(&stale).is_ok());
        for bad in [json!([]),json!([["task.unknown",true]]),json!([["shaping.cp_tolerance",1]]),
            json!([["packing.start_stick_name","s0_1"]]),json!([["packing.easy_mode",true]]),
            json!([["task.grid_mode","v2"],["solver.num_workers",1]]),json!([["solver.num_workers",1],["solver.num_workers",1]])]{
            let mut invalid=stale.clone();
            source[5]=bad;
            invalid["design"]["corigami"]["solution"]["sourceKey"]=json!(source.to_string());
            assert!(validate_artwork_value(&invalid).is_err());
        }
        for (key,bad) in [
            ("actions",json!([["bend","s0_3",0.5,30]])),("shaping",json!([])),("unknown",json!(true)),
            ("actions",json!([["bend","s0_3",0.5,30],["pose","",0,0]])),
            ("shaping",json!([["solver.num_workers",1]])),("shaping",json!([["shaping.cp_tolerance",0]])),
            ("shaping",json!([["shaping.fold_strategy_3d","DEFAULT"],["shaping.cp_tolerance",0.1]])),
            ("shaping",json!([["shaping.cp_tolerance",0.1],["shaping.cp_tolerance",0.1]])),
        ]{
            let mut invalid=stale.clone();
            let mut op=operation.clone();
            op[key]=bad;
            invalid["design"]["corigami"]["solution"]["operationKey"]=json!(op.to_string());
            assert!(validate_artwork_value(&invalid).is_err());
        }
        let loaded=store.get(id).unwrap();
        assert_eq!(serde_json::from_str::<Value>(loaded["text"].as_str().unwrap()).unwrap(),value);
    }
    #[test]fn corigami_tuning_manual_actions_depend_on_tolerance_and_timeout_only(){
        let mut value=corigami_artwork();
        let ext=&mut value["design"]["corigami"];
        ext["options"]=json!({"shaping.cp_tolerance":0.003,"shaping.timeout_seconds":10,"shaping.max_number_of_cps":2});
        let mut key=json!({"actions":[["bend","s0_3",0.5,60]],"shaping":[["shaping.cp_tolerance",0.003],["shaping.timeout_seconds",10]]});
        ext["solution"]["operationKey"]=json!(key.to_string());
        assert!(validate_artwork_value(&value).is_ok());
        for (field,next) in [("shaping.cp_tolerance",json!(0.004)),("shaping.timeout_seconds",json!(20))]{
            let mut edited=value.clone();
            edited["design"]["corigami"]["options"][field]=next;
            assert!(validate_artwork_value(&edited).is_err());
        }
        value["design"]["corigami"]["options"]["shaping.max_number_of_cps"]=json!(3);
        assert!(validate_artwork_value(&value).is_ok());
        value["design"]["corigami"].as_object_mut().unwrap().remove("manual");
        key["actions"]=json!([]);
        value["design"]["corigami"]["solution"]["operationKey"]=json!(key.to_string());
        assert!(validate_artwork_value(&value).is_err());
    }
    #[test]fn corigami_tuning_uses_only_enabled_pose_and_keeps_valid_drafts(){
        let mut value=corigami_artwork();
        let ext=&mut value["design"]["corigami"];
        ext["options"]=json!({"shaping.max_number_of_cps":2});
        ext["operations"].as_array_mut().unwrap().insert(0,json!({
            "kind":"pose","target":"","at":0,"angle":0,"enabled":false,"id":"op0"
        }));
        // The legacy operation key remains current until pose is enabled.
        assert!(validate_artwork_value(&value).is_ok());
        value["design"]["corigami"]["operations"][0]["enabled"]=json!(true);
        assert!(validate_artwork_value(&value).is_err());
        value["design"]["corigami"]["manual"]["source"]=json!("base");
        assert!(validate_artwork_value(&value).is_ok());
        let ext=&mut value["design"]["corigami"];
        ext.as_object_mut().unwrap().remove("manual");
        ext["options"]=json!({"packing.start_stick_name":"s0_1","packing.easy_mode":true,
            "packing.start_with_hugging_river":true,"packing.traversal_mode":"proximity"});
        assert!(validate_artwork_value(&value).is_ok());
        let mut stacked=value.clone();
        let s=&mut stacked["design"]["corigami"]["solution"];
        let mut source:Value=serde_json::from_str(s["sourceKey"].as_str().unwrap()).unwrap();
        source[1]=json!("stack");
        source.as_array_mut().unwrap().push(json!([["packing.start_stick_name","s0_1"]]));
        s["sourceKey"]=json!(source.to_string());
        s["strategy"]=json!("stack");
        assert!(validate_artwork_value(&stacked).is_ok());
        source[1]=json!("auto");
        stacked["design"]["corigami"]["solution"]["sourceKey"]=json!(source.to_string());
        assert!(validate_artwork_value(&stacked).is_err());
        for bad in [json!(null),json!([]),json!({"packing.start_stick_name":"s01_3"}),
            json!({"packing.start_stick_name":"s3_0"}),json!({"packing.start_stick_name":"s0_9007199254740992"}),
            json!({"packing.include_straight_rivers":false,"packing.include_lshape_rivers":false}),
            json!({"task.extra_grid_size":9007199254740992_u64}),json!({"solver.log_progress":1}),
            json!({"task.timeout_seconds":false}),json!({"task.packer":"plugin"})]{
            let mut invalid=value.clone();
            invalid["design"]["corigami"]["options"]=bad;
            assert!(validate_artwork_value(&invalid).is_err());
        }
        let s=&mut value["design"]["corigami"]["solution"];
        s["strategy"]=json!("import");
        s["operationKey"]=json!("[]");
        assert!(validate_artwork_value(&value).is_err());
        let s=&mut value["design"]["corigami"]["solution"];
        s.as_object_mut().unwrap().remove("shaped");
        assert!(validate_artwork_value(&value).is_ok());
        let s=&mut value["design"]["corigami"]["solution"];
        let mut source:Value=serde_json::from_str(s["sourceKey"].as_str().unwrap()).unwrap();
        source.as_array_mut().unwrap().push(json!([["task.grid_mode","v1"]]));
        s["sourceKey"]=json!(source.to_string());
        assert!(validate_artwork_value(&value).is_err());
    }
    #[test]fn corigami_recovery_accepts_legacy_and_asymmetric_pack_states_only(){
        let mut value=corigami_artwork();
        value["design"]["corigami"]["paperWidth"]=json!(1_000_000);
        let dir=tempfile::tempdir().unwrap();
        let store=ArtworkRecovery::new(Storage::new(dir.path().join("data"),false).unwrap());
        let id="22222222-2222-4222-8222-222222222222";
        let mut revision=Value::Null;
        let mut state=json!({"version":1,"strategy":"pack","request":"auto","guided":false});
        for guided in [None,Some(false),Some(true)]{
            if let Some(flag)=guided{
                state["asymmetric"]=json!(true);
                state["guided"]=json!(flag);
            }
            value["design"]["corigami"]["solution"]["state"]=json!(state.to_string());
            let saved=store.put(&json!({"id":id,"expectedRevision":revision,"text":value.to_string()})).unwrap();
            revision=saved["revision"].clone();
            let loaded=store.get(id).unwrap();
            assert_eq!(serde_json::from_str::<Value>(loaded["text"].as_str().unwrap()).unwrap(),value);
        }
        for (field,bad) in [("asymmetric",json!(false)),("asymmetric",json!(null)),("asymmetric",json!(1)),
            ("asymmetric",json!("true")),("unknown",json!(true)),("strategy",json!("stack"))]{
            let mut invalid=value.clone();
            let mut other=state.clone();
            other[field]=bad;
            let solution=&mut invalid["design"]["corigami"]["solution"];
            solution["strategy"]=other["strategy"].clone();
            solution["state"]=json!(other.to_string());
            assert_eq!(store.put(&json!({"id":id,"expectedRevision":revision,"text":invalid.to_string()})).unwrap_err().status,400);
        }
        let loaded=store.get(id).unwrap();
        assert_eq!(serde_json::from_str::<Value>(loaded["text"].as_str().unwrap()).unwrap(),value);
    }
    #[test]fn corigami_recovery_keeps_legacy_boxes_and_rejects_corrupt_replacements(){
        let value=corigami_artwork();
        let dir=tempfile::tempdir().unwrap();
        let store=ArtworkRecovery::new(Storage::new(dir.path().join("data"),false).unwrap());
        let id="11111111-1111-4111-8111-111111111111";
        let saved=store.put(&json!({"id":id,"expectedRevision":null,"text":value.to_string()})).unwrap();
        for (field,replacement) in [("",json!(null)),("/version",json!(2)),("/root",json!(2)),("/nextId",json!(3)),
            ("/paperWidth",json!(0)),("/paperWidth",json!(1_000_000.01)),
            ("/z/0",json!("0")),("/width/s0_3",json!(0)),("/operations/0/target",json!("s0_4")),
            ("/solution/sourceKey",json!("[]")),("/solution/base/edges/0/1",json!(99)),
            ("/solution/shaped/faceRegions/0",json!(4)),("/manual/source",json!("unknown"))]{
            let mut bad=value.clone();
            *bad["design"]["corigami"].pointer_mut(field).unwrap()=replacement;
            assert_eq!(store.put(&json!({"id":id,"expectedRevision":saved["revision"],"text":bad.to_string()})).unwrap_err().status,400);
        }
        let loaded=store.get(id).unwrap();
        assert_eq!(serde_json::from_str::<Value>(loaded["text"].as_str().unwrap()).unwrap(),value);
    }
    #[test]fn corigami_layout_history_roundtrips_and_rejects_invalid_overwrites(){
        let mut value=corigami_artwork();
        // The current tree has since lost s0_1. Saved layout and movement
        // records reference their own solved tree, never the replacement tree.
        let ext=&mut value["design"]["corigami"];
        ext.as_object_mut().unwrap().remove("manual");
        let s=&mut ext["solution"];
        s["sourceKey"]=json!("[1,\"auto\",0,[[0,0,0,0],[3,1.25,2,-0.5],[1,-1,1,0]],[[3,0,4,1],[0,1,2,1]]]");
        s["state"]=json!(r#"{"version":1,"strategy":"pack","request":"auto","guided":true}"#);
        s["seams"]=json!([{"first":"s0_3","second":"s0_1","axis":"x","position":2,"start":0,"end":4,"min":1,"max":2}]);
        s["moves"]=json!([
            {"first":"s0_3","second":"s0_1","axis":"x","position":1,"delta":2},
            {"first":"s0_3","second":"s0_1","axis":"x","position":3,"delta":-1}
        ]);
        let dir=tempfile::tempdir().unwrap();
        let store=ArtworkRecovery::new(Storage::new(dir.path().join("data"),false).unwrap());
        let id="33333333-3333-4333-8333-333333333333";
        let saved=store.put(&json!({"id":id,"expectedRevision":null,"text":value.to_string()})).unwrap();
        for (field,bad) in [
            ("/seams",json!(null)),("/seams/0/axis",json!("z")),("/seams/0/first",json!("s0_1")),
            ("/seams/0/second",json!("s0_2")),("/seams/0/position",json!(0)),("/seams/0/start",json!(-1)),
            ("/seams/0/end",json!(0)),("/seams/0/end",json!(5)),("/seams/0/end",json!(3.5)),
            ("/seams/0/min",json!(2)),("/seams/0/min",json!(3)),("/seams/0/max",json!(5)),
            ("/moves",json!({})),("/moves/0/first",json!("s0_2")),("/moves/0/second",json!("s0_3")),
            ("/moves/0/position",json!(4)),("/moves/0/delta",json!(3)),("/moves/1/delta",json!(-3)),
            ("/moves/1/delta",json!(0)),("/moves/0/delta",json!(0.5)),("/moves/0/delta",json!(i64::MAX)),
        ]{
            let mut invalid=value.clone();
            *invalid["design"]["corigami"]["solution"].pointer_mut(field).unwrap()=bad;
            assert_eq!(store.put(&json!({"id":id,"expectedRevision":saved["revision"],"text":invalid.to_string()})).unwrap_err().status,400,"{field}");
        }
        let mut changed=value.clone();
        changed["design"]["corigami"]["solution"]["moves"][0]["unexpected"]=json!(true);
        assert!(validate_artwork_value(&changed).is_err());
        let mut partial=value.clone();
        partial["design"]["corigami"]["solution"].as_object_mut().unwrap().remove("state");
        assert!(validate_artwork_value(&partial).is_err());
        partial["design"]["corigami"]["solution"]["moves"]=json!([]);
        assert!(validate_artwork_value(&partial).is_ok());
        let s=&mut partial["design"]["corigami"]["solution"];
        s["strategy"]=json!("import");
        s["operationKey"]=json!("[]");
        s.as_object_mut().unwrap().remove("shaped");
        s["seams"]=json!([]);
        assert!(validate_artwork_value(&partial).is_err());
        let loaded=store.get(id).unwrap();
        assert_eq!(serde_json::from_str::<Value>(loaded["text"].as_str().unwrap()).unwrap(),value);
    }
    #[test]fn pattern_source_reopens_and_invalid_replacements_keep_previous_recovery(){
        let mut value=artwork();
        assert!(validate_artwork_value(&value).is_ok());
        value["construction"]["pattern"]=json!({
            "format":"zhezhi-pattern","version":1,"name":"斜格","source":"sketch",
            "points":[{"id":"p1","x":0,"y":0,"locked":true},{"id":"p2","x":"span","y":0},
                      {"id":"p3","x":"span+0.25","y":1},{"id":"p4","x":0.25,"y":1}],
            "edges":[{"id":"e1","kind":"segment","a":"p1","b":"p2"}],"circles":[],
            "faces":[{"id":"f1","points":["p1","p2","p3","p4"]}],
            "constraints":[{"id":"c1","kind":"distance","points":["p1","p2"],"value":"span"}],
            "variables":[{"name":"span","value":1,"min":0.5,"max":2}],"layout":{"v:span":[18,35]},
            "array":{"kind":"grid","columns":2,"rows":2,"ux":"span","uy":0,"vx":0.25,"vy":1,
                     "cx":0,"cy":0,"count":6,"turn":60,"scale":1,"mirror":false},
            "spiral":{"arms":6,"shift":0,"layers":3,"turn":30,"align":false,"subdivide":false},
            "fold":{"method":"uniform","angle":36,"scale":0.3,"width":0.2,"overrides":{},
                    "remembered":{"woven.columns":3,"pleat.width":0.7,"dual.angle":"span*20"},"seamOrder":"rows"}
        });
        let dir=tempfile::tempdir().unwrap();
        let storage=Storage::new(dir.path().join("data"),false).unwrap();
        let id="11111111-1111-4111-8111-111111111111";
        let saved=ArtworkRecovery::new(storage.clone()).put(&json!({"id":id,"expectedRevision":null,"text":value.to_string()})).unwrap();
        let store=ArtworkRecovery::new(storage);
        let loaded=store.get(id).unwrap();
        assert_eq!(saved["name"],"斜格");
        assert_eq!(loaded["summary"]["name"],"斜格");
        let mut detached=value.clone();
        detached["construction"]["pattern"]["detachedSpiral"]=json!({"arms":8,"shift":0,"layers":6,"turn":16.32495,"subdivide":true});
        assert!(validate_artwork_value(&detached).is_ok());
        detached["construction"]["pattern"]["detachedSpiral"]["layers"]=json!(0);
        assert!(validate_artwork_value(&detached).is_err());
        assert_eq!(serde_json::from_str::<Value>(loaded["text"].as_str().unwrap()).unwrap(),value);
        for (field,invalid) in [("",json!(null)),("/version",json!(2)),("/edges/0/a",json!("missing")),
                                ("/points/1/id",json!("p1")),("/faces/0/points/2",json!("p1")),
                                ("/fold/method",json!("unknown")),("/array/mirror",json!("yes")),("/layout/v:span",json!([1])),
                                ("/fold/remembered",json!({"grid.columns":2})),("/fold/remembered",json!({"other.width":1})),
                                ("/fold/remembered",json!({"woven.columns":null})),("/fold/seamOrder",json!("unset"))]{
            let mut bad=value.clone();
            *bad["construction"]["pattern"].pointer_mut(field).unwrap()=invalid;
            assert_eq!(store.put(&json!({"id":id,"expectedRevision":saved["revision"],"text":bad.to_string()})).unwrap_err().status,400);
        }
        assert_eq!(store.get(id).unwrap(),loaded);
        value["construction"]["unknown"]=json!({});
        assert!(validate_artwork_value(&value).is_err());
    }
    #[test]fn insertion_recovery_keeps_original_draft_and_rejects_broken_links(){
        let dir=tempfile::tempdir().unwrap();
        let store=ArtworkRecovery::new(Storage::new(dir.path().join("data"),false).unwrap());
        let id="11111111-1111-4111-8111-111111111111";
        let mut value=artwork();let doc=value["editor"].clone();
        let state=|id:&str|json!({"id":id,"doc":doc,"revision":0});
        let step=|id:&str,before:&str,after:&str|json!({"id":id,"beforeId":before,"afterId":after,"pose":null,"title":"","description":""});
        let original=json!({"format":"zhezhi-diagram","version":1,"name":"原折序",
            "states":[state("start"),state("fork"),state("left")],"steps":[step("root","start","fork"),step("a","fork","left")],
            "activeStepId":"a","branchSteps":[{"parentId":"root","step":step("b","fork","right"),"after":state("right")}]});
        let draft=json!({"format":"zhezhi-diagram","version":1,"name":"插入",
            "states":[state("fork"),state("new-cp"),state("tail-cp")],"steps":[step("new","fork","new-cp"),step("tail","new-cp","tail-cp")],
            "activeStepId":"new","insertion":{"original":original,"targetStepId":"b","leafId":"b","continuationId":"tail"}});
        value["diagram"]=draft;
        let write=|v:&Value,rev:&Value|store.put(&json!({"id":id,"expectedRevision":rev,"text":v.to_string()}));
        let saved=write(&value,&Value::Null).unwrap();
        assert_eq!(saved["steps"],5);
        assert_eq!(store.list().unwrap()["entries"][0]["steps"],5);
        let restored=store.get(id).unwrap();
        assert_eq!(serde_json::from_str::<Value>(restored["text"].as_str().unwrap()).unwrap(),value);
        for (path,change) in [
            ("/targetStepId",json!("missing")),("/leafId",json!("a")),("/continuationId",json!("new")),
            ("/original/states/1/doc",json!({})),("/original/steps/0/afterId",json!("incorrect")),
            ("/original/branchSteps/0/step/id",json!("new")),
        ]{
            let mut bad=value.clone();*bad["diagram"]["insertion"].pointer_mut(path).unwrap()=change;
            assert_eq!(write(&bad,&saved["revision"]).unwrap_err().status,400,"{path}");
        }
        let mut nested=value.clone();nested["diagram"]["insertion"]["original"]["insertion"]=json!(null);
        assert!(write(&nested,&saved["revision"]).is_err());
        let mut unexpected=value.clone();unexpected["diagram"]["insertion"]["extra"]=json!(true);
        assert!(write(&unexpected,&saved["revision"]).is_err());
        assert_eq!(store.get(id).unwrap(),restored);
        let session=value["diagram"]["insertion"].as_object_mut().unwrap();
        session.remove("leafId");session.remove("continuationId");session.insert("targetStepId".into(),json!("a"));
        assert!(write(&value,&saved["revision"]).is_ok());
    }
    #[test]fn branch_routes_and_labels_roundtrip_through_artwork_recovery(){
        let dir=tempfile::tempdir().unwrap();
        let store=ArtworkRecovery::new(Storage::new(dir.path().join("data"),false).unwrap());
        let id="11111111-1111-4111-8111-111111111111";
        let mut value=artwork();let doc=value["editor"].clone();
        let state=|id:&str|json!({"id":id,"doc":doc,"revision":0});
        let step=|id:&str,before:&str,after:&str|json!({"id":id,"beforeId":before,"afterId":after,"pose":null,"title":"","description":""});
        value["diagram"]=json!({"format":"zhezhi-diagram","version":1,"name":"分支折序","states":[state("s0"),state("fork"),state("left")],
            "steps":[step("parent","s0","fork"),step("a","fork","left")],"activeStepId":"a",
            "branchSteps":[{"parentId":"parent","step":step("b","fork","right"),"after":state("right")}],"branchOrder":["parent","a","b"],
            "branchLabels":{"parent":{"mode":"custom","labels":{"a":"经典","b":"墨镜"}}}});
        let summary=store.put(&json!({"id":id,"expectedRevision":null,"text":value.to_string()})).unwrap();
        assert_eq!(summary["steps"],3);
        assert_eq!(store.list().unwrap()["entries"][0]["steps"],3);
        let restored=store.get(id).unwrap();
        assert_eq!(serde_json::from_str::<Value>(restored["text"].as_str().unwrap()).unwrap(),value);
        let mut bad=value.clone();bad["diagram"]["branchLabels"]["parent"]["labels"]["b"]=json!("经典");
        assert!(store.put(&json!({"id":id,"expectedRevision":summary["revision"],"text":bad.to_string()})).is_err());
        assert_eq!(store.get(id).unwrap()["text"],restored["text"]);
    }
    #[test]fn drawings_with_optional_basic_settings_roundtrip_and_invalid_updates_preserve_prior(){
        let mut value=artwork();let source=value["editor"].clone();
        let states:Vec<Value>=(0..3).map(|i|json!({"id":format!("state-{i}"),"doc":source,"revision":0})).collect();
        let steps:Vec<Value>=(0..2).map(|i|json!({"id":format!("step-{i}"),"title":"折序","description":"保留说明","beforeId":format!("state-{i}"),"afterId":format!("state-{}",i+1),"pose":null})).collect();
        value["diagram"]=json!({"format":"zhezhi-diagram","version":1,"name":"旧版两步绘图","states":states,"steps":steps,"activeStepId":"step-0"});
        assert!(validate_artwork(&value.to_string()).is_ok(),"old drawings without basic settings remain supported");
        value["diagram"]["exportSettings"]=json!({"format":"images","coverCPSource":"file","pdf":{"author":"制图者","coverCPDoc":source,"coverCPLabel":"封面.cp"},"cp":{"source":"editor","format":"svg","print":{"paper":"A4","orientation":"portrait"},"snapshot":{"name":"折痕编辑区","doc":source}}});
        value["diagram"]["spatialContactSolutions"]=json!({"version":1,"groups":[]});
        value["diagram"]["thumbnails"]=json!({"step-0":{"key":"thumbnail","src":"data:image/png;base64,AAAA"}});
        let mut lines=serde_json::Map::new();for (style,pattern) in [("valley","dashed"),("mountain","dash-dot"),("crease","solid"),("auxiliary","dotted"),("boundary","solid")]{lines.insert(style.into(),json!({"color":"#293d35","width":0.7,"strokePattern":pattern,"globalFields":["color","width","strokePattern"]}));}
        value["diagram"]["basicSettings"]=json!({"paper":{"shape":"rectangle","width":100,"height":200,"sides":6},"colors":{"front":"#c5dac2","back":"#f3e6ce","line":"#41634e"},"lineDefaults":lines,"adaptiveLines":true});
        let root=tempfile::tempdir().unwrap();let storage=Storage::new(root.path().join("data"),false).unwrap();let store=ArtworkRecovery::new(storage.clone());let id="11111111-1111-4111-8111-111111111111";
        let saved=store.put(&json!({"id":id,"expectedRevision":null,"text":value.to_string()})).unwrap();let file=storage.paths().data_dir.join(filename(id));let original=fs::read(&file).unwrap();
        assert_eq!(saved["steps"],2);assert_eq!(serde_json::from_str::<Value>(store.get(id).unwrap()["text"].as_str().unwrap()).unwrap(),value);
        assert_eq!(store.list().unwrap()["entries"][0]["steps"],2);
        let mut invalid=Vec::new();
        for settings in [json!(null),json!({"format":"jpeg"}),json!({"pdf":[]}),json!({"coverCPSource":2}),json!({"pdf":{"coverCPDoc":false}}),json!({"cp":{"snapshot":{"doc":{}}}})]{let mut bad=value.clone();bad["diagram"]["exportSettings"]=settings;invalid.push(bad);}
        for settings in [json!(null),json!(false),json!([])]{let mut bad=value.clone();bad["diagram"]["basicSettings"]=settings;invalid.push(bad);}
        for (field,bad_value) in [("shape",json!("unknown")),("width",json!(0)),("height",json!(100001)),("sides",json!(2)),("sides",json!(6.5))]{let mut bad=value.clone();bad["diagram"]["basicSettings"]["paper"][field]=bad_value;invalid.push(bad);}
        for (field,bad_value) in [("color",json!("red")),("width",json!(0)),("strokePattern",json!("unknown")),("globalFields",json!(["color","color"])),("globalFields",json!(["unknown"])),("extra",json!(true))]{let mut bad=value.clone();bad["diagram"]["basicSettings"]["lineDefaults"]["valley"][field]=bad_value;invalid.push(bad);}
        let mut bad=value.clone();bad["diagram"]["basicSettings"]["colors"]["line"]=json!("#abc");invalid.push(bad);
        let mut bad=value.clone();bad["diagram"]["basicSettings"]["adaptiveLines"]=json!("true");invalid.push(bad);
        let mut bad=value.clone();bad["diagram"]["basicSettings"]["lineDefaults"].as_object_mut().unwrap().remove("boundary");invalid.push(bad);
        let mut bad=value.clone();bad["diagram"]["unknown"]=json!(true);invalid.push(bad);
        let mut bad=value.clone();bad["diagram"]["states"][2]["doc"]["paper"]["width"]=json!(-1);invalid.push(bad);
        for bad in invalid{assert_eq!(store.put(&json!({"id":id,"expectedRevision":saved["revision"],"text":bad.to_string()})).unwrap_err().status,400);assert_eq!(fs::read(&file).unwrap(),original,"an invalid update must preserve the previous complete snapshot");}
        for shape in ["square","rectangle","triangle","regular","custom"]{let mut valid=value.clone();valid["diagram"]["basicSettings"]["paper"]["shape"]=json!(shape);valid["diagram"]["basicSettings"]["paper"]["width"]=json!(if shape=="custom"{1_000_000}else{100_000});valid["diagram"]["basicSettings"]["lineDefaults"]["valley"]["color"]=json!("#AbC");valid["diagram"]["basicSettings"]["lineDefaults"]["valley"]["globalFields"]=json!([]);assert!(validate_artwork(&valid.to_string()).is_ok());}
    }
    #[test]fn cached_lists_persist_but_changed_deleted_and_corrupt_sources_are_detected(){
        let root=tempfile::tempdir().unwrap();let storage=Storage::new(root.path().join("data"),false).unwrap();let store=ArtworkRecovery::new(storage.clone());let id="11111111-1111-4111-8111-111111111111";
        store.put(&json!({"id":id,"expectedRevision":null,"text":artwork().to_string()})).unwrap();
        let first=store.list().unwrap();let cache_file=storage.paths().data_dir.join(".zhezhi-artwork-list-cache.v1.json");let cache_stamp=file_stamp(&cache_file).unwrap();
        assert_eq!(ArtworkRecovery::new(storage.clone()).list().unwrap(),first,"a fresh store reuses the persistent index");assert_eq!(file_stamp(&cache_file).unwrap(),cache_stamp,"unchanged lists do not rewrite the index");
        fs::write(&cache_file,"invalid index").unwrap();assert_eq!(store.list().unwrap(),first,"a broken disposable index rebuilds from original data");
        let source=storage.paths().data_dir.join(filename(id));let original=fs::read_to_string(&source).unwrap();let changed=original.replace("恢复作品","恢复新作");assert_eq!(original.len(),changed.len());fs::write(&source,changed).unwrap();
        fs::OpenOptions::new().write(true).open(&source).unwrap().set_times(fs::FileTimes::new().set_modified(std::time::SystemTime::now()+std::time::Duration::from_secs(2))).unwrap();
        assert_eq!(store.list().unwrap()["entries"][0]["name"],"恢复新作","same-length external edits invalidate the mtime fingerprint");
        fs::write(&source,"broken source").unwrap();
        assert_eq!(store.list().unwrap()["entries"][0]["damaged"],true);assert!(store.get(id).is_err(),"opening still validates the actual source");assert_eq!(fs::read_to_string(&source).unwrap(),"broken source");
        fs::remove_file(source).unwrap();assert!(store.list().unwrap()["entries"].as_array().unwrap().is_empty(),"deleted sources cannot survive only in the display index");
    }
    #[test]fn startup_cached_list_never_builds_missing_or_stale_body_summaries(){
        let root=tempfile::tempdir().unwrap();let storage=Storage::new(root.path().join("data"),false).unwrap();let store=ArtworkRecovery::new(storage.clone());let id="11111111-1111-4111-8111-111111111111";
        let source=storage.paths().data_dir.join(filename(id));fs::write(&source,"uncached corrupt body").unwrap();
        assert_eq!(store.list_cached().unwrap(),json!({"entries":[],"warnings":[]}));assert!(!storage.paths().data_dir.join(".zhezhi-artwork-list-cache.v1.json").exists());
        assert_eq!(store.list().unwrap()["entries"][0]["damaged"],true);assert_eq!(store.list_cached().unwrap()["entries"][0]["damaged"],true);
        fs::write(&source,"a changed body with a different length").unwrap();assert!(store.list_cached().unwrap()["entries"].as_array().unwrap().is_empty());
    }
    #[test]fn revisions_and_tombstones_prevent_stale_resurrection(){
        let root=tempfile::tempdir().unwrap();let storage=Storage::new(root.path().join("data"),false).unwrap();let store=ArtworkRecovery::new(storage);let id="11111111-1111-4111-8111-111111111111";let text=artwork().to_string();
        let first=store.put(&json!({"id":id,"expectedRevision":null,"text":text})).unwrap();assert_eq!(first["name"],"恢复作品");assert_eq!(store.list().unwrap()["entries"].as_array().unwrap().len(),1);assert_eq!(serde_json::from_str::<Value>(store.get(id).unwrap()["text"].as_str().unwrap()).unwrap(),artwork());
        assert_eq!(store.put(&json!({"id":id,"expectedRevision":null,"text":text})).unwrap_err().status,409);
        store.delete(&json!({"id":id,"expectedRevision":first["revision"]})).unwrap();assert!(store.list().unwrap()["entries"].as_array().unwrap().is_empty());assert_eq!(store.get(id).unwrap_err().status,404);assert_eq!(store.put(&json!({"id":id,"expectedRevision":null,"text":text})).unwrap_err().status,409);
    }
    #[test]fn malformed_records_are_reported_and_preserved(){let root=tempfile::tempdir().unwrap();let storage=Storage::new(root.path().join("data"),false).unwrap();let file=storage.paths().data_dir.join(filename("11111111-1111-4111-8111-111111111111"));fs::write(&file,"broken").unwrap();let store=ArtworkRecovery::new(storage);let list=store.list().unwrap();assert_eq!(list["entries"][0]["damaged"],true);assert_eq!(list["warnings"].as_array().unwrap().len(),1);assert_eq!(fs::read_to_string(file).unwrap(),"broken");}
    #[test]fn invalid_geometry_is_rejected_before_committing(){let mut value=artwork();value["editor"]["paper"]["width"]=json!(-1);assert!(validate_artwork(&value.to_string()).is_err());}
    #[test]fn cp_source_keys_roundtrip_without_losing_legacy_results(){
        let mut value=artwork();let source=value["editor"].clone();
        let entry=json!({"id":"model-0","name":"模型","snapshot":{"format":"zhezhi-folded-model","version":2,"source":source,"model":{"vertices":[]}},"view":{},"cpKey":"boundary:\"original-paper\""});
        let entries:Vec<Value>=(0..6).map(|i|{let mut e=entry.clone();e["id"]=json!(format!("model-{i}"));e}).collect();
        value["models"]=json!({"activeId":"model-0","entries":entries});
        let root=tempfile::tempdir().unwrap();let store=ArtworkRecovery::new(Storage::new(root.path().join("data"),false).unwrap());let id="11111111-1111-4111-8111-111111111111";
        store.put(&json!({"id":id,"expectedRevision":null,"text":value.to_string()})).unwrap();
        assert_eq!(serde_json::from_str::<Value>(store.get(id).unwrap()["text"].as_str().unwrap()).unwrap(),value);
        let mut old=value.clone();old["models"]["entries"][0].as_object_mut().unwrap().remove("cpKey");assert!(validate_artwork(&old.to_string()).is_ok());
        for key in [json!(null),json!(5),json!(""),json!("  "),json!("bad\nkey")]{let mut bad=value.clone();bad["models"]["entries"][1]["cpKey"]=key;assert!(validate_artwork(&bad.to_string()).is_err());}
        let mut bad=value.clone();bad["models"]["entries"][1]["extra"]=json!(true);assert!(validate_artwork(&bad.to_string()).is_err());
    }
    #[test]fn borrowed_old_envelopes_preserve_decoder_acceptance_and_tombstone_checks(){
        let id="11111111-1111-4111-8111-111111111111";
        let active=json!({"format":"zhezhi-artwork-recovery","version":1,"id":id,"updated":now(),"artwork":artwork()});
        let mut bad=active.clone();bad["unexpected"]=json!(true);
        let mut bad_date=active.clone();bad_date["updated"]=json!("invalid");
        let tombstone=json!({"format":"zhezhi-artwork-recovery","version":1,"id":id,"deleted":true});
        for value in [active,bad,bad_date,tombstone]{let saved=Saved{text:value.to_string().replace("\"format\"","\"form\\u0061t\""),revision:String::new(),bytes:0,updated:now()};
            let old=decode(&saved,id).map(|v|v.is_none());let current=existing_deleted(&saved,id);assert_eq!(old.is_ok(),current.is_ok());if let Ok(deleted)=old{assert_eq!(current.unwrap(),deleted);}}
    }
    #[test]fn old_envelope_numeric_overflow_depth_and_duplicate_keys_keep_value_parser_semantics(){
        let id="11111111-1111-4111-8111-111111111111";let text=json!({"format":"zhezhi-artwork-recovery","version":1,"id":id,"updated":now(),"artwork":artwork()}).to_string();
        let nested=format!("{}0{}","[".repeat(130),"]".repeat(130));
        for input in [text.replace("\"artwork\":","\"artwork\":1e400,\"artwork\":"),text.replace("\"artwork\":","\"artwork\":-1e400,\"artwork\":"),text.replace("\"artwork\":","\"artwork\":1e-400,\"artwork\":"),text.replace("\"artwork\":","\"artwork\":{\"\\ud800\":0},\"artwork\":"),text.replace("\"artwork\":","\"artwork\":\"\\ud800\",\"artwork\":"),text.replace("\"artwork\":",&format!("\"artwork\":{nested},\"artwork\":")),text.replace("\"version\":1","\"version\":0,\"version\":1"),text.replace("\"version\":1","\"version\":1,\"version\":0")]{
            let saved=Saved{text:input,revision:String::new(),bytes:0,updated:now()};let previous=decode(&saved,id).map(|v|v.is_none());let current=existing_deleted(&saved,id);assert_eq!(previous.is_ok(),current.is_ok(),"{}",saved.text);if let Ok(deleted)=previous{assert_eq!(current.unwrap(),deleted);}
        }
    }
    #[test]fn updates_retain_exact_artwork_and_report_compact_utf8_bytes(){
        let root=tempfile::tempdir().unwrap();let store=ArtworkRecovery::new(Storage::new(root.path().join("data"),false).unwrap());let id="11111111-1111-4111-8111-111111111111";
        let mut value=artwork();value["editor"]["metadata"]=json!({"unrecognized":{"preserved":"中文\\\"\n"}});let first=store.put(&json!({"id":id,"expectedRevision":null,"text":value.to_string()})).unwrap();
        value["editor"]["name"]=json!("更新后的完整作品");let next=store.put(&json!({"id":id,"expectedRevision":first["revision"],"text":value.to_string()})).unwrap();assert_ne!(next["revision"],first["revision"]);
        assert_eq!(next["bytes"],serde_json::to_vec(&value).unwrap().len());let loaded=store.get(id).unwrap();assert_eq!(serde_json::from_str::<Value>(loaded["text"].as_str().unwrap()).unwrap(),value);assert_eq!(loaded["summary"],next);
    }
}
