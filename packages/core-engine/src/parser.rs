//! Splits one class (e.g. "dark:hover:!bg-[#6366f1]") into its variants, utility name, value and
//! important flag.
//!
//! `VALUE_PREFIXES` is checked in order and the first match wins, so a longer prefix ("gap-x-",
//! "bg-opacity-") must come before a shorter one it starts with ("gap-", "bg-").

/// Utility prefixes (including their trailing "-") that take a value after
/// the dash. Anything not matching one of these is a standalone utility.
const VALUE_PREFIXES: &[&str] = &[
    // Color. Opacity, blend, text-shadow, position and size prefixes before the plain "bg-" and
    // "text-". "bg-position-" and "bg-size-" are for arbitrary values only, as in Tailwind v4; the
    // named positions and sizes (bg-top, bg-cover …) stay under "bg-" (background.rs).
    "bg-opacity-", "text-opacity-", "bg-blend-", "text-shadow-", "text-stroke-", "bg-position-", "bg-size-", "bg-", "text-",
    // Border. Sides, axes and "border-spacing-" before the plain "border-", which every
    // "border-spacing-*" class also starts with.
    "border-spacing-x-", "border-spacing-y-", "border-spacing-",
    "border-x-", "border-y-", "border-t-", "border-r-", "border-b-", "border-l-", "border-s-", "border-e-",
    "border-bs-", "border-be-", "border-",
    // Interactivity and the rest of sizing (color.rs's caret, accent, fill and stroke;
    // interactivity.rs; scroll.rs). "stroke-width-" before "stroke-".
    "caret-", "accent-", "fill-", "stroke-width-", "stroke-",
    "resize-", "touch-", "will-change-", "appearance-", "scheme-",
    // scroll-margin and scroll-padding (scroll.rs): axes and sides before the base prefix.
    // "scroll-auto", "scroll-smooth" and every "snap-*" are whole names, matched below without a
    // prefix. "scroll-ms-", "scroll-mbs-" … are the logical sides (Tailwind v4.2).
    "scroll-mx-", "scroll-my-", "scroll-mt-", "scroll-mr-", "scroll-mb-", "scroll-ml-",
    "scroll-mbs-", "scroll-mbe-", "scroll-ms-", "scroll-me-", "scroll-m-",
    "scroll-px-", "scroll-py-", "scroll-pt-", "scroll-pr-", "scroll-pb-", "scroll-pl-",
    "scroll-pbs-", "scroll-pbe-", "scroll-ps-", "scroll-pe-", "scroll-p-",
    // Spacing: axes and sides before the base prefix. "ps-", "pe-", "ms-", "me-" are the inline
    // logical sides (web only); "pbs-", "pbe-", "mbs-", "mbe-" the block ones (v4.2).
    "px-", "py-", "pt-", "pr-", "pb-", "pl-", "ps-", "pe-", "pbs-", "pbe-", "p-",
    "mx-", "my-", "mt-", "mr-", "mb-", "ml-", "ms-", "me-", "mbs-", "mbe-", "m-",
    "gap-x-", "gap-y-", "gap-",
    "min-w-", "max-w-", "w-",
    "min-h-", "max-h-", "h-",
    "size-", "basis-",
    // Logical sizes (Tailwind v4.2's `inline-size`/`block-size` versions of `w`/`h`), longer first,
    // like min-w-/max-w-/w- above.
    "min-inline-", "max-inline-", "inline-",
    "min-block-", "max-block-", "block-",
    // Border-radius — corners (4-char: tl/tr/br/bl) and side-pairs (t/r/b/l)
    // both before the bare catchall, same longer-before-shorter rule.
    "rounded-tl-", "rounded-tr-", "rounded-br-", "rounded-bl-",
    "rounded-t-", "rounded-r-", "rounded-b-", "rounded-l-",
    // Logical corners and sides. "rounded-ss-" and the others don't collide with "rounded-s-" (the
    // character after "s" differs), so the order between the groups doesn't matter.
    "rounded-ss-", "rounded-se-", "rounded-ee-", "rounded-es-",
    "rounded-s-", "rounded-e-", "rounded-",
    // Effects. "ring-offset-" before "ring-", "outline-offset-" before
    // "outline-" — same longer-before-shorter rule.
    "ring-offset-", "ring-", "outline-offset-", "outline-", "shadow-", "opacity-",
    "duration-", "delay-", "ease-", "cursor-", "mix-blend-",
    // Animations (animation.rs): the options before "animate-", which every name starts with.
    "animate-duration-", "animate-delay-", "animate-ease-", "animate-repeat-", "animate-distance-", "animate-scale-",
    "animate-range-", "animate-", "stagger-reverse-", "stagger-",
    // Typography. "font-stretch-" and "font-features-" before "font-". "tab-" (tab-size) doesn't
    // collide with "table-". "align-" (vertical-align) is the only prefix of its kind, so
    // `align-middle` and `align-[4px]` both reach the "align" arm.
    "leading-", "tracking-", "font-stretch-", "font-features-", "font-", "tab-", "align-",
    // Position, inset and z. "inset-x-"/"inset-y-" and "inset-shadow-"/"inset-ring-" (effects.rs)
    // before "inset-".
    "z-", "inset-shadow-", "inset-ring-", "inset-x-", "inset-y-", "inset-bs-", "inset-be-", "inset-s-", "inset-e-", "inset-", "top-", "right-", "bottom-", "left-", "start-", "end-",
    // Divide and space. "divide-color-", not "divide-", so the whole names "divide-x"/"divide-y"
    // aren't split into utility="divide", value="x". "divide-x-" (with a value) is a different
    // prefix from "divide-x".
    "divide-color-", "divide-x-", "divide-y-", "space-x-", "space-y-",
    // Flex: one prefix for direction, wrap, the `flex` shorthand and the old flex-grow/flex-shrink
    // names, told apart by value in layout.rs's `resolve_flex`. Plain "flex" is a whole name.
    "flex-", "grow-", "shrink-", "order-",
    // Grid (web only). "col-span-", "col-start-", "col-end-" before "col-"; the same for "row-".
    "grid-cols-", "grid-rows-", "grid-flow-", "auto-cols-", "auto-rows-",
    "col-span-", "col-start-", "col-end-", "col-",
    "row-span-", "row-start-", "row-end-", "row-",
    "place-items-", "place-content-", "place-self-", "justify-items-", "justify-self-",
    // Transforms. "scale-x-"/"-y-"/"-z-" before "scale-", the same for rotate, and
    // "perspective-origin-" before "perspective-". "transform-none", "-gpu" and "-cpu" are whole
    // names.
    "scale-x-", "scale-y-", "scale-z-", "scale-",
    "rotate-x-", "rotate-y-", "rotate-z-", "rotate-",
    // Bare "translate-"/"skew-" (both axes at once: `translate-4`,
    // `-skew-3`) after their per-axis forms, same longer-before-shorter rule.
    "translate-x-", "translate-y-", "translate-z-", "translate-", "skew-x-", "skew-y-", "skew-",
    "perspective-origin-", "perspective-", "origin-",
    // Filters and backdrop filters (web only). None of these starts with another.
    "blur-", "brightness-", "contrast-", "grayscale-", "hue-rotate-",
    "invert-", "saturate-", "sepia-", "drop-shadow-", "filter-",
    "backdrop-blur-", "backdrop-brightness-", "backdrop-contrast-",
    "backdrop-grayscale-", "backdrop-hue-rotate-", "backdrop-invert-",
    "backdrop-opacity-", "backdrop-saturate-", "backdrop-sepia-", "backdrop-filter-",
    // Typography completeness (resolvers::typography). "decoration-" is
    // three-way ambiguous (thickness/style/color), same shape as "border-".
    "decoration-", "underline-offset-", "indent-", "line-clamp-", "list-image-",
    // "content-" also matches align-content's "content-start", "content-center" …: layout.rs tries
    // the align-content keywords first, then typography.rs's `content-[...]`/`content-none`.
    "content-",
    // Backgrounds and gradients (web only). "bg-top", "bg-linear-to-r" … come through "bg-" above,
    // and background.rs takes what color.rs doesn't. "from-", "via-", "to-" are the gradient stops
    // ("to-" doesn't collide with "top-").
    "from-", "via-", "to-",
    // object-fit/position ("object-"), overscroll (axes first), columns, break-after/before/inside
    // (different from the whole names "break-normal", "break-words", "break-all"), and aspect
    // ratio.
    "object-", "overscroll-x-", "overscroll-y-", "overscroll-", "overflow-x-", "overflow-y-",
    "columns-", "break-after-", "break-before-", "break-inside-", "aspect-",
    // Mask (mask.rs, web only). "mask-position-" and "mask-size-" (arbitrary only, like
    // "bg-position-") before "mask-"; every other mask utility is told apart by value under
    // "mask-".
    "mask-position-", "mask-size-", "mask-",
    // Anchored popups (anchor.rs), corner shapes and clipping (shape.rs), web only.
    "anchor-", "corner-", "clip-",
    // Interactivity completeness: zoom, scrollbar-thumb-/scrollbar-track-
    // (full theme-color lookups, same shape as caret-/accent- in color.rs).
    "zoom-", "scrollbar-thumb-", "scrollbar-track-",
];

