//! Variant groups (2026-11-28): one variant written once for several classes.
//!
//! ```text
//! hover:(bg-blue-7 shadow-lg)            → hover:bg-blue-7 hover:shadow-lg
//! dark:(bg-gray-10 hover:bg-gray-9)      → dark:bg-gray-10 dark:hover:bg-gray-9
//! md:(p-8 hover:(bg-sky-7 text-white))   → md:p-8 md:hover:bg-sky-7 md:hover:text-white
//! group-hover:(opacity-100 translate-x-0)
//! hover:(p-4 m-2)!                       → hover:p-4! hover:m-2!   (important, each one)
//! ```
//!
//! A group is a `(` right after a variant's `:`, outside any `[…]`, closed by
//! its matching `)`. Everything else is left exactly as it was: `p-(--x)`
//! (a CSS variable value), `bg-[url(a.png)]` and `[&:hover]:` (arbitrary
//! values and variants: their parentheses sit inside brackets or after a
//! `-`, never right after a `:`), and an unbalanced group, which stays as
//! written so it shows up as an unknown class instead of vanishing.
//!
//! Every entry point that reads a class string expands groups first (lib.rs,
//! resolve_style.rs), so the className handed back to callers is already the
//! flat one: what `kb()` puts on an element, what the CSS selectors match.
//! `expand_groups` (wasm) exposes it for the build tools that rewrite source
//! (the Vite plugin, the Next.js loader) and the CDN script. The Expo Go
//! JavaScript engine has a port (react-native/src/jsEngine/groups.ts) that the
//! shared cases in `tests/variant-groups.json` keep in step with this one.

/// `input` with every variant group expanded into plain classes, joined by
/// single spaces. Unchanged (whitespace and all) when it has no group.
pub fn expand_variant_groups(input: &str) -> String {
    if !input.contains(":(") {
        return input.to_string();
    }
    let mut out = Vec::new();
    for token in split_top_level(input) {
        expand_token(token, "", false, &mut out);
    }
    out.join(" ")
}

/// Splits on whitespace that sits outside every `(…)` and `[…]`.
fn split_top_level(s: &str) -> Vec<&str> {
    let mut parts = Vec::new();
    let mut depth: i32 = 0;
    let mut start: Option<usize> = None;
    for (i, ch) in s.char_indices() {
        match ch {
            '(' | '[' => depth += 1,
            ')' | ']' => depth -= 1,
            _ => {}
        }
        if ch.is_whitespace() && depth <= 0 {
            if let Some(st) = start.take() {
                parts.push(&s[st..i]);
            }
            depth = depth.max(0);
        } else if start.is_none() && !ch.is_whitespace() {
            start = Some(i);
        }
    }
    if let Some(st) = start {
        parts.push(&s[st..]);
    }
    parts
}

/// The byte index of a group's `(`: right after a `:`, outside brackets.
fn group_open(token: &str) -> Option<usize> {
    let bytes = token.as_bytes();
    let mut brackets = 0i32;
    for (i, &b) in bytes.iter().enumerate() {
        match b {
            b'[' => brackets += 1,
            b']' => brackets -= 1,
            // (a variant before the colon: a bare `:(`, a sad face in prose, is no group)
            b'(' if brackets == 0 && i > 1 && bytes[i - 1] == b':' => return Some(i),
            _ => {}
        }
    }
    None
}

/// The byte index of the `)` that closes the `(` at `open`.
fn group_close(token: &str, open: usize) -> Option<usize> {
    let mut depth = 0i32;
    for (i, b) in token.bytes().enumerate().skip(open) {
        match b {
            b'(' | b'[' => depth += 1,
            b')' | b']' => {
                depth -= 1;
                if depth == 0 {
                    return if b == b')' { Some(i) } else { None };
                }
            }
            _ => {}
        }
    }
    None
}

fn push_class(prefix: &str, class: &str, important: bool, out: &mut Vec<String>) {
    if class.is_empty() {
        return;
    }
    let mut full = String::with_capacity(prefix.len() + class.len() + 1);
    full.push_str(prefix);
    full.push_str(class);
    // `!` once, at the end (Tailwind v4's form), unless the class already has it either way
    let bare = class.rsplit(':').next().unwrap_or(class);
    if important && !class.ends_with('!') && !bare.starts_with('!') {
        full.push('!');
    }
    out.push(full);
}

