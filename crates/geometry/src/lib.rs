//! Bounded document-space curve algorithms for the native editor.
use serde::Serialize;
use svgstudio_document_model::Point;
const MAX_POINTS: usize = 20000;
fn p(x: f64,y:f64)->Point{Point{x,y,in_x:None,in_y:None,out_x:None,out_y:None}}
fn midpoint(a:Point,b:Point)->Point{p((a.x+b.x)/2.,(a.y+b.y)/2.)}
fn distance(a:Point,b:Point)->f64{(a.x-b.x).hypot(a.y-b.y)}
fn dist_segment(q:Point,a:Point,b:Point)->f64{
    let dx=b.x-a.x; let dy=b.y-a.y;let d=dx*dx+dy*dy;
    let t=if d>0.{(((q.x-a.x)*dx+(q.y-a.y)*dy)/d).clamp(0.,1.)}else{0.};
    distance(q,p(a.x+t*dx,a.y+t*dy))
}
fn valid(q:&Point)->bool{[Some(q.x),Some(q.y),q.in_x,q.in_y,q.out_x,q.out_y].into_iter().flatten().all(|v|v.is_finite()&&v.abs()<=1e7)}
fn controls(a:Point,b:Point)->[Point;4]{[p(a.x,a.y),p(a.x+a.out_x.unwrap_or(0.),a.y+a.out_y.unwrap_or(0.)),p(b.x+b.in_x.unwrap_or(0.),b.y+b.in_y.unwrap_or(0.)),p(b.x,b.y)]}
fn subdivide(c:[Point;4],tolerance:f64,out:&mut Vec<Point>,depth:usize)->Result<(),String>{
    let [a,b,c,d]=c;
    if depth>=20 || (dist_segment(b,a,d)<=tolerance&&dist_segment(c,a,d)<=tolerance){
        if out.len()>=MAX_POINTS{return Err("Curve tessellation point budget exceeded".into())}
        out.push(d);return Ok(())
    }
    let ab=midpoint(a,b);let bc=midpoint(b,c);let cd=midpoint(c,d);
    let abc=midpoint(ab,bc);let bcd=midpoint(bc,cd);let q=midpoint(abc,bcd);
    subdivide([a,ab,abc,q],tolerance,out,depth+1)?;
    subdivide([q,bcd,cd,d],tolerance,out,depth+1)
}
pub fn flatten_path(points:&[Point],closed:bool,tolerance:f64)->Result<Vec<Point>,String>{
    if !(0.001..=100.).contains(&tolerance)||points.len()>MAX_POINTS||points.iter().any(|v|!valid(v)){return Err("Invalid path geometry or tolerance".into())}
    if points.is_empty(){return Ok(vec![])}
    let mut out=vec![p(points[0].x,points[0].y)];
    for i in 0..points.len()-usize::from(!closed){subdivide(controls(points[i],points[(i+1)%points.len()]),tolerance,&mut out,0)?;}
    if closed{out.pop();}Ok(out)
}
fn roots(a:f64,b:f64,c:f64,d:f64)->Vec<f64>{
    // derivative of cubic, divided by 3
    let qa=-a+3.*b-3.*c+d;let qb=2.*(a-2.*b+c);let qc=b-a;
    if qa.abs()<1e-12 {if qb.abs()<1e-12{vec![]}else{vec![-qc/qb]}} else {
        let discriminant=qb*qb-4.*qa*qc;if discriminant<0.{vec![]}else{let root=discriminant.sqrt();vec![(-qb+root)/(2.*qa),(-qb-root)/(2.*qa)]}
    }
}
fn evaluate([a,b,c,d]:[Point;4],t:f64)->Point{let u=1.-t;p(u*u*u*a.x+3.*u*u*t*b.x+3.*u*t*t*c.x+t*t*t*d.x,u*u*u*a.y+3.*u*u*t*b.y+3.*u*t*t*c.y+t*t*t*d.y)}
#[derive(Debug,Serialize)]
#[serde(rename_all="camelCase")]
pub struct Metrics {pub left:f64,pub top:f64,pub right:f64,pub bottom:f64,pub length:f64,pub tessellated_points:usize}
pub fn metrics(points:&[Point],closed:bool,tolerance:f64)->Result<Metrics,String>{
    let flat=flatten_path(points,closed,tolerance)?;if flat.is_empty(){return Err("Empty path".into())}
    let mut result=Metrics{left:points[0].x,top:points[0].y,right:points[0].x,bottom:points[0].y,length:flat.windows(2).map(|v|distance(v[0],v[1])).sum(),tessellated_points:flat.len()};
    if closed{result.length+=distance(flat[0],*flat.last().unwrap());}
    for i in 0..points.len()-usize::from(!closed) {
        let c=controls(points[i],points[(i+1)%points.len()]);
        let mut times=vec![0.,1.];times.extend(roots(c[0].x,c[1].x,c[2].x,c[3].x));times.extend(roots(c[0].y,c[1].y,c[2].y,c[3].y));
        for t in times.into_iter().filter(|t|(0.0..=1.0).contains(t)){let q=evaluate(c,t);result.left=result.left.min(q.x);result.right=result.right.max(q.x);result.top=result.top.min(q.y);result.bottom=result.bottom.max(q.y);}
    }Ok(result)
}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn straight_segment_uses_two_nodes(){let a=[p(0.,0.),p(100.,0.)];assert_eq!(flatten_path(&a,false,0.25).unwrap().len(),2);assert!((metrics(&a,false,0.25).unwrap().length-100.).abs()<1e-9);}
 #[test]fn exact_cubic_extrema_and_adaptive_curve(){let mut a=p(0.,0.);a.out_x=Some(0.);a.out_y=Some(100.);let mut b=p(100.,0.);b.in_x=Some(0.);b.in_y=Some(100.);let points=[a,b];let m=metrics(&points,false,0.1).unwrap();assert!((m.bottom-75.).abs()<1e-8);assert!(m.length>190.&&m.length<210.);assert!(flatten_path(&points,false,0.01).unwrap().len()>flatten_path(&points,false,1.).unwrap().len());}
 #[test]fn invalid_inputs_rejected(){assert!(flatten_path(&[p(f64::NAN,0.)],false,0.1).is_err());assert!(flatten_path(&[p(0.,0.)],false,0.).is_err());}
}
