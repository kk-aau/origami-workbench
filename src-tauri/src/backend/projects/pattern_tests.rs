use super::*;

const OWNER: &str = "11111111-1111-4111-8111-111111111111";

fn artwork() -> Value {
    json!({
        "format":"zhezhi-artwork","version":1,
        "editor":{"name":"未命名作品","paper":{"width":200,"height":200},"segments":[]},
        "models":null,"diagram":null,"simulation":null,
        "construction":{"tessellation":{},"curve":null,"pattern":{
            "format":"zhezhi-pattern","version":1,"name":"旋纹源稿","source":"spiral",
            "points":[],"edges":[],"circles":[],"faces":[],"constraints":[],"variables":[],"layout":{},
            "array":{"kind":"single","columns":2,"rows":2,"ux":1,"uy":0,"vx":0,"vy":1,
                     "cx":0,"cy":0,"count":6,"turn":60,"scale":1,"mirror":false},
            "spiral":{"arms":6,"shift":0,"layers":3,"turn":30,"align":false,"subdivide":false},
            "fold":{"method":"uniform","angle":36,"scale":0.3,"width":0.2,"overrides":{}}
        }}
    })
}

fn assert_title(list: &Value) {
    let item = &list["projects"][0];
    assert_eq!(item["name"], "旋纹源稿");
    assert_eq!(item["workspaceMode"], "tess");
    assert_eq!(item["kind"], "pattern");
    assert!(item.get("patternChecked").is_none());
}

fn local_artwork() -> Value {
    let mut full = artwork();
    let pattern = &mut full["construction"]["pattern"];
    pattern["source"] = json!("sketch");
    pattern["points"] = json!([
        {"id":"A","x":0,"y":0},{"id":"B","x":1,"y":0},{"id":"C","x":2,"y":0},
        {"id":"D","x":0,"y":1},{"id":"E","x":1,"y":1},{"id":"F","x":2,"y":1}
    ]);
    pattern["faces"] = json!([
        {"id":"left","points":["A","B","E","D"]},{"id":"right","points":["B","C","F","E"]}
    ]);
    pattern["variables"] = json!([{"name":"宽","value":"2 * 带宽"},{"name":"带宽","value":0.12}]);
    pattern["fold"]["method"] = json!("local");
    pattern["fold"]["remembered"] = json!({"uniform.angle":36,"uniform.scale":0.3,"weave.width":"宽"});
    pattern["fold"]["design"] = json!({
        "faces":{"left":{"angle":"max(20, 60*sin(30))"},"right":{"scale":"宽"}},
        "edges":[{"a":"E","b":"B","width":"宽"}],
        "bands":[{"a":"B","b":"E","width":"带宽"}],
        "over":"horizontal","handed":-1,"anchor":"B"
    });
    pattern["layout"] = json!({"face:left":[1,2],"edge:[\"B\",\"E\"]":[3,4],"band:[\"B\",\"E\"]":[5,6]});
    full
}

#[test]
fn local_and_weave_rules_round_trip_without_rebinding_dormant_targets() {
    fn reopened_full(mut record: Value) -> Value {
        let mut full = record["artwork"].take();
        full["editor"] = record["doc"].take();
        full
    }
    let dir = tempfile::tempdir().unwrap();
    let storage = Storage::new(dir.path().to_owned(), false).unwrap();
    let store = ProjectStore::new(storage.clone());
    let mut full = local_artwork();
    let saved = store.save(&json!({"workspaceMode":"tess","artwork":full}), false).unwrap();
    let id = saved["id"].as_str().unwrap();
    assert_eq!(reopened_full(store.get(id, false).unwrap()), full);
    let p = &mut full["construction"]["pattern"];
    p["fold"]["method"] = json!("weave");
    p["fold"]["remembered"] = json!({"local.angle":"30","local.scale":0.24,"tile.width":"宽"});
    let rules = &mut p["fold"]["design"];
    rules["faces"]["@s:12:0:spiral-2-1-inner"] = json!({"angle":22});
    rules["faces"]["@s:12:0:spiral-cap-3-7"] = json!({"scale":0.2});
    rules["faces"]["@s:12:0:spiral-center-7"] = json!({"angle":24});
    rules["anchor"] = json!("@s:12:0:1:11");
    let weld = r#"@w:["B@grid:0:0","C\"\\%@grid:1:0"]"#;
    rules["bands"] = json!([{"a":weld,"b":"P@grid:1:0","width":"1e-2+宽"}]);
    let key = format!("band:{}", json!([weld,"P@grid:1:0"]));
    p["layout"][key] = json!([7,8]);
    store.save(&json!({"id":id,"baseRevision":saved["revision"],"workspaceMode":"tess","artwork":full}),false).unwrap();
    let reopened = ProjectStore::new(storage);
    assert_title(&reopened.list(true).unwrap());
    assert_eq!(reopened_full(reopened.get(id, false).unwrap()), full);
}

