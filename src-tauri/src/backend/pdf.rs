//! Convert one self-contained page. No files are written and SVG references
//! cannot read local files or fetch remote resources. Saving remains the native
//! export transaction's responsibility.
use super::ApiError;
use std::collections::HashMap;
use std::sync::{Arc, OnceLock};
use svg2pdf::usvg::{self, fontdb};

fn validate_svg(svg: &str) -> Result<roxmltree::Document<'_>, ApiError> {
    let xml = roxmltree::Document::parse(svg)
        .map_err(|_| ApiError::new(400, "PDF 页面不是有效的 SVG。"))?;
    if xml.root_element().tag_name().name() != "svg" {
        return Err(ApiError::new(400, "PDF 页面必须是 SVG。"));
    }
    for node in xml.descendants().filter(|n| n.is_element()) {
        if matches!(node.tag_name().name(), "script" | "foreignObject" | "style") {
            return Err(ApiError::new(400, "PDF 页面包含不支持的外部样式或交互内容。"));
        }
        for attr in node.attributes() {
            let value = attr.value().trim();
            if attr.name() == "href" && !value.starts_with('#')
                && !(node.tag_name().name() == "image"
                    && ["data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,"].iter().any(|prefix| value.starts_with(prefix)))
            {
                return Err(ApiError::new(400, "PDF 图片必须内嵌为 PNG、JPEG 或 WebP，不能引用外部文件。"));
            }
            // Generated paint/clip/mask references only refer to local IDs.
            if value.contains("url(") && value.split("url(").skip(1).any(|s| !s.starts_with('#')) {
                return Err(ApiError::new(400, "PDF 页面不能引用外部资源。"));
            }
        }
    }
    Ok(xml)
}

fn fonts() -> Arc<fontdb::Database> {
    static FONTS: OnceLock<Arc<fontdb::Database>> = OnceLock::new();
    FONTS.get_or_init(|| {
        let mut fonts = fontdb::Database::new();
        fonts.load_system_fonts();
        let family = ["Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Noto Sans SC", "Arial"]
            .into_iter().find(|name| fonts.query(&fontdb::Query { families: &[fontdb::Family::Name(name)], ..Default::default() }).is_some());
        if let Some(family) = family { fonts.set_sans_serif_family(family); }
        Arc::new(fonts)
    }).clone()
}

fn embedded_image(href: &str) -> Option<usvg::ImageKind> {
    let url = data_url::DataUrl::process(href).ok()?;
    let (bytes, _) = url.decode_to_vec().ok()?;
    let bytes = Arc::new(bytes);
    match url.mime_type().subtype.as_str() {
        "png" => Some(usvg::ImageKind::PNG(bytes)),
        "jpeg" => Some(usvg::ImageKind::JPEG(bytes)),
        "webp" => Some(usvg::ImageKind::WEBP(bytes)),
        _ => None,
    }
}

fn page_tree(xml: &roxmltree::Document<'_>, mut options: usvg::Options<'_>) -> Result<usvg::Tree, usvg::Error> {
    // A clipped face becomes a separate <use>. Let them refer to one in-memory
    // image so usvg never has to expand its base64 data for each face.
    const PREFIX: &str = "zhezhi-pdf-image:";
    let source = xml.input_text();
    let mut image_ids = HashMap::new();
    let mut images = Vec::new();
    let mut indexed_svg = String::new();
    let mut start = 0;
    for image in xml.descendants().filter(|node| node.has_tag_name("image")) {
        for attr in image.attributes().filter(|a| a.name() == "href" && a.value().trim().starts_with("data:")) {
            let id = image_ids.entry(attr.value()).or_insert_with(|| {
                images.push(embedded_image(attr.value()));
                images.len() - 1
            });
            // Use the XML parser's original byte range, including for xlink:href
            // or entity-escaped URLs. All other markup stays byte-for-byte intact.
            let range = attr.range_value();
            indexed_svg.push_str(&source[start..range.start]);
            indexed_svg.push_str(PREFIX);
            indexed_svg.push_str(&id.to_string());
            start = range.end;
        }
    }
    // These references are generated only after validating the whole original
    // page. An external path, URL or caller-supplied token can never resolve.
    options.image_href_resolver.resolve_string = Box::new(move |href, _| {
        let id = href.strip_prefix(PREFIX)?.parse::<usize>().ok()?;
        images.get(id)?.clone()
    });
    if start == 0 {
        usvg::Tree::from_xmltree(xml, &options)
    } else {
        indexed_svg.push_str(&source[start..]);
        usvg::Tree::from_str(&indexed_svg, &options)
    }
}

