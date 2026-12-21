use super::{decl, resolve_percent, Declaration};
use crate::parser::{color_with_opacity, parse_alpha, Alpha, ParsedClass};
use crate::theme::{ColorValue, ThemeConfig};

/// A named theme color as a plain hex string. Mode-aware colors ({ light, dark }) are replaced
/// before this runs (`expand_mode_aware_color_classes` on the web,
/// `substitute_mode_aware_color_token` on native), so finding one here means a use neither covers
/// (a `ring-` or `decoration-` color); it's treated as unknown rather than guessing a mode.
pub(super) fn lookup_hex<'a>(theme: &'a ThemeConfig, key: &str) -> Option<&'a str> {
    // CSS's `inherit` (`text-inherit`, `bg-inherit`, `border-inherit` …): like `current`, a value
    // every color utility takes, but a CSS keyword, not a palette color (native skips it; see
    // `native_hex_color`). A theme color named "inherit" still wins.
    if key == "inherit" && !theme.colors.contains_key(key) {
        return Some("inherit");
    }
    match theme.colors.get(key)? {
        ColorValue::Plain(hex) => Some(hex.as_str()),
        ColorValue::ModeAware { .. } => None,
    }
}

/// Splits a `/N` opacity off a color (`bg-orange-5/50`). Not the `bg-opacity-*` utility below,
/// which works through a CSS variable (see `color_value`).
///
/// Every Tailwind v4 form (parser.rs `parse_alpha`): `/50`, `/2.5`, `/[0.37]`, `/[37%]`, `/(--o)`.
/// Splits at the first `/` (color names have none), so `/[calc(1/2)]` stays whole.
pub(super) fn split_opacity(value: &str) -> (&str, Option<Alpha>) {
    if let Some((name, opacity_text)) = value.split_once('/') {
        if let Some(alpha) = parse_alpha(opacity_text) {
            return (name, Some(alpha));
        }
    }
    (value, None)
}

/// Looks up a named color and bakes a `/N` opacity into `rgba(...)`. Arbitrary values are used as
/// they are (`bg-[#fff]/50` is mixed by parser.rs). `color_declarations` uses this; an `rgba(...)`
/// skips its hex split, so a slash opacity and a `bg-opacity-*` on the same element don't combine.
/// `native_hex_color` (resolvers/mod.rs) uses it too.
pub(super) fn color_value(theme: &ThemeConfig, parsed: &ParsedClass) -> Option<String> {
    let value = parsed.value.as_deref()?;
    if parsed.is_arbitrary {
        return Some(value.to_string());
    }
    let (name, opacity) = split_opacity(value);
    let hex = lookup_hex(theme, name)?;
    Some(match opacity {
        // A hex color with a known opacity is a plain `rgba(...)`. Any other color (a CSS-variable
        // color such as the CDN's `rgb(var(--kb-color-card))`, a config color like `red` or `rgb(10
        // 20 30)`, `currentColor`), and any runtime opacity (`/(--o)`), goes through `color-mix`,
        // as Tailwind v4 does. `inherit` can't be mixed, so it stays. Native removes the mix again
        // (resolve_style.rs `rn_style_value`).
        Some(alpha) if hex != "inherit" => color_with_opacity(hex, &alpha),
        _ => hex.to_string(),
    })
}

fn hex_to_rgb(hex: &str) -> Option<(u8, u8, u8)> {
    // The slicing below assumes one byte per character; refuse non-ASCII (`bg-[#café1]`) so a slice
    // can't land inside a character and panic.
    if !hex.is_ascii() {
        return None;
    }
    match hex.len() {
        6 => Some((
            u8::from_str_radix(&hex[0..2], 16).ok()?,
            u8::from_str_radix(&hex[2..4], 16).ok()?,
            u8::from_str_radix(&hex[4..6], 16).ok()?,
        )),
        3 => {
            let expand = |c: char| u8::from_str_radix(&c.to_string().repeat(2), 16).ok();
            let mut chars = hex.chars();
            Some((expand(chars.next()?)?, expand(chars.next()?)?, expand(chars.next()?)?))
        }
        _ => None,
    }
}