/// The utility name for arbitrary properties (`[mask-type:luminance]`): emit `property: value` as
/// is. No real utility name contains a bracket, so it can't collide.
pub(crate) const ARBITRARY_PROPERTY_SENTINEL: &str = "[arbitrary-property]";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedClass {
    /// Modifier chain in source order, e.g. ["dark", "hover"] for "dark:hover:bg-blue-6".
    pub modifiers: Vec<String>,
    /// Base utility name, e.g. "bg", "p", "flex", "items-center".
    pub utility: String,
    /// Value after the utility's "-", e.g. "blue-6", "4", or a raw arbitrary
    /// value with its brackets stripped. None for standalone utilities.
    pub value: Option<String>,
    /// True if `value` came from bracket syntax (`bg-[#6366f1]`) rather than
    /// a named theme-scale lookup.
    pub is_arbitrary: bool,
    /// True if the token had a leading "!" (after its modifier chain, e.g.
    /// "hover:!bg-blue-6") — forces `!important` on the declaration.
    pub important: bool,
    /// True when the class starts with "-" (after variants and "!"), as in "-mt-4". Only the
    /// resolvers that allow negatives use it (margin, inset, translate, z-index, order; see
    /// `resolvers::resolve_negatable_length`).
    pub negative: bool,
    /// The full original token text, unmodified — needed to reconstruct the
    /// exact CSS class selector (which must match the DOM's className verbatim).
    pub original: String,
    /// A Tailwind type hint at the start of an arbitrary value, removed from `value`:
    /// `text-[length:var(--size)]` has value `var(--size)` and hint `length`. Tells an ambiguous
    /// utility (`text-`, `bg-`, `border-`, `stroke-` …) which property the value is for.
    pub type_hint: Option<String>,
    /// The text after the `/` of an arbitrary value when it isn't an opacity: the line height of
    /// `text-[14px]/[20px]` (`[20px]`), as written. Only `text-` keeps one.
    pub modifier: Option<String>,
}

