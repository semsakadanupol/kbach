use super::color::{color_value, is_length};
use super::{decl, resolve_length, Declaration};
use crate::parser::ParsedClass;
use crate::theme::ThemeConfig;

/// Named radius sizes, checked before `resolve_length`, so `rounded-lg`, `rounded-4` and
/// `rounded-[10px]` all work.
fn radius_size(key: &str) -> Option<&'static str> {
    Some(match key {
        "none" => "0px",
        // Tailwind v4.3's radius scale (`--radius-*`). `sm` moved from v3's
        // 0.125rem to 0.25rem in v4; v3's value is now `xs`.
        "xs" => "0.125rem",
        "sm" => "0.25rem",
        "md" => "0.375rem",
        "lg" => "0.5rem",
        "xl" => "0.75rem",
        "2xl" => "1rem",
        "3xl" => "1.5rem",
        "4xl" => "2rem",
        "full" => "9999px",
        _ => return None,
    })
}

/// A number border width (`border-2`, `border-t-4`, `border-x-8`, `divide-x-2`) is that many px in
/// Tailwind, not a spacing step. It doesn't depend on the theme: changing spacing must not change
/// border widths.
pub(super) fn border_width_px(parsed: &ParsedClass) -> Option<String> {
    let value = parsed.value.as_deref()?;
    if parsed.negative || parsed.is_arbitrary {
        return None;
    }
    let n: f64 = value.parse().ok()?;
    (n >= 0.0).then(|| format!("{n}px"))
}

/// `t`/`r`/`b`/`l` -> the CSS side for bare `border-t` … (1px solid, like bare `border`).
fn border_side_property(side: &str) -> Option<&'static str> {
    Some(match side {
        "t" => "border-top",
        "r" => "border-right",
        "b" => "border-bottom",
        "l" => "border-left",
        _ => return None,
    })
}

/// A per-side border value (width, style or color, as in `border_value`) for a side prefix like
/// "border-top": `border-t-*`, `border-r-*`, `border-b-*`, `border-l-*`. The bare `border-t` … are
/// handled by `border_value`.
fn border_side_value(theme: &ThemeConfig, parsed: &ParsedClass, side_property: &str) -> Option<Vec<Declaration>> {
    let value = parsed.value.as_deref()?;
    if parsed.is_arbitrary {
        // A length is a width; anything else is a color, as in `border_value`.
        if is_length(parsed, value) {
            return Some(vec![decl(&format!("{side_property}-width"), value)]);
        }
        return color_value(theme, parsed).map(|v| vec![decl(&format!("{side_property}-color"), &v)]);
    }
    if value.parse::<f64>().is_ok() {
        return border_width_px(parsed).map(|v| vec![decl(&format!("{side_property}-width"), &v)]);
    }
    if matches!(value, "solid" | "dashed" | "dotted" | "double" | "hidden" | "none") {
        return Some(vec![decl(&format!("{side_property}-style"), value)]);
    }
    // color_value's own opacity-suffix handling (`border-t-blue-6/50`) is
    // what this reuses it for.
    color_value(theme, parsed).map(|v| vec![decl(&format!("{side_property}-color"), &v)])
}

/// Same shape as `border_side_value`, but for the two-sides-at-once
/// `border-x-*`/`border-y-*` shorthands.
fn border_axis_value(theme: &ThemeConfig, parsed: &ParsedClass, side_a: &str, side_b: &str) -> Option<Vec<Declaration>> {
    let value = parsed.value.as_deref()?;
    if parsed.is_arbitrary {
        // A length is a width; anything else is a color, as in `border_value`.
        if is_length(parsed, value) {
            return Some(vec![decl(&format!("{side_a}-width"), value), decl(&format!("{side_b}-width"), value)]);
        }
        let color = color_value(theme, parsed)?;
        return Some(vec![decl(&format!("{side_a}-color"), &color), decl(&format!("{side_b}-color"), &color)]);
    }
    if value.parse::<f64>().is_ok() {
        let v = border_width_px(parsed)?;
        return Some(vec![decl(&format!("{side_a}-width"), &v), decl(&format!("{side_b}-width"), &v)]);
    }
    if matches!(value, "solid" | "dashed" | "dotted" | "double" | "hidden" | "none") {
        return Some(vec![decl(&format!("{side_a}-style"), value), decl(&format!("{side_b}-style"), value)]);
    }
    let color = color_value(theme, parsed)?;
    Some(vec![decl(&format!("{side_a}-color"), &color), decl(&format!("{side_b}-color"), &color)])
}

