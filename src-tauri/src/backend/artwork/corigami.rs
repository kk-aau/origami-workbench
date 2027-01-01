//! Storage boundary for the optional COrigami v1 extension. Check graph
//! references, source snapshots and array indices before replacing a recovery.
//! Exact planar geometry and manual crease coverage are checked on restore.
use super::{exact, HashMap, HashSet, Value};
use oristudio_bp::Project;

type Node = (u32, f64, f64, f64);
type Edge = (u32, u32, f64, f64);
type Source = (u8, String, Option<u32>, Vec<Node>, Vec<Edge>);
type Action = (String, String, f64, f64);
type Options = std::collections::BTreeMap<String, Value>;
const MAX_SAFE_INTEGER: u64 = 9_007_199_254_740_991;

fn fields(v: &Value, required: &[&str], optional: &[&str]) -> bool {
    v.as_object().is_some_and(|m| required.iter().all(|k| m.contains_key(*k))
        && m.keys().all(|k| required.contains(&k.as_str()) || optional.contains(&k.as_str())))
}

fn strategy(name: &str) -> bool { matches!(name, "auto" | "pack" | "stack") }
fn stick(a: u32, b: u32) -> String { format!("s{}_{}", a.min(b), a.max(b)) }

// Match the four groups in src/app/corigami/options.ts. Only JSON scalars
// supported by the offline engine may cross the recovery boundary.
fn parameter(key: &str, value: &Value) -> bool {
    let integer = |min: u64, max: u64| value.as_u64().is_some_and(|n| (min..=max).contains(&n));
    match key {
        "task.extra_grid_size" => integer(0, MAX_SAFE_INTEGER),
        "task.grid_mode" => matches!(value.as_str(), Some("v1" | "v0_include_width" | "v2" | "v4")),
        "task.packer" | "solver.solver" => matches!(value.as_str(), Some("default" | "builtin")),
        "packing.local_tiling_config.search_type" =>
            matches!(value.as_str(), Some("skip" | "brute_force" | "backtrack")),
        "packing.local_tiling_config.use_river_tiling" => value.as_bool() == Some(false),
        "packing.max_delta_combinations" => integer(1, 1_000_000),
        "packing.traversal_mode" => matches!(value.as_str(), Some("proximity" | "river_priority" | "size")),
        "packing.start_stick_name" => {
            let Some((a,b)) = value.as_str().and_then(|s| s.strip_prefix('s')?.split_once('_')) else { return false };
            let (Ok(a),Ok(b)) = (a.parse::<u64>(), b.parse::<u64>()) else { return false };
            a < b && b <= MAX_SAFE_INTEGER && value == &format!("s{a}_{b}")
        }
        "solver.num_workers" => integer(1, 1),
        "solver.use_python_flat_folder" => value.as_bool() == Some(true),
        "solver.up_down_method" => matches!(value.as_str(), Some("azimuth" | "flaps_down")),
        "solver.max_steps" | "solver.max_branching_factor" | "solver.max_attempts_per_cp" |
        "solver.max_number_of_cps" | "shaping.max_number_of_cps" => integer(1, MAX_SAFE_INTEGER),
        "task.timeout_seconds" | "solver.max_time_limit" | "shaping.timeout_seconds" |
        "shaping.clip_slope_thresh" | "shaping.max_slope_thresh" | "shaping.cp_tolerance" =>
            value.as_f64().is_some_and(|n| n.is_finite() && n > 0.),
        "shaping.fold_strategy_3d" => matches!(value.as_str(), Some("DEFAULT" | "ROTATE_BEND" | "SHALLOW_FOLDS")),
        "task.allow_paired_axis_placement" | "task.use_sweep" |
        "packing.enforce_proximity_constraints" | "packing.local_tiling_config.disable_wide_central_flaps" |
        "packing.start_with_hugging_river" | "packing.use_level_shifter" | "packing.use_l_shaped_level_shifter" |
        "packing.exhaust_solutions" | "packing.easy_mode" | "packing.remove_central_crease" |
        "packing.include_straight_rivers" | "packing.include_lshape_rivers" | "packing.y_ridge_at_border" |
        "packing.river_backtracking" | "packing.legacy_iteration_order" | "packing.reject_degenerate_hugging_rivers" |
        "packing.star_hub_rivers" | "packing.symmetry_line_obstacles" | "packing.prune_partial_border_overhang" |
        "packing.stretch_intermediate_pocket_flaps" | "packing.memoize_pocket_tiling" |
        "packing.reject_provably_unsolvable_packings" | "packing.recovery" |
        "solver.check_local_flat_foldability" | "solver.check_global_flat_foldability" |
        "solver.tie_break_by_hinge_symmetry" | "solver.use_partition_order" | "solver.disallow_trapping_edge_flaps" |
        "solver.sort_solutions" | "solver.allow_misaligned_symmetric_hinges" | "solver.allow_constraint_relaxation" |
        "solver.recovery" | "solver.log_progress" | "solver.remove_central_crease" | "solver.hinges_from_stick_figure" |
        "shaping.apply_simple_fold_shaping" | "shaping.shape_with_unmerged_tree" |
        "shaping.filter_by_local_flat_foldability" | "shaping.enable_strategy_fallback" => value.is_boolean(),
        _ => false,
    }
}

