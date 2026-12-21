//! Lengths that follow the device, for every utility on the spacing scale. Web only.
//!
//! - `safe`: a phone's safe area, the part its notch and home bar cover (`pt-safe`, `bottom-safe`).
//!   `-safe-or-4` is at least that much, `-safe-offset-4` that much more.
//! - `fluid`: a length that grows with the screen (`p-fluid-8`, `gap-fluid-4/8`), and
//!   `text-fluid-*`. `fluid-cq-*` grows with the container instead.
//!
//! Each works out a CSS length and hands it back to the utility as a bracket value.

use super::{decl, spacing_px, typography, Declaration};
use crate::parser::{arbitrary_modifier, trim_number, ParsedClass};
use crate::theme::ThemeConfig;

pub fn resolve(parsed: &ParsedClass, theme: &ThemeConfig) -> Option<Vec<Declaration>> {
    if parsed.is_arbitrary {
        return None;
    }
    let value = parsed.value.as_deref()?;
    if parsed.utility == "text" {
        return value.strip_prefix("fluid-").and_then(fluid_text);
    }
    if let Some(length) = screen_safe(&parsed.utility, value) {
        return with_length(parsed, theme, &parsed.utility, length);
    }
    if let Some(range) = value.strip_prefix("fluid-") {
        return with_length(parsed, theme, &parsed.utility, fluid_length(range, theme)?);
    }
    let extra = value.strip_prefix("safe")?;
    let mut out = Vec::new();
    for (utility, side) in sides(&parsed.utility)? {
        out.extend(with_length(parsed, theme, &utility, safe_length(side, extra, theme)?)?);
    }
    Some(out)
}

/// The class's declarations with `length` as its value.
fn with_length(parsed: &ParsedClass, theme: &ThemeConfig, utility: &str, length: String) -> Option<Vec<Declaration>> {
    let class = ParsedClass { utility: utility.to_string(), value: Some(length), is_arbitrary: true, ..parsed.clone() };
    super::spacing::resolve(&class, theme)
        .or_else(|| super::spacing::resolve_logical(&class, theme))
        .or_else(|| super::layout::resolve(&class, theme))
        .or_else(|| super::scroll::resolve(&class, theme))
}

/// The one-side utilities a utility covers: `px` is `pl` and `pr`. `None` for one without sides, or
/// with logical ones (`ps`): the safe area only has physical sides.
fn sides(utility: &str) -> Option<Vec<(String, &'static str)>> {
    let all = [("t", "top"), ("r", "right"), ("b", "bottom"), ("l", "left")];
    let named = |axis: &str| -> Option<Vec<&(&'static str, &'static str)>> {
        let picked: Vec<_> = all.iter().filter(|(s, _)| axis.is_empty() || axis == *s || (axis == "x" && "lr".contains(s)) || (axis == "y" && "tb".contains(s))).collect();
        (!picked.is_empty()).then_some(picked)
    };
    for family in ["scroll-p", "scroll-m", "p", "m"] {
        if let Some(sides) = utility.strip_prefix(family).and_then(named) {
            return Some(sides.into_iter().map(|(s, side)| (format!("{family}{s}"), *side)).collect());
        }
    }
    let axis = match utility {
        "inset" => "",
        "inset-x" => "x",
        "inset-y" => "y",
        "top" => "t",
        "right" => "r",
        "bottom" => "b",
        "left" => "l",
        _ => return None,
    };
    named(axis).map(|sides| sides.into_iter().map(|(_, side)| (side.to_string(), *side)).collect())
}

fn inset(side: &str) -> String {
    format!("env(safe-area-inset-{side}, 0px)")
}

/// `safe`, and what may follow it: `-or-4` (at least 4) or `-offset-4` (4 more).
fn safe_length(side: &str, extra: &str, theme: &ThemeConfig) -> Option<String> {
    if extra.is_empty() {
        return Some(inset(side));
    }
    if let Some(v) = extra.strip_prefix("-or-") {
        return Some(format!("max({}, {})", inset(side), length(v, theme)?));
    }
    let v = extra.strip_prefix("-offset-")?;
    Some(format!("calc({} + {})", inset(side), length(v, theme)?))
}

/// `h-screen-safe` (and `dvh`, `svh`, `lvh`): the screen without the safe areas. `h-safe-top` and
/// the like: the size of one, for a spacer.
fn screen_safe(utility: &str, value: &str) -> Option<String> {
    let (unit, from, to) = match utility {
        "h" | "min-h" | "max-h" => ("vh", "top", "bottom"),
        "w" | "min-w" | "max-w" => ("vw", "left", "right"),
        _ => return None,
    };
    if let Some(side) = value.strip_prefix("safe-") {
        return (side == from || side == to).then(|| inset(side));
    }
    let size = match value.strip_suffix("-safe")? {
        "screen" => format!("100d{unit}"),
        size @ ("dvh" | "svh" | "lvh") if unit == "vh" => format!("100{size}"),
        size @ ("dvw" | "svw" | "lvw") if unit == "vw" => format!("100{size}"),
        _ => return None,
    };
    Some(format!("calc({size} - {} - {})", inset(from), inset(to)))
}

