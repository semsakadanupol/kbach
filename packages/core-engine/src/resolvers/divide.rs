//! Child utilities: `divide-x`, `divide-y` and `divide-color-*` style an element's children (`> * +
//! *`), and `space-x`/`space-y` do the same with margins. The marker properties below
//! (`__divide-*`, `__space-*`) become real CSS in `css.rs` and add the child selector.
//!
//! `divide-x`/`divide-y` take a width (`divide-x-2`) and `-reverse`, besides the bare 1px, through
//! the calc() technique in `css.rs`'s `declarations_to_css`. `space-x`/`space-y` get `-reverse` the
//! same way.

use super::color::color_value;
use super::{decl, resolve_length, resolve_negatable_length, Declaration};
use crate::parser::ParsedClass;
use crate::theme::ThemeConfig;

/// For divide-x and divide-y: bare -> 1px, "reverse" -> the reverse marker, a number or arbitrary
/// value -> that width.
fn divide_width(theme: &ThemeConfig, parsed: &ParsedClass, width_marker: &str, reverse_marker: &str) -> Option<Vec<Declaration>> {
    if parsed.value.is_none() {
        return Some(vec![decl(width_marker, "1px")]);
    }
    if !parsed.is_arbitrary && parsed.value.as_deref() == Some("reverse") {
        return Some(vec![decl(reverse_marker, "1")]);
    }
    // Numeric widths are N px, like `border-N` (see `border_width_px`);
    // arbitrary values still pass through `resolve_length`.
    if parsed.is_arbitrary {
        return resolve_length(theme, parsed).map(|v| vec![decl(width_marker, &v)]);
    }
    super::border::border_width_px(parsed).map(|v| vec![decl(width_marker, &v)])
}

pub fn resolve(parsed: &ParsedClass, theme: &ThemeConfig) -> Option<Vec<Declaration>> {
    match parsed.utility.as_str() {
        "divide-x" => divide_width(theme, parsed, "__divide-x-width", "__divide-x-reverse"),
        "divide-y" => divide_width(theme, parsed, "__divide-y-width", "__divide-y-reverse"),
        // color_value handles arbitrary values and `/N` opacity (`divide-blue-6/50`).
        "divide-color" => color_value(theme, parsed).map(|v| vec![decl("__divide-color", &v)]),
        "space-x" if parsed.value.as_deref() == Some("reverse") && !parsed.is_arbitrary => {
            Some(vec![decl("__space-x-reverse", "1")])
        }
        "space-y" if parsed.value.as_deref() == Some("reverse") && !parsed.is_arbitrary => {
            Some(vec![decl("__space-y-reverse", "1")])
        }
        // Negatable (`-space-x-2`), like margin: real Tailwind generates
        // negative space-between for overlapping layouts (avatar stacks).
        "space-x" => resolve_negatable_length(theme, parsed).map(|v| vec![decl("__space-x", &v)]),
        "space-y" => resolve_negatable_length(theme, parsed).map(|v| vec![decl("__space-y", &v)]),
        // A plain `border-style`; harmless on the side divide-x/divide-y set to zero width, as in
        // Tailwind. Write the divide-x/-y class before this one; there's no sub-tier for it.
        "divide-solid" => Some(vec![decl("__divide-style", "solid")]),
        "divide-dashed" => Some(vec![decl("__divide-style", "dashed")]),
        "divide-dotted" => Some(vec![decl("__divide-style", "dotted")]),
        "divide-double" => Some(vec![decl("__divide-style", "double")]),
        "divide-none" => Some(vec![decl("__divide-style", "none")]),
        // `divide-blue-6` (Tailwind's spelling of `divide-color-blue-6`). There's no "divide-"
        // prefix (it would split `divide-x`), so the whole class arrives as one name; strip it and
        // read a color.
        other if other.starts_with("divide-") && parsed.value.is_none() => {
            let mut as_color = parsed.clone();
            as_color.value = Some(other["divide-".len()..].to_string());
            color_value(theme, &as_color).map(|v| vec![decl("__divide-color", &v)])
        }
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
        colors.insert("gray-3".to_string(), ColorValue::Plain("#d1d5db".to_string()));
        let mut spacing = HashMap::new();
        spacing.insert("4".to_string(), 16.0);
        ThemeConfig { colors, spacing, ..Default::default() }
    }

    #[test]
    fn divide_x_and_y_are_standalone_1px_defaults() {
        let t = theme();
        assert_eq!(resolve(&parse_class("divide-x"), &t), Some(vec![decl("__divide-x-width", "1px")]));
        assert_eq!(resolve(&parse_class("divide-y"), &t), Some(vec![decl("__divide-y-width", "1px")]));
    }

    #[test]
    fn resolves_divide_color_from_theme() {
        let t = theme();
        assert_eq!(resolve(&parse_class("divide-color-gray-3"), &t), Some(vec![decl("__divide-color", "#d1d5db")]));
    }

    #[test]
    fn resolves_inline_slash_opacity_on_divide_color() {
        let t = theme();
        assert_eq!(
            resolve(&parse_class("divide-color-gray-3/50"), &t),
            Some(vec![decl("__divide-color", "rgba(209,213,219,0.5)")]),
        );
    }

    #[test]
    fn resolves_space_x_and_y_from_spacing_scale() {
        let t = theme();
        assert_eq!(resolve(&parse_class("space-x-4"), &t), Some(vec![decl("__space-x", "16px")]));
        assert_eq!(resolve(&parse_class("space-y-4"), &t), Some(vec![decl("__space-y", "16px")]));
    }

    #[test]
    fn resolves_explicit_divide_width_and_reverse() {
        let t = theme();
        // N px, like border-N, not a spacing step.
        assert_eq!(resolve(&parse_class("divide-x-4"), &t), Some(vec![decl("__divide-x-width", "4px")]));
        assert_eq!(resolve(&parse_class("divide-y-2"), &t), Some(vec![decl("__divide-y-width", "2px")]));
        assert_eq!(resolve(&parse_class("divide-x-reverse"), &t), Some(vec![decl("__divide-x-reverse", "1")]));
        assert_eq!(resolve(&parse_class("divide-y-reverse"), &t), Some(vec![decl("__divide-y-reverse", "1")]));
    }

    #[test]
    fn resolves_space_x_and_y_reverse() {
        let t = theme();
        assert_eq!(resolve(&parse_class("space-x-reverse"), &t), Some(vec![decl("__space-x-reverse", "1")]));
        assert_eq!(resolve(&parse_class("space-y-reverse"), &t), Some(vec![decl("__space-y-reverse", "1")]));
    }

    #[test]
    fn resolves_divide_style_variants() {
        let t = theme();
        assert_eq!(resolve(&parse_class("divide-dashed"), &t), Some(vec![decl("__divide-style", "dashed")]));
        assert_eq!(resolve(&parse_class("divide-double"), &t), Some(vec![decl("__divide-style", "double")]));
        assert_eq!(resolve(&parse_class("divide-none"), &t), Some(vec![decl("__divide-style", "none")]));
    }
}
