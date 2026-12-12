//! Original Ori Studio planner, driven locally. ReferenceFinder remains a
//! separate GPL program speaking geometry over stdio; cancellation kills the
//! document's calculation process and its descendants, not other documents.
use std::{io::{BufRead,BufReader,Write},process::{Child,ChildStdin,ChildStdout,Command,Stdio}};
use serde::Deserialize;
use serde_json::{json,Value};
use sha2::{Digest,Sha256};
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
struct ReferenceFinder {child:Child,input:ChildStdin,output:BufReader<ChildStdout>}
impl Drop for ReferenceFinder {fn drop(&mut self){let _=self.child.kill();let _=self.child.wait();}}
impl ReferenceFinder {
    fn new()->Result<Self>{
        let bytes=include_bytes!(env!("ZHEZHI_REFERENCE_FINDER_BINARY"));
        let digest=hex::encode(Sha256::digest(bytes));
        let dir=crate::runtime_root().join("precrease-engines");std::fs::create_dir_all(&dir).map_err(error)?;
        let path=dir.join(format!("reference-finder-{digest}{}",if cfg!(windows){".exe"}else{""}));
        if !path.is_file(){let mut file=tempfile::NamedTempFile::new_in(&dir).map_err(error)?;file.write_all(bytes).map_err(error)?;file.persist_noclobber(&path).or_else(|e|if path.is_file(){Ok(e.file.into_file())}else{Err(e)}).map_err(error)?;}
        if Sha256::digest(std::fs::read(&path).map_err(error)?)[..]!=Sha256::digest(bytes)[..]{return Err("定位搜索器校验失败，请重新启动应用。".into());}
        #[cfg(unix)] {use std::os::unix::fs::PermissionsExt;std::fs::set_permissions(&path,std::fs::Permissions::from_mode(0o700)).map_err(error)?;}
        let mut command=Command::new(path);command.current_dir(dir).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
        #[cfg(windows)] {use std::os::windows::process::CommandExt;command.creation_flags(0x08000000);}
        let mut child=command.spawn().map_err(error)?;
        Ok(Self{input:child.stdin.take().unwrap(),output:BufReader::new(child.stdout.take().unwrap()),child})
    }
    fn query(&mut self,planner:&Planner,line:&Line,rank:u16,approximate:bool)->Result<Vec<Solution>>{
        let sheet=planner.sheet().ok_or("纸张不受支持。")?;
        writeln!(self.input,"{} {} {} {} {} {} {} {}",sheet.width,sheet.height,rank,line.n[0],line.n[1],line.d,if approximate{1}else{5},if approximate{0.005}else{1e-9}).map_err(error)?;
        self.input.flush().map_err(error)?;
        let mut text=String::new();self.output.read_line(&mut text).map_err(error)?;
        let answer:Answer=serde_json::from_str(&text).map_err(|_|"定位搜索器连接中断或结果无效。")?;
        if let Some(e)=answer.error{return Err(format!("定位搜索失败：{e}"));}
        if answer.solutions.iter().any(|s|!s.error.is_finite()||s.error<0.||s.line.iter().chain(s.construction.iter().flatten()).any(|n|!n.is_finite())){return Err("定位搜索器返回了无效几何。".into());}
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
    crate::process_tree::constrain_process_tree()?;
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

#[cfg(test)]
mod tests{
    use super::*;
    fn request(lines:Vec<f64>,colors:Vec<i32>)->Value{json!({"segments":lines,"colors":colors,"paper":[0,0,200,200],"referenceRank":3,"approximate":false,"landmarksFirst":false,"grid":false})}
    #[test]fn quarter_pattern_has_real_constructed_steps(){let answer=compute(request(vec![50.,0.,50.,200.,100.,0.,100.,200.,150.,0.,150.,200.],vec![2,2,2])).unwrap();let s=&answer["sheets"][0]["sequence"];assert_eq!(s["status"],"complete");assert_eq!(s["steps"].as_array().unwrap().len(),3);assert!(s["steps"].as_array().unwrap().iter().all(|x|!x["witnesses"].as_array().unwrap().is_empty()));}
    #[test]fn unsupported_outline_is_refused_not_completed(){let answer=compute(request(vec![0.,0.,200.,0.,200.,0.,0.,200.,0.,200.,0.,0.],vec![0,0,0])).unwrap();assert_eq!(answer["sheets"][0]["stopReason"],"refused_sheet");assert!(answer["sheets"][0]["sequence"].is_null());}
    #[test]fn native_reference_finder_returns_certifiable_construction(){let mut p=Planner::from_lines(oristudio_precrease::Sheet::unit_square(),&[],PlannerOptions::default());let mut rf=ReferenceFinder::new().unwrap();let solutions=rf.query(&p,&Line::new([1.,0.],0.25).unwrap(),3,false).unwrap();let lines=solutions[0].construction.iter().map(|x|supplied_line(*x).unwrap()).collect::<Vec<_>>();assert!(solutions[0].error<1e-9);p.fold(&lines,&vec![LineTag::RfAux;lines.len()],0.).unwrap();assert!(p.score(&[Line::new([1.,0.],0.25).unwrap()],0.).is_ok());assert!(lines.len()>=2);}
}
