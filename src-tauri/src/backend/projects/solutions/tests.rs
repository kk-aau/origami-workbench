use super::*;
use crate::backend::storage::Storage;

const ID: &str = "11111111-1111-4111-8111-111111111111";
const OTHER: &str = "22222222-2222-4222-8222-222222222222";

pub(crate) fn solution() -> Value {
    json!({
        "format":"zhezhi-pattern-solution","version":1,"id":ID,"name":"对角方案",
        "source":{
            "format":"zhezhi-pattern","version":1,"name":"母网原名","source":"sketch",
            "points":[{"id":"a","x":0,"y":0},{"id":"b","x":1,"y":0},
                      {"id":"c","x":1,"y":1},{"id":"d","x":0,"y":1}],
            "faces":[{"id":"first","points":["a","b","c"]},{"id":"second","points":["a","c","d"]}],
            "edges":[],"circles":[],"constraints":[],"variables":[{"name":"角","value":23}],
            "layout":{"face:first":[1.25,3]},
            "array":{"kind":"single","columns":2,"rows":2,"ux":1,"uy":0,"vx":0,"vy":1,
                     "cx":0,"cy":0,"count":6,"turn":60,"scale":1,"mirror":false},
            "spiral":{"arms":6,"shift":0,"layers":3,"turn":30,"align":false,"subdivide":false},
            "fold":{"method":"local","angle":36,"scale":0.3,"width":0.2,"overrides":{},
                    "design":{"faces":{"first":{"angle":"角"}},"edges":[],"bands":[],"over":"horizontal","handed":1}}
        },
        "cp":{"schemaVersion":2,"name":"已生成折痕","paper":{"width":200,"height":200},"segments":[
            {"id":"b1","a":[0,0],"b":[200,0],"assignment":"B","angle":0},
            {"id":"b2","a":[200,0],"b":[200,200],"assignment":"B","angle":0},
            {"id":"b3","a":[200,200],"b":[0,200],"assignment":"B","angle":0},
            {"id":"b4","a":[0,200],"b":[0,0],"assignment":"B","angle":0},
            {"id":"m","a":[0,0],"b":[200,200],"assignment":"M","angle":-180}
        ]},
        "mesh":{"vertices":[[0,0],[1,0],[1,1],[0,1]],"faces":[[0,1,2],[0,2,3]]},
        "front":[[[0,0],[199.99999999999997,0]],[[200,0],[200,200]],[[200,200],[0,0]]]
    })
}

fn archive(rev: &Value, archived: bool) -> Value {
    json!({"revision":rev["revision"],"archived":archived})
}

#[test]
fn pairs_share_mesh_but_keep_original_cp_archive_revision_and_projects_separate() {
    let root = tempfile::tempdir().unwrap();
    let storage = Storage::new(root.path().to_owned(), false).unwrap();
    let store = ProjectStore::new(storage.clone());
    let item = solution();
    let project = store.save(&json!({"id":ID,"doc":item["cp"]}),false).unwrap();
    let original = store.get(ID,false).unwrap();
    let first = store.save_solution(item.clone()).unwrap();
    assert_eq!(first["name"], "对角方案");
    assert_eq!(first["method"], "local");
    assert_eq!(first["segments"], 5);
    assert_eq!(first["faces"], 2);
    assert_eq!(first["archived"], false);
    assert_eq!(store.save_solution(item.clone()).unwrap(), first);
    let mut other = item.clone();
    other["cp"]["segments"][4]["assignment"] = json!("V");
    other["cp"]["segments"][4]["angle"] = json!(180);
    other["front"] = json!([]);
    assert_eq!(store.save_solution(other.clone()).unwrap_err().status, 409);
    other["id"] = json!(OTHER);
    let second = store.save_solution(other.clone()).unwrap();
    assert_eq!(first["meshKey"], second["meshKey"]);
    assert_ne!(first["revision"], second["revision"]);
    let restarted = ProjectStore::new(Storage::new(root.path().to_owned(), false).unwrap());
    assert_eq!(restarted.get_solution(OTHER,None).unwrap()["item"],other);
    let archived = restarted.archive_solution(ID,&archive(&first,true)).unwrap();
    assert_eq!(archived["archived"], true);
    assert_eq!(archived["meshKey"], first["meshKey"]);
    assert_eq!(store.save_solution(item.clone()).unwrap(), archived);
    assert_eq!(store.archive_solution(ID,&archive(&archived,true)).unwrap(), archived);
    assert_eq!(store.archive_solution(ID,&archive(&first,true)).unwrap_err().status,409);
    assert_eq!(store.get_solution(ID,first["revision"].as_str()).unwrap_err().status,409);
    let loaded = store.get_solution(ID,archived["revision"].as_str()).unwrap();
    assert_eq!(loaded["item"],item);
    assert_eq!(loaded["summary"],archived);
    let list = store.list_solutions().unwrap();
    assert_eq!(list["items"],json!([archived,second]));
    assert_eq!(list["invalid"],0);
    let restored = store.archive_solution(ID,&archive(&archived,false)).unwrap();
    assert_ne!(restored["revision"],first["revision"]);
    assert_eq!(store.get(ID,false).unwrap(),original);
    assert_eq!(store.get_revision(ID).unwrap()["revision"],project["revision"]);
    assert_eq!(store.list(true).unwrap()["projects"].as_array().unwrap().len(),1);
}