pub fn convert(svg: &str) -> Result<Vec<u8>, ApiError> {
    let xml = validate_svg(svg)?;
    let fontdb = fonts();
    if fontdb.is_empty() { return Err(ApiError::new(503, "未找到本机字体，无法完整导出 PDF 文字。")); }
    let options = usvg::Options { fontdb, font_family: "sans-serif".into(), ..Default::default() };
    let tree = page_tree(&xml, options)
        .map_err(|e| ApiError::new(400, format!("PDF 页面解析失败：{e}")))?;
    svg2pdf::to_pdf(&tree, svg2pdf::ConversionOptions::default(), svg2pdf::PageOptions { dpi: 72.0 })
        .map_err(|e| ApiError::new(422, format!("矢量 PDF 转换失败，未保存文件：{e}")))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_external_and_nested_active_content() {
        for content in [r#"<image href="file:///C:/private.png"/>"#, r#"<image href="https://example.com/a.png"/>"#,
            r#"<image href="zhezhi-pdf-image:0"/>"#,
            r#"<image xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="&#122;hezhi-pdf-image:0"/>"#,
            r#"<image href="data:image/svg+xml;base64,PHN2Zy8+"/>"#, "<script/>", "<style>text {fill:red}</style>",
            r#"<path fill="url(file:///private.svg)"/>"#] {
            assert!(validate_svg(&format!(r#"<svg xmlns="http://www.w3.org/2000/svg">{content}</svg>"#)).is_err());
        }
        assert!(validate_svg(r##"<svg xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="clip"/></defs><g clip-path="url(#clip)"><path d="M0 0L1 1"/></g></svg>"##).is_ok());
    }
    #[test]
    fn exports_vector_paths_and_embedded_searchable_chinese() {
        let pdf = convert(r##"<svg xmlns="http://www.w3.org/2000/svg" width="595" height="842"><path d="M10 10L80 70" stroke="#123456"/><text x="20" y="120" font-family="Microsoft YaHei,Noto Sans CJK SC,sans-serif" font-size="16">折纸工坊 PDF</text></svg>"##).unwrap();
        let text = String::from_utf8_lossy(&pdf);
        assert!(text.starts_with("%PDF-"));
        assert!(text.contains("/ToUnicode"), "text must remain searchable");
        assert!(text.contains("/FontFile"), "used fonts must be embedded");
        assert!(!text.contains("/Subtype /Image"), "a vector-only page must not be rasterized");
    }
    #[test]
    fn retains_webp_artwork_in_pdf() {
        let pdf = convert(r#"<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><image width="100" height="100" href="data:image/webp;base64,UklGRkQAAABXRUJQVlA4IDgAAAAQAwCdASoRAAsAPm0skkWkIqGYBABABsSgB2APwAAVOoAA/tDK//+YJX5Bu1D//5Z8/hs6MAAAAA=="/></svg>"#).unwrap();
        assert!(String::from_utf8_lossy(&pdf).contains("/Subtype /Image"));
    }

    #[test]
    fn repeated_textures_share_images_and_keep_separate_alpha_masks() {
        let red = "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP8z8DQwMDAwAAACooBge1WxT4AAAAASUVORK5CYII=";
        let blue = "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGNkYPhfwcDAwAAACGQBeaxHFsMAAAAASUVORK5CYII=";
        let red_alias = red.replacen('i', "%69", 1);
        let svg = format!(r##"<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="100" height="100">
            <defs>
                <image id="r" width="50" height="25" href="data:image/png;base64,{red}"/>
                <pattern id="p" patternUnits="userSpaceOnUse" width="50" height="25"><use href="#r"/></pattern>
            </defs>
            <use href="#r"/><use href="#r" x="50"/>
            <rect y="25" width="100" height="25" fill="url(#p)"/>
            <image y="50" width="50" height="25" xlink:href='data:image/pn&#103;;base64,{blue}'/>
            <image x="50" y="50" width="50" height="25" href="data:image/png;base64,{red_alias}"/>
        </svg>"##);
        let bytes = convert(&svg).unwrap();
        let pdf = String::from_utf8_lossy(&bytes);
        assert_eq!(pdf.matches("/Subtype /Image").count(), 4);
        assert_eq!(pdf.matches("/SMask ").count(), 2);
    }
}
