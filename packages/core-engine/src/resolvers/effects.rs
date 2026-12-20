use super::color::{color_value, is_color, split_opacity};
use super::{decl, resolve_percent, Declaration};
use crate::parser::{arbitrary_modifier, Alpha, ParsedClass};
use crate::theme::ThemeConfig;

// Tailwind's box-shadow scale, exactly (offsets, blur, spread, `rgb(0 0 0 / X)`, and
// `shadow-none`'s "0 0 #0000"). Two layers per size: a tight darker one and a soft wider one ("sm"
// has one). `shadow-none` is not the `none` keyword, so a transition to it animates instead of
// jumping.
/// Every layer's color is `var(--kb-shadow-color, {size default})`, so a `shadow-{color}` class
/// (which only sets the variable; see `shadow_color_declarations`) recolors whichever size is
/// there, as in Tailwind. Alone, `shadow-lg` keeps its default color. `"none"` has no color, so no
/// `var()`. A `transition-*` utility: the property list plus Tailwind v4's defaults, 150ms and
/// `cubic-bezier(0.4, 0, 0.2, 1)`, so `transition-colors` animates without a `duration-*`. The
/// defaults are read through `--kb-duration`/`--kb-ease`, which `duration-*`/`ease-*` set, so those
/// win in any stylesheet order (Tailwind's `--tw-duration`/`--tw-ease`).
fn transition(properties: &str) -> Vec<Declaration> {
    vec![
        decl("transition-property", properties),
        decl("transition-timing-function", "var(--kb-ease, cubic-bezier(0.4, 0, 0.2, 1))"),
        decl("transition-duration", "var(--kb-duration, 150ms)"),
    ]
}

/// Tailwind v4's single composed `box-shadow`: every shadow utility (`inset-shadow-*`,
/// `inset-ring-*`, `ring-offset-*`, `ring-*`, `shadow-*`) sets only its own layer variable, and the
/// ones that should draw write this same value. So `shadow-lg ring-2 inset-shadow-sm` on one
/// element shows all three, in any rule order. An unset layer falls back to an invisible `0 0
/// #0000`.
pub(super) const BOX_SHADOW_COMPOSE: &str = "var(--kb-inset-shadow, 0 0 #0000), var(--kb-inset-ring-shadow, 0 0 #0000), var(--kb-ring-offset-shadow, 0 0 #0000), var(--kb-ring-shadow, 0 0 #0000), var(--kb-shadow, 0 0 #0000)";

/// The inner-ring layer at a given width, colored by `--kb-inset-ring-color`
/// (default `currentColor`, like rings).
fn inset_ring_shadow(width: &str) -> String {
    format!("inset 0 0 0 {width} var(--kb-inset-ring-color, currentColor)")
}

/// One layer of `BOX_SHADOW_COMPOSE`: set the variable, emit the composition.
fn shadow_layer(variable: &str, value: &str) -> Vec<Declaration> {
    vec![decl(variable, value), decl("box-shadow", BOX_SHADOW_COMPOSE)]
}

/// A shadow layer's default color, black at the scale's own alpha, or at the
/// alpha of an opacity modifier: `shadow-xl/20` is the xl shadow at 20%
/// (Tailwind v4). A color class still replaces it, through `variable`.
pub(super) fn shadow_color(variable: &str, default_alpha: &str, alpha: Option<&Alpha>) -> String {
    let a = alpha.map_or_else(|| default_alpha.to_string(), Alpha::number);
    format!("var({variable}, rgb(0 0 0 / {a}))")
}

/// Tailwind v4's `--inset-shadow-*` scale, recolorable through
/// `--kb-inset-shadow-color` (`inset-shadow-blue-6`).
fn inset_shadow_value(key: &str, alpha: Option<&Alpha>) -> Option<String> {
    let c = shadow_color("--kb-inset-shadow-color", "0.05", alpha);
    Some(match key {
        "2xs" => format!("inset 0 1px {c}"),
        "xs" => format!("inset 0 1px 1px {c}"),
        "sm" => format!("inset 0 2px 4px {c}"),
        "none" => "0 0 #0000".to_string(),
        _ => return None,
    })
}

fn shadow_value(key: &str, alpha: Option<&Alpha>) -> Option<String> {
    let var = &shadow_color("--kb-shadow-color", "0.1", alpha);
    let var_light = &shadow_color("--kb-shadow-color", "0.05", alpha);
    let var_heavy = &shadow_color("--kb-shadow-color", "0.25", alpha);
    Some(match key {
        // Tailwind v4.3's shadow scale. v4 renamed v3's `shadow-sm` to
        // `xs`, and its `sm` is the two-layer shadow bare `shadow` also is.
        "2xs" => format!("0 1px {var_light}"),
        "xs" => format!("0 1px 2px 0 {var_light}"),
        "sm" => format!("0 1px 3px 0 {var}, 0 1px 2px -1px {var}"),
        "DEFAULT" => format!("0 1px 3px 0 {var}, 0 1px 2px -1px {var}"),
        "md" => format!("0 4px 6px -1px {var}, 0 2px 4px -2px {var}"),
        "lg" => format!("0 10px 15px -3px {var}, 0 4px 6px -4px {var}"),
        "xl" => format!("0 20px 25px -5px {var}, 0 8px 10px -6px {var}"),
        "2xl" => format!("0 25px 50px -12px {var_heavy}"),
        "inner" => format!("inset 0 2px 4px 0 {var_light}"),
        "none" => "0 0 #0000".to_string(),
        _ => return None,
    })
}

