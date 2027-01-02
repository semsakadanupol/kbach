//! Whole class strings: what `generate_css` returns, and how its rules sort.

use crate::*;
use serde::Deserialize;

#[derive(Deserialize)]
struct RuleIn {
    rule: String,
    order: f64,
}

#[derive(Deserialize)]
struct ResultIn {
    #[serde(rename = "className")]
    class_name: String,
    rules: Vec<RuleIn>,
}

fn parse_result(json: &str) -> ResultIn {
    serde_json::from_str(json).unwrap()
}

#[test]
fn generates_css_for_a_full_class_string() {
    let theme_json = r##"{
        "colors": { "blue-6": "#2563eb", "blue-8": "#1e40af" },
        "spacing": { "4": 16 },
        "screens": {},
        "darkMode": "attribute"
    }"##;
    let result = parse_result(&generate_css("flex items-center bg-blue-6 p-4 dark:bg-blue-8", theme_json));
    assert_eq!(result.class_name, "flex items-center bg-blue-6 p-4 dark:bg-blue-8");
    let joined = result.rules.iter().map(|r| r.rule.as_str()).collect::<Vec<_>>().join("\n");

    assert!(joined.contains(".flex { display: flex }"));
    assert!(joined.contains(".items-center { align-items: center }"));
    assert!(joined.contains(".bg-blue-6 { background-color: rgba(37,99,235,var(--bg-opacity, 1))"));
    assert!(joined.contains(".p-4 { padding: 16px }"));
    assert!(joined.contains("[data-theme=\"dark\"] .dark\\:bg-blue-8"));
}

#[test]
fn container_emits_the_base_rule_plus_a_max_width_rule_per_configured_breakpoint() {
    let theme_json = r##"{
        "colors": {},
        "spacing": {},
        "screens": { "sm": 640, "md": 768, "lg": 1024, "xl": 1280, "2xl": 1536 },
        "darkMode": "attribute"
    }"##;
    let result = parse_result(&generate_css("container", theme_json));
    assert_eq!(result.rules.len(), 6);
    let base = result.rules.iter().find(|r| r.rule == ".container { width: 100% }").expect("base rule");
    let joined = result.rules.iter().map(|r| r.rule.as_str()).collect::<Vec<_>>().join("\n");
    // Rules are sorted by `order` before they're written, so the base rule must come before
    // every step and the steps must go from narrowest to widest; otherwise a wider step's
    // `max-width` could come first and lose.
    let mut widths_in_order_order: Vec<(f64, &str)> = Vec::new();
    for width in ["640px", "768px", "1024px", "1280px", "1536px"] {
        let expected = format!("@media (min-width: {width}) {{ .container {{ max-width: {width} }} }}");
        assert!(joined.contains(&expected), "{joined}");
        let rule = result.rules.iter().find(|r| r.rule == expected).unwrap();
        assert!(rule.order > base.order, "breakpoint rung for {width} must sort after the base rule");
        widths_in_order_order.push((rule.order, width));
    }
    let mut sorted = widths_in_order_order.clone();
    sorted.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap());
    assert_eq!(widths_in_order_order, sorted, "breakpoint rungs must sort narrowest-to-widest");
}