fn valid_options(options: &Options) -> bool {
    if !options.iter().all(|(k,v)| parameter(k,v)) { return false; }
    let flag = |key: &str| options.get(key).and_then(Value::as_bool);
    let hugging = flag("packing.start_with_hugging_river") == Some(true);
    if flag("packing.easy_mode") == Some(true)
        && !(hugging && options.get("packing.traversal_mode").and_then(Value::as_str) == Some("proximity")) {
        return false;
    }
    hugging || flag("packing.include_straight_rivers") != Some(false)
        || flag("packing.include_lshape_rivers") != Some(false)
}

// Snapshots contain sorted pairs, unlike the document's editable object.
// Check order and uniqueness before building the map. An empty override set
// always uses the original source and action encodings.
fn snapshot_options(value: Value, shaping: bool) -> Option<Options> {
    let pairs: Vec<(String,Value)> = serde_json::from_value(value).ok()?;
    if pairs.is_empty() || !pairs.windows(2).all(|p| p[0].0 < p[1].0)
        || !pairs.iter().all(|(k,_)| k.starts_with("shaping.") == shaping) {
        return None;
    }
    let options: Options = pairs.into_iter().collect();
    valid_options(&options).then_some(options)
}

fn source_record(key: &str) -> Option<(Source, Options)> {
    let mut raw: Vec<Value> = serde_json::from_str(key).ok()?;
    let options = if raw.len() == 6 { snapshot_options(raw.pop()?, false)? } else { Options::new() };
    Some((serde_json::from_value(Value::Array(raw)).ok()?, options))
}

// Every shaping tool uses the shared tolerance and time budget. The other
// options affect only a pose step. Disabled actions are absent from the key.
fn uses_shaping_option(actions: &[Action], key: &str) -> bool {
    !actions.is_empty() && (matches!(key, "shaping.cp_tolerance" | "shaping.timeout_seconds")
        || actions.iter().any(|a| a.0 == "pose"))
}

fn operation_record(key: &str) -> Option<(Vec<Action>, Options)> {
    let mut raw: Value = serde_json::from_str(key).ok()?;
    if raw.is_array() { return Some((serde_json::from_value(raw).ok()?, Options::new())); }
    if !raw.as_object()?.keys().map(String::as_str).eq(["actions","shaping"]) { return None; }
    let actions: Vec<Action> = serde_json::from_value(raw["actions"].take()).ok()?;
    let options = snapshot_options(raw["shaping"].take(), true)?;
    if !options.keys().all(|key| uses_shaping_option(&actions, key)) { return None; }
    Some((actions, options))
}