/// `shadow-{color}`: sets only `--kb-shadow-color` (see `shadow_value`). A size name is checked
/// first, then a color. Named theme colors only: the "shadow" arm in `resolve` handles every
/// arbitrary `shadow-[...]` (a color, `color::is_color`, sets the same variable; anything else is a
/// whole `box-shadow`).
fn shadow_color_declarations(theme: &ThemeConfig, parsed: &ParsedClass) -> Option<Vec<Declaration>> {
    // color_value adds the opacity (`shadow-blue-6/50`). Never reached with an arbitrary value.
    let color = color_value(theme, parsed)?;
    Some(vec![decl("--kb-shadow-color", &color)])
}

/// React Native has no CSS box-shadow: iOS has four keys (`shadowColor`, `shadowOffset`,
/// `shadowOpacity`, `shadowRadius`) and Android one `elevation` number. This maps each size to
/// both, so one `shadow-lg` gives a shadow on both platforms. No "inner": neither can draw an inset
/// shadow.
struct NativeShadow {
    offset_y: f64,
    radius: f64,
    opacity: f64,
    elevation: f64,
}

fn native_shadow_value(key: &str) -> Option<NativeShadow> {
    Some(match key {
        // Tailwind v4.3's scale (see `shadow_value`): `sm` is now the
        // default shadow, v3's `sm` is `xs`.
        "2xs" => NativeShadow { offset_y: 1.0, radius: 0.0, opacity: 0.05, elevation: 1.0 },
        "xs" => NativeShadow { offset_y: 1.0, radius: 2.0, opacity: 0.05, elevation: 1.0 },
        "sm" => NativeShadow { offset_y: 1.0, radius: 3.0, opacity: 0.1, elevation: 2.0 },
        "DEFAULT" => NativeShadow { offset_y: 1.0, radius: 3.0, opacity: 0.1, elevation: 2.0 },
        "md" => NativeShadow { offset_y: 4.0, radius: 6.0, opacity: 0.1, elevation: 4.0 },
        "lg" => NativeShadow { offset_y: 10.0, radius: 15.0, opacity: 0.1, elevation: 8.0 },
        "xl" => NativeShadow { offset_y: 20.0, radius: 25.0, opacity: 0.1, elevation: 12.0 },
        "2xl" => NativeShadow { offset_y: 25.0, radius: 50.0, opacity: 0.25, elevation: 16.0 },
        "none" => NativeShadow { offset_y: 0.0, radius: 0.0, opacity: 0.0, elevation: 0.0 },
        _ => return None,
    })
}

/// The native version of the "shadow" arm in `resolve`, called from `resolve_utility_native`. Gives
/// flat declarations, including `shadow-offset-x`/`shadow-offset-y`, which resolve_style.rs merges
/// into `shadowOffset: {width, height}`. Arbitrary `shadow-[...]` isn't supported: a CSS box-shadow
/// string doesn't map onto these keys.
pub(super) fn native_shadow_declarations(parsed: &ParsedClass) -> Option<Vec<Declaration>> {
    if parsed.utility != "shadow" || parsed.is_arbitrary {
        return None;
    }
    let key = parsed.value.as_deref().unwrap_or("DEFAULT");
    let s = native_shadow_value(key)?;
    Some(vec![
        decl("shadow-color", "#000000"),
        decl("shadow-offset-x", "0"),
        decl("shadow-offset-y", &s.offset_y.to_string()),
        decl("shadow-opacity", &s.opacity.to_string()),
        decl("shadow-radius", &s.radius.to_string()),
        decl("elevation", &s.elevation.to_string()),
    ])
}

