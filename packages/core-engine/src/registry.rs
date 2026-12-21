//! The table of built-in variants: how each one becomes CSS (selector, media query, cascade order).
//! Everything that needs to know reads it from here.
//!
//! Order tiers: base < interactive pseudo-classes < ancestor and sibling state < dark mode < other
//! media queries < screen sizes (outermost; see css.rs). Tiers are 10 apart, so new variants fit in
//! without renumbering.

use std::collections::HashMap;
use std::sync::LazyLock;

#[derive(Debug, Clone, Copy)]
pub struct ModifierDef {
    /// A pseudo-class added to the selector, e.g. ":hover". See `pseudo_element` for the other
    /// kind.
    pub pseudo: Option<&'static str>,
    /// A pseudo-element, e.g. "::before". Separate from `pseudo` because CSS needs the
    /// pseudo-element last (`.foo:hover::before`), so css.rs puts it after every pseudo-class,
    /// whatever order the variants were written in. `before` and `after` also get `content:
    /// var(--kb-content, "")` (see `css::declarations_to_css`).
    pub pseudo_element: Option<&'static str>,
    /// Ancestor/sibling selector prefixed before the base selector, e.g. ".group:hover ".
    pub ancestor_selector: Option<&'static str>,
    /// A suffix after the selector, e.g. " > *" for `*:`: styles the children of the element with
    /// the class. Only `*` and `**` set it.
    pub descendant_selector: Option<&'static str>,
    /// Media query condition (without the "@media " prefix).
    pub media_query: Option<&'static str>,
    /// `dark:`. How it's written depends on the theme's dark mode (css.rs's `wrap_dark`).
    pub dark: bool,
    pub is_responsive: bool,
    /// Wraps the rule in `@starting-style { ... }` (Tailwind v4's enter transitions). Only
    /// "starting".
    pub starting_style: bool,
    /// Cascade-order tier. Higher sorts later (wins same-specificity ties).
    pub order: f64,
    pub forces_important: bool,
}

/// The media query `hover:` and the variants built on it are wrapped in.
const HOVER_MEDIA: &str = "(hover: hover)";

const BASE: ModifierDef = ModifierDef {
    pseudo: None,
    pseudo_element: None,
    ancestor_selector: None,
    descendant_selector: None,
    media_query: None,
    dark: false,
    is_responsive: false,
    starting_style: false,
    order: 0.0,
    forces_important: false,
};

