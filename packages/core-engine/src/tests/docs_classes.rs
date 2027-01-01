//! Classes the docs site uses: each must give CSS, with the right property.

use crate::*;

const THEME: &str = r##"{"colors":{"blue-6":"#2563eb"},"spacing":{},"screens":{"sm":640,"md":768},"fontFamily":{},"darkMode":"class","container":{}}"##;

fn rule(class: &str) -> String {
    let v: serde_json::Value = serde_json::from_str(&generate_css(class, THEME)).unwrap();
    let r: Vec<String> = v["rules"].as_array().unwrap().iter().map(|r| r["rule"].as_str().unwrap().to_string()).collect();
    assert_eq!(r.len(), 1, "{class}: {r:?}");
    r[0].clone()
}
fn none(class: &str) {
    let v: serde_json::Value = serde_json::from_str(&generate_css(class, THEME)).unwrap();
    assert!(v["rules"].as_array().unwrap().is_empty(), "{class} must produce nothing, got {v}");
}
fn native(class: &str) -> std::collections::HashMap<String, serde_json::Value> {
    let t: crate::theme::ThemeConfig = serde_json::from_str(THEME).unwrap();
    crate::resolve_style::resolve_style(class, &t, "light", false, 400.0).into_iter().collect()
}

#[test]
fn text_size_with_a_line_height() {
    let r = rule("text-sm/6");
    assert!(r.contains("font-size: 0.875rem") && r.contains("line-height: 1.5rem") && !r.contains("--kb-leading"), "{r}");
    assert!(rule("text-lg/tight").contains("line-height: 1.25"));
    assert!(rule("text-sm/[20px]").contains("line-height: 20px"));
    assert!(rule("text-sm/[calc(1em+2px)]").contains("line-height: calc(1em + 2px)"));
    assert!(rule("text-sm/(--lh)").contains("line-height: var(--lh)"));
    // a color's opacity is still a color, and nonsense after the slash is nothing
    assert!(rule("text-blue-6/50").contains("color"));
    none("text-sm/banana");
    none("text-sm/");
    none("text-sm/[a;b]");
}

#[test]
fn text_size_with_a_line_height_on_native() {
    let s = native("text-sm/6");
    assert!(s.contains_key("fontSize") && s.contains_key("lineHeight"), "{s:?}");
    let tight = native("text-sm/tight");
    assert_eq!(tight.get("lineHeight"), native("text-sm/[1.25]").get("lineHeight"), "a multiplier is multiplied out by the size");
    assert!(!native("text-sm/(--lh)").contains_key("lineHeight"));
}

#[test]
fn arbitrary_font_is_a_weight_when_it_is_a_number() {
    assert!(rule("font-[550]").contains("font-weight: 550"));
    assert!(rule("font-(--w)").contains("font-weight: var(--w)"));
    assert!(rule("font-[number:var(--w)]").contains("font-weight: var(--w)"));
    assert!(rule("font-[Inter]").contains("font-family: Inter"));
    assert!(rule("font-[Inter,_sans-serif]").contains("font-family: Inter, sans-serif"));
    assert!(rule("font-(family-name:--f)").contains("font-family: var(--f)"));
    assert!(rule("font-[generic-name:serif]").contains("font-family: serif"));
    assert_eq!(native("font-[600]").get("fontWeight").map(|v| v.to_string()), Some("\"600\"".to_string()));
    assert!(!native("font-[550]").contains_key("fontWeight"), "React Native takes only the hundreds");
}

#[test]
fn arbitrary_object_position() {
    assert!(rule("object-[25%_75%]").contains("object-position: 25% 75%"));
    assert!(rule("object-(--pos)").contains("object-position: var(--pos)"));
    assert!(rule("object-left-top").contains("object-position: left top"));
    assert!(rule("object-cover").contains("object-fit: cover"));
}

#[test]
fn duration_initial() {
    let r = rule("duration-initial");
    assert!(r.contains("--kb-duration: initial") && !r.contains("transition-duration"), "{r}");
    assert!(rule("duration-150").contains("transition-duration: 150ms"));
    none("duration-banana");
}

#[test]
fn vertical_align_keywords_and_any_value() {
    for (class, v) in [("align-middle", "middle"), ("align-text-top", "text-top"), ("align-super", "super"), ("align-[4px]", "4px"), ("align-(--a)", "var(--a)")] {
        assert!(rule(class).contains(&format!("vertical-align: {v}")), "{class}");
    }
    none("align-banana");
}
