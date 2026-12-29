use serde_json::{json, Value};
use std::{
    fs,
    io::{self, BufRead, Write},
};
use svgstudio_document_model::{Document, Paint};
const PROTOCOL: &str = "2025-06-18";
fn description(name: &str, desc: &str, properties: Value, required: Value) -> Value {
    json!({"name":name,"description":desc,"inputSchema":{"type":"object","properties":properties,"required":required,"additionalProperties":false}})
}
fn tools() -> Value {
    json!([
 description("get_document_info","Read the explicitly opened project summary.",json!({}),json!([])),
 description("list_artboards","List artboards in the currently loaded project.",json!({}),json!([])),
 description("list_pages","List the native artboard/page mapping.",json!({}),json!([])),
 description("list_layers","List active artboard editable layers.",json!({}),json!([])),
 description("get_object_properties","Read bounded selected object metadata.",json!({"id":{"type":"string"}}),json!(["id"])),
 description("get_color_palette","List project colors.",json!({}),json!([])),
 description("get_document_assets","List embedded image names and sizes, not binary contents.",json!({}),json!([])),
 description("propose_operations","Return a validated type-bounded edit proposal. Does not mutate files. User review in SVG Studio is required.",json!({"operations":{"type":"array","minItems":1,"maxItems":100,"items":{"type":"object","properties":{"type":{"enum":["move","rotate","fill","rename","delete","resize","create","stroke","keyframe"]}},"required":["type"]}}}),json!(["operations"]))
])
}
fn result_text(v: Value) -> Value {
    json!({"content":[{"type":"text","text":v.to_string()}]})
}
fn summary(d: &Document) -> Value {
    json!({"id":d.id,"name":d.name,"version":d.version,"activeBoard":d.active_board,"artboardCount":d.boards.len(),"duration":d.duration,"fps":d.fps,"workArea":d.work_area})
}
fn inspect(d: &Document, name: &str, a: &Value) -> Result<Value, String> {
    let b = d
        .boards
        .iter()
        .find(|b| b.id == d.active_board)
        .ok_or("No artboard")?;
    let value=match name{
 "get_document_info"=>summary(d),
 "list_artboards"|"list_pages"=>json!(d.boards.iter().map(|b|json!({"id":b.id,"name":b.name,"width":b.width,"height":b.height,"objects":b.objects.len()})).collect::<Vec<_>>()),
 "list_layers"=>json!(b.objects.iter().map(|s|json!({"id":s.id,"name":s.name,"kind":s.kind,"hidden":s.hidden,"locked":s.locked,"groupPath":s.group_path})).collect::<Vec<_>>()),
 "get_object_properties"=>{let id=a["id"].as_str().ok_or("Missing id")?;let s=b.objects.iter().find(|s|s.id==id).ok_or("Object not found")?;json!({"id":s.id,"name":s.name,"kind":s.kind,"x":s.x,"y":s.y,"w":s.w,"h":s.h,"rotation":s.rotation,"fill":s.fill,"stroke":s.stroke,"opacity":s.opacity,"locked":s.locked})},
 "get_color_palette"=>{let mut colors=std::collections::BTreeSet::new();for s in &b.objects{match &s.fill{Paint::Solid{color}=>{if color!="none"{colors.insert(color.clone());}},Paint::Linear{stops,..}|Paint::Radial{stops,..}=>{for t in stops{colors.insert(t.color.clone());}}};if s.stroke!="none"{colors.insert(s.stroke.clone());}}json!(colors)},
 "get_document_assets"=>json!(b.objects.iter().filter(|s|s.image_data.is_some()).map(|s|json!({"id":s.id,"name":s.name,"embeddedBytes":s.image_data.as_ref().map(|x|x.len())})).collect::<Vec<_>>()),
 "propose_operations"=>{let list=a["operations"].as_array().ok_or("operations must be an array")?;if !(1..=100).contains(&list.len())||a.to_string().len()>100_000{return Err("Operation limit exceeded".into())}
  for op in list{validate_op(d,op)?;}json!({"operations":list,"reviewRequired":true,"applied":false})},
 _=>return Err("Unknown tool".into())};
    Ok(result_text(value))
}
fn validate_op(d: &Document, op: &Value) -> Result<(), String> {
    let kind = op["type"].as_str().ok_or("Missing operation type")?;
    let n = |k: &str, min: f64| {
        op[k]
            .as_f64()
            .is_some_and(|v| v.is_finite() && v >= min && v <= 1e7)
    };
    let col = |k: &str| {
        op[k].as_str().is_some_and(|v| {
            v == "none"
                || (matches!(v.len(), 4 | 7)
                    && v.starts_with('#')
                    && v[1..].bytes().all(|b| b.is_ascii_hexdigit()))
        })
    };
    let string = |k: &str, max: usize| op[k].as_str().is_some_and(|v| v.len() <= max);
    if kind != "create" {
        let id = op["id"].as_str().ok_or("Missing id")?;
        let board = d
            .boards
            .iter()
            .find(|b| b.id == d.active_board)
            .ok_or("No artboard")?;
        if !board.objects.iter().any(|s| s.id == id && !s.locked) {
            return Err("Unknown or locked object".into());
        }
    }
    let valid = match kind {
        "create" => {
            ["rect", "ellipse", "line", "polygon", "star", "text"]
                .contains(&op["kind"].as_str().unwrap_or(""))
                && n("x", -1e7)
                && n("y", -1e7)
                && n("w", 1.0)
                && n("h", 1.0)
                && col("fill")
                && (!op.as_object().is_some_and(|o| o.contains_key("name")) || string("name", 200))
                && (!op.as_object().is_some_and(|o| o.contains_key("text"))
                    || string("text", 10000))
        }
        "move" => n("x", -1e7) && n("y", -1e7),
        "rotate" => n("rotation", -1e7),
        "fill" => col("color"),
        "rename" => string("name", 200),
        "delete" => true,
        "resize" => n("w", 1.0) && n("h", 1.0),
        "stroke" => col("color") && n("width", 0.0),
        "keyframe" => {
            [
                "x",
                "y",
                "w",
                "h",
                "rotation",
                "opacity",
                "strokeWidth",
                "radius",
                "fontSize",
            ]
            .contains(&op["property"].as_str().unwrap_or(""))
                && n("time", 0.0)
                && op["time"].as_f64().is_some_and(|t| t <= d.duration)
                && n("value", -1e7)
        }
        _ => false,
    };
    if !valid {
        return Err("Invalid operation fields".into());
    }
    Ok(())
}
fn handle(d: &Document, req: &Value, initialized: &mut bool) -> Option<Value> {
    let id = req.get("id").cloned();
    let method = req["method"].as_str().unwrap_or("");
    if id.is_none() {
        if method == "notifications/initialized" {
            *initialized = true;
        }
        return None;
    }
    let id = id.unwrap();
    let answer: Result<Value, String> = match method {
        "initialize" => Ok(
            json!({"protocolVersion":PROTOCOL,"capabilities":{"tools":{},"resources":{},"prompts":{}},"serverInfo":{"name":"svgstudio-mcp","version":"0.1.0"},"instructions":"Read-only project access; editing tools return proposals only."}),
        ),
        "ping" => Ok(json!({})),
        _ if !*initialized => Err("Session not initialized".into()),
        "tools/list" => Ok(json!({"tools":tools()})),
        "tools/call" => inspect(
            d,
            req["params"]["name"].as_str().unwrap_or(""),
            &req["params"]["arguments"],
        ),
        "resources/list" => Ok(
            json!({"resources":[{"uri":"svgstudio://document/info","name":"Document information","mimeType":"application/json"}]}),
        ),
        "resources/read" => {
            if req["params"]["uri"] == "svgstudio://document/info" {
                Ok(
                    json!({"contents":[{"uri":"svgstudio://document/info","mimeType":"application/json","text":summary(d).to_string()}]}),
                )
            } else {
                Err("Unknown resource".into())
            }
        }
        "prompts/list" => Ok(
            json!({"prompts":[{"name":"review_design","description":"Review the explicitly loaded document without modifying it."}]}),
        ),
        "prompts/get" => {
            if req["params"]["name"] == "review_design" {
                Ok(
                    json!({"messages":[{"role":"user","content":{"type":"text","text":"Review the document structure and propose safe, undoable design improvements. Use tools to inspect it; do not claim edits were applied."}}]}),
                )
            } else {
                Err("Unknown prompt".into())
            }
        }
        _ => Err("Unsupported method".into()),
    };
    Some(match answer {
        Ok(v) => json!({"jsonrpc":"2.0","id":id,"result":v}),
        Err(e) => json!({"jsonrpc":"2.0","id":id,"error":{"code":-32602,"message":e}}),
    })
}
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let path = std::env::args()
        .nth(1)
        .ok_or("Usage: svgstudio-mcp /explicit/project.svgstudio")?;
    let metadata = fs::metadata(&path)?;
    if !metadata.is_file() || metadata.len() > 20_000_000 {
        return Err("Project must be a regular file under 20 MB".into());
    }
    let document = Document::from_json(&fs::read_to_string(path)?)?;
    let mut stdout = io::stdout().lock();
    let mut ready = false;
    for line in io::stdin().lock().lines() {
        let l = line?;
        if l.len() > 1_000_000 {
            continue;
        }
        let request = match serde_json::from_str::<Value>(&l) {
            Ok(v) => v,
            Err(_) => {
                writeln!(
                    stdout,
                    "{}",
                    json!({"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Parse error"}})
                )?;
                stdout.flush()?;
                continue;
            }
        };
        if let Some(r) = handle(&document, &request, &mut ready) {
            writeln!(stdout, "{}", r)?;
            stdout.flush()?
        }
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    fn fixture() -> Document {
        Document::from_json(r#"{"version":1,"id":"doc","name":"Fixture","boards":[{"id":"art","name":"Artboard","width":800,"height":600,"objects":[]}],"activeBoard":"art","duration":5,"fps":30,"tracks":[]}"#).unwrap()
    }
    #[test]
    fn lifecycle() {
        let mut ready = false;
        let d = fixture();
        let v = handle(
            &d,
            &json!({"jsonrpc":"2.0","id":1,"method":"initialize"}),
            &mut ready,
        )
        .unwrap();
        assert_eq!(v["result"]["protocolVersion"], PROTOCOL);
        handle(
            &d,
            &json!({"jsonrpc":"2.0","method":"notifications/initialized"}),
            &mut ready,
        );
        let v = handle(
            &d,
            &json!({"jsonrpc":"2.0","id":2,"method":"tools/list"}),
            &mut ready,
        )
        .unwrap();
        assert!(v["result"]["tools"].as_array().unwrap().len() > 5)
    }
    #[test]
    fn summary_includes_saved_work_area() {
        let mut d = fixture();
        assert!(summary(&d)["workArea"].is_null());
        d.work_area = Some([0.5, 2.5]);
        assert_eq!(summary(&d)["workArea"], json!([0.5, 2.5]));
    }
    #[test]
    fn rejects_arbitrary_command() {
        assert!(validate_op(&fixture(), &json!({"type":"exec","command":"bad"})).is_err())
    }
    #[test]
    fn validates_creation_proposal() {
        let d = fixture();
        let op = json!({"type":"create","kind":"rect","x":0,"y":0,"w":50,"h":20,"fill":"#fff"});
        assert!(validate_op(&d, &op).is_ok());
        assert!(d.boards[0].objects.is_empty())
    }
}