/// A color declaration that combines with opacity: a hex value becomes `rgba(r,g,b,var(--x-opacity,
/// 1))`, so a `bg-opacity-*` on the same element can set `--bg-opacity`. A non-hex value ("red",
/// "rgb(...)") is used as is.
fn color_declarations(theme: &ThemeConfig, parsed: &ParsedClass, css_property: &str, opacity_var: &str) -> Option<Vec<Declaration>> {
    let value = color_value(theme, parsed)?;
    if let Some(hex) = value.strip_prefix('#') {
        if let Some((r, g, b)) = hex_to_rgb(hex) {
            return Some(vec![decl(css_property, &format!("rgba({r},{g},{b},var({opacity_var}, 1))"))]);
        }
    }
    Some(vec![decl(css_property, &value)])
}

/// Length units, only for telling an arbitrary `text-[...]` size from a color (see `resolve_text`).
/// Not every CSS unit; the rare ones aren't listed.
const LENGTH_UNITS: &[&str] = &["px", "rem", "em", "%", "vh", "vw"];

/// True if `value` looks like a CSS length (a number, maybe with a unit like "20px", "1.5rem",
/// "100%") rather than a color. For prefixes that take either: `text-[...]` here,
/// `border-[...]`/`outline-[...]` in `border.rs`.
pub(super) fn looks_like_length(value: &str) -> bool {
    let without_unit = LENGTH_UNITS.iter().find_map(|u| value.strip_suffix(u)).unwrap_or(value);
    if without_unit.parse::<f64>().is_ok() {
        return true;
    }
    // calc(), clamp(), min() or max() over lengths: `clamp(1rem, 2vw, 3rem)`. A color function
    // never takes these.
    let is_math = ["calc(", "clamp(", "min(", "max("].iter().any(|f| value.starts_with(f));
    is_math && MATH_LENGTH_UNITS.iter().any(|u| contains_number_with_unit(value, u))
}

/// Units that mark a calc()/clamp()/min()/max() as a length.
const MATH_LENGTH_UNITS: &[&str] = &[
    "px", "rem", "em", "%", "vh", "vw", "vmin", "vmax", "dvh", "dvw", "svh", "svw", "lvh", "lvw", "ch", "ex", "lh", "cqw", "cqh", "cqi", "cqb",
];

/// Whether `value` has a digit directly followed by `unit`, and not by
/// more letters: "2vw" in "clamp(1rem,2vw,3rem)".
fn contains_number_with_unit(value: &str, unit: &str) -> bool {
    let bytes = value.as_bytes();
    let mut from = 0;
    while let Some(i) = value[from..].find(unit).map(|i| i + from) {
        let before_is_digit = i > 0 && bytes[i - 1].is_ascii_digit();
        let after_ends = bytes.get(i + unit.len()).is_none_or(|b| !b.is_ascii_alphabetic());
        if before_is_digit && after_ends {
            return true;
        }
        from = i + 1;
    }
    false
}

/// Whether an arbitrary value is a size rather than a color, for the utilities that take either
/// (`text-`, `border-`, `outline-`, `ring-`, `stroke-` …). A type hint decides
/// (`text-[length:var(--x)]`, `border-[color:var(--x)]`); without one, the value's shape does.
pub(super) fn is_length(parsed: &ParsedClass, value: &str) -> bool {
    match parsed.type_hint.as_deref() {
        Some("length" | "size" | "line-width" | "percentage" | "number" | "integer" | "absolute-size" | "relative-size") => true,
        Some(_) => false,
        None => looks_like_length(value),
    }
}

/// Whether an arbitrary value is a color, for the utilities whose bracket value is otherwise a
/// whole shadow (`shadow-[…]`, `inset-shadow-[…]`, `drop-shadow-[…]`, `text-shadow-[…]`). A
/// `color:` hint decides (`shadow-(color:--c)`); without one, a hex, a color function or a color
/// keyword is a color. A bare `var()` is not: `shadow-(--s)` is a shadow.
pub(super) fn is_color(parsed: &ParsedClass, value: &str) -> bool {
    const FUNCTIONS: &[&str] = &["rgb(", "rgba(", "hsl(", "hsla(", "hwb(", "lab(", "lch(", "oklab(", "oklch(", "color(", "color-mix("];
    match parsed.type_hint.as_deref() {
        Some("color") => true,
        Some(_) => false,
        None => {
            let keyword = !value.is_empty()
                && value.bytes().all(|b| b.is_ascii_alphabetic())
                && !matches!(value, "none" | "inherit" | "initial" | "unset" | "revert");
            value.starts_with('#') || FUNCTIONS.iter().any(|f| value.starts_with(f)) || keyword
        }
    }
}

