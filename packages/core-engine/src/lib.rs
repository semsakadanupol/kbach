mod calc;
mod compose;
mod css;
mod groups;
mod narrowness;
mod parser;
mod registry;
mod resolve_style;
mod resolvers;
mod suggest;
mod theme;

use serde::Serialize;
use std::collections::BTreeMap;
use wasm_bindgen::prelude::*;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GenerateCssResult {
    /// The class string with mode-aware colors expanded: "bg-surface" becomes "bg-[#f9fafb]
    /// dark:bg-[#111827]". The caller must put THIS on the element: the rules match the expanded
    /// text.
    class_name: String,
    rules: Vec<css::BuiltRule>,
}

/// Which selectors the rules get.
#[derive(Debug, Clone, Copy, PartialEq)]
enum Selectors {
    /// `.bg-blue-6`, for the web.
    Class,
    /// `[data-kb~="bg-blue-6"]`, for kbach-react-native on Expo Web: react-native-web doesn't pass
    /// `className` to the page but does pass `dataSet`, so elements get `dataSet={{ kb: className }}`.
    /// See `css::SelectorMode`.
    Attribute,
}

/// Resolves every class in `class_string` against `theme_json` and returns `{ className, rules: [{
/// rule, order }] }`, one call per class string. `order` lets the TypeScript side insert each rule
/// at the right place in the stylesheet (see `packages/react/src/kb.ts`), so same-specificity rules
/// don't depend on render order.
///
/// `theme_json` is a JSON `ThemeConfig`. A theme that doesn't parse returns the class string with
/// no rules, instead of panicking.
fn resolve_class_string(class_string: &str, theme_json: &str, selectors: Selectors) -> String {
    let Some(theme) = theme::parse_theme_cached(theme_json) else {
        return to_json(&GenerateCssResult { class_name: class_string.to_string(), rules: vec![] });
    };

    // Expand variant groups (groups.rs), then mode-aware color names into a light and dark class
    // pair, before splitting into classes: everything after, including the className returned, sees
    // plain classes.
    let flat = groups::expand_variant_groups(class_string);
    let class_name = resolvers::expand_mode_aware_color_classes(&flat, &theme);

    let rules = class_name
        .split_whitespace()
        .flat_map(|class| rules_for_class(class, &theme, selectors))
        .collect();

    to_json(&GenerateCssResult { class_name, rules })
}

