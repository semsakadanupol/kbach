//! Resolves a class string into a flat React Native style object (JSON, camelCase keys), the native
//! side of css.rs. Covers what `resolvers::resolve_utility_native` resolves, plus variants that are
//! checked against values the caller passes on every call (native has no cascade or media queries;
//! see `native_modifier_state`):
//!   - `dark:` when `color_scheme == "dark"` (see nativeBridge.ts).
//!   - `active:` when `pressed` (only Pressable knows; see jsx-runtime.tsx).
//!   - `sm:` to `2xl:` when `width` is at least the breakpoint's `theme.screens` value (mobile first,
//!     as on the web).
//!   - the state variants stateVariants.ts has already checked (see `STATE_HOLD_MARKER`).
//!
//! They combine: `dark:sm:bg-blue-8` applies only when both hold. Other variants (`group-*`,
//! `has-[...]`, container queries …) parse but never apply on native.
//!
//! A clash on one property is settled by specificity (see `token_specificity`): the class with more
//! variants that hold wins in either order, so `"bg-blue-6 dark:bg-blue-8"` and `"dark:bg-blue-8
//! bg-blue-6"` both give blue-8 in dark mode. Equal ones go last-wins. `transform-none` clears
//! everything before it, whatever the specificity.

use crate::calc::reduce_constant_math;
use crate::narrowness;
use crate::parser::{parse_class, ParsedClass};
use crate::registry;
use crate::resolvers::{resolve_utility, resolve_utility_native, substitute_mode_aware_color_token, Declaration};
use crate::theme::ThemeConfig;
use serde_json::{json, Map, Number, Value};
use std::collections::HashMap;

/// What `stateVariants.ts` puts in place of each state variant that holds (`hover:`, `focus:`,
/// `disabled:`, `aria-*`, `data-*`), so it still counts toward specificity, like `dark:`.
/// `native_modifier_state` treats it as always true: the runtime drops the class when the state
/// doesn't hold.
pub const STATE_HOLD_MARKER: &str = "_kbon";

/// Classes that style nothing themselves: `group` and `peer` only mark elements for `group-hover:`
/// and `peer-hover:`, and `not-prose` keeps `prose` out. Resolving to nothing would look like an unknown class, so they're listed.
/// Same list as kbach-react's `MARKER_CLASSES`.
const MARKER_UTILITIES: &[&str] = &["group", "peer", "not-prose"];

/// `"group"`/`"peer"`, or a named one (`"group/sidebar"`, `"peer/field"`; see
/// `split_named_group_suffix` in registry.rs).
fn is_marker_utility(utility: &str) -> bool {
    if MARKER_UTILITIES.contains(&utility) {
        return true;
    }
    match utility.rsplit_once('/') {
        Some((base, name)) => MARKER_UTILITIES.contains(&base) && !name.is_empty(),
        None => false,
    }
}

/// Whether the class's utility (ignoring variants) is a real Kbach utility anywhere. Uses
/// `resolve_utility` (the web, full vocabulary), not the native one: a utility native doesn't
/// support (`grid-cols-3`, `blur`) is not a typo and must not warn as one.
fn is_recognized_utility(parsed: &ParsedClass, theme: &ThemeConfig) -> bool {
    is_marker_utility(&parsed.utility) || resolve_utility(parsed, theme).is_some()
}

/// The alphabet a base utility token (no modifiers, no brackets) is built
/// from — used only to generate edit candidates below, not for parsing.
const EDIT_ALPHABET: &[char] = &[
    'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w',
    'x', 'y', 'z', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '-',
];

/// Every string one edit away from `base`: delete, swap two neighbors, replace, insert. Swapping
/// catches the most common typo ("cetner" -> "center") in one edit. Only distance 1; further away
/// is guessing.
pub(crate) fn edit_distance_1_candidates(base: &str) -> Vec<String> {
    let chars: Vec<char> = base.chars().collect();
    let n = chars.len();
    let mut out = Vec::with_capacity(n * EDIT_ALPHABET.len() * 2);

    for i in 0..n {
        let mut c = chars.clone();
        c.remove(i);
        out.push(c.into_iter().collect());
    }
    for i in 0..n.saturating_sub(1) {
        let mut c = chars.clone();
        c.swap(i, i + 1);
        out.push(c.into_iter().collect());
    }
    for i in 0..n {
        for &ch in EDIT_ALPHABET {
            if chars[i] == ch {
                continue;
            }
            let mut c = chars.clone();
            c[i] = ch;
            out.push(c.into_iter().collect());
        }
    }
    for i in 0..=n {
        for &ch in EDIT_ALPHABET {
            let mut c = chars.clone();
            c.insert(i, ch);
            out.push(c.into_iter().collect());
        }
    }
    out
}

/// Makes any text readable inside a warning: LogBox shows raw text, so newlines would break the
/// one-fact-per-line layout, a `"` would break the quoting, and a very long value would fill the
/// screen. Not a security matter; the text is JSON-encoded anyway.
fn sanitize_for_warning(value: &str) -> String {
    const MAX_CHARS: usize = 60;
    let escaped: String = value
        .chars()
        .map(|c| match c {
            '"' => '\'',
            '\n' | '\r' => ' ',
            c => c,
        })
        .collect();
    if escaped.chars().count() <= MAX_CHARS {
        return escaped;
    }
    let truncated: String = escaped.chars().take(MAX_CHARS).collect();
    format!("{truncated}…")
}

/// The typo warning, shared by both places below. Native only: the JS engine has no full web
/// vocabulary to check against.
fn typo_warning(token: &str, _parsed: &ParsedClass, theme: &ThemeConfig) -> String {
    // Show `hover:flexx`, not `_kbon:flexx`.
    let display = sanitize_for_warning(
        &token
            .split(':')
            .filter(|seg| *seg != STATE_HOLD_MARKER)
            .collect::<Vec<_>>()
            .join(":"),
    );
    let written: String = token.split(':').filter(|seg| *seg != STATE_HOLD_MARKER).collect::<Vec<_>>().join(":");
    // the shared suggester: Tailwind shades (bg-blue-500 -> bg-blue-6), then typos
    match crate::suggest::suggest_class(&written, theme) {
        Some(suggestion) => {
            let suggestion = sanitize_for_warning(&suggestion);
            format!("[Kbach] \"{display}\" doesn't match any known Kbach utility — did you mean \"{suggestion}\"? (skipped)")
        }
        None => format!("[Kbach] \"{display}\" doesn't match any known Kbach utility — typo? (skipped)"),
    }
}