pub static MODIFIERS: LazyLock<HashMap<&'static str, ModifierDef>> = LazyLock::new(|| {
    let mut m = HashMap::new();

    // ── Interactive pseudo-classes (tier 10) ──────────────────────────────── Hover applies only
    // where the primary input can hover (Tailwind v4): on a touch screen `:hover` sticks after a
    // tap until the next one.
    m.insert("hover", ModifierDef { pseudo: Some(":hover"), media_query: Some(HOVER_MEDIA), order: 10.0, ..BASE });
    m.insert("focus", ModifierDef { pseudo: Some(":focus"), order: 11.0, ..BASE });
    m.insert("focus-visible", ModifierDef { pseudo: Some(":focus-visible"), order: 12.0, ..BASE });
    m.insert("focus-within", ModifierDef { pseudo: Some(":focus-within"), order: 13.0, ..BASE });
    m.insert("active", ModifierDef { pseudo: Some(":active"), order: 14.0, ..BASE });
    m.insert("visited", ModifierDef { pseudo: Some(":visited"), order: 15.0, ..BASE });
    // disabled forces !important — a disabled element's styling shouldn't
    // lose to an unrelated same-specificity rule that happens to load later.
    m.insert("disabled", ModifierDef { pseudo: Some(":disabled"), order: 16.0, forces_important: true, ..BASE });
    m.insert("checked", ModifierDef { pseudo: Some(":checked"), order: 17.0, ..BASE });
    // ── Form-state pseudo-classes. Tailwind has both these and the `aria-*` shortcuts above
    // (":required" and "[aria-required]") as separate variants.
    m.insert("enabled", ModifierDef { pseudo: Some(":enabled"), order: 17.011, ..BASE });
    m.insert("read-only", ModifierDef { pseudo: Some(":read-only"), order: 17.012, ..BASE });
    m.insert("required", ModifierDef { pseudo: Some(":required"), order: 17.013, ..BASE });
    m.insert("optional", ModifierDef { pseudo: Some(":optional"), order: 17.014, ..BASE });
    m.insert("valid", ModifierDef { pseudo: Some(":valid"), order: 17.015, ..BASE });
    m.insert("invalid", ModifierDef { pseudo: Some(":invalid"), order: 17.016, ..BASE });
    m.insert("in-range", ModifierDef { pseudo: Some(":in-range"), order: 17.017, ..BASE });
    m.insert("out-of-range", ModifierDef { pseudo: Some(":out-of-range"), order: 17.018, ..BASE });
    m.insert("default", ModifierDef { pseudo: Some(":default"), order: 17.019, ..BASE });
    m.insert("indeterminate", ModifierDef { pseudo: Some(":indeterminate"), order: 17.021, ..BASE });
    m.insert("placeholder-shown", ModifierDef { pseudo: Some(":placeholder-shown"), order: 17.022, ..BASE });
    m.insert("autofill", ModifierDef { pseudo: Some(":autofill"), order: 17.023, ..BASE });
    m.insert("user-valid", ModifierDef { pseudo: Some(":user-valid"), order: 17.024, ..BASE });
    m.insert("user-invalid", ModifierDef { pseudo: Some(":user-invalid"), order: 17.025, ..BASE });
    // ── Other native pseudo-classes with no aria-* counterpart at all.
    m.insert("target", ModifierDef { pseudo: Some(":target"), order: 17.031, ..BASE });
    m.insert("fullscreen", ModifierDef { pseudo: Some(":fullscreen"), order: 17.032, ..BASE });
    m.insert("popover-open", ModifierDef { pseudo: Some(":popover-open"), order: 17.033, ..BASE });

    // ── Structural pseudo-classes (tier 5) ──────────────────────────────────
    m.insert("first", ModifierDef { pseudo: Some(":first-child"), order: 5.0, ..BASE });
    m.insert("first-of-type", ModifierDef { pseudo: Some(":first-of-type"), order: 5.05, ..BASE });
    m.insert("last", ModifierDef { pseudo: Some(":last-child"), order: 5.1, ..BASE });
    m.insert("last-of-type", ModifierDef { pseudo: Some(":last-of-type"), order: 5.15, ..BASE });
    m.insert("only", ModifierDef { pseudo: Some(":only-child"), order: 5.2, ..BASE });
    m.insert("only-of-type", ModifierDef { pseudo: Some(":only-of-type"), order: 5.25, ..BASE });
    m.insert("odd", ModifierDef { pseudo: Some(":nth-child(odd)"), order: 5.3, ..BASE });
    m.insert("even", ModifierDef { pseudo: Some(":nth-child(even)"), order: 5.4, ..BASE });
    m.insert("empty", ModifierDef { pseudo: Some(":empty"), order: 5.45, ..BASE });

    // ── Native element-state attributes (tier 6) ──────────────────────────── `open:` also matches
    // an open popover and anything `:open` (Tailwind v4); inside `:is()` a browser that doesn't
    // know `:open` skips just that part. `inert:` reaches the descendants of an inert element,
    // which are inert too.
    m.insert("open", ModifierDef { pseudo: Some(":is([open], :popover-open, :open)"), order: 6.0, ..BASE });
    m.insert("inert", ModifierDef { pseudo: Some(":is([inert], [inert] *)"), order: 6.1, ..BASE });

    // ── Ancestor/sibling state (tier 20) ────────────────────────────────────
    m.insert("group-hover", ModifierDef { ancestor_selector: Some(".group:hover "), media_query: Some(HOVER_MEDIA), order: 20.0, ..BASE });
    m.insert("group-focus", ModifierDef { ancestor_selector: Some(".group:focus "), order: 21.0, ..BASE });
    m.insert("peer-hover", ModifierDef { ancestor_selector: Some(".peer:hover ~ "), media_query: Some(HOVER_MEDIA), order: 22.0, ..BASE });
    m.insert("peer-focus", ModifierDef { ancestor_selector: Some(".peer:focus ~ "), order: 23.0, ..BASE });
    m.insert("peer-checked", ModifierDef { ancestor_selector: Some(".peer:checked ~ "), order: 24.0, ..BASE });

    // ── Children and descendants (tier 19): `*:flex` styles the element's direct children,
    // `**:flex` every descendant. After the pseudo-elements, before the ancestor tiers (20+).
    m.insert("*", ModifierDef { descendant_selector: Some(" > *"), order: 19.0, ..BASE });
    m.insert("**", ModifierDef { descendant_selector: Some(" *"), order: 19.1, ..BASE });

    // ── Static ARIA shortcuts (tier 17.1-17.9) ────────────────────────────── `aria-expanded:`
    // means `&[aria-expanded="true"]`. The general `aria-[...]` form is in `resolve_dynamic`.
    m.insert("aria-checked", ModifierDef { pseudo: Some("[aria-checked=\"true\"]"), order: 17.1, ..BASE });
    m.insert("aria-disabled", ModifierDef { pseudo: Some("[aria-disabled=\"true\"]"), order: 17.2, ..BASE });
    m.insert("aria-expanded", ModifierDef { pseudo: Some("[aria-expanded=\"true\"]"), order: 17.3, ..BASE });
    m.insert("aria-hidden", ModifierDef { pseudo: Some("[aria-hidden=\"true\"]"), order: 17.4, ..BASE });
    m.insert("aria-pressed", ModifierDef { pseudo: Some("[aria-pressed=\"true\"]"), order: 17.5, ..BASE });
    m.insert("aria-readonly", ModifierDef { pseudo: Some("[aria-readonly=\"true\"]"), order: 17.6, ..BASE });
    m.insert("aria-required", ModifierDef { pseudo: Some("[aria-required=\"true\"]"), order: 17.7, ..BASE });
    m.insert("aria-selected", ModifierDef { pseudo: Some("[aria-selected=\"true\"]"), order: 17.8, ..BASE });
    m.insert("aria-busy", ModifierDef { pseudo: Some("[aria-busy=\"true\"]"), order: 17.9, ..BASE });

    // ── Pseudo-elements (tier 18.5), with the other selector variants, before the ancestor, dark
    // and media tiers. Only `before` and `after` get the `content` declaration in css.rs.
    m.insert("before", ModifierDef { pseudo_element: Some("::before"), order: 18.5, ..BASE });
    m.insert("after", ModifierDef { pseudo_element: Some("::after"), order: 18.51, ..BASE });
    m.insert("placeholder", ModifierDef { pseudo_element: Some("::placeholder"), order: 18.52, ..BASE });
    m.insert("selection", ModifierDef { pseudo_element: Some("::selection"), order: 18.53, ..BASE });
    m.insert("marker", ModifierDef { pseudo_element: Some("::marker"), order: 18.54, ..BASE });
    m.insert("first-line", ModifierDef { pseudo_element: Some("::first-line"), order: 18.55, ..BASE });
    m.insert("first-letter", ModifierDef { pseudo_element: Some("::first-letter"), order: 18.56, ..BASE });
    m.insert("file", ModifierDef { pseudo_element: Some("::file-selector-button"), order: 18.57, ..BASE });
    m.insert("backdrop", ModifierDef { pseudo_element: Some("::backdrop"), order: 18.58, ..BASE });
    m.insert("details-content", ModifierDef { pseudo_element: Some("::details-content"), order: 18.59, ..BASE });

    // ── Dark mode (tier 30) ──────────────────────────────────────────────────
    m.insert("dark", ModifierDef { dark: true, order: 30.0, ..BASE });

    // ── Other media-query modifiers (tier 35) ────────────────────────────────
    m.insert("motion-safe", ModifierDef { media_query: Some("(prefers-reduced-motion: no-preference)"), order: 35.0, ..BASE });
    m.insert("motion-reduce", ModifierDef { media_query: Some("(prefers-reduced-motion: reduce)"), order: 36.0, ..BASE });
    m.insert("print", ModifierDef { media_query: Some("print"), order: 37.0, ..BASE });
    m.insert("portrait", ModifierDef { media_query: Some("(orientation: portrait)"), order: 37.1, ..BASE });
    m.insert("landscape", ModifierDef { media_query: Some("(orientation: landscape)"), order: 37.2, ..BASE });
    m.insert("contrast-more", ModifierDef { media_query: Some("(prefers-contrast: more)"), order: 37.3, ..BASE });
    m.insert("contrast-less", ModifierDef { media_query: Some("(prefers-contrast: less)"), order: 37.4, ..BASE });
    m.insert("pointer-coarse", ModifierDef { media_query: Some("(pointer: coarse)"), order: 37.5, ..BASE });
    m.insert("pointer-fine", ModifierDef { media_query: Some("(pointer: fine)"), order: 37.6, ..BASE });
    m.insert("any-pointer-coarse", ModifierDef { media_query: Some("(any-pointer: coarse)"), order: 37.7, ..BASE });
    m.insert("any-pointer-fine", ModifierDef { media_query: Some("(any-pointer: fine)"), order: 37.8, ..BASE });
    m.insert("pointer-none", ModifierDef { media_query: Some("(pointer: none)"), order: 37.81, ..BASE });
    m.insert("any-pointer-none", ModifierDef { media_query: Some("(any-pointer: none)"), order: 37.82, ..BASE });
    m.insert("forced-colors", ModifierDef { media_query: Some("(forced-colors: active)"), order: 37.9, ..BASE });
    m.insert("inverted-colors", ModifierDef { media_query: Some("(inverted-colors: inverted)"), order: 37.91, ..BASE });
    m.insert("noscript", ModifierDef { media_query: Some("(scripting: none)"), order: 37.92, ..BASE });

    // ── Direction (tier 17.95). `:dir()` is a pseudo-class on the element's own direction, not a
    // media feature.
    m.insert("rtl", ModifierDef { pseudo: Some(":dir(rtl)"), order: 17.95, ..BASE });
    m.insert("ltr", ModifierDef { pseudo: Some(":dir(ltr)"), order: 17.96, ..BASE });

    // ── Screen sizes (tier 40+, outermost; see css.rs) ────────────────────── The width comes from
    // theme.screens when the CSS is built; these orders only put screen sizes after every other
    // tier, in ascending order.
    m.insert("sm", ModifierDef { is_responsive: true, order: 40.0, ..BASE });
    m.insert("md", ModifierDef { is_responsive: true, order: 41.0, ..BASE });
    m.insert("lg", ModifierDef { is_responsive: true, order: 42.0, ..BASE });
    m.insert("xl", ModifierDef { is_responsive: true, order: 43.0, ..BASE });
    m.insert("2xl", ModifierDef { is_responsive: true, order: 44.0, ..BASE });

    // ── starting-style (tier 46, real Tailwind v4's enter/exit-transition
    // variant) ────────────────────────────────────────────────────────────
    m.insert("starting", ModifierDef { starting_style: true, order: 46.0, ..BASE });

    m
});

