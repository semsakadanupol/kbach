//! Named class sets: `kbach.config.js`'s top-level `compose`, `{ btn: 'px-4 py-2 rounded-lg',
//! 'btn-primary': 'btn bg-blue-6 hover:(bg-blue-7)' }`.
//!
//! A name is used like any class, with variants and `!` (`btn-primary`, `md:btn`, `hover:(btn)`,
//! `btn!`). Unlike a variant group it is not rewritten in the source or the page: it's an ordinary
//! word (`btn` may be an id or a translation key elsewhere), so the name stays on the element and:
//! - on the web, the name gets every rule of its classes, with its own selector
//!   (`.btn-primary:hover`, `@media … { .md\:btn … }`): `lib.rs` resolves each class and builds its
//!   rule for the name;
//! - on native, its classes go before the element's own (`resolve_style.rs`), so the element's own
//!   win a tie, as on the web, where a compose rule sorts just before a plain class of its tier.
//!
//! A value can use variant groups and other names (at most `MAX_DEPTH` deep; a name that refers
//! back to itself stays as written and resolves to nothing). A name wins over a utility with the
//! same name.

use crate::theme::ThemeConfig;

const MAX_DEPTH: usize = 8;

/// How far below a plain class's rule in the same tier a compose rule sorts, so `<b class="btn
/// px-8">` gets px-8 over btn's padding in either order. Smaller than css.rs's smallest tie-break
/// step (~1e-11), so it never crosses a tier.
pub const ORDER_OFFSET: f64 = 1e-12;

/// Not a class: in the string for the native resolver, the element's own classes start here. They win
/// over a name's even when those are narrower (`btn size-8`, with a `w-4` in `btn`).
pub const OWN_CLASSES: &str = "_kbown";

/// `token` split into its variants (`md:hover:`) and the rest (`btn!`), at
/// its last `:` outside `[…]` and `(…)`.
fn split_variants(token: &str) -> (&str, &str) {
    let mut depth = 0i32;
    let mut last = None;
    for (i, b) in token.bytes().enumerate() {
        match b {
            b'[' | b'(' => depth += 1,
            b']' | b')' => depth -= 1,
            b':' if depth == 0 => last = Some(i),
            _ => {}
        }
    }
    match last {
        Some(i) => (&token[..=i], &token[i + 1..]),
        None => ("", token),
    }
}

/// `btn!` / `!btn` -> (`btn`, true).
fn strip_important(base: &str) -> (&str, bool) {
    if let Some(b) = base.strip_suffix('!') {
        (b, true)
    } else if let Some(b) = base.strip_prefix('!') {
        (b, true)
    } else {
        (base, false)
    }
}

fn with_important(class: String, important: bool) -> String {
    let (_, base) = split_variants(&class);
    if important && !class.ends_with('!') && !base.starts_with('!') {
        class + "!"
    } else {
        class
    }
}

fn expand_into(prefix: &str, value: &str, important: bool, theme: &ThemeConfig, path: &mut Vec<String>, out: &mut Vec<String>) {
    let flat = crate::groups::expand_variant_groups(value);
    for class in flat.split_whitespace() {
        let (variants, base) = split_variants(class);
        let (name, bang) = strip_important(base);
        match theme.compose.get(name) {
            Some(inner) if path.len() < MAX_DEPTH && !path.iter().any(|p| p == name) => {
                path.push(name.to_string());
                expand_into(&format!("{prefix}{variants}"), inner, important || bang, theme, path, out);
                path.pop();
            }
            _ => out.push(with_important(format!("{prefix}{class}"), important)),
        }
    }
}

/// The classes a compose token stands for, its variants and `!` applied to
/// each (`md:btn!` -> `md:px-4! md:py-2! …`); None when it isn't one.
pub fn expand_compose_token(token: &str, theme: &ThemeConfig) -> Option<Vec<String>> {
    if theme.compose.is_empty() {
        return None;
    }
    let (variants, base) = split_variants(token);
    let (name, important) = strip_important(base);
    let value = theme.compose.get(name)?;
    let mut out = Vec::new();
    let mut path = vec![name.to_string()];
    expand_into(variants, value, important, theme, &mut path, &mut out);
    Some(out)
}

