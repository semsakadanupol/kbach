//! Builds the CSS rule for a parsed class and its declarations, asking the variant registry about
//! every variant in the chain.

use crate::narrowness;
use crate::parser::ParsedClass;
use crate::registry::{self, ResolvedModifier};
use crate::resolvers::Declaration;
use crate::theme::{DarkModeStrategy, ThemeConfig};
use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct BuiltRule {
    pub rule: String,
    pub order: f64,
}

const CHILD_COMBINATOR_SUFFIX: &str = " > * + *";

/// A top-level `@keyframes name { body }` rule for an `animate-*` utility (see
/// `resolvers::animation_keyframes`). It has no selector or variants, so it doesn't go through
/// `build_rule`. `order: -1.0` keeps keyframes at the top of the stylesheet.
pub fn build_keyframes_rule(name: &str, body: &str) -> BuiltRule {
    BuiltRule { rule: format!("@keyframes {name} {{ {body} }}"), order: -1.0 }
}

/// `@property`, so a variable set on an element stays off its children (see
/// `resolvers::uninherited_variables`). A browser without it lets them inherit.
pub fn build_property_rule(name: &str) -> BuiltRule {
    BuiltRule { rule: format!("@property {name} {{ syntax: \"*\"; inherits: false }}"), order: -1.0 }
}

/// Which selector form `build_rule` writes. react-native-web doesn't pass `className` to the page,
/// so kbach-react-native's Expo Web path puts the classes in a `data-kb` attribute (through
/// `dataSet`) and needs `[data-kb~="..."]` selectors.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum SelectorMode {
    /// `.escaped\:class\:text` — real Tailwind's own shape, used by
    /// `kbach-react` against a literal DOM `className`.
    Class,
    /// `[data-kb~="literal:class:text"]`, for kbach-react-native on Expo Web. An attribute value
    /// is a quoted string, so only quotes and backslashes are escaped (`escape_attr_value`), which
    /// stops a crafted value from breaking out of the quotes.
    DataAttribute,
}

/// Escapes every character that isn't a letter, digit, `-` or `_` with a backslash, and a leading
/// digit as a hex code point (a CSS identifier can't start with a digit, as in "2xl:"). Covers
/// every character a class can have: ":", "!", "[", "]", "#", ".", "(", ")", "%", "/".
fn escape_selector(class: &str) -> String {
    let mut out = String::with_capacity(class.len() + 8);
    let mut chars = class.chars().peekable();

    if let Some(&first) = chars.peek() {
        if first.is_ascii_digit() {
            out.push('\\');
            out.push_str(&format!("{:x} ", first as u32));
            chars.next();
        }
    }

    for ch in chars {
        if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' {
            out.push(ch);
        } else {
            out.push('\\');
            out.push(ch);
        }
    }
    out
}

/// Escapes `"` and `\` only; everything else is fine inside a quoted attribute value.
/// `is_safe_arbitrary_value` already rejects `{`, `}` and `;`, but not `"`, so without this a value
/// like `bg-["]` could close the quotes and inject selector text.
fn escape_attr_value(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        if ch == '"' || ch == '\\' {
            out.push('\\');
        }
        out.push(ch);
    }
    out
}

/// Turns the `__divide-*` and `__space-*` marker properties (resolvers/divide.rs) into real CSS,
/// and says whether the child selector suffix is needed.
fn declarations_to_css(decls: &[Declaration]) -> (String, bool) {
    let mut parts: Vec<String> = Vec::new();
    let mut between_children = false;

    for Declaration { property, value } in decls {
        match between_children_css(property, value) {
            Some(css) => {
                parts.extend(css);
                between_children = true;
            }
            None => {
                parts.extend(fallbacks(property, value));
                parts.push(format!("{property}: {value}"));
            }
        }
    }

    (parts.join("; "), between_children)
}

/// The CSS of divide's and space's markers (`__divide-x-width`), which go on the element's children
/// but the first. `None` for any other property.
///
/// The same calc() shape as Tailwind's CSS: the value is split between both sides with
/// `var(--kb-*-reverse, 0)` and `calc(1 - ...)`, so a `divide-x-reverse` or `space-x-reverse` rule
/// on the same element (which only sets the variable) flips the side. A divider's two sides get an
/// explicit solid style, because border-style defaults to none, which makes the width 0, and this
/// engine has no reset. `value` is always a plain length here; "auto" or a percentage wouldn't work
/// in calc().
fn between_children_css(property: &str, value: &str) -> Option<Vec<String>> {
    let borders = |axis: &str, start: &str, end: &str| {
        vec![
            format!("border-{start}-style: solid"),
            format!("border-{end}-style: solid"),
            format!("border-{end}-width: calc({value} * var(--kb-divide-{axis}-reverse, 0))"),
            format!("border-{start}-width: calc({value} * calc(1 - var(--kb-divide-{axis}-reverse, 0)))"),
        ]
    };
    let margins = |axis: &str, start: &str, end: &str| {
        vec![
            format!("margin-{end}: calc({value} * var(--kb-space-{axis}-reverse, 0))"),
            format!("margin-{start}: calc({value} * calc(1 - var(--kb-space-{axis}-reverse, 0)))"),
        ]
    };
    Some(match property {
        "__divide-x-width" => borders("x", "left", "right"),
        "__divide-y-width" => borders("y", "top", "bottom"),
        "__space-x" => margins("x", "left", "right"),
        "__space-y" => margins("y", "top", "bottom"),
        "__divide-x-reverse" => vec![format!("--kb-divide-x-reverse: {value}")],
        "__divide-y-reverse" => vec![format!("--kb-divide-y-reverse: {value}")],
        "__space-x-reverse" => vec![format!("--kb-space-x-reverse: {value}")],
        "__space-y-reverse" => vec![format!("--kb-space-y-reverse: {value}")],
        "__divide-color" => vec![format!("border-color: {value}")],
        "__divide-style" => vec![format!("border-style: {value}")],
        _ => return None,
    })
}

/// Declarations to write just BEFORE `property: value`, for browsers that don't read it: Kbach
/// writes its CSS itself, with no autoprefixer after it, so it adds what one would. A browser that
/// knows the real declaration uses it (it comes last); one that doesn't, drops it and keeps these.
///
/// - a `-webkit-` twin, for properties Safari (and older Chrome) still read
///   only prefixed: `backdrop-filter` (Safari before 18), `background-clip:
///   text`, `mask-*`, `user-select`, `hyphens`, `box-decoration-break`,
///   `appearance` (Safari before 15.4). `mask-composite` takes WebKit's own
///   words (`intersect` is `source-in`).
/// - `overflow: hidden` before `overflow: clip` (Safari before 16).
/// - `vh`/`vw` before `dvh`/`svh`/`lvh`/`dvw`/… (Safari before 15.4,
///   Firefox before 101).
/// - the color itself before `color-mix(in srgb, <color> N%, transparent)`,
///   the opacity of a color that isn't a hex code (Safari before 16.2,
///   Firefox before 113): full opacity, but a color.
///
/// Not for custom properties (`--kb-*`): those aren't checked when parsed, so the last one always
/// wins, and the fallback would only add bytes.
fn fallbacks(property: &str, value: &str) -> Vec<String> {
    let mut out = Vec::new();
    if property.starts_with("--") {
        return out;
    }
    match property {
        "backdrop-filter" | "background-clip" | "user-select" | "hyphens" | "box-decoration-break" | "appearance" | "mask-image"
        | "mask-size" | "mask-position" | "mask-repeat" | "mask-origin" | "mask-clip" => out.push(format!("-webkit-{property}: {value}")),
        "mask-composite" => {
            if let Some(webkit) = webkit_mask_composite(value) {
                out.push(format!("-webkit-mask-composite: {webkit}"));
            }
        }
        _ => {}
    }
    if matches!(property, "overflow" | "overflow-x" | "overflow-y") && value == "clip" {
        out.push(format!("{property}: hidden"));
    }
    if let Some(older) = without_new_viewport_units(value) {
        out.push(format!("{property}: {older}"));
    }
    if let Some(plain) = without_color_mix(value) {
        out.push(format!("{property}: {plain}"));
    }
    out
}