pub fn get_modifier(name: &str) -> Option<ModifierDef> {
    MODIFIERS.get(name).copied()
}

/// A variant's effect on the rule, like `ModifierDef` but with owned strings, for variants whose
/// selector or query is built from their bracket content (`has-[...]`, `data-[...]`, `aria-[...]`,
/// `not-*`, `min-[...]`/`max-[...]`).
pub struct ResolvedModifier {
    pub pseudo: Option<String>,
    /// See `ModifierDef::pseudo_element`. `resolve_dynamic` never sets it: Tailwind has no
    /// arbitrary pseudo-element variant.
    pub pseudo_element: Option<String>,
    pub ancestor_selector: Option<String>,
    /// See `ModifierDef::descendant_selector`'s own doc comment.
    pub descendant_selector: Option<String>,
    pub media_query: Option<String>,
    /// The `@supports (...)` condition (without "@supports "), e.g. `"(display: grid)"` for
    /// `supports-[display:_grid]:`. css.rs wraps it like `media_query`.
    pub supports_query: Option<String>,
    /// `dark:`. How it's written depends on the theme's dark mode (css.rs's `wrap_dark`).
    pub dark: bool,
    pub is_responsive: bool,
    /// The container query condition (without "@container "), e.g. `"(min-width: 400px)"` for
    /// `@min-[400px]:`. css.rs wraps it like `media_query`.
    pub container_query: Option<String>,
    pub starting_style: bool,
    pub order: f64,
    pub forces_important: bool,
}

impl From<ModifierDef> for ResolvedModifier {
    fn from(def: ModifierDef) -> Self {
        ResolvedModifier {
            pseudo: def.pseudo.map(String::from),
            pseudo_element: def.pseudo_element.map(String::from),
            ancestor_selector: def.ancestor_selector.map(String::from),
            descendant_selector: def.descendant_selector.map(String::from),
            media_query: def.media_query.map(String::from),
            supports_query: None,
            dark: def.dark,
            is_responsive: def.is_responsive,
            container_query: None,
            starting_style: def.starting_style,
            order: def.order,
            forces_important: def.forces_important,
        }
    }
}

/// The entry css.rs calls for every variant: the static `MODIFIERS` table first, then
/// `resolve_dynamic`.
///
/// Named groups and peers (`group-hover/sidebar:opacity-100`) are handled here once:
/// `split_named_group_suffix` takes off the `/name`, the rest resolves normally, and the `.group`
/// or `.peer` selector becomes `.group\/name` or `.peer\/name`. That covers every group and peer
/// form.
pub fn resolve(name: &str) -> Option<ResolvedModifier> {
    if let Some((base, group_name)) = split_named_group_suffix(name) {
        let mut resolved = get_modifier(base).map(ResolvedModifier::from).or_else(|| resolve_dynamic(base))?;
        resolved.ancestor_selector = resolved.ancestor_selector.map(|a| rename_group_or_peer_selector(&a, group_name));
        return Some(resolved);
    }
    get_modifier(name).map(ResolvedModifier::from).or_else(|| resolve_dynamic(name))
}

/// Splits `<group-or-peer-variant>/<name>`: `"group-hover/sidebar"` -> `("group-hover",
/// "sidebar")`, `"group-has-[.active]/sidebar"` -> `("group-has-[.active]", "sidebar")`. Looks for
/// the `/` after the last `]`, so a `/` inside brackets doesn't count. Other variants only pay for
/// the quick `contains('/')` and prefix checks.
fn split_named_group_suffix(name: &str) -> Option<(&str, &str)> {
    if !name.contains('/') || !(name.starts_with("group") || name.starts_with("peer")) {
        return None;
    }
    let search_from = name.rfind(']').map_or(0, |i| i + 1);
    let slash_pos = search_from + name[search_from..].find('/')?;
    let (base, rest) = name.split_at(slash_pos);
    let group_name = &rest[1..];
    if base.is_empty() || group_name.is_empty() {
        return None;
    }
    Some((base, group_name))
}

