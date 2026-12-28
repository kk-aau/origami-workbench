//! Persistent identities from pattern/document.ts. Rules may be dormant while
//! the mesh changes. Check their encoding, never bind them by array position.
use super::{exact, HashSet, Value};

mod expressions;
pub(super) use expressions::variables;

pub(super) fn fields(value: &Value, required: &[&str], optional: &[&str]) -> bool {
    value.as_object().is_some_and(|map| {
        required.iter().all(|key| map.contains_key(*key))
            && map.keys().all(|key| required.contains(&key.as_str()) || optional.contains(&key.as_str()))
    })
}

pub(super) fn text(s: &str, limit: usize) -> bool {
    !s.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}').is_empty()
        && s.chars().count() <= limit
        && !s.chars().any(|c| c.is_control() || matches!(c, '\u{2028}' | '\u{2029}'))
}

fn reserved(s: &str) -> bool {
    matches!(s, "prototype" | "constructor" | "hasOwnProperty" | "isPrototypeOf"
        | "propertyIsEnumerable" | "toLocaleString" | "toString" | "valueOf" | "__proto__"
        | "__defineGetter__" | "__defineSetter__" | "__lookupGetter__" | "__lookupSetter__")
}

pub(super) fn identifier(s: &str) -> bool {
    text(s, 128) && !s.contains('@') && !reserved(s)
}

fn index(s: &str) -> Option<u64> {
    if s.is_empty() || s.len() > 16 || (s.starts_with('0') && s.len() != 1) || !s.bytes().all(|c| c.is_ascii_digit()) {
        return None;
    }
    s.parse().ok().filter(|n| *n <= 9_007_199_254_740_991)
}

pub(super) fn tile_key(key: &str) -> bool {
    let Some((id, suffix)) = key.split_once('@') else {return identifier(key)};
    if !identifier(id) {return false}
    let mut parts = suffix.split(':');
    match (parts.next(), parts.next(), parts.next(), parts.next()) {
        (Some("grid"), Some(a), Some(b), None) => index(a).is_some() && index(b).is_some(),
        (Some("spiral" | "radial"), Some(a), None, None) => index(a).is_some(),
        _ => false,
    }
}

pub(super) fn spiral_size(arms: u64, shift: u64, layers: u64, subdivide: bool) -> bool {
    if !(3..=24).contains(&arms) || shift > 21 || !(1..=3000).contains(&layers) {return false}
    let vertices = arms * (layers + shift + 2);
    let steps = if subdivide {2} else {1};
    vertices <= 3000 && vertices + arms * (layers * steps + 1) <= 6000
}

fn spiral_id(raw: &str, face: bool) -> Option<bool> {
    let mut parts = raw.splitn(3, ':');
    let arms = index(parts.next()?)?;
    let shift = index(parts.next()?)?;
    let target = parts.next()?;
    // Find the smallest valid source that could have produced this ID.
    let (arm, layers, subdivide) = if face {
        let mut cell = target.strip_prefix("spiral-")?.split('-');
        match (cell.next()?, cell.next(), cell.next(), cell.next()) {
            ("center", Some(n), None, None) => (0, index(n)?, false),
            ("cap", Some(a), Some(n), None) => (index(a)?, index(n)?, false),
            (n, Some(a), part @ (None | Some("inner" | "outer")), None) => (index(a)?, index(n)? + 1, part.is_some()),
            _ => return None,
        }
    } else {
        let (n, a) = target.split_once(':')?;
        (index(a)?, index(n)?.saturating_sub(shift + 1).max(1), false)
    };
    Some(arm < arms && spiral_size(arms, shift, layers, subdivide))
}

// JS Array.sort compares UTF-16 code units, including for non-BMP names.
fn ordered(a: &str, b: &str) -> bool {
    a.encode_utf16().cmp(b.encode_utf16()).is_lt()
}

fn weld(raw: &str) -> bool {
    if raw.encode_utf16().count() + 3 > 131072 {return false}
    let Ok(parts) = serde_json::from_str::<Vec<String>>(raw) else {return false};
    if !(2..=192).contains(&parts.len()) || !parts.windows(2).all(|p| ordered(&p[0], &p[1]))
        || !serde_json::to_string(&parts).is_ok_and(|s| s == raw) {return false}
    let mut instances = HashSet::new();
    let mut kind = None;
    for id in &parts {
        let Some((_, instance)) = id.split_once('@') else {return false};
        let next = instance.split(':').next();
        if !tile_key(id) || !instances.insert(instance) || (kind.is_some() && kind != next) {return false}
        kind = next;
    }
    true
}

fn design_id(id: &str, face: bool) -> bool {
    if let Some(raw) = id.strip_prefix("@s:") {return spiral_id(raw, face) == Some(true)}
    if let Some(raw) = id.strip_prefix("@w:") {return !face && weld(raw)}
    tile_key(id)
}

pub(super) fn layout_key(key: &str) -> bool {
    if matches!(key, "array" | "spiral" | "fold") {return true}
    let Some((kind, id)) = key.split_once(':') else {return false};
    match kind {
        "v" => expressions::name(id),
        "point" | "constraint" => identifier(id),
        "tile" => tile_key(id),
        "face" => design_id(id, true),
        "edge" | "band" => {
            let Ok(pair) = serde_json::from_str::<[String; 2]>(id) else {return false};
            ordered(&pair[0], &pair[1]) && pair.iter().all(|s| design_id(s, false))
                && serde_json::to_string(&pair).is_ok_and(|s| s == id)
        }
        _ => false,
    }
}

pub(super) fn design_nodes(design: &Value, scalar: impl Fn(&Value) -> bool) -> Option<usize> {
    if !fields(design, &["faces","edges","bands","over","handed"], &["anchor"])
        || !matches!(design["over"].as_str(), Some("horizontal" | "vertical"))
        || design["handed"].as_f64()?.abs() != 1.
        || design.get("anchor").is_some_and(|v| !v.as_str().is_some_and(|s| design_id(s, false))) {
        return None;
    }
    let faces = design["faces"].as_object().filter(|m| m.len() <= 4096)?;
    for (key, rule) in faces {
        if !design_id(key, true) || !fields(rule, &[], &["angle","scale"])
            || rule.as_object()?.is_empty() || !rule.as_object()?.values().all(&scalar) {return None}
    }
    let mut count = faces.len();
    for group in ["edges", "bands"] {
        let entries = design[group].as_array().filter(|v| v.len() <= 6000)?;
        count += entries.len();
        let mut seen = HashSet::new();
        for edge in entries {
            let a = edge["a"].as_str()?;
            let b = edge["b"].as_str()?;
            if !exact(edge, &["a","b","width"]) || a == b || !scalar(&edge["width"])
                || !design_id(a, false) || !design_id(b, false)
                || !seen.insert(if a < b {(a,b)} else {(b,a)}) {return None}
        }
    }
    Some(count)
}