/// "border-*" is a width (a number), a style (a keyword) or a color (anything else), like "text-*"
/// in color.rs.
///
/// "border-collapse" and "border-separate" (table layout) also come here: "border-" is a
/// `VALUE_PREFIXES` entry, so they parse as utility="border".
fn border_value(theme: &ThemeConfig, parsed: &ParsedClass) -> Option<Vec<Declaration>> {
    let value = parsed.value.as_deref()?;

    if !parsed.is_arbitrary {
        if let Some(side) = border_side_property(value) {
            return Some(vec![decl(&format!("{side}-width"), "1px"), decl(&format!("{side}-style"), "solid")]);
        }
        // Two-side and logical borders, 1px solid like `border-t`. `border-x`/`border-y` use the
        // same sides as `border-x-2`; `border-s`/`border-e` the logical ones of `border-s-2`.
        let pair = match value {
            "x" => Some(("border-left", "border-right")),
            "y" => Some(("border-top", "border-bottom")),
            _ => None,
        };
        if let Some((a, b)) = pair {
            return Some(vec![
                decl(&format!("{a}-width"), "1px"),
                decl(&format!("{b}-width"), "1px"),
                decl(&format!("{a}-style"), "solid"),
                decl(&format!("{b}-style"), "solid"),
            ]);
        }
        let logical = match value {
            "s" => Some("border-inline-start"),
            "e" => Some("border-inline-end"),
            _ => None,
        };
        if let Some(side) = logical {
            return Some(vec![decl(&format!("{side}-width"), "1px"), decl(&format!("{side}-style"), "solid")]);
        }
        if value == "collapse" {
            return Some(vec![decl("border-collapse", "collapse")]);
        }
        if value == "separate" {
            return Some(vec![decl("border-collapse", "separate")]);
        }
        if value.parse::<f64>().is_ok() {
            return border_width_px(parsed).map(|v| vec![decl("border-width", &v)]);
        }
        if matches!(value, "solid" | "dashed" | "dotted" | "double" | "hidden" | "none") {
            return Some(vec![decl("border-style", value)]);
        }
    } else if is_length(parsed, value) {
        // An arbitrary length is a width; an arbitrary color (`border-[#050505]`, or a mode-aware
        // color already replaced with its hex) falls through to border-color below.
        return Some(vec![decl("border-width", value)]);
    }

    color_value(theme, parsed).map(|v| vec![decl("border-color", &v)])
}

/// Corner and side radius properties: "tl"/"tr"/"br"/"bl" are corners; "t"/"r"/"b"/"l" are two
/// corners each, as in Tailwind.
fn radius_properties(side: &str) -> Option<&'static [&'static str]> {
    Some(match side {
        "t" => &["border-top-left-radius", "border-top-right-radius"],
        "r" => &["border-top-right-radius", "border-bottom-right-radius"],
        "b" => &["border-bottom-right-radius", "border-bottom-left-radius"],
        "l" => &["border-top-left-radius", "border-bottom-left-radius"],
        "tl" => &["border-top-left-radius"],
        "tr" => &["border-top-right-radius"],
        "br" => &["border-bottom-right-radius"],
        "bl" => &["border-bottom-left-radius"],
        // Logical corners and sides: only different property names; the browser maps them from
        // `dir` and `writing-mode`. "s"/"e" match "t"/"r"/"b"/"l"; "ss"/"se"/"ee"/"es" match
        // "tl"/"tr"/"br"/"bl".
        "s" => &["border-start-start-radius", "border-end-start-radius"],
        "e" => &["border-start-end-radius", "border-end-end-radius"],
        "ss" => &["border-start-start-radius"],
        "se" => &["border-start-end-radius"],
        "ee" => &["border-end-end-radius"],
        "es" => &["border-end-start-radius"],
        _ => return None,
    })
}