/// Whether an arbitrary property's name (`mask-type` in `[mask-type:luminance]`) is a CSS property
/// name: a plain or vendor-prefixed one (`mask-type`, `-webkit-mask`: a letter first, then letters,
/// digits and `-`), or a custom property (`--my_var`). Anything else isn't a property, like a regex
/// from a bundled library (`"[\\[\\]\\.:\\/]"` in three.js), which would become a broken rule.
pub(crate) fn is_css_property_name(property: &str) -> bool {
    if let Some(custom) = property.strip_prefix("--") {
        return !custom.is_empty() && custom.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    }
    let name = property.strip_prefix('-').unwrap_or(property);
    let mut chars = name.chars();
    matches!(chars.next(), Some(c) if c.is_ascii_alphabetic()) && chars.all(|c| c.is_ascii_alphanumeric() || c == '-')
}

/// Refuses arbitrary values with `{`, `}` or `;`, which could close the rule and inject CSS.
/// registry.rs uses it too, for the bracket content of `has-[...]`, `data-[...]` and the like.
pub(crate) fn is_safe_arbitrary_value(value: &str) -> bool {
    !value.contains('{') && !value.contains('}') && !value.contains(';')
}

/// Makes a `calc()`/`min()`/`max()`/`clamp()` value valid CSS however its `+` and `-` were written.
/// CSS needs spaces around a binary `+`/`-` (`calc(100%-10px)` is invalid), but a sign must stay
/// attached (`calc(-10px + 5%)`). A `+`/`-` is binary when it follows something that can end a
/// value (a digit, a unit, `%` or `)`); otherwise it's a sign. `*` and `/` stay as written.
///
/// `var(...)` is copied untouched, since a name like `--sidebar-width` contains `-`. A calc()
/// inside a `var()` fallback isn't changed; write it with underscores. A `-` inside any other
/// word (one that starts with a letter: `env(safe-area-inset-bottom)`, `attr(data-size)`) is part
/// of the word, not a minus.
///
/// Anything that doesn't start with one of the four functions is returned as is.
///
/// Not handled: scientific notation (`1e-5px`), where the `-` would be read as binary.
fn normalize_math_whitespace(raw: &str) -> String {
    if !(raw.starts_with("calc(") || raw.starts_with("min(") || raw.starts_with("max(") || raw.starts_with("clamp(")) {
        return raw.to_string();
    }

    let chars: Vec<char> = raw.chars().collect();
    let mut out = String::with_capacity(raw.len() + 8);
    let mut i = 0;
    // True when the last character can end a value (a digit, unit, `%` or `)`), so a `+` or `-`
    // next is binary.
    let mut prev_ends_value = false;
    // True inside a word that starts with a letter (a keyword or a name, not a number like `10px`).
    let mut in_word = false;

    while i < chars.len() {
        let c = chars[i];

        // `var(` — copy through verbatim up to its matching `)`, untouched,
        // rather than reading its contents as arithmetic at all.
        if c == 'v' && chars[i..].starts_with(&['v', 'a', 'r', '(']) {
            let start = i;
            let mut depth = 0i32;
            while i < chars.len() {
                if chars[i] == '(' {
                    depth += 1;
                } else if chars[i] == ')' {
                    depth -= 1;
                    if depth == 0 {
                        i += 1;
                        break;
                    }
                }
                i += 1;
            }
            out.extend(&chars[start..i]);
            prev_ends_value = true;
            continue;
        }

        match c {
            '-' if in_word && chars.get(i + 1).is_some_and(|n| n.is_ascii_alphanumeric()) => {
                // `safe-area`: the word goes on
                out.push(c);
            }
            '+' | '-' => {
                in_word = false;
                if prev_ends_value {
                    out.push(' ');
                    out.push(c);
                    out.push(' ');
                    i += 1;
                    // Don't double up if the author already wrote spacing
                    // (or underscores, already converted to spaces above).
                    while i < chars.len() && chars[i].is_whitespace() {
                        i += 1;
                    }
                    prev_ends_value = false;
                    continue;
                }
                out.push(c); // unary — glued to the number that follows
                prev_ends_value = false;
            }
            '(' | ',' => {
                out.push(c);
                if c == ',' {
                    out.push(' ');
                }
                prev_ends_value = false;
                in_word = false;
            }
            ')' => {
                out.push(c);
                prev_ends_value = true;
                in_word = false;
            }
            _ if c.is_whitespace() => {
                // Other whitespace means nothing to CSS, so it's dropped.
            }
            '*' | '/' => {
                out.push(c);
                prev_ends_value = false; // `2*-3`/`2/-3` — the sign stays unary
                in_word = false;
            }
            _ => {
                // A digit, unit letter, or '%' — anything else that can end a value.
                if !prev_ends_value {
                    in_word = c.is_alphabetic();
                }
                out.push(c);
                prev_ends_value = true;
            }
        }
        i += 1;
    }
    out
}

