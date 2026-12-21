//! A popup held next to another element, with no JavaScript (CSS anchor positioning). Web only.
//!
//! `anchor/menu` names the element, `anchored/menu` attaches the popup to it, and `anchor-bottom`
//! says where it goes. Without a name there's one anchor on the page. A browser without anchor
//! positioning shows the popup where it is in the page.

use super::{decl, Declaration};
use crate::parser::ParsedClass;

const FLIP: &str = "flip-block, flip-inline, flip-block flip-inline";

/// `anchor` -> `--kb-anchor`, `anchor/menu` -> `--menu`, for the class `word` starts.
fn anchor_name(class: &str, word: &str) -> Option<String> {
    let rest = class.strip_prefix(word)?;
    if rest.is_empty() {
        return Some("--kb-anchor".to_string());
    }
    let name = rest.strip_prefix('/')?;
    let plain = !name.is_empty() && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_');
    plain.then(|| format!("--{name}"))
}

/// The side of the anchor the popup is on. Alone it's centered along that side; `-start` lines up
/// their first edges and `-end` their last ones, which follow the text direction.
fn area(value: &str) -> Option<&'static str> {
    Some(match value {
        "top" => "top",
        "top-start" => "top span-x-end",
        "top-end" => "top span-x-start",
        "bottom" => "bottom",
        "bottom-start" => "bottom span-x-end",
        "bottom-end" => "bottom span-x-start",
        "left" => "left",
        "left-start" => "left span-bottom",
        "left-end" => "left span-top",
        "right" => "right",
        "right-start" => "right span-bottom",
        "right-end" => "right span-top",
        "center" => "center",
        "top-left" => "top left",
        "top-right" => "top right",
        "bottom-left" => "bottom left",
        "bottom-right" => "bottom right",
        _ => return None,
    })
}

pub fn resolve(parsed: &ParsedClass) -> Option<Vec<Declaration>> {
    if parsed.negative {
        return None;
    }
    let value = parsed.value.as_deref();
    match parsed.utility.as_str() {
        "anchor" if value.is_some() => {
            let value = value?;
            if parsed.is_arbitrary {
                return Some(vec![decl("position-area", value)]);
            }
            if let Some(area) = area(value) {
                return Some(vec![decl("position-area", area)]);
            }
            // What to try when it doesn't fit on the screen, and when to hide it.
            let (property, value) = match value {
                "flip" => ("position-try-fallbacks", FLIP),
                "flip-x" => ("position-try-fallbacks", "flip-inline"),
                "flip-y" => ("position-try-fallbacks", "flip-block"),
                "flip-none" => ("position-try-fallbacks", "none"),
                "hide" => ("position-visibility", "anchors-visible"),
                "hide-none" => ("position-visibility", "always"),
                _ => return None,
            };
            Some(vec![decl(property, value)])
        }
        // The popup's size from the anchor's: `min-w-anchor` is at least as wide as its button.
        "w" | "min-w" | "max-w" | "h" | "min-h" | "max-h" if value == Some("anchor") => {
            let (property, axis) = match parsed.utility.as_str() {
                "w" => ("width", "width"),
                "min-w" => ("min-width", "width"),
                "max-w" => ("max-width", "width"),
                "h" => ("height", "height"),
                "min-h" => ("min-height", "height"),
                _ => ("max-height", "height"),
            };
            Some(vec![decl(property, &format!("anchor-size({axis})"))])
        }
        class => {
            if let Some(name) = anchor_name(class, "anchored") {
                // `fixed`, so the room it has is the whole screen: that's what it flips against. An
                // `absolute` one only has its `relative` parent, and ends up over its anchor.
                // `inset` and `margin` undo the browser's own centering of a popover. css.rs sorts
                // this rule below every other class, so `absolute` or `m-2` changes it.
                return Some(vec![
                    decl("position", "fixed"),
                    decl("inset", "auto"),
                    decl("margin", "0"),
                    decl("position-anchor", &name),
                    decl("position-try-fallbacks", FLIP),
                ]);
            }
            anchor_name(class, "anchor").map(|name| vec![decl("anchor-name", &name)])
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parser::parse_class;

    fn css(class: &str) -> Vec<(String, String)> {
        resolve(&parse_class(class)).unwrap_or_default().into_iter().map(|d| (d.property, d.value)).collect()
    }

    #[test]
    fn an_anchor_and_its_popup_share_a_name() {
        assert_eq!(css("anchor/menu"), vec![("anchor-name".into(), "--menu".into())]);
        assert!(css("anchored/menu").contains(&("position-anchor".into(), "--menu".into())));
        assert_eq!(css("anchor"), vec![("anchor-name".into(), "--kb-anchor".into())]);
        assert!(css("anchored").contains(&("position-anchor".into(), "--kb-anchor".into())));
        for bad in ["anchor/", "anchor/a;b", "anchoring", "anchored-top"] {
            assert!(css(bad).is_empty(), "{bad}");
        }
    }

    #[test]
    fn places_the_popup() {
        let area = |class: &str| css(class)[0].1.clone();
        assert_eq!(area("anchor-bottom"), "bottom");
        assert_eq!(area("anchor-bottom-start"), "bottom span-x-end");
        assert_eq!(area("anchor-right-end"), "right span-top");
        assert_eq!(area("anchor-top-left"), "top left");
        assert_eq!(area("anchor-[top_span-all]"), "top span-all");
        assert_eq!(css("anchor-flip-y"), vec![("position-try-fallbacks".into(), "flip-block".into())]);
        assert_eq!(css("anchor-hide"), vec![("position-visibility".into(), "anchors-visible".into())]);
        assert_eq!(css("min-w-anchor"), vec![("min-width".into(), "anchor-size(width)".into())]);
        assert_eq!(css("max-h-anchor"), vec![("max-height".into(), "anchor-size(height)".into())]);
        assert!(css("anchor-sideways").is_empty());
    }
}