/// A spacing step or a length in brackets.
fn length(value: &str, theme: &ThemeConfig) -> Option<String> {
    arbitrary_modifier(value).or_else(|| spacing_px(theme, value).filter(|px| *px >= 0.0).map(|px| format!("{px}px")))
}

/// What a fluid length grows with, and between which widths, in px.
struct Growth {
    unit: &'static str,
    from: f64,
    to: f64,
}

const SCREEN: Growth = Growth { unit: "vw", from: 320.0, to: 1280.0 };
const CONTAINER: Growth = Growth { unit: "cqi", from: 256.0, to: 768.0 };

/// `cq-8` grows with the container, anything else with the screen.
fn growth(value: &str) -> (&'static Growth, &str) {
    match value.strip_prefix("cq-") {
        Some(rest) => (&CONTAINER, rest),
        None => (&SCREEN, value),
    }
}

impl Growth {
    /// From `min` at the narrow width to `max` at the wide one, both in px. Written in `unit`
    /// (`px` or `rem`, which also follows the reader's font size).
    fn clamp(&self, min: f64, max: f64, unit: &str) -> String {
        let per_px = (max - min) / (self.to - self.from);
        let scale = if unit == "rem" { 16.0 } else { 1.0 };
        let n = |px: f64| format!("{}{unit}", trim_number(px / scale));
        let grow = trim_number(per_px * 100.0);
        let middle = format!("{} + {grow}{}", n(min - per_px * self.from), self.unit);
        // CSS wants the smaller length first; `fluid-8/4` shrinks as the screen grows
        format!("clamp({}, {middle}, {})", n(min.min(max)), n(min.max(max)))
    }
}

/// `[1rem,3rem]` or `[16px,48px]`: both lengths in px, and the unit they were written in.
fn length_pair(value: &str) -> Option<(f64, f64, &'static str)> {
    let inner = arbitrary_modifier(value)?;
    let (min, max) = inner.split_once(',')?;
    let (unit, scale) = if min.trim().ends_with("rem") { ("rem", 16.0) } else { ("px", 1.0) };
    let px = |v: &str| v.trim().strip_suffix(unit)?.parse::<f64>().ok().map(|n| n * scale);
    Some((px(min)?, px(max)?, unit))
}

/// `8` grows from half of it to all of it, `4/12` from one step to the other.
fn fluid_length(value: &str, theme: &ThemeConfig) -> Option<String> {
    let (growth, value) = growth(value);
    if let Some((min, max, unit)) = length_pair(value) {
        return Some(growth.clamp(min, max, unit));
    }
    let step = |v: &str| spacing_px(theme, v).filter(|px| *px >= 0.0);
    let (min, max) = match value.split_once('/') {
        Some((min, max)) => (step(min)?, step(max)?),
        None => step(value).map(|max| (max / 2.0, max))?,
    };
    Some(growth.clamp(min, max, "px"))
}

/// The size a `text-fluid-*` has on a phone, in rem. On a wide screen it's `text-*` of that name.
fn phone_text_size(name: &str) -> Option<f64> {
    Some(match name {
        "xs" => 0.6875,
        "sm" => 0.8125,
        "base" => 0.9375,
        "lg" => 1.0,
        "xl" => 1.125,
        "2xl" => 1.25,
        "3xl" => 1.5,
        "4xl" => 1.75,
        "5xl" => 2.125,
        "6xl" => 2.5,
        "7xl" => 2.75,
        "8xl" => 3.125,
        "9xl" => 3.5,
        _ => return None,
    })
}