/// `mask-composite`'s words in WebKit's own `-webkit-mask-composite`.
fn webkit_mask_composite(value: &str) -> Option<&'static str> {
    match value.trim() {
        "add" => Some("source-over"),
        "subtract" => Some("source-out"),
        "intersect" => Some("source-in"),
        "exclude" => Some("xor"),
        _ => None,
    }
}

/// The value with `dvh`/`svh`/`lvh` as `vh` (and the same for `vw`, `vi`,
/// `vb`, `vmin`, `vmax`), or None when it has none of them. Only a unit
/// right after a number counts (`100dvh`), never a word that ends in one.
fn without_new_viewport_units(value: &str) -> Option<String> {
    const UNITS: &[(&str, &str)] = &[
        ("dvmin", "vmin"), ("svmin", "vmin"), ("lvmin", "vmin"),
        ("dvmax", "vmax"), ("svmax", "vmax"), ("lvmax", "vmax"),
        ("dvh", "vh"), ("svh", "vh"), ("lvh", "vh"),
        ("dvw", "vw"), ("svw", "vw"), ("lvw", "vw"),
        ("dvi", "vi"), ("svi", "vi"), ("lvi", "vi"),
        ("dvb", "vb"), ("svb", "vb"), ("lvb", "vb"),
    ];
    let bytes = value.as_bytes();
    let mut out = String::with_capacity(value.len());
    let mut changed = false;
    let mut i = 0;
    while i < value.len() {
        let after_number = i > 0 && (bytes[i - 1].is_ascii_digit() || bytes[i - 1] == b'.');
        let unit = if after_number { UNITS.iter().find(|(new, _)| value[i..].starts_with(new)) } else { None };
        // a unit, and not the start of a longer word (100dvhx isn't a length)
        if let Some((new, old)) = unit.filter(|(new, _)| !bytes.get(i + new.len()).is_some_and(|c| c.is_ascii_alphanumeric())) {
            out.push_str(old);
            i += new.len();
            changed = true;
        } else {
            let ch = value[i..].chars().next().unwrap();
            out.push(ch);
            i += ch.len_utf8();
        }
    }
    changed.then_some(out)
}

/// The value with each `color-mix(in srgb, <color> N%, transparent)` (how
/// the engine writes the opacity of a color that isn't a hex code) as just
/// `<color>`, or None when it has none.
fn without_color_mix(value: &str) -> Option<String> {
    const START: &str = "color-mix(in srgb, ";
    if !value.contains(START) {
        return None;
    }
    let mut out = String::with_capacity(value.len());
    let mut rest = value;
    while let Some(at) = rest.find(START) {
        out.push_str(&rest[..at]);
        let inner_start = at + START.len();
        // the closing parenthesis of this color-mix(), past any inside it (rgb(…), var(…))
        let mut depth = 1;
        let mut end = None;
        for (j, ch) in rest[inner_start..].char_indices() {
            match ch {
                '(' => depth += 1,
                ')' => {
                    depth -= 1;
                    if depth == 0 {
                        end = Some(inner_start + j);
                        break;
                    }
                }
                _ => {}
            }
        }
        let end = end?;
        let inner = rest[inner_start..end].strip_suffix(", transparent")?;
        // "<color> 50%": the color is everything before the last space
        let color = inner.rsplit_once(' ').map(|(c, _)| c)?;
        out.push_str(color);
        rest = &rest[end + 1..];
    }
    out.push_str(rest);
    Some(out)
}

fn apply_important(decl_text: &str) -> String {
    decl_text.split("; ").map(|d| format!("{d} !important")).collect::<Vec<_>>().join("; ")
}

/// `selectors` is usually one; `marker:`/`selection:` have two (the element
/// and its descendants), and an ancestor prefix has to go on each.
fn wrap_dark(strategy: DarkModeStrategy, selectors: &[String], decls: &str) -> String {
    let under = |ancestor: &str| selectors.iter().map(|s| format!("{ancestor} {s}")).collect::<Vec<_>>().join(", ");
    let plain = selectors.join(", ");
    match strategy {
        DarkModeStrategy::Media => format!("@media (prefers-color-scheme: dark) {{ {plain} {{ {decls} }} }}"),
        DarkModeStrategy::Class => format!("{} {{ {decls} }}", under(".dark")),
        DarkModeStrategy::Attribute => format!("{} {{ {decls} }}", under("[data-theme=\"dark\"]")),
    }
}

pub fn build_rule(parsed: &ParsedClass, decls: &[Declaration], theme: &ThemeConfig) -> Option<BuiltRule> {
    build_rule_with_mode(parsed, decls, theme, SelectorMode::Class)
}

/// `build_rule` with `[data-kb~="..."]` selectors, for `generate_css_attr` (Expo Web). Native never
/// uses it.
pub fn build_rule_for_attribute(parsed: &ParsedClass, decls: &[Declaration], theme: &ThemeConfig) -> Option<BuiltRule> {
    build_rule_with_mode(parsed, decls, theme, SelectorMode::DataAttribute)
}

/// What a class's variants add up to: the text around its selector, and the conditions around the
/// whole rule.
#[derive(Default)]
struct VariantEffects {
    /// In front of the class: `.group:hover `.
    ancestor: String,
    /// On the element itself: `:hover`, `::before`.
    pseudo: String,
    pseudo_element: String,
    /// From the element to its children (`*:`, `**:`).
    descendant: String,
    /// Variants written after `*:` or `**:` apply to the children, not the element with the class:
    /// `*:data-[x]:flex` is `.c > *[data-x]`, as in Tailwind CSS.
    child_pseudo: String,
    child_pseudo_element: String,
    /// `marker:` and `selection:` also style the element's descendants (Tailwind CSS):
    /// `marker:text-blue-6` on a `<ul>` colors its items' markers.
    reaches_descendants: bool,
    /// `content-[...]` and `content-none` (typography.rs) only set `--kb-content`. There's no reset
    /// to add `content: var(--kb-content)` to every `::before` and `::after`, so each `before:` or
    /// `after:` rule adds `content: var(--kb-content, "")` itself. Being a custom property, it works
    /// across separate rules on the same pseudo-element (`before:content-['Hi']` and
    /// `before:block`), whatever their order.
    needs_content: bool,
    important: bool,

    dark: bool,
    starting_style: bool,
    /// The conditions of `@container`, `@supports` and `@media`.
    container_queries: Vec<String>,
    supports_queries: Vec<String>,
    media_queries: Vec<String>,
    /// The widest breakpoint asked for.
    min_width: Option<f64>,

    /// Each variant's place in the cascade (registry.rs).
    tiers: Vec<f64>,
}

impl VariantEffects {
    /// `None` when a variant is unknown: the class gives no rule, so a typo like `hovr:bg-blue-6`
    /// never applies.
    fn of(parsed: &ParsedClass, theme: &ThemeConfig) -> Option<Self> {
        let mut effects = Self::default();
        for modifier in &parsed.modifiers {
            match registry::resolve(modifier) {
                Some(known) => effects.add_known(modifier, known, theme)?,
                // not in the registry: from the theme (a custom breakpoint, `max-<bp>`, a named
                // container query), or unknown
                None => effects.add_from_theme(theme_modifier(modifier, theme)?, theme.dark_mode),
            }
        }
        Some(effects)
    }