/// Whether an arbitrary `bg-[...]` value is an image: an `image:`/`url:` hint,
/// or a url()/image-set()/*-gradient() value.
fn is_image(parsed: &ParsedClass, value: &str) -> bool {
    match parsed.type_hint.as_deref() {
        Some("image" | "url") => true,
        Some(_) => false,
        None => value.starts_with("url(") || value.starts_with("image-set(") || value.contains("gradient("),
    }
}

fn resolve_text(parsed: &ParsedClass, theme: &ThemeConfig) -> Option<Vec<Declaration>> {
    // "text-" is a size, alignment, wrap, overflow, bare "shadow" or color. The keyword sets are
    // checked first; anything else is a color. Bare "text-shadow" parses as utility="text"
    // value="shadow"; "text-shadow-" with a dash is effects.rs's utility.
    if !parsed.is_arbitrary {
        if let Some(value) = parsed.value.as_deref() {
            if let Some(size) = super::typography::text_size(value) {
                // Tailwind v4: each size carries its own default line-height.
                let mut decls = vec![decl("font-size", size)];
                if let Some(lh) = super::typography::text_size_line_height(value) {
                    decls.push(decl("line-height", &format!("var(--kb-leading, {lh})")));
                }
                return Some(decls);
            }
            // `text-sm/6`: the size with its own line-height. Set straight,
            // as Tailwind CSS does (no --kb-leading: the class says both).
            if let Some((size, leading)) = super::typography::split_size_leading(value) {
                let lh = super::typography::size_leading_web(leading)?;
                return Some(vec![decl("font-size", size), decl("line-height", &lh)]);
            }
            if let Some(align) = super::typography::text_align(value) {
                return Some(vec![decl("text-align", align)]);
            }
            if let Some(wrap) = super::typography::text_wrap(value) {
                return Some(vec![decl("text-wrap", wrap)]);
            }
            if value == "shadow" {
                return Some(vec![decl("text-shadow", &super::effects::text_shadow_default())]);
            }
            // `text-stroke`: a 1px outline (`text-stroke-*` is below).
            if value == "stroke" {
                return Some(text_stroke_width("1px"));
            }
            // The background painted through the letters: `text-gradient bg-linear-to-r from-… to-…`.
            if value == "gradient" && lookup_hex(theme, value).is_none() {
                return Some(vec![decl("background-clip", "text"), decl("color", "transparent")]);
            }
            if value == "ellipsis" {
                return Some(vec![decl("text-overflow", "ellipsis")]);
            }
            if value == "clip" {
                return Some(vec![decl("text-overflow", "clip")]);
            }
        }
    } else if let Some(value) = parsed.value.as_deref() {
        // An arbitrary length (`text-[20px]`) is a font size, checked before the color fallback. A
        // color never parses as a number or a number with a length unit.
        if is_length(parsed, value) {
            // `text-[14px]/[20px]`: the size with its line-height.
            let mut decls = vec![decl("font-size", value)];
            if let Some(leading) = parsed.modifier.as_deref() {
                decls.push(decl("line-height", &super::typography::size_leading_web(leading)?));
            }
            return Some(decls);
        }
        if parsed.modifier.is_some() {
            return None;
        }
    }
    color_declarations(theme, parsed, "color", "--text-opacity")
}

/// An outline around letters. `paint-order` draws it behind the fill, so it doesn't eat into them.
/// Every browser reads the `-webkit-` name.
fn text_stroke_width(width: &str) -> Vec<Declaration> {
    vec![decl("-webkit-text-stroke-width", width), decl("paint-order", "stroke fill")]
}

/// `text-stroke-2`, `text-stroke-0.5`, `text-stroke-[0.05em]`: the width; anything else is a color.
fn resolve_text_stroke(parsed: &ParsedClass, theme: &ThemeConfig) -> Option<Vec<Declaration>> {
    let value = parsed.value.as_deref()?;
    if parsed.negative {
        return None;
    }
    if parsed.is_arbitrary && is_length(parsed, value) {
        return Some(text_stroke_width(value));
    }
    if !parsed.is_arbitrary && value.parse::<f64>().is_ok_and(|n| n.is_finite() && n >= 0.0) {
        return Some(text_stroke_width(&format!("{value}px")));
    }
    color_value(theme, parsed).map(|c| vec![decl("-webkit-text-stroke-color", &c)])
}

