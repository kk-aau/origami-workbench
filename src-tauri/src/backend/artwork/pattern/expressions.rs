//! Mirrors expressions.ts at the draft boundary. Only parse syntax and
//! dependencies. Domain errors and unsolved geometry may still be edited.
use super::{fields, reserved, HashSet, Value};
use regex::Regex;
use std::{collections::HashMap, sync::LazyLock};

fn function(id: &str) -> Option<usize> {
    match id {
        "min" | "max" | "hypot" => Some(0), // one or more arguments
        "pow" | "atan2" => Some(2),
        "sin" | "cos" | "tan" | "asin" | "acos" | "atan" | "sqrt" | "abs"
        | "log" | "ln" | "exp" | "floor" | "ceil" | "round" => Some(1),
        _ => None,
    }
}

fn constant(id: &str) -> bool {
    matches!(id, "pi" | "PI" | "π" | "e")
}

pub(super) fn name(id: &str) -> bool {
    static IDENT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[\p{L}_][\p{L}_0-9]*$").unwrap());
    id.encode_utf16().count() <= 64 && IDENT.is_match(id) && !reserved(id)
        && !constant(id) && function(id).is_none()
        && !matches!(id, "eval" | "Function" | "this" | "globalThis" | "global" | "window"
            | "document" | "self" | "process" | "require" | "import" | "Infinity" | "NaN"
            | "undefined" | "null" | "true" | "false")
}

struct Formula<'a> {
    tokens: std::iter::Peekable<std::vec::IntoIter<&'a str>>,
    refs: HashSet<&'a str>,
}

impl<'a> Formula<'a> {
    fn expression(&mut self, min: u8, depth: u8) -> Option<()> {
        if depth > 64 {return None}
        let token = self.tokens.next()?;
        match token {
            "+" | "-" => self.expression(3, depth + 1)?,
            "(" => {
                self.expression(0, depth + 1)?;
                if self.tokens.next()? != ")" {return None}
            }
            t if t.starts_with('.') || t.as_bytes()[0].is_ascii_digit() => {
                if !t.parse::<f64>().ok()?.is_finite() {return None}
            }
            t if self.tokens.peek() == Some(&"(") => {
                let arity = function(t)?;
                self.tokens.next();
                let mut count = 0;
                loop {
                    self.expression(0, depth + 1)?;
                    count += 1;
                    match self.tokens.next()? {
                        "," => continue,
                        ")" => break,
                        _ => return None,
                    }
                }
                if arity != 0 && count != arity {return None}
            }
            t if constant(t) => (),
            t if name(t) => {self.refs.insert(t);}
            _ => return None,
        }
        loop {
            let (precedence, next) = match self.tokens.peek().copied() {
                Some("+" | "-") => (1, 2),
                Some("*" | "/") => (2, 3),
                Some("^") => (4, 4),
                _ => return Some(()),
            };
            if precedence < min {return Some(())}
            self.tokens.next();
            self.expression(next, depth + 1)?;
        }
    }
}

fn dependencies(value: &Value) -> Option<HashSet<&str>> {
    if value.is_number() {return Some(HashSet::new())}
    let text = value.as_str().filter(|s| s.encode_utf16().count() <= 1024)?;
    static TOKEN: LazyLock<Regex> = LazyLock::new(|| Regex::new(
        r"(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?|[\p{L}_][\p{L}_0-9]*|[+*/^(),-]"
    ).unwrap());
    let whitespace = |s: &str| s.chars().all(|c| (c.is_whitespace() && c != '\u{85}') || c == '\u{feff}');
    let mut end = 0;
    let mut tokens = Vec::new();
    for token in TOKEN.find_iter(text) {
        if !whitespace(&text[end..token.start()]) || tokens.len() == 512 {return None}
        tokens.push(token.as_str());
        end = token.end();
    }
    if !whitespace(&text[end..]) {return None}
    let mut formula = Formula {tokens: tokens.into_iter().peekable(), refs: HashSet::new()};
    formula.expression(0, 0)?;
    formula.tokens.next().is_none().then_some(formula.refs)
}

pub(in super::super) fn variables(raw: &Value) -> Option<impl Fn(&Value) -> bool + '_> {
    let mut pending = HashMap::new();
    for variable in raw.as_array().filter(|v| v.len() <= 256)? {
        let id = variable["name"].as_str().filter(|id| name(id))?;
        if !fields(variable, &["name","value"], &["min","max"])
            || ["min","max"].iter().any(|k| variable.get(*k).is_some_and(|v| !v.is_number()))
            || variable["min"].as_f64().zip(variable["max"].as_f64()).is_some_and(|(a,b)| a > b)
            || pending.insert(id, dependencies(&variable["value"])?).is_some() {return None}
    }
    let mut known = HashSet::new();
    while !pending.is_empty() {
        let previous = pending.len();
        pending.retain(|id, deps| {
            if !deps.is_subset(&known) {return true}
            known.insert(*id);
            false
        });
        if previous == pending.len() {return None} // cycle or undefined reference
    }
    Some(move |value: &Value| value.is_number() || dependencies(value).is_some_and(|refs| refs.is_subset(&known)))
}
