use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn compute_json(input: &str) -> String {
    let value: Value = match serde_json::from_str(input) {
        Ok(v) => v,
        Err(e) => return serde_json::json!({"error": format!("设计请求解析失败：{e}")}).to_string(),
    };
    match std::panic::catch_unwind(|| compute(value)) {
        Ok(Ok(v)) => serde_json::json!({"result": v}).to_string(),
        Ok(Err(message)) => serde_json::json!({"error": message}).to_string(),
        Err(_) => serde_json::json!({"error":"设计计算发生内部错误；当前工程保持不变，可调整后重试。"}).to_string(),
    }
}

use serde_json::{json, Value};
use treemaker_core::{CPStatus, Tree, TreeDesign};
use oristudio_bp::{Project, Point, GridType};
use oristudio_bp::engine::{BpProjectSession, BpSession, FlapReshape};
use oristudio_bp::io::cp::{self, CpExportOptions};
use oristudio_bp::optimizer::{self, OptimizerOptionsBase, LayoutMode, OptimizerResult, FlapResult};

type Result<T> = std::result::Result<T, String>;
fn error(e: impl std::fmt::Display) -> String { e.to_string() }
fn number(v: &Value, key: &str) -> Result<f64> {
    v[key].as_f64().filter(|n| n.is_finite()).ok_or_else(|| format!("{key} 必须是有限数值。"))
}
fn id(v: &Value, key: &str) -> Result<u32> {
    v[key].as_u64().and_then(|n| u32::try_from(n).ok()).ok_or_else(|| format!("{key} 编号无效。"))
}
fn ids(v:&Value)->Result<Vec<u32>>{v["ids"].as_array().ok_or("缺少节点选区。")?.iter().map(|n|n.as_u64().and_then(|n|u32::try_from(n).ok()).ok_or_else(||"节点编号无效。".into())).collect()}

pub fn compute(input: Value) -> Result<Value> {
    match input["kind"].as_str() {
        Some("tree") => tree(input),
        Some("box") => box_pleating(input),
        _ => Err("请选择树形基础形或方格基础形。".into()),
    }
}

fn tree(input: Value) -> Result<Value> {
    let mut tree = if input["action"] == "import" {
        Tree::from_tmd_str(input["text"].as_str().ok_or("缺少 TreeMaker 工程内容。")?).map_err(error)?
    } else if input["project"].is_null() {
        Tree::new_design(1.0, 1.0).map_err(error)?
    } else {
        let design: TreeDesign = serde_json::from_value(input["project"].clone()).map_err(error)?;
        Tree::from_design(design).map_err(error)?
    };
    let action = input["action"].as_str().unwrap_or("evaluate");
    let report = match action {
        "optimize" => Some(serde_json::to_value(tree.optimize_scale().map_err(error)?).map_err(error)?),
        "optimizeEdges" => Some(serde_json::to_value(tree.optimize_edges().map_err(error)?).map_err(error)?),
        "optimizeStrain" => Some(serde_json::to_value(tree.optimize_strain().map_err(error)?).map_err(error)?),
        "evaluate" | "build" | "import" | "export" => None,
        _ => return Err("未知的树形设计操作。".into()),
    };
    if action == "build" { tree.build_polys_and_crease_pattern().map_err(error)?; }
    let snapshot = tree.snapshot();
    // A partial construction is diagnostic data, never a published full CP.
    let fold = if snapshot.cp_status_report.status == CPStatus::HasFullCp {
        Some(serde_json::to_value(tree.to_fold_document().map_err(error)?).map_err(error)?)
    } else { None };
    Ok(json!({"kind":"tree","project":tree.to_design(),"snapshot":snapshot,"report":report,"fold":fold,
        "nativeFile":if action=="export" {Some(tree.to_tmd5_string())}else{None}}))
}

fn packing_request(project: &Project, layout: LayoutMode) -> Result<optimizer::OptimizerRequest> {
    let (session, _) = BpSession::from_design(&project.design).map_err(error)?;
    let hierarchies = session.get_hierarchy(layout == LayoutMode::Random, true).map_err(error)?;
    optimizer::create_optimizer_request(project, hierarchies, OptimizerOptionsBase { layout, use_bh:false, random:0 }, true, 1).map_err(error)
}