fn stroke_width_value(key: &str) -> Option<&'static str> {
    Some(match key {
        "0" => "0",
        "1" => "1",
        "2" => "2",
        _ => return None,
    })
}

pub fn resolve(parsed: &ParsedClass, theme: &ThemeConfig) -> Option<Vec<Declaration>> {
    match parsed.utility.as_str() {
        // An arbitrary `url(...)`, gradient or image-set() is a background image, not a color, and
        // so are the type hints: `bg-[image:...]`, `bg-[length:...]`/`bg-[size:...]`
        // (background-size), `bg-[position:...]`. Anything else keeps the color path.
        "bg" if parsed.is_arbitrary && parsed.value.as_deref().is_some_and(|v| is_image(parsed, v)) => {
            Some(vec![decl("background-image", parsed.value.as_deref()?)])
        }
        "bg" if parsed.is_arbitrary && matches!(parsed.type_hint.as_deref(), Some("length" | "size" | "bg-size" | "percentage")) => {
            Some(vec![decl("background-size", parsed.value.as_deref()?)])
        }
        "bg" if parsed.is_arbitrary && parsed.type_hint.as_deref() == Some("position") => {
            Some(vec![decl("background-position", parsed.value.as_deref()?)])
        }
        "bg" => color_declarations(theme, parsed, "background-color", "--bg-opacity"),
        "text" => resolve_text(parsed, theme),
        "text-stroke" => resolve_text_stroke(parsed, theme),
        "bg-opacity" => resolve_percent(parsed).map(|v| vec![decl("--bg-opacity", &v)]),
        "text-opacity" => resolve_percent(parsed).map(|v| vec![decl("--text-opacity", &v)]),
        // caret-color and accent-color have no opacity utility, so a plain lookup, like border
        // colors.
        "caret" => color_value(theme, parsed).map(|v| vec![decl("caret-color", &v)]),
        "accent" if !parsed.is_arbitrary && parsed.value.as_deref() == Some("auto") => Some(vec![decl("accent-color", "auto")]),
        "accent" => color_value(theme, parsed).map(|v| vec![decl("accent-color", &v)]),
        // SVG fill and stroke: a color, or the "none" keyword.
        "fill" if parsed.value.as_deref() == Some("none") => Some(vec![decl("fill", "none")]),
        "fill" => color_value(theme, parsed).map(|v| vec![decl("fill", &v)]),
        "stroke-width" => {
            let value = parsed.value.as_deref()?;
            if parsed.is_arbitrary {
                return Some(vec![decl("stroke-width", value)]);
            }
            stroke_width_value(value).map(|v| vec![decl("stroke-width", v)])
        }
        "stroke" if parsed.value.as_deref() == Some("none") => Some(vec![decl("stroke", "none")]),
        // `stroke-[2.5]`, `stroke-[3px]`, `stroke-[length:var(--w)]`: a width,
        // not a color (they used to write `stroke: 2.5`).
        "stroke" if parsed.is_arbitrary && parsed.value.as_deref().is_some_and(|v| is_length(parsed, v)) => {
            Some(vec![decl("stroke-width", parsed.value.as_deref()?)])
        }
        // `stroke-2` (Tailwind's spelling): any whole number is a stroke width.
        "stroke" if !parsed.is_arbitrary && parsed.value.as_deref().is_some_and(|v| !v.is_empty() && v.bytes().all(|b| b.is_ascii_digit())) => {
            Some(vec![decl("stroke-width", parsed.value.as_deref()?)])
        }
        "stroke" => color_value(theme, parsed).map(|v| vec![decl("stroke", &v)]),
        // scrollbar-thumb-* and scrollbar-track-* (scrollbar-color): each sets its own variable and
        // both write the shorthand with both, so setting one side keeps the other (or its `auto`
        // fallback), like `border-spacing-x`/`-y` in interactivity.rs.
        "scrollbar-thumb" => {
            let v = color_value(theme, parsed)?;
            Some(vec![
                decl("--kb-scrollbar-thumb", &v),
                decl("scrollbar-color", "var(--kb-scrollbar-thumb, auto) var(--kb-scrollbar-track, auto)"),
            ])
        }
        "scrollbar-track" => {
            let v = color_value(theme, parsed)?;
            Some(vec![
                decl("--kb-scrollbar-track", &v),
                decl("scrollbar-color", "var(--kb-scrollbar-thumb, auto) var(--kb-scrollbar-track, auto)"),
            ])
        }
        _ => None,
    }
}

