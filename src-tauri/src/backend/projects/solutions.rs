//! An immutable pattern source, mother mesh and CP. The optional front view
//! is thumbnail geometry only. No worker results or certificates are restored.
use super::{conflict, timestamp, valid_id, validate_doc, ApiError, ProjectStore};
use super::super::{artwork::validate_pattern, storage::{atomic_bytes, digest, intent_lock, IntentLock}};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{collections::HashSet, fs, io::{ErrorKind, Read, Write}, path::{Path, PathBuf}};

#[cfg(test)]
pub(crate) mod tests;

pub(crate) const MAX_BYTES: usize = 32 * 1024 * 1024;
const RECORD_BYTES: usize = MAX_BYTES + 512;
const SUFFIX: &str = ".solution.json";

fn invalid() -> ApiError { ApiError::new(400, "镶嵌方案格式无效，原文件已保留。") }
fn changed() -> ApiError {
    conflict("pattern_solution_conflict", "方案已在其他窗口更新或编号冲突，请刷新方案库。")
}
fn missing() -> ApiError { ApiError::new(404, "找不到此镶嵌方案，请刷新方案库。") }

pub(crate) fn file_id(name: &str) -> Option<&str> {
    name.strip_suffix(SUFFIX).filter(|id| valid_id(id))
}

pub(crate) fn lock(root: &Path) -> Result<IntentLock, ApiError> {
    intent_lock(root, ".pattern-solutions.lock.", "其他窗口正在保存或迁移镶嵌方案，请稍后重试。")
}

// Only use a real child directory, including during projectsDir migration.
pub(crate) fn directory(root: &Path, create: bool) -> Result<Option<PathBuf>, ApiError> {
    let dir = root.join("pattern-solutions");
    if create {
        if let Err(e) = fs::create_dir(&dir) {
            if e.kind() != ErrorKind::AlreadyExists { return Err(e.into()) }
        }
    }
    match fs::symlink_metadata(&dir) {
        Err(e) if !create && e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.into()),
        Ok(m) if m.is_dir() && fs::canonicalize(&dir)? == fs::canonicalize(root)?.join("pattern-solutions") => Ok(Some(dir)),
        _ => Err(ApiError::new(400, "镶嵌方案库目录无效，未更改任何方案。")),
    }
}

fn exact(value: &Value, keys: &[&str]) -> bool {
    value.as_object().is_some_and(|m| m.len() == keys.len() && keys.iter().all(|key| m.contains_key(*key)))
}

fn point(value: &Value) -> bool {
    value.as_array().is_some_and(|xy| xy.len() == 2 && xy.iter().all(|n| n.as_f64().is_some_and(f64::is_finite)))
}