/// For "rounded" and every side or corner: a named size first, else spacing or arbitrary.
fn resolve_radius_value(theme: &ThemeConfig, parsed: &ParsedClass) -> Option<String> {
    if !parsed.is_arbitrary {
        if let Some(value) = parsed.value.as_deref() {
            if let Some(size) = radius_size(value) {
                return Some(size.to_string());
            }
        }
    }
    resolve_length(theme, parsed)
}

/// A side or corner always has a value here: "rounded-t-" needs the dash, so a bare "rounded-t"
/// parses as utility="rounded" value="t" and resolves to nothing, as in Tailwind.
fn resolve_radius_side(theme: &ThemeConfig, parsed: &ParsedClass, side: &str) -> Option<Vec<Declaration>> {
    let properties = radius_properties(side)?;
    let value = resolve_radius_value(theme, parsed)?;
    Some(properties.iter().map(|p| decl(p, &value)).collect())
}

/// Tailwind's outline widths. A separate function from `ring_width`, though the numbers match
/// today: they're different scales.
///
/// Any whole number of px (`outline-3`, `outline-offset-6`), as in Tailwind v4.
fn outline_width_value(key: &str) -> Option<String> {
    whole_px(key)
}

/// A non-negative whole number `N` -> `"Npx"`; shared by the ring and
/// outline width scales (Tailwind v4 takes any integer for both).
pub(super) fn whole_px(key: &str) -> Option<String> {
    if key.is_empty() || !key.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    key.parse::<u32>().ok().map(|n| format!("{n}px"))
}

const OUTLINE_STYLES: &[&str] = &["solid", "dashed", "dotted", "double"];

/// The style every outline width (and bare `outline`) uses, so a width alone draws a solid outline,
/// and `outline-dashed` … change the variable.
const OUTLINE_STYLE_VAR: &str = "var(--kb-outline-style, solid)";

/// "outline-*" is a width, a style or a color, like "border-*". Bare `outline` and `outline-none`
/// are handled in `resolve()`.
fn outline_value(theme: &ThemeConfig, parsed: &ParsedClass) -> Option<Vec<Declaration>> {
    let value = parsed.value.as_deref()?;
    if parsed.is_arbitrary {
        // As in `border_value`: an arbitrary color must not become `outline-width`.
        if is_length(parsed, value) {
            return Some(vec![decl("outline-width", value)]);
        }
        return color_value(theme, parsed).map(|v| vec![decl("outline-color", &v)]);
    }
    if let Some(w) = outline_width_value(value) {
        return Some(vec![decl("outline-style", OUTLINE_STYLE_VAR), decl("outline-width", &w)]);
    }
    if OUTLINE_STYLES.contains(&value) {
        return Some(vec![decl("--kb-outline-style", value), decl("outline-style", value)]);
    }
    color_value(theme, parsed).map(|v| vec![decl("outline-color", &v)])
}

/// Negatable: `-outline-offset-2` pulls the outline inside the element
/// (the minus used to be dropped).
fn outline_offset_value(parsed: &ParsedClass) -> Option<Vec<Declaration>> {
    let value = parsed.value.as_deref()?;
    let v = if parsed.is_arbitrary { value.to_string() } else { outline_width_value(value)? };
    let v = if parsed.negative { super::negate(&v) } else { v };
    Some(vec![decl("outline-offset", &v)])
}