// A saved result may belong to an earlier tree. Never resolve its regions
// against the current tree or attach an orphaned operation to a new branch.
fn graph(source: &Source, next: u64) -> Option<HashSet<String>> {
    let (version, request, root, nodes, edges) = source;
    if *version != 1 || !strategy(request) || edges.len() != nodes.len().saturating_sub(1) {
        return None;
    }
    let mut adjacent = HashMap::new();
    for &(id, ..) in nodes {
        if u64::from(id) >= next || adjacent.insert(id, Vec::new()).is_some() { return None; }
    }
    let mut sticks = HashSet::new();
    for &(a, b, length, width) in edges {
        if a == b || length <= 0. || width <= 0. || !sticks.insert(stick(a, b)) { return None; }
        adjacent.get_mut(&a)?.push(b);
        adjacent.get_mut(&b)?.push(a);
    }
    let mut pending: Vec<_> = root.iter().copied().collect();
    let mut seen = HashSet::new();
    while let Some(id) = pending.pop() {
        if seen.insert(id) { pending.extend(adjacent.get(&id)?); }
    }
    (seen.len() == nodes.len()).then_some(sticks)
}

fn action((kind, target, at, angle): &Action, next: u64) -> bool {
    if !(0.0..=1.0).contains(at) || angle.abs() > 180. { return false; }
    if kind == "pose" { return target.is_empty(); }
    if !matches!(kind.as_str(), "bend" | "narrow" | "crimp" | "curve" | "pleat" | "reverse") { return false; }
    let Some((a, b)) = target.strip_prefix('s').and_then(|s| s.split_once('_')) else { return false };
    let (Ok(a), Ok(b)) = (a.parse::<u32>(), b.parse::<u32>()) else { return false };
    a < b && u64::from(b) < next && *target == stick(a, b)
}

fn point(v: &Value) -> bool {
    v.as_array().is_some_and(|p| p.len()==2 && p.iter().all(|x| x.as_f64().is_some_and(|x| (0.0..=1.0).contains(&x))))
}

fn mesh(m: &Value, sticks: Option<&HashSet<String>>) -> Option<()> {
    // Contours belong to the solved source, never to an individual mesh.
    if m.get("contours").is_some() { return None; }
    let xy = m["xy"].as_array()?;
    let xyz = m["xyz"].as_array()?;
    let edges = m["edges"].as_array()?;
    let faces = m["faces"].as_array()?;
    let regions = m["regions"].as_array()?;
    let links = m["faceRegions"].as_array()?;
    let grid = m["grid"].as_u64()?;
    if grid == 0 || grid > MAX_SAFE_INTEGER || xy.len() < 4 || edges.len() < 4 || faces.is_empty()
        || xy.len() != xyz.len() || links.len() != faces.len() || xy.len()+faces.len() != edges.len()+1
        || !xy.iter().all(point) || !xyz.iter().all(|p| p.as_array().is_some_and(|p| p.len()==3 && p.iter().all(Value::is_number))) {
        return None;
    }
    let vertex = |x: &Value| x.as_u64().is_some_and(|n| n < xy.len() as u64);
    for f in faces {
        let f = f.as_array()?;
        if f.len() < 3 || !f.iter().all(vertex) { return None; }
    }
    for key in ["angles", "assignments", "baseAngles", "shaping"] {
        if matches!(key, "baseAngles" | "shaping") && m.get(key).is_none() { continue; }
        if m[key].as_array()?.len() != edges.len() { return None; }
    }
    for (i, edge) in edges.iter().enumerate() {
        let e = edge.as_array()?;
        let angle = m["angles"][i].as_f64()?;
        if e.len()!=2 || e[0]==e[1] || !e.iter().all(vertex) || angle.abs()>180. { return None; }
        let border = m["assignments"][i]=="B";
        match m["assignments"][i].as_str()? {
            "B" | "F" if angle == 0. => (),
            "M" if angle <= 0. => (),
            "V" if angle >= 0. => (),
            "U" => (),
            _ => return None,
        }
        if let Some(base) = m.get("baseAngles") {
            let d = base[i].as_f64()?;
            if d.abs()>180. || border && d!=0. { return None; }
        }
        if let Some(flags) = m.get("shaping") {
            if flags[i].as_bool()? && border { return None; }
        }
    }
    for index in links {
        if !index.is_null() && index.as_u64()? >= regions.len() as u64 { return None; }
    }
    for region in regions {
        if !matches!(region["kind"].as_str()?, "flap" | "river" | "reserved") { return None; }
        for key in region["sticks"].as_array()? {
            let key = key.as_str()?;
            if key.trim().is_empty() || sticks.is_some_and(|s| !s.contains(key)) { return None; }
        }
        for rect in region["rects"].as_array()? {
            let [x,y,w,h]: [u64;4] = serde::Deserialize::deserialize(rect).ok()?;
            if w==0 || h==0 || x.checked_add(w)?>grid || y.checked_add(h)?>grid { return None; }
        }
    }
    Some(())
}

