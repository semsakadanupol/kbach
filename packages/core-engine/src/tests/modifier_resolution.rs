//! Variants the static registry doesn't list. An unknown one must give no rule, so a typo like
//! `hovr:bg-blue-6` never applies and `nth-3:`/`max-md:`/`3xl:`/`@md/main:` keep their condition.

use crate::*;

const THEME: &str = r##"{"colors":{"blue-6":"#2563eb"},"spacing":{},"screens":{"sm":640,"md":768,"lg":1024,"xl":1280,"2xl":1536,"3xl":1920},"fontFamily":{},"darkMode":"class","container":{}}"##;

fn rules(class: &str) -> Vec<String> {
    let v: serde_json::Value = serde_json::from_str(&generate_css(class, THEME)).unwrap();
    v["rules"].as_array().unwrap().iter().map(|r| r["rule"].as_str().unwrap().to_string()).collect()
}
/// The class's one rule, besides the `@property` of each variable it sets.
fn only_rule(class: &str) -> String {
    let r: Vec<String> = rules(class).into_iter().filter(|r| !r.starts_with("@property")).collect();
    assert_eq!(r.len(), 1, "{class}: {r:?}");
    r[0].clone()
}

#[test]
fn an_unknown_modifier_produces_no_rule_instead_of_applying_always() {
    for class in ["hovr:bg-blue-6", "madeup:p-4", "foo:bar:flex", "max-nope:p-4", "@md/:p-4"] {
        assert!(rules(class).is_empty(), "{class} must produce nothing, got {:?}", rules(class));
    }
    // real modifiers are unaffected
    assert!(only_rule("hover:bg-blue-6").contains(":hover"));
}

#[test]
fn numeric_nth_modifiers() {
    assert!(only_rule("nth-3:p-4").contains(":nth-child(3)"));
    assert!(only_rule("nth-last-2:p-4").contains(":nth-last-child(2)"));
    assert!(only_rule("nth-of-type-4:p-4").contains(":nth-of-type(4)"));
    assert!(only_rule("nth-last-of-type-1:p-4").contains(":nth-last-of-type(1)"));
    assert!(only_rule("nth-[2n+1]:p-4").contains(":nth-child(2n+1)"));
}

#[test]
fn max_breakpoints_and_ranges() {
    assert!(only_rule("max-md:p-4").starts_with("@media (width < 768px)"));
    let range = only_rule("md:max-xl:p-4");
    assert!(range.contains("@media (min-width: 768px)") && range.contains("@media (width < 1280px)"), "{range}");
    // strictly below, like max-md: it never overlaps min-[600px]
    assert!(only_rule("max-[600px]:p-4").starts_with("@media (width < 600px)"));
}

#[test]
fn custom_config_breakpoints() {
    // `extend.screens: { '3xl': 1920 }` — the documented config shape
    assert!(only_rule("3xl:p-4").starts_with("@media (min-width: 1920px)"));
    assert!(only_rule("max-3xl:p-4").starts_with("@media (width < 1920px)"));
}

#[test]
fn named_container_queries() {
    // the container scale (@md is 28rem), not the screens (md is 768px)
    assert!(only_rule("@md/main:p-4").starts_with("@container main (min-width: 28rem)"));
    assert!(only_rule("@max-md/main:p-4").starts_with("@container main (width < 28rem)"));
    assert!(only_rule("@min-md/main:p-4").starts_with("@container main (min-width: 28rem)"));
    assert!(only_rule("@[400px]/main:p-4").starts_with("@container main (min-width: 400px)"));
    assert!(only_rule("@max-[400px]/main:p-4").starts_with("@container main (width < 400px)"));
    // the bracket goes into the at-rule, so it gets the arbitrary-value check
    assert!(rules("@min-[1px){}body{color:red]/main:p-4").is_empty());
    assert!(only_rule("@min-[400px]/card:p-4").starts_with("@container card (min-width: 400px)"));
    assert!(only_rule("@md:p-4").starts_with("@container (min-width: 28rem)"));
    assert!(only_rule("@3xs:p-4").starts_with("@container (min-width: 16rem)"));
    assert!(only_rule("@max-sm:p-4").starts_with("@container (width < 24rem)"));
    assert!(only_rule("@min-sm:p-4").starts_with("@container (min-width: 24rem)"));
    assert!(only_rule("@[400px]:p-4").starts_with("@container (min-width: 400px)"));
    let named = only_rule("@container/main");
    assert!(named.contains("container-type: inline-size") && named.contains("container-name: main"), "{named}");
}

/// Only real values: `z-banana` gives nothing (and counts as unknown), and `order-first`,
/// `-last` and `-none` give real CSS numbers.
#[test]
fn number_utilities_accept_only_numbers_and_their_keywords() {
    for class in ["z-banana", "order-banana", "grow-banana", "shrink-banana", "duration-banana", "delay-fast", "z-1.5"] {
        assert!(rules(class).is_empty(), "{class} must produce nothing, got {:?}", rules(class));
    }
    assert!(only_rule("z-50").contains("z-index: 50"));
    assert!(only_rule("z-auto").contains("z-index: auto"));
    assert!(only_rule("-z-10").contains("z-index: -10"));
    assert!(only_rule("z-[60]").contains("z-index: 60"));
    assert!(only_rule("order-first").contains("order: -9999"));
    assert!(only_rule("order-last").contains("order: 9999"));
    assert!(only_rule("order-none").contains("order: 0"));
    assert!(only_rule("-order-2").contains("order: -2"));
    assert!(only_rule("grow").contains("flex-grow: 1"));
    assert!(only_rule("grow-2").contains("flex-grow: 2"));
    assert!(only_rule("shrink-0").contains("flex-shrink: 0"));
    assert!(only_rule("duration-150").contains("transition-duration: 150ms"));
    assert!(only_rule("duration-[2s]").contains("transition-duration: 2s"));
    assert!(only_rule("delay-75").contains("transition-delay: 75ms"));
}

