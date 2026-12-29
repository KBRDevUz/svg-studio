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
}
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Property {
    X,
    Y,
    Rotation,
    Opacity,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Track {
    pub object_id: String,
    pub property: Property,
    pub keys: Vec<Keyframe>,
}
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq)]
pub struct Keyframe {
    pub time: f64,
    pub value: f64,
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
                })
            {
                return Err("Invalid track".into());
            }
        }
        Ok(())
    }
    pub fn to_json(&self) -> Result<String, String> {
        self.validate()?;
        serde_json::to_string_pretty(self).map_err(|e| e.to_string())
    }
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
        Some(a.value + (b.value - a.value) * ((time - a.time) / (b.time - a.time)).clamp(0.0, 1.0))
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
            },
            Keyframe {
                time: 0.0,
                value: 0.0,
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