// Validate historical moves in their own grid coordinates. Only a replay
// against the intermediate layouts can validate each then-current seam.
fn layout(s: &Value, sticks: Option<&HashSet<String>>) -> Option<()> {
    let grid = s["base"]["grid"].as_i64()?;
    for key in ["seams", "moves"] {
        let Some(items) = s.get(key) else { continue };
        let keys = sticks?;
        for item in items.as_array()? {
            let first = item["first"].as_str()?;
            let second = item["second"].as_str()?;
            let position = item["position"].as_i64()?;
            if first == second || !keys.contains(first) || !keys.contains(second)
                || !matches!(item["axis"].as_str()?, "x" | "y") || !(1..grid).contains(&position) {
                return None;
            }
            if key == "moves" {
                let delta = item["delta"].as_i64()?;
                if !exact(item, &["first","second","axis","position","delta"]) || s.get("state").is_none()
                    || delta == 0 || !(1..grid).contains(&position.checked_add(delta)?) {
                    return None;
                }
            } else {
                let start = item["start"].as_i64()?;
                let end = item["end"].as_i64()?;
                let min = item["min"].as_i64()?;
                let max = item["max"].as_i64()?;
                if !exact(item, &["first","second","axis","position","start","end","min","max"])
                    || start < 0 || start >= end || end > grid || min < 0 || min >= max || max > grid
                    || !(min..=max).contains(&position) {
                    return None;
                }
            }
        }
    }
    Some(())
}