/// The `box-shadow` every `ring-*` and `ring-offset-*` utility writes the same way. Each utility
/// only sets its own `--kb-ring-*` variable, and `calc()`/`var()` fallbacks combine them, so it
/// doesn't matter which rule comes last (unlike gradient stops, which needed an order fix in
/// css.rs). Tailwind's shape (offset shadow, then ring shadow, then a plain `shadow-*`), in two
/// layers.
// Rings are two layers of effects.rs's BOX_SHADOW_COMPOSE, built from their own variables so every
// ring utility combines in any order: `ring-N` sets the width and the ring layer (and draws),
// `ring-offset-N` the offset width and the offset layer, and `ring-inset` and the color utilities
// only set their variable. The default ring color is `currentColor` (Tailwind v4).
const RING_SHADOW: &str = "var(--kb-ring-inset,) 0 0 0 calc(var(--kb-ring-width, 0px) + var(--kb-ring-offset-width, 0px)) var(--kb-ring-color, currentColor)";
const RING_OFFSET_SHADOW: &str = "var(--kb-ring-inset,) 0 0 0 var(--kb-ring-offset-width, 0px) var(--kb-ring-offset-color, #fff)";

fn ring_with_width(width: &str) -> Vec<Declaration> {
    vec![
        decl("--kb-ring-width", width),
        decl("--kb-ring-shadow", RING_SHADOW),
        decl("box-shadow", super::effects::BOX_SHADOW_COMPOSE),
    ]
}

/// Any whole number of px (`ring-3`, `ring-offset-6`), as in Tailwind v4.
fn ring_width(key: &str) -> Option<String> {
    whole_px(key)
}

fn ring_value(theme: &ThemeConfig, parsed: &ParsedClass) -> Option<Vec<Declaration>> {
    let value = parsed.value.as_deref()?;
    if value == "inset" {
        return Some(vec![decl("--kb-ring-inset", "inset")]);
    }
    if !parsed.is_arbitrary {
        if let Some(w) = ring_width(value) {
            return Some(ring_with_width(&w));
        }
    } else if is_length(parsed, value) {
        // `ring-[3px]`: a width, not a color (it used to set the ring color to 3px).
        return Some(ring_with_width(value));
    }
    let color = color_value(theme, parsed)?;
    Some(vec![decl("--kb-ring-color", &color)])
}

fn ring_offset_value(theme: &ThemeConfig, parsed: &ParsedClass) -> Option<Vec<Declaration>> {
    let value = parsed.value.as_deref()?;
    if !parsed.is_arbitrary {
        if let Some(w) = ring_width(value) {
            // No `box-shadow` of its own (Tailwind v4): an offset alone draws nothing; the ring
            // that uses it writes the shadow.
            return Some(vec![decl("--kb-ring-offset-width", &w), decl("--kb-ring-offset-shadow", RING_OFFSET_SHADOW)]);
        }
    }
    let color = color_value(theme, parsed)?;
    Some(vec![decl("--kb-ring-offset-color", &color)])
}