fn validate_item(item: &Value) -> Result<&str, ApiError> {
    let id = item["id"].as_str().filter(|id| valid_id(id)).ok_or_else(invalid)?;
    if !exact(item, &["format","version","id","name","source","cp","mesh","front"])
        || item["format"] != "zhezhi-pattern-solution" || item["version"] != 1
        || !item["name"].as_str().is_some_and(|s| !s.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}').is_empty() && s.chars().count() <= 100
            && !s.chars().any(|c| c.is_control() || matches!(c, '\u{2028}' | '\u{2029}'))) {
        return Err(invalid());
    }
    validate_pattern(&item["source"])?;
    let cp = &item["cp"];
    if !exact(cp, &["schemaVersion","name","paper","segments"]) || cp["schemaVersion"] != 2
        || !exact(&cp["paper"], &["width","height"]) { return Err(invalid()) }
    let segments = cp["segments"].as_array().filter(|v| (1..=6000).contains(&v.len())).ok_or_else(invalid)?;
    validate_doc(cp)?;
    let mut crease = false;
    let mut boundary = false;
    for edge in segments {
        if !exact(edge, &["id","a","b","assignment","angle"]) { return Err(invalid()) }
        match edge["assignment"].as_str() {
            Some("M" | "V") => crease = true,
            Some("B") => boundary = true,
            Some("F") => (),
            _ => return Err(invalid()),
        }
    }
    if !crease || !boundary { return Err(invalid()) }
    let mesh = &item["mesh"];
    if !exact(mesh, &["vertices","faces"]) { return Err(invalid()) }
    let vertices = mesh["vertices"].as_array().filter(|v| (3..=3000).contains(&v.len())).ok_or_else(invalid)?;
    if !vertices.iter().all(point) { return Err(invalid()) }
    for face in mesh["faces"].as_array().filter(|f| (1..=6000).contains(&f.len())).ok_or_else(invalid)? {
        let ring = face.as_array().filter(|v| (3..=24).contains(&v.len())).ok_or_else(invalid)?;
        let mut seen = HashSet::new();
        for index in ring {
            let i = index.as_u64().filter(|i| *i < vertices.len() as u64).ok_or_else(invalid)?;
            if !seen.insert(i) { return Err(invalid()) }
        }
    }
    // Empty means a CP-only snapshot. It never implies verified paper.
    for line in item["front"].as_array().filter(|v| v.len() <= 200_000).ok_or_else(invalid)? {
        if !line.as_array().is_some_and(|s| s.len() == 2 && s.iter().all(point)) { return Err(invalid()) }
    }
    Ok(id)
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Record {
    item: Value,
    updated: String,
    archived: bool,
    generation: u64,
    revision: String,
}

impl Record {
    fn checksum(&self) -> Result<String, ApiError> {
        Ok(digest(&serde_json::to_vec(&(&self.item, &self.updated, self.archived, self.generation))?))
    }

    fn summary(&self) -> Result<Value, ApiError> {
        let mesh = &self.item["mesh"];
        let mesh_key = digest(&serde_json::to_vec(&(&mesh["vertices"], &mesh["faces"]))?);
        Ok(json!({
            "id":self.item["id"],"name":self.item["name"],"method":self.item["source"]["fold"]["method"],
            "updated":self.updated,"archived":self.archived,"revision":self.revision,"meshKey":mesh_key,
            "faces":mesh["faces"].as_array().unwrap().len(),
            "segments":self.item["cp"]["segments"].as_array().unwrap().len()
        }))
    }

    fn read(file: &Path, id: &str) -> Result<Option<Self>, ApiError> {
        let metadata = match fs::symlink_metadata(file) {
            Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
            other => other?,
        };
        if !metadata.is_file() || metadata.len() > RECORD_BYTES as u64 { return Err(invalid()) }
        let mut bytes = Vec::with_capacity(metadata.len() as usize);
        fs::File::open(file)?.take(RECORD_BYTES as u64 + 1).read_to_end(&mut bytes)?;
        if bytes.len() > RECORD_BYTES { return Err(invalid()) }
        let record: Record = serde_json::from_slice(&bytes).map_err(|_| invalid())?;
        drop(bytes);
        if validate_item(&record.item)? != id || chrono::DateTime::parse_from_rfc3339(&record.updated).is_err()
            || record.revision != record.checksum()? { return Err(invalid()) }
        Ok(Some(record))
    }

    fn commit(mut self, file: &Path, id: &str) -> Result<Value, ApiError> {
        self.updated = timestamp();
        self.revision = self.checksum()?;
        let bytes = serde_json::to_vec(&self)?;
        if bytes.len() > RECORD_BYTES { return Err(ApiError::new(413, "镶嵌方案超过 32 MiB。")) }
        if self.generation == 0 {
            // A new solution must never replace an existing file, even if an
            // external copy appeared after the initial existence check.
            let mut temp = tempfile::NamedTempFile::new_in(file.parent().unwrap())?;
            temp.write_all(&bytes)?;
            temp.as_file().sync_all()?;
            temp.persist_noclobber(file).map_err(|e| {
                if e.error.kind() == ErrorKind::AlreadyExists { changed() } else { e.error.into() }
            })?;
        } else {
            atomic_bytes(file, &bytes)?;
        }
        drop(bytes);
        drop(self.item);
        let saved = Self::read(file, id)?.filter(|r| r.revision == self.revision)
            .ok_or_else(||ApiError::new(503, "镶嵌方案回读校验失败，请刷新方案库。"))?;
        saved.summary()
    }
}