/// Whether one variant holds, for the kinds native understands; `None` for any other, which counts
/// as not holding. Reads `registry::resolve`, so the variant definitions live in one place.
fn native_modifier_state(modifier: &str, theme: &ThemeConfig, color_scheme: &str, pressed: bool, width: f64) -> Option<bool> {
    // `stateVariants.ts`'s stand-in for an already-satisfied prop-based
    // state modifier — see `STATE_HOLD_MARKER`'s own doc comment.
    if modifier == STATE_HOLD_MARKER {
        return Some(true);
    }
    let Some(def) = registry::resolve(modifier) else {
        // Breakpoints the static registry doesn't list, from the theme, as css.rs's
        // `theme_modifier` does on the web: a config breakpoint (`extend.screens: { '3xl': 1920 }`
        // -> `3xl:`) holds from that width up, and `max-<breakpoint>:` below it.
        if let Some(&min) = theme.screens.get(modifier) {
            return Some(width >= min);
        }
        if let Some(&max) = modifier.strip_prefix("max-").and_then(|bp| theme.screens.get(bp)) {
            return Some(width < max);
        }
        // `min-md:` is `md:` spelled out
        if let Some(&min) = modifier.strip_prefix("min-").and_then(|bp| theme.screens.get(bp)) {
            return Some(width >= min);
        }
        // `not-dark:`, and `not-` on a breakpoint: `not-md:`, `not-max-md:`.
        if let Some(rest) = modifier.strip_prefix("not-") {
            if rest == "dark" {
                return Some(color_scheme != "dark");
            }
            let is_breakpoint = |name: &str| theme.screens.contains_key(name);
            if is_breakpoint(rest) || rest.strip_prefix("max-").is_some_and(is_breakpoint) || rest.strip_prefix("min-").is_some_and(is_breakpoint) {
                return native_modifier_state(rest, theme, color_scheme, pressed, width).map(|holds| !holds);
            }
        }
        return None;
    };
    if def.dark {
        return Some(color_scheme == "dark");
    }
    if def.pseudo.as_deref() == Some(":active") {
        return Some(pressed);
    }
    if def.is_responsive {
        let min_width = theme.screens.get(modifier)?;
        return Some(width >= *min_width);
    }
    // Arbitrary `min-[500px]:` and `max-[30rem]:`: the same width check as the named breakpoints,
    // with the value read from `media_query` (`"(min-width: <value>)"` or `"(width < <value>)"`;
    // see registry.rs). Uses `calc::reduce_constant_math` (inside a `calc(...)`) for px and rem. A
    // percentage or viewport unit can't be checked on native.
    if let Some(mq) = &def.media_query {
        // `max-[…]` is strictly below its width (`(width < …)`), so it never
        // overlaps `min-[…]` at the same value.
        let (is_min, value) = if let Some(v) = mq.strip_prefix("(min-width:") {
            (true, v.strip_suffix(')')?)
        } else {
            (false, mq.strip_prefix("(width <")?.strip_suffix(')')?)
        };
        let px = crate::calc::reduce_constant_math(&format!("calc({})", value.trim()))?;
        return Some(if is_min { width >= px } else { width < px });
    }
    None
}

/// CSS's kebab-case property names -> RN's camelCase style keys
/// ("background-color" -> "backgroundColor", "flex-direction" -> "flexDirection").
fn kebab_to_camel(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut upper_next = false;
    for ch in s.chars() {
        if ch == '-' {
            upper_next = true;
        } else if upper_next {
            out.extend(ch.to_uppercase());
            upper_next = false;
        } else {
            out.push(ch);
        }
    }
    out
}

/// CSS properties React Native wants as numbers, not strings: mostly lengths, plus a few plain
/// numbers (`shadow-opacity`, `elevation`).
const NUMERIC_LENGTH_PROPS: &[&str] = &[
    "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
    "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
    "gap", "column-gap", "row-gap",
    "width", "height", "min-width", "max-width", "min-height", "max-height",
    "top", "right", "bottom", "left", "inset",
    "border-radius", "border-width", "font-size", "z-index",
    "line-height", "letter-spacing",
    "flex", "flex-grow", "flex-shrink", "order", "flex-basis",
    "shadow-opacity", "shadow-radius", "elevation", "opacity",
    // Per-side border widths and per-corner radii are numbers too.
    "border-top-width", "border-right-width", "border-bottom-width", "border-left-width",
    "border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius",
    "outline-width", "outline-offset",
    // Transform parts whose React Native value is a number: translate (a length) and scale (a
    // factor). Rotate and skew stay out: React Native wants strings like `"45deg"`.
    "transform-op-translate-x", "transform-op-translate-y",
    "transform-op-scale-x", "transform-op-scale-y",
];

/// A value that is only a percentage (`"50%"`, `"-33.3%"`), which React Native takes as is. A
/// `calc(...)` containing `%` is not.
fn is_plain_percentage(value: &str) -> bool {
    let Some(digits) = value.strip_suffix('%') else { return false };
    let digits = digits.strip_prefix('-').unwrap_or(digits);
    !digits.is_empty() && digits.chars().all(|c| c.is_ascii_digit() || c == '.')
}