    fn add_known(&mut self, name: &str, modifier: ResolvedModifier, theme: &ThemeConfig) -> Option<()> {
        // (asked before this variant's own `*` is added)
        let on_children = !self.descendant.is_empty();

        if let Some(pseudo) = modifier.pseudo {
            let target = if on_children { &mut self.child_pseudo } else { &mut self.pseudo };
            target.push_str(&pseudo);
        }
        if let Some(element) = modifier.pseudo_element {
            self.needs_content |= element == "::before" || element == "::after";
            self.reaches_descendants |= element == "::marker" || element == "::selection";
            let target = if on_children { &mut self.child_pseudo_element } else { &mut self.pseudo_element };
            target.push_str(&element);
        }
        if let Some(ancestor) = modifier.ancestor_selector {
            self.ancestor.push_str(&ancestor);
        }
        if let Some(descendant) = modifier.descendant_selector {
            self.descendant.push_str(&descendant);
        }

        self.media_queries.extend(modifier.media_query);
        self.container_queries.extend(modifier.container_query);
        self.supports_queries.extend(modifier.supports_query);
        self.dark |= modifier.dark;
        self.important |= modifier.forces_important;
        self.starting_style |= modifier.starting_style;
        if modifier.is_responsive {
            // A built-in breakpoint (`sm`…`2xl`) the theme doesn't have (`theme.screens` replaced
            // them) is unknown: no rule, as on native.
            self.at_least(*theme.screens.get(name)?);
        }
        self.tiers.push(modifier.order);
        Some(())
    }

    fn add_from_theme(&mut self, modifier: ThemeModifier, dark_mode: DarkModeStrategy) {
        let tier = match modifier {
            ThemeModifier::MinWidth(width, tier) => {
                self.at_least(width);
                tier
            }
            ThemeModifier::MaxWidth(width) => {
                self.media_queries.push(format!("(width < {width}px)"));
                45.0
            }
            ThemeModifier::Container(condition) => {
                self.container_queries.push(condition);
                45.2
            }
            ThemeModifier::Media(condition) => {
                self.media_queries.push(condition);
                45.0
            }
            // `not-dark:`, the opposite of whatever `dark:` is in this theme
            ThemeModifier::NotDark => {
                match dark_mode {
                    DarkModeStrategy::Media => self.media_queries.push("not (prefers-color-scheme: dark)".to_string()),
                    DarkModeStrategy::Class => self.pseudo.push_str(":not(.dark *)"),
                    DarkModeStrategy::Attribute => self.pseudo.push_str(":not([data-theme=\"dark\"] *)"),
                }
                30.0
            }
        };
        self.tiers.push(tier);
    }

    fn at_least(&mut self, width: f64) {
        self.min_width = Some(self.min_width.map_or(width, |widest| widest.max(width)));
    }

    /// A rule sorts by its highest variant tier; ties are broken by the next tiers, so
    /// `dark:active:` sorts after `dark:hover:` the same way `active:` sorts after `hover:`.
    /// Otherwise the order would depend on which class the page used first. The second tier is
    /// scaled to at most ~5e-4 and the third to ~5e-7, below the 0.001 gap between the closest
    /// registry tiers, so a tie-break never crosses into the next tier.
    fn order(&self) -> f64 {
        let mut tiers = self.tiers.clone();
        tiers.sort_by(|a, b| b.total_cmp(a));
        let tier = |place: usize| tiers.get(place).copied().unwrap_or(0.0);
        tier(0) + tier(1) * 1e-5 + tier(2) * 1e-8
    }

    /// The rule's selectors: the element (with its own conditions), then what it reaches, then the
    /// conditions on those.
    ///
    /// Pseudo-class first, then pseudo-element: CSS needs the pseudo-element last
    /// (`:hover::before`), so `before:hover:` and `hover:before:` give the same selector.
    fn selectors(&self, class: &str, children: Children, mode: SelectorMode) -> Vec<String> {
        let ancestor = match mode {
            SelectorMode::Class => self.ancestor.clone(),
            // On Expo Web the `group` and `peer` marker classes are in `data-kb` too, so the
            // ancestor's `.group` and `.peer` must become attribute selectors, or `group-*` and
            // `peer-*` never match.
            SelectorMode::DataAttribute => group_and_peer_as_attributes(&self.ancestor),
        };
        // `*:` and `**:` win over divide and space's automatic " > * + *" when a class has both
        // (`*:divide-x-2`); combined they would give ".foo > * + * > *". `*:` was written on
        // purpose; the combinator is a side effect of the utility.
        let children = match children {
            Children::Between if self.descendant.is_empty() => CHILD_COMBINATOR_SUFFIX.to_string(),
            Children::Named(elements) => format!("{}{elements}", self.descendant),
            _ => self.descendant.clone(),
        };

        let element = format!("{ancestor}{class}{}", self.pseudo);
        let reached = format!("{children}{}{}", self.child_pseudo, self.child_pseudo_element);
        let mut selectors = vec![format!("{element}{}{reached}", self.pseudo_element)];
        if self.reaches_descendants && reached.is_empty() {
            selectors.push(format!("{element} *{}", self.pseudo_element));
        }
        selectors
    }

    /// The at-rules around `rule`, innermost first: `@starting-style`, then `@container`,
    /// `@supports`, and `@media` outside. These conditions are independent, so any fixed order
    /// gives the same result.
    fn wrap(&self, mut rule: String) -> String {
        if self.starting_style {
            rule = format!("@starting-style {{ {rule} }}");
        }
        for condition in &self.container_queries {
            rule = format!("@container {condition} {{ {rule} }}");
        }
        for condition in &self.supports_queries {
            rule = format!("@supports {condition} {{ {rule} }}");
        }
        for condition in &self.media_queries {
            rule = format!("@media {condition} {{ {rule} }}");
        }
        if let Some(width) = self.min_width {
            rule = format!("@media (min-width: {width}px) {{ {rule} }}");
        }
        rule
    }
}

const PROSE_ORDER: f64 = -0.05;

/// Where a utility sorts among the others of its variant tier, when that matters.
///
/// `from-*`, `via-*` and `to-*` (background.rs) all write `--kb-gradient-to` and
/// `--kb-gradient-stops`, and Tailwind's technique needs `to-*` after `via-*` after `from-*`. Rules
/// are added as classes are first seen on the page (see kb.ts's `findInsertionIndex`), so page order
/// can't be trusted. A small fixed offset on top of the variant tier fixes the order; `hover:to-*`
/// still sorts after `hover:via-*`. The offsets are smaller than the 1.0 gap between tiers in
/// `registry.rs`.
///
/// Each step of narrowness (`p-4` < `px-4` < `pl-4`) is 1e-13: all of them together are less than
/// what a compose name's rules sort lower by (`compose::ORDER_OFFSET`) and than any variant tie-break.
fn utility_order_offset(parsed: &ParsedClass) -> f64 {
    let narrower = f64::from(narrowness::narrowness(parsed)) - f64::from(narrowness::PLAIN);
    narrower * 1e-13 + match parsed.utility.as_str() {
        "via" => 0.1,
        "to" => 0.2,
        // the base an anchored popup starts from, which every other class on it can change
        utility if utility.starts_with("anchored") => -0.05,
        // its rules weigh as much as a class on a child, which has to win
        "prose" => PROSE_ORDER,
        _ => crate::resolvers::animation_order_offset(parsed),
    }
}