#[test]
fn invalid_pairs_rejected_before_disk_and_corrupt_records_isolated() {
    let root = tempfile::tempdir().unwrap();
    let storage = Storage::new(root.path().to_owned(), false).unwrap();
    let store = ProjectStore::new(storage.clone());
    for (key, replacement) in [
        ("/id",json!("../other")),("/name",json!("x\ny")),("/name",json!("名".repeat(101))),
        ("/source/fold/design/faces/first/angle",json!("未知")),
        ("/cp/schemaVersion",json!(1)),("/cp/segments/4/assignment",json!("U")),
        ("/cp/segments/4/angle",json!(180)),("/cp/segments",json!([])),
        ("/cp/segments",json!([solution()["cp"]["segments"][0]])),
        ("/cp/segments",json!([solution()["cp"]["segments"][4]])),
        ("/mesh/vertices",json!([])),("/mesh/faces",json!([])),
        ("/mesh/faces/0",json!([0,1,1])),("/mesh/faces/0",json!([0,1,4])),
        ("/mesh/faces/0",json!([0,1,2.1])),("/mesh/vertices/1",json!([1,2,3])),
        ("/front",json!([[[0,0]]])),("/front/0/0",json!([0,null])),
    ] {
        let mut bad = solution();
        *bad.pointer_mut(key).unwrap() = replacement;
        assert_eq!(store.save_solution(bad).unwrap_err().status,400,"{key}");
    }
    for parent in ["", "/cp", "/cp/segments/0", "/mesh"] {
        let mut bad = solution();
        bad.pointer_mut(parent).unwrap()["metadata"] = json!({});
        assert_eq!(store.save_solution(bad).unwrap_err().status,400);
    }
    let paths = storage.paths();
    assert!(directory(&paths.projects_dir,false).unwrap().is_none());
    let original = store.save_solution(solution()).unwrap();
    let dir = directory(&paths.projects_dir,false).unwrap().unwrap();
    let file = dir.join(format!("{ID}{SUFFIX}"));
    let mut record: Value = serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
    record["item"]["name"] = json!("内容被改过");
    let corrupted = serde_json::to_vec(&record).unwrap();
    fs::write(&file,&corrupted).unwrap();
    let mut other = solution();
    other["id"] = json!(OTHER);
    let valid = store.save_solution(other).unwrap();
    assert_eq!(store.list_solutions().unwrap(),json!({"items":[valid],"invalid":1}));
    assert_eq!(store.get_solution(ID,None).unwrap_err().status,400);
    assert_eq!(store.save_solution(solution()).unwrap_err().status,400);
    assert_eq!(store.archive_solution(ID,&archive(&original,true)).unwrap_err().status,400);
    assert_eq!(fs::read(&file).unwrap(),corrupted);
}

