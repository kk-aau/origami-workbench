use serde_json::Value;
use std::fmt::Write;

const COLUMNS: usize = 112;
const ROWS: usize = 77;
const CELL: f64 = 320.0 / COLUMNS as f64;

/// Same screen-space aggregation as projectThumbnail.mjs in the browser.
/// The input has already passed thumbnail's finite coordinate and assignment checks.
pub(super) fn draw(svg: &mut String, segments: &[&Value], min: [f64; 2], scale: f64, offset: [f64; 2]) -> Option<[f64; 2]> {
    let mut cells = vec![[0.0_f64; 4]; COLUMNS * ROWS];
    let mut short = 0;
    let mut nearest = f64::INFINITY;
    let mut focus = [0.0; 2];
    for s in segments {
        let a = &s["a"];
        let b = &s["b"];
        let x = a[0].as_f64().unwrap();
        let y = a[1].as_f64().unwrap();
        let ax = ((x - min[0]) * scale + offset[0]) / CELL;
        let ay = ((y - min[1]) * scale + offset[1]) / CELL;
        let dx = (b[0].as_f64().unwrap() - x) * scale / CELL;
        let dy = (b[1].as_f64().unwrap() - y) * scale / CELL;
        let steps = ((dx.abs().max(dy.abs()) * 2.0).ceil() as usize).max(1);
        let assignment = s["assignment"].as_str().unwrap();
        let weight = (dx * dx + dy * dy).sqrt() / steps as f64 * if assignment == "B" { 2.0 } else { 1.0 };
        if weight == 0.0 { continue; }
        if dx.abs().max(dy.abs()) < 1.0 {
            short += 1;
            let distance = (ax - COLUMNS as f64 / 2.0).powi(2) + (ay - ROWS as f64 / 2.0).powi(2);
            if distance < nearest {
                nearest = distance;
                focus = [x, y];
            }
        }
        let custom = s["displayColor"].as_str().and_then(|v| v.strip_prefix('#'))
            .filter(|hex| hex.len() == 6 && hex.bytes().all(|c| c.is_ascii_hexdigit()))
            .and_then(|hex| u32::from_str_radix(hex, 16).ok());
        let color = custom.unwrap_or(match assignment {
            "B" => 0x58615e, "M" => 0xbd5147, "V" => 0x477caa,
            "A" => 0xa3a9a5, "F" => 0x9b7943, _ => 0x8c9290,
        });
        let r = (color >> 16) as f64 * weight;
        let g = ((color >> 8) & 255) as f64 * weight;
        let b = (color & 255) as f64 * weight;
        for step in 0..steps {
            let t = (step as f64 + 0.5) / steps as f64;
            let col = (ax + t * dx).floor() as usize;
            let row = (ay + t * dy).floor() as usize;
            let cell = &mut cells[row * COLUMNS + col];
            cell[0] += weight;
            cell[1] += r;
            cell[2] += g;
            cell[3] += b;
        }
    }

    let mut occupied: Vec<_> = cells.iter().map(|c| c[0]).filter(|&ink| ink > 0.0).collect();
    if occupied.is_empty() { return None; }
    occupied.sort_unstable_by(f64::total_cmp);
    let low = occupied[occupied.len() * 8 / 100];
    let high = occupied[occupied.len() * 92 / 100];
    let range = (high - low).max(high * 0.15);
    let pixels: Vec<_> = cells.iter().map(|&[ink, r, g, b]| {
        if ink == 0.0 { return None; }
        let opacity = 0.23 + 0.77 * ((ink - low) / range).clamp(0.0, 1.0);
        let channel = |sum: f64| ((255.0 + (sum / ink - 255.0) * opacity) / 255.0 * 7.0).round() as usize;
        Some((channel(r) << 6) | (channel(g) << 3) | channel(b))
    }).collect();
    let mut paths = vec![String::new(); 512];
    for (row, pixels) in pixels.chunks_exact(COLUMNS).enumerate() {
        let mut col = 0;
        while col < COLUMNS {
            let start = col;
            let color = pixels[start];
            col += 1;
            while col < COLUMNS && color == pixels[col] { col += 1; }
            if let Some(key) = color {
                write!(paths[key], "M{start} {row}h{}", col - start).unwrap();
            }
        }
    }
    write!(svg, "<g data-density-grid=\"112x77\" transform=\"scale({CELL}) translate(0 .5)\" shape-rendering=\"crispEdges\" fill=\"none\">").unwrap();
    let channel = |v: usize| ((v & 7) * 255 + 3) / 7;
    for (key, path) in paths.iter().enumerate().filter(|(_, p)| !p.is_empty()) {
        write!(svg, "<path stroke=\"#{:02x}{:02x}{:02x}\" d=\"{path}\"/>", channel(key >> 6), channel(key >> 3), channel(key)).unwrap();
    }
    svg.push_str("</g>");
    (short as f64 > segments.len() as f64 * 0.9).then_some(focus)
}