/// Named `text-shadow-*` sizes: Tailwind v4.3's `--text-shadow-*` scale (2xs-lg, several layers
/// from sm up). Bare `text-shadow` (no size) isn't a Tailwind class; Kbach keeps it as an extra.
fn text_shadow_value(key: &str, alpha: Option<&Alpha>) -> Option<String> {
    // Every layer reads --kb-text-shadow-color (Tailwind v4), so `text-shadow-lg
    // text-shadow-blue-6` is a blue lg shadow. An opacity modifier (`text-shadow-lg/30`) sets the
    // default color's alpha.
    let c = |default: &str| shadow_color("--kb-text-shadow-color", default, alpha);
    let (a, b) = (c("0.075"), c("0.1"));
    Some(match key {
        "2xs" => format!("0px 1px 0px {}", c("0.15")),
        "xs" => format!("0px 1px 1px {}", c("0.2")),
        "sm" => format!("0px 1px 0px {a}, 0px 1px 1px {a}, 0px 2px 2px {a}"),
        "md" => format!("0px 1px 1px {b}, 0px 1px 2px {b}, 0px 2px 4px {b}"),
        "lg" => format!("0px 1px 2px {b}, 0px 3px 2px {b}, 0px 4px 8px {b}"),
        "DEFAULT" => format!("0 1px 2px {}", c("0.2")),
        "none" => "none".to_string(),
        _ => return None,
    })
}

/// Bare `text-shadow`, for `color::resolve_text`, since it parses as utility="text".
pub(super) fn text_shadow_default() -> String {
    text_shadow_value("DEFAULT", None).expect("\"DEFAULT\" is a real text_shadow_value key")
}

/// "text-shadow-": a size name first; anything else (a color or arbitrary) is the shadow's color.
fn text_shadow_dash_value(theme: &ThemeConfig, parsed: &ParsedClass) -> Option<Vec<Declaration>> {
    let value = parsed.value.as_deref()?;
    if !parsed.is_arbitrary {
        // `text-shadow-lg`, `text-shadow-lg/30`
        let (key, alpha) = split_opacity(value);
        if let Some(v) = text_shadow_value(key, alpha.as_ref()) {
            return Some(vec![decl("text-shadow", &v)]);
        }
        // `text-shadow-<color>` / `text-shadow-initial` only set the color
        // the sizes read (Tailwind v4); on their own they draw nothing.
        if value == "initial" {
            return Some(vec![decl("--kb-text-shadow-color", "initial")]);
        }
        return color_value(theme, parsed).map(|c| vec![decl("--kb-text-shadow-color", &c)]);
    }
    // `text-shadow-[#333]`, `text-shadow-(color:--c)`: the color, like a
    // named one. Anything else is a whole text-shadow.
    if is_color(parsed, value) {
        return Some(vec![decl("--kb-text-shadow-color", value)]);
    }
    Some(vec![decl("text-shadow", value)])
}

const BLEND_MODES: &[&str] = &[
    "normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light",
    "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity", "plus-lighter", "plus-darker",
];

fn blend_mode_value(key: &str) -> Option<&'static str> {
    BLEND_MODES.iter().find(|&&m| m == key).copied()
}

/// The `animation` shorthand for `spin`, `ping`, `pulse` and `bounce`, with Tailwind's timings.
/// Their `@keyframes` come from `keyframes_for`.
fn animation_value(key: &str) -> Option<&'static str> {
    Some(match key {
        "spin" => "kb-spin 1s linear infinite",
        "ping" => "kb-ping 1s cubic-bezier(0, 0, 0.2, 1) infinite",
        "pulse" => "kb-pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "bounce" => "kb-bounce 1s infinite",
        "none" => "none",
        _ => return None,
    })
}

/// The `@keyframes` name and body for `animate-*`. Prefixed `kb-` so they can't collide with an
/// app's own keyframes. `None` for `animate-none` and unknown names.
pub(super) fn keyframes_for(key: &str) -> Option<(&'static str, &'static str)> {
    Some(match key {
        "spin" => ("kb-spin", "from { transform: rotate(0deg) } to { transform: rotate(360deg) }"),
        "ping" => ("kb-ping", "75%, 100% { transform: scale(2); opacity: 0 }"),
        "pulse" => ("kb-pulse", "50% { opacity: 0.5 }"),
        "bounce" => (
            "kb-bounce",
            "0%, 100% { transform: translateY(-25%); animation-timing-function: cubic-bezier(0.8,0,1,1) } 50% { transform: none; animation-timing-function: cubic-bezier(0,0,0.2,1) }",
        ),
        _ => return None,
    })
}

/// An `animation` value with each built-in name (`spin`, `ping`, `pulse`, `bounce`) swapped for its
/// `kb-` keyframes, unless the theme defines keyframes of that name. So
/// `animate-[spin_3s_linear_infinite]` and a config animation like `'spin-slow': 'spin 3s linear
/// infinite'` (Tailwind's own example) run Kbach's spin.
fn link_builtin_keyframes(value: &str, theme: &ThemeConfig) -> String {
    let mut out = String::with_capacity(value.len());
    let mut word = String::new();
    let flush = |word: &mut String, out: &mut String| {
        match keyframes_for(word) {
            Some((kb_name, _)) if !theme.keyframes.contains_key(word.as_str()) => out.push_str(kb_name),
            _ => out.push_str(word),
        }
        word.clear();
    };
    // words are split at spaces and commas, which are kept as written
    for c in value.chars() {
        if c == ' ' || c == ',' {
            flush(&mut word, &mut out);
            out.push(c);
        } else {
            word.push(c);
        }
    }
    flush(&mut word, &mut out);
    out
}