/// `class_string` (groups already expanded) for the native resolver: every name's classes first, in
/// order, then `OWN_CLASSES`, then the element's own, so those win a tie as on the web. Unchanged
/// without compose.
pub fn expand_compose_classes(class_string: &str, theme: &ThemeConfig) -> String {
    if theme.compose.is_empty() {
        return class_string.to_string();
    }
    let mut composed = Vec::new();
    let mut own = Vec::new();
    for token in class_string.split_whitespace() {
        match expand_compose_token(token, theme) {
            Some(classes) => composed.extend(classes),
            None => own.push(token.to_string()),
        }
    }
    if composed.is_empty() {
        return class_string.to_string();
    }
    if !own.is_empty() {
        composed.push(OWN_CLASSES.to_string());
        composed.extend(own);
    }
    composed.join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn theme(entries: &[(&str, &str)]) -> ThemeConfig {
        let compose: HashMap<String, String> = entries.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect();
        ThemeConfig { compose, ..Default::default() }
    }

    #[test]
    fn expands_a_name_with_its_variants_groups_and_important() {
        let t = theme(&[("btn", "px-4 py-2 hover:(bg-blue-7 shadow-lg)")]);
        assert_eq!(expand_compose_token("btn", &t).unwrap(), ["px-4", "py-2", "hover:bg-blue-7", "hover:shadow-lg"]);
        assert_eq!(expand_compose_token("md:btn", &t).unwrap(), ["md:px-4", "md:py-2", "md:hover:bg-blue-7", "md:hover:shadow-lg"]);
        assert_eq!(expand_compose_token("btn!", &t).unwrap(), ["px-4!", "py-2!", "hover:bg-blue-7!", "hover:shadow-lg!"]);
        assert_eq!(expand_compose_token("md:!btn", &t).unwrap()[0], "md:px-4!");
        assert!(expand_compose_token("px-4", &t).is_none());
        assert!(expand_compose_token("btn-x", &t).is_none());
    }

    #[test]
    fn expands_a_name_used_inside_another_and_stops_at_a_cycle() {
        let t = theme(&[("btn", "px-4 rounded"), ("btn-primary", "btn bg-blue-6 hover:btn!"), ("a", "b p-1"), ("b", "a m-1")]);
        assert_eq!(
            expand_compose_token("btn-primary", &t).unwrap(),
            ["px-4", "rounded", "bg-blue-6", "hover:px-4!", "hover:rounded!"]
        );
        assert_eq!(expand_compose_token("a", &t).unwrap(), ["a", "m-1", "p-1"]);
    }

    /// The cases the Expo Go port (react-native/src/jsEngine/compose.ts) is held to as well.
    #[test]
    fn matches_every_shared_case() {
        let fixture: serde_json::Value = serde_json::from_str(include_str!("../tests/compose.json")).unwrap();
        let compose: HashMap<String, String> = fixture["compose"]
            .as_object()
            .unwrap()
            .iter()
            .map(|(k, v)| {
                let text = match v {
                    serde_json::Value::Array(parts) => parts.iter().filter_map(|p| p.as_str()).collect::<Vec<_>>().join(" "),
                    other => other.as_str().unwrap().to_string(),
                };
                (k.clone(), text)
            })
            .collect();
        let t = ThemeConfig { compose, ..Default::default() };
        for case in fixture["cases"].as_array().unwrap() {
            let (input, expected) = (case[0].as_str().unwrap(), case[1].as_str().unwrap());
            assert_eq!(expand_compose_classes(input, &t), expected, "{input}");
        }
    }

    #[test]
    fn native_order_puts_composed_classes_before_the_elements_own() {
        let t = theme(&[("btn", "px-4 py-2")]);
        assert_eq!(expand_compose_classes("px-8 btn flex", &t), "px-4 py-2 _kbown px-8 flex");
        assert_eq!(expand_compose_classes("px-8 flex", &t), "px-8 flex");
        assert_eq!(expand_compose_classes("px-8 btn", &theme(&[])), "px-8 btn");
    }
}