/// Splits on ':' except inside `[...]`, since a bracket can hold a selector with a colon
/// (`has-[a:hover]`, `group-has-[[data-state=active]]`).
fn split_respecting_brackets(token: &str) -> Vec<&str> {
    let mut parts = Vec::new();
    let mut depth: i32 = 0;
    let mut start = 0usize;
    for (i, ch) in token.char_indices() {
        match ch {
            // Parentheses too: the `:` in Tailwind v4's `text-(length:--size)`
            // is a type hint, not a modifier separator.
            '[' | '(' => depth += 1,
            ']' | ')' => depth -= 1,
            ':' if depth <= 0 => {
                parts.push(&token[start..i]);
                start = i + 1;
            }
            _ => {}
        }
    }
    parts.push(&token[start..]);
    parts
}

pub fn parse_class(token: &str) -> ParsedClass {
    let mut parts: Vec<&str> = split_respecting_brackets(token);
    let mut base = parts.pop().unwrap_or(token);
    let modifiers = parts.into_iter().map(String::from).collect();

    // `!p-4`, and Tailwind v4's `p-4!` (important at the end).
    let important = base.starts_with('!') || (base.len() > 1 && base.ends_with('!'));
    if base.starts_with('!') {
        base = &base[1..];
    } else if important {
        base = &base[..base.len() - 1];
    }

    // A leading "-" ("-mt-4", "-inset-2"), after any "!". No utility name starts with "-", so
    // removing it is safe; resolvers that don't allow negatives ignore `negative`.
    let negative = base.starts_with('-');
    if negative {
        base = &base[1..];
    }

    // `placeholder-<color>` is `placeholder:text-<color>`: the same `::placeholder`, with the
    // selector still built from `original`.
    if let Some(color) = base.strip_prefix("placeholder-") {
        if !color.is_empty() && !important && !negative {
            let mut p = parse_class(&format!("text-{color}"));
            let mut mods: Vec<String> = modifiers;
            mods.push("placeholder".to_string());
            p.modifiers = mods;
            p.original = token.to_string();
            return p;
        }
    }

    // Arbitrary properties (`[mask-type:luminance]`), checked before `VALUE_PREFIXES` since no
    // prefix starts with `[`.
    if base.len() >= 2 && base.starts_with('[') && base.ends_with(']') {
        let raw = &base[1..base.len() - 1];
        if let Some((property, value)) = raw.split_once(':') {
            if is_css_property_name(property) && !value.is_empty() && is_safe_arbitrary_value(raw) {
                let value = normalize_math_whitespace(&expand_theme_functions(&value.replace('_', " ")));
                return ParsedClass {
                    modifiers,
                    utility: ARBITRARY_PROPERTY_SENTINEL.to_string(),
                    value: Some(format!("{property}:{value}")),
                    is_arbitrary: true,
                    important,
                    negative,
                    original: token.to_string(),
                    type_hint: None,
                    modifier: None,
                };
            }
        }
    }

    for prefix in VALUE_PREFIXES {
        let Some(value) = base.strip_prefix(prefix) else { continue };
        if value.is_empty() {
            continue;
        }
        // Tailwind v4's CSS-variable shorthand: `p-(--gap)` is `p-[var(--gap)]`,
        // `text-(length:--size)` is `text-[length:var(--size)]`.
        let shorthand = paren_var_shorthand(value);
        let value = shorthand.as_deref().unwrap_or(value);
        // A modifier after an arbitrary value: an opacity on a color (`bg-[#c7a25d]/40`, `/[0.37]`,
        // `/(--o)`) or a line height on a size (`text-[14px]/[20px]`). Split off here; what it
        // means is decided below, once the value's type is known.
        let (value, tail) = split_bracket_modifier(value);

        if value.len() >= 2 && value.starts_with('[') && value.ends_with(']') {
            let raw = &value[1..value.len() - 1];
            if !is_safe_arbitrary_value(raw) {
                // Unsafe arbitrary value — treat as unresolvable, same as an
                // unknown class, rather than passing it through to CSS output.
                continue;
            }
            // Underscores become spaces (`shadow-[0_4px_6px_rgba(0,0,0,.5)]`,
            // `grid-cols-[1fr_2fr]`): a real space would split the class in two. There's no escape
            // for a literal underscore.
            let raw = raw.replace('_', " ");
            // `--spacing(4)` and `--alpha(red / 50%)` (Tailwind v4's CSS functions) become plain
            // CSS first, so the math below sees real lengths.
            let raw = expand_theme_functions(&raw);
            // Then fix the spacing around + and -, so `calc(100%-10px)`, `calc(100% - 10px)` and
            // `calc(100%_-_10px)` all give the same valid CSS. See `normalize_math_whitespace`.
            let raw = normalize_math_whitespace(&raw);
            let (mut type_hint, mut raw) = split_type_hint(raw);
            let mut modifier = None;
            if let Some(tail) = tail {
                let is_color = type_hint.as_deref() == Some("color") || (type_hint.is_none() && looks_like_color(&raw));
                match parse_alpha(tail).filter(|_| is_color) {
                    Some(alpha) => {
                        raw = color_with_opacity(&raw, &alpha);
                        type_hint = Some("color".to_string());
                    }
                    // `text-[14px]/[20px]`: the size's line-height.
                    None if *prefix == "text-" => modifier = Some(tail.to_string()),
                    // Only a color takes an opacity; `w-[10px]/50` resolves to nothing.
                    None => continue,
                }
            }
            return ParsedClass {
                modifiers,
                utility: prefix[..prefix.len() - 1].to_string(),
                value: Some(raw),
                is_arbitrary: true,
                important,
                negative,
                original: token.to_string(),
                type_hint,
                modifier,
            };
        }

        let value = match tail {
            Some(tail) => format!("{value}/{tail}"),
            None => value.to_string(),
        };
        return ParsedClass {
            modifiers,
            utility: prefix[..prefix.len() - 1].to_string(),
            value: Some(value),
            is_arbitrary: false,
            important,
            negative,
            original: token.to_string(),
            type_hint: None,
            modifier: None,
        };
    }

    ParsedClass {
        modifiers,
        utility: base.to_string(),
        value: None,
        is_arbitrary: false,
        important,
        negative,
        original: token.to_string(),
        type_hint: None,
        modifier: None,
    }
}

