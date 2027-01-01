//! `prose`: a good look for text that comes with no classes of its own (an article, Markdown, a
//! CMS). It gives back what the reset (kbach-react's `reset.ts`) takes off headings, paragraphs,
//! links, lists, pictures and tables, and styles the rest of an article. Buttons and form fields
//! stay as the reset leaves them. `prose-sm` to `prose-2xl` set its size.
//!
//! Web only. Everything is in `em`, so the box's font size scales it, and every color comes from
//! the text's, so dark mode needs nothing more.

use super::{decl, Declaration};
use crate::parser::ParsedClass;

/// What `prose` styles inside its box.
pub struct ProseRule {
    /// What comes before the elements: inside the box, or right in it.
    pub within: &'static str,
    pub elements: &'static str,
    pub pseudo: &'static str,
    css: &'static [(&'static str, &'static str)],
}

impl ProseRule {
    pub fn declarations(&self) -> Vec<Declaration> {
        self.css.iter().map(|(property, value)| decl(property, value)).collect()
    }
}

const fn inside(elements: &'static str, css: &'static [(&'static str, &'static str)]) -> ProseRule {
    ProseRule { within: " ", elements, pseudo: "", css }
}

const LINE: &str = "1px solid color-mix(in srgb, currentColor 20%, transparent)";
const SOFT: &str = "rgb(127 127 127 / 0.14)";
const MONO: &str = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, \"Liberation Mono\", \"Courier New\", monospace";

/// All have the same weight, so a later one wins: the general ones come first.
pub static PROSE_RULES: &[ProseRule] = &[
    inside("p, ul, ol, dl", &[("margin", "1.25em 0")]),
    inside("h1", &[("margin", "0 0 0.9em"), ("font-size", "2.25em"), ("font-weight", "800"), ("line-height", "1.1")]),
    inside("h2", &[("margin", "2em 0 1em"), ("font-size", "1.5em"), ("font-weight", "700"), ("line-height", "1.35")]),
    inside("h3", &[("margin", "1.6em 0 0.6em"), ("font-size", "1.25em"), ("font-weight", "600"), ("line-height", "1.5")]),
    inside("h4, h5, h6", &[("margin", "1.5em 0 0.5em"), ("font-weight", "600"), ("line-height", "1.5")]),
    inside("h2 + *, h3 + *, h4 + *, h5 + *, h6 + *", &[("margin-top", "0")]),
    inside("a", &[("font-weight", "500"), ("text-decoration", "underline"), ("text-underline-offset", "0.15em")]),
    inside("ul", &[("list-style", "disc"), ("padding-inline-start", "1.6em")]),
    inside("ol", &[("list-style", "decimal"), ("padding-inline-start", "1.6em")]),
    inside("ol[type=\"a\" s]", &[("list-style-type", "lower-alpha")]),
    inside("ol[type=\"A\" s]", &[("list-style-type", "upper-alpha")]),
    inside("ol[type=\"i\" s]", &[("list-style-type", "lower-roman")]),
    inside("ol[type=\"I\" s]", &[("list-style-type", "upper-roman")]),
    inside("li", &[("margin", "0.5em 0")]),
    ProseRule { within: " ", elements: "li", pseudo: "::marker", css: &[("color", "color-mix(in srgb, currentColor 60%, transparent)")] },
    inside("li > p, li > ul, li > ol", &[("margin", "0.75em 0")]),
    inside("dt", &[("margin-top", "1.25em"), ("font-weight", "600")]),
    inside("dd", &[("margin", "0.5em 0 0"), ("padding-inline-start", "1.6em")]),
    inside(
        "blockquote",
        &[("margin", "1.6em 0"), ("padding-inline-start", "1em"), ("border-inline-start", "0.25em solid color-mix(in srgb, currentColor 20%, transparent)"), ("font-style", "italic")],
    ),
    inside("hr", &[("margin", "3em 0"), ("border-top", LINE)]),
    inside("hr + *", &[("margin-top", "0")]),
    inside("img, video", &[("display", "block"), ("max-width", "100%"), ("height", "auto")]),
    inside("img, video, picture, figure", &[("margin", "2em 0")]),
    inside("picture", &[("display", "block")]),
    inside("picture > *, figure > *", &[("margin", "0")]),
    inside("figcaption", &[("margin-top", "0.85em"), ("font-size", "0.875em"), ("line-height", "1.45"), ("opacity", "0.8")]),
    inside("code, kbd, samp", &[("padding", "0.15em 0.35em"), ("border-radius", "0.3em"), ("background-color", SOFT), ("font-family", MONO), ("font-size", "0.875em")]),
    inside(
        "pre",
        &[("margin", "1.7em 0"), ("padding", "0.85em 1.15em"), ("overflow-x", "auto"), ("border-radius", "0.4em"), ("background-color", SOFT), ("font-family", MONO), ("font-size", "0.875em"), ("line-height", "1.7")],
    ),
    inside("pre code", &[("padding", "0"), ("background-color", "transparent"), ("font-size", "inherit")]),
    inside("table", &[("width", "100%"), ("margin", "2em 0"), ("border-collapse", "collapse"), ("font-size", "0.875em"), ("text-align", "start")]),
    inside("th, td", &[("padding", "0.6em"), ("border-bottom", LINE), ("vertical-align", "baseline")]),
    inside("th", &[("font-weight", "600"), ("text-align", "inherit")]),
    inside("tbody tr:last-child > *", &[("border-bottom-width", "0")]),
    // the box has its own space around it
    ProseRule { within: " > ", elements: ":first-child", pseudo: "", css: &[("margin-top", "0")] },
    ProseRule { within: " > ", elements: ":last-child", pseudo: "", css: &[("margin-bottom", "0")] },
];

/// The box itself. `lib.rs` adds `PROSE_RULES` to `prose`.
pub fn resolve(parsed: &ParsedClass) -> Option<Vec<Declaration>> {
    if parsed.utility != "prose" || parsed.negative || parsed.is_arbitrary {
        return None;
    }
    let size = match parsed.value.as_deref() {
        // 65ch: lines of about 65 letters, easy to read
        None => return Some(vec![decl("max-width", "65ch"), decl("line-height", "1.75"), decl("overflow-wrap", "break-word")]),
        Some("sm") => "0.875rem",
        Some("base") => "1rem",
        Some("lg") => "1.125rem",
        Some("xl") => "1.25rem",
        Some("2xl") => "1.5rem",
        Some(_) => return None,
    };
    Some(vec![decl("font-size", size)])
}