#[test]
fn dormant_rules_and_fifteen_inactive_slots_survive_recovery() {
    use super::super::artwork::ArtworkRecovery;
    let dir = tempfile::tempdir().unwrap();
    let storage = Storage::new(dir.path().to_owned(), false).unwrap();
    let mut full = local_artwork();
    let fold = &mut full["construction"]["pattern"]["fold"];
    fold["method"] = json!("tiling");
    fold["remembered"] = json!({
        "dual.angle":30,"pleat.angle":40,"local.angle":50,"weave.angle":60,
        "dual.scale":0.2,"local.scale":0.3,"weave.scale":0.5,
        "woven.width":0.2,"pleat.width":0.1,"flagstone.width":0.2,"weave.width":"宽",
        "woven.columns":1,"woven.rows":2,"pleat.columns":3,"pleat.rows":4
    });
    // A draft with a domain error is editable. A malformed formula is not.
    fold["design"]["bands"][0]["width"] = json!("sqrt(-1)");
    let saved = ArtworkRecovery::new(storage.clone()).put(&json!({
        "id":OWNER,"expectedRevision":null,"text":full.to_string()
    })).unwrap();
    let store = ArtworkRecovery::new(storage);
    let loaded = store.get(OWNER).unwrap();
    assert_eq!(serde_json::from_str::<Value>(loaded["text"].as_str().unwrap()).unwrap(), full);
    full["construction"]["pattern"]["fold"]["design"]["bands"][0]["width"] = json!("未知");
    assert_eq!(store.put(&json!({
        "id":OWNER,"expectedRevision":saved["revision"],"text":full.to_string()
    })).unwrap_err().status,400);
    assert_eq!(store.get(OWNER).unwrap(), loaded);
}