/// The type hints Tailwind CSS accepts at the start of an arbitrary value.
const TYPE_HINTS: &[&str] = &[
    "color", "length", "size", "line-width", "percentage", "number", "integer", "image", "url", "position",
    "bg-size", "family-name", "generic-name", "absolute-size", "relative-size", "angle", "shadow", "any",
];

/// A bracketed or variable modifier after a `/`, as in `text-sm/[20px]` or
/// `text-sm/(--lh)`: the CSS value (`20px`, `var(--lh)`), with the same
/// rules as an arbitrary value (underscores are spaces, unsafe text is
/// refused). `None` for anything else, a plain `6` included.
pub(crate) fn arbitrary_modifier(modifier: &str) -> Option<String> {
    let shorthand = paren_var_shorthand(modifier);
    let bracketed = shorthand.as_deref().unwrap_or(modifier);
    let raw = bracketed.strip_prefix('[')?.strip_suffix(']')?;
    if raw.is_empty() || !is_safe_arbitrary_value(raw) {
        return None;
    }
    Some(normalize_math_whitespace(&raw.replace('_', " ")))
}

/// `length:var(--x)` -> (Some("length"), "var(--x)"). A value with no
/// known hint is returned whole (`var(--x)`, `#fff`, `url(a:b)`).
fn split_type_hint(raw: String) -> (Option<String>, String) {
    if let Some((hint, rest)) = raw.split_once(':') {
        if !rest.is_empty() && TYPE_HINTS.contains(&hint) {
            return (Some(hint.to_string()), rest.to_string());
        }
    }
    (None, raw)
}

/// `(--gap)` -> `[var(--gap)]`, `(length:--size)` -> `[length:var(--size)]`, and the
/// same with an opacity suffix: `(--brand)/50` -> `[var(--brand)]/50`. `None` for
/// anything else. The variable name must be a plain identifier.
fn paren_var_shorthand(value: &str) -> Option<String> {
    let rest = value.strip_prefix('(')?;
    let close = rest.find(')')?;
    let (inner, tail) = (&rest[..close], &rest[close + 1..]);
    let (hint, var) = match inner.split_once(':') {
        Some((h, v)) if TYPE_HINTS.contains(&h) => (Some(h), v),
        Some(_) => return None,
        None => (None, inner),
    };
    let name = var.strip_prefix("--")?;
    if name.is_empty() || !name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_') {
        return None;
    }
    if !(tail.is_empty() || tail.starts_with('/')) {
        return None;
    }
    Some(match hint {
        Some(h) => format!("[{h}:var({var})]{tail}"),
        None => format!("[var({var})]{tail}"),
    })
}

/// `[#c7a25d]/40` -> (`[#c7a25d]`, Some("40")); `[14px]/[20px]` ->
/// (`[14px]`, Some("[20px]")). The split is at the `/` right after the
/// bracket that closes the first one, so a slash inside the brackets
/// (`w-[calc(100%/3)]`) is never split.
fn split_bracket_modifier(value: &str) -> (&str, Option<&str>) {
    if !value.starts_with('[') {
        return (value, None);
    }
    let mut depth = 0i32;
    for (i, ch) in value.char_indices() {
        match ch {
            '[' => depth += 1,
            ']' => {
                depth -= 1;
                if depth == 0 {
                    return match value[i + 1..].strip_prefix('/') {
                        Some(tail) if !tail.is_empty() => (&value[..=i], Some(tail)),
                        _ => (value, None),
                    };
                }
            }
            _ => {}
        }
    }
    (value, None)
}

/// An opacity modifier, the part after a color's `/`.
#[derive(Debug, Clone, PartialEq)]
pub(crate) enum Alpha {
    /// 0-1: `/50` and `/[50%]` are 0.5, `/2.5` is 0.025, `/[0.37]` is 0.37.
    Fraction(f64),
    /// A CSS value only known at runtime: `/(--o)`, `/[var(--o)]`, `/[calc(…)]`.
    Raw(String),
}