/// Points a `.group...` or `.peer...` selector at a named group or peer. The `/` is escaped, as in
/// any class selector.
fn rename_group_or_peer_selector(ancestor: &str, group_name: &str) -> String {
    if ancestor.starts_with(".group") || (ancestor.contains(".group") && !ancestor.starts_with(".peer")) {
        ancestor.replacen(".group", &format!(".group\\/{group_name}"), 1)
    } else {
        ancestor.replacen(".peer", &format!(".peer\\/{group_name}"), 1)
    }
}

/// Underscores become spaces, as in arbitrary values (`shadow-[0_4px_6px_red]`), since a class
/// can't hold a space. Used for every bracket variant below.
fn unescape(raw: &str) -> String {
    raw.replace('_', " ")
}

/// Removes `prefix` and a `[...]` pair. Returns `None` when `parser::is_safe_arbitrary_value`
/// refuses the content: the content goes into a selector or query, so it gets the same `{`, `}`,
/// `;` check as an arbitrary value.
fn bracket_content<'a>(name: &'a str, prefix: &str) -> Option<&'a str> {
    let rest = name.strip_prefix(prefix)?;
    let inner = rest.strip_prefix('[')?.strip_suffix(']')?;
    if !crate::parser::is_safe_arbitrary_value(inner) {
        return None;
    }
    Some(inner)
}

/// `key=value`, or a bare `key`, as an attribute selector: `data-[state=open]` ->
/// `[data-state="open"]`, `aria-[expanded]` -> `[aria-expanded]`. The value gets quotes, as in
/// Tailwind.
fn attr_selector(attr_prefix: &str, inner: &str) -> String {
    let unescaped = unescape(inner);
    match unescaped.split_once('=') {
        Some((key, value)) => format!("[{attr_prefix}-{key}=\"{value}\"]"),
        None => format!("[{attr_prefix}-{unescaped}]"),
    }
}

impl Default for ResolvedModifier {
    fn default() -> Self {
        ResolvedModifier {
            pseudo: None,
            pseudo_element: None,
            ancestor_selector: None,
            descendant_selector: None,
            media_query: None,
            supports_query: None,
            dark: false,
            is_responsive: false,
            container_query: None,
            starting_style: false,
            order: 0.0,
            forces_important: false,
        }
    }
}

fn pseudo_only(pseudo: String, order: f64) -> ResolvedModifier {
    ResolvedModifier { pseudo: Some(pseudo), order, ..Default::default() }
}

fn ancestor_only(ancestor_selector: String, order: f64) -> ResolvedModifier {
    ResolvedModifier { ancestor_selector: Some(ancestor_selector), order, ..Default::default() }
}

fn media_only(media_query: String, order: f64) -> ResolvedModifier {
    ResolvedModifier { media_query: Some(media_query), order, ..Default::default() }
}

fn supports_query_only(supports_query: String, order: f64) -> ResolvedModifier {
    ResolvedModifier { supports_query: Some(supports_query), order, ..Default::default() }
}

fn container_query_only(container_query: String, order: f64) -> ResolvedModifier {
    ResolvedModifier { container_query: Some(container_query), order, ..Default::default() }
}

/// Tailwind CSS v4's container sizes, for `@sm:` … `@7xl:` and `@max-sm:` …:
/// their own scale (`@sm` is 24rem), not the screen breakpoints (`sm` is 40rem).
const CONTAINER_SIZES: [(&str, &str); 13] = [
    ("3xs", "16rem"), ("2xs", "18rem"), ("xs", "20rem"), ("sm", "24rem"), ("md", "28rem"),
    ("lg", "32rem"), ("xl", "36rem"), ("2xl", "42rem"), ("3xl", "48rem"), ("4xl", "56rem"),
    ("5xl", "64rem"), ("6xl", "72rem"), ("7xl", "80rem"),
];

/// `"sm"` -> `Some((3, "24rem"))`: a container size and its rank in the scale.
pub(crate) fn container_size(name: &str) -> Option<(usize, &'static str)> {
    CONTAINER_SIZES.iter().position(|(n, _)| *n == name).map(|i| (i, CONTAINER_SIZES[i].1))
}

/// A container query's condition and cascade tier, from what follows the `@`: `sm` … `7xl` and
/// `min-sm` (the container scale, at least that wide), `max-md` (strictly narrower), and the same
/// with any length: `[400px]`, `min-[400px]`, `max-[400px]`. Shared with css.rs's named form
/// (`@md/main:`). Ordered by size: the larger min-width later (it wins when both hold), the larger
/// max-width earlier.
///
/// `max-` is `width < …`, not `max-width`: `@md:` and `@max-md:` never both hold, as with the
/// screen breakpoints.
pub(crate) fn container_condition(query: &str) -> Option<(String, f64)> {
    let bracket = |q: &str| -> Option<String> {
        let inner = q.strip_prefix('[')?.strip_suffix(']')?;
        (!inner.is_empty() && crate::parser::is_safe_arbitrary_value(inner)).then(|| unescape(inner))
    };
    if let Some((rank, size)) = container_size(query).or_else(|| query.strip_prefix("min-").and_then(container_size)) {
        return Some((format!("(min-width: {size})"), 45.2 + rank as f64 * 0.001));
    }
    if let Some((rank, size)) = query.strip_prefix("max-").and_then(container_size) {
        return Some((format!("(width < {size})"), 45.15 - rank as f64 * 0.001));
    }
    if let Some(v) = bracket(query).or_else(|| query.strip_prefix("min-").and_then(bracket)) {
        return Some((format!("(min-width: {v})"), 45.1));
    }
    query.strip_prefix("max-").and_then(bracket).map(|v| (format!("(width < {v})"), 45.1))
}