/// Turns a mode-aware color name (a `{ light, dark }` theme color) into a light and dark class pair
/// before splitting: "bg-surface" -> "bg-[#f9fafb] dark:bg-[#111827]". Everything after only sees
/// hex values.
pub fn expand_mode_aware_color_classes(class_string: &str, theme: &ThemeConfig) -> String {
    class_string
        .split_whitespace()
        .map(|token| expand_token(token, theme))
        .collect::<Vec<_>>()
        .join(" ")
}

fn expand_token(token: &str, theme: &ThemeConfig) -> String {
    let mut segments: Vec<&str> = token.split(':').collect();
    let base = segments.pop().unwrap_or(token);
    let modifier_prefix = if segments.is_empty() { String::new() } else { format!("{}:", segments.join(":")) };

    match expand_base(base, theme) {
        // A class that already has `dark:` on a mode-aware color (`dark:bg-surface`) isn't split
        // into a pair, which would give `dark:dark:...`. The dark side replaces the name, and every
        // variant stays as written.
        Some((_, dark)) if segments.contains(&"dark") => format!("{modifier_prefix}{dark}"),
        Some((light, dark)) => format!("{modifier_prefix}{light} {modifier_prefix}dark:{dark}"),
        None => token.to_string(),
    }
}

// The only prefixes a mode-aware color name works with, on both engines; shared through
// `find_mode_aware_color`.
const MODE_AWARE_COLOR_PREFIXES: [&str; 3] = ["bg-", "text-", "border-"];

/// Finds a `bg-`/`text-`/`border-` class (maybe with `!`) that names a mode-aware color, and
/// returns the prefix (with the `!`) and both hex values. Shared by `expand_base` (web, both sides)
/// and `substitute_mode_aware_color_token` (native, one side). A `/N` opacity is split off before
/// the lookup and returned too, so `bg-surface/50` finds `surface`.
fn find_mode_aware_color<'a>(base: &'a str, theme: &'a ThemeConfig) -> Option<(String, Option<Alpha>, &'a str, &'a str)> {
    let (important, rest) = match base.strip_prefix('!') {
        Some(r) => ("!", r),
        None => ("", base),
    };
    for prefix in MODE_AWARE_COLOR_PREFIXES {
        let Some(after_prefix) = rest.strip_prefix(prefix) else { continue };
        let (name, opacity) = split_opacity(after_prefix);
        if let Some(ColorValue::ModeAware { light, dark }) = theme.colors.get(name) {
            return Some((format!("{important}{prefix}"), opacity, light.as_str(), dark.as_str()));
        }
    }
    None
}

/// Bakes an optional opacity into `hex` as `rgba(...)`, the same way `color_value` does, so both
/// sides of a mode-aware color get the same opacity. Returns `hex` unchanged with no opacity or
/// when it isn't a `#` value. The result goes back into a class (`bg-[…]`), so the spaces of a
/// `color-mix(...)` (a runtime opacity, `bg-surface/(--o)`) become underscores.
fn apply_opacity_to_hex(hex: &str, opacity: Option<&Alpha>) -> String {
    match opacity {
        Some(alpha) if hex.strip_prefix('#').and_then(hex_to_rgb).is_some() => color_with_opacity(hex, alpha).replace(' ', "_"),
        _ => hex.to_string(),
    }
}

fn expand_base(base: &str, theme: &ThemeConfig) -> Option<(String, String)> {
    let (prefix, opacity, light, dark) = find_mode_aware_color(base, theme)?;
    Some((
        format!("{prefix}[{}]", apply_opacity_to_hex(light, opacity.as_ref())),
        format!("{prefix}[{}]", apply_opacity_to_hex(dark, opacity.as_ref())),
    ))
}