impl Alpha {
    /// For `color-mix()`: `50%`, or the raw value.
    pub(crate) fn percent(&self) -> String {
        match self {
            Alpha::Fraction(f) => format!("{}%", trim_number(f * 100.0)),
            Alpha::Raw(v) => v.clone(),
        }
    }

    /// For an `rgb(… / <alpha>)` slot: `0.5`, or the raw value.
    pub(crate) fn number(&self) -> String {
        match self {
            Alpha::Fraction(f) => trim_number(*f),
            Alpha::Raw(v) => v.clone(),
        }
    }
}

/// A number without float noise: 57 (not 56.99999999999999), 0.025, 2.5.
pub(crate) fn trim_number(n: f64) -> String {
    let rounded = (n * 1_000_000.0).round() / 1_000_000.0;
    format!("{rounded}")
}

/// Reads an opacity modifier: a 0-100 number with an optional decimal part
/// (`50`, `2.5`), a bracketed fraction or percentage (`[0.37]`, `[37%]`), or
/// a runtime value (`(--o)`, `[var(--o)]`, `[calc(…)]`). `None` for anything
/// else, a length such as `[20px]` included.
pub(crate) fn parse_alpha(modifier: &str) -> Option<Alpha> {
    if let Some(raw) = arbitrary_modifier(modifier) {
        if let Some(pct) = raw.strip_suffix('%') {
            let n: f64 = pct.parse().ok()?;
            return (0.0..=100.0).contains(&n).then_some(Alpha::Fraction(n / 100.0));
        }
        if let Ok(n) = raw.parse::<f64>() {
            return (0.0..=1.0).contains(&n).then_some(Alpha::Fraction(n));
        }
        return (raw.starts_with("var(") || raw.starts_with("calc(")).then_some(Alpha::Raw(raw));
    }
    let plain = !modifier.is_empty()
        && modifier != "."
        && modifier.bytes().all(|b| b.is_ascii_digit() || b == b'.')
        && modifier.bytes().filter(|b| *b == b'.').count() <= 1;
    if !plain {
        return None;
    }
    let n: f64 = modifier.parse().ok()?;
    (n <= 100.0).then_some(Alpha::Fraction(n / 100.0))
}

/// Tailwind v4's CSS functions inside an arbitrary value, as plain CSS:
/// `--spacing(4)` is `16px` (the spacing step; `calc(4px * …)` when the
/// argument isn't a number) and `--alpha(red / 50%)` is `color-mix(in srgb,
/// red 50%, transparent)`. Everything else is returned as written.
fn expand_theme_functions(raw: &str) -> String {
    if !raw.contains("--spacing(") && !raw.contains("--alpha(") {
        return raw.to_string();
    }
    let mut out = String::with_capacity(raw.len());
    let mut rest = raw;
    loop {
        let next = [("--spacing(", true), ("--alpha(", false)]
            .iter()
            .filter_map(|(name, is_spacing)| rest.find(name).map(|i| (i, name.len(), *is_spacing)))
            .min_by_key(|(i, _, _)| *i);
        let Some((start, name_len, is_spacing)) = next else { break };
        // The argument runs to the parenthesis that closes this call.
        let args_from = start + name_len;
        let mut depth = 1i32;
        let mut close = None;
        for (i, ch) in rest[args_from..].char_indices() {
            match ch {
                '(' => depth += 1,
                ')' => {
                    depth -= 1;
                    if depth == 0 {
                        close = Some(args_from + i);
                        break;
                    }
                }
                _ => {}
            }
        }
        let Some(close) = close else { break };
        let arg = expand_theme_functions(rest[args_from..close].trim());
        out.push_str(&rest[..start]);
        if is_spacing {
            match arg.parse::<f64>() {
                Ok(n) => out.push_str(&format!("{}px", trim_number(n * 4.0))),
                Err(_) => out.push_str(&format!("calc(4px * {arg})")),
            }
        } else {
            match arg.rsplit_once('/') {
                Some((color, alpha)) => {
                    let alpha = alpha.trim();
                    let pct = match alpha.parse::<f64>() {
                        Ok(n) => format!("{}%", trim_number(n * 100.0)),
                        Err(_) => alpha.to_string(),
                    };
                    out.push_str(&format!("color-mix(in srgb, {} {pct}, transparent)", color.trim()));
                }
                None => out.push_str(&arg),
            }
        }
        rest = &rest[close + 1..];
    }
    out.push_str(rest);
    out
}

/// Whether an arbitrary value is shaped like a color: hex, a color
/// function, a `var()` (which can hold one), or a bare word (`red`, `currentColor`).
fn looks_like_color(value: &str) -> bool {
    const FUNCTIONS: &[&str] = &["rgb(", "rgba(", "hsl(", "hsla(", "hwb(", "lab(", "lch(", "oklab(", "oklch(", "color(", "color-mix(", "var("];
    value.starts_with('#') || FUNCTIONS.iter().any(|f| value.starts_with(f)) || (!value.is_empty() && value.bytes().all(|b| b.is_ascii_alphabetic()))
}