pub fn resolve(parsed: &ParsedClass, theme: &ThemeConfig) -> Option<Vec<Declaration>> {
    match parsed.utility.as_str() {
        "border" if parsed.value.is_none() => Some(vec![decl("border-width", "1px"), decl("border-style", "solid")]),
        "border" => border_value(theme, parsed),
        // Per-side width, style and color: "border-t-" … are prefixes, unlike the bare "border-t" …
        // handled by `border_value`.
        "border-t" => border_side_value(theme, parsed, "border-top"),
        "border-r" => border_side_value(theme, parsed, "border-right"),
        "border-b" => border_side_value(theme, parsed, "border-bottom"),
        "border-l" => border_side_value(theme, parsed, "border-left"),
        // Logical sides: only different property names, like the logical corners above.
        "border-s" => border_side_value(theme, parsed, "border-inline-start"),
        "border-e" => border_side_value(theme, parsed, "border-inline-end"),
        "border-x" => border_axis_value(theme, parsed, "border-left", "border-right"),
        "border-y" => border_axis_value(theme, parsed, "border-top", "border-bottom"),
        "rounded" if parsed.value.is_none() => Some(vec![decl("border-radius", "0.25rem")]),
        "rounded" => {
            let value = parsed.value.as_deref()?;
            if !parsed.is_arbitrary {
                if let Some(size) = radius_size(value) {
                    return Some(vec![decl("border-radius", size)]);
                }
            }
            resolve_length(theme, parsed).map(|v| vec![decl("border-radius", &v)])
        }
        "rounded-t" | "rounded-r" | "rounded-b" | "rounded-l" | "rounded-tl" | "rounded-tr" | "rounded-br" | "rounded-bl"
        | "rounded-s" | "rounded-e" | "rounded-ss" | "rounded-se" | "rounded-ee" | "rounded-es" => {
            resolve_radius_side(theme, parsed, &parsed.utility["rounded-".len()..])
        }
        // Bare `ring` is 1px in Tailwind v4 (v3: 3px; v3's look is `ring-3`).
        "ring" if parsed.value.is_none() => Some(ring_with_width("1px")),
        "ring" => ring_value(theme, parsed),
        "ring-offset" => ring_offset_value(theme, parsed),
        // Outlines work like Tailwind v4: every width and bare utility sets `outline-style:
        // var(--kb-outline-style, solid)` (so `outline-2` alone shows), and the style utilities set
        // the variable, so `outline-2 outline-dashed` is dashed in any order.
        "outline" if parsed.value.is_none() => {
            Some(vec![decl("outline-style", OUTLINE_STYLE_VAR), decl("outline-width", "1px")])
        }
        // An outline that is invisible normally but still shows in forced-colors (high contrast)
        // mode, where `transparent` becomes a real color: Tailwind v4's `outline-hidden`.
        // (`outline-none` removes the outline.)
        "outline" if !parsed.is_arbitrary && parsed.value.as_deref() == Some("hidden") => Some(vec![
            decl("--kb-outline-style", "none"),
            decl("outline", "2px solid transparent"),
            decl("outline-offset", "2px"),
        ]),
        // "outline-none" parses as utility="outline", value="none", since "outline-" is a prefix.
        // Tailwind v4: `outline-style: none`.
        "outline" if parsed.value.as_deref() == Some("none") => {
            Some(vec![decl("--kb-outline-style", "none"), decl("outline-style", "none")])
        }
        "outline" => outline_value(theme, parsed),
        "outline-offset" => outline_offset_value(parsed),
        _ => None,
    }
}