/// Turns a CSS value into its React Native form. Returns `(None, warning)` when React Native can't
/// use the value, so the caller drops it (see `resolve_style_json`).
///
/// For `NUMERIC_LENGTH_PROPS`, in order: remove `px`; turn `rem` into px (× 16); read a plain
/// number (`z-index`'s `"50"`); keep a plain percentage; reduce a constant
/// `calc()`/`clamp()`/`min()`/`max()` (see `calc.rs`: `calc(16px+8px)` is `24`; `calc(50%-0.5rem)`
/// needs the parent's size). Anything else (a percentage calc, a `var(...)`, an unknown unit) is
/// dropped with a warning.
///
/// Other properties (colors, `flexDirection`, `borderStyle` …) pass through as strings.
fn rn_style_value(property: &str, value: &str) -> (Option<Value>, Option<String>) {
    // On the web, a non-hex color with an opacity is `color-mix(in srgb, <color> N%, transparent)`
    // (color.rs `color_value`). React Native can't read color-mix, so native keeps the plain color.
    // Hex and light/dark colors already arrive as `rgba(...)`.
    if let Some(inner) = value.strip_prefix("color-mix(in srgb, ").and_then(|v| v.strip_suffix(", transparent)")) {
        if let Some((color, _pct)) = inner.rsplit_once(' ') {
            return rn_style_value(property, color);
        }
    }
    // React Native's new architecture only reliably takes a number for `aspectRatio`; a string like
    // `"16/9"` collapses the element. So `a / b` becomes a number. `auto` has no number and means
    // no constraint, so it's dropped.
    if property == "aspect-ratio" {
        if value.trim() == "auto" {
            return (None, None);
        }
        let n = match value.split('/').map(str::trim).collect::<Vec<_>>().as_slice() {
            [a] => a.parse::<f64>().ok(),
            [a, b] => match (a.parse::<f64>(), b.parse::<f64>()) {
                (Ok(a), Ok(b)) if b != 0.0 => Some(a / b),
                _ => None,
            },
            _ => None,
        };
        return (n.and_then(Number::from_f64).map(Value::Number), None);
    }

    if !NUMERIC_LENGTH_PROPS.contains(&property) {
        return (Some(Value::String(value.to_string())), None);
    }

    // `auto` is a real React Native value for margin (`mx-auto`), width, height, inset and
    // flex-basis. Checked before the number parsing below, which would drop it with a wrong
    // warning.
    if value == "auto" {
        return (Some(Value::String("auto".to_string())), None);
    }

    let px = if let Some(px) = value.strip_suffix("px") {
        px.parse::<f64>().ok()
    } else if let Some(rem) = value.strip_suffix("rem") {
        rem.parse::<f64>().ok().map(|n| n * 16.0)
    } else {
        value.parse::<f64>().ok()
    };
    if let Some(n) = px.and_then(Number::from_f64) {
        return (Some(Value::Number(n)), None);
    }

    if is_plain_percentage(value) {
        return (Some(Value::String(value.to_string())), None);
    }

    if let Some(n) = reduce_constant_math(value).and_then(Number::from_f64) {
        return (Some(Value::Number(n)), None);
    }

    // Plain text, one short line per part: LogBox shows raw text. Keep the wording the same as
    // jsEngine/resolveStyle.ts's warning.
    let value = sanitize_for_warning(value);
    let warning = format!(
        "[Kbach] \"{value}\" isn't a valid native value for \"{property}\" — dropped.\n\
         calc()/min()/max()/clamp() only resolve on native when every operand is a constant px/rem length \
         (no %, vw, vh, var(), or other viewport/CSS-variable units — those need real layout/DOM, which \
         doesn't exist on native at paint time).\n\
         Fix: use a plain px/rem calc, a fraction utility (e.g. w-1/2), or resolve this value in JS instead."
    );
    (None, Some(warning))
}

/// The entry for the WASM export: parses `theme_json`, resolves, and returns JSON. A theme
/// that doesn't parse gives an empty object instead of panicking.
///
/// Values dropped as invalid on native come back under `"__kbachWarnings"` in the same object;
/// nativeBridge.ts prints them in development and removes the key. With no warnings the key is left
/// out.
pub fn resolve_style_json(class_string: &str, theme_json: &str, color_scheme: &str, pressed: bool, width: f64) -> String {
    let theme = match crate::theme::parse_theme_cached(theme_json) {
        Some(t) => t,
        None => return "{}".to_string(),
    };
    let (mut style, warnings) = resolve_style_with_warnings(class_string, &theme, color_scheme, pressed, width);
    if !warnings.is_empty() {
        style.insert("__kbachWarnings".to_string(), Value::Array(warnings.into_iter().map(Value::String).collect()));
    }
    serde_json::to_string(&style).unwrap_or_else(|_| "{}".to_string())
}

/// `resolve_style` plus the warnings it found (see `rn_style_value`). Maps a transform marker
/// (`transform::native_resolve`'s output) to the React Native transform key it fills. Lookup only;
/// `TRANSFORM_OP_ORDER` sets the array's order.
const TRANSFORM_OP_KEYS: &[(&str, &str)] = &[
    ("transform-op-translate-x", "translateX"),
    ("transform-op-translate-y", "translateY"),
    ("transform-op-rotate", "rotate"),
    ("transform-op-rotate-x", "rotateX"),
    ("transform-op-rotate-y", "rotateY"),
    ("transform-op-rotate-z", "rotateZ"),
    ("transform-op-skew-x", "skewX"),
    ("transform-op-skew-y", "skewY"),
    ("transform-op-scale-x", "scaleX"),
    ("transform-op-scale-y", "scaleY"),
];

/// The fixed order of the `transform` array, whatever order the classes were written in, as on the
/// web.
const TRANSFORM_OP_ORDER: &[&str] =
    &["translateX", "translateY", "rotate", "rotateX", "rotateY", "rotateZ", "skewX", "skewY", "scaleX", "scaleY"];

/// A class's specificity: how many variants it has (`dark:`, `sm:`, `active:`, `min-[…]:`, or a
/// `_kbon` for a held `hover:`/`focus:`/`aria-*`/`data-*`); all of them hold by the time this is
/// read. The more specific class wins a clash in either order: `dark:bg-black bg-white` and
/// `bg-white dark:bg-black` both give black in dark mode. The web gets this from css.rs's tiers;
/// native has no cascade. Equal ones go last-wins.
///
/// Between classes with as many variants, the element's own beat a compose name's, then the narrower
/// one wins (`pl-8` over `px-4`, narrowness.rs).
fn token_specificity(parsed: &ParsedClass, own: bool) -> usize {
    let limit = usize::from(narrowness::LIMIT);
    (parsed.modifiers.len() * 2 + usize::from(own)) * limit + usize::from(narrowness::narrowness(parsed))
}

pub fn resolve_style_with_warnings(
    class_string: &str,
    theme: &ThemeConfig,
    color_scheme: &str,
    pressed: bool,
    width: f64,
) -> (Map<String, Value>, Vec<String>) {
    // Variant groups (`hover:(a b)`) into plain classes first (groups.rs); then compose names into
    // their classes, before the element's own so those win a tie, as on the web (compose.rs).
    let class_string = crate::compose::expand_compose_classes(&crate::groups::expand_variant_groups(class_string), theme);
    let mut style = StyleBuilder::default();

    let mut own = !class_string.split_whitespace().any(|token| token == crate::compose::OWN_CLASSES);

    for raw_token in class_string.split_whitespace() {
        if raw_token == crate::compose::OWN_CLASSES {
            own = true;
            continue;
        }
        // A mode-aware color name (`bg-surface`, with `surface` a `{ light, dark }` color) becomes
        // the hex for `color_scheme` (see `substitute_mode_aware_color_token`). Other classes pass
        // through.
        let token = substitute_mode_aware_color_token(raw_token, theme, color_scheme);
        let parsed = parse_class(&token);

        let applies = parsed
            .modifiers
            .iter()
            .all(|m| native_modifier_state(m, theme, color_scheme, pressed, width) == Some(true));
        let decls = if applies { resolve_utility_native(&parsed, theme) } else { None };

        match decls {
            Some(decls) => {
                let specificity = token_specificity(&parsed, own);
                for decl in &decls {
                    style.add(decl, specificity);
                }
            }
            // No style from it: a variant that doesn't hold now, a real utility native doesn't
            // support (grid-cols-3), or a typo. A typo warns in either case
            // (`dark:flexx-center` in light mode is still one). `is_recognized_utility` tells them
            // apart with the web resolver, but only now, after the cheaper native one.
            None if !is_recognized_utility(&parsed, theme) => {
                style.warnings.push(typo_warning(&token, &parsed, theme));
            }
            None => {}
        }
    }

    style.finish()
}