/// A name a `@keyframes` block can have as written (a CSS identifier):
/// letters, digits, `-` and `_`, not starting with a digit.
fn is_keyframes_name(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with(|c: char| c.is_ascii_digit())
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// Every `@keyframes` block an `animation` value names, each once and in order: the theme's own
/// (`extend.keyframes`, under their own names) and the built-in `kb-*` ones.
pub(super) fn keyframes_in(value: &str, theme: &ThemeConfig) -> Vec<(String, String)> {
    let mut out: Vec<(String, String)> = Vec::new();
    for word in value.split([' ', ',']) {
        let found = match theme.keyframes.get(word) {
            Some(body) if is_keyframes_name(word) => Some((word.to_string(), body.clone())),
            Some(_) => None,
            None => word.strip_prefix("kb-").and_then(keyframes_for).map(|(name, body)| (name.to_string(), body.to_string())),
        };
        if let Some(block) = found {
            if !out.iter().any(|(name, _)| *name == block.0) {
                out.push(block);
            }
        }
    }
    out
}

fn ease_value(key: &str) -> Option<&'static str> {
    Some(match key {
        "linear" => "linear",
        "in" => "cubic-bezier(0.4, 0, 1, 1)",
        "out" => "cubic-bezier(0, 0, 0.2, 1)",
        "in-out" => "cubic-bezier(0.4, 0, 0.2, 1)",
        _ => return None,
    })
}

