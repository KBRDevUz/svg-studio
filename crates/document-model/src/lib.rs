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
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Paint {
    Solid { color: String },
    Linear { stops: Vec<Stop>, angle: f64 },
    Radial { stops: Vec<Stop>, angle: f64 },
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
    pub group_path: Option<Vec<GroupRef>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub even_odd: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub brush: Option<BrushStroke>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_data: Option<String>,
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
fn color(c: &str) -> bool {
    c == "none"
        || (matches!(c.len(), 4 | 7)
            && c.starts_with('#')
            && c[1..].bytes().all(|b| b.is_ascii_hexdigit()))
}
fn validate_paint(p: &Paint) -> bool {
    match p {
        Paint::Solid { color: c } => color(c),
        Paint::Linear { stops, angle } | Paint::Radial { stops, angle } => {
            valid_num(*angle)
                && (2..=32).contains(&stops.len())
                && stops.iter().all(|s| {
                    (0.0..=1.0).contains(&s.offset) && color(&s.color) && s.color != "none"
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
            for s in &board.objects {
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
                if let Some(regions) = &s.regions {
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
                                "smooth",
                                "custom",
                            ]
                            .contains(&e.as_str())
                        })
                        || k.bezier
                            .as_ref()
                            .is_some_and(|v| v.iter().any(|n| !(0.0..=1.0).contains(n)))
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
    let a = sorted
        .iter()
        .rfind(|k| k.time <= time)
        .or_else(|| sorted.first())?;
    let b = sorted
        .iter()
        .find(|k| k.time >= time)
        .or_else(|| sorted.last())?;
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
}