/// The `@container` condition of a scroll-state variant. Alone it's any side (`stuck`), or one:
/// - `stuck`: a `sticky` element that is held at an edge
/// - `snapped`: the item a snapping scroller rests on
/// - `scrollable`: there's more to scroll to that way
fn scroll_state(name: &str) -> Option<String> {
    let (state, side) = name.split_once('-').map_or((name, None), |(state, side)| (state, Some(side)));
    let sides: &[&str] = match state {
        "stuck" | "scrollable" => &["top", "right", "bottom", "left"],
        "snapped" => &["x", "y"],
        _ => return None,
    };
    match side {
        None => Some(format!("scroll-state({state})")),
        Some(side) => sides.contains(&side).then(|| format!("scroll-state({state}: {side})")),
    }
}

/// `(hover: hover)` when the wrapped variant is `hover` (`group-hover`,
/// `peer-hover`, `in-hover`, `has-hover`), as for `hover:` itself.
fn hover_media(wrapped: &str) -> Option<String> {
    (wrapped == "hover").then(|| HOVER_MEDIA.to_string())
}

/// The `@supports` condition of `supports-…:` — a declaration in brackets
/// (`supports-[display:grid]` -> `(display:grid)`), a whole condition
/// (`supports-[not_(display:grid)]`, `supports-[selector(:has(a))]`), a
/// variable (`supports-(--x)`), or a bare property (`supports-grid` ->
/// `(grid: var(--kb))`: is the property known at all).
fn supports_condition(rest: &str) -> Option<String> {
    if let Some(value) = crate::parser::arbitrary_modifier(rest) {
        // A condition already: optional identifier, then a parenthesis.
        let after_ident = value.trim_start_matches(|c: char| c.is_ascii_alphanumeric() || c == '-' || c == '_').trim_start();
        return Some(if after_ident.starts_with('(') { value } else { format!("({value})") });
    }
    let property = !rest.is_empty() && rest.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-');
    property.then(|| format!("({rest}: var(--kb))"))
}

/// A variant that is only a condition on the element itself — `hover`,
/// `checked`, `data-open`, `aria-[sort=asc]`, `nth-3`, `has-checked`,
/// `not-first` — as its selector text, for the variants that wrap another
/// one (`group-*`, `peer-*`, `in-*`, `not-*`, `has-*`). `None` for anything
/// with an ancestor, an at-rule, a pseudo-element or a theme lookup.
fn self_condition(name: &str) -> Option<String> {
    if let Some(def) = get_modifier(name) {
        return def.pseudo.map(String::from);
    }
    let r = resolve_dynamic(name)?;
    let only_selector = r.ancestor_selector.is_none()
        && r.descendant_selector.is_none()
        && r.pseudo_element.is_none()
        && r.media_query.is_none()
        && r.container_query.is_none()
        && r.supports_query.is_none()
        && !r.dark
        && !r.is_responsive
        && !r.starting_style;
    if only_selector {
        r.pseudo
    } else {
        None
    }
}

/// `data-open` -> `[data-open]`: Tailwind CSS v4's bare data-attribute
/// variant (the attribute is present). Plain names only.
fn data_attribute(rest: &str) -> Option<String> {
    let plain = !rest.is_empty() && rest.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_');
    plain.then(|| format!("[data-{rest}]"))
}

/// Tailwind's `[&...]:`: a raw selector as a variant. `&` marks where the element's own selector
/// goes: what comes after it is added to the selector (`[&:hover]` -> `:hover`, `[&>*]` -> `>*`,
/// `[&::marker]` -> `::marker`, `[&.is-open]` -> `.is-open`); what comes before it becomes an
/// ancestor (`[.dark_&]` -> `.dark `, like `group-hover:`). Both work at once: `[.dark_&.is-open]`.
///
/// Needs exactly one `&`. With none it isn't an arbitrary variant; with more the shape is unclear,
/// so it isn't supported.
fn resolve_arbitrary_variant(inner: &str) -> Option<ResolvedModifier> {
    let spaced = unescape(inner);
    // `[@media(min-width:900px)]:`, `[@supports(display:grid)]:`,
    // `[@container(min-width:300px)]:` — a whole at-rule condition.
    for (keyword, order) in [("@media", 45.6), ("@supports", 45.5), ("@container", 45.3)] {
        if let Some(condition) = spaced.strip_prefix(keyword) {
            let condition = condition.trim().to_string();
            if condition.is_empty() {
                return None;
            }
            return Some(match keyword {
                "@media" => media_only(condition, order),
                "@supports" => supports_query_only(condition, order),
                _ => container_query_only(condition, order),
            });
        }
    }
    if spaced.matches('&').count() != 1 {
        return None;
    }
    let amp_pos = spaced.find('&')?;
    let before = &spaced[..amp_pos];
    let after = &spaced[amp_pos + 1..];
    if before.is_empty() && after.is_empty() {
        return None; // "[&]" alone — no actual selector change, not a real variant
    }

    Some(ResolvedModifier {
        ancestor_selector: (!before.is_empty()).then(|| before.to_string()),
        pseudo: (!after.is_empty()).then(|| after.to_string()),
        // Just after the other bracket variants (has-, not-, data-, aria- at 18.0-18.3; group-has-,
        // peer-has- at 24.5-24.6). Without an ancestor it sorts with the pseudo-classes; with one,
        // with the ancestors.
        order: if before.is_empty() { 18.4 } else { 24.7 },
        ..Default::default()
    })
}