/// An arbitrary value goes to the property its type says, and the type hint is removed:
/// `bg-[linear-gradient(…)]` is a background image, `text-[clamp(…)]` a size, `stroke-[2.5]` a
/// width, `text-[color:var(--x)]` a color.
#[test]
fn arbitrary_values_go_to_the_right_property() {
    let has = |class: &str, decl: &str| {
        let r = only_rule(class);
        assert!(r.contains(decl), "{class}: expected `{decl}` in {r}");
    };
    has("bg-[linear-gradient(red,blue)]", "background-image: linear-gradient(red,blue)");
    has("bg-[radial-gradient(circle,red,blue)]", "background-image: radial-gradient(circle,red,blue)");
    has("bg-[image:var(--x)]", "background-image: var(--x)");
    has("bg-[color:var(--x)]", "background-color: var(--x)");
    has("bg-[length:200px_100px]", "background-size: 200px 100px");
    has("bg-[position:center_top]", "background-position: center top");
    has("text-[clamp(1rem,2vw,3rem)]", "font-size: clamp(1rem, 2vw, 3rem)");
    has("text-[length:var(--x)]", "font-size: var(--x)");
    has("text-[color:var(--x)]", "color: var(--x)");
    has("stroke-[2.5]", "stroke-width: 2.5");
    has("stroke-[color:var(--x)]", "stroke: var(--x)");
    has("border-[length:var(--x)]", "border-width: var(--x)");
    has("border-[color:var(--x)]", "border-color: var(--x)");
    has("ring-[3px]", "--kb-ring-width: 3px");
    has("-rotate-[30deg]", "rotate(-30deg)");
    has("-rotate-[-30deg]", "rotate(30deg)");
    has("-rotate-[var(--a)]", "rotate(calc(var(--a) * -1))");
    has("-skew-x-[5deg]", "skewX(-5deg)");
    // unchanged
    has("text-[22px]", "font-size: 22px");
    has("bg-[url(/a.png)]", "background-image: url(/a.png)");
    has("content-['a:b']", "--kb-content: 'a:b'");
    has("w-[calc(100%/3)]", "width: calc(100%/3)");
}

/// `transition-[…]`: a bracketed property list. Produced nothing before.
#[test]
fn transition_with_a_property_list() {
    let r = only_rule("transition-[width]");
    assert!(r.contains("transition-property: width") && r.contains("var(--kb-duration, 150ms)"), "{r}");
    assert!(only_rule("transition-[opacity,transform]").contains("transition-property: opacity, transform"));
    for class in ["transition-[width;color:red]", "transition-[]", "transition-[a{b}]"] {
        assert!(rules(class).is_empty(), "{class} must produce nothing, got {:?}", rules(class));
    }
}

/// Tailwind CSS v4 forms that used to produce nothing.
#[test]
fn tailwind_v4_syntax() {
    let has = |class: &str, decl: &str| {
        let r = only_rule(class);
        assert!(r.contains(decl), "{class}: expected `{decl}` in {r}");
    };
    has("p-4!", "padding: 16px !important");
    has("hover:bg-blue-6!", "!important");
    has("p-(--gap)", "padding: var(--gap)");
    has("text-(length:--size)", "font-size: var(--size)");
    has("text-(color:--ink)", "color: var(--ink)");
    has("bg-(--brand)/50", "color-mix(in srgb, var(--brand) 50%, transparent)");
    has("bg-[#c7a25d]/40", "rgba(199,162,93,0.4)");
    has("bg-[#fff]/50", "rgba(255,255,255,0.5)");
    has("text-[rgb(0_0_0)]/25", "color-mix(in srgb, rgb(0 0 0) 25%, transparent)");
    for class in ["w-[10px]/50", "bg-[url(/a.png)]/50", "p-(gap)", "bg-(--a b)"] {
        assert!(rules(class).is_empty(), "{class} must produce nothing, got {:?}", rules(class));
    }
}

#[test]
fn native_evaluates_custom_and_max_breakpoints() {
    let t: crate::theme::ThemeConfig = serde_json::from_str(THEME).unwrap();
    let at = |class: &str, width: f64| crate::resolve_style::resolve_style(class, &t, "light", false, width);
    assert!(at("max-md:p-4", 500.0).contains_key("padding"));
    assert!(!at("max-md:p-4", 800.0).contains_key("padding"));
    assert!(at("3xl:p-4", 2000.0).contains_key("padding"));
    assert!(!at("3xl:p-4", 1500.0).contains_key("padding"));
    assert!(!at("hovr:p-4", 800.0).contains_key("padding"));
    assert!(!at("@container/main", 800.0).contains_key("containerName"));
}