/// Block-axis logical borders (Tailwind v4.2): `border-bs`/`border-be` (1px solid) and
/// `border-bs-2`/`border-be-blue-6`/… Web only: called from `resolve_utility` only, so React Native
/// never gets a `border-block-start-width`.
pub fn resolve_web_only(parsed: &ParsedClass, theme: &ThemeConfig) -> Option<Vec<Declaration>> {
    match parsed.utility.as_str() {
        "border" if !parsed.is_arbitrary => {
            let side = match parsed.value.as_deref()? {
                "bs" => "border-block-start",
                "be" => "border-block-end",
                _ => return None,
            };
            Some(vec![decl(&format!("{side}-width"), "1px"), decl(&format!("{side}-style"), "solid")])
        }
        "border-bs" => border_side_value(theme, parsed, "border-block-start"),
        "border-be" => border_side_value(theme, parsed, "border-block-end"),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parser::parse_class;
    use crate::theme::ColorValue;
    use std::collections::HashMap;

    fn theme() -> ThemeConfig {
        let mut colors = HashMap::new();
        colors.insert("blue-6".to_string(), ColorValue::Plain("#2563eb".to_string()));
        ThemeConfig { colors, ..Default::default() }
    }

    #[test]
    fn bare_border_defaults_to_a_1px_solid_border() {
        let t = theme();
        assert_eq!(resolve(&parse_class("border"), &t), Some(vec![decl("border-width", "1px"), decl("border-style", "solid")]));
    }

    #[test]
    fn resolves_bare_per_side_borders() {
        let t = theme();
        assert_eq!(
            resolve(&parse_class("border-b"), &t),
            Some(vec![decl("border-bottom-width", "1px"), decl("border-bottom-style", "solid")]),
        );
        assert_eq!(
            resolve(&parse_class("border-t"), &t),
            Some(vec![decl("border-top-width", "1px"), decl("border-top-style", "solid")]),
        );
        assert_eq!(
            resolve(&parse_class("border-l"), &t),
            Some(vec![decl("border-left-width", "1px"), decl("border-left-style", "solid")]),
        );
        assert_eq!(
            resolve(&parse_class("border-r"), &t),
            Some(vec![decl("border-right-width", "1px"), decl("border-right-style", "solid")]),
        );
    }

    #[test]
    fn resolves_outline_none_despite_the_shared_outline_prefix() {
        let t = theme();
        // Tailwind v4: outline-none is outline-style: none; bare outline is 1px.
        assert_eq!(
            resolve(&parse_class("outline-none"), &t),
            Some(vec![decl("--kb-outline-style", "none"), decl("outline-style", "none")]),
        );
        assert_eq!(
            resolve(&parse_class("outline"), &t),
            Some(vec![decl("outline-style", OUTLINE_STYLE_VAR), decl("outline-width", "1px")]),
        );
        // outline-hidden: invisible, but still shown in forced-colors mode
        assert_eq!(
            resolve(&parse_class("outline-hidden"), &t),
            Some(vec![
                decl("--kb-outline-style", "none"),
                decl("outline", "2px solid transparent"),
                decl("outline-offset", "2px"),
            ]),
        );
    }

    #[test]
    fn numeric_border_value_resolves_to_width() {
        let mut t = theme();
        t.spacing.insert("2".to_string(), 2.0);
        assert_eq!(resolve(&parse_class("border-2"), &t), Some(vec![decl("border-width", "2px")]));
    }

    #[test]
    fn named_radius_size_resolves_correctly() {
        // "rounded-lg" must use the named sizes, not the spacing scale.
        let t = theme();
        assert_eq!(resolve(&parse_class("rounded-lg"), &t), Some(vec![decl("border-radius", "0.5rem")]));
        assert_eq!(resolve(&parse_class("rounded-full"), &t), Some(vec![decl("border-radius", "9999px")]));
        assert_eq!(resolve(&parse_class("rounded-none"), &t), Some(vec![decl("border-radius", "0px")]));
    }

    #[test]
    fn numeric_and_arbitrary_radius_values_still_use_the_spacing_scale_fallback() {
        let mut t = theme();
        t.spacing.insert("4".to_string(), 16.0);
        assert_eq!(resolve(&parse_class("rounded-4"), &t), Some(vec![decl("border-radius", "16px")]));
        assert_eq!(resolve(&parse_class("rounded-[10px]"), &t), Some(vec![decl("border-radius", "10px")]));
    }

    #[test]
    fn an_arbitrary_hex_border_value_resolves_to_color_not_width() {
        // An arbitrary color is a border color, not a width (`border-[#050505]`, or a mode-aware
        // color replaced with its hex).
        let t = theme();
        assert_eq!(resolve(&parse_class("border-[#050505]"), &t), Some(vec![decl("border-color", "#050505")]));
        assert_eq!(resolve(&parse_class("border-t-[#050505]"), &t), Some(vec![decl("border-top-color", "#050505")]));
        assert_eq!(
            resolve(&parse_class("border-x-[#050505]"), &t),
            Some(vec![decl("border-left-color", "#050505"), decl("border-right-color", "#050505")])
        );
        assert_eq!(resolve(&parse_class("outline-[#050505]"), &t), Some(vec![decl("outline-color", "#050505")]));

        // An arbitrary LENGTH still resolves to width, unaffected.
        assert_eq!(resolve(&parse_class("border-[3px]"), &t), Some(vec![decl("border-width", "3px")]));
        assert_eq!(resolve(&parse_class("outline-[3px]"), &t), Some(vec![decl("outline-width", "3px")]));
    }

    #[test]
    fn bare_ring_defaults_to_tailwind_v4s_1px_width() {
        // Tailwind v4: bare `ring` is 1px (v3 was 3px), default color currentColor.
        let t = theme();
        assert_eq!(
            resolve(&parse_class("ring"), &t),
            Some(ring_with_width("1px")),
        );
        assert!(RING_SHADOW.ends_with("var(--kb-ring-color, currentColor)"));
    }

    #[test]
    fn resolves_ring_width_inset_and_color() {
        let t = theme();
        assert_eq!(
            resolve(&parse_class("ring-2"), &t),
            Some(ring_with_width("2px")),
        );
        // modifier-only utilities set just their variable
        assert_eq!(resolve(&parse_class("ring-inset"), &t), Some(vec![decl("--kb-ring-inset", "inset")]));
        assert_eq!(resolve(&parse_class("ring-blue-6"), &t), Some(vec![decl("--kb-ring-color", "#2563eb")]));
        assert_eq!(resolve(&parse_class("ring-[#f00]"), &t), Some(vec![decl("--kb-ring-color", "#f00")]));
    }

    #[test]
    fn resolves_ring_offset_width_and_color() {
        let t = theme();
        assert_eq!(
            resolve(&parse_class("ring-offset-4"), &t),
            Some(vec![decl("--kb-ring-offset-width", "4px"), decl("--kb-ring-offset-shadow", RING_OFFSET_SHADOW)]),
        );
        assert_eq!(resolve(&parse_class("ring-offset-blue-6"), &t), Some(vec![decl("--kb-ring-offset-color", "#2563eb")]));
    }

    #[test]
    fn resolves_border_collapse_and_separate_despite_the_shared_border_prefix() {
        let t = theme();
        assert_eq!(resolve(&parse_class("border-collapse"), &t), Some(vec![decl("border-collapse", "collapse")]));
        assert_eq!(resolve(&parse_class("border-separate"), &t), Some(vec![decl("border-collapse", "separate")]));
    }

    #[test]
    fn resolves_per_side_border_width_style_and_color() {
        let mut t = theme();
        t.spacing.insert("2".to_string(), 2.0);
        assert_eq!(resolve(&parse_class("border-t-2"), &t), Some(vec![decl("border-top-width", "2px")]));
        assert_eq!(resolve(&parse_class("border-r-dashed"), &t), Some(vec![decl("border-right-style", "dashed")]));
        assert_eq!(resolve(&parse_class("border-b-blue-6"), &t), Some(vec![decl("border-bottom-color", "#2563eb")]));
        assert_eq!(resolve(&parse_class("border-l-[3px]"), &t), Some(vec![decl("border-left-width", "3px")]));
    }

    #[test]
    fn resolves_logical_border_sides() {
        let mut t = theme();
        t.spacing.insert("2".to_string(), 2.0);
        assert_eq!(resolve(&parse_class("border-s-2"), &t), Some(vec![decl("border-inline-start-width", "2px")]));
        assert_eq!(resolve(&parse_class("border-e-blue-6"), &t), Some(vec![decl("border-inline-end-color", "#2563eb")]));
    }

    #[test]
    fn resolves_border_x_and_y_axis_shorthands() {
        // No spacing override: border-x-2 is 2px with the default theme.
        let t = theme();
        assert_eq!(
            resolve(&parse_class("border-x-2"), &t),
            Some(vec![decl("border-left-width", "2px"), decl("border-right-width", "2px")]),
        );
        assert_eq!(
            resolve(&parse_class("border-y-blue-6"), &t),
            Some(vec![decl("border-top-color", "#2563eb"), decl("border-bottom-color", "#2563eb")]),
        );
    }

    #[test]
    fn resolves_per_corner_and_per_side_radius() {
        let t = theme();
        assert_eq!(resolve(&parse_class("rounded-tl-lg"), &t), Some(vec![decl("border-top-left-radius", "0.5rem")]));
        assert_eq!(
            resolve(&parse_class("rounded-t-full"), &t),
            Some(vec![decl("border-top-left-radius", "9999px"), decl("border-top-right-radius", "9999px")]),
        );
        assert_eq!(
            resolve(&parse_class("rounded-r-none"), &t),
            Some(vec![decl("border-top-right-radius", "0px"), decl("border-bottom-right-radius", "0px")]),
        );
        assert_eq!(resolve(&parse_class("rounded-bl-[6px]"), &t), Some(vec![decl("border-bottom-left-radius", "6px")]));
        // A bare "rounded-t" (no suffix) isn't valid Tailwind either —
        // parses as utility="rounded" value="t", no "t" key in radius_size.
        assert_eq!(resolve(&parse_class("rounded-t"), &t), None);
    }

    #[test]
    fn resolves_logical_per_side_and_per_corner_radius() {
        let t = theme();
        assert_eq!(
            resolve(&parse_class("rounded-s-lg"), &t),
            Some(vec![decl("border-start-start-radius", "0.5rem"), decl("border-end-start-radius", "0.5rem")]),
        );
        assert_eq!(
            resolve(&parse_class("rounded-e-full"), &t),
            Some(vec![decl("border-start-end-radius", "9999px"), decl("border-end-end-radius", "9999px")]),
        );
        assert_eq!(resolve(&parse_class("rounded-ss-none"), &t), Some(vec![decl("border-start-start-radius", "0px")]));
        assert_eq!(resolve(&parse_class("rounded-se-lg"), &t), Some(vec![decl("border-start-end-radius", "0.5rem")]));
        assert_eq!(resolve(&parse_class("rounded-ee-lg"), &t), Some(vec![decl("border-end-end-radius", "0.5rem")]));
        assert_eq!(resolve(&parse_class("rounded-es-lg"), &t), Some(vec![decl("border-end-start-radius", "0.5rem")]));
    }

    #[test]
    fn resolves_outline_width_style_color_and_offset() {
        let t = theme();
        // A width alone draws a visible (solid) outline, like Tailwind v4;
        // a style utility changes it through the same variable.
        assert_eq!(
            resolve(&parse_class("outline-2"), &t),
            Some(vec![decl("outline-style", OUTLINE_STYLE_VAR), decl("outline-width", "2px")]),
        );
        assert_eq!(
            resolve(&parse_class("outline-dashed"), &t),
            Some(vec![decl("--kb-outline-style", "dashed"), decl("outline-style", "dashed")]),
        );
        assert_eq!(resolve(&parse_class("outline-blue-6"), &t), Some(vec![decl("outline-color", "#2563eb")]));
        assert_eq!(resolve(&parse_class("outline-offset-4"), &t), Some(vec![decl("outline-offset", "4px")]));
        assert_eq!(resolve(&parse_class("outline-offset-[3px]"), &t), Some(vec![decl("outline-offset", "3px")]));
        // Bare/none: Tailwind v4 values (see resolves_outline_none_despite_the_shared_outline_prefix).
        assert_eq!(
            resolve(&parse_class("outline"), &t),
            Some(vec![decl("outline-style", OUTLINE_STYLE_VAR), decl("outline-width", "1px")]),
        );
        assert_eq!(
            resolve(&parse_class("outline-none"), &t),
            Some(vec![decl("--kb-outline-style", "none"), decl("outline-style", "none")]),
        );
    }

    #[test]
    fn resolves_inline_slash_opacity_on_every_border_family_color() {
        let t = theme();
        assert_eq!(resolve(&parse_class("border-blue-6/50"), &t), Some(vec![decl("border-color", "rgba(37,99,235,0.5)")]));
        assert_eq!(
            resolve(&parse_class("border-t-blue-6/50"), &t),
            Some(vec![decl("border-top-color", "rgba(37,99,235,0.5)")]),
        );
        assert_eq!(
            resolve(&parse_class("border-x-blue-6/50"), &t),
            Some(vec![
                decl("border-left-color", "rgba(37,99,235,0.5)"),
                decl("border-right-color", "rgba(37,99,235,0.5)"),
            ]),
        );
        assert_eq!(
            resolve(&parse_class("outline-blue-6/50"), &t),
            Some(vec![decl("outline-color", "rgba(37,99,235,0.5)")]),
        );
        assert_eq!(
            resolve(&parse_class("ring-blue-6/50"), &t),
            Some(vec![decl("--kb-ring-color", "rgba(37,99,235,0.5)")]),
        );
        assert_eq!(
            resolve(&parse_class("ring-offset-blue-6/50"), &t),
            Some(vec![decl("--kb-ring-offset-color", "rgba(37,99,235,0.5)")]),
        );
    }
}