fn build_rule_with_mode(parsed: &ParsedClass, decls: &[Declaration], theme: &ThemeConfig, mode: SelectorMode) -> Option<BuiltRule> {
    let (declarations, between_children) = declarations_to_css(decls);
    build_rule_for(parsed, declarations, if between_children { Children::Between } else { Children::None }, theme, mode)
}

/// What a rule reaches inside the element, without the class saying so (`*:` does).
enum Children<'a> {
    None,
    /// divide and space: every child but the first.
    Between,
    /// `prose`: these elements, with their combinator.
    Named(&'a str),
}

fn build_rule_for(parsed: &ParsedClass, mut declarations: String, children: Children, theme: &ThemeConfig, mode: SelectorMode) -> Option<BuiltRule> {
    if declarations.is_empty() {
        return None;
    }
    let effects = VariantEffects::of(parsed, theme)?;

    // (A `content-*` utility under `before:`/`after:` already declares
    // `content: var(--kb-content)` itself, with the variable set.)
    if effects.needs_content && !declarations.contains("content: var(--kb-content)") {
        declarations.push_str("; content: var(--kb-content, \"\")");
    }
    if parsed.important || effects.important {
        declarations = apply_important(&declarations);
    }

    let class = match mode {
        SelectorMode::Class => format!(".{}", escape_selector(&parsed.original)),
        // `[data-kb]` twice over: react-native-web's own rules are one class each (`flex-direction:
        // column` on every View), and a server-rendered page carries Kbach's CSS in a `<style>` that
        // React puts before react-native-web's in `<head>`. One more attribute wins either way, and
        // every Kbach rule gets the same, so their order among themselves still decides.
        SelectorMode::DataAttribute => format!("[data-kb~=\"{}\"][data-kb]", escape_attr_value(&parsed.original)),
    };
    let selectors = effects.selectors(&class, children, mode);

    let rule = if effects.dark {
        wrap_dark(theme.dark_mode, &selectors, &declarations)
    } else {
        format!("{} {{ {declarations} }}", selectors.join(", "))
    };

    Some(BuiltRule { rule: effects.wrap(rule), order: effects.order() + utility_order_offset(parsed) })
}

/// `.group`, `.peer` and named ones (`.group\/sidebar`) in an ancestor selector, as
/// `[data-kb~="group"]`, `[data-kb~="peer"]` and `[data-kb~="group/sidebar"]`. Other classes in it
/// (`group-[.is-open]:`'s `.is-open`) are the user's own and stay as they are.
fn group_and_peer_as_attributes(selector: &str) -> String {
    let bytes = selector.as_bytes();
    let mut out = String::with_capacity(selector.len() + 32);
    let mut copied = 0;
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] != b'.' || (i > 0 && bytes[i - 1] == b'\\') {
            i += 1;
            continue;
        }
        let after_dot = &selector[i + 1..];
        let Some(word) = ["group", "peer"].into_iter().find(|w| after_dot.starts_with(w)) else {
            i += 1;
            continue;
        };
        let mut end = i + 1 + word.len();
        let mut name = "";
        if selector[end..].starts_with("\\/") {
            let start = end + 2;
            let len = selector[start..].bytes().take_while(|b| b.is_ascii_alphanumeric() || *b == b'-' || *b == b'_').count();
            name = &selector[start..start + len];
            end = start + len;
        }
        // `.group` itself, not the start of a longer class such as `.group-x`
        if bytes.get(end).is_some_and(|b| !b":[. ~+>,)".contains(b)) {
            i += 1;
            continue;
        }
        out.push_str(&selector[copied..i]);
        if name.is_empty() {
            out.push_str(&format!("[data-kb~=\"{word}\"]"));
        } else {
            out.push_str(&format!("[data-kb~=\"{word}/{name}\"]"));
        }
        copied = end;
        i = end;
    }
    out.push_str(&selector[copied..]);
    out
}

/// A modifier resolved against the theme rather than the static registry.
enum ThemeModifier {
    /// A breakpoint from `theme.screens` the registry has no entry for (a
    /// config's `extend.screens`, e.g. `3xl`), with its cascade tier.
    MinWidth(f64, f64),
    /// `max-<breakpoint>`: below that breakpoint (Tailwind v4's `max-md`).
    MaxWidth(f64),
    /// A named container query condition, `<name> (min-width: …)`.
    Container(String),
    /// A media condition built from the theme: `not-md` is
    /// `not (min-width: 768px)`.
    Media(String),
    /// `not-dark`: depends on the theme's dark-mode strategy.
    NotDark,
}

/// `None` = genuinely unknown, so the caller drops the whole rule.
fn theme_modifier(modifier: &str, theme: &ThemeConfig) -> Option<ThemeModifier> {
    if let Some(&width) = theme.screens.get(modifier) {
        // Tier between the static sm..2xl ones (40..44) by width, so a custom
        // breakpoint sorts with the built-in ones it sits between.
        let below = ["sm", "md", "lg", "xl", "2xl"]
            .iter()
            .filter(|bp| theme.screens.get(**bp).is_some_and(|w| *w <= width))
            .count();
        return Some(ThemeModifier::MinWidth(width, 39.5 + below as f64));
    }
    if let Some(bp) = modifier.strip_prefix("max-") {
        if let Some(&width) = theme.screens.get(bp) {
            return Some(ThemeModifier::MaxWidth(width));
        }
    }
    // `min-md:` is `md:` spelled out (Tailwind CSS v4 has both).
    if let Some(bp) = modifier.strip_prefix("min-") {
        if theme.screens.contains_key(bp) {
            return theme_modifier(bp, theme);
        }
    }
    // Named container queries: `@md/main:`, `@min-[400px]/main:`, and every
    // other form the unnamed one takes (registry.rs `container_condition`).
    if let Some(rest) = modifier.strip_prefix('@') {
        let (query, name) = rest.rsplit_once('/')?;
        if name.is_empty() || !name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_') {
            return None;
        }
        let (condition, _) = crate::registry::container_condition(query)?;
        return Some(ThemeModifier::Container(format!("{name} {condition}")));
    }
    // `not-` on anything above (the registry's own `not-` covers the variants it knows): `not-md:`,
    // `not-max-md:`, `not-3xl:`, `not-@md/main:` and `not-dark:`.
    if let Some(rest) = modifier.strip_prefix("not-") {
        if rest == "dark" {
            return Some(ThemeModifier::NotDark);
        }
        return Some(match theme_modifier(rest, theme)? {
            ThemeModifier::MinWidth(width, _) => ThemeModifier::Media(format!("not (min-width: {width}px)")),
            ThemeModifier::MaxWidth(width) => ThemeModifier::Media(format!("not (width < {width}px)")),
            ThemeModifier::Container(condition) => {
                let (name, query) = condition.split_once(' ')?;
                ThemeModifier::Container(format!("{name} not {query}"))
            }
            ThemeModifier::Media(_) | ThemeModifier::NotDark => return None,
        });
    }
    None
}

/// The breakpoints `.container` takes its `max-width` steps from, smallest first: the same names
/// and `theme.screens` as `sm:`. A breakpoint the theme doesn't have gets no step.
const CONTAINER_BREAKPOINTS: [&str; 5] = ["sm", "md", "lg", "xl", "2xl"];