fn check(ext: &Value, model: &Project) -> Option<()> {
    let paper_width = ext["paperWidth"].as_f64()?;
    if !fields(ext, &["version","root","nextId","z","width","paperWidth","strategy","operations"], &["options","solution","manual"])
        || ext["version"]!=1 || paper_width<=0. || paper_width>1_000_000. { return None; }
    let options: Options = match ext.get("options") {
        Some(v) => serde::Deserialize::deserialize(v).ok()?,
        None => Options::new(),
    };
    if !valid_options(&options) { return None; }
    let next = ext["nextId"].as_u64()?;
    let tree = &model.design.tree;
    let z = ext["z"].as_object()?;
    let width = ext["width"].as_object()?;
    if next > 1<<32 || z.len()!=tree.nodes.len() || width.len()!=tree.edges.len() { return None; }
    let nodes = tree.nodes.iter().map(|n| Some((n.id,n.x,n.y,z.get(&n.id.to_string())?.as_f64()?))).collect::<Option<Vec<_>>>()?;
    let edges = tree.edges.iter().map(|e| Some((e.n1,e.n2,e.length,width.get(&stick(e.n1,e.n2))?.as_f64()?))).collect::<Option<Vec<_>>>()?;
    let current: Source = (1, ext["strategy"].as_str()?.to_owned(), serde::Deserialize::deserialize(&ext["root"]).ok()?, nodes, edges);
    graph(&current,next)?;
    let mut ids = HashSet::new();
    let mut active = Vec::new();
    for op in ext["operations"].as_array()? {
        let id = op["id"].as_str()?;
        let a = (op["kind"].as_str()?.to_owned(),op["target"].as_str()?.to_owned(),op["at"].as_f64()?,op["angle"].as_f64()?);
        if !exact(op,&["id","kind","target","at","angle","enabled"]) || id.trim().is_empty() || !ids.insert(id) || !action(&a,next) {
            return None;
        }
        if op["enabled"].as_bool()? { active.push(a); }
    }
    let Some(s) = ext.get("solution") else { return ext.get("manual").is_none().then_some(()); };
    if !fields(s,&["sourceKey","operationKey","base","strategy","global","warnings"],&["shaped","state","seams","moves","contours"])
        || !(s["global"].is_null() || s["global"].is_boolean()) || !s["warnings"].as_array()?.iter().all(Value::is_string) { return None; }
    let (source, solved_options) = source_record(s["sourceKey"].as_str()?)?;
    let keys = graph(&source,next)?;
    // Explicit stack runs preserve but do not use the packer's start branch.
    if let Some(start) = solved_options.get("packing.start_stick_name") {
        if source.1 != "stack" && !keys.contains(start.as_str()?) { return None; }
    }
    let (actions, pose_options) = operation_record(s["operationKey"].as_str()?)?;
    let method = s["strategy"].as_str()?;
    let sticks = match method {
        "import" if s.get("state").is_none() && s["global"].is_null() && s.get("shaped").is_none()
            && s["operationKey"]=="[]" && solved_options.is_empty() => None,
        "pack" | "stack" if !keys.is_empty() && (source.1=="auto" || source.1==method) => Some(&keys),
        _ => return None,
    };
    if let Some(state) = s.get("state") {
        let state: Value = serde_json::from_str(state.as_str()?).ok()?;
        if !fields(&state,&["version","strategy","request","guided"],&["asymmetric"]) || state["version"]!=1
            || state.get("asymmetric").is_some_and(|flag| method!="pack" || flag.as_bool()!=Some(true))
            || state["strategy"]!=method || state["request"].as_str()?!=source.1 || !state["guided"].is_boolean() { return None; }
    }
    if !actions.iter().enumerate().all(|(i,a)| action(a,next)
        && (if a.0=="pose" { i==0 } else { sticks.is_some_and(|keys| keys.contains(&a.1)) })) { return None; }
    mesh(&s["base"],sticks)?;
    if let Some(contours) = s.get("contours") {
        let lines = contours.as_array()?;
        if method == "import" || lines.is_empty() { return None; }
        // mesh() already established a shared vertex count for xy and xyz.
        // Heights use signed grid units. Geometry is verified in the editor.
        let count = s["base"]["xy"].as_array()?.len() as u64;
        for line in lines {
            let (a,b,h): (u64,u64,f64) = serde::Deserialize::deserialize(line).ok()?;
            if a == b || a >= count || b >= count || !h.is_finite() { return None; }
        }
    }
    layout(s,sticks)?;
    if let Some(shaped) = s.get("shaped") { mesh(shaped,sticks)?; }
    if let Some(manual) = ext.get("manual") {
        let (mut shaping, base): (Options, Options) = options.into_iter().partition(|(k,_)| k.starts_with("shaping."));
        shaping.retain(|key,_| uses_shaping_option(&active, key));
        if !fields(manual,&["source","lines"],&["issue","mesh"]) || source!=current || solved_options!=base ||
            !(manual["source"]=="base" || manual["source"]=="shaped" && s.get("shaped").is_some()
                && actions==active && pose_options==shaping) { return None; }
        for line in manual["lines"].as_array()? {
            let d = line["angle"].as_f64()?;
            if !exact(line,&["a","b","angle","border"]) || !point(&line["a"]) || !point(&line["b"])
                || d.abs()>180. || line["border"].as_bool()? && d!=0. { return None; }
        }
        if let Some(issue) = manual.get("issue") {
            if issue.as_str()?.trim().is_empty() || manual.get("mesh").is_some() { return None; }
        }
        if let Some(m) = manual.get("mesh") { mesh(m,sticks)?; }
    }
    Some(())
}

