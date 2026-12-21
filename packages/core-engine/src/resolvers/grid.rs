//! CSS Grid utilities, web only: React Native's layout (Yoga) is flexbox only.
//!
//! `grid-cols-*` and `grid-rows-*` don't add `display: grid`; write `grid`, as `flex-row` doesn't
//! add `display: flex`.

use super::{decl, Declaration};
use crate::parser::{arbitrary_modifier, ParsedClass};
use crate::theme::ThemeConfig;

const AUTO_SIZE_PRESETS: &[(&str, &str)] =
    &[("auto", "auto"), ("min", "min-content"), ("max", "max-content"), ("fr", "minmax(0, 1fr)")];

fn resolve_auto_size(parsed: &ParsedClass, property: &str) -> Option<Vec<Declaration>> {
    let value = parsed.value.as_deref()?;
    if parsed.is_arbitrary {
        return Some(vec![decl(property, value)]);
    }
    AUTO_SIZE_PRESETS.iter().find(|(k, _)| *k == value).map(|(_, v)| vec![decl(property, v)])
}

/// For col-start, col-end, row-start and row-end: `auto`, an arbitrary value, or a line number. A
/// leading `-` counts from the end (`-col-end-1` is line -1).
fn resolve_placement(parsed: &ParsedClass, property: &str) -> Option<Vec<Declaration>> {
    let value = parsed.value.as_deref()?;
    if value == "auto" {
        return (!parsed.negative).then(|| vec![decl(property, "auto")]);
    }
    if parsed.is_arbitrary {
        let v = if parsed.negative { super::negate(value) } else { value.to_string() };
        return Some(vec![decl(property, &v)]);
    }
    let n: i64 = value.parse().ok()?;
    Some(vec![decl(property, &(if parsed.negative { -n } else { n }).to_string())])
}

/// Shared by col-span/row-span: `full` (span the entire axis) or a plain
/// span count.
fn resolve_span(parsed: &ParsedClass, property: &str) -> Option<Vec<Declaration>> {
    let value = parsed.value.as_deref()?;
    if value == "full" {
        return Some(vec![decl(property, "1 / -1")]);
    }
    let n: i64 = value.parse().ok()?;
    Some(vec![decl(property, &format!("span {n} / span {n}"))])
}

/// For bare `col` and `row`: `auto` (also with no value) or an arbitrary value.
fn resolve_shorthand(parsed: &ParsedClass, property: &str) -> Option<Vec<Declaration>> {
    match parsed.value.as_deref() {
        None => Some(vec![decl(property, "auto")]),
        Some("auto") => Some(vec![decl(property, "auto")]),
        Some(value) if parsed.is_arbitrary => Some(vec![decl(property, value)]),
        _ => None,
    }
}

fn named(value: &str, allowed: &[(&'static str, &'static str)]) -> Option<&'static str> {
    allowed.iter().find(|(k, _)| *k == value).map(|(_, v)| *v)
}

// `*-safe` (Tailwind v4) keeps content from overflowing out of reach when
// it's larger than its container; `normal` is justify-items' initial value.
const ALIGN_KEYWORDS: &[(&str, &str)] = &[
    ("start", "start"),
    ("end", "end"),
    ("center", "center"),
    ("stretch", "stretch"),
    ("baseline", "baseline"),
    ("center-safe", "safe center"),
    ("end-safe", "safe end"),
    ("normal", "normal"),
];
const ALIGN_KEYWORDS_WITH_AUTO: &[(&str, &str)] = &[
    ("auto", "auto"),
    ("start", "start"),
    ("end", "end"),
    ("center", "center"),
    ("stretch", "stretch"),
    ("center-safe", "safe center"),
    ("end-safe", "safe end"),
];
const CONTENT_KEYWORDS: &[(&str, &str)] = &[
    ("start", "start"),
    ("end", "end"),
    ("center", "center"),
    ("stretch", "stretch"),
    ("between", "space-between"),
    ("around", "space-around"),
    ("evenly", "space-evenly"),
    ("baseline", "baseline"),
    ("center-safe", "safe center"),
    ("end-safe", "safe end"),
];

/// `fit-64`: as many tracks as fit, each at least 64 wide and sharing what's left; `fill-64` keeps
/// the empty ones. The least size is a spacing step, a named size (`fit-xs`) or in brackets, and
/// `fit-64/4` has four tracks at most.
fn auto_tracks(value: &str, theme: &ThemeConfig) -> Option<String> {
    let (kind, rest) = value.split_once('-')?;
    let kind = match kind {
        "fit" => "auto-fit",
        "fill" => "auto-fill",
        _ => return None,
    };
    let (size, most) = match rest.rsplit_once('/') {
        Some((size, most)) if super::layout::is_whole_number(most) => (size, Some(most.parse::<u32>().ok().filter(|n| *n >= 1)?)),
        Some(_) if !rest.starts_with('[') => return None,
        _ => (rest, None),
    };
    let least = arbitrary_modifier(size)
        .or_else(|| super::spacing::named_size(size).map(str::to_string))
        .or_else(|| super::spacing_px(theme, size).filter(|px| *px > 0.0).map(|px| format!("{px}px")))?;
    // One more track than allowed would need more than the whole width, whatever the gap is.
    let least = match most {
        Some(n) => format!("max({least}, 100% / {} + 0.1%)", n + 1),
        None => least,
    };
    // `min(100%, …)`: a container narrower than one track doesn't overflow
    Some(format!("repeat({kind}, minmax(min(100%, {least}), 1fr))"))
}