/// The color at that opacity: rgba() for a #rgb/#rrggbb hex with a known
/// alpha, color-mix() for anything else (as Tailwind v4 does).
pub(crate) fn color_with_opacity(color: &str, alpha: &Alpha) -> String {
    let hex = color.strip_prefix('#').filter(|h| h.is_ascii() && (h.len() == 3 || h.len() == 6));
    if let (Some(h), Alpha::Fraction(_)) = (hex, alpha) {
        let full: String = if h.len() == 3 { h.chars().flat_map(|c| [c, c]).collect() } else { h.to_string() };
        let byte = |i: usize| u8::from_str_radix(&full[i..i + 2], 16).ok();
        if let (Some(r), Some(g), Some(b)) = (byte(0), byte(2), byte(4)) {
            return format!("rgba({r},{g},{b},{})", alpha.number());
        }
    }
    format!("color-mix(in srgb, {color} {}, transparent)", alpha.percent())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_a_chained_modifier() {
        let p = parse_class("dark:hover:bg-blue-6");
        assert_eq!(p.modifiers, vec!["dark".to_string(), "hover".to_string()]);
        assert_eq!(p.utility, "bg");
    }

    #[test]
    fn disambiguates_gap_x_from_gap() {
        let p = parse_class("gap-x-4");
        assert_eq!(p.utility, "gap-x");
        assert_eq!(p.value.as_deref(), Some("4"));

        let plain = parse_class("gap-4");
        assert_eq!(plain.utility, "gap");
        assert_eq!(plain.value.as_deref(), Some("4"));
    }

    #[test]
    fn parses_a_leading_negative_sign() {
        let p = parse_class("-mt-4");
        assert_eq!(p.utility, "mt");
        assert_eq!(p.value.as_deref(), Some("4"));
        assert!(p.negative);
        assert!(!p.is_arbitrary);
        // The selector-facing original text keeps the "-" — must match the
        // literal className verbatim.
        assert_eq!(p.original, "-mt-4");
    }

    #[test]
    fn disambiguates_col_span_start_end_from_bare_col() {
        let span = parse_class("col-span-2");
        assert_eq!(span.utility, "col-span");
        assert_eq!(span.value.as_deref(), Some("2"));

        let start = parse_class("col-start-3");
        assert_eq!(start.utility, "col-start");

        let plain = parse_class("col-auto");
        assert_eq!(plain.utility, "col");
        assert_eq!(plain.value.as_deref(), Some("auto"));
    }

    #[test]
    fn parses_a_safe_arbitrary_value() {
        let p = parse_class("bg-[#6366f1]");
        assert_eq!(p.utility, "bg");
        assert_eq!(p.value.as_deref(), Some("#6366f1"));
        assert!(p.is_arbitrary);
    }

    #[test]
    fn converts_underscores_to_spaces_in_multi_part_arbitrary_values() {
        let p = parse_class("shadow-[0_4px_6px_red]");
        assert_eq!(p.utility, "shadow");
        assert_eq!(p.value.as_deref(), Some("0 4px 6px red"));
        assert!(p.is_arbitrary);
        // The selector-facing original text is untouched — underscores stay
        // literal there, matching what's actually in the className attribute.
        assert_eq!(p.original, "shadow-[0_4px_6px_red]");
    }

    #[test]
    fn rejects_an_unsafe_arbitrary_value_containing_a_brace() {
        let p = parse_class("bg-[{evil:1}]");
        // Falls through to an unresolvable standalone utility — the full
        // original text, not a usable utility/value pair.
        assert_eq!(p.value, None);
        assert!(!p.is_arbitrary);
    }

    #[test]
    fn parses_an_important_prefix_after_modifiers() {
        let p = parse_class("hover:!bg-blue-6");
        assert_eq!(p.modifiers, vec!["hover".to_string()]);
        assert_eq!(p.utility, "bg");
        assert_eq!(p.value.as_deref(), Some("blue-6"));
        assert!(p.important);
        // Original text is preserved verbatim (including "!") for selector reconstruction.
        assert_eq!(p.original, "hover:!bg-blue-6");
    }

    #[test]
    fn does_not_split_a_colon_nested_inside_a_modifier_bracket() {
        // The bracket of `has-[...]` can hold a colon ("has-[a:hover]").
        let p = parse_class("has-[a:hover]:bg-red-6");
        assert_eq!(p.modifiers, vec!["has-[a:hover]".to_string()]);
        assert_eq!(p.utility, "bg");
        assert_eq!(p.value.as_deref(), Some("red-6"));
    }

    #[test]
    fn still_splits_normally_when_multiple_real_modifiers_are_chained_with_a_bracket_modifier() {
        let p = parse_class("dark:has-[a:hover]:hover:bg-red-6");
        assert_eq!(
            p.modifiers,
            vec!["dark".to_string(), "has-[a:hover]".to_string(), "hover".to_string()],
        );
        assert_eq!(p.utility, "bg");
        assert_eq!(p.value.as_deref(), Some("red-6"));
    }

    #[test]
    fn parses_an_arbitrary_property_with_a_modifier_and_underscore_spaces() {
        let p = parse_class("hover:[mask:linear-gradient(to_right,red,blue)]");
        assert_eq!(p.modifiers, vec!["hover".to_string()]);
        assert_eq!(p.utility, ARBITRARY_PROPERTY_SENTINEL);
        assert_eq!(p.value.as_deref(), Some("mask:linear-gradient(to right,red,blue)"));
    }

    #[test]
    fn rejects_an_arbitrary_property_with_no_colon_or_an_empty_side() {
        // No colon at all — not a property:value pair, unresolvable.
        let no_colon = parse_class("[luminance]");
        assert_ne!(no_colon.utility, ARBITRARY_PROPERTY_SENTINEL);
        // Empty property or value on either side of the colon.
        let empty_prop = parse_class("[:luminance]");
        assert_ne!(empty_prop.utility, ARBITRARY_PROPERTY_SENTINEL);
        let empty_value = parse_class("[mask-type:]");
        assert_ne!(empty_value.utility, ARBITRARY_PROPERTY_SENTINEL);
    }

    #[test]
    fn rejects_an_arbitrary_property_whose_name_is_not_a_property() {
        // three.js's PropertyBinding, bundled and minified: new RegExp("[\\[\\]\\.:\\/]")
        // and "[^\\[\\]\\.:\\/]" reach the scanner as these two strings
        for token in [r"[\\[\\]\\.:\\/]", r"[^\\[\\]\\.:\\/]", "[1px:2px]", "[a b:c]", "[--:x]", "[-:x]"] {
            assert_ne!(parse_class(token).utility, ARBITRARY_PROPERTY_SENTINEL, "{token}");
        }
        // real ones still work: plain, vendor-prefixed, custom properties
        for (token, value) in [
            ("[mask-type:luminance]", "mask-type:luminance"),
            ("[-webkit-mask:none]", "-webkit-mask:none"),
            ("[--my_var:10px]", "--my_var:10px"),
            ("[--brand-2:#fff]", "--brand-2:#fff"),
            ("[MASK-TYPE:alpha]", "MASK-TYPE:alpha"),
        ] {
            let p = parse_class(token);
            assert_eq!(p.utility, ARBITRARY_PROPERTY_SENTINEL, "{token}");
            assert_eq!(p.value.as_deref(), Some(value));
        }
    }

    #[test]
    fn rejects_an_unsafe_arbitrary_property_value() {
        let p = parse_class("[mask-type:luminance;evil:1]");
        assert_ne!(p.utility, ARBITRARY_PROPERTY_SENTINEL);
    }

    #[test]
    fn normalizes_a_binary_minus_with_no_surrounding_whitespace() {
        assert_eq!(normalize_math_whitespace("calc(100%-10px)"), "calc(100% - 10px)");
        assert_eq!(normalize_math_whitespace("calc(100%+10px)"), "calc(100% + 10px)");
    }

    #[test]
    fn preserves_a_leading_unary_minus_instead_of_spacing_it_out() {
        assert_eq!(normalize_math_whitespace("calc(-10px+5%)"), "calc(-10px + 5%)");
    }

    #[test]
    fn treats_a_sign_right_after_a_closing_paren_as_binary() {
        assert_eq!(normalize_math_whitespace("calc((100%/2)-10px)"), "calc((100%/2) - 10px)");
    }

    #[test]
    fn handles_nested_parens_and_multiple_operators() {
        assert_eq!(
            normalize_math_whitespace("calc((100%/2)-10px+1rem)"),
            "calc((100%/2) - 10px + 1rem)",
        );
    }

    #[test]
    fn copies_var_calls_through_untouched_including_an_internal_hyphen() {
        // The "-" in "--sidebar-width" is not an operator.
        assert_eq!(
            normalize_math_whitespace("calc(var(--sidebar-width)-1rem)"),
            "calc(var(--sidebar-width) - 1rem)",
        );
    }

    #[test]
    fn keeps_a_hyphen_inside_a_word_such_as_an_env_name() {
        assert_eq!(normalize_math_whitespace("max(1rem,env(safe-area-inset-bottom))"), "max(1rem, env(safe-area-inset-bottom))");
        assert_eq!(normalize_math_whitespace("calc(100vh-env(safe-area-inset-top)-2px)"), "calc(100vh - env(safe-area-inset-top) - 2px)");
        assert_eq!(normalize_math_whitespace("calc(env(keyboard-inset-height,0px)+1rem)"), "calc(env(keyboard-inset-height, 0px) + 1rem)");
        // a number's unit is no word: still a minus
        assert_eq!(normalize_math_whitespace("calc(1rem-2px)"), "calc(1rem - 2px)");
        assert_eq!(parse_class("pb-[max(1rem,env(safe-area-inset-bottom))]").value.as_deref(), Some("max(1rem, env(safe-area-inset-bottom))"));
    }

    #[test]
    fn end_to_end_via_parse_class_min_max_and_clamp_all_normalize_too() {
        assert_eq!(parse_class("w-[calc(100%-10px)]").value.as_deref(), Some("calc(100% - 10px)"));
        assert_eq!(parse_class("w-[min(100%-10px,20rem)]").value.as_deref(), Some("min(100% - 10px, 20rem)"));
        assert_eq!(parse_class("w-[max(100%-10px,20rem)]").value.as_deref(), Some("max(100% - 10px, 20rem)"));
        assert_eq!(
            parse_class("w-[clamp(10px,100%-10px,20rem)]").value.as_deref(),
            Some("clamp(10px, 100% - 10px, 20rem)"),
        );
    }
}