/// Puts a React Native style together, one declaration at a time.
///
/// Every key keeps the highest specificity that set it, and a class only overwrites a key when it's
/// at least as specific (see `token_specificity`): `dark:bg-black bg-white` is black in dark mode
/// either way round. A missing key counts as 0, so plain classes go last-wins.
#[derive(Default)]
struct StyleBuilder {
    style: Map<String, Value>,
    specificity: HashMap<String, usize>,
    /// The parts of React Native's ordered `transform` array, which `finish` builds.
    transforms: Map<String, Value>,
    transform_specificity: HashMap<&'static str, usize>,
    warnings: Vec<String>,
}

impl StyleBuilder {
    fn add(&mut self, decl: &Declaration, specificity: usize) {
        if is_web_only(decl) {
            return;
        }
        match decl.property.as_str() {
            "shadow-offset-x" => return self.add_shadow_offset("width", &decl.value, specificity),
            "shadow-offset-y" => return self.add_shadow_offset("height", &decl.value, specificity),
            // `transform-none` clears every part collected so far, whatever its specificity, and
            // lets later ones start again: "scale-150 transform-none" has no transform,
            // "transform-none scale-150" keeps the scale. Order-dependent on purpose, like
            // `all: unset`.
            "transform-op-none" => {
                self.transforms.clear();
                self.transform_specificity.clear();
                return;
            }
            _ => {}
        }

        if let Some((_, part)) = TRANSFORM_OP_KEYS.iter().find(|(property, _)| *property == decl.property) {
            if specificity < self.transform_specificity.get(part).copied().unwrap_or(0) {
                return;
            }
            if let Some(value) = self.value_of(decl) {
                self.transforms.insert(part.to_string(), value);
                self.transform_specificity.insert(part, specificity);
            }
            return;
        }

        let key = kebab_to_camel(&decl.property);
        if specificity < self.specificity_of(&key) {
            return;
        }
        if let Some(value) = self.value_of(decl) {
            self.specificity.insert(key.clone(), specificity);
            self.style.insert(key, value);
        }
    }

    /// React Native's `shadowOffset` is `{width, height}`; effects.rs gives two flat properties.
    ///
    /// It counts as one key: a less specific class can't change either axis once a more specific
    /// one set it. Equal specificity still merges (one class's x with another's y).
    fn add_shadow_offset(&mut self, axis: &str, value: &str, specificity: usize) {
        const KEY: &str = "shadowOffset";
        if specificity < self.specificity_of(KEY) {
            return;
        }
        let Some(offset) = value.parse::<f64>().ok().and_then(Number::from_f64) else { return };
        let both = self.style.entry(KEY).or_insert_with(|| Value::Object(Map::new()));
        if let Value::Object(both) = both {
            both.insert(axis.to_string(), Value::Number(offset));
        }
        self.specificity.insert(KEY.to_string(), specificity);
    }

    fn specificity_of(&self, key: &str) -> usize {
        self.specificity.get(key).copied().unwrap_or(0)
    }

    /// The declaration's value as React Native takes it. Keeps the warning when there's one.
    fn value_of(&mut self, decl: &Declaration) -> Option<Value> {
        let (value, warning) = rn_style_value(&decl.property, &decl.value);
        self.warnings.extend(warning);
        value
    }

    fn finish(mut self) -> (Map<String, Value>, Vec<String>) {
        if !self.transforms.is_empty() {
            let parts = TRANSFORM_OP_ORDER
                .iter()
                .filter_map(|part| Some(json!({ (*part): self.transforms.get(*part)? })))
                .collect();
            self.style.insert("transform".to_string(), Value::Array(parts));
        }
        (self.style, self.warnings)
    }
}

/// Declarations that only mean something in a browser:
///
/// - divide's and space's markers (`__…`): React Native has no selector for children;
/// - CSS custom properties (`--kb-outline-style`, `--kb-leading` …) and `var()` values: React
///   Native has no variables (they gave keys like `KbRingWidth`);
/// - properties it doesn't have. An outline width alone still draws: its outline style defaults to
///   solid.
fn is_web_only(decl: &Declaration) -> bool {
    decl.property.starts_with("__")
        || decl.property.starts_with("--")
        || decl.value.contains("var(")
        || matches!(decl.property.as_str(), "outline" | "object-position" | "container-type" | "container-name")
}