pub fn resolve(parsed: &ParsedClass, theme: &ThemeConfig) -> Option<Vec<Declaration>> {
    match parsed.utility.as_str() {
        "grid-cols" | "grid-rows" if !parsed.is_arbitrary && parsed.value.as_deref().is_some_and(|v| v.starts_with("fi")) => {
            let property = if parsed.utility == "grid-cols" { "grid-template-columns" } else { "grid-template-rows" };
            auto_tracks(parsed.value.as_deref()?, theme).map(|v| vec![decl(property, &v)])
        }
        "grid-cols" => {
            let value = parsed.value.as_deref()?;
            if parsed.is_arbitrary {
                return Some(vec![decl("grid-template-columns", value)]);
            }
            if value == "none" || value == "subgrid" {
                return Some(vec![decl("grid-template-columns", value)]);
            }
            // Any count, as for `grid-rows-*` (Tailwind v4); it stopped at 12.
            let n: i64 = value.parse().ok()?;
            if n < 1 {
                return None;
            }
            Some(vec![decl("grid-template-columns", &format!("repeat({n}, minmax(0, 1fr))"))])
        }
        "grid-rows" => {
            let value = parsed.value.as_deref()?;
            if parsed.is_arbitrary {
                return Some(vec![decl("grid-template-rows", value)]);
            }
            if value == "none" || value == "subgrid" {
                return Some(vec![decl("grid-template-rows", value)]);
            }
            let n: i64 = value.parse().ok()?;
            if n < 1 {
                return None;
            }
            Some(vec![decl("grid-template-rows", &format!("repeat({n}, minmax(0, 1fr))"))])
        }
        "grid-flow" => {
            let flow = match parsed.value.as_deref()? {
                "row" => "row",
                "col" => "column",
                "dense" => "dense",
                "row-dense" => "row dense",
                "col-dense" => "column dense",
                _ => return None,
            };
            Some(vec![decl("grid-auto-flow", flow)])
        }
        "auto-cols" => resolve_auto_size(parsed, "grid-auto-columns"),
        "auto-rows" => resolve_auto_size(parsed, "grid-auto-rows"),
        "col-span" => resolve_span(parsed, "grid-column"),
        "col-start" => resolve_placement(parsed, "grid-column-start"),
        "col-end" => resolve_placement(parsed, "grid-column-end"),
        "col" => resolve_shorthand(parsed, "grid-column"),
        "row-span" => resolve_span(parsed, "grid-row"),
        "row-start" => resolve_placement(parsed, "grid-row-start"),
        "row-end" => resolve_placement(parsed, "grid-row-end"),
        "row" => resolve_shorthand(parsed, "grid-row"),
        "place-items" => named(parsed.value.as_deref()?, ALIGN_KEYWORDS).map(|v| vec![decl("place-items", v)]),
        "place-content" => named(parsed.value.as_deref()?, CONTENT_KEYWORDS).map(|v| vec![decl("place-content", v)]),
        "place-self" => named(parsed.value.as_deref()?, ALIGN_KEYWORDS_WITH_AUTO).map(|v| vec![decl("place-self", v)]),
        "justify-items" => named(parsed.value.as_deref()?, ALIGN_KEYWORDS).map(|v| vec![decl("justify-items", v)]),
        "justify-self" => named(parsed.value.as_deref()?, ALIGN_KEYWORDS_WITH_AUTO).map(|v| vec![decl("justify-self", v)]),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parser::parse_class;

    #[test]
    fn resolves_grid_template_columns_and_rows() {
        assert_eq!(
            resolve(&parse_class("grid-cols-3"), &ThemeConfig::default()),
            Some(vec![decl("grid-template-columns", "repeat(3, minmax(0, 1fr))")]),
        );
        assert_eq!(resolve(&parse_class("grid-cols-none"), &ThemeConfig::default()), Some(vec![decl("grid-template-columns", "none")]));
        assert_eq!(
            resolve(&parse_class("grid-cols-[200px_1fr]"), &ThemeConfig::default()),
            Some(vec![decl("grid-template-columns", "200px 1fr")]),
        );
        // any count (it stopped at 12)
        assert_eq!(
            resolve(&parse_class("grid-cols-13"), &ThemeConfig::default()),
            Some(vec![decl("grid-template-columns", "repeat(13, minmax(0, 1fr))")]),
        );
        assert_eq!(resolve(&parse_class("grid-cols-0"), &ThemeConfig::default()), None);
        assert_eq!(
            resolve(&parse_class("grid-rows-4"), &ThemeConfig::default()),
            Some(vec![decl("grid-template-rows", "repeat(4, minmax(0, 1fr))")]),
        );
    }

    #[test]
    fn resolves_grid_flow() {
        assert_eq!(resolve(&parse_class("grid-flow-col"), &ThemeConfig::default()), Some(vec![decl("grid-auto-flow", "column")]));
        assert_eq!(resolve(&parse_class("grid-flow-row-dense"), &ThemeConfig::default()), Some(vec![decl("grid-auto-flow", "row dense")]));
    }

    #[test]
    fn resolves_auto_cols_and_rows() {
        assert_eq!(resolve(&parse_class("auto-cols-fr"), &ThemeConfig::default()), Some(vec![decl("grid-auto-columns", "minmax(0, 1fr)")]));
        assert_eq!(resolve(&parse_class("auto-rows-max"), &ThemeConfig::default()), Some(vec![decl("grid-auto-rows", "max-content")]));
        assert_eq!(resolve(&parse_class("auto-cols-[3rem]"), &ThemeConfig::default()), Some(vec![decl("grid-auto-columns", "3rem")]));
    }

    #[test]
    fn resolves_col_and_row_span_start_end() {
        assert_eq!(resolve(&parse_class("col-span-2"), &ThemeConfig::default()), Some(vec![decl("grid-column", "span 2 / span 2")]));
        assert_eq!(resolve(&parse_class("col-span-full"), &ThemeConfig::default()), Some(vec![decl("grid-column", "1 / -1")]));
        assert_eq!(resolve(&parse_class("col-start-3"), &ThemeConfig::default()), Some(vec![decl("grid-column-start", "3")]));
        assert_eq!(resolve(&parse_class("col-end-auto"), &ThemeConfig::default()), Some(vec![decl("grid-column-end", "auto")]));
        assert_eq!(resolve(&parse_class("row-span-3"), &ThemeConfig::default()), Some(vec![decl("grid-row", "span 3 / span 3")]));
        assert_eq!(resolve(&parse_class("row-start-[2]"), &ThemeConfig::default()), Some(vec![decl("grid-row-start", "2")]));
    }

    #[test]
    fn resolves_bare_col_and_row_shorthand() {
        assert_eq!(resolve(&parse_class("col"), &ThemeConfig::default()), Some(vec![decl("grid-column", "auto")]));
        assert_eq!(resolve(&parse_class("col-auto"), &ThemeConfig::default()), Some(vec![decl("grid-column", "auto")]));
        assert_eq!(resolve(&parse_class("col-[span_2]"), &ThemeConfig::default()), Some(vec![decl("grid-column", "span 2")]));
        assert_eq!(resolve(&parse_class("row"), &ThemeConfig::default()), Some(vec![decl("grid-row", "auto")]));
    }

    #[test]
    fn resolves_place_and_justify_alignment() {
        assert_eq!(resolve(&parse_class("place-items-center"), &ThemeConfig::default()), Some(vec![decl("place-items", "center")]));
        assert_eq!(resolve(&parse_class("place-content-between"), &ThemeConfig::default()), Some(vec![decl("place-content", "space-between")]));
        assert_eq!(resolve(&parse_class("place-self-auto"), &ThemeConfig::default()), Some(vec![decl("place-self", "auto")]));
        assert_eq!(resolve(&parse_class("justify-items-stretch"), &ThemeConfig::default()), Some(vec![decl("justify-items", "stretch")]));
        assert_eq!(resolve(&parse_class("justify-self-end"), &ThemeConfig::default()), Some(vec![decl("justify-self", "end")]));
    }

    #[test]
    fn grids_that_fit_as_many_tracks_as_they_can() {
        let css = |class: &str| resolve(&parse_class(class), &ThemeConfig::default()).map(|d| (d[0].property.clone(), d[0].value.clone()));
        let cols = |v: &str| Some(("grid-template-columns".to_string(), v.to_string()));
        assert_eq!(css("grid-cols-fit-64"), cols("repeat(auto-fit, minmax(min(100%, 256px), 1fr))"));
        assert_eq!(css("grid-cols-fill-64"), cols("repeat(auto-fill, minmax(min(100%, 256px), 1fr))"));
        assert_eq!(css("grid-cols-fit-xs"), cols("repeat(auto-fit, minmax(min(100%, 20rem), 1fr))"));
        assert_eq!(css("grid-cols-fit-[18rem]"), cols("repeat(auto-fit, minmax(min(100%, 18rem), 1fr))"));
        assert_eq!(css("grid-cols-fit-64/4"), cols("repeat(auto-fit, minmax(min(100%, max(256px, 100% / 5 + 0.1%)), 1fr))"));
        assert_eq!(css("grid-rows-fit-20").unwrap().0, "grid-template-rows");
        for bad in ["grid-cols-fit", "grid-cols-fit-wide", "grid-cols-fit-64/0", "grid-cols-fit-64/x", "grid-cols-fit-0"] {
            assert_eq!(css(bad), None, "{bad}");
        }
    }
}