fn to_json(result: &GenerateCssResult) -> String {
    serde_json::to_string(result).unwrap_or_else(|_| r#"{"className":"","rules":[]}"#.to_string())
}

/// The rules for one class: a utility's own, or, for a compose name (compose.rs), every rule of its
/// classes, built for the name's own text (`.md\:btn:hover`) and sorted just before a plain class
/// of its tier.
fn rules_for_class(
    class: &str,
    theme: &theme::ThemeConfig,
    selectors: Selectors,
) -> Vec<css::BuiltRule> {
    let Some(members) = compose::expand_compose_token(class, theme) else {
        return rules_for_utility(class, None, theme, selectors);
    };
    resolvers::expand_mode_aware_color_classes(&members.join(" "), theme)
        .split_whitespace()
        .flat_map(|member| rules_for_utility(member, Some(class), theme, selectors))
        .collect()
}

/// One utility's rules. `compose_name` is the name it's part of, if any: the selector is built for
/// that name instead of the utility's own text.
fn rules_for_utility(
    utility: &str,
    compose_name: Option<&str>,
    theme: &theme::ThemeConfig,
    selectors: Selectors,
) -> Vec<css::BuiltRule> {
    let mut parsed = parser::parse_class(utility);
    let Some(declarations) = resolvers::resolve_utility(&parsed, theme) else {
        return Vec::new();
    };

    // What the declarations need beside them: an animation's `@keyframes`, and `@property` for a
    // variable that must not reach the children.
    let mut rules = Vec::new();
    for (name, body) in resolvers::animation_keyframes(&declarations, theme) {
        rules.push(css::build_keyframes_rule(&name, &body));
    }
    for name in resolvers::uninherited_variables(&declarations) {
        rules.push(css::build_property_rule(name));
    }

    // (only the selector reads `original`: resolving is done above)
    if let Some(name) = compose_name {
        parsed.original = name.to_string();
    }

    let build = |parsed: &parser::ParsedClass, declarations: &[resolvers::Declaration]| match selectors {
        Selectors::Class => css::build_rule(parsed, declarations, theme),
        Selectors::Attribute => css::build_rule_for_attribute(parsed, declarations, theme),
    };
    let Some(own_rule) = build(&parsed, &declarations) else {
        return rules;
    };

    let first_own = rules.len();
    // "stagger-*" gives each child its own delay.
    for (child, delay) in resolvers::stagger_rules(&parsed) {
        rules.extend(build(&child, &delay));
    }
    // "container" also needs its `max-width` steps (see `css::container_breakpoint_rules`).
    if parsed.utility == "container" {
        rules.extend(match selectors {
            Selectors::Class => css::container_breakpoint_rules(&parsed, theme, own_rule.order),
            Selectors::Attribute => {
                css::container_breakpoint_rules_for_attribute(&parsed, theme, own_rule.order)
            }
        });
    }
    rules.push(own_rule);
    // "prose" styles the elements in its box.
    if parsed.utility == "prose" && parsed.value.is_none() {
        rules.extend(match selectors {
            Selectors::Class => css::prose_rules(&parsed, theme),
            Selectors::Attribute => css::prose_rules_for_attribute(&parsed, theme),
        });
    }

    if compose_name.is_some() {
        for rule in &mut rules[first_own..] {
            rule.order -= compose::ORDER_OFFSET;
        }
    }
    rules
}

#[wasm_bindgen]
pub fn generate_css(class_string: &str, theme_json: &str) -> String {
    resolve_class_string(class_string, theme_json, Selectors::Class)
}

/// `generate_css` with `[data-kb~="..."]` selectors (see `Selectors::Attribute`).
#[wasm_bindgen]
pub fn generate_css_attr(class_string: &str, theme_json: &str) -> String {
    resolve_class_string(class_string, theme_json, Selectors::Attribute)
}

/// Resolves `class_string` to a flat React Native style object as JSON. kbach-react-native's JS
/// engine is a copy of this (its parity test compares the two), and the docs' playground and class
/// tables call it for their React Native previews.
#[wasm_bindgen]
pub fn resolve_style_json(class_string: &str, theme_json: &str, color_scheme: &str, pressed: bool, width: f64) -> String {
    resolve_style::resolve_style_json(class_string, theme_json, color_scheme, pressed, width)
}

/// `class_string` with its variant groups expanded (`hover:(a b)` → `hover:a hover:b`, groups.rs),
/// nothing resolved: for the tools that put the flat classes into source or the page (the Vite
/// plugin's transform, the Next.js loader, the CDN script). Unchanged when it has no group.
#[wasm_bindgen]
pub fn expand_groups(class_string: &str) -> String {
    groups::expand_variant_groups(class_string)
}

/// "Did you mean …?" for a class that resolves to nothing: a Tailwind CSS
/// shade mapped to Kbach's (`bg-blue-500` → `bg-blue-6`), else a one-edit
/// typo fix. Empty string when there's no suggestion, or the class already
/// resolves. See suggest.rs. Used by the Vite/PostCSS plugin's
/// unknown-class warning and kbach-vscode's quick fix.
#[wasm_bindgen]
pub fn suggest_class(token: &str, theme_json: &str) -> String {
    theme::parse_theme_cached(theme_json).and_then(|t| suggest::suggest_class(token, &t)).unwrap_or_default()
}

/// `theme::DEFAULT_COLORS` as a flat JSON object, for `scripts/generate-palette.mjs` at build time
/// (through the Node build, which needs no async init). Sorted by name, so the output is the same
/// every time.
#[wasm_bindgen]
pub fn default_colors_json() -> String {
    let map: BTreeMap<&str, &str> = theme::DEFAULT_COLORS.iter().copied().collect();
    serde_json::to_string(&map).unwrap_or_else(|_| "{}".to_string())
}

#[cfg(test)]
mod tests;