pub fn resolve(parsed: &ParsedClass, theme: &ThemeConfig) -> Option<Vec<Declaration>> {
    match parsed.utility.as_str() {
        "shadow" if parsed.value.is_none() => shadow_value("DEFAULT", None).map(|v| shadow_layer("--kb-shadow", &v)),
        "shadow" => {
            let value = parsed.value.as_deref()?;
            if parsed.is_arbitrary {
                // `shadow-[#333]`, `shadow-[color:red]`, `shadow-(color:--c)` color the shadow,
                // like a named `shadow-<color>`.
                if is_color(parsed, value) {
                    return Some(vec![decl("--kb-shadow-color", value)]);
                }
                return Some(shadow_layer("--kb-shadow", value));
            }
            if value == "initial" {
                return Some(vec![decl("--kb-shadow-color", "initial")]);
            }
            // "shadow-*": a size name is a shadow, anything else a `shadow-{color}` (see
            // `shadow_color_declarations`). `shadow-xl/20`: the size with its default color at 20%
            // (Tailwind v4).
            let (key, alpha) = split_opacity(value);
            shadow_value(key, alpha.as_ref())
                .map(|v| shadow_layer("--kb-shadow", &v))
                .or_else(|| shadow_color_declarations(theme, parsed))
        }
        // Inner shadows and inner rings (Tailwind v4), the first two layers of BOX_SHADOW_COMPOSE.
        // Web only: native only calls `native_shadow_declarations`.
        "inset-shadow" => {
            let value = parsed.value.as_deref()?;
            if parsed.is_arbitrary {
                if is_color(parsed, value) {
                    return Some(vec![decl("--kb-inset-shadow-color", value)]);
                }
                return Some(shadow_layer("--kb-inset-shadow", value));
            }
            if value == "initial" {
                return Some(vec![decl("--kb-inset-shadow-color", "initial")]);
            }
            let (key, alpha) = split_opacity(value);
            inset_shadow_value(key, alpha.as_ref())
                .map(|v| shadow_layer("--kb-inset-shadow", &v))
                .or_else(|| color_value(theme, parsed).map(|c| vec![decl("--kb-inset-shadow-color", &c)]))
        }
        // Bare `inset-ring` parses as utility "inset" + value "ring"; layout.rs's inset arm passes
        // it on to here.
        "inset" if !parsed.is_arbitrary && parsed.value.as_deref() == Some("ring") => {
            Some(shadow_layer("--kb-inset-ring-shadow", &inset_ring_shadow("1px")))
        }
        "inset-ring" => {
            let value = parsed.value.as_deref()?;
            if !parsed.is_arbitrary {
                if let Some(w) = super::border::whole_px(value) {
                    return Some(shadow_layer("--kb-inset-ring-shadow", &inset_ring_shadow(&w)));
                }
            }
            color_value(theme, parsed).map(|c| vec![decl("--kb-inset-ring-color", &c)])
        }
        "text-shadow" => text_shadow_dash_value(theme, parsed),
        "mix-blend" => {
            let value = parsed.value.as_deref()?;
            blend_mode_value(value).map(|v| vec![decl("mix-blend-mode", v)])
        }
        "bg-blend" => {
            let value = parsed.value.as_deref()?;
            blend_mode_value(value).map(|v| vec![decl("background-blend-mode", v)])
        }
        "animate" => {
            let value = parsed.value.as_deref()?;
            if parsed.is_arbitrary {
                return Some(vec![decl("animation", &link_builtin_keyframes(value, theme))]);
            }
            // a config animation (`extend.animation`) wins over a built-in of the same name
            if let Some(custom) = theme.animation.get(value) {
                return Some(vec![decl("animation", &link_builtin_keyframes(custom, theme))]);
            }
            animation_value(value).map(|v| vec![decl("animation", v)])
        }
        "opacity" => resolve_percent(parsed).map(|v| vec![decl("opacity", &v)]),
        // Bare `transition`: Tailwind v4.3's property list (visual properties, not width or height;
        // use `transition-all` for those). Gradient stops use this engine's --kb-gradient-* names.
        "transition" if parsed.value.is_none() => Some(transition(
            "color, background-color, border-color, outline-color, text-decoration-color, fill, stroke, --kb-gradient-from, --kb-gradient-via, --kb-gradient-to, opacity, box-shadow, transform, translate, scale, rotate, filter, -webkit-backdrop-filter, backdrop-filter, display, content-visibility, overlay, pointer-events",
        )),
        "transition-all" => Some(transition("all")),
        // Tailwind's named transition properties. "transition-" isn't a prefix, so these are whole
        // names.
        "transition-colors" => Some(transition(
            "color, background-color, border-color, outline-color, text-decoration-color, fill, stroke, --kb-gradient-from, --kb-gradient-via, --kb-gradient-to",
        )),
        // `transition-[width]`, `transition-[opacity,transform]`: any property list. "transition-"
        // isn't a prefix, so the bracket never went through the parser's safety check; only
        // property-name characters pass.
        u if u.starts_with("transition-[") && u.ends_with(']') => {
            let list = &u["transition-[".len()..u.len() - 1];
            let safe = !list.is_empty() && list.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b',' | b'_'));
            safe.then(|| transition(&list.replace('_', " ").replace(',', ", ")))
        }
        // `transition-(--props)`: the property list from a variable.
        u if u.starts_with("transition-(") => arbitrary_modifier(&u["transition-".len()..]).map(|v| transition(&v)),
        "transition-opacity" => Some(transition("opacity")),
        "transition-shadow" => Some(transition("box-shadow")),
        "transition-transform" => Some(transition("transform")),
        // A whole name, since "transition-" isn't a prefix. Usually with `motion-reduce:`.
        "transition-none" => Some(vec![decl("transition-property", "none")]),
        // transition-behavior, a different property despite the name.
        "transition-normal" => Some(vec![decl("transition-behavior", "normal")]),
        "transition-discrete" => Some(vec![decl("transition-behavior", "allow-discrete")]),
        // `duration-*` and `ease-*` also set `--kb-duration`/`--kb-ease`, which every
        // `transition-*` reads (see `transition()`), so the order of the two classes doesn't
        // matter. Only a number of milliseconds (`duration-150`) or an arbitrary value.
        // `duration-initial`: back to the transition's default duration (`--kb-duration: initial`
        // makes every `transition-*` use its own fallback).
        "duration" if !parsed.is_arbitrary && parsed.value.as_deref() == Some("initial") => {
            Some(vec![decl("--kb-duration", "initial")])
        }
        "duration" => {
            let value = parsed.value.as_deref()?;
            if !parsed.is_arbitrary && !crate::resolvers::layout::is_whole_number(value) {
                return None;
            }
            let ms = if parsed.is_arbitrary { value.to_string() } else { format!("{value}ms") };
            Some(vec![decl("--kb-duration", &ms), decl("transition-duration", &ms)])
        }
        "delay" => {
            let value = parsed.value.as_deref()?;
            if parsed.is_arbitrary {
                return Some(vec![decl("transition-delay", value)]);
            }
            if !crate::resolvers::layout::is_whole_number(value) {
                return None;
            }
            Some(vec![decl("transition-delay", &format!("{value}ms"))])
        }
        // `ease-initial`: drop back to the transition's default easing.
        "ease" if !parsed.is_arbitrary && parsed.value.as_deref() == Some("initial") => {
            Some(vec![decl("--kb-ease", "initial")])
        }
        "ease" => {
            let value = parsed.value.as_deref()?;
            let timing = if parsed.is_arbitrary { value } else { ease_value(value)? };
            Some(vec![decl("--kb-ease", timing), decl("transition-timing-function", timing)])
        }
        "cursor" => parsed.value.as_deref().map(|v| vec![decl("cursor", v)]),
        "select-none" => Some(vec![decl("user-select", "none")]),
        "select-text" => Some(vec![decl("user-select", "text")]),
        "select-all" => Some(vec![decl("user-select", "all")]),
        "pointer-events-none" => Some(vec![decl("pointer-events", "none")]),
        "pointer-events-auto" => Some(vec![decl("pointer-events", "auto")]),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parser::parse_class;

    #[test]
    fn shadows_rings_and_inset_layers_share_one_composed_box_shadow() {
        let t = ThemeConfig::default();
        // every drawing layer emits the identical composition, so any
        // combination on one element shows every layer, in any order
        for class in ["shadow-lg", "inset-shadow-sm", "inset-ring-2", "inset-ring"] {
            let decls = resolve(&parse_class(class), &t).unwrap();
            assert!(decls.contains(&decl("box-shadow", BOX_SHADOW_COMPOSE)), "{class}");
        }
        assert_eq!(
            resolve(&parse_class("inset-shadow-sm"), &t),
            Some(shadow_layer("--kb-inset-shadow", "inset 0 2px 4px var(--kb-inset-shadow-color, rgb(0 0 0 / 0.05))")),
        );
        assert_eq!(
            resolve(&parse_class("inset-ring-2"), &t),
            Some(shadow_layer("--kb-inset-ring-shadow", "inset 0 0 0 2px var(--kb-inset-ring-color, currentColor)")),
        );
        assert_eq!(
            resolve(&parse_class("inset-ring"), &t),
            Some(shadow_layer("--kb-inset-ring-shadow", "inset 0 0 0 1px var(--kb-inset-ring-color, currentColor)")),
        );
        assert_eq!(resolve(&parse_class("shadow-initial"), &t), Some(vec![decl("--kb-shadow-color", "initial")]));
        assert_eq!(resolve(&parse_class("inset-shadow-none"), &t), Some(shadow_layer("--kb-inset-shadow", "0 0 #0000")));
    }

    #[test]
    fn resolves_the_full_named_shadow_scale() {
        let t = ThemeConfig::default();
        for key in ["sm", "md", "lg", "xl", "2xl", "inner", "none"] {
            let class = format!("shadow-{key}");
            assert_eq!(
                resolve(&parse_class(&class), &t),
                Some(shadow_layer("--kb-shadow", &shadow_value(key, None).unwrap())),
                "shadow-{key} should resolve",
            );
        }
    }

    #[test]
    fn bare_shadow_box_shadow_value_composes_with_a_shadow_color_via_a_css_variable() {
        // shadow-lg's box-shadow reads --kb-shadow-color with its own color as the fallback, so
        // shadow-red-500 on the same element recolors it.
        let lg = shadow_value("lg", None).unwrap();
        assert!(lg.contains("var(--kb-shadow-color, rgb(0 0 0 / 0.1))"), "got: {lg}");
    }

    #[test]
    fn resolves_shadow_color_from_the_theme() {
        let mut t = ThemeConfig::default();
        t.colors.insert("red-5".to_string(), crate::theme::ColorValue::Plain("#ef4444".to_string()));
        assert_eq!(resolve(&parse_class("shadow-red-5"), &t), Some(vec![decl("--kb-shadow-color", "#ef4444")]));
        assert_eq!(resolve(&parse_class("shadow-not-a-color"), &t), None);
        // An arbitrary color is a color too (it used to be written into
        // `box-shadow` as if it were a whole shadow); a whole shadow still is one.
        assert_eq!(resolve(&parse_class("shadow-[#112233]"), &t), Some(vec![decl("--kb-shadow-color", "#112233")]));
        assert_eq!(
            resolve(&parse_class("shadow-[0_1px_2px_#112233]"), &t),
            Some(shadow_layer("--kb-shadow", "0 1px 2px #112233")),
        );
    }

    #[test]
    fn resolves_inline_slash_opacity_on_shadow_color() {
        let mut t = ThemeConfig::default();
        t.colors.insert("red-5".to_string(), crate::theme::ColorValue::Plain("#ef4444".to_string()));
        assert_eq!(
            resolve(&parse_class("shadow-red-5/50"), &t),
            Some(vec![decl("--kb-shadow-color", "rgba(239,68,68,0.5)")]),
        );
    }

    #[test]
    fn native_shadow_resolves_every_named_tier_except_inner() {
        for key in ["sm", "md", "lg", "xl", "2xl", "none"] {
            let class = format!("shadow-{key}");
            assert!(
                native_shadow_declarations(&parse_class(&class)).is_some(),
                "shadow-{key} should resolve on native",
            );
        }
    }

    #[test]
    fn native_shadow_does_not_resolve_shadow_inner() {
        // Neither platform can draw an inset shadow.
        assert_eq!(native_shadow_declarations(&parse_class("shadow-inner")), None);
    }

    #[test]
    fn native_shadow_none_zeroes_out_every_property() {
        let decls = native_shadow_declarations(&parse_class("shadow-none")).unwrap();
        assert_eq!(decls, vec![
            decl("shadow-color", "#000000"),
            decl("shadow-offset-x", "0"),
            decl("shadow-offset-y", "0"),
            decl("shadow-opacity", "0"),
            decl("shadow-radius", "0"),
            decl("elevation", "0"),
        ]);
    }

    #[test]
    fn resolves_opacity_percentage_to_decimal() {
        let t = ThemeConfig::default();
        assert_eq!(resolve(&parse_class("opacity-50"), &t), Some(vec![decl("opacity", "0.5")]));
    }

    #[test]
    fn resolves_named_transition_property_scale() {
        let t = ThemeConfig::default();
        assert!(resolve(&parse_class("transition-colors"), &t).unwrap()[0].value.contains("background-color"));
        assert_eq!(resolve(&parse_class("transition-opacity"), &t), Some(transition("opacity")));
        assert_eq!(resolve(&parse_class("transition-shadow"), &t), Some(transition("box-shadow")));
        assert_eq!(resolve(&parse_class("transition-transform"), &t), Some(transition("transform")));
        assert_eq!(resolve(&parse_class("transition-all"), &t), Some(transition("all")));
    }

    #[test]
    fn resolves_transition_behavior() {
        let t = ThemeConfig::default();
        assert_eq!(resolve(&parse_class("transition-normal"), &t), Some(vec![decl("transition-behavior", "normal")]));
        assert_eq!(
            resolve(&parse_class("transition-discrete"), &t),
            Some(vec![decl("transition-behavior", "allow-discrete")]),
        );
    }

    #[test]
    fn resolves_arbitrary_ease_and_animate_values() {
        let t = ThemeConfig::default();
        assert_eq!(
            resolve(&parse_class("ease-[cubic-bezier(0.1,0.2,0.3,0.4)]"), &t),
            Some(vec![decl("--kb-ease", "cubic-bezier(0.1,0.2,0.3,0.4)"), decl("transition-timing-function", "cubic-bezier(0.1,0.2,0.3,0.4)")]),
        );
        assert_eq!(
            resolve(&parse_class("animate-[wiggle_1s_ease-in-out_infinite]"), &t),
            Some(vec![decl("animation", "wiggle 1s ease-in-out infinite")]),
        );
        // animate-(<custom-property>) is shorthand for animate-[var(<custom-property>)]
        assert_eq!(
            resolve(&parse_class("animate-(--my-animation)"), &t),
            Some(vec![decl("animation", "var(--my-animation)")]),
        );
    }

    #[test]
    fn resolves_duration_with_auto_appended_ms() {
        let t = ThemeConfig::default();
        assert_eq!(
            resolve(&parse_class("duration-300"), &t),
            Some(vec![decl("--kb-duration", "300ms"), decl("transition-duration", "300ms")]),
        );
    }

    #[test]
    fn arbitrary_duration_is_passed_through_without_double_unit() {
        let t = ThemeConfig::default();
        assert_eq!(
            resolve(&parse_class("duration-[0.3s]"), &t),
            Some(vec![decl("--kb-duration", "0.3s"), decl("transition-duration", "0.3s")]),
        );
    }

    #[test]
    fn every_transition_utility_gets_tailwinds_default_timing_unless_overridden() {
        // Every transition-* has a duration and easing, so it animates alone.
        let t = ThemeConfig::default();
        for class in ["transition", "transition-all", "transition-colors", "transition-opacity", "transition-shadow", "transition-transform"] {
            let decls = resolve(&parse_class(class), &t).unwrap();
            assert!(decls.contains(&decl("transition-duration", "var(--kb-duration, 150ms)")), "{class}");
            assert!(decls.contains(&decl("transition-timing-function", "var(--kb-ease, cubic-bezier(0.4, 0, 0.2, 1))")), "{class}");
        }
        // transition-none stays a pure reset
        assert_eq!(resolve(&parse_class("transition-none"), &t), Some(vec![decl("transition-property", "none")]));
        // ease-* sets the variable the defaults read
        assert_eq!(
            resolve(&parse_class("ease-in-out"), &t),
            Some(vec![decl("--kb-ease", "cubic-bezier(0.4, 0, 0.2, 1)"), decl("transition-timing-function", "cubic-bezier(0.4, 0, 0.2, 1)")]),
        );
    }

    #[test]
    fn resolves_tailwind_v4_extra_small_shadows() {
        let t = ThemeConfig::default();
        assert_eq!(
            resolve(&parse_class("shadow-2xs"), &t).unwrap()[0].value,
            "0 1px var(--kb-shadow-color, rgb(0 0 0 / 0.05))",
        );
        assert!(resolve(&parse_class("shadow-xs"), &t).is_some());
    }

    #[test]
    fn resolves_cursor_and_select_utilities() {
        let t = ThemeConfig::default();
        assert_eq!(resolve(&parse_class("cursor-pointer"), &t), Some(vec![decl("cursor", "pointer")]));
        assert_eq!(resolve(&parse_class("select-none"), &t), Some(vec![decl("user-select", "none")]));
    }

    fn theme_with_color() -> ThemeConfig {
        let mut colors = std::collections::HashMap::new();
        colors.insert("blue-6".to_string(), crate::theme::ColorValue::Plain("#2563eb".to_string()));
        ThemeConfig { colors, ..Default::default() }
    }

    #[test]
    fn resolves_text_shadow_named_size_color_and_arbitrary() {
        let t = theme_with_color();
        assert_eq!(resolve(&parse_class("text-shadow-sm"), &t), Some(vec![decl("text-shadow", &text_shadow_value("sm", None).unwrap())]));
        assert_eq!(resolve(&parse_class("text-shadow-none"), &t), Some(vec![decl("text-shadow", "none")]));
        // Tailwind v4: a color only sets the variable the sizes read
        assert_eq!(resolve(&parse_class("text-shadow-blue-6"), &t), Some(vec![decl("--kb-text-shadow-color", "#2563eb")]));
        assert_eq!(resolve(&parse_class("text-shadow-initial"), &t), Some(vec![decl("--kb-text-shadow-color", "initial")]));
        assert_eq!(resolve(&parse_class("text-shadow-[0_0_2px_red]"), &t), Some(vec![decl("text-shadow", "0 0 2px red")]));
    }

    #[test]
    fn resolves_mix_blend_and_background_blend_modes() {
        let t = ThemeConfig::default();
        assert_eq!(resolve(&parse_class("mix-blend-multiply"), &t), Some(vec![decl("mix-blend-mode", "multiply")]));
        assert_eq!(resolve(&parse_class("bg-blend-screen"), &t), Some(vec![decl("background-blend-mode", "screen")]));
        assert_eq!(resolve(&parse_class("mix-blend-not-a-mode"), &t), None);
    }

    #[test]
    fn resolves_animation_utilities_and_their_keyframes() {
        let t = ThemeConfig::default();
        assert_eq!(resolve(&parse_class("animate-spin"), &t), Some(vec![decl("animation", "kb-spin 1s linear infinite")]));
        assert_eq!(resolve(&parse_class("animate-none"), &t), Some(vec![decl("animation", "none")]));
        assert_eq!(resolve(&parse_class("animate-not-a-name"), &t), None);

        assert_eq!(keyframes_for("spin"), Some(("kb-spin", "from { transform: rotate(0deg) } to { transform: rotate(360deg) }")));
        assert_eq!(keyframes_for("ping"), Some(("kb-ping", "75%, 100% { transform: scale(2); opacity: 0 }")));
        assert_eq!(keyframes_for("pulse"), Some(("kb-pulse", "50% { opacity: 0.5 }")));
        assert!(keyframes_for("bounce").is_some());
        assert_eq!(keyframes_for("none"), None);
    }

    #[test]
    fn resolves_config_animations_and_finds_their_keyframes() {
        let mut t = ThemeConfig::default();
        t.keyframes.insert("wiggle".into(), "50% { transform: rotate(3deg) }".into());
        t.keyframes.insert("spin".into(), "to { transform: rotate(-1turn) }".into());
        t.keyframes.insert("bad name".into(), "to { opacity: 0 }".into());
        t.animation.insert("wiggle".into(), "wiggle 1s ease-in-out infinite".into());
        t.animation.insert("pulse".into(), "wiggle 2s".into());
        t.animation.insert("both".into(), "wiggle 1s, kb-ping 1s".into());

        assert_eq!(resolve(&parse_class("animate-wiggle"), &t), Some(vec![decl("animation", "wiggle 1s ease-in-out infinite")]));
        // a config name wins over the built-in of the same name
        assert_eq!(resolve(&parse_class("animate-pulse"), &t), Some(vec![decl("animation", "wiggle 2s")]));
        // config keyframes named like a built-in are the config's, not swapped for kb-spin
        assert_eq!(resolve(&parse_class("animate-[spin_1s]"), &t), Some(vec![decl("animation", "spin 1s")]));
        // built-in names in a list, commas kept
        assert_eq!(
            resolve(&parse_class("animate-[ping_1s,bounce_2s]"), &ThemeConfig::default()),
            Some(vec![decl("animation", "kb-ping 1s,kb-bounce 2s")]),
        );

        assert_eq!(keyframes_in("wiggle 1s ease-in-out infinite", &t), vec![("wiggle".to_string(), "50% { transform: rotate(3deg) }".to_string())]);
        let both: Vec<String> = keyframes_in("wiggle 1s, kb-ping 1s, wiggle 2s", &t).into_iter().map(|(name, _)| name).collect();
        assert_eq!(both, ["wiggle", "kb-ping"]);
        assert!(keyframes_in("none", &t).is_empty());
        assert!(keyframes_in("var(--my-animation)", &t).is_empty());
        // a name that can't be written as a @keyframes name is never emitted
        assert!(keyframes_in("bad name", &t).is_empty());
    }
}