/// Variants built from their names or bracket content. Order in the chain below doesn't matter:
/// `strip_prefix` needs an exact match from the start, so `"group-has-[...]"` never matches
/// `bracket_content(name, "group-")`.
fn resolve_dynamic(name: &str) -> Option<ResolvedModifier> {
    // Longer prefixes first ("nth-last-of-type-" before "nth-last-" before "nth-"), so
    // "nth-of-type-[3n+1]" isn't read as "nth-[of-type-3n+1]". The bracket forms take the
    // `:nth-child()` formula as written (`nth-[3n+1]:` -> `:nth-child(3n+1)`); the number forms
    // (`nth-3:`, `nth-last-2:`, `nth-of-type-4:`) are Tailwind v4's shorthand.
    for (prefix, pseudo, order) in [
        ("nth-last-of-type-", "nth-last-of-type", 5.51),
        ("nth-of-type-", "nth-of-type", 5.51),
        ("nth-last-", "nth-last-child", 5.5),
        ("nth-", "nth-child", 5.5),
    ] {
        if let Some(n) = name.strip_prefix(prefix) {
            if !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()) {
                return Some(pseudo_only(format!(":{pseudo}({n})"), order));
            }
        }
    }
    if let Some(inner) = bracket_content(name, "nth-last-of-type-") {
        return Some(pseudo_only(format!(":nth-last-of-type({})", unescape(inner)), 5.51));
    }
    if let Some(inner) = bracket_content(name, "nth-of-type-") {
        return Some(pseudo_only(format!(":nth-of-type({})", unescape(inner)), 5.51));
    }
    if let Some(inner) = bracket_content(name, "nth-last-") {
        return Some(pseudo_only(format!(":nth-last-child({})", unescape(inner)), 5.5));
    }
    if let Some(inner) = bracket_content(name, "nth-") {
        return Some(pseudo_only(format!(":nth-child({})", unescape(inner)), 5.5));
    }
    if let Some(inner) = bracket_content(name, "group-has-") {
        return Some(ancestor_only(format!(".group:has({}) ", unescape(inner)), 24.5));
    }
    if let Some(inner) = bracket_content(name, "peer-has-") {
        return Some(ancestor_only(format!(".peer:has({}) ~ ", unescape(inner)), 24.6));
    }
    // `group-[...]` and `peer-[...]`: the condition written out (Tailwind's
    // `group-[.is-published]:block`), for an ancestor condition that isn't a named pseudo-class (an
    // attribute, a class, a `:not(...)`). Not wrapped in `:has(...)`: the condition is on the group
    // itself. With an `&` the condition says where the group goes: `group-[&_p]:` is `.group p `,
    // `group-[.foo_&]:` is `.foo .group `.
    if let Some(inner) = bracket_content(name, "group-") {
        let condition = unescape(inner);
        let selector = if condition.contains('&') { condition.replace('&', ".group") } else { format!(".group{condition}") };
        return Some(ancestor_only(format!("{selector} "), 25.0));
    }
    if let Some(inner) = bracket_content(name, "peer-") {
        let condition = unescape(inner);
        let selector = if condition.contains('&') { condition.replace('&', ".peer") } else { format!(".peer{condition}") };
        return Some(ancestor_only(format!("{selector} ~ "), 26.0));
    }
    if let Some(inner) = bracket_content(name, "has-") {
        return Some(pseudo_only(format!(":has({})", unescape(inner)), 18.0));
    }
    if let Some(inner) = bracket_content(name, "not-") {
        return Some(pseudo_only(format!(":not({})", unescape(inner)), 18.1));
    }
    if let Some(rest) = name.strip_prefix("not-") {
        // "not-" on a condition on the element itself (not-hover, not-first, not-data-open,
        // not-aria-[sort=asc] …) negates its selector; on a media variant (not-print,
        // not-forced-colors) it negates the query: `@media not (...)`. Not on ancestor variants:
        // Tailwind CSS has no "not-group-hover" either.
        if let Some(p) = self_condition(rest) {
            return Some(pseudo_only(format!(":not({p})"), 18.1));
        }
        // Any variant that is only an at-rule condition, dynamic ones too:
        // `not-max-[900px]:`, `not-@md:`, `not-supports-[display:grid]:`.
        let inner = resolve(rest)?;
        let only_at_rule = inner.pseudo.is_none()
            && inner.pseudo_element.is_none()
            && inner.ancestor_selector.is_none()
            && inner.descendant_selector.is_none()
            && !inner.dark
            && !inner.is_responsive
            && !inner.starting_style;
        if !only_at_rule {
            return None;
        }
        let order = inner.order + 0.001;
        return match (inner.media_query, inner.container_query, inner.supports_query) {
            (Some(mq), None, None) => Some(media_only(format!("not {mq}"), order)),
            (None, Some(cq), None) => Some(container_query_only(format!("not {cq}"), order)),
            (None, None, Some(sq)) => Some(supports_query_only(format!("not {sq}"), order)),
            _ => None,
        };
    }
    // `has-checked` -> `:has(*:checked)`: Tailwind CSS v4's has-<variant>, the shorthand for
    // `has-[:checked]` (the bracket form is matched above). Neither returns on a miss: `data-[...]`
    // is matched further down.
    if let Some(rest) = name.strip_prefix("has-") {
        if let Some(p) = self_condition(rest) {
            return Some(ResolvedModifier { media_query: hover_media(rest), ..pseudo_only(format!(":has(*{p})"), 18.0) });
        }
    }
    if let Some(a) = name.strip_prefix("data-").and_then(data_attribute) {
        return Some(pseudo_only(a, 18.2));
    }
    if let Some(inner) = bracket_content(name, "data-") {
        return Some(pseudo_only(attr_selector("data", inner), 18.2));
    }
    if let Some(inner) = bracket_content(name, "aria-") {
        return Some(pseudo_only(attr_selector("aria", inner), 18.3));
    }
    if let Some(inner) = bracket_content(name, "min-") {
        return Some(media_only(format!("(min-width: {})", unescape(inner)), 45.0));
    }
    // Strictly below, like `max-md:`: `max-[900px]:` and `min-[900px]:`
    // never both hold. (It was `max-width`, which includes 900px itself.)
    if let Some(inner) = bracket_content(name, "max-") {
        return Some(media_only(format!("(width < {})", unescape(inner)), 45.0));
    }
    // `@supports (...)` (css.rs wraps `supports_query`). See `supports_condition` for the forms.
    if let Some(condition) = name.strip_prefix("supports-").and_then(supports_condition) {
        return Some(supports_query_only(condition, 45.5));
    }
    if let Some(rest) = name.strip_prefix("group-") {
        // Any condition on the group itself: group-active, group-disabled, group-data-open,
        // group-data-[state=open], group-aria-[…], group-has-checked, group-nth-2, group-not-first
        // … group-hover and group-focus are in the static table, which is checked first.
        return self_condition(rest).map(|p| ResolvedModifier { media_query: hover_media(rest), ..ancestor_only(format!(".group{p} "), 25.0) });
    }
    if let Some(rest) = name.strip_prefix("peer-") {
        return self_condition(rest).map(|p| ResolvedModifier { media_query: hover_media(rest), ..ancestor_only(format!(".peer{p} ~ "), 26.0) });
    }
    // `in-*` (Tailwind v4): like `group-*` without a `.group` class; any ancestor in that state
    // matches. `:where(...)` keeps the specificity at zero, as in Tailwind. An "in-<name>" that is
    // also a static variant ("in-range") resolves from the static table first. `in-[...]` is the
    // written-out condition, like `group-[...]`. It must be checked before the plain "in-" form,
    // which always returns once "in-" matches.
    if let Some(inner) = bracket_content(name, "in-") {
        return Some(ancestor_only(format!(":where({}) ", unescape(inner)), 27.0));
    }
    if let Some(rest) = name.strip_prefix("in-") {
        return self_condition(rest).map(|p| ResolvedModifier { media_query: hover_media(rest), ..ancestor_only(format!(":where({p}) "), 27.0) });
    }
    // Container queries: an "@" variant wraps in `@container` instead of `@media`. `@min-[...]` and
    // `@max-[...]` need no theme; `@sm`, `@max-md` … use Tailwind CSS v4's container scale
    // (`CONTAINER_SIZES`).
    if let Some((condition, order)) = name.strip_prefix('@').and_then(container_condition) {
        return Some(container_query_only(condition, order));
    }
    // `stuck:`, `snapped-x:`, `scrollable-top:`: the state of the nearest `@container-scroll-state`.
    if let Some(condition) = scroll_state(name) {
        return Some(container_query_only(condition, 45.3));
    }
    // The plain `[&...]:` form, checked last. Every named form needs text before its `[`, so none
    // of them can match a bracket at the start.
    if let Some(inner) = bracket_content(name, "") {
        return resolve_arbitrary_variant(inner);
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn known_modifiers_resolve() {
        assert!(get_modifier("hover").is_some());
        assert!(get_modifier("dark").is_some());
        assert!(get_modifier("sm").is_some());
    }

    #[test]
    fn interactive_pseudo_classes_sort_before_ancestor_modifiers() {
        let hover = get_modifier("hover").unwrap();
        let group_hover = get_modifier("group-hover").unwrap();
        assert!(hover.order < group_hover.order);
    }

    #[test]
    fn ancestor_modifiers_sort_before_dark_mode() {
        let group_hover = get_modifier("group-hover").unwrap();
        let dark = get_modifier("dark").unwrap();
        assert!(group_hover.order < dark.order);
    }

    #[test]
    fn dark_mode_sorts_before_responsive() {
        let dark = get_modifier("dark").unwrap();
        let sm = get_modifier("sm").unwrap();
        assert!(dark.order < sm.order);
    }

    #[test]
    fn responsive_breakpoints_sort_ascending_by_size() {
        let sm = get_modifier("sm").unwrap().order;
        let md = get_modifier("md").unwrap().order;
        let lg = get_modifier("lg").unwrap().order;
        let xl = get_modifier("xl").unwrap().order;
        let xxl = get_modifier("2xl").unwrap().order;
        assert!(sm < md && md < lg && lg < xl && xl < xxl);
    }

    #[test]
    fn disabled_forces_important() {
        assert!(get_modifier("disabled").unwrap().forces_important);
        assert!(!get_modifier("hover").unwrap().forces_important);
    }

    #[test]
    fn resolves_not_wrapping_a_bracket_or_a_known_pseudo_modifier() {
        let arbitrary = resolve("not-[.foo]").unwrap();
        assert_eq!(arbitrary.pseudo.as_deref(), Some(":not(.foo)"));
        let wrapped = resolve("not-hover").unwrap();
        assert_eq!(wrapped.pseudo.as_deref(), Some(":not(:hover)"));
        let wrapped_first = resolve("not-first").unwrap();
        assert_eq!(wrapped_first.pseudo.as_deref(), Some(":not(:first-child)"));
        // "not-" wrapping an ANCESTOR modifier (no pseudo of its own) is
        // unresolvable — real Tailwind doesn't support "not-group-hover" either.
        assert!(resolve("not-group-hover").is_none());
    }

    #[test]
    fn generalizes_group_and_peer_beyond_the_hardcoded_hover_focus_entries() {
        // "group-active" and "peer-disabled" are not in the static table; they come from the
        // dynamic group-<pseudo> and peer-<pseudo> forms.
        assert!(get_modifier("group-active").is_none());
        let group_active = resolve("group-active").unwrap();
        assert_eq!(group_active.ancestor_selector.as_deref(), Some(".group:active "));
        let peer_disabled = resolve("peer-disabled").unwrap();
        assert_eq!(peer_disabled.ancestor_selector.as_deref(), Some(".peer:disabled ~ "));
    }

    #[test]
    fn rejects_unsafe_bracket_content_in_parameterized_modifiers() {
        assert!(resolve("has-[{evil:1}]").is_none());
        assert!(resolve("data-[x;evil]").is_none());
    }

    #[test]
    fn resolves_pseudo_element_modifiers() {
        assert_eq!(resolve("before").unwrap().pseudo_element.as_deref(), Some("::before"));
        assert_eq!(resolve("after").unwrap().pseudo_element.as_deref(), Some("::after"));
        assert_eq!(resolve("placeholder").unwrap().pseudo_element.as_deref(), Some("::placeholder"));
        assert_eq!(resolve("selection").unwrap().pseudo_element.as_deref(), Some("::selection"));
        assert_eq!(resolve("marker").unwrap().pseudo_element.as_deref(), Some("::marker"));
        assert_eq!(resolve("first-line").unwrap().pseudo_element.as_deref(), Some("::first-line"));
        assert_eq!(resolve("first-letter").unwrap().pseudo_element.as_deref(), Some("::first-letter"));
        assert_eq!(resolve("file").unwrap().pseudo_element.as_deref(), Some("::file-selector-button"));
        assert_eq!(resolve("backdrop").unwrap().pseudo_element.as_deref(), Some("::backdrop"));
        // Pseudo-elements don't set the plain pseudo-CLASS field.
        assert_eq!(resolve("before").unwrap().pseudo, None);
    }

    #[test]
    fn resolves_arbitrary_nth_child_variants() {
        let nth = resolve("nth-[3n+1]").unwrap();
        assert_eq!(nth.pseudo.as_deref(), Some(":nth-child(3n+1)"));
        let nth_last = resolve("nth-last-[2]").unwrap();
        assert_eq!(nth_last.pseudo.as_deref(), Some(":nth-last-child(2)"));
    }

    #[test]
    fn resolves_form_state_and_validation_pseudo_classes() {
        assert_eq!(resolve("enabled").unwrap().pseudo.as_deref(), Some(":enabled"));
        assert_eq!(resolve("read-only").unwrap().pseudo.as_deref(), Some(":read-only"));
        assert_eq!(resolve("required").unwrap().pseudo.as_deref(), Some(":required"));
        assert_eq!(resolve("optional").unwrap().pseudo.as_deref(), Some(":optional"));
        assert_eq!(resolve("valid").unwrap().pseudo.as_deref(), Some(":valid"));
        assert_eq!(resolve("invalid").unwrap().pseudo.as_deref(), Some(":invalid"));
        assert_eq!(resolve("in-range").unwrap().pseudo.as_deref(), Some(":in-range"));
        assert_eq!(resolve("out-of-range").unwrap().pseudo.as_deref(), Some(":out-of-range"));
        assert_eq!(resolve("default").unwrap().pseudo.as_deref(), Some(":default"));
        assert_eq!(resolve("indeterminate").unwrap().pseudo.as_deref(), Some(":indeterminate"));
        assert_eq!(resolve("placeholder-shown").unwrap().pseudo.as_deref(), Some(":placeholder-shown"));
        assert_eq!(resolve("autofill").unwrap().pseudo.as_deref(), Some(":autofill"));
        assert_eq!(resolve("user-valid").unwrap().pseudo.as_deref(), Some(":user-valid"));
        assert_eq!(resolve("user-invalid").unwrap().pseudo.as_deref(), Some(":user-invalid"));
    }

    #[test]
    fn resolves_arbitrary_nth_of_type_variants_distinct_from_nth_child() {
        let nth = resolve("nth-of-type-[3n+1]").unwrap();
        assert_eq!(nth.pseudo.as_deref(), Some(":nth-of-type(3n+1)"));
        let nth_last = resolve("nth-last-of-type-[2]").unwrap();
        assert_eq!(nth_last.pseudo.as_deref(), Some(":nth-last-of-type(2)"));
        // Still resolves the shorter "nth-"/"nth-last-" (child) forms unchanged.
        assert_eq!(resolve("nth-[3n+1]").unwrap().pseudo.as_deref(), Some(":nth-child(3n+1)"));
    }

    #[test]
    fn resolve_returns_none_for_a_genuinely_unknown_modifier() {
        assert!(resolve("not-a-real-modifier-and-not-a-real-pseudo").is_none());
        assert!(resolve("totally-unknown").is_none());
    }

    #[test]
    fn resolves_a_named_group_hover_from_the_static_table() {
        let r = resolve("group-hover/sidebar").unwrap();
        assert_eq!(r.ancestor_selector.as_deref(), Some(".group\\/sidebar:hover "));
    }

    #[test]
    fn resolves_a_named_arbitrary_group_condition() {
        let r = resolve("group-[.is-published]/sidebar").unwrap();
        assert_eq!(r.ancestor_selector.as_deref(), Some(".group\\/sidebar.is-published "));
    }

    #[test]
    fn the_slash_inside_a_bracket_is_never_mistaken_for_the_name_separator() {
        // The "/" inside "a[href='/x']" must stay part of the has-[...]
        // condition itself - only a "/" AFTER the bracket names the group.
        let r = resolve("group-has-[a[href='/x']]/sidebar").unwrap();
        assert_eq!(r.ancestor_selector.as_deref(), Some(".group\\/sidebar:has(a[href='/x']) "));
    }

    #[test]
    fn returns_none_when_the_base_before_the_slash_is_not_a_real_group_or_peer_modifier() {
        assert!(resolve("group/sidebar").is_none()); // "group" alone is a UTILITY, not a modifier
        assert!(resolve("group-not-real/sidebar").is_none());
    }

    #[test]
    fn resolves_an_arbitrary_variant_descendant_combinator_suffix_with_underscore_spacing() {
        let r = resolve("[&_p]").unwrap();
        assert_eq!(r.pseudo.as_deref(), Some(" p"));
    }

    #[test]
    fn resolves_an_arbitrary_variant_ancestor_prefix() {
        // "&" at the very end -> everything before it becomes an ancestor
        // prefix, same mechanism group-hover's ".group:hover " uses.
        let r = resolve("[.dark_&]").unwrap();
        assert_eq!(r.ancestor_selector.as_deref(), Some(".dark "));
        assert_eq!(r.pseudo, None);
    }

    #[test]
    fn resolves_an_arbitrary_variant_with_both_an_ancestor_prefix_and_a_suffix() {
        let r = resolve("[.dark_&.is-open]").unwrap();
        assert_eq!(r.ancestor_selector.as_deref(), Some(".dark "));
        assert_eq!(r.pseudo.as_deref(), Some(".is-open"));
    }

    #[test]
    fn returns_none_for_an_arbitrary_variant_with_no_ampersand_at_all() {
        // A bare bracket with no "&" isn't a real arbitrary variant (and
        // isn't any other known bracket-parameterized form either).
        assert!(resolve("[.foo]").is_none());
    }

    #[test]
    fn arbitrary_group_and_peer_conditions_still_coexist_with_their_has_counterparts() {
        // "group-has-[...]" must still use its own arm, not "group-[...]".
        let group_has = resolve("group-has-[.active]").unwrap();
        assert_eq!(group_has.ancestor_selector.as_deref(), Some(".group:has(.active) "));
    }

    #[test]
    fn resolves_an_arbitrary_in_condition_zero_specificity_ancestor_match() {
        let r = resolve("in-[.is-open]").unwrap();
        assert_eq!(r.ancestor_selector.as_deref(), Some(":where(.is-open) "));
    }

    #[test]
    fn does_not_shadow_any_named_bracket_prefixed_modifier() {
        // Every named form needs text before its "[", so none of them looks like a bare "[&...]".
        assert_eq!(resolve("has-[a:hover]").unwrap().pseudo.as_deref(), Some(":has(a:hover)"));
        assert_eq!(resolve("data-[state=open]").unwrap().pseudo.as_deref(), Some("[data-state=\"open\"]"));
    }
}
