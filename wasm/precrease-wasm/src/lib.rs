// wasm wrapper: the same 自动预折 kernel as src-tauri/src/backend/precrease.rs,
// with the ReferenceFinder subprocess replaced by an imported JS call
// (globalThis.__zhezhiRfQuery → the static ReferenceFinder wasm).
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = globalThis, js_name = __zhezhiRfQuery)]
    fn rf_query(width: f64, height: f64, rank: u32, nx: f64, ny: f64, d: f64, count: u32, error: f64) -> String;
}

#[wasm_bindgen]
pub fn compute_json(input: &str) -> String {
    let value: Value = match serde_json::from_str(input) {
        Ok(v) => v,
        Err(e) => return serde_json::json!({"error": format!("自动预折请求解析失败：{e}")}).to_string(),
    };
    match std::panic::catch_unwind(|| compute(value)) {
        Ok(Ok(v)) => serde_json::json!({"result": v}).to_string(),
        Ok(Err(message)) => serde_json::json!({"error": message}).to_string(),
        Err(_) => serde_json::json!({"error":"自动预折计算发生内部错误；当前工程保持不变。"}).to_string(),
    }
}

use serde::Deserialize;
use serde_json::{json,Value};
use oristudio_precrease::{analyze,Line,PrecreaseError};
use oristudio_precrease::planner::{Planner,PlannerOptions,GridMode};
use oristudio_precrease::drive::{DriverState,LastStep,PlanAction,StopReason};
use oristudio_precrease::state::LineTag;
use oristudio_precrease::closure::FoldOutcome;

type Result<T> = std::result::Result<T,String>;
fn error(e:impl std::fmt::Display)->String{e.to_string()}
const COMMIT:&str="00b0028dd800deac6e9d142984cab81ce94bfb87";
#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
struct Input {segments:Vec<f64>,colors:Vec<i32>,paper:[f64;4],reference_rank:u16,approximate:bool,landmarks_first:bool,grid:bool}
#[derive(Deserialize)]
struct Solution {error:f64,line:[f64;3],construction:Vec<[f64;3]>}
#[derive(Deserialize)]
struct Answer {#[serde(default)] solutions:Vec<Solution>,error:Option<String>}
struct ReferenceFinder;
impl ReferenceFinder {
    fn new() -> Result<Self> { Ok(Self) }
    fn query(&mut self, planner: &Planner, line: &Line, rank: u16, approximate: bool) -> Result<Vec<Solution>> {
        let sheet = planner.sheet().ok_or("纸张不受支持。")?;
        let text = rf_query(sheet.width, sheet.height, rank as u32, line.n[0], line.n[1], line.d,
                            if approximate { 1 } else { 5 },
                            if approximate { 0.005 } else { 1e-9 });
        let answer: Answer = serde_json::from_str(&text).map_err(|_| "定位搜索器返回了无效结果。")?;
        if let Some(e) = answer.error { return Err(format!("定位搜索失败：{e}")); }
        if answer.solutions.iter().any(|s| !s.error.is_finite() || s.error < 0. ||
            s.line.iter().chain(s.construction.iter().flatten()).any(|n| !n.is_finite())) {
            return Err("定位搜索器返回了无效几何。".into());
        }
        Ok(answer.solutions)
    }
}
fn supplied_line(raw:[f64;3])->Result<Line>{Line::new([raw[0],raw[1]],raw[2]).ok_or_else(||"定位搜索返回了退化折痕。".into())}
fn references(planner:&mut Planner,client:&mut Option<ReferenceFinder>,rank:u16,approximate:bool)->Result<bool>{
    if client.is_none(){*client=Some(ReferenceFinder::new()?);}
    let mut made_progress=false;
    for target in planner.remaining(){
        for solution in client.as_mut().unwrap().query(planner,&target.line,rank,approximate)?{
            if !approximate&&solution.error>1e-9{continue;}
            let constructed=supplied_line(solution.line)?;
            let lines:Vec<Line>=solution.construction.into_iter().map(supplied_line).collect::<Result<_>>()?;
            let outcomes=planner.fold(&lines,&vec![LineTag::RfAux;lines.len()],0.).map_err(error)?;
            made_progress|=outcomes.iter().any(|o|matches!(o,FoldOutcome::Folded{..}));
            if approximate {
                let folded=planner.fold_approximation(&target.line,&constructed,solution.error,0.).map_err(error)?;
                if matches!(folded,FoldOutcome::Folded{..}){return Ok(true);}
            }
            if made_progress{return Ok(true);}
        }
    }
    Ok(made_progress)
}
pub fn compute(value:Value)->Result<Value>{
    let input:Input=serde_json::from_value(value).map_err(|e|format!("自动预折输入无效：{e}"))?;
    if !(1..=6).contains(&input.reference_rank)||input.segments.len()%4!=0||input.colors.len()!=input.segments.len()/4||input.segments.iter().chain(&input.paper).any(|n|!n.is_finite()||n.abs()>1e6){return Err("自动预折的坐标或搜索深度无效。".into());}
    let analysis=analyze(&input.segments,&input.colors,Some(input.paper)).map_err(error)?;
    let mut sheets=Vec::new();let mut reference_finder=None;
    for component in &analysis.components{
        if component.frame.is_none(){sheets.push(json!({"id":component.id,"outline":component.outline,"refused":component.refused,"sequence":null,"stopReason":"refused_sheet"}));continue;}
        // A manual run has no wall-clock cutoff. Search remains the upstream
        // bounded geometric search; a partial result is never called complete.
        let options=PlannerOptions{total_budget_ms:0.,stuck_budget_ms:0.,sequence_budget_ms:f64::MAX,precrease_grid:if input.grid{GridMode::WhereNeeded}else{GridMode::Off},..PlannerOptions::default()};
        let mut planner=Planner::new(component,options);
        let mut driver=DriverState{reference_finder:true,approximate:input.approximate,max_rf_events:u32::MAX,..DriverState::default()};
        let reason=loop{
            let action=planner.next_action(driver);
            let result:std::result::Result<(),PrecreaseError>=match action{
                PlanAction::Close=>planner.close(0.).map(|out|driver.last=LastStep::Closed{stalled:!out.fixpoint&&out.folded==0}),
                PlanAction::StuckSearch=>planner.stuck_search(options.stuck.max_depth,0.).map(|out|driver.last=LastStep::Searched{found:out.is_some()}),
                PlanAction::AskReferenceFinder=>{driver.rf_events+=1;driver.last=LastStep::AskedReferenceFinder{folded:references(&mut planner,&mut reference_finder,input.reference_rank,false)?};Ok(())},
                PlanAction::Approximate=>{driver.last=LastStep::Approximated{folded:references(&mut planner,&mut reference_finder,input.reference_rank,true)?};Ok(())},
                PlanAction::Stop{reason}=>break reason,
            };
            match result{Ok(())=>{},Err(PrecreaseError::PointCap{..})=>break StopReason::PointCap,Err(e)=>return Err(error(e))}
        };
        let sequence=planner.sequence(input.landmarks_first);
        sheets.push(json!({"id":component.id,"outline":component.outline,"frame":component.frame,"affines":component.affines,"refused":null,"sequence":sequence,"stopReason":reason}));
    }
    Ok(json!({"engine":{"name":"oristudio-precrease","commit":COMMIT,"referenceRank":input.reference_rank},"sheets":sheets,"warnings":analysis.warnings,"unassignedSegments":analysis.unassigned_segments}))
}