/// `container`'s `max-width` step per breakpoint: one class, many rules, like `animate-*`'s
/// `@keyframes`. Each step uses `build_rule_with_mode` with the same `parsed` (so variants still
/// apply) and a single `max-width` declaration, wrapped in `@media (min-width: ...)`.
///
/// All these media queries hold at once on a wide screen, so a wider step must come later in the
/// stylesheet; `order` goes up a little per step.
fn container_breakpoint_rules_with_mode(parsed: &ParsedClass, theme: &ThemeConfig, base_order: f64, mode: SelectorMode) -> Vec<BuiltRule> {
    let mut rules = Vec::new();
    for (i, name) in CONTAINER_BREAKPOINTS.iter().enumerate() {
        let Some(&width) = theme.screens.get(*name) else { continue };
        let decls = vec![Declaration { property: "max-width".to_string(), value: format!("{width}px") }];
        if let Some(built) = build_rule_with_mode(parsed, &decls, theme, mode) {
            let rule = format!("@media (min-width: {width}px) {{ {} }}", built.rule);
            rules.push(BuiltRule { rule, order: base_order + (i as f64 + 1.0) * 0.0001 });
        }
    }
    rules
}

/// `Class`-mode entry for `container_breakpoint_rules_with_mode`.
pub fn container_breakpoint_rules(parsed: &ParsedClass, theme: &ThemeConfig, base_order: f64) -> Vec<BuiltRule> {
    container_breakpoint_rules_with_mode(parsed, theme, base_order, SelectorMode::Class)
}

/// `DataAttribute`-mode counterpart to `container_breakpoint_rules`, for
/// `generate_css_attr` (Expo Web).
pub fn container_breakpoint_rules_for_attribute(parsed: &ParsedClass, theme: &ThemeConfig, base_order: f64) -> Vec<BuiltRule> {
    container_breakpoint_rules_with_mode(parsed, theme, base_order, SelectorMode::DataAttribute)
}

/// The rules `prose` writes for the elements in its box (see `resolvers::PROSE_RULES`).
///
/// `:where()` keeps them at the weight of the one class, so a class on the element itself wins. An
/// element in a `not-prose` box is left alone.
fn prose_rules_with_mode(parsed: &ParsedClass, theme: &ThemeConfig, mode: SelectorMode) -> Vec<BuiltRule> {
    let left_alone = match mode {
        SelectorMode::Class => ".not-prose, .not-prose *",
        SelectorMode::DataAttribute => "[data-kb~=\"not-prose\"], [data-kb~=\"not-prose\"] *",
    };
    crate::resolvers::PROSE_RULES
        .iter()
        .filter_map(|rule| {
            let elements = format!("{}:where({}):not(:where({left_alone})){}", rule.within, rule.elements, rule.pseudo);
            let (declarations, _) = declarations_to_css(&rule.declarations());
            build_rule_for(parsed, declarations, Children::Named(&elements), theme, mode)
        })
        .collect()
}

/// `Class`-mode entry for `prose_rules_with_mode`.
pub fn prose_rules(parsed: &ParsedClass, theme: &ThemeConfig) -> Vec<BuiltRule> {
    prose_rules_with_mode(parsed, theme, SelectorMode::Class)
}