/// The native version of `expand_mode_aware_color_classes`, used by `resolve_style_with_warnings`.
/// The web needs both sides in the stylesheet; native knows the mode when it resolves, so the name
/// becomes the one hex for `color_scheme`.
///
/// Variants on the class stay as written, `dark:` included; `native_modifier_state` still decides
/// whether the class applies. So `dark:bg-surface` in light mode becomes `dark:bg-[<light hex>]`,
/// which is then filtered out anyway.
///
/// This is what makes `bg-<name>` work on native for a color from kbach.config.js's `dark` block.
pub fn substitute_mode_aware_color_token(token: &str, theme: &ThemeConfig, color_scheme: &str) -> String {
    let mut segments: Vec<&str> = token.split(':').collect();
    let base = segments.pop().unwrap_or(token);
    let modifier_prefix = if segments.is_empty() { String::new() } else { format!("{}:", segments.join(":")) };

    match find_mode_aware_color(base, theme) {
        Some((prefix, opacity, light, dark)) => {
            let hex = if color_scheme == "dark" { dark } else { light };
            format!("{modifier_prefix}{prefix}[{}]", apply_opacity_to_hex(hex, opacity.as_ref()))
        }
        None => token.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parser::parse_class;
    use std::collections::HashMap;

    fn theme_with_colors() -> ThemeConfig {
        let mut colors = HashMap::new();
        colors.insert("blue-6".to_string(), ColorValue::Plain("#2563eb".to_string()));
        colors.insert(
            "surface".to_string(),
            ColorValue::ModeAware { light: "#f9fafb".to_string(), dark: "#111827".to_string() },
        );
        ThemeConfig { colors, ..Default::default() }
    }

    #[test]
    fn resolves_bg_color_as_an_opacity_composable_rgba() {
        let theme = theme_with_colors();
        let decls = resolve(&parse_class("bg-blue-6"), &theme).unwrap();
        assert_eq!(decls, vec![decl("background-color", "rgba(37,99,235,var(--bg-opacity, 1))")]);
    }

    #[test]
    fn resolves_bg_opacity_to_a_custom_property() {
        let theme = theme_with_colors();
        let decls = resolve(&parse_class("bg-opacity-50"), &theme).unwrap();
        assert_eq!(decls, vec![decl("--bg-opacity", "0.5")]);
    }

    #[test]
    fn resolves_inline_slash_opacity_on_bg_to_a_baked_rgba() {
        let theme = theme_with_colors();
        let decls = resolve(&parse_class("bg-blue-6/50"), &theme).unwrap();
        // No var(--bg-opacity, ...) wrapper: a slash opacity is already a full rgba() string.
        assert_eq!(decls, vec![decl("background-color", "rgba(37,99,235,0.5)")]);
    }

    #[test]
    fn resolves_inline_slash_opacity_on_fill_stroke_caret_accent() {
        let theme = theme_with_colors();
        assert_eq!(resolve(&parse_class("fill-blue-6/50"), &theme), Some(vec![decl("fill", "rgba(37,99,235,0.5)")]));
        assert_eq!(resolve(&parse_class("stroke-blue-6/50"), &theme), Some(vec![decl("stroke", "rgba(37,99,235,0.5)")]));
        assert_eq!(resolve(&parse_class("caret-blue-6/50"), &theme), Some(vec![decl("caret-color", "rgba(37,99,235,0.5)")]));
        assert_eq!(resolve(&parse_class("accent-blue-6/50"), &theme), Some(vec![decl("accent-color", "rgba(37,99,235,0.5)")]));
    }

    #[test]
    fn hex_to_rgb_rejects_non_ascii_instead_of_panicking() {
        // "café1" is 6 bytes but 5 chars — byte-slicing this without an
        // ASCII check panics on a non-char-boundary index.
        assert_eq!(hex_to_rgb("café1"), None);
        assert_eq!(hex_to_rgb("é"), None);
    }

    #[test]
    fn slash_opacity_at_0_and_100_produces_valid_rgba_bounds() {
        let theme = theme_with_colors();
        assert_eq!(resolve(&parse_class("bg-blue-6/0"), &theme), Some(vec![decl("background-color", "rgba(37,99,235,0)")]));
        assert_eq!(resolve(&parse_class("bg-blue-6/100"), &theme), Some(vec![decl("background-color", "rgba(37,99,235,1)")]));
    }

    #[test]
    fn an_opacity_suffix_over_100_or_non_numeric_is_not_treated_as_opacity() {
        let theme = theme_with_colors();
        // "6/150" is not a color and over 100 is not an opacity: unresolved, not clamped.
        assert_eq!(resolve(&parse_class("bg-blue-6/150"), &theme), None);
    }

    #[test]
    fn slash_opacity_on_a_non_hex_theme_color_uses_color_mix() {
        let mut colors = HashMap::new();
        colors.insert("brand".to_string(), ColorValue::Plain("red".to_string()));
        let theme = ThemeConfig { colors, ..Default::default() };
        // "red" can't be split into channels, so the opacity goes through color-mix, as in Tailwind
        // v4.
        assert_eq!(
            color_value(&theme, &parse_class("bg-brand/50")),
            Some("color-mix(in srgb, red 50%, transparent)".to_string()),
        );
    }

    #[test]
    fn resolves_text_size_before_falling_back_to_color() {
        let theme = theme_with_colors();
        // Tailwind v4: each size carries its default line-height, overridable by leading-*.
        assert_eq!(
            resolve(&parse_class("text-lg"), &theme),
            Some(vec![decl("font-size", "1.125rem"), decl("line-height", "var(--kb-leading, calc(1.75 / 1.125))")]),
        );
        assert_eq!(
            resolve(&parse_class("text-6xl"), &theme),
            Some(vec![decl("font-size", "3.75rem"), decl("line-height", "var(--kb-leading, 1)")]),
        );
        assert_eq!(resolve(&parse_class("text-center"), &theme), Some(vec![decl("text-align", "center")]));
        assert_eq!(
            resolve(&parse_class("text-blue-6"), &theme),
            Some(vec![decl("color", "rgba(37,99,235,var(--text-opacity, 1))")]),
        );
    }

    #[test]
    fn resolves_text_wrap_before_falling_back_to_color() {
        let theme = theme_with_colors();
        assert_eq!(resolve(&parse_class("text-balance"), &theme), Some(vec![decl("text-wrap", "balance")]));
        assert_eq!(resolve(&parse_class("text-nowrap"), &theme), Some(vec![decl("text-wrap", "nowrap")]));
    }

    #[test]
    fn resolves_an_arbitrary_font_size_instead_of_misreading_it_as_a_color() {
        // An arbitrary font size must not become a color.
        let theme = theme_with_colors();
        assert_eq!(resolve(&parse_class("text-[20px]"), &theme), Some(vec![decl("font-size", "20px")]));
        assert_eq!(resolve(&parse_class("text-[1.5rem]"), &theme), Some(vec![decl("font-size", "1.5rem")]));
        assert_eq!(resolve(&parse_class("text-[100%]"), &theme), Some(vec![decl("font-size", "100%")]));
        // A real arbitrary color must still resolve as a color, unaffected.
        assert_eq!(resolve(&parse_class("text-[#ff0000]"), &theme), Some(vec![decl("color", "rgba(255,0,0,var(--text-opacity, 1))")]));
        assert_eq!(resolve(&parse_class("text-[red]"), &theme), Some(vec![decl("color", "red")]));
    }

    #[test]
    fn resolves_text_ellipsis_clip_and_logical_alignment() {
        let theme = theme_with_colors();
        assert_eq!(resolve(&parse_class("text-ellipsis"), &theme), Some(vec![decl("text-overflow", "ellipsis")]));
        assert_eq!(resolve(&parse_class("text-clip"), &theme), Some(vec![decl("text-overflow", "clip")]));
        assert_eq!(resolve(&parse_class("text-start"), &theme), Some(vec![decl("text-align", "start")]));
        assert_eq!(resolve(&parse_class("text-end"), &theme), Some(vec![decl("text-align", "end")]));
    }

    #[test]
    fn non_hex_arbitrary_color_is_used_as_is_without_opacity_composition() {
        let theme = theme_with_colors();
        assert_eq!(resolve(&parse_class("bg-[red]"), &theme), Some(vec![decl("background-color", "red")]));
    }

    #[test]
    fn resolves_an_arbitrary_background_image_instead_of_misreading_it_as_a_color() {
        // An arbitrary url(...) is a background image, not a color.
        let theme = theme_with_colors();
        assert_eq!(
            resolve(&parse_class("bg-[url(/hero.png)]"), &theme),
            Some(vec![decl("background-image", "url(/hero.png)")]),
        );
        // A real arbitrary color must still resolve as a color, unaffected.
        assert_eq!(resolve(&parse_class("bg-[#112233]"), &theme).unwrap()[0].property, "background-color");
    }

    #[test]
    fn expands_a_mode_aware_color_into_a_light_dark_pair() {
        let theme = theme_with_colors();
        let expanded = expand_mode_aware_color_classes("bg-surface p-4", &theme);
        assert_eq!(expanded, "bg-[#f9fafb] dark:bg-[#111827] p-4");
    }

    #[test]
    fn expands_a_mode_aware_color_with_an_inline_opacity_suffix() {
        // The opacity is split off before the mode-aware lookup, so `bg-surface/50` expands.
        let theme = theme_with_colors();
        let expanded = expand_mode_aware_color_classes("bg-surface/50 p-4", &theme);
        assert_eq!(expanded, "bg-[rgba(249,250,251,0.5)] dark:bg-[rgba(17,24,39,0.5)] p-4");
    }

    #[test]
    fn substitutes_the_dark_side_in_place_for_a_token_that_already_has_an_explicit_dark_modifier() {
        let theme = theme_with_colors();
        // An explicit `dark:` on a mode-aware color takes the dark side in place, not a broken
        // "dark:dark:" pair.
        let expanded = expand_mode_aware_color_classes("dark:bg-surface", &theme);
        assert_eq!(expanded, "dark:bg-[#111827]");
    }

    #[test]
    fn substitutes_the_dark_side_with_other_modifiers_still_stacked() {
        let theme = theme_with_colors();
        let expanded = expand_mode_aware_color_classes("hover:dark:bg-surface", &theme);
        assert_eq!(expanded, "hover:dark:bg-[#111827]");
    }

    #[test]
    fn native_substitution_picks_the_dark_hex_in_dark_mode() {
        let theme = theme_with_colors();
        assert_eq!(substitute_mode_aware_color_token("bg-surface", &theme, "dark"), "bg-[#111827]");
    }

    #[test]
    fn native_substitution_preserves_an_important_marker() {
        let theme = theme_with_colors();
        assert_eq!(substitute_mode_aware_color_token("!bg-surface", &theme, "dark"), "!bg-[#111827]");
    }

    #[test]
    fn native_substitution_still_swaps_an_explicit_dark_modifier_to_match_the_current_scheme() {
        // `dark:bg-surface` in light mode takes the light hex (for `color_scheme`); the class is
        // then filtered out by `native_modifier_state`.
        let theme = theme_with_colors();
        assert_eq!(substitute_mode_aware_color_token("dark:bg-surface", &theme, "light"), "dark:bg-[#f9fafb]");
    }

    #[test]
    fn resolves_caret_and_accent_color_without_opacity_composition() {
        let theme = theme_with_colors();
        assert_eq!(resolve(&parse_class("caret-blue-6"), &theme), Some(vec![decl("caret-color", "#2563eb")]));
        assert_eq!(resolve(&parse_class("accent-blue-6"), &theme), Some(vec![decl("accent-color", "#2563eb")]));
        assert_eq!(resolve(&parse_class("caret-[#f00]"), &theme), Some(vec![decl("caret-color", "#f00")]));
    }

    #[test]
    fn resolves_scrollbar_thumb_and_track_as_composed_scrollbar_color() {
        let theme = theme_with_colors();
        assert_eq!(
            resolve(&parse_class("scrollbar-thumb-blue-6"), &theme),
            Some(vec![
                decl("--kb-scrollbar-thumb", "#2563eb"),
                decl("scrollbar-color", "var(--kb-scrollbar-thumb, auto) var(--kb-scrollbar-track, auto)"),
            ]),
        );
        assert_eq!(
            resolve(&parse_class("scrollbar-track-[#f3f4f6]"), &theme),
            Some(vec![
                decl("--kb-scrollbar-track", "#f3f4f6"),
                decl("scrollbar-color", "var(--kb-scrollbar-thumb, auto) var(--kb-scrollbar-track, auto)"),
            ]),
        );
    }

    #[test]
    fn resolves_svg_fill_stroke_and_stroke_width() {
        let theme = theme_with_colors();
        assert_eq!(resolve(&parse_class("fill-blue-6"), &theme), Some(vec![decl("fill", "#2563eb")]));
        assert_eq!(resolve(&parse_class("fill-none"), &theme), Some(vec![decl("fill", "none")]));
        assert_eq!(resolve(&parse_class("stroke-blue-6"), &theme), Some(vec![decl("stroke", "#2563eb")]));
        assert_eq!(resolve(&parse_class("stroke-none"), &theme), Some(vec![decl("stroke", "none")]));
        assert_eq!(resolve(&parse_class("stroke-width-2"), &theme), Some(vec![decl("stroke-width", "2")]));
        assert_eq!(resolve(&parse_class("stroke-width-[1.5]"), &theme), Some(vec![decl("stroke-width", "1.5")]));
    }
}