pub(super) fn valid(ext: &Value, model: &Project) -> bool {
    check(ext, model).is_some()
}

#[cfg(test)]
mod tests {
    use super::super::{validate_artwork, validate_artwork_value};
    use serde_json::{json, Value};

    fn artwork() -> Value {
        let mut model = json!(oristudio_bp::Project::sample());
        model["design"]["tree"]["nodes"] = json!([
            {"id":0,"name":"根","x":0,"y":0},{"id":1,"name":"枝","x":1,"y":0}
        ]);
        model["design"]["tree"]["edges"] = json!([{"n1":0,"n2":1,"length":4}]);
        let base = json!({"grid":4,"xy":[[0,0],[1,0],[1,1],[0,1]],"xyz":[[0,1,0],[1,1,0],[1,0,0],[0,0,0]],
            "edges":[[0,1],[1,2],[2,3],[3,0]],"assignments":["B","B","B","B"],"angles":[0,0,0,0],
            "faces":[[0,1,2,3]],"faceRegions":[null],"regions":[]});
        let solution = json!({"sourceKey":"[1,\"auto\",0,[[0,0,0,0],[1,1,0,0]],[[0,1,4,1]]]",
            "operationKey":"[]","strategy":"pack","global":null,"warnings":[],"base":base});
        let extension = json!({"version":1,"root":0,"nextId":2,"z":{"0":0,"1":0},"width":{"s0_1":1},
            "paperWidth":210,"strategy":"auto","operations":[],"solution":solution});
        json!({"format":"zhezhi-artwork","version":2,
            "editor":{"name":"等高线","paper":{"width":200,"height":200},"segments":[]},
            "models":null,"diagram":null,"simulation":null,"construction":{"tessellation":{},"curve":null},
            "design":{"format":"zhezhi-base-design","version":1,"name":"骨架","kind":"box","model":model,"corigami":extension}})
    }

    #[test]
    fn corigami_contours_use_base_indices_and_preserve_signed_heights() {
        for method in ["pack","stack","import"] {
            let mut value = artwork();
            let solution = "/design/corigami/solution";
            value.pointer_mut(solution).unwrap()["strategy"] = json!(method);
            assert!(validate_artwork_value(&value).is_ok());
            value.pointer_mut(solution).unwrap()["contours"] = json!([[0,3,-2.25],[3,2,0],[1,0,1e100]]);
            let restored = validate_artwork(&value.to_string());
            if method == "import" {
                assert!(restored.is_err());
            } else {
                assert_eq!(restored.unwrap(), value);
            }
        }
        let mut misplaced = artwork();
        misplaced["design"]["corigami"]["solution"]["base"]["contours"] = json!([[0,1,0]]);
        assert!(validate_artwork_value(&misplaced).is_err());
        let mut value = artwork();
        for bad in [
            json!(null), json!([]), json!([null]), json!([0,1,0]), json!([[0,1]]), json!([[0,1,0,0]]),
            json!([[0,1,0],[0,0,2]]), json!([[4,1,0]]), json!([[0,4,0]]), json!([[-1,1,0]]),
            json!([[0,1.5,0]]), json!([[true,1,0]]), json!([[0,1,null]]), json!([[0,1,"1"]]),
        ] {
            value["design"]["corigami"]["solution"]["contours"] = bad;
            assert!(validate_artwork_value(&value).is_err());
        }
    }
}