/// `text-fluid-4xl`, `text-fluid-4xl/tight`, `text-fluid-cq-4xl`, `text-fluid-[1rem,3rem]`.
fn fluid_text(value: &str) -> Option<Vec<Declaration>> {
    let (growth, value) = growth(value);
    if let Some((min, max, unit)) = length_pair(value) {
        return Some(vec![decl("font-size", &growth.clamp(min, max, unit))]);
    }
    let (name, leading) = value.split_once('/').map_or((value, None), |(name, leading)| (name, Some(leading)));
    let max: f64 = typography::text_size(name)?.strip_suffix("rem")?.parse().ok()?;
    let line_height = match leading {
        Some(leading) => typography::size_leading_web(leading)?,
        None => format!("var(--kb-leading, {})", typography::text_size_line_height(name)?),
    };
    Some(vec![decl("font-size", &growth.clamp(phone_text_size(name)? * 16.0, max * 16.0, "rem")), decl("line-height", &line_height)])
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parser::parse_class;

    fn css(class: &str) -> Vec<(String, String)> {
        resolve(&parse_class(class), &ThemeConfig::default()).unwrap_or_default().into_iter().map(|d| (d.property, d.value)).collect()
    }

    fn value(class: &str) -> String {
        css(class).first().map(|(_, v)| v.clone()).unwrap_or_default()
    }

    #[test]
    fn safe_areas_go_to_the_matching_side() {
        let side = |s: &str| format!("env(safe-area-inset-{s}, 0px)");
        assert_eq!(css("pt-safe"), vec![("padding-top".into(), side("top"))]);
        assert_eq!(css("px-safe"), vec![("padding-right".into(), side("right")), ("padding-left".into(), side("left"))]);
        assert_eq!(css("p-safe").len(), 4);
        assert_eq!(css("mb-safe"), vec![("margin-bottom".into(), side("bottom"))]);
        assert_eq!(css("-mt-safe"), vec![("margin-top".into(), format!("calc({} * -1)", side("top")))]);
        assert_eq!(css("bottom-safe"), vec![("bottom".into(), side("bottom"))]);
        assert_eq!(css("inset-x-safe"), vec![("right".into(), side("right")), ("left".into(), side("left"))]);
        assert_eq!(css("inset-safe").len(), 4);
        assert_eq!(css("scroll-pt-safe"), vec![("scroll-padding-top".into(), side("top"))]);
        for bad in ["ps-safe", "gap-safe", "pt-safer", "-pt-safe", "w-safe-top"] {
            assert!(css(bad).is_empty(), "{bad}");
        }
    }

    #[test]
    fn safe_areas_take_a_minimum_or_an_extra() {
        assert_eq!(value("pb-safe-or-4"), "max(env(safe-area-inset-bottom, 0px), 16px)");
        assert_eq!(value("pb-safe-offset-4"), "calc(env(safe-area-inset-bottom, 0px) + 16px)");
        assert_eq!(value("bottom-safe-or-[1.5rem]"), "max(env(safe-area-inset-bottom, 0px), 1.5rem)");
    }

    #[test]
    fn the_screen_without_its_safe_areas() {
        assert_eq!(
            css("min-h-screen-safe"),
            vec![("min-height".into(), "calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))".into())]
        );
        assert_eq!(value("h-svh-safe"), "calc(100svh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))");
        assert!(value("w-screen-safe").starts_with("calc(100dvw - env(safe-area-inset-left"));
        assert_eq!(css("h-safe-top"), vec![("height".into(), "env(safe-area-inset-top, 0px)".into())]);
        assert!(css("h-dvw-safe").is_empty());
    }

    #[test]
    fn a_theme_spacing_named_safe_wins() {
        let mut theme = ThemeConfig::default();
        theme.spacing.insert("safe".to_string(), 20.0);
        assert_eq!(super::super::resolve_utility(&parse_class("pt-safe"), &theme), Some(vec![decl("padding-top", "20px")]));
    }

    #[test]
    fn fluid_text_grows_from_a_phone_to_a_wide_screen() {
        assert_eq!(
            css("text-fluid-4xl"),
            vec![
                // 1.75rem at 320px, 2.25rem at 1280px
                ("font-size".into(), "clamp(1.75rem, 1.583333rem + 0.833333vw, 2.25rem)".into()),
                ("line-height".into(), "var(--kb-leading, calc(2.5 / 2.25))".into()),
            ]
        );
        assert_eq!(css("text-fluid-4xl/none")[1].1, "1");
        assert!(value("text-fluid-cq-4xl").contains("cqi"));
        assert_eq!(value("text-fluid-[1rem,3rem]"), "clamp(1rem, 0.333333rem + 3.333333vw, 3rem)");
        assert_eq!(value("text-fluid-[16px,48px]"), "clamp(16px, 5.333333px + 3.333333vw, 48px)");
        assert!(css("text-fluid-huge").is_empty());
    }

    #[test]
    fn fluid_text_only_ever_grows() {
        for name in ["xs", "sm", "base", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl", "8xl", "9xl"] {
            let wide: f64 = typography::text_size(name).unwrap().trim_end_matches("rem").parse().unwrap();
            assert!(phone_text_size(name).unwrap() < wide, "{name}");
        }
    }

    #[test]
    fn fluid_spacing_works_on_the_whole_spacing_scale() {
        assert_eq!(value("p-fluid-8"), "clamp(16px, 10.666667px + 1.666667vw, 32px)");
        assert_eq!(css("px-fluid-4/12").len(), 2);
        assert_eq!(value("gap-fluid-4/12"), "clamp(16px, 5.333333px + 3.333333vw, 48px)");
        assert_eq!(css("ps-fluid-8")[0].0, "padding-inline-start");
        assert_eq!(css("top-fluid-8")[0].0, "top");
        assert!(value("mt-fluid-cq-8").contains("cqi"));
        assert!(value("-mt-fluid-8").starts_with("calc(clamp("));
        assert!(css("p-fluid-wide").is_empty());
        assert!(css("bg-fluid-8").is_empty());
    }
}