impl ProjectStore {
    pub fn list_solutions(&self) -> Result<Value, ApiError> {
        let paths = self.storage.snapshot_paths("projectsDir")?;
        let mut items = Vec::new();
        let mut invalid = 0;
        if let Some(dir) = directory(&paths.projects_dir, false)? {
            for entry in fs::read_dir(dir)? {
                let entry = entry?;
                let name = entry.file_name();
                let Some(id) = name.to_str().and_then(file_id) else { continue };
                match Record::read(&entry.path(), id) {
                    Ok(Some(record)) => items.push(record.summary()?),
                    Ok(None) => (),
                    Err(_) => invalid += 1,
                }
            }
        }
        self.storage.check_snapshot_paths("projectsDir", &paths)?;
        items.sort_by(|a,b| b["updated"].as_str().cmp(&a["updated"].as_str())
            .then_with(||a["id"].as_str().cmp(&b["id"].as_str())));
        Ok(json!({"items":items,"invalid":invalid}))
    }

    pub fn get_solution(&self, id: &str, revision: Option<&str>) -> Result<Value, ApiError> {
        if !valid_id(id) { return Err(invalid()) }
        let paths = self.storage.snapshot_paths("projectsDir")?;
        let dir = directory(&paths.projects_dir, false)?.ok_or_else(missing)?;
        let record = Record::read(&dir.join(format!("{id}{SUFFIX}")), id)?.ok_or_else(missing)?;
        self.storage.check_snapshot_paths("projectsDir", &paths)?;
        if revision.is_some_and(|v| v != record.revision) { return Err(changed()) }
        let mut response = json!({"summary":record.summary()?});
        response["item"] = record.item;
        Ok(response)
    }

    fn write_solution(&self, id: &str, create: bool,
        work: impl FnOnce(&Path, Option<Record>) -> Result<Value, ApiError>) -> Result<Value, ApiError> {
        self.storage.with_write(|paths| {
            let _guard = lock(&paths.projects_dir)?;
            self.storage.assert_writable("projectsDir")?;
            if self.storage.paths().projects_dir != paths.projects_dir { return Err(changed()) }
            let dir = directory(&paths.projects_dir, create)?.ok_or_else(missing)?;
            let file = dir.join(format!("{id}{SUFFIX}"));
            let existing = Record::read(&file, id)?;
            work(&file, existing)
        })
    }

    pub fn save_solution(&self, item: Value) -> Result<Value, ApiError> {
        let id = validate_item(&item)?.to_owned();
        self.write_solution(&id, true, |file, existing| {
            if let Some(record) = existing {
                if record.item != item { return Err(changed()) }
                return record.summary();
            }
            Record {item, updated:String::new(), archived:false, generation:0, revision:String::new()}.commit(file, &id)
        })
    }

    pub fn archive_solution(&self, id: &str, input: &Value) -> Result<Value, ApiError> {
        if !valid_id(id) || !exact(input, &["revision","archived"]) { return Err(invalid()) }
        let archived = input["archived"].as_bool().ok_or_else(invalid)?;
        let expected = input["revision"].as_str().filter(|s| s.len() == 64 &&
            s.bytes().all(|c| c.is_ascii_digit() || (b'a'..=b'f').contains(&c))).ok_or_else(invalid)?;
        self.write_solution(id, false, |file, existing| {
            let mut record = existing.ok_or_else(missing)?;
            if record.revision != expected { return Err(changed()) }
            if record.archived == archived { return record.summary() }
            record.archived = archived;
            record.generation = record.generation.checked_add(1).ok_or_else(invalid)?;
            record.commit(file, id)
        })
    }
}