#[test]
fn migrations_check_target_before_switching_and_keep_original_records() {
    let root = tempfile::tempdir().unwrap();
    let storage = Storage::new(root.path().join("data"), false).unwrap();
    let store = ProjectStore::new(storage.clone());
    let summary = store.save_solution(solution()).unwrap();
    let paths = storage.paths();
    let source = directory(&paths.projects_dir,false).unwrap().unwrap();
    let name = format!("{ID}{SUFFIX}");
    let before = fs::read(source.join(&name)).unwrap();
    fs::write(source.join("unrelated.json"),"untouched").unwrap();
    let target = root.path().join("next");
    fs::create_dir(&target).unwrap();
    let next = directory(&target,true).unwrap().unwrap();
    let choose = |destination:&Path| {
        let selected = storage.register_selection("projectsDir",destination.to_owned()).unwrap();
        storage.apply(&json!({"migrate":true,"selections":{"projectsDir":selected["selectionId"]}}))
    };
    fs::write(next.join(&name),"conflict").unwrap();
    assert!(choose(&target).is_err());
    assert_eq!(storage.paths().projects_dir,paths.projects_dir);
    assert_eq!(fs::read(next.join(&name)).unwrap(),b"conflict");
    let target = root.path().join("empty");
    fs::create_dir(&target).unwrap();
    let result = choose(&target).unwrap();
    assert_eq!(result["copiedFiles"],1);
    let next = directory(&target,false).unwrap().unwrap();
    assert_eq!(fs::read(next.join(&name)).unwrap(),before);
    assert!(!next.join("unrelated.json").exists());
    assert_eq!(store.get_solution(ID,None).unwrap()["item"],solution());
    store.archive_solution(ID,&archive(&summary,true)).unwrap();
    assert_ne!(fs::read(next.join(&name)).unwrap(),before);
    assert_eq!(fs::read(source.join(&name)).unwrap(),before);
}

#[test]
fn separate_hosts_cannot_overwrite_or_archive_through_a_busy_or_blocked_location() {
    let root = tempfile::tempdir().unwrap();
    let storage = Storage::new(root.path().to_owned(), false).unwrap();
    let other = ProjectStore::new(Storage::new(root.path().to_owned(),false).unwrap());
    let projects = storage.paths().projects_dir;
    let guard = lock(&projects).unwrap();
    assert_eq!(other.save_solution(solution()).unwrap_err().status,409);
    drop(guard);
    let saved = other.save_solution(solution()).unwrap();
    let guard = lock(&projects).unwrap();
    assert_eq!(other.archive_solution(ID,&archive(&saved,true)).unwrap_err().status,409);
    drop(guard);
    let dir = directory(&projects,false).unwrap().unwrap();
    let other_file = dir.join(format!("{OTHER}{SUFFIX}"));
    fs::create_dir(&other_file).unwrap();
    let mut duplicate = solution();
    duplicate["id"] = json!(OTHER);
    assert!(other.save_solution(duplicate).is_err());
    assert!(other_file.is_dir());
    assert_eq!(other.get_solution(ID,None).unwrap()["summary"],saved);
}

#[test]
fn concurrent_windows_accept_only_one_archive_for_the_same_revision() {
    use std::sync::Barrier;
    let root = tempfile::tempdir().unwrap();
    let open = || ProjectStore::new(Storage::new(root.path().to_owned(),false).unwrap());
    let store = open();
    let peer = open();
    let current = store.save_solution(solution()).unwrap();
    let edit = archive(&current,true);
    let start = Barrier::new(2);
    let results = std::thread::scope(|scope| {
        let a = scope.spawn(|| { start.wait(); store.archive_solution(ID,&edit) });
        let b = scope.spawn(|| { start.wait(); peer.archive_solution(ID,&edit) });
        [a.join().unwrap(),b.join().unwrap()]
    });
    let mut committed = None;
    for result in results {
        match result {
            Ok(summary) => assert!(committed.replace(summary).is_none()),
            Err(e) => assert_eq!(e.status,409),
        }
    }
    // Simultaneous lock intents may both back off. Either way a retry with
    // the original revision must be rejected once the change commits.
    let saved = committed.unwrap_or_else(|| store.archive_solution(ID,&edit).unwrap());
    assert_eq!(peer.archive_solution(ID,&edit).unwrap_err().status,409);
    assert_eq!(peer.get_solution(ID,None).unwrap(),json!({"summary":saved,"item":solution()}));
}

#[cfg(windows)]
#[test]
fn failed_archive_on_read_only_file_keeps_bytes_and_removes_temp() {
    let root = tempfile::tempdir().unwrap();
    let storage = Storage::new(root.path().to_owned(), false).unwrap();
    let store = ProjectStore::new(storage.clone());
    let saved = store.save_solution(solution()).unwrap();
    let dir = directory(&storage.paths().projects_dir,false).unwrap().unwrap();
    let file = dir.join(format!("{ID}{SUFFIX}"));
    let before = fs::read(&file).unwrap();
    let permissions = fs::metadata(&file).unwrap().permissions();
    let mut readonly = permissions.clone();
    readonly.set_readonly(true);
    fs::set_permissions(&file,readonly).unwrap();
    let result = store.archive_solution(ID,&archive(&saved,true));
    fs::set_permissions(&file,permissions).unwrap();
    assert!(result.is_err());
    assert_eq!(fs::read(&file).unwrap(),before);
    assert_eq!(fs::read_dir(&dir).unwrap().count(),1);
}
