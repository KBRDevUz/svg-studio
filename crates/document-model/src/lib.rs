//! Native editable document contract; deliberately independent of Tauri and any renderer.
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Document {
    pub version: u32,
    pub id: String,
    pub name: String,
    pub boards: Vec<Artboard>,
    pub active_board: String,
    pub duration: f64,
    pub fps: f64,
    pub tracks: Vec<Track>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub markers: Option<Vec<Marker>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub work_area: Option<[f64; 2]>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub components: Option<Vec<ComponentDefinition>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub svg_script: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub repeat_count: Option<u32>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ComponentDefinition {
    pub id: String,
    pub name: String,
    pub variants: Vec<ComponentVariant>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ComponentVariant {
    pub id: String,
    pub name: String,
    pub width: f64,
    pub height: f64,
    pub objects: Vec<Object>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub constraints: Option<std::collections::HashMap<String, ComponentConstraint>>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct ComponentConstraint {
    pub horizontal: String,
    pub vertical: String,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ComponentLink {
    pub component_id: String,
    pub variant_id: String,
    pub instance_id: String,
    pub node_id: String,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub overrides: Vec<String>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Marker {
    pub id: String,
    pub time: f64,
    pub label: String,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Artboard {
    pub id: String,
    pub name: String,
    pub width: f64,
    pub height: f64,
    pub objects: Vec<Object>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub background: Option<String>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        rename = "backgroundOpacity"
    )]
    pub background_opacity: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none", rename = "pageName")]
    pub page_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none", rename = "pageId")]
    pub page_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none", rename = "pageX")]
    pub page_x: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none", rename = "pageY")]
    pub page_y: Option<f64>,
}
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Point {
    pub x: f64,
    pub y: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub in_x: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub in_y: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub out_x: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub out_y: Option<f64>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Stop {
    pub offset: f64,
    pub color: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub opacity: Option<f64>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct GradientGeometry {
    pub from: [f64; 2],
    pub to: [f64; 2],
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Paint {
    Solid {
        color: String,
    },
    Linear {
        stops: Vec<Stop>,
        angle: f64,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        geometry: Option<GradientGeometry>,
    },
    Radial {
        stops: Vec<Stop>,
        angle: f64,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        geometry: Option<GradientGeometry>,
    },
}
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Rect,
    Ellipse,
    Line,
    Polygon,
    Star,
    Path,
    Text,
    Image,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RasterLayerData {
    pub id: String,
    pub name: String,
    pub visible: bool,
    pub locked: bool,
    pub opacity: f64,
    pub blend: String,
    pub image_data: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub material_data: Option<String>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RasterStackData {
    pub version: u32,
    pub width: u32,
    pub height: u32,
    pub active_layer: String,
    pub layers: Vec<RasterLayerData>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AlphaMask {
    pub matrix: [f64; 6],
    pub width: f64,
    pub height: f64,
    pub opacity: f64,
    #[serde(flatten)]
    pub content: AlphaContent,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum AlphaContent {
    Path {
        path: String,
        fill: Paint,
        #[serde(rename = "evenOdd")]
        even_odd: bool,
    },
    Image {
        #[serde(rename = "imageData")]
        image_data: String,
    },
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TextPath {
    pub d: String,
    pub offset: f64,
    pub reverse: bool,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Object {
    pub id: String,
    pub name: String,
    pub kind: Kind,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub rotation: f64,
    pub opacity: f64,
    pub fill: Paint,
    pub stroke: String,
    pub stroke_width: f64,
    pub hidden: bool,
    pub locked: bool,
    pub radius: f64,
    pub points: Vec<Point>,
    pub closed: bool,
    pub d: String,
    pub text: String,
    pub font_size: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub regions: Option<Vec<Vec<Vec<[f64; 2]>>>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub clip_regions: Option<Vec<Vec<Vec<[f64; 2]>>>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alpha_masks: Option<Vec<AlphaMask>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group_path: Option<Vec<GroupRef>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub even_odd: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub brush: Option<BrushStroke>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_data: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub raster_stack: Option<RasterStackData>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub appearance: Option<Appearance>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub typography: Option<Typography>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text_runs: Option<Vec<TextRun>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text_path: Option<TextPath>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sketch_style: Option<SketchStyle>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub component: Option<ComponentLink>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Appearance {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fill_opacity: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stroke_opacity: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub blend: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cap: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub join: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dash: Option<Vec<f64>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shadow: Option<Shadow>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub blur: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color_effect: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub flip_x: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub flip_y: Option<bool>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Shadow {
    pub x: f64,
    pub y: f64,
    pub blur: f64,
    pub color: String,
    pub opacity: f64,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Typography {
    pub family: String,
    pub weight: f64,
    pub italic: bool,
    pub align: String,
    pub line_height: f64,
    pub letter_spacing: f64,
    pub underline: bool,
    pub strike: bool,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TextRun {
    pub start: usize,
    pub end: usize,
    pub family: String,
    pub font_size: f64,
    pub weight: f64,
    pub italic: bool,
    pub color: String,
    pub opacity: f64,
    pub letter_spacing: f64,
    pub underline: bool,
    pub strike: bool,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct SketchStyle {
    pub id: String,
    pub name: String,
}
fn opacity(v: f64) -> bool {
    (0.0..=1.0).contains(&v)
}
fn appearance_valid(a: &Appearance) -> bool {
    a.fill_opacity.is_none_or(opacity)
        && a.stroke_opacity.is_none_or(opacity)
        && a.blend.as_deref().is_none_or(|v| {
            [
                "normal",
                "multiply",
                "screen",
                "overlay",
                "darken",
                "lighten",
                "color-dodge",
                "color-burn",
                "hard-light",
                "soft-light",
                "difference",
                "exclusion",
                "hue",
                "saturation",
                "color",
                "luminosity",
            ]
            .contains(&v)
        })
        && a.cap
            .as_deref()
            .is_none_or(|v| ["butt", "round", "square"].contains(&v))
        && a.join
            .as_deref()
            .is_none_or(|v| ["miter", "round", "bevel"].contains(&v))
        && a.dash
            .as_ref()
            .is_none_or(|v| v.len() <= 16 && v.iter().all(|n| (0.0..=10000.0).contains(n)))
        && a.color_effect.as_deref().is_none_or(|v| ["grayscale","sepia","invert"].contains(&v))
        && a.blur.is_none_or(|v| (0.0..=500.0).contains(&v))
        && a.shadow.as_ref().is_none_or(|v| {
            v.x.abs() <= 10000.0
                && v.y.abs() <= 10000.0
                && (0.0..=500.0).contains(&v.blur)
                && color(&v.color)
                && v.color != "none"
                && opacity(v.opacity)
        })
}
fn typography_valid(t: &Typography) -> bool {
    !t.family.trim().is_empty()
        && t.family.len() <= 800
        && t.family
            .chars()
            .all(|c| c.is_alphanumeric() || " -.,_".contains(c))
        && (100.0..=900.0).contains(&t.weight)
        && ["left", "center", "right"].contains(&t.align.as_str())
        && (0.5..=5.0).contains(&t.line_height)
        && (-100.0..=100.0).contains(&t.letter_spacing)
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct BrushConfig {
    pub name: String,
    pub category: String,
    pub tip: String,
    pub size: f64,
    pub opacity: f64,
    pub spacing: f64,
    pub aspect: f64,
    pub angle: f64,
    pub scatter: f64,
    pub jitter: f64,
    pub density: u32,
    pub taper: f64,
    pub pressure: f64,
    pub smoothing: f64,
    pub grain: f64,
}
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq)]
pub struct BrushSample {
    pub x: f64,
    pub y: f64,
    pub pressure: f64,
    pub tilt: f64,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct BrushStroke {
    pub config: BrushConfig,
    pub samples: Vec<BrushSample>,
    pub seed: u32,
}
fn brush_valid(b: &BrushStroke) -> bool {
    let c = &b.config;
    !c.name.is_empty()
        && c.name.len() <= 320
        && c.category.len() <= 320
        && [
            "round", "oval", "square", "diamond", "triangle", "star", "bristle",
        ]
        .contains(&c.tip.as_str())
        && (1.0..=240.0).contains(&c.size)
        && (0.01..=1.0).contains(&c.opacity)
        && (0.05..=2.0).contains(&c.spacing)
        && (0.05..=1.0).contains(&c.aspect)
        && (-360.0..=360.0).contains(&c.angle)
        && (0.0..=3.0).contains(&c.scatter)
        && (0.0..=180.0).contains(&c.jitter)
        && (1..=12).contains(&c.density)
        && [c.taper, c.pressure, c.smoothing, c.grain]
            .iter()
            .all(|v| (0.0..=1.0).contains(v))
        && (1..=5000).contains(&b.samples.len())
        && b.samples.iter().all(|p| {
            valid_num(p.x)
                && valid_num(p.y)
                && (0.0..=1.0).contains(&p.pressure)
                && (-360.0..=360.0).contains(&p.tilt)
        })
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct GroupRef {
    pub id: String,
    pub name: String,
}
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Property {
    X,
    Y,
    W,
    H,
    Rotation,
    Opacity,
    StrokeWidth,
    Radius,
    FontSize,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Track {
    pub object_id: String,
    pub property: Property,
    pub keys: Vec<Keyframe>,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Keyframe {
    pub time: f64,
    pub value: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub easing: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bezier: Option<[f64; 4]>,
}

fn valid_num(n: f64) -> bool {
    n.is_finite() && n.abs() <= 1e7
}
fn raster_png_valid(data: &str, w: u32, h: u32) -> bool {
    let Some(body) = data.strip_prefix("data:image/png;base64,") else {
        return false;
    };
    if data.len() > 5_400_000 || body.len() < 32 || body.len() % 4 != 0 {
        return false;
    }
    let chars = body.as_bytes();
    let mut header = [0u8; 24];
    let index = |c: u8| -> Option<u8> {
        match c {
            b'A'..=b'Z' => Some(c - b'A'),
            b'a'..=b'z' => Some(c - b'a' + 26),
            b'0'..=b'9' => Some(c - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    };
    for i in 0..8 {
        let p = i * 4;
        let Some(a) = index(chars[p]) else {
            return false;
        };
        let Some(b) = index(chars[p + 1]) else {
            return false;
        };
        let Some(c) = index(chars[p + 2]) else {
            return false;
        };
        let Some(d) = index(chars[p + 3]) else {
            return false;
        };
        header[i * 3] = (a << 2) | (b >> 4);
        header[i * 3 + 1] = (b << 4) | (c >> 2);
        header[i * 3 + 2] = (c << 6) | d;
    }
    let padding = body.trim_end_matches('=');
    header[0..8] == [137, 80, 78, 71, 13, 10, 26, 10]
        && header[8..12] == [0, 0, 0, 13]
        && &header[12..16] == b"IHDR"
        && u32::from_be_bytes(header[16..20].try_into().unwrap()) == w
        && u32::from_be_bytes(header[20..24].try_into().unwrap()) == h
        && body.len() - padding.len() <= 2
        && padding.bytes().all(|c| index(c).is_some())
}
fn raster_stack_valid(r: &RasterStackData) -> bool {
    if r.version != 1
        || r.width < 1
        || r.width > 1536
        || r.height < 1
        || r.height > 1536
        || r.layers.is_empty()
        || r.layers.len() > 12
        || r.width as usize * r.height as usize * 6 * r.layers.len() > 72 * 1024 * 1024
    {
        return false;
    }
    let modes = [
        "normal",
        "multiply",
        "screen",
        "overlay",
        "darken",
        "lighten",
        "difference",
        "exclusion",
        "hard-light",
        "soft-light",
        "color-dodge",
        "color-burn",
    ];
    let mut ids = HashSet::new();
    let mut bytes = 0usize;
    for l in &r.layers {
        if l.id.is_empty()
            || l.id.encode_utf16().count() > 200
            || l.name.encode_utf16().count() > 200
            || !ids.insert(&l.id)
            || !opacity(l.opacity)
            || !modes.contains(&l.blend.as_str())
            || !raster_png_valid(&l.image_data, r.width, r.height)
            || l.material_data
                .as_ref()
                .is_some_and(|v| !raster_png_valid(v, r.width, r.height))
        {
            return false;
        }
        bytes += l.image_data.len() + l.material_data.as_ref().map_or(0, |v| v.len());
        if bytes > 12_000_000 {
            return false;
        }
    }
    ids.contains(&r.active_layer)
}
fn embedded_image_valid(data: &str) -> bool {
    data.len() <= 5_400_000
        && [
            "data:image/png;base64,",
            "data:image/jpeg;base64,",
            "data:image/webp;base64,",
            "data:image/gif;base64,",
        ]
        .iter()
        .any(|prefix| {
            data.strip_prefix(prefix).is_some_and(|body| {
                let text = body.trim_end_matches('=');
                !text.is_empty()
                    && body.len() - text.len() <= 2
                    && text
                        .bytes()
                        .all(|b| b.is_ascii_alphanumeric() || b == b'+' || b == b'/')
            })
        })
}
fn color(c: &str) -> bool {
    c == "none"
        || (matches!(c.len(), 4 | 7)
            && c.starts_with('#')
            && c[1..].bytes().all(|b| b.is_ascii_hexdigit()))
}
fn validate_paint(p: &Paint) -> bool {
    match p {
        Paint::Solid { color: c } => color(c),
        Paint::Linear {
            stops,
            angle,
            geometry,
        }
        | Paint::Radial {
            stops,
            angle,
            geometry,
        } => {
            valid_num(*angle)
                && geometry
                    .as_ref()
                    .is_none_or(|g| g.from.iter().chain(g.to.iter()).all(|v| v.abs() <= 100.0))
                && (2..=32).contains(&stops.len())
                && stops.iter().all(|s| {
                    (0.0..=1.0).contains(&s.offset)
                        && color(&s.color)
                        && s.color != "none"
                        && s.opacity.is_none_or(opacity)
                })
        }
    }
}
impl Document {
    pub fn from_json(raw: &str) -> Result<Self, String> {
        if raw.len() > 20_000_000 {
            return Err("Project exceeds size limit".into());
        }
        let d: Self = serde_json::from_str(raw).map_err(|e| e.to_string())?;
        d.validate()?;
        Ok(d)
    }
    pub fn validate(&self) -> Result<(), String> {
        if self.version != 1
            || !(1..=100).contains(&self.boards.len())
            || !(0.000001..=3600.0).contains(&self.duration)
            || !(1.0..=120.0).contains(&self.fps)
            || self.id.len() > 10_000
            || self.name.len() > 10_000
        {
            return Err("Unsupported document schema".into());
        }
        if self.repeat_count.is_some_and(|n| n > 65536) {
            return Err("Invalid animation repeat count".into());
        }
        if self.svg_script.as_ref().is_some_and(|s| s.chars().count() > 64000 || s.chars().any(|c| c < ' ' && !matches!(c, '\t' | '\n' | '\r'))) {
            return Err("Invalid SVG JavaScript".into());
        }
        if self.work_area.is_some_and(|[start, end]| {
            !start.is_finite() || !end.is_finite() || start < 0.0 || end <= start || end > self.duration
        }) {
            return Err("Invalid timeline work area".into());
        }
        let mut definitions = std::collections::HashMap::new();
        let mut total = 0;
        if let Some(components) = &self.components {
            if components.len() > 128 {
                return Err("Component limit exceeded".into());
            }
            for c in components {
                if c.id.len() > 200
                    || c.name.len() > 200
                    || c.variants.is_empty()
                    || c.variants.len() > 32
                    || definitions.contains_key(&c.id)
                {
                    return Err("Invalid component".into());
                }
                let mut variants = std::collections::HashMap::new();
                for v in &c.variants {
                    total += v.objects.len();
                    if total > 10000
                        || v.id.len() > 200
                        || v.name.len() > 200
                        || v.objects.is_empty()
                        || v.objects.len() > 512
                        || v.objects.iter().any(|s| s.component.is_some())
                        || variants.contains_key(&v.id)
                    {
                        return Err("Invalid component variant".into());
                    }
                    let master = Document {
                        version: 1,
                        id: "master".into(),
                        name: "Component".into(),
                        boards: vec![Artboard {
                            id: "component-validation-board".into(),
                            name: "Master".into(),
                            width: v.width,
                            height: v.height,
                            objects: v.objects.clone(),
                            background: None,
                            background_opacity: None,
                            page_name: None,
                            page_id: None,
                            page_x: None,
                            page_y: None,
                        }],
                        active_board: "component-validation-board".into(),
                        duration: 1.,
                        fps: 30.,
                        tracks: vec![],
                        markers: None,
                        work_area: None,
                        components: None,
                        svg_script: None,
                        repeat_count: None,
                    };
                    master.validate()?;
                    if let Some(constraints) = &v.constraints {
                        let modes = ["scale", "start", "end", "center", "stretch"];
                        if constraints.iter().any(|(id, c)| {
                            !v.objects.iter().any(|o| &o.id == id)
                                || !modes.contains(&c.horizontal.as_str())
                                || !modes.contains(&c.vertical.as_str())
                        }) {
                            return Err("Invalid component constraints".into());
                        }
                    }
                    variants.insert(
                        &v.id,
                        v.objects.iter().map(|o| &o.id).collect::<HashSet<_>>(),
                    );
                }
                definitions.insert(&c.id, variants);
            }
        }
        let mut instances = std::collections::HashMap::new();
        for b in &self.boards {
            for s in &b.objects {
                if let Some(c) = &s.component {
                    let keys = [
                        "name",
                        "x",
                        "y",
                        "w",
                        "h",
                        "rotation",
                        "opacity",
                        "fill",
                        "stroke",
                        "strokeWidth",
                        "hidden",
                        "locked",
                        "radius",
                        "points",
                        "closed",
                        "d",
                        "text",
                        "fontSize",
                        "regions",
                        "clipRegions",
                        "alphaMasks",
                        "evenOdd",
                        "brush",
                        "imageData",
                        "rasterStack",
                        "appearance",
                        "typography",
                        "textRuns",
                        "textPath",
                        "sketchStyle",
                    ];
                    if [&c.component_id, &c.variant_id, &c.instance_id, &c.node_id]
                        .iter()
                        .any(|v| v.len() > 200)
                        || ![c.x, c.y].iter().all(|v| v.is_finite() && v.abs() <= 1e7)
                        || !(1.0..=16384.0).contains(&c.w)
                        || !(1.0..=16384.0).contains(&c.h)
                        || c.overrides.iter().any(|v| !keys.contains(&v.as_str()))
                        || c.overrides.iter().collect::<HashSet<_>>().len() != c.overrides.len()
                        || !definitions
                            .get(&c.component_id)
                            .and_then(|v| v.get(&c.variant_id))
                            .is_some_and(|nodes| nodes.contains(&c.node_id))
                    {
                        return Err("Invalid component instance".into());
                    }
                    let signature = (&b.id, &c.component_id, &c.variant_id, c.x, c.y, c.w, c.h);
                    let entry = instances
                        .entry(&c.instance_id)
                        .or_insert_with(|| (signature, HashSet::new()));
                    if entry.0 != signature || !entry.1.insert(&c.node_id) {
                        return Err("Inconsistent component instance".into());
                    }
                }
            }
        }
        let mut ids = HashSet::new();
        let mut objects = HashSet::new();
        for board in &self.boards {
            if !ids.insert(&board.id)
                || board.id.len() > 10_000
                || board.name.len() > 10_000
                || !(1.0..=16384.0).contains(&board.width)
                || !(1.0..=16384.0).contains(&board.height)
                || board.objects.len() > 10_000
            {
                return Err("Invalid artboard".into());
            }
            if board
                .background
                .as_ref()
                .is_some_and(|c| !color(c) || c == "none")
                || board.background_opacity.is_some_and(|v| !opacity(v))
                || board.page_id.as_ref().is_some_and(|v| v.len() > 800)
                || board.page_name.as_ref().is_some_and(|v| v.len() > 800)
            {
                return Err("Invalid board metadata".into());
            }
            for s in &board.objects {
                if s.sketch_style
                    .as_ref()
                    .is_some_and(|s| s.id.len() > 200 || s.name.len() > 200)
                {
                    return Err("Invalid Sketch style reference".into());
                }
                if let Some(runs) = &s.text_runs {
                    let mut end = 0;
                    let text_len = s.text.encode_utf16().count();
                    if s.kind != Kind::Text || runs.len() > 256 {
                        return Err("Invalid text runs".into());
                    }
                    for r in runs {
                        let t = Typography {
                            family: r.family.clone(),
                            weight: r.weight,
                            italic: r.italic,
                            align: "left".into(),
                            line_height: 1.2,
                            letter_spacing: r.letter_spacing,
                            underline: r.underline,
                            strike: r.strike,
                        };
                        if r.start < end
                            || r.end <= r.start
                            || r.end > text_len
                            || !typography_valid(&t)
                            || !(1.0..=1000.0).contains(&r.font_size)
                            || !color(&r.color)
                            || !opacity(r.opacity)
                        {
                            return Err("Invalid text run".into());
                        }
                        end = r.end;
                    }
                }
                if s.appearance.as_ref().is_some_and(|a| !appearance_valid(a))
                    || s.typography.as_ref().is_some_and(|t| !typography_valid(t))
                {
                    return Err("Invalid appearance or typography".into());
                }
                if !ids.insert(&s.id)
                    || s.id.len() > 10_000
                    || s.name.len() > 10_000
                    || s.text.len() > 10_000
                    || s.d.len() > 200_000
                    || ![
                        s.x,
                        s.y,
                        s.w,
                        s.h,
                        s.rotation,
                        s.opacity,
                        s.radius,
                        s.stroke_width,
                        s.font_size,
                    ]
                    .iter()
                    .all(|n| valid_num(*n))
                    || s.w < 1.0
                    || s.h < 1.0
                    || s.radius < 0.0
                    || s.stroke_width < 0.0
                    || s.font_size < 1.0
                    || !(0.0..=1.0).contains(&s.opacity)
                    || !color(&s.stroke)
                    || !validate_paint(&s.fill)
                    || s.points.len() > 20_000
                    || s.points.iter().any(|p| {
                        !valid_num(p.x)
                            || !valid_num(p.y)
                            || [p.in_x, p.in_y, p.out_x, p.out_y]
                                .into_iter()
                                .flatten()
                                .any(|n| !valid_num(n))
                    })
                    || !s.d.chars().all(|c| {
                        c.is_ascii_digit()
                            || c.is_ascii_whitespace()
                            || "-+.eE,MmLlHhVvCcSsQqTtAaZz".contains(c)
                    })
                {
                    return Err("Invalid object".into());
                }
                if s.kind == Kind::Image {
                    let Some(data) = &s.image_data else {
                        return Err("Missing embedded image".into());
                    };
                    let valid = data.len() <= 5_400_000
                        && [
                            "data:image/png;base64,",
                            "data:image/jpeg;base64,",
                            "data:image/webp;base64,",
                            "data:image/gif;base64,",
                        ]
                        .iter()
                        .any(|prefix| {
                            data.strip_prefix(prefix).is_some_and(|body| {
                                !body.is_empty()
                                    && body.bytes().all(|b| {
                                        b.is_ascii_alphanumeric()
                                            || b == b'+'
                                            || b == b'/'
                                            || b == b'='
                                    })
                            })
                        });
                    if !valid {
                        return Err("Invalid embedded image".into());
                    }
                }
                if s.raster_stack
                    .as_ref()
                    .is_some_and(|r| s.kind != Kind::Image || !raster_stack_valid(r))
                {
                    return Err("Invalid raster layer stack".into());
                }
                if s.alpha_masks.as_ref().is_some_and(|masks| {
                    masks.len() > 4
                        || masks.iter().any(|m| {
                            let [a, b, c, d, _, _] = m.matrix;
                            !valid_num(m.width)
                                || m.width < 1.0
                                || !valid_num(m.height)
                                || m.height < 1.0
                                || !opacity(m.opacity)
                                || !m.matrix.iter().all(|v| valid_num(*v))
                                || (a * d - b * c).abs() <= 1e-14
                                || match &m.content {
                                    AlphaContent::Path { path, fill, .. } => {
                                        path.is_empty()
                                            || path.len() > 200000
                                            || !path.bytes().all(|b| {
                                                b.is_ascii_digit()
                                                    || b"+-.eE, MmLlHhVvCcSsQqTtAaZz\t\r\n"
                                                        .contains(&b)
                                            })
                                            || !validate_paint(fill)
                                    }
                                    AlphaContent::Image { image_data } => {
                                        !embedded_image_valid(image_data)
                                    }
                                }
                        })
                }) {
                    return Err("Invalid alpha mask".into());
                }
                if s.text_path.as_ref().is_some_and(|p| {
                    s.kind != Kind::Text
                        || p.d.is_empty()
                        || p.d.len() > 200000
                        || !opacity(p.offset)
                        || !p.d.bytes().all(|b| {
                            b.is_ascii_digit() || b"+-.eE, MmLlHhVvCcSsQqTtAaZz\t\r\n".contains(&b)
                        })
                }) {
                    return Err("Invalid text path".into());
                }
                if s.brush.as_ref().is_some_and(|b| !brush_valid(b)) {
                    return Err("Invalid brush stroke".into());
                }
                if let Some(groups) = &s.group_path {
                    let mut group_ids = HashSet::new();
                    if groups.len() > 16
                        || groups.iter().any(|g| {
                            g.id.len() > 200 || g.name.len() > 200 || !group_ids.insert(&g.id)
                        })
                    {
                        return Err("Invalid group path".into());
                    }
                }
                for regions in [&s.regions, &s.clip_regions].into_iter().flatten() {
                    let mut points = 0;
                    if regions.len() > 1000 {
                        return Err("Invalid compound region".into());
                    }
                    for polygon in regions {
                        if polygon.is_empty() || polygon.len() > 1000 {
                            return Err("Invalid compound polygon".into());
                        }
                        for ring in polygon {
                            points += ring.len();
                            if ring.len() < 4
                                || points > 20000
                                || ring.iter().any(|p| !valid_num(p[0]) || !valid_num(p[1]))
                            {
                                return Err("Invalid compound ring".into());
                            }
                        }
                    }
                }
                objects.insert(&s.id);
            }
        }
        if !self.boards.iter().any(|b| b.id == self.active_board) {
            return Err("Missing active artboard".into());
        }
        for track in &self.tracks {
            if !objects.contains(&track.object_id)
                || track.keys.len() > 10_000
                || track.keys.iter().any(|k| {
                    !valid_num(k.time)
                        || k.time < 0.0
                        || k.time > self.duration
                        || !valid_num(k.value)
                        || (track.property == Property::Opacity && !(0.0..=1.0).contains(&k.value))
                        || (matches!(
                            track.property,
                            Property::W | Property::H | Property::FontSize
                        ) && k.value < 1.0)
                        || (matches!(track.property, Property::Radius | Property::StrokeWidth)
                            && k.value < 0.0)
                        || k.easing.as_ref().is_some_and(|e| {
                            ![
                                "linear",
                                "ease-in",
                                "ease-out",
                                "ease-in-out",
                                "hold",
                                "hold-start",
                                "smooth",
                                "custom",
                            ]
                            .contains(&e.as_str())
                        })
                        || k.bezier
                            .as_ref()
                            .is_some_and(|v| v.iter().enumerate().any(|(i,n)| if i % 2 == 0 { !(0.0..=1.0).contains(n) } else { !(-1.0..=2.0).contains(n) }))
                })
            {
                return Err("Invalid track".into());
            }
        }
        if self.markers.as_ref().is_some_and(|ms| {
            ms.len() > 1000
                || ms.iter().any(|m| {
                    m.id.len() > 200
                        || m.label.len() > 800
                        || !(0.0..=self.duration).contains(&m.time)
                })
        }) {
            return Err("Invalid markers".into());
        }
        Ok(())
    }
    pub fn to_json(&self) -> Result<String, String> {
        self.validate()?;
        serde_json::to_string_pretty(self).map_err(|e| e.to_string())
    }
}
pub fn ease_value(t: f64, easing: &str, custom: Option<[f64; 4]>) -> f64 {
    let t = t.clamp(0.0, 1.0);
    if t == 0.0 || t == 1.0 || easing == "linear" {
        return t;
    }
    if easing == "hold" {
        return 0.0;
    }
    if easing == "hold-start" {
        return 1.0;
    }
    let [x1, y1, x2, y2] = match easing {
        "ease-in" => [0.42, 0.0, 1.0, 1.0],
        "ease-out" => [0.0, 0.0, 0.58, 1.0],
        "ease-in-out" => [0.42, 0.0, 0.58, 1.0],
        "custom" => custom.unwrap_or([0.25, 0.1, 0.25, 1.0]),
        _ => [0.25, 0.1, 0.25, 1.0],
    };
    let cubic = |u: f64, a: f64, b: f64| {
        3.0 * (1.0 - u).powi(2) * u * a + 3.0 * (1.0 - u) * u * u * b + u.powi(3)
    };
    let (mut lo, mut hi) = (0.0, 1.0);
    for _ in 0..24 {
        let mid = (lo + hi) / 2.0;
        if cubic(mid, x1, x2) < t {
            lo = mid
        } else {
            hi = mid
        }
    }
    cubic((lo + hi) / 2.0, y1, y2)
}
pub fn interpolate(keys: &[Keyframe], time: f64) -> Option<f64> {
    let mut sorted = keys.to_vec();
    sorted.sort_by(|a, b| a.time.total_cmp(&b.time));
    // Stable sorting and last-key-wins semantics match the frontend's compiled index.
    let mut unique: Vec<Keyframe> = Vec::with_capacity(sorted.len());
    for key in sorted {
        if let Some(last) = unique.last_mut() {
            if last.time == key.time {
                *last = key;
                continue;
            }
        }
        unique.push(key);
    }
    let first = unique.first()?;
    let last = unique.last()?;
    if !time.is_finite() || time <= first.time {
        return Some(first.value);
    }
    if time >= last.time {
        return Some(last.value);
    }
    let upper = unique.partition_point(|k| k.time <= time);
    let a = &unique[upper - 1];
    let b = &unique[upper];
    if a.time == b.time {
        Some(a.value)
    } else {
        Some(
            a.value
                + (b.value - a.value)
                    * ease_value(
                        ((time - a.time) / (b.time - a.time)).clamp(0.0, 1.0),
                        a.easing.as_deref().unwrap_or("linear"),
                        a.bezier,
                    ),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn interpolation() {
        let keys = [
            Keyframe {
                time: 2.0,
                value: 40.0,
                easing: None,
                bezier: None,
            },
            Keyframe {
                time: 0.0,
                value: 0.0,
                easing: None,
                bezier: None,
            },
        ];
        assert_eq!(interpolate(&keys, 1.0), Some(20.0));
        assert_eq!(interpolate(&keys, 3.0), Some(40.0));
    }
    #[test]
    fn duplicate_timestamps_and_hold_match_frontend() {
        let keys = [
            Keyframe { time: 1.0, value: 30.0, easing: None, bezier: None },
            Keyframe { time: 0.0, value: 10.0, easing: Some("hold".into()), bezier: None },
            Keyframe { time: 1.0, value: 40.0, easing: None, bezier: None },
        ];
        assert_eq!(interpolate(&keys, 0.999), Some(10.0));
        assert_eq!(interpolate(&keys, 1.0), Some(40.0));
        assert_eq!(interpolate(&keys, -1.0), Some(10.0));
    }
    #[test]
    fn overshoot_and_reverse_step_are_valid_motion_curves() {
        assert_eq!(ease_value(0.0, "hold-start", None), 0.0);
        assert_eq!(ease_value(0.001, "hold-start", None), 1.0);
        let curve = [0.1, 2.0, 0.4, 2.0];
        assert!(ease_value(0.5, "custom", Some(curve)) > 1.0);
        let reversed = [1.0 - curve[2], 1.0 - curve[3], 1.0 - curve[0], 1.0 - curve[1]];
        assert!((ease_value(0.25, "custom", Some(reversed)) - (1.0 - ease_value(0.75, "custom", Some(curve)))).abs() < 1e-6);
    }
    #[test]
    fn reject_untrusted_color() {
        assert!(!color("url(https://evil.example)"));
        assert!(color("#aabbcc"));
    }
    #[test]
    fn round_trip() {
        let source = r#"{"version":1,"id":"doc","name":"Fixture","boards":[{"id":"art","name":"Artboard","width":800,"height":600,"objects":[]}],"activeBoard":"art","duration":5,"fps":30,"tracks":[]}"#;
        let d = Document::from_json(source).unwrap();
        assert_eq!(d, Document::from_json(&d.to_json().unwrap()).unwrap());
        assert!(Document::from_json(&source.replace("\"version\":1", "\"version\":2")).is_err());
    }
    #[test]
    fn inert_svg_script_round_trip_and_bounds() {
        let source = r#"{"version":1,"id":"doc","name":"Fixture","boards":[{"id":"art","name":"Artboard","width":800,"height":600,"objects":[]}],"activeBoard":"art","duration":5,"fps":30,"tracks":[],"svgScript":"const x = 1;"}"#;
        let document = Document::from_json(source).unwrap();
        assert_eq!(document.svg_script.as_deref(), Some("const x = 1;"));
        assert_eq!(document, Document::from_json(&document.to_json().unwrap()).unwrap());
        let mut invalid = document.clone();
        invalid.svg_script = Some("x".repeat(64001));
        assert!(invalid.validate().is_err());
        let mut repeat = document.clone();
        repeat.repeat_count = Some(4);
        assert_eq!(repeat, Document::from_json(&repeat.to_json().unwrap()).unwrap());
        repeat.repeat_count = Some(65537);
        assert!(repeat.validate().is_err());
    }
    #[test]
    fn timeline_work_area_round_trip_and_bounds() {
        let source = r#"{"version":1,"id":"doc","name":"Fixture","boards":[{"id":"art","name":"Artboard","width":800,"height":600,"objects":[]}],"activeBoard":"art","duration":5,"fps":30,"tracks":[],"workArea":[0.125,2.5]}"#;
        let d = Document::from_json(source).unwrap();
        assert_eq!(d.work_area, Some([0.125, 2.5]));
        assert_eq!(d, Document::from_json(&d.to_json().unwrap()).unwrap());
        for invalid in ["[4,2.5]", "[-1,2.5]", "[0,6]", "[1,1]", "[1]"] {
            assert!(Document::from_json(&source.replace("[0.125,2.5]", invalid)).is_err());
        }
    }
    #[test]
    fn live_component_round_trip() {
        let mut value:serde_json::Value=serde_json::from_str(r##"{"version":1,"id":"doc","name":"Fixture","boards":[{"id":"b","name":"Board","width":400,"height":300,"objects":[{"id":"leaf","name":"Rect","kind":"rect","x":10,"y":20,"w":100,"h":50,"rotation":0,"opacity":1,"fill":{"kind":"solid","color":"#ff0000"},"stroke":"none","strokeWidth":0,"hidden":false,"locked":false,"radius":0,"points":[],"closed":false,"d":"","text":"","fontSize":20}]}],"activeBoard":"b","duration":5,"fps":30,"tracks":[]}"##).unwrap();
        let mut node = value["boards"][0]["objects"][0].clone();
        node["id"] = "node".into();
        value["components"] = serde_json::json!([{"id":"c","name":"Button","variants":[{"id":"v","name":"Default","width":120,"height":70,"objects":[node],"constraints":{"node":{"horizontal":"stretch","vertical":"start"}}}]}]);
        value["boards"][0]["objects"][0]["component"] = serde_json::json!({"componentId":"c","variantId":"v","instanceId":"i","nodeId":"node","x":0,"y":0,"w":120,"h":70,"overrides":["fill"]});
        let d = Document::from_json(&value.to_string()).unwrap();
        assert_eq!(d, Document::from_json(&d.to_json().unwrap()).unwrap());
        value["boards"][0]["objects"][0]["component"]["nodeId"] = "missing".into();
        assert!(Document::from_json(&value.to_string()).is_err());
    }
    #[test]
    fn raster_stack_round_trip_and_bounds() {
        let png="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+W9sAAAAAASUVORK5CYII=";
        let value = serde_json::json!({"version":1,"width":1,"height":1,"activeLayer":"wet","layers":[{"id":"wet","name":"Wet paint","visible":true,"locked":false,"opacity":0.75,"blend":"multiply","imageData":png,"materialData":png}]});
        let stack: RasterStackData = serde_json::from_value(value.clone()).unwrap();
        assert!(raster_stack_valid(&stack));
        assert_eq!(serde_json::to_value(&stack).unwrap(), value);
        let mut bad = stack.clone();
        bad.width = 2;
        assert!(!raster_stack_valid(&bad));
        let mut bad = stack.clone();
        bad.active_layer = "missing".into();
        assert!(!raster_stack_valid(&bad));
        let mut bad = stack.clone();
        bad.layers.push(bad.layers[0].clone());
        assert!(!raster_stack_valid(&bad));
    }
    #[test]
    fn alpha_and_text_path_native_validation() {
        let mut source:serde_json::Value=serde_json::from_str(r##"{"version":1,"id":"doc","name":"Fixture","boards":[{"id":"b","name":"Board","width":400,"height":300,"objects":[{"id":"t","name":"Text","kind":"text","x":0,"y":0,"w":200,"h":100,"rotation":0,"opacity":1,"fill":{"kind":"solid","color":"#ff0000"},"stroke":"none","strokeWidth":0,"hidden":false,"locked":false,"radius":0,"points":[],"closed":false,"d":"","text":"Hello","fontSize":20,"textPath":{"d":"M0 0 L1 1","offset":0.2,"reverse":false},"alphaMasks":[{"kind":"path","matrix":[1,0,0,1,0,0],"width":200,"height":100,"opacity":0.8,"path":"M0 0 L200 0 L200 100 Z","fill":{"kind":"solid","color":"#ffffff"},"evenOdd":false}]}]}],"activeBoard":"b","duration":5,"fps":30,"tracks":[]}"##).unwrap();
        let doc = Document::from_json(&source.to_string()).unwrap();
        assert_eq!(doc, Document::from_json(&doc.to_json().unwrap()).unwrap());
        source["boards"][0]["objects"][0]["alphaMasks"][0]["matrix"] =
            serde_json::json!([0, 0, 0, 0, 0, 0]);
        assert!(Document::from_json(&source.to_string()).is_err());
    }
    #[test]
    fn rich_ranges_and_clipping_round_trip() {
        let source:serde_json::Value=serde_json::from_str(r##"{"version":1,"id":"doc","name":"Fixture","boards":[{"id":"b","name":"Board","width":400,"height":300,"pageX":-40,"pageY":60,"objects":[{"id":"t","name":"Text","kind":"text","x":0,"y":0,"w":200,"h":100,"rotation":0,"opacity":1,"fill":{"kind":"solid","color":"#ff0000"},"stroke":"none","strokeWidth":0,"hidden":false,"locked":false,"radius":0,"points":[],"closed":false,"d":"","text":"Hi😀","fontSize":20,"clipRegions":[[[[0,0],[1,0],[1,1],[0,0]]]],"sketchStyle":{"id":"style","name":"Headline"},"textRuns":[{"start":2,"end":4,"family":"Helvetica","fontSize":24,"weight":700,"italic":false,"color":"#112233","opacity":1,"letterSpacing":0,"underline":false,"strike":false}]}]}],"activeBoard":"b","duration":5,"fps":30,"tracks":[]}"##).unwrap();
        let doc = Document::from_json(&source.to_string()).unwrap();
        assert_eq!(doc, Document::from_json(&doc.to_json().unwrap()).unwrap());
        let mut invalid = source;
        invalid["boards"][0]["objects"][0]["textRuns"][0]["end"] = serde_json::json!(5);
        assert!(Document::from_json(&invalid.to_string()).is_err());
    }
}