#[test]
fn invalid_local_replacements_preserve_project_bytes_and_revision() {
    let dir = tempfile::tempdir().unwrap();
    let storage = Storage::new(dir.path().to_owned(), false).unwrap();
    let store = ProjectStore::new(storage.clone());
    let saved = store.save(&json!({"workspaceMode":"tess","artwork":artwork()}), false).unwrap();
    let id = saved["id"].as_str().unwrap();
    let file = path(&storage.paths().projects_dir, id, false);
    let original = fs::read(&file).unwrap();
    for (pointer, invalid) in [
        ("/fold/remembered",json!({"local.angle":1})),
        ("/fold/remembered",json!({"tile.width":1})),
        ("/fold/remembered",json!({"weave.scale":"未知"})),
        ("/fold/design/anchor",json!("constructor")),
        ("/fold/design/anchor",json!("@s:6:0:2:6")),
        ("/fold/design/anchor",json!(r#"@w:["B@grid:1:0","A@grid:0:0"]"#)),
        ("/fold/design/anchor",json!(r#"@w:["B@grid:1:0","C@grid:1:0"]"#)),
        ("/fold/design/anchor",json!(r#"@w:["B@grid:1:0","C@radial:1"]"#)),
        ("/fold/design/over",json!("up")),
        ("/fold/design/handed",json!(true)),
        ("/fold/design/faces",json!({"@s:12:0:spiral-999-1":{"angle":1}})),
        ("/fold/design/faces",json!({"A@spiral:01":{"scale":1}})),
        ("/fold/design/faces",json!({"prototype":{"angle":1}})),
        ("/fold/design/faces/left",json!({})),
        ("/fold/design/faces/left",json!({"angle":12,"locked":true})),
        ("/fold/design/edges",json!([{"a":"A","b":"B","width":1},{"a":"B","b":"A","width":2}])),
        ("/fold/design/bands/0/b",json!("B")),
        ("/fold/design/bands/0/width",json!("1e999")),
        ("/fold/design/bands/0/width",json!("sin(0, 1)")),
        ("/fold/design/bands/0/width",json!("宽 +")),
        ("/variables/1/value",json!("宽")),
        ("/layout",json!({"face:__proto__":[0,0]})),
        ("/layout",json!({"edge:[\"E\",\"B\"]":[0,0]})),
        ("/layout",json!({"band:[\"A\",\"A\"]":[0,0]})),
    ] {
        let mut bad = local_artwork();
        *bad["construction"]["pattern"].pointer_mut(pointer).unwrap() = invalid;
        let err = store.save(&json!({"id":id,"baseRevision":saved["revision"],"workspaceMode":"tess","artwork":bad}),false).unwrap_err();
        assert_eq!(err.status, 400, "{pointer}");
        assert_eq!(fs::read(&file).unwrap(), original, "{pointer}");
    }
    assert_eq!(store.get_revision(id).unwrap()["revision"], saved["revision"]);
}

#[test]
fn pattern_drafts_keep_their_cp_and_inherit_the_official_title_through_rename() {
    let dir = tempfile::tempdir().unwrap();
    let storage = Storage::new(dir.path().to_owned(), false).unwrap();
    let store = ProjectStore::new(storage.clone());
    let full = artwork();
    let saved = store.save(&json!({"workspaceMode":"tess","artwork":full}), false).unwrap();
    let id = saved["id"].as_str().unwrap();
    let mut shared = full["editor"].clone();
    shared["name"] = json!("共享折痕");
    shared["segments"] = json!([{"id":"m","a":[0,0],"b":[200,200],"assignment":"M","angle":-180}]);
    let draft = store.save(&json!({"id":id,"doc":shared,"baseRevision":saved["revision"]}), true).unwrap();
    // Force a deterministic newer draft even on clocks with coarse precision.
    let file = path(&storage.paths().projects_dir, id, true);
    let mut record = decode(&fs::read(&file).unwrap()).unwrap();
    record["updated"] = json!("2099-01-01T00:00:00Z");
    atomic(&file, &record).unwrap();
    let head = store.get_revision(id).unwrap();
    assert_ne!(head["revision"], draft["revision"]);
    let mut private = full["editor"].clone();
    private["name"] = json!("私有折痕");
    store.save_workspace(&json!({"id":id,"doc":private,"baseRevision":head["revision"]}), true, OWNER).unwrap();
    let public_list = store.list(true).unwrap();
    assert_title(&public_list);
    assert_eq!(public_list["projects"][0]["draft"], true);
    assert_eq!(public_list["projects"][0]["segments"], 1);
    let private_list = store.list_workspace(true, OWNER).unwrap();
    assert_title(&private_list);
    assert_eq!(private_list["projects"][0]["draft"], true);
    assert_eq!(private_list["projects"][0]["segments"], 0);
    let renamed = store.rename_workspace(id, &json!({"name":"新源稿","baseRevision":head["revision"]}), OWNER).unwrap();
    assert_eq!(renamed["kind"], "pattern");
    assert_eq!(store.list_workspace(true, OWNER).unwrap()["projects"][0]["name"], "新源稿");
    let opened = store.get_workspace(id, true, OWNER).unwrap();
    assert_eq!(opened["doc"], private);
    assert_eq!(opened["artwork"]["construction"]["pattern"]["name"], "新源稿");
    assert_eq!(opened["revision"], renamed["revision"]);
    assert_eq!(store.get(id, true).unwrap()["doc"], shared);
    assert_eq!(store.get(id, false).unwrap()["doc"], full["editor"]);
    assert_eq!(decode(&fs::read(&file).unwrap()).unwrap(), record);

    let other = store.rename(id, &json!({"name":"再次改名","baseRevision":renamed["revision"]})).unwrap();
    assert_eq!(other["kind"], "pattern");
    assert_eq!(store.list(true).unwrap()["projects"][0]["name"], "再次改名");
    assert_eq!(store.get(id, false).unwrap()["doc"], full["editor"]);
    assert_eq!(store.get(id, true).unwrap()["doc"], shared);
    assert_eq!(store.get_workspace(id, true, OWNER).unwrap()["workspaceDraftConflict"], true);
}

#[test]
fn pattern_title_survives_old_cache_cold_start_and_cp_saves() {
    let dir = tempfile::tempdir().unwrap();
    let storage = Storage::new(dir.path().to_owned(), false).unwrap();
    let store = ProjectStore::new(storage.clone());
    let full = artwork();
    let saved = store.save(&json!({"workspaceMode":"tess","artwork":full}), false).unwrap();
    let id = saved["id"].as_str().unwrap();
    let root = storage.paths().projects_dir;
    let cache_file = root.join(".zhezhi-project-list-cache.v1.json");
    let project_file = path(&root, id, false);
    let before = fs::read(&project_file).unwrap();
    let mut cache = SummaryCache::read(&cache_file);
    let item = cache.entries.get_mut(&format!("{id}.json")).unwrap().value.as_mut().unwrap();
    assert_eq!(item["name"], "旋纹源稿");
    assert_title(&store.list(true).unwrap());
    // The preceding release wrote a matching file stamp but only the CP title.
    *item = json!({"id":id,"name":"未命名作品","updated":saved["updated"],"segments":0,
                   "draft":false,"workspaceMode":"tess","thumbnail":item["thumbnail"]});
    cache.write(&cache_file);
    let restarted = ProjectStore::new(storage.clone());
    assert_title(&restarted.list(true).unwrap());
    assert_title(&restarted.list(false).unwrap());
    fs::remove_file(&cache_file).unwrap();
    assert_title(&restarted.list(false).unwrap());
    assert_title(&restarted.list_workspace(true, OWNER).unwrap());
    assert_eq!(fs::read(&project_file).unwrap(), before);
    assert_eq!(restarted.get(id, false).unwrap()["doc"], full["editor"]);

    let mut cp = full["editor"].clone();
    cp["name"] = json!("新折痕");
    restarted.save(&json!({"id":id,"doc":cp,"baseRevision":saved["revision"]}), false).unwrap();
    assert_title(&restarted.list(true).unwrap());
    assert_eq!(restarted.get(id, false).unwrap()["doc"], cp);
}

#[test]
fn legacy_tess_sim_and_invalid_pattern_use_the_cp_title() {
    let dir = tempfile::tempdir().unwrap();
    let storage = Storage::new(dir.path().to_owned(), false).unwrap();
    let store = ProjectStore::new(storage.clone());
    let mut legacy = artwork();
    legacy["construction"].as_object_mut().unwrap().remove("pattern");
    store.save(&json!({"workspaceMode":"tess","artwork":legacy}), false).unwrap();
    store.save(&json!({"workspaceMode":"sim","artwork":artwork()}), false).unwrap();
    let saved = store.save(&json!({"workspaceMode":"tess","artwork":artwork()}), false).unwrap();
    let file = path(&storage.paths().projects_dir, saved["id"].as_str().unwrap(), false);
    let mut record = decode(&fs::read(&file).unwrap()).unwrap();
    record["artwork"]["construction"]["pattern"]["points"] = json!("invalid");
    atomic(&file, &record).unwrap();
    for library in [true, false] {
        let list = store.list(library).unwrap();
        let entries = list["projects"].as_array().unwrap();
        assert_eq!(entries.len(), 3);
        for entry in entries {
            assert_eq!(entry["name"], "未命名作品");
            assert!(entry.get("kind").is_none());
        }
    }
}
