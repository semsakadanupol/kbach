//! Variants that must give CSS.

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

#[test]
fn min_breakpoint_is_the_breakpoint_spelled_out() {
    assert_eq!(rule("min-md:p-4").replace("min-md\\:", "md\\:"), rule("md:p-4"));
    none("min-nope:p-4");
    let t: crate::theme::ThemeConfig = serde_json::from_str(THEME).unwrap();
    assert!(crate::resolve_style::resolve_style("min-md:p-4", &t, "light", false, 800.0).contains_key("padding"));
    assert!(!crate::resolve_style::resolve_style("min-md:p-4", &t, "light", false, 700.0).contains_key("padding"));
}

#[test]
fn bare_data_attribute_variants() {
    assert!(rule("data-open:p-4").contains(":p-4[data-open] {"));
    assert!(rule("data-[state=open]:p-4").contains("[data-state=\"open\"]"), "the bracket form still works");
    assert!(rule("not-data-open:p-4").contains(":not([data-open])"));
    none("data-:p-4");
}

#[test]
fn group_and_peer_take_any_condition_on_themselves() {
    assert!(rule("group-data-[state=open]:p-4").starts_with(".group[data-state=\"open\"] "));
    assert!(rule("group-data-open:p-4").starts_with(".group[data-open] "));
    assert!(rule("group-aria-[sort=ascending]:p-4").starts_with(".group[aria-sort=\"ascending\"] "));
    assert!(rule("group-aria-expanded:p-4").starts_with(".group[aria-expanded=\"true\"] "));
    assert!(rule("peer-data-open:p-4").starts_with(".peer[data-open] ~ "));
    assert!(rule("group-has-checked:p-4").starts_with(".group:has(*:checked) "));
    assert!(rule("group-nth-2:p-4").starts_with(".group:nth-child(2) "));
    assert!(rule("group-data-open/menu:p-4").starts_with(".group\\/menu[data-open] "));
    assert!(rule("in-data-open:p-4").starts_with(":where([data-open]) "));
    // still nothing for things that aren't a condition on the element itself
    none("group-dark:p-4");
    none("group-md:p-4");
    none("group-before:p-4");
}

#[test]
fn has_takes_a_variant_name() {
    assert!(rule("has-checked:p-4").contains(":has(*:checked)"));
    assert!(rule("has-focus-visible:p-4").contains(":has(*:focus-visible)"));
    assert!(rule("has-[img]:p-4").contains(":has(img)"), "the bracket form still works");
    none("has-nope:p-4");
}

#[test]
fn color_scheme_and_scripting_media_variants() {
    assert!(rule("forced-colors:p-4").starts_with("@media (forced-colors: active)"));
    assert!(rule("inverted-colors:p-4").starts_with("@media (inverted-colors: inverted)"));
    assert!(rule("noscript:p-4").starts_with("@media (scripting: none)"));
    assert!(rule("not-forced-colors:p-4").starts_with("@media not (forced-colors: active)"));
    assert!(rule("not-print:p-4").starts_with("@media not print"));
    // not-dark / not-<breakpoint> (THEME's strategy is `class`)
    assert_eq!(rule("not-dark:p-4"), ".not-dark\\:p-4:not(.dark *) { padding: 16px }");
    assert!(rule("not-md:p-4").starts_with("@media not (min-width: 768px)"));
    assert!(rule("not-max-md:p-4").starts_with("@media not (width < 768px)"));
    none("not-nope:p-4");
}