pub(super) fn add_detail(svg: &mut String, overview_start: usize, segments: &[&Value], focus: [f64; 2], min: [f64; 2], size: [f64; 2], scale: f64, offset: [f64; 2]) {
    let span = (size[0] * size[1] * 120.0 / segments.len() as f64).sqrt();
    let left = focus[0] - span / 2.0;
    let top = focus[1] - span / 2.0;
    let mut selected = Vec::with_capacity(160);
    let mut seen = 0;
    let mut state = 917u32;
    for &s in segments {
        let a = &s["a"];
        let b = &s["b"];
        let ax = a[0].as_f64().unwrap();
        let ay = a[1].as_f64().unwrap();
        let bx = b[0].as_f64().unwrap();
        let by = b[1].as_f64().unwrap();
        if ax.max(bx) < left || ax.min(bx) > left + span || ay.max(by) < top || ay.min(by) > top + span { continue; }
        seen += 1;
        if selected.len() < 160 {
            selected.push(s);
        } else {
            // Deterministic, bounded reservoir if many edges occupy the same crop.
            state = state.wrapping_mul(1664525).wrapping_add(1013904223);
            let index = (state as f64 / 4294967296.0 * seen as f64) as usize;
            if index < 160 { selected[index] = s; }
        }
    }
    let n = |v: f64| (v*100.0).round()/100.0;
    let marker = (span * scale).max(4.0);
    let cx = offset[0] + (focus[0] - min[0]) * scale;
    let cy = offset[1] + (focus[1] - min[1]) * scale;
    let overview = svg.split_off(overview_start);
    write!(svg, "<svg x=\"7\" y=\"22\" width=\"146\" height=\"158\" viewBox=\"{} {} {} {}\">{overview}<rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"none\" stroke=\"#204c44\" stroke-width=\"1.6\"/></svg>",
        n(offset[0]-4.0),n(offset[1]-4.0),n(size[0]*scale+8.0),n(size[1]*scale+8.0),n(cx-marker/2.0),n(cy-marker/2.0),n(marker),n(marker)).unwrap();
    svg.push_str("<rect x=\"161\" y=\"26\" width=\"150\" height=\"150\" fill=\"#fff\" stroke=\"#c4cfca\"/><svg data-cp-detail=\"true\" x=\"162\" y=\"27\" width=\"148\" height=\"148\" viewBox=\"0 0 148 148\" overflow=\"hidden\">");
    for s in selected {
        let assignment = s["assignment"].as_str().unwrap();
        let color = super::thumbnail_color(&s["displayColor"], assignment);
        let x = |v: &Value| n((v.as_f64().unwrap()-left)/span*148.0);
        let y = |v: &Value| n((v.as_f64().unwrap()-top)/span*148.0);
        let dash = if assignment == "V" { " stroke-dasharray=\"4 2\"" } else { "" };
        write!(svg,"<path d=\"M{} {}L{} {}\" fill=\"none\" stroke=\"{color}\"{dash}/>",x(&s["a"][0]),y(&s["a"][1]),x(&s["b"][0]),y(&s["b"][1])).unwrap();
    }
    svg.push_str("</svg><g font-family=\"sans-serif\" font-size=\"12\" text-anchor=\"middle\" fill=\"#58615e\"><text x=\"80\" y=\"198\">全图</text><text x=\"236\" y=\"198\">局部放大</text></g>");
}