fn box_pleating(input: Value) -> Result<Value> {
    let project: Project = if input["action"] == "import" {
        oristudio_bp::io::bps::load_project_str(input["text"].as_str().ok_or("缺少 BPS 工程内容。")?).map_err(error)?
    } else if input["project"].is_null() { Project::sample() }
    else { serde_json::from_value(input["project"].clone()).map_err(error)? };
    let mut session = BpProjectSession::new(project).map_err(error)?;
    let action = input["action"].as_str().unwrap_or("evaluate");
    let c = &input["command"];
    if action == "edit" {
        match c["type"].as_str().ok_or("缺少方格设计操作。")? {
            "moveFlap" => {session.move_flap(id(c,"id")?, Point{x:number(c,"x")?,y:number(c,"y")?},false).map_err(error)?;},
            "moveFlaps" => {session.move_flaps(&ids(c)?,Point{x:number(c,"x")?,y:number(c,"y")?},c["dragging"]==true).map_err(error)?;},
            "moveNodes" => {for p in c["positions"].as_array().ok_or("缺少节点位置。")?{session.move_vertex(id(p,"id")?,Point{x:number(p,"x")?,y:number(p,"y")?},false).map_err(error)?;}},
            "reshapeFlap" => {session.reshape_flap(id(c,"id")?,FlapReshape{anchor:Point{x:number(c,"x")?,y:number(c,"y")?},width:number(c,"width")?,height:number(c,"height")?,radius:None,vertex:None},c["dragging"]==true).map_err(error)?;},
            "resizeFlap" => {session.resize_flap(id(c,"id")?,number(c,"width")?,number(c,"height")?).map_err(error)?;},
            "moveNode" => {session.move_vertex(id(c,"id")?,Point{x:number(c,"x")?,y:number(c,"y")?},false).map_err(error)?;},
            "renameNode" => {session.rename_vertex(id(c,"id")?,c["name"].as_str().unwrap_or("").into()).map_err(error)?;},
            "edgeLength" => {session.update_edge_length(id(c,"n1")?,id(c,"n2")?,number(c,"length")?,false).map_err(error)?;},
            "addLeaf" => {session.add_leaf(id(c,"id")?,number(c,"length")?).map_err(error)?;},
            "removeLeaf" => {session.remove_leaf(vec![id(c,"id")?]).map_err(error)?;},
            "removeLeaves" => {session.remove_leaf(ids(c)?).map_err(error)?;},
            "splitEdge" => {session.split_edge(id(c,"n1")?,id(c,"n2")?).map_err(error)?;},
            "sheet" => {session.update_layout_sheet(if c["grid"]=="diag" {GridType::Diagonal}else{GridType::Rectangular},Some(number(c,"width")?),Some(number(c,"height")?)).map_err(error)?;},
            "rotate" => {session.rotate_layout_sheet(c["clockwise"]!=false).map_err(error)?;},
            "flip" => {session.flip_layout_sheet(c["horizontal"]!=false).map_err(error)?;},
            "stretchConfig" => {session.switch_stretch_config(c["id"].as_str().ok_or("缺少河道编号。")?,if c["delta"].as_i64().unwrap_or(1)<0 {-1}else{1}).map_err(error)?;},
            "stretchPattern" => {session.switch_stretch_pattern(c["id"].as_str().ok_or("缺少河道编号。")?,if c["delta"].as_i64().unwrap_or(1)<0 {-1}else{1}).map_err(error)?;},
            _ => return Err("未知的方格设计操作。".into()),
        }
    } else if action == "optimize" {
        let request = packing_request(session.project(), if input["random"]==true {LayoutMode::Random}else{LayoutMode::View})?;
        let result = optimizer::solve(&request,Some(1)).map_err(error)?;
        let optimized = optimizer::write_to_template(session.project(),&request,&result).map_err(error)?;
        session = BpProjectSession::new(optimized).map_err(error)?;
    } else if !["evaluate","build","import","export"].contains(&action) {return Err("未知的方格设计操作。".into());}
    if action == "build" {
        // Enumerate the actual alternatives during the explicit complete build.
        // A freshly restored file initially contains only its selected prototype;
        // treating that lazy list as the complete set hides valid river patterns.
        let initial = cp::project_graphics_snapshot(session.project()).map_err(error)?;
        for stretch in initial.stretches {session.complete_stretch(&stretch.id).map_err(error)?;}
    }
    let computed = session.project_for_export();
    // The frontend owns undo. Persist the kernel's file form, which preserves
    // selected river patterns without copying its second undo bank or freezing
    // a session repository into every saved edit.
    let project = session.project_for_file().map_err(error)?;
    let graphics = cp::project_graphics_snapshot(&computed).map_err(error)?;
    let packing = packing_request(&project, LayoutMode::Random).and_then(|request| {
        optimizer::validate_optimizer_packing(&request,&OptimizerResult{
            width:project.design.layout.sheet.width,height:project.design.layout.sheet.height,
            flaps:project.design.layout.flaps.iter().map(|f|FlapResult{id:f.id,x:f.x,y:f.y}).collect(),
        }).map_err(error)
    });
    let ready = packing.is_ok() && graphics.invalid_junctions.is_empty() && !graphics.pattern_not_found && project.design.layout.flaps.len()>=2;
    let pattern = if ready {Some(cp::project_crease_pattern_snapshot(&computed,CpExportOptions::default()).map_err(error)?)}else{None};
    Ok(json!({"kind":"box","project":project,"graphics":graphics,"pattern":pattern,"ready":ready,"packingError":packing.err()}))
}