#[test]
fn emits_both_the_animation_rule_and_its_keyframes_block() {
    let result = parse_result(&generate_css("animate-spin", r#"{"colors":{},"spacing":{}}"#));
    assert_eq!(result.rules.len(), 2);
    let joined = result.rules.iter().map(|r| r.rule.as_str()).collect::<Vec<_>>().join("\n");
    assert!(joined.contains(".animate-spin { animation: kb-spin var(--kb-animate-duration, 1s) "));
    assert!(joined.contains("@keyframes kb-spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }"));
}

#[test]
fn an_animation_option_stays_off_the_children_and_sorts_after_the_animation() {
    let result = parse_result(&generate_css("animate-delay-200 animate-fade-in", "{}"));
    let order = |text: &str| result.rules.iter().find(|r| r.rule.contains(text)).unwrap_or_else(|| panic!("{text}")).order;
    assert!(result.rules.iter().any(|r| r.rule == "@property --kb-animate-delay { syntax: \"*\"; inherits: false }"));
    assert!(order("animation-delay: 200ms") > order("animation: kb-fade-in"));
}

#[test]
fn a_shadow_ring_transform_or_filter_stays_off_the_children() {
    // else `ring-1` in a `shadow-2xl` box draws the box's shadow too, and `translate-y-1` in a
    // `translate-x-4` one moves sideways again
    for (class, variable) in [
        ("shadow-2xl", "--kb-shadow"),
        ("shadow-[#333]", "--kb-shadow-color"),
        ("inset-shadow-sm", "--kb-inset-shadow"),
        ("inset-ring-2", "--kb-inset-ring-shadow"),
        ("ring-1", "--kb-ring-shadow"),
        ("ring-inset", "--kb-ring-inset"),
        ("hover:ring-offset-2", "--kb-ring-offset-width"),
        ("translate-x-4", "--kb-translate-x"),
        ("scale-50", "--kb-scale-x"),
        ("rotate-x-45", "--kb-rotate-x"),
        ("skew-x-3", "--kb-skew-x"),
        ("blur-sm", "--kb-blur"),
        ("drop-shadow-lg", "--kb-drop-shadow"),
        ("backdrop-saturate-50", "--kb-backdrop-saturate"),
        // `outline-none` on a popup would take the focus ring off every button in it
        ("outline-none", "--kb-outline-style"),
        ("outline-hidden", "--kb-outline-style"),
        ("outline-dashed", "--kb-outline-style"),
    ] {
        let rules = parse_result(&generate_css(class, r#"{"colors":{},"spacing":{"4":16}}"#)).rules;
        let property = format!("@property {variable} {{ syntax: \"*\"; inherits: false }}");
        assert!(rules.iter().any(|r| r.rule == property), "{class}: {:?}", rules.iter().map(|r| &r.rule).collect::<Vec<_>>());
    }
    // a stagger's step is for the children
    assert!(!parse_result(&generate_css("stagger-100", "{}")).rules.iter().any(|r| r.rule.starts_with("@property")));
}

#[test]
fn the_narrower_class_sorts_later_whichever_comes_first() {
    for (wide, narrow) in [
        ("p-4", "px-2"), ("px-4", "pl-2"), ("p-4", "pt-safe"), ("m-4", "mx-auto"), ("mx-4", "ms-2"), ("scroll-m-4", "scroll-mt-2"),
        ("inset-0", "inset-x-2"), ("inset-x-0", "left-2"), ("rounded-lg", "rounded-t-sm"), ("rounded-t-lg", "rounded-tl-sm"),
        ("border-2", "border-x-4"), ("border-x-2", "border-l-4"), ("border-[red]", "border-t-[blue]"), ("border-b", "border-dashed"), ("border-dashed", "border-b-dotted"),
        ("size-4", "w-2"), ("gap-4", "gap-x-2"), ("overflow-hidden", "overflow-x-auto"), ("overscroll-none", "overscroll-x-auto"),
        ("translate-4", "translate-x-2"), ("scale-50", "scale-x-75"), ("skew-3", "skew-x-6"), ("border-spacing-2", "border-spacing-x-4"),
        ("flex-1", "grow-0"), ("flex-1", "basis-4"), ("col-span-2", "col-start-2"), ("row-span-2", "row-end-4"), ("text-[14px]/[20px]", "leading-8"),
        ("place-items-center", "items-start"), ("place-content-center", "justify-between"), ("place-content-center", "content-start"), ("place-self-center", "self-start"),
        ("truncate", "whitespace-normal"), ("truncate", "overflow-visible"), ("line-clamp-2", "block"), ("sr-only", "p-2"),
        ("divide-y", "divide-dashed"), ("space-x-2", "ml-4"), ("space-x-2", "m-0"), ("divide-dashed", "border-solid"),
    ] {
        for written in [format!("{wide} {narrow}"), format!("{narrow} {wide}"), format!("dark:hover:{wide} dark:hover:{narrow}")] {
            let rules = parse_result(&generate_css(&written, "{}")).rules;
            let classes: Vec<&str> = written.split(' ').collect();
            let order = |class: &str| {
                let alone = parse_result(&generate_css(class, "{}")).rules;
                let own = alone.iter().find(|r| !r.rule.starts_with("@property")).unwrap_or_else(|| panic!("{class}"));
                rules.iter().find(|r| r.rule == own.rule).unwrap().order
            };
            let (wide_class, narrow_class) = if classes[0].ends_with(wide) { (classes[0], classes[1]) } else { (classes[1], classes[0]) };
            assert!(order(wide_class) < order(narrow_class), "{written}");
        }
    }
}

#[test]
fn a_variant_and_an_own_class_beat_a_narrower_one() {
    let order = |class: &str| parse_result(&generate_css(class, r#"{"compose":{"btn":"border-t-dashed"}}"#)).rules.last().unwrap().order;
    assert!(order("dark:hover:p-4") > order("dark:pl-8"));
    assert!(order("dark:active:p-4") > order("dark:hover:pl-8"));
    assert!(order("first:odd:p-4") > order("first:pl-8"));
    assert!(order("btn") < order("border-2"), "a compose name's narrowest class is under the element's widest");
    assert!(order("btn") < order("divide-y"));
}

#[test]
fn stagger_writes_a_rule_per_child_and_keeps_its_variants() {
    let rules: Vec<String> = parse_result(&generate_css("md:stagger-100", r#"{"screens":{"md":768}}"#)).rules.into_iter().map(|r| r.rule).collect();
    assert_eq!(rules.len(), 13);
    assert!(rules.iter().all(|r| r.starts_with("@media (min-width: 768px) { ")), "{rules:?}");
    assert!(rules.iter().any(|r| r.contains(".md\\:stagger-100 > *:nth-child(2) { animation-delay: ")), "{rules:?}");
    assert!(rules.iter().any(|r| r.contains(" > *:nth-child(n+13) { ")), "{rules:?}");
}

#[test]
fn an_anchored_popup_sorts_below_every_other_class() {
    let result = parse_result(&generate_css("absolute anchored/menu", "{}"));
    let order = |text: &str| result.rules.iter().find(|r| r.rule.contains(text)).unwrap().order;
    assert!(order("position-anchor: --menu") < order(".absolute"));
}

#[test]
fn prose_styles_plain_elements_below_any_class_of_theirs() {
    let result = parse_result(&generate_css("text-sm prose", "{}"));
    let find = |start: &str| result.rules.iter().find(|r| r.rule.starts_with(start)).unwrap_or_else(|| panic!("no {start}"));
    let order = find(".text-sm {").order;
    assert!(result.rules.iter().filter(|r| r.rule.starts_with(".prose")).all(|r| r.order < order));
    assert!(find(".prose {").rule.contains("max-width: 65ch"));
    let heading = &find(".prose :where(h1):not(:where(.not-prose, .not-prose *)) {").rule;
    assert!(heading.contains("font-size: 2.25em"), "{heading}");
    find(".prose :where(li):not(:where(.not-prose, .not-prose *))::marker {");
    find(".prose > :where(:first-child)");
    // everything the reset takes the look of, but form controls
    for tag in ["h1", "h6", "p", "a", "ul", "ol", "img", "video", "table"] {
        let named = |rule: &str| rule.split(":where(").nth(1).is_some_and(|s| s.split(')').next().unwrap().split(", ").any(|el| el == tag));
        assert!(result.rules.iter().any(|r| named(&r.rule)), "{tag}");
    }
}

#[test]
fn prose_takes_variants_sizes_and_expo_webs_selectors() {
    let rules = |class: &str| parse_result(&generate_css(class, r#"{"screens":{"md":768}}"#)).rules.into_iter().map(|r| r.rule).collect::<Vec<_>>();
    assert!(rules("md:prose").iter().all(|r| r.starts_with("@media (min-width: 768px) { .md\\:prose")));
    assert_eq!(rules("prose-lg"), [".prose-lg { font-size: 1.125rem }"]);
    assert!(rules("prose-slate").is_empty() && rules("-prose").is_empty() && rules("not-prose").is_empty());
    let attribute = parse_result(&generate_css_attr("prose", "{}"));
    assert!(attribute.rules.iter().any(|r| r.rule.starts_with("[data-kb~=\"prose\"][data-kb] :where(p, ul, ol, dl):not(:where([data-kb~=\"not-prose\"],")));
}

#[test]
fn scroll_state_variants_query_the_container() {
    let rule = |class: &str| parse_result(&generate_css(class, "{}")).rules.first().map(|r| r.rule.clone());
    assert_eq!(rule("stuck:underline").as_deref(), Some("@container scroll-state(stuck) { .stuck\\:underline { text-decoration-line: underline } }"));
    assert!(rule("stuck-top:underline").unwrap().starts_with("@container scroll-state(stuck: top) {"));
    assert!(rule("snapped-x:underline").unwrap().starts_with("@container scroll-state(snapped: x) {"));
    assert!(rule("not-scrollable-bottom:underline").unwrap().starts_with("@container not scroll-state(scrollable: bottom) {"));
    assert!(rule("@container-scroll-state").unwrap().contains("container-type: scroll-state"));
    assert_eq!(rule("stuck-x:underline"), None);
}

#[test]
fn text_outlines_and_gradients() {
    let rule = |class: &str| parse_result(&generate_css(class, r##"{"colors":{"blue-6":"#2563eb"}}"##)).rules.first().map(|r| r.rule.clone()).unwrap_or_default();
    assert!(rule("text-stroke").contains("-webkit-text-stroke-width: 1px; paint-order: stroke fill"));
    assert!(rule("text-stroke-0.5").contains("-webkit-text-stroke-width: 0.5px"));
    assert!(rule("text-stroke-[0.05em]").contains("-webkit-text-stroke-width: 0.05em"));
    assert!(rule("text-stroke-blue-6/50").contains("-webkit-text-stroke-color: rgba(37,99,235,0.5)"), "{}", rule("text-stroke-blue-6/50"));
    assert!(rule("text-gradient").contains("-webkit-background-clip: text; background-clip: text; color: transparent"));
    assert_eq!(rule("text-stroke-nope"), "");
}

// Custom keyframes from kbach.config.js (extend.keyframes + extend.animation), as the JS side sends
// them. Added in July 2026 in the old TypeScript engine and lost in the Rust rewrite; restored here.
#[test]
fn config_keyframes_and_animations_emit_their_own_keyframes_block() {
    let theme = r#"{"keyframes":{"wiggle":"0%, 100% { transform: rotate(-3deg) } 50% { transform: rotate(3deg) }"},
        "animation":{"wiggle":"wiggle 1s ease-in-out infinite","spin-slow":"spin 3s linear infinite"}}"#;
    let rules = |class: &str| parse_result(&generate_css(class, theme)).rules.into_iter().map(|r| r.rule).collect::<Vec<_>>();

    // animate-<name>: the animation, and its keyframes under its own name
    let wiggle = rules("animate-wiggle");
    assert_eq!(wiggle.len(), 2);
    assert!(wiggle.contains(&"@keyframes wiggle { 0%, 100% { transform: rotate(-3deg) } 50% { transform: rotate(3deg) } }".to_string()));
    assert!(wiggle.contains(&".animate-wiggle { animation: wiggle 1s ease-in-out infinite }".to_string()));

    // with a variant, and with an arbitrary value naming the config keyframes
    assert!(rules("hover:animate-wiggle").iter().any(|r| r.starts_with("@keyframes wiggle ")));
    let arbitrary = rules("animate-[wiggle_2s_linear]");
    assert!(arbitrary.iter().any(|r| r.starts_with("@keyframes wiggle ")));
    assert!(arbitrary.iter().any(|r| r.contains("animation: wiggle 2s linear")));

    // a config animation built on a built-in name runs Kbach's own keyframes
    let slow = rules("animate-spin-slow");
    assert!(slow.iter().any(|r| r.contains("animation: kb-spin 3s linear infinite")));
    assert!(slow.iter().any(|r| r.starts_with("@keyframes kb-spin ")));

    // keyframes the config doesn't define: the animation, no block
    assert_eq!(rules("animate-[shake_1s]").len(), 1);
}

#[test]
fn arbitrary_animations_naming_a_built_in_run_kbachs_keyframes() {
    let result = parse_result(&generate_css("animate-[spin_3s_linear_infinite]", r#"{}"#));
    let joined = result.rules.iter().map(|r| r.rule.as_str()).collect::<Vec<_>>().join("\n");
    assert!(joined.contains("animation: kb-spin 3s linear infinite"));
    assert!(joined.contains("@keyframes kb-spin "));
}

#[test]
fn skips_unknown_classes_without_panicking() {
    let result = parse_result(&generate_css("totally-unknown-class", r#"{"colors":{},"spacing":{}}"#));
    assert!(result.rules.is_empty());
}

#[test]
fn returns_original_class_string_and_no_rules_for_unparseable_theme_json() {
    let result = parse_result(&generate_css("flex", "not json"));
    assert_eq!(result.class_name, "flex");
    assert!(result.rules.is_empty());
}

#[test]
fn expands_mode_aware_colors_into_light_and_dark_rules_and_returns_the_expanded_class_name() {
    let theme_json = r##"{
        "colors": { "surface": { "light": "#f9fafb", "dark": "#111827" } },
        "spacing": {},
        "screens": {},
        "darkMode": "attribute"
    }"##;
    let result = parse_result(&generate_css("bg-surface", theme_json));

    // The returned className must be the expanded text; "bg-surface" would match neither rule
    // below.
    assert_eq!(result.class_name, "bg-[#f9fafb] dark:bg-[#111827]");

    let joined = result.rules.iter().map(|r| r.rule.as_str()).collect::<Vec<_>>().join("\n");
    assert!(joined.contains("#f9fafb"));
    assert!(joined.contains("[data-theme=\"dark\"]"));
    assert!(joined.contains("#111827"));
}

#[test]
fn wasm_resolve_style_json_gives_a_react_native_style_object() {
    let theme_json = r##"{
        "colors": { "blue-6": "#2563eb", "blue-8": "#1e40af" },
        "spacing": { "4": 16 },
        "screens": { "sm": 640 },
        "darkMode": "attribute"
    }"##;

    let light = resolve_style_json("flex bg-blue-6 dark:bg-blue-8 p-4", theme_json, "light", false, 400.0);
    let parsed: serde_json::Value = serde_json::from_str(&light).unwrap();
    assert_eq!(parsed["display"], "flex");
    assert_eq!(parsed["backgroundColor"], "#2563eb");
    assert_eq!(parsed["padding"], 16.0);

    let dark = resolve_style_json("bg-blue-6 dark:bg-blue-8", theme_json, "dark", false, 400.0);
    let parsed: serde_json::Value = serde_json::from_str(&dark).unwrap();
    assert_eq!(parsed["backgroundColor"], "#1e40af");

    // Breakpoints follow the width passed in.
    let narrow = resolve_style_json("sm:flex", theme_json, "light", false, 400.0);
    assert_eq!(narrow, "{}");
    let wide = resolve_style_json("sm:flex", theme_json, "light", false, 800.0);
    let parsed: serde_json::Value = serde_json::from_str(&wide).unwrap();
    assert_eq!(parsed["display"], "flex");
}

#[test]
fn generate_css_expands_variant_groups_into_the_classname_and_its_rules() {
    // hover:(…) and a nested dark:(… hover:…): the className handed back is the flat one
    // (what kb() puts on the element), and each flat class has its rule
    let theme_json = r##"{
        "colors": { "blue-6": "#2563eb", "blue-8": "#1e40af", "white": "#ffffff" },
        "spacing": { "4": 16 },
        "screens": {},
        "darkMode": "class"
    }"##;
    let result = parse_result(&generate_css("p-4 hover:(bg-blue-8 text-white) dark:(bg-blue-6 hover:bg-blue-8)", theme_json));
    assert_eq!(result.class_name, "p-4 hover:bg-blue-8 hover:text-white dark:bg-blue-6 dark:hover:bg-blue-8");
    let joined = result.rules.iter().map(|r| r.rule.as_str()).collect::<Vec<_>>().join("\n");
    assert!(joined.contains(r".hover\:bg-blue-8:hover"), "{joined}");
    assert!(joined.contains(r".hover\:text-white:hover"), "{joined}");
    assert!(joined.contains(r".dark\:hover\:bg-blue-8:hover"), "{joined}");
    assert!(!joined.contains(r"\("), "no rule for the group itself: {joined}");
    assert_eq!(expand_groups("md:(p-4 hover:(bg-blue-8))"), "md:p-4 md:hover:bg-blue-8");
}

#[test]
fn a_built_in_breakpoint_the_theme_replaced_gets_no_rule() {
    // theme.screens replaces sm…2xl: a built-in name it left out is unknown, like any unknown
    // variant (no rule, so it's flagged), and native agrees (resolve_style.rs, the JS port).
    let theme_json = r##"{ "colors": {}, "spacing": {}, "screens": { "tablet": 768, "desktop": 1280 }, "darkMode": "media" }"##;
    for class in ["md:flex", "sm:p-4", "2xl:hidden", "max-md:flex", "min-md:flex", "not-md:flex", "md:max-desktop:flex"] {
        let result = parse_result(&generate_css(class, theme_json));
        assert!(result.rules.is_empty(), "{class}: {:?}", result.rules.iter().map(|r| &r.rule).collect::<Vec<_>>());
    }
    let tablet = parse_result(&generate_css("tablet:flex max-desktop:p-4", theme_json));
    let joined = tablet.rules.iter().map(|r| r.rule.as_str()).collect::<Vec<_>>().join("\n");
    assert!(joined.contains("@media (min-width: 768px)"), "{joined}");
    assert!(joined.contains("@media (width < 1280px)"), "{joined}");
    // the theme's own breakpoints are what the container ladder steps through
    let container = parse_result(&generate_css("container", theme_json));
    let ladder = container.rules.iter().map(|r| r.rule.as_str()).collect::<Vec<_>>().join("\n");
    assert!(!ladder.contains("min-width: 0px") && !ladder.contains("640px"), "{ladder}");
}

#[test]
fn generate_css_writes_a_compose_names_classes_under_its_own_selector() {
    // kbach.config.js's `compose` (compose.rs): the name stays the className, and its rules
    // are its classes' rules for the name's own text, variants and all
    let theme_json = r##"{
        "colors": { "blue-6": "#2563eb", "blue-7": "#1d4ed8", "white": "#ffffff" },
        "spacing": { "2": 8, "4": 16, "8": 32 },
        "screens": { "md": 768 },
        "darkMode": "class",
        "compose": {
            "btn": "px-4 py-2 rounded-lg",
            "btn-primary": "btn bg-blue-6 text-white hover:(bg-blue-7) dark:bg-blue-7"
        }
    }"##;
    let result = parse_result(&generate_css("btn-primary md:btn px-8", theme_json));
    assert_eq!(result.class_name, "btn-primary md:btn px-8");
    let joined = result.rules.iter().map(|r| r.rule.as_str()).collect::<Vec<_>>().join("\n");
    assert!(joined.contains(".btn-primary { padding-left: 16px; padding-right: 16px }"), "{joined}");
    assert!(joined.contains(r".btn-primary:hover { background-color"), "{joined}");
    assert!(joined.contains(r".dark .btn-primary { background-color"), "{joined}");
    assert!(joined.contains(r"@media (min-width: 768px) { .md\:btn { padding-top: 8px; padding-bottom: 8px } }"), "{joined}");
    assert!(!joined.contains(r".bg-blue-6"), "no rule under a composed class's own name: {joined}");

    // the element's own px-8 sorts after btn-primary's px-4, written before or after it
    let order_of = |needle: &str| result.rules.iter().find(|r| r.rule.starts_with(needle)).map(|r| r.order).unwrap();
    assert!(order_of(".btn-primary { padding-left") < order_of(".px-8"));
    // but a compose rule stays in its variant's tier: above every plain base class
    let md = result.rules.iter().find(|r| r.rule.contains(r".md\:btn { padding-top")).unwrap().order;
    assert!(md > order_of(".px-8"));

    // the data-kb~= form, for Expo Web
    let attr = parse_result(&generate_css_attr("hover:btn", theme_json));
    let joined = attr.rules.iter().map(|r| r.rule.as_str()).collect::<Vec<_>>().join("\n");
    assert!(joined.contains(r#"[data-kb~="hover:btn"][data-kb]:hover { padding-left: 16px"#), "{joined}");
}

#[test]
fn generate_css_attr_emits_data_kb_attribute_selectors_instead_of_class_selectors() {
    let theme_json = r##"{
        "colors": { "blue-6": "#2563eb", "blue-8": "#1e40af" },
        "spacing": { "4": 16 },
        "screens": {},
        "darkMode": "attribute"
    }"##;
    let result = parse_result(&generate_css_attr("flex bg-blue-6 hover:bg-blue-8", theme_json));
    assert_eq!(result.class_name, "flex bg-blue-6 hover:bg-blue-8");
    let joined = result.rules.iter().map(|r| r.rule.as_str()).collect::<Vec<_>>().join("\n");

    assert!(joined.contains("[data-kb~=\"flex\"][data-kb] { display: flex }"));
    assert!(joined.contains("[data-kb~=\"hover:bg-blue-8\"][data-kb]:hover"));
    // No `.class`-shaped selectors should leak into attribute mode.
    assert!(!joined.contains(".flex {"));
    assert!(!joined.contains(".hover"));
}

#[test]
fn default_colors_has_no_duplicate_keys() {
    let mut keys: Vec<&str> = theme::DEFAULT_COLORS.iter().map(|(k, _)| *k).collect();
    let before = keys.len();
    keys.sort_unstable();
    keys.dedup();
    assert_eq!(keys.len(), before, "DEFAULT_COLORS has a duplicate key");
}
