//! Shapes, web only: `corner-*` (what a rounded corner is drawn as) and `clip-*` (cutting an
//! element to a shape).

use super::{decl, Declaration};
use crate::parser::{arbitrary_modifier, ParsedClass};

/// A corner shape's name, or one in brackets (`[superellipse(1.5)]`).
fn corner_shape(value: &str) -> Option<String> {
    match value {
        "round" | "squircle" | "bevel" | "scoop" | "notch" | "square" => Some(value.to_string()),
        _ => arbitrary_modifier(value),
    }
}

/// `corner-squircle`, or some of the corners: `corner-t-bevel`, `corner-br-notch`. The size is the
/// element's `rounded-*`. A browser that doesn't know it draws an ordinary rounded corner.
fn corner(parsed: &ParsedClass) -> Option<Vec<Declaration>> {
    let value = parsed.value.as_deref()?;
    if parsed.is_arbitrary {
        return Some(vec![decl("corner-shape", value)]);
    }
    if let Some(shape) = corner_shape(value) {
        return Some(vec![decl("corner-shape", &shape)]);
    }
    let (corners, shape) = value.split_once('-')?;
    let corners: &[&str] = match corners {
        "t" => &["top-left", "top-right"],
        "r" => &["top-right", "bottom-right"],
        "b" => &["bottom-left", "bottom-right"],
        "l" => &["top-left", "bottom-left"],
        "tl" => &["top-left"],
        "tr" => &["top-right"],
        "bl" => &["bottom-left"],
        "br" => &["bottom-right"],
        _ => return None,
    };
    let shape = corner_shape(shape)?;
    Some(corners.iter().map(|c| decl(&format!("corner-{c}-shape"), &shape)).collect())
}

/// The named `clip-*` shapes, each drawn to the element's own size.
fn clip_shape(name: &str) -> Option<&'static str> {
    Some(match name {
        "none" => "none",
        "circle" => "circle(closest-side)",
        "ellipse" => "ellipse(closest-side closest-side)",
        "triangle" | "triangle-up" => "polygon(50% 0, 100% 100%, 0 100%)",
        "triangle-down" => "polygon(0 0, 100% 0, 50% 100%)",
        "triangle-left" => "polygon(0 50%, 100% 0, 100% 100%)",
        "triangle-right" => "polygon(0 0, 100% 50%, 0 100%)",
        "diamond" => "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)",
        "pentagon" => "polygon(50% 0, 100% 38.2%, 80.9% 100%, 19.1% 100%, 0 38.2%)",
        "hexagon" => "polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)",
        "octagon" => "polygon(29.3% 0, 70.7% 0, 100% 29.3%, 100% 70.7%, 70.7% 100%, 29.3% 100%, 0 70.7%, 0 29.3%)",
        "star" => {
            "polygon(50% 0, 61.8% 38.2%, 100% 38.2%, 69.1% 61.8%, 80.9% 100%, 50% 76.4%, 19.1% 100%, 30.9% 61.8%, 0 38.2%, 38.2% 38.2%)"
        }
        "cross" => {
            "polygon(33.3% 0, 66.7% 0, 66.7% 33.3%, 100% 33.3%, 100% 66.7%, 66.7% 66.7%, 66.7% 100%, 33.3% 100%, 33.3% 66.7%, 0 66.7%, 0 33.3%, 33.3% 33.3%)"
        }
        "arrow-right" => "polygon(0 25%, 60% 25%, 60% 0, 100% 50%, 60% 100%, 60% 75%, 0 75%)",
        "arrow-left" => "polygon(100% 25%, 40% 25%, 40% 0, 0 50%, 40% 100%, 40% 75%, 100% 75%)",
        "chevron-right" => "polygon(0 0, 75% 0, 100% 50%, 75% 100%, 0 100%, 25% 50%)",
        "chevron-left" => "polygon(25% 0, 100% 0, 75% 50%, 100% 100%, 25% 100%, 0 50%)",
        "parallelogram" => "polygon(15% 0, 100% 0, 85% 100%, 0 100%)",
        "trapezoid" => "polygon(15% 0, 85% 0, 100% 100%, 0 100%)",
        "ticket" => {
            "polygon(0 0, 100% 0, 100% 35%, 95% 50%, 100% 65%, 100% 100%, 0 100%, 0 65%, 5% 50%, 0 35%)"
        }
        "slant-t" => "polygon(0 10%, 100% 0, 100% 100%, 0 100%)",
        "slant-b" => "polygon(0 0, 100% 0, 100% 90%, 0 100%)",
        _ => return None,
    })
}

pub fn resolve(parsed: &ParsedClass) -> Option<Vec<Declaration>> {
    if parsed.negative {
        return None;
    }
    match parsed.utility.as_str() {
        "corner" => corner(parsed),
        "clip" => {
            let value = parsed.value.as_deref()?;
            let shape = if parsed.is_arbitrary { value } else { clip_shape(value)? };
            Some(vec![decl("clip-path", shape)])
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parser::parse_class;

    fn css(class: &str) -> Vec<(String, String)> {
        resolve(&parse_class(class)).unwrap_or_default().into_iter().map(|d| (d.property, d.value)).collect()
    }

    #[test]
    fn corners_take_a_shape_together_or_apart() {
        assert_eq!(css("corner-squircle"), vec![("corner-shape".into(), "squircle".into())]);
        assert_eq!(css("corner-[superellipse(1.5)]"), vec![("corner-shape".into(), "superellipse(1.5)".into())]);
        assert_eq!(
            css("corner-t-bevel"),
            vec![("corner-top-left-shape".into(), "bevel".into()), ("corner-top-right-shape".into(), "bevel".into())]
        );
        assert_eq!(css("corner-br-notch"), vec![("corner-bottom-right-shape".into(), "notch".into())]);
        assert!(css("corner-star").is_empty() && css("corner-x-bevel").is_empty());
    }

    #[test]
    fn clips_to_a_shape() {
        assert_eq!(css("clip-circle"), vec![("clip-path".into(), "circle(closest-side)".into())]);
        assert_eq!(css("clip-none"), vec![("clip-path".into(), "none".into())]);
        assert_eq!(css("clip-[inset(0_round_1rem)]"), vec![("clip-path".into(), "inset(0 round 1rem)".into())]);
        for class in [
            parse_class("clip-ellipse"), parse_class("clip-triangle"), parse_class("clip-triangle-down"),
            parse_class("clip-triangle-left"), parse_class("clip-triangle-right"), parse_class("clip-diamond"),
            parse_class("clip-pentagon"), parse_class("clip-hexagon"), parse_class("clip-octagon"), parse_class("clip-star"),
            parse_class("clip-cross"), parse_class("clip-arrow-left"), parse_class("clip-arrow-right"),
            parse_class("clip-chevron-left"), parse_class("clip-chevron-right"), parse_class("clip-parallelogram"),
            parse_class("clip-trapezoid"), parse_class("clip-ticket"), parse_class("clip-slant-t"), parse_class("clip-slant-b"),
        ] {
            assert!(resolve(&class).is_some(), "{}", class.original);
        }
        assert!(css("clip-blob").is_empty());
    }
}