fn expand_token(token: &str, prefix: &str, important: bool, out: &mut Vec<String>) {
    let Some(open) = group_open(token) else {
        push_class(prefix, token, important, out);
        return;
    };
    let Some(close) = group_close(token, open) else {
        // unbalanced: as written, so it surfaces as an unknown class
        push_class(prefix, token, important, out);
        return;
    };
    let rest = &token[close + 1..];
    let group_important = match rest {
        "" => important,
        "!" => true,
        // something glued after the group (`hover:(a)b`): not a group, as written
        _ => {
            push_class(prefix, token, important, out);
            return;
        }
    };
    let variants = &token[..open]; // ends with ':'
    let inner_prefix = format!("{prefix}{variants}");
    for part in split_top_level(&token[open + 1..close]) {
        expand_token(part, &inner_prefix, group_important, out);
    }
}

#[cfg(test)]
mod tests {
    use super::expand_variant_groups as x;

    #[test]
    fn expands_a_group() {
        assert_eq!(x("hover:(bg-blue-7 shadow-lg)"), "hover:bg-blue-7 hover:shadow-lg");
        assert_eq!(x("p-4 hover:(bg-blue-7 shadow-lg) text-white"), "p-4 hover:bg-blue-7 hover:shadow-lg text-white");
    }

    #[test]
    fn stacks_variants_and_nests() {
        assert_eq!(x("md:hover:(bg-sky-7 text-white)"), "md:hover:bg-sky-7 md:hover:text-white");
        assert_eq!(x("dark:(bg-gray-10 hover:bg-gray-9)"), "dark:bg-gray-10 dark:hover:bg-gray-9");
        assert_eq!(x("md:(p-8 hover:(bg-sky-7 text-white))"), "md:p-8 md:hover:bg-sky-7 md:hover:text-white");
        assert_eq!(x("group-hover:(opacity-100 translate-x-0) @md:(grid-cols-2)"), "group-hover:opacity-100 group-hover:translate-x-0 @md:grid-cols-2");
    }

    #[test]
    fn keeps_whitespace_inside_a_group_free() {
        assert_eq!(x("hover:(\n  bg-blue-7\n  shadow-lg\n)"), "hover:bg-blue-7 hover:shadow-lg");
        assert_eq!(x("hover:( bg-blue-7 )"), "hover:bg-blue-7");
        assert_eq!(x("hover:()"), "");
    }

    #[test]
    fn keeps_negatives_and_important() {
        assert_eq!(x("hover:(-translate-y-0.5 p-4! !m-2)"), "hover:-translate-y-0.5 hover:p-4! hover:!m-2");
        assert_eq!(x("hover:(p-4 m-2)!"), "hover:p-4! hover:m-2!");
        assert_eq!(x("hover:(p-4! !m-2)!"), "hover:p-4! hover:!m-2");
    }

    #[test]
    fn leaves_parentheses_that_are_not_groups() {
        // a CSS variable value, arbitrary values and variants: no group in any of them
        for s in ["p-(--x)", "hover:p-(--x)", "bg-[url(a.png)]", "w-[calc(100%-1rem)]", "[&:hover]:underline", "supports-[display:grid]:grid", "has-[:checked]:(ring-2)x"] {
            assert_eq!(x(s), s, "{s}");
        }
        // a group's classes may have their own brackets and parentheses
        assert_eq!(x("hover:(bg-[url(a.png)] w-[calc(100%-1rem)] p-(--x))"), "hover:bg-[url(a.png)] hover:w-[calc(100%-1rem)] hover:p-(--x)");
        assert_eq!(x("has-[:checked]:(ring-2 ring-sky-6)"), "has-[:checked]:ring-2 has-[:checked]:ring-sky-6");
    }

    #[test]
    fn leaves_an_unbalanced_group_as_written() {
        assert_eq!(x("hover:(bg-blue-7 shadow-lg"), "hover:(bg-blue-7 shadow-lg");
        assert_eq!(x("p-4 hover:(bg-blue-7"), "p-4 hover:(bg-blue-7");
    }

    /// The cases shared with the Expo Go engine's port (react-native/src/jsEngine/groups.ts).
    #[test]
    fn matches_every_shared_case() {
        let json: serde_json::Value = serde_json::from_str(include_str!("../tests/variant-groups.json")).unwrap();
        let cases = json["cases"].as_array().unwrap();
        assert!(cases.len() > 20);
        for case in cases {
            let (input, expected) = (case[0].as_str().unwrap(), case[1].as_str().unwrap());
            assert_eq!(x(input), expected, "{input:?}");
        }
    }

    #[test]
    fn leaves_a_string_without_groups_untouched() {
        assert_eq!(x("  p-4   hover:bg-blue-7 "), "  p-4   hover:bg-blue-7 ");
        assert_eq!(x(""), "");
    }
}