/// The same for `generate_css_attr` (Expo Web).
pub fn prose_rules_for_attribute(parsed: &ParsedClass, theme: &ThemeConfig) -> Vec<BuiltRule> {
    prose_rules_with_mode(parsed, theme, SelectorMode::DataAttribute)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parser::parse_class;
    use crate::resolvers::decl;
    use crate::theme::DarkModeStrategy;

    fn theme_with_screens() -> ThemeConfig {
        let mut screens = std::collections::HashMap::new();
        screens.insert("sm".to_string(), 640.0);
        ThemeConfig { screens, ..Default::default() }
    }

    #[test]
    fn builds_a_plain_rule() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("bg-blue-6");
        let decls = vec![decl("background-color", "#2563eb")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, ".bg-blue-6 { background-color: #2563eb }");
        assert_eq!(rule.order, 0.0);
    }

    #[test]
    fn escapes_a_leading_digit_breakpoint_class() {
        let theme = theme_with_screens();
        let parsed = parse_class("sm:text-lg");
        let decls = vec![decl("font-size", "1.125rem")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert!(rule.rule.contains(".sm\\:text-lg"));
        assert!(rule.rule.starts_with("@media (min-width: 640px)"));
    }

    #[test]
    fn orders_gradient_stop_utilities_from_before_via_before_to() {
        // from-*, via-* and to-* rules are added as the page first uses them, so without the fixed
        // order a page that uses `to-*` before `via-*` would break every 3-stop gradient.
        let theme = ThemeConfig::default();
        let from = build_rule(&parse_class("from-blue-6"), &[decl("--kb-gradient-from", "x")], &theme).unwrap();
        let via = build_rule(&parse_class("via-blue-6"), &[decl("--kb-gradient-to", "x")], &theme).unwrap();
        let to = build_rule(&parse_class("to-blue-6"), &[decl("--kb-gradient-to", "x")], &theme).unwrap();
        assert!(from.order < via.order);
        assert!(via.order < to.order);
        // The sub-tier offset must stay well inside the base (order 0.0)
        // band, clear of the next modifier tier (hover, order 10.0).
        assert!(to.order < 1.0);
    }

    #[test]
    fn rules_tied_on_their_highest_variant_sort_by_the_next_one() {
        // The built-in breakpoints, as every binding's theme sends them (a theme without `md` gives
        // `md:` no rule). Ties between the highest tiers are broken by the next tiers, so
        // `dark:active:` sorts after `dark:hover:` on every page.
        let screens = [("sm", 640.0), ("md", 768.0), ("lg", 1024.0), ("xl", 1280.0), ("2xl", 1536.0)];
        let theme = ThemeConfig { screens: screens.iter().map(|(k, v)| (k.to_string(), *v)).collect(), ..Default::default() };
        let order = |c: &str| build_rule(&parse_class(c), &[decl("color", "x")], &theme).unwrap().order;
        for prefix in ["dark:", "md:", "motion-safe:", "group-hover:"] {
            assert!(order(&format!("{prefix}hover:a")) < order(&format!("{prefix}active:a")), "{prefix}");
            assert!(order(&format!("{prefix}a")) < order(&format!("{prefix}hover:a")), "{prefix}");
        }
        // The variant order doesn't matter, and a tie-break never crosses a tier.
        assert_eq!(order("hover:dark:a"), order("dark:hover:a"));
        assert!(order("dark:active:hover:focus:a") < order("motion-safe:a"));
        assert!(order("md:2xl:dark:a") < order("starting:a"));
        assert!(order("hover:active:a") < order("enabled:a"));
        assert!(order("enabled:dark:a") < order("dark:read-only:a"));
    }

    #[test]
    fn gradient_stop_sub_tier_stacks_correctly_under_a_modifier() {
        // "hover:to-*" must still sort after "hover:via-*": the offset adds to the variant tier.
        let theme = ThemeConfig::default();
        let via = build_rule(&parse_class("hover:via-blue-6"), &[decl("--kb-gradient-to", "x")], &theme).unwrap();
        let to = build_rule(&parse_class("hover:to-blue-6"), &[decl("--kb-gradient-to", "x")], &theme).unwrap();
        let dark = build_rule(&parse_class("dark:bg-blue-6"), &[decl("background-color", "x")], &theme).unwrap();
        assert!(via.order < to.order);
        assert!(to.order < dark.order);
    }

    #[test]
    fn direct_children_variant_targets_a_child_combinator() {
        let theme = ThemeConfig::default();
        let rule = build_rule(&parse_class("*:flex"), &[decl("display", "flex")], &theme).unwrap();
        assert_eq!(rule.rule, ".\\*\\:flex > * { display: flex }");
    }

    #[test]
    fn direct_children_variant_takes_priority_over_divides_own_child_combinator() {
        // `*:` wins over divide's automatic " > * + *"; they must not combine into ".foo > * + * >
        // *".
        let theme = ThemeConfig::default();
        let rule = build_rule(&parse_class("*:divide-x"), &[decl("__divide-x-width", "1px")], &theme).unwrap();
        assert!(rule.rule.starts_with(".\\*\\:divide-x > * {"), "got: {}", rule.rule);
        assert!(!rule.rule.contains("> * + * >"), "got: {}", rule.rule);

        // Plain (non-"*:") divide-x is unaffected — still gets its own
        // child-combinator suffix as before.
        let plain = build_rule(&parse_class("divide-x"), &[decl("__divide-x-width", "1px")], &theme).unwrap();
        assert!(plain.rule.starts_with(".divide-x > * + * {"), "got: {}", plain.rule);
    }

    #[test]
    fn all_descendants_variant_targets_a_plain_descendant_combinator() {
        let theme = ThemeConfig::default();
        let rule = build_rule(&parse_class("**:flex"), &[decl("display", "flex")], &theme).unwrap();
        assert_eq!(rule.rule, ".\\*\\*\\:flex * { display: flex }");
    }

    #[test]
    fn supports_variant_wraps_the_rule_in_an_at_supports_block() {
        let theme = ThemeConfig::default();
        let rule = build_rule(&parse_class("supports-[display:grid]:flex"), &[decl("display", "flex")], &theme).unwrap();
        assert_eq!(rule.rule, "@supports (display:grid) { .supports-\\[display\\:grid\\]\\:flex { display: flex } }");
    }

    #[test]
    fn in_star_variant_matches_any_ancestor_in_that_state_via_where() {
        let theme = ThemeConfig::default();
        let rule = build_rule(&parse_class("in-hover:opacity-100"), &[decl("opacity", "1")], &theme).unwrap();
        assert_eq!(rule.rule, "@media (hover: hover) { :where(:hover) .in-hover\\:opacity-100 { opacity: 1 } }");
    }

    #[test]
    fn wraps_dark_mode_per_strategy() {
        let parsed = parse_class("dark:bg-blue-8");
        let decls = vec![decl("background-color", "#1e40af")];

        let attribute_theme = ThemeConfig { dark_mode: DarkModeStrategy::Attribute, ..Default::default() };
        let class_theme = ThemeConfig { dark_mode: DarkModeStrategy::Class, ..Default::default() };
        let media_theme = ThemeConfig { dark_mode: DarkModeStrategy::Media, ..Default::default() };

        assert_eq!(
            build_rule(&parsed, &decls, &attribute_theme).unwrap().rule,
            "[data-theme=\"dark\"] .dark\\:bg-blue-8 { background-color: #1e40af }",
        );
        assert_eq!(
            build_rule(&parsed, &decls, &class_theme).unwrap().rule,
            ".dark .dark\\:bg-blue-8 { background-color: #1e40af }",
        );
        assert_eq!(
            build_rule(&parsed, &decls, &media_theme).unwrap().rule,
            "@media (prefers-color-scheme: dark) { .dark\\:bg-blue-8 { background-color: #1e40af } }",
        );
    }

    #[test]
    fn interactive_pseudo_appends_the_pseudo_class_to_the_selector() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("hover:bg-blue-8");
        let decls = vec![decl("background-color", "#1e40af")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        // only where the device can hover (Tailwind v4)
        assert_eq!(rule.rule, "@media (hover: hover) { .hover\\:bg-blue-8:hover { background-color: #1e40af } }");
    }

    #[test]
    fn a_variant_after_the_children_variant_is_a_condition_on_the_children() {
        let theme = ThemeConfig::default();
        let d = [decl("display", "flex")];
        // the children that have data-x, not the children of an element that has it
        assert_eq!(build_rule(&parse_class("*:data-[x]:flex"), &d, &theme).unwrap().rule, ".\\*\\:data-\\[x\\]\\:flex > *[data-x] { display: flex }");
        assert_eq!(build_rule(&parse_class("**:data-avatar:flex"), &d, &theme).unwrap().rule, ".\\*\\*\\:data-avatar\\:flex *[data-avatar] { display: flex }");
        assert_eq!(build_rule(&parse_class("*:first:flex"), &d, &theme).unwrap().rule, ".\\*\\:first\\:flex > *:first-child { display: flex }");
        // written before it, the condition stays on the element
        assert_eq!(build_rule(&parse_class("first:*:flex"), &d, &theme).unwrap().rule, ".first\\:\\*\\:flex:first-child > * { display: flex }");
        assert!(build_rule(&parse_class("*:before:flex"), &d, &theme).unwrap().rule.starts_with(".\\*\\:before\\:flex > *::before {"));
    }

    #[test]
    fn marker_and_selection_also_reach_descendants() {
        let d = [decl("color", "red")];
        let theme = ThemeConfig::default();
        assert_eq!(build_rule(&parse_class("marker:x"), &d, &theme).unwrap().rule, ".marker\\:x::marker, .marker\\:x *::marker { color: red }");
        assert_eq!(build_rule(&parse_class("selection:x"), &d, &theme).unwrap().rule, ".selection\\:x::selection, .selection\\:x *::selection { color: red }");
        // an ancestor prefix goes on both selectors
        let class = ThemeConfig { dark_mode: DarkModeStrategy::Class, ..Default::default() };
        assert_eq!(
            build_rule(&parse_class("dark:marker:x"), &d, &class).unwrap().rule,
            ".dark .dark\\:marker\\:x::marker, .dark .dark\\:marker\\:x *::marker { color: red }",
        );
        // other pseudo-elements stay on the element alone
        assert_eq!(build_rule(&parse_class("placeholder:x"), &d, &theme).unwrap().rule, ".placeholder\\:x::placeholder { color: red }");
    }

    #[test]
    fn a_content_utility_under_before_declares_content_once() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("before:content-['x']");
        let decls = crate::resolvers::resolve_utility(&parsed, &theme).unwrap();
        let rule = build_rule(&parsed, &decls, &theme).unwrap().rule;
        assert_eq!(rule.matches("content:").count(), 2, "{rule}"); // `--kb-content:` and `content:`
        assert!(rule.ends_with("{ --kb-content: 'x'; content: var(--kb-content) }"), "{rule}");
    }

    #[test]
    fn ancestor_modifier_prefixes_the_selector() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("group-hover:text-blue-6");
        let decls = vec![decl("color", "#2563eb")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, "@media (hover: hover) { .group:hover .group-hover\\:text-blue-6 { color: #2563eb } }");
    }

    #[test]
    fn builds_an_arbitrary_variant_rule_with_a_pseudo_class_suffix() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("[&:hover]:bg-red-6");
        let decls = vec![decl("background-color", "#ef4444")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(
            rule.rule,
            ".\\[\\&\\:hover\\]\\:bg-red-6:hover { background-color: #ef4444 }",
        );
    }

    #[test]
    fn builds_an_arbitrary_variant_rule_with_an_ancestor_prefix() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("[.dark_&]:bg-red-6");
        let decls = vec![decl("background-color", "#ef4444")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, ".dark .\\[\\.dark_\\&\\]\\:bg-red-6 { background-color: #ef4444 }");
    }

    #[test]
    fn builds_a_named_group_hover_rule_with_the_slash_escaped_in_the_selector() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("group-hover/sidebar:opacity-100");
        let decls = vec![decl("opacity", "1")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(
            rule.rule,
            "@media (hover: hover) { .group\\/sidebar:hover .group-hover\\/sidebar\\:opacity-100 { opacity: 1 } }",
        );
    }

    #[test]
    fn builds_an_arbitrary_group_condition_rule_not_wrapped_in_has() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("group-[.is-published]:block");
        let decls = vec![decl("display", "block")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(
            rule.rule,
            ".group.is-published .group-\\[\\.is-published\\]\\:block { display: block }",
        );
    }

    #[test]
    fn builds_a_has_variant_rule_with_its_bracket_selector_escaped_in_the_class_name() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("has-[a:hover]:bg-red-6");
        let decls = vec![decl("background-color", "#ef4444")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(
            rule.rule,
            ".has-\\[a\\:hover\\]\\:bg-red-6:has(a:hover) { background-color: #ef4444 }",
        );
    }

    #[test]
    fn builds_a_data_attribute_variant_rule() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("data-[state=open]:block");
        let decls = vec![decl("display", "block")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, ".data-\\[state\\=open\\]\\:block[data-state=\"open\"] { display: block }");
    }

    #[test]
    fn builds_a_not_variant_rule_wrapping_a_known_pseudo_modifier() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("not-hover:bg-red-6");
        let decls = vec![decl("background-color", "#ef4444")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, ".not-hover\\:bg-red-6:not(:hover) { background-color: #ef4444 }");
    }

    #[test]
    fn builds_an_arbitrary_min_width_breakpoint_rule() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("min-[600px]:flex");
        let decls = vec![decl("display", "flex")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, "@media (min-width: 600px) { .min-\\[600px\\]\\:flex { display: flex } }");
    }

    #[test]
    fn builds_an_arbitrary_container_query_rule() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("@min-[400px]:flex");
        let decls = vec![decl("display", "flex")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, "@container (min-width: 400px) { .\\@min-\\[400px\\]\\:flex { display: flex } }");
    }

    #[test]
    fn builds_a_named_container_size_rule_from_the_container_scale() {
        // the container scale, not the screens (sm is 640px here, @sm is 24rem)
        let mut screens = std::collections::HashMap::new();
        screens.insert("sm".to_string(), 640.0);
        let theme = ThemeConfig { screens, ..Default::default() };
        let parsed = parse_class("@sm:flex");
        let decls = vec![decl("display", "flex")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, "@container (min-width: 24rem) { .\\@sm\\:flex { display: flex } }");
    }

    #[test]
    fn builds_the_container_breakpoint_ladder_only_for_configured_screens() {
        let mut screens = std::collections::HashMap::new();
        screens.insert("sm".to_string(), 640.0);
        screens.insert("lg".to_string(), 1024.0);
        let theme = ThemeConfig { screens, ..Default::default() };
        let parsed = parse_class("container");
        let rules = container_breakpoint_rules(&parsed, &theme, 0.0);
        assert_eq!(rules.len(), 2);
        assert_eq!(rules[0].rule, "@media (min-width: 640px) { .container { max-width: 640px } }");
        assert_eq!(rules[1].rule, "@media (min-width: 1024px) { .container { max-width: 1024px } }");
        assert!(rules[0].order < rules[1].order);
    }

    #[test]
    fn container_breakpoint_ladder_respects_modifiers_on_the_token() {
        let mut screens = std::collections::HashMap::new();
        screens.insert("sm".to_string(), 640.0);
        let theme = ThemeConfig { screens, ..Default::default() };
        let parsed = parse_class("dark:container");
        let rules = container_breakpoint_rules(&parsed, &theme, 0.0);
        assert_eq!(rules.len(), 1);
        assert!(rules[0].rule.contains("max-width: 640px"), "{}", rules[0].rule);
        assert!(rules[0].rule.contains("dark"), "{}", rules[0].rule);
    }

    #[test]
    fn builds_a_starting_style_wrapped_rule() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("starting:opacity-0");
        let decls = vec![decl("opacity", "0")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, "@starting-style { .starting\\:opacity-0 { opacity: 0 } }");
    }

    #[test]
    fn builds_an_arbitrary_property_rule() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("[mask-type:luminance]");
        let decls = vec![decl("mask-type", "luminance")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, ".\\[mask-type\\:luminance\\] { mask-type: luminance }");
    }

    #[test]
    fn explicit_important_prefix_forces_important_on_every_declaration() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("!bg-blue-6");
        let decls = vec![decl("background-color", "#2563eb")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, ".\\!bg-blue-6 { background-color: #2563eb !important }");
    }

    #[test]
    fn disabled_modifier_forces_important_even_without_explicit_prefix() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("disabled:opacity-50");
        let decls = vec![decl("opacity", "0.5")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert!(rule.rule.contains("opacity: 0.5 !important"));
    }

    #[test]
    fn divide_x_adds_the_child_combinator_suffix_and_translates_declarations() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("divide-x");
        let decls = vec![decl("__divide-x-width", "1px")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(
            rule.rule,
            ".divide-x > * + * { border-left-style: solid; border-right-style: solid; \
border-right-width: calc(1px * var(--kb-divide-x-reverse, 0)); \
border-left-width: calc(1px * calc(1 - var(--kb-divide-x-reverse, 0))) }",
        );
    }

    #[test]
    fn divide_x_reverse_only_sets_the_reverse_variable() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("divide-x-reverse");
        let decls = vec![decl("__divide-x-reverse", "1")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, ".divide-x-reverse > * + * { --kb-divide-x-reverse: 1 }");
    }

    #[test]
    fn builds_a_before_rule_with_the_pseudo_element_suffix_and_auto_injected_content() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("before:block");
        let decls = vec![decl("display", "block")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, ".before\\:block::before { display: block; content: var(--kb-content, \"\") }");
    }

    #[test]
    fn non_content_pseudo_elements_do_not_get_the_auto_injected_content_reader() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("placeholder:text-blue-6");
        let decls = vec![decl("color", "#2563eb")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, ".placeholder\\:text-blue-6::placeholder { color: #2563eb }");
    }

    #[test]
    fn a_pseudo_class_and_pseudo_element_combine_with_the_element_last() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("hover:before:block");
        let decls = vec![decl("display", "block")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        // The pseudo-class comes before the pseudo-element, whatever order the variants were
        // written in.
        assert!(rule.rule.contains("{ .hover\\:before\\:block:hover::before {"), "got: {}", rule.rule);
    }

    #[test]
    fn escapes_an_arbitrary_value_selector() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("bg-[#6366f1]");
        let decls = vec![decl("background-color", "#6366f1")];
        let rule = build_rule(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, ".bg-\\[\\#6366f1\\] { background-color: #6366f1 }");
    }

    #[test]
    fn builds_a_keyframes_rule_ordered_before_the_base_tier() {
        let rule = build_keyframes_rule("kb-spin", "from { transform: rotate(0deg) } to { transform: rotate(360deg) }");
        assert_eq!(rule.rule, "@keyframes kb-spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }");
        assert!(rule.order < 0.0);
    }

    #[test]
    fn attribute_mode_builds_a_data_kb_attribute_selector_instead_of_a_class_selector() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("bg-blue-6");
        let decls = vec![decl("background-color", "#2563eb")];
        let rule = build_rule_for_attribute(&parsed, &decls, &theme).unwrap();
        assert_eq!(rule.rule, "[data-kb~=\"bg-blue-6\"][data-kb] { background-color: #2563eb }");
        assert_eq!(rule.order, 0.0);
    }

    #[test]
    fn attribute_mode_escapes_a_quote_in_an_arbitrary_value_to_prevent_selector_injection() {
        let theme = ThemeConfig::default();
        let parsed = parse_class("bg-[\"evil]");
        let decls = vec![decl("background-color", "x")];
        let rule = build_rule_for_attribute(&parsed, &decls, &theme).unwrap();
        assert!(rule.rule.contains("\\\""), "quote must be backslash-escaped, got: {}", rule.rule);
        assert!(!rule.rule.contains("\"]evil"), "unescaped quote would break out of the attribute value");
    }

    #[test]
    fn attribute_mode_prefixes_ancestor_selectors_and_wraps_dark_mode_the_same_as_class_mode() {
        let theme = ThemeConfig { dark_mode: DarkModeStrategy::Attribute, ..Default::default() };
        let group = build_rule_for_attribute(&parse_class("group-hover:text-blue-6"), &[decl("color", "#2563eb")], &theme).unwrap();
        assert_eq!(group.rule, "@media (hover: hover) { [data-kb~=\"group\"]:hover [data-kb~=\"group-hover:text-blue-6\"][data-kb] { color: #2563eb } }");

        let dark = build_rule_for_attribute(&parse_class("dark:bg-blue-8"), &[decl("background-color", "#1e40af")], &theme).unwrap();
        assert_eq!(dark.rule, "[data-theme=\"dark\"] [data-kb~=\"dark:bg-blue-8\"][data-kb] { background-color: #1e40af }");
    }

    // On Expo Web the `group` and `peer` classes are in `data-kb` like every other class; a `.group`
    // selector would never match there.
    #[test]
    fn attribute_mode_finds_group_and_peer_in_data_kb() {
        let theme = ThemeConfig::default();
        let rule = |class: &str| build_rule_for_attribute(&parse_class(class), &[decl("display", "flex")], &theme).unwrap().rule;
        assert!(rule("group-focus:flex").starts_with("[data-kb~=\"group\"]:focus [data-kb~="), "{}", rule("group-focus:flex"));
        assert!(rule("peer-checked:flex").starts_with("[data-kb~=\"peer\"]:checked ~ [data-kb~="), "{}", rule("peer-checked:flex"));
        assert!(rule("group-hover/card:flex").contains("[data-kb~=\"group/card\"]:hover [data-kb~="), "{}", rule("group-hover/card:flex"));
        assert!(rule("peer-focus/email:flex").starts_with("[data-kb~=\"peer/email\"]:focus ~ "), "{}", rule("peer-focus/email:flex"));
        assert!(rule("group-data-open:flex").starts_with("[data-kb~=\"group\"][data-open] "), "{}", rule("group-data-open:flex"));
        // the user's own class next to the group stays a class
        assert!(rule("group-[.is-open]:flex").starts_with("[data-kb~=\"group\"].is-open "), "{}", rule("group-[.is-open]:flex"));
        assert!(rule("group-[.foo_&]:flex").starts_with(".foo [data-kb~=\"group\"] "), "{}", rule("group-[.foo_&]:flex"));
        // no `.group` left anywhere
        for class in ["group-hover:flex", "group-hover/card:flex", "peer-hover:flex", "group-has-checked:flex", "group-nth-2:flex"] {
            assert!(!rule(class).contains(".group") && !rule(class).contains(".peer"), "{}", rule(class));
        }
        // class mode is unchanged
        let class_rule = build_rule(&parse_class("group-hover:flex"), &[decl("display", "flex")], &theme).unwrap().rule;
        assert!(class_rule.contains(".group:hover .group-hover\\:flex"), "{class_rule}");
    }

    #[test]
    fn group_and_peer_as_attributes_leaves_longer_class_names_alone() {
        assert_eq!(group_and_peer_as_attributes(".group-x .group "), ".group-x [data-kb~=\"group\"] ");
        assert_eq!(group_and_peer_as_attributes(".peers ~ .peer:hover ~ "), ".peers ~ [data-kb~=\"peer\"]:hover ~ ");
        assert_eq!(group_and_peer_as_attributes("\\.group "), "\\.group ");
    }

    // ---- fallbacks for browsers that don't read the newest CSS ----

    fn css_of(decls: &[Declaration]) -> String {
        declarations_to_css(decls).0
    }

    #[test]
    fn prefixes_what_safari_still_reads_only_prefixed() {
        assert_eq!(css_of(&[decl("backdrop-filter", "blur(8px)")]), "-webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px)");
        assert_eq!(css_of(&[decl("background-clip", "text")]), "-webkit-background-clip: text; background-clip: text");
        assert_eq!(css_of(&[decl("user-select", "none")]), "-webkit-user-select: none; user-select: none");
        assert_eq!(css_of(&[decl("mask-image", "url(x.png)")]), "-webkit-mask-image: url(x.png); mask-image: url(x.png)");
        assert_eq!(css_of(&[decl("hyphens", "auto")]), "-webkit-hyphens: auto; hyphens: auto");
        assert_eq!(css_of(&[decl("box-decoration-break", "clone")]), "-webkit-box-decoration-break: clone; box-decoration-break: clone");
        assert_eq!(css_of(&[decl("appearance", "none")]), "-webkit-appearance: none; appearance: none");
    }

    #[test]
    fn mask_composite_gets_webkits_own_words() {
        assert_eq!(css_of(&[decl("mask-composite", "intersect")]), "-webkit-mask-composite: source-in; mask-composite: intersect");
        assert_eq!(css_of(&[decl("mask-composite", "exclude")]), "-webkit-mask-composite: xor; mask-composite: exclude");
    }

    #[test]
    fn overflow_clip_falls_back_to_hidden() {
        assert_eq!(css_of(&[decl("overflow-x", "clip")]), "overflow-x: hidden; overflow-x: clip");
        assert_eq!(css_of(&[decl("overflow", "hidden")]), "overflow: hidden");
    }

    #[test]
    fn new_viewport_units_fall_back_to_vh_and_vw() {
        assert_eq!(css_of(&[decl("height", "100dvh")]), "height: 100vh; height: 100dvh");
        assert_eq!(css_of(&[decl("min-height", "calc(100svh - 4rem)")]), "min-height: calc(100vh - 4rem); min-height: calc(100svh - 4rem)");
        assert_eq!(css_of(&[decl("width", "50.5dvw")]), "width: 50.5vw; width: 50.5dvw");
        assert_eq!(css_of(&[decl("max-height", "80dvmin")]), "max-height: 80vmin; max-height: 80dvmin");
        // only a unit after a number: words and plain vh are left alone
        assert_eq!(css_of(&[decl("height", "100vh")]), "height: 100vh");
        assert_eq!(css_of(&[decl("grid-template-areas", "\"dvh\"")]), "grid-template-areas: \"dvh\"");
    }

    #[test]
    fn color_mix_falls_back_to_the_color_itself() {
        assert_eq!(
            css_of(&[decl("background-color", "color-mix(in srgb, currentColor 50%, transparent)")]),
            "background-color: currentColor; background-color: color-mix(in srgb, currentColor 50%, transparent)"
        );
        assert_eq!(
            css_of(&[decl("color", "color-mix(in srgb, rgb(0 0 0) 25%, transparent)")]),
            "color: rgb(0 0 0); color: color-mix(in srgb, rgb(0 0 0) 25%, transparent)"
        );
        assert_eq!(
            css_of(&[decl("box-shadow", "0 1px 2px color-mix(in srgb, var(--brand) 40%, transparent)")]),
            "box-shadow: 0 1px 2px var(--brand); box-shadow: 0 1px 2px color-mix(in srgb, var(--brand) 40%, transparent)"
        );
    }

    #[test]
    fn custom_properties_get_no_fallbacks() {
        assert_eq!(css_of(&[decl("--kb-h", "100dvh")]), "--kb-h: 100dvh");
    }

    #[test]
    fn important_applies_to_the_fallbacks_too() {
        let rule = build_rule(&parse_class("overflow-x-clip!"), &[decl("overflow-x", "clip")], &ThemeConfig::default()).unwrap();
        assert!(rule.rule.contains("overflow-x: hidden !important; overflow-x: clip !important"), "{}", rule.rule);
    }
}