/// `resolve_style_with_warnings` without the warnings, for the tests.
#[cfg(test)]
pub fn resolve_style(class_string: &str, theme: &ThemeConfig, color_scheme: &str, pressed: bool, width: f64) -> Map<String, Value> {
    resolve_style_with_warnings(class_string, theme, color_scheme, pressed, width).0
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::theme::ColorValue;
    use std::collections::HashMap;

    // A width for tests that don't test breakpoints. theme() sets no `screens`, so no breakpoint
    // applies anyway.
    const W: f64 = 400.0;

    fn theme() -> ThemeConfig {
        let mut colors = HashMap::new();
        colors.insert("blue-6".to_string(), ColorValue::Plain("#2563eb".to_string()));
        ThemeConfig { colors, ..Default::default() }
    }

    #[test]
    fn expands_variant_groups_as_if_each_class_were_written_out() {
        // React Native: a group resolves exactly as its classes written out, for both press states
        for pressed in [false, true] {
            let grouped = resolve_style("flex active:(bg-blue-6 opacity-50)", &theme(), "light", pressed, W);
            let flat = resolve_style("flex active:bg-blue-6 active:opacity-50", &theme(), "light", pressed, W);
            assert_eq!(grouped, flat, "pressed: {pressed}");
        }
        let pressed = resolve_style("active:(bg-blue-6 opacity-50)", &theme(), "light", true, W);
        assert_eq!(pressed.get("backgroundColor").unwrap(), "#2563eb");
    }

    #[test]
    fn resolves_a_compose_name_to_its_classes_the_elements_own_winning_a_tie() {
        let mut t = theme();
        t.compose.insert("btn".to_string(), "flex p-4 active:(bg-blue-6 opacity-50)".to_string());
        for pressed in [false, true] {
            assert_eq!(
                resolve_style("btn", &t, "light", pressed, W),
                resolve_style("flex p-4 active:bg-blue-6 active:opacity-50", &t, "light", pressed, W),
                "pressed: {pressed}"
            );
        }
        // the element's own p-2 wins over btn's p-4, written before or after it, as on the web
        for written in ["btn p-2", "p-2 btn"] {
            assert_eq!(resolve_style(written, &t, "light", false, W).get("padding").unwrap().as_f64(), Some(8.0), "{written}");
        }
        // variants and ! on the name reach each of its classes
        assert_eq!(resolve_style("active:btn", &t, "light", true, W).get("padding").unwrap().as_f64(), Some(16.0));
        assert!(resolve_style("active:btn", &t, "light", false, W).get("padding").is_none());
    }

    #[test]
    fn resolves_layout_and_color_utilities_to_a_flat_camelcase_style_object() {
        let style = resolve_style("flex items-center bg-blue-6", &theme(), "light", false, W);
        assert_eq!(style.get("display").unwrap(), "flex");
        assert_eq!(style.get("alignItems").unwrap(), "center");
        assert_eq!(style.get("backgroundColor").unwrap(), "#2563eb");
    }

    #[test]
    fn resolves_font_weight_text_transform_and_decoration_as_strings() {
        let style = resolve_style("font-bold uppercase underline", &theme(), "light", false, W);
        assert_eq!(style.get("fontWeight").unwrap(), "700");
        assert_eq!(style.get("textTransform").unwrap(), "uppercase");
        assert_eq!(style.get("textDecorationLine").unwrap(), "underline");
    }

    #[test]
    fn skips_unknown_modifier_chains_regardless_of_state() {
        // hover: isn't one native knows; every variant in the chain must hold, so dark:hover:
        // doesn't apply.
        let style = resolve_style("hover:flex dark:hover:flex", &theme(), "dark", true, W);
        assert!(style.is_empty());
    }

    #[test]
    fn combines_dark_and_active_modifiers_requiring_both_to_hold() {
        let resolves = |scheme: &str, pressed: bool| resolve_style("dark:active:flex", &theme(), scheme, pressed, W);
        assert!(resolves("light", false).is_empty());
        assert!(resolves("dark", false).is_empty());
        assert!(resolves("light", true).is_empty());
        assert_eq!(resolves("dark", true).get("display").unwrap(), "flex");
    }

    #[test]
    fn applies_dark_modifier_only_when_scheme_is_dark() {
        let mut t = theme();
        t.colors.insert("blue-8".to_string(), ColorValue::Plain("#1e40af".to_string()));

        let light = resolve_style("dark:bg-blue-8", &t, "light", false, W);
        assert!(light.is_empty());

        let dark = resolve_style("dark:bg-blue-8", &t, "dark", false, W);
        assert_eq!(dark.get("backgroundColor").unwrap(), "#1e40af");
    }

    #[test]
    fn a_modifier_variant_beats_a_plain_class_for_the_same_prop_regardless_of_source_order() {
        // The more specific class wins whichever comes first, as on the web.
        let mut t = theme();
        t.colors.insert("black".to_string(), ColorValue::Plain("#000000".to_string()));
        t.colors.insert("white".to_string(), ColorValue::Plain("#ffffff".to_string()));

        for order in ["dark:bg-black bg-white", "bg-white dark:bg-black"] {
            let dark = resolve_style(order, &t, "dark", false, W);
            assert_eq!(dark.get("backgroundColor").unwrap(), "#000000", "dark, `{order}`");
            let light = resolve_style(order, &t, "light", false, W);
            assert_eq!(light.get("backgroundColor").unwrap(), "#ffffff", "light, `{order}`");
        }
    }

    #[test]
    fn the_narrower_class_wins_in_either_order() {
        for (wide, narrow, key, expected) in [
            ("px-4", "pl-8", "paddingLeft", 32.0),
            ("size-4", "w-8", "width", 32.0),
            ("inset-x-4", "left-8", "left", 32.0),
            ("rounded-t-[4px]", "rounded-tl-[9px]", "borderTopLeftRadius", 9.0),
            ("border-x-2", "border-l-4", "borderLeftWidth", 4.0),
        ] {
            for written in [format!("{wide} {narrow}"), format!("{narrow} {wide}")] {
                assert_eq!(resolve_style(&written, &theme(), "light", false, W).get(key).unwrap().as_f64(), Some(expected), "{written}");
            }
        }
        // more variants still win, narrow or not
        let pressed = resolve_style("active:size-4 w-8", &theme(), "light", true, W);
        assert_eq!(pressed.get("width").unwrap().as_f64(), Some(16.0));
        // and so do the element's own classes over a compose name's
        let mut t = theme();
        t.compose.insert("btn".to_string(), "w-4 pl-4".to_string());
        for written in ["btn size-8 px-8", "px-8 size-8 btn"] {
            let style = resolve_style(written, &t, "light", false, W);
            assert_eq!((style.get("width").unwrap().as_f64(), style.get("paddingLeft").unwrap().as_f64()), (Some(32.0), Some(32.0)), "{written}");
        }
    }

    #[test]
    fn two_equal_specificity_classes_still_resolve_by_source_order() {
        let mut t = theme();
        t.colors.insert("black".to_string(), ColorValue::Plain("#000000".to_string()));
        t.colors.insert("white".to_string(), ColorValue::Plain("#ffffff".to_string()));

        assert_eq!(resolve_style("bg-black bg-white", &t, "light", false, W).get("backgroundColor").unwrap(), "#ffffff");
        assert_eq!(resolve_style("bg-white bg-black", &t, "light", false, W).get("backgroundColor").unwrap(), "#000000");
        assert_eq!(
            resolve_style("dark:bg-black dark:bg-white", &t, "dark", false, W).get("backgroundColor").unwrap(),
            "#ffffff",
        );
    }

    #[test]
    fn the_state_hold_marker_counts_toward_specificity() {
        // `stateVariants.ts` emits `_kbon:` for a satisfied hover:/focus:/
        // aria-*/data-* — it must beat a plain class the same way `dark:` does.
        let mut t = theme();
        t.colors.insert("black".to_string(), ColorValue::Plain("#000000".to_string()));
        t.colors.insert("white".to_string(), ColorValue::Plain("#ffffff".to_string()));

        for order in ["_kbon:bg-black bg-white", "bg-white _kbon:bg-black"] {
            let out = resolve_style(order, &t, "light", false, W);
            assert_eq!(out.get("backgroundColor").unwrap(), "#000000", "`{order}`");
        }
    }

    #[test]
    fn a_plain_class_naming_a_mode_aware_color_resolves_to_the_current_schemes_side() {
        // A mode-aware color from kbach.config.js's `dark` block must resolve.
        let mut t = theme();
        t.colors.insert(
            "surface".to_string(),
            ColorValue::ModeAware { light: "#f9fafb".to_string(), dark: "#111827".to_string() },
        );

        let light = resolve_style("bg-surface", &t, "light", false, W);
        assert_eq!(light.get("backgroundColor").unwrap(), "#f9fafb");

        let dark = resolve_style("bg-surface", &t, "dark", false, W);
        assert_eq!(dark.get("backgroundColor").unwrap(), "#111827");
    }

    #[test]
    fn an_inline_opacity_suffix_works_on_a_mode_aware_color_too() {
        // `bg-surface/50`: the opacity is split off before looking up the color, on native and the
        // web.
        let mut t = theme();
        t.colors.insert(
            "surface".to_string(),
            ColorValue::ModeAware { light: "#f9fafb".to_string(), dark: "#111827".to_string() },
        );

        let light = resolve_style("bg-surface/50", &t, "light", false, W);
        assert_eq!(light.get("backgroundColor").unwrap(), "rgba(249,250,251,0.5)");

        let dark = resolve_style("bg-surface/50", &t, "dark", false, W);
        assert_eq!(dark.get("backgroundColor").unwrap(), "rgba(17,24,39,0.5)");

        // An explicit `dark:` modifier composes with opacity the same way.
        let dark_prefixed = resolve_style("dark:bg-surface/50", &t, "dark", false, W);
        assert_eq!(dark_prefixed.get("backgroundColor").unwrap(), "rgba(17,24,39,0.5)");
    }

    #[test]
    fn a_plain_class_naming_a_mode_aware_color_on_border_resolves_to_border_color() {
        // `border-background` (mode-aware) becomes `border-[#050505]` before border.rs sees it; an
        // arbitrary color must become border-color, not border-width.
        let mut t = theme();
        t.colors.insert(
            "background".to_string(),
            ColorValue::ModeAware { light: "#f9fafb".to_string(), dark: "#050505".to_string() },
        );

        let light = resolve_style("border-background", &t, "light", false, W);
        assert_eq!(light.get("borderColor").unwrap(), "#f9fafb");
        assert!(light.get("borderWidth").is_none());

        let dark = resolve_style("border-background", &t, "dark", false, W);
        assert_eq!(dark.get("borderColor").unwrap(), "#050505");
        assert!(dark.get("borderWidth").is_none());
    }

    #[test]
    fn aspect_ratio_resolves_to_a_number_not_a_css_ratio_string() {
        let t = theme();
        // Fabric's aspectRatio prop parser wants a number, not "3 / 4".
        assert_eq!(resolve_style("aspect-[3/4]", &t, "light", false, W).get("aspectRatio").unwrap(), 0.75);
        assert_eq!(resolve_style("aspect-square", &t, "light", false, W).get("aspectRatio").unwrap(), 1.0);
        assert_eq!(resolve_style("aspect-[16/10]", &t, "light", false, W).get("aspectRatio").unwrap(), 1.6);
        // `aspect-auto` has no numeric form — dropped, leaving aspectRatio unset.
        assert!(resolve_style("aspect-auto", &t, "light", false, W).get("aspectRatio").is_none());
    }

    #[test]
    fn auto_passes_through_for_margin_width_and_inset_instead_of_being_dropped() {
        let t = theme();
        // `mx-auto` -> real RN auto margins; must NOT warn/drop.
        let mx = resolve_style("mx-auto", &t, "light", false, W);
        assert_eq!(mx.get("marginLeft").unwrap(), "auto");
        assert_eq!(mx.get("marginRight").unwrap(), "auto");
        assert!(!mx.contains_key("__kbachWarnings"));

        assert_eq!(resolve_style("w-auto", &t, "light", false, W).get("width").unwrap(), "auto");
        assert_eq!(resolve_style("mt-auto", &t, "light", false, W).get("marginTop").unwrap(), "auto");

        let (_, warnings) = resolve_style_with_warnings("mx-auto", &t, "light", false, W);
        assert!(warnings.is_empty());
    }

    #[test]
    fn applies_active_modifier_only_when_pressed() {
        let mut t = theme();
        t.colors.insert("blue-8".to_string(), ColorValue::Plain("#1e40af".to_string()));

        let resting = resolve_style("active:bg-blue-8", &t, "light", false, W);
        assert!(resting.is_empty());

        let pressed = resolve_style("active:bg-blue-8", &t, "light", true, W);
        assert_eq!(pressed.get("backgroundColor").unwrap(), "#1e40af");
    }

    #[test]
    fn applies_a_responsive_modifier_only_once_the_width_reaches_its_breakpoint() {
        let mut t = theme();
        t.screens.insert("sm".to_string(), 640.0);
        t.colors.insert("blue-8".to_string(), ColorValue::Plain("#1e40af".to_string()));

        let narrow = resolve_style("bg-blue-6 sm:bg-blue-8", &t, "light", false, 400.0);
        assert_eq!(narrow.get("backgroundColor").unwrap(), "#2563eb");

        // Real Tailwind's min-width semantics: AT the breakpoint counts as
        // reached, not just strictly past it.
        let at_breakpoint = resolve_style("bg-blue-6 sm:bg-blue-8", &t, "light", false, 640.0);
        assert_eq!(at_breakpoint.get("backgroundColor").unwrap(), "#1e40af");

        let wide = resolve_style("bg-blue-6 sm:bg-blue-8", &t, "light", false, 800.0);
        assert_eq!(wide.get("backgroundColor").unwrap(), "#1e40af");
    }

    #[test]
    fn applies_an_arbitrary_min_width_breakpoint_the_same_way_named_ones_work() {
        let mut t = theme();
        t.colors.insert("blue-8".to_string(), ColorValue::Plain("#1e40af".to_string()));

        let narrow = resolve_style("bg-blue-6 min-[500px]:bg-blue-8", &t, "light", false, 400.0);
        assert_eq!(narrow.get("backgroundColor").unwrap(), "#2563eb");

        // Real Tailwind's min-width semantics: AT the breakpoint counts as reached.
        let at_breakpoint = resolve_style("bg-blue-6 min-[500px]:bg-blue-8", &t, "light", false, 500.0);
        assert_eq!(at_breakpoint.get("backgroundColor").unwrap(), "#1e40af");

        let wide = resolve_style("bg-blue-6 min-[500px]:bg-blue-8", &t, "light", false, 800.0);
        assert_eq!(wide.get("backgroundColor").unwrap(), "#1e40af");
    }

    #[test]
    fn an_arbitrary_breakpoint_with_an_unreducible_unit_never_resolves_on_native() {
        // Percentages and viewport units can't be checked on native, so they stay unsupported.
        let t = theme();
        let r = resolve_style("bg-blue-6 min-[50vw]:bg-blue-8", &t, "light", false, 900.0);
        assert_eq!(r.get("backgroundColor").unwrap(), "#2563eb");
    }

    #[test]
    fn a_screen_name_with_no_matching_theme_entry_never_resolves() {
        // theme() has no `screens`, so a known breakpoint with no width is skipped.
        let style = resolve_style("sm:flex", &theme(), "light", false, 10_000.0);
        assert!(style.is_empty());
    }

    #[test]
    fn combines_dark_and_responsive_modifiers_requiring_both_to_hold() {
        let mut t = theme();
        t.screens.insert("md".to_string(), 768.0);
        t.colors.insert("blue-8".to_string(), ColorValue::Plain("#1e40af".to_string()));

        let resolves = |scheme: &str, width: f64| resolve_style("dark:md:bg-blue-8", &t, scheme, false, width);
        assert!(resolves("light", 900.0).is_empty());
        assert!(resolves("dark", 500.0).is_empty());
        assert_eq!(resolves("dark", 900.0).get("backgroundColor").unwrap(), "#1e40af");
    }

    #[test]
    fn resolves_spacing_radius_and_font_size_as_numbers_not_strings() {
        let mut t = theme();
        t.spacing.insert("4".to_string(), 16.0);
        let style = resolve_style("p-4 rounded-lg text-lg", &t, "light", false, W);
        assert_eq!(style.get("padding").unwrap(), &Value::Number(Number::from_f64(16.0).unwrap()));
        assert_eq!(style.get("borderRadius").unwrap(), &Value::Number(Number::from_f64(8.0).unwrap()));
        assert_eq!(style.get("fontSize").unwrap(), &Value::Number(Number::from_f64(18.0).unwrap()));
    }

    #[test]
    fn resolves_per_side_border_width_per_corner_radius_and_flex_basis_as_numbers_not_strings() {
        let mut t = theme();
        t.spacing.insert("2".to_string(), 2.0);
        t.spacing.insert("4".to_string(), 16.0);
        let style = resolve_style("border-t-2 rounded-tl-lg basis-4", &t, "light", false, W);
        assert_eq!(style.get("borderTopWidth").unwrap(), &Value::Number(Number::from_f64(2.0).unwrap()));
        assert_eq!(style.get("borderTopLeftRadius").unwrap(), &Value::Number(Number::from_f64(8.0).unwrap()));
        assert_eq!(style.get("flexBasis").unwrap(), &Value::Number(Number::from_f64(16.0).unwrap()));
    }

    #[test]
    fn resolves_flex_family_as_numbers_with_platform_correct_flex_shorthand() {
        let style = resolve_style("flex-1 flex-auto grow shrink-0 order-3", &theme(), "light", false, W);
        assert_eq!(style.get("flexGrow").unwrap(), &Value::Number(Number::from_f64(1.0).unwrap()));
        assert_eq!(style.get("flexShrink").unwrap(), &Value::Number(Number::from_f64(0.0).unwrap()));
        assert_eq!(style.get("order").unwrap(), &Value::Number(Number::from_f64(3.0).unwrap()));
        // flex-1 then flex-auto: last wins, and flex-auto is native's number (1), not the CSS
        // keyword.
        assert_eq!(style.get("flex").unwrap(), &Value::Number(Number::from_f64(1.0).unwrap()));
    }

    #[test]
    fn does_not_resolve_named_leading_tracking_keywords_or_truncate() {
        let style = resolve_style("leading-tight tracking-wide truncate", &theme(), "light", false, W);
        assert!(style.is_empty());
    }

    #[test]
    fn resolves_numeric_line_height_and_arbitrary_letter_spacing_as_numbers() {
        let style = resolve_style("leading-6 tracking-[0.5px]", &theme(), "light", false, W);
        assert_eq!(style.get("lineHeight").unwrap(), &Value::Number(Number::from_f64(24.0).unwrap()));
        assert_eq!(style.get("letterSpacing").unwrap(), &Value::Number(Number::from_f64(0.5).unwrap()));
    }

    #[test]
    fn assembles_stacked_transform_utilities_into_one_ordered_rn_array() {
        // Written out of order on purpose: the result follows TRANSFORM_OP_ORDER.
        let style = resolve_style("scale-x-75 rotate-45 translate-x-4", &theme(), "light", false, W);
        let transform = style.get("transform").unwrap().as_array().unwrap();
        assert_eq!(
            transform,
            &vec![
                serde_json::json!({ "translateX": 16.0 }),
                serde_json::json!({ "rotate": "45deg" }),
                serde_json::json!({ "scaleX": 0.75 }),
            ],
        );
    }

    #[test]
    fn a_later_utility_overwrites_an_earlier_one_on_the_same_transform_op() {
        let style = resolve_style("scale-x-75 scale-x-50", &theme(), "light", false, W);
        let transform = style.get("transform").unwrap().as_array().unwrap();
        assert_eq!(transform, &vec![serde_json::json!({ "scaleX": 0.5 })]);
    }

    #[test]
    fn transform_none_clears_any_transform_ops_written_before_it_but_not_after() {
        let cleared = resolve_style("scale-150 transform-none", &theme(), "light", false, W);
        assert!(cleared.get("transform").is_none());

        let kept = resolve_style("transform-none scale-150", &theme(), "light", false, W);
        let transform = kept.get("transform").unwrap().as_array().unwrap();
        assert_eq!(
            transform,
            &vec![serde_json::json!({ "scaleX": 1.5 }), serde_json::json!({ "scaleY": 1.5 })],
        );
    }

    #[test]
    fn backface_visibility_resolves_as_a_plain_string_not_a_transform_op() {
        let style = resolve_style("backface-hidden", &theme(), "light", false, W);
        assert_eq!(style.get("backfaceVisibility").unwrap(), "hidden");
        assert!(style.get("transform").is_none());
    }

    #[test]
    fn resolve_style_json_round_trips_through_a_json_string() {
        let json = resolve_style_json(
            "flex bg-blue-6",
            r##"{"colors":{"blue-6":"#2563eb"},"spacing":{},"screens":{},"darkMode":"attribute"}"##,
            "light",
            false,
            W,
        );
        let parsed: serde_json::Value = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed["display"], "flex");
        assert_eq!(parsed["backgroundColor"], "#2563eb");
    }

    #[test]
    fn resolves_shadow_into_discrete_rn_properties_with_a_nested_shadow_offset() {
        let style = resolve_style("shadow-lg", &theme(), "light", false, W);
        assert_eq!(style.get("shadowColor").unwrap(), "#000000");
        assert_eq!(style.get("shadowOpacity").unwrap(), &Value::Number(Number::from_f64(0.1).unwrap()));
        assert_eq!(style.get("shadowRadius").unwrap(), &Value::Number(Number::from_f64(15.0).unwrap()));
        assert_eq!(style.get("elevation").unwrap(), &Value::Number(Number::from_f64(8.0).unwrap()));
        assert_eq!(
            style.get("shadowOffset").unwrap(),
            &serde_json::json!({ "width": 0.0, "height": 10.0 }),
        );
        // No flat shadowOffsetX/shadowOffsetY leaked through — only the
        // merged nested object should exist.
        assert!(style.get("shadowOffsetX").is_none());
        assert!(style.get("shadowOffsetY").is_none());
    }

    #[test]
    fn resolves_a_constant_only_arbitrary_calc_to_a_plain_number() {
        let style = resolve_style("p-[calc(16px+8px)]", &theme(), "light", false, W);
        assert_eq!(style.get("padding").unwrap(), &Value::Number(Number::from_f64(24.0).unwrap()));
    }

    #[test]
    fn drops_an_unreducible_percentage_relative_calc_and_returns_a_warning() {
        let (style, warnings) = resolve_style_with_warnings("w-[calc(50%-0.5rem)]", &theme(), "light", false, W);
        assert!(style.get("width").is_none(), "an invalid native value must not be emitted at all");
        assert_eq!(warnings.len(), 1);
        // normalize_math_whitespace (parser.rs) inserts the CSS-mandated
        // spacing around the binary "-" before this ever reaches here.
        assert!(warnings[0].contains("calc(50% - 0.5rem)"));
        assert!(warnings[0].contains("width"));
    }

    #[test]
    fn resolve_style_json_embeds_warnings_under_a_dunder_key_only_when_present() {
        let theme_json = r##"{"colors":{},"spacing":{},"screens":{},"darkMode":"attribute"}"##;

        let clean = resolve_style_json("flex", theme_json, "light", false, W);
        let clean: serde_json::Value = serde_json::from_str(&clean).unwrap();
        assert!(clean.get("__kbachWarnings").is_none(), "a fully-valid resolution must not carry the warnings key at all");

        let with_warning = resolve_style_json("w-[calc(50%-0.5rem)]", theme_json, "light", false, W);
        let with_warning: serde_json::Value = serde_json::from_str(&with_warning).unwrap();
        let warnings = with_warning["__kbachWarnings"].as_array().unwrap();
        assert_eq!(warnings.len(), 1);
        assert!(with_warning.get("width").is_none());
    }

    #[test]
    fn warns_on_a_genuinely_unknown_utility() {
        let (style, warnings) = resolve_style_with_warnings("flexx-center", &theme(), "light", false, W);
        assert!(style.is_empty());
        assert_eq!(warnings.len(), 1);
        assert!(warnings[0].contains("flexx-center"));
        assert!(warnings[0].contains("typo"));
    }

    #[test]
    fn suggests_a_correction_for_a_one_edit_typo() {
        // "text-cetner" is "text-center" with two letters swapped: one edit.
        let (_, warnings) = resolve_style_with_warnings("text-cetner", &theme(), "light", false, W);
        assert_eq!(warnings.len(), 1);
        assert!(warnings[0].contains("did you mean \"text-center\""), "got: {}", warnings[0]);

        // A modifier chain is preserved in the suggestion.
        let (_, warnings) = resolve_style_with_warnings("hover:text-cetner", &theme(), "light", false, W);
        assert!(warnings[0].contains("did you mean \"hover:text-center\""), "got: {}", warnings[0]);
    }

    #[test]
    fn sanitize_for_warning_replaces_quotes_and_newlines_and_truncates() {
        assert_eq!(sanitize_for_warning("plain"), "plain");
        assert_eq!(sanitize_for_warning("has \"quotes\""), "has 'quotes'");
        assert_eq!(sanitize_for_warning("line1\nline2\rline3"), "line1 line2 line3");
        let long = "a".repeat(100);
        let sanitized = sanitize_for_warning(&long);
        assert_eq!(sanitized.chars().count(), 61); // 60 + the "…" marker
        assert!(sanitized.ends_with('…'));
    }

    #[test]
    fn an_embedded_quote_in_an_arbitrary_value_does_not_break_the_warning_message() {
        // A `"` in an arbitrary value must not reach the warning as is.
        let (style, warnings) = resolve_style_with_warnings("p-[10px\"oops]", &theme(), "light", false, W);
        assert!(style.get("padding").is_none());
        assert_eq!(warnings.len(), 1);
        assert!(warnings[0].contains("10px'oops"), "got: {}", warnings[0]);
        assert!(!warnings[0].contains("10px\"oops"), "got: {}", warnings[0]);
    }

    #[test]
    fn does_not_warn_for_named_group_or_peer_marker_classes() {
        let (_, warnings) = resolve_style_with_warnings("group/sidebar peer/field", &theme(), "light", false, W);
        assert!(warnings.is_empty());
    }

    #[test]
    fn still_warns_for_a_genuine_typo_that_merely_starts_with_group_or_peer() {
        let (_, warnings) = resolve_style_with_warnings("groupp/sidebar", &theme(), "light", false, W);
        assert_eq!(warnings.len(), 1);
        assert!(warnings[0].contains("groupp/sidebar"));
    }

    #[test]
    fn does_not_warn_for_a_real_utility_thats_only_unsupported_on_native() {
        // grid-cols-3, translate-z-4 and blur are real utilities native doesn't support: no typo
        // warning.
        let (style, warnings) = resolve_style_with_warnings("grid-cols-3 translate-z-4 blur", &theme(), "light", false, W);
        assert!(style.is_empty());
        assert!(warnings.is_empty(), "expected no warnings, got: {warnings:?}");
    }

    #[test]
    fn warns_on_a_typo_even_behind_a_currently_inactive_modifier() {
        // dark: doesn't hold in light mode, so the class doesn't apply, but the typo still warns.
        let (style, warnings) = resolve_style_with_warnings("dark:flexx-center", &theme(), "light", false, W);
        assert!(style.is_empty());
        assert_eq!(warnings.len(), 1);
        assert!(warnings[0].contains("dark:flexx-center"));
    }

    #[test]
    fn does_not_warn_for_a_real_utility_behind_an_unsupported_modifier() {
        // hover: isn't one of the three modifiers native understands, but
        // bg-blue-6 itself is completely real — not a typo.
        let (style, warnings) = resolve_style_with_warnings("hover:bg-blue-6", &theme(), "light", false, W);
        assert!(style.is_empty());
        assert!(warnings.is_empty());
    }

    #[test]
    fn typo_warning_rides_along_in_resolve_style_json_the_same_way_calc_warnings_do() {
        let theme_json = r##"{"colors":{},"spacing":{},"screens":{},"darkMode":"attribute"}"##;
        let json = resolve_style_json("flexx-center", theme_json, "light", false, W);
        let parsed: serde_json::Value = serde_json::from_str(&json).unwrap();
        let warnings = parsed["__kbachWarnings"].as_array().unwrap();
        assert_eq!(warnings.len(), 1);
        assert!(warnings[0].as_str().unwrap().contains("flexx-center"));
    }
}
