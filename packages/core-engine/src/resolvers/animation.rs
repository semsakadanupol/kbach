//! `animate-*`: the built-in animations, their options (`animate-duration-*`, `animate-delay-*` …),
//! scroll-driven ones (`animate-on-view`) and `stagger-*`. Web only.
//!
//! Every built-in animation reads its options from `--kb-animate-*`, with its own defaults, so an
//! option works in any order and under any variant: `motion-safe:animate-fade-in animate-delay-200`.
//! Each option also sets the plain property, for animations from the config or in brackets.
//!
//! Keyframes move things with `translate`, `scale` and `rotate`, never `transform`, so an element
//! keeps its own `transform` (`-translate-x-1/2`, `rotate-3`) while it animates. An entrance has
//! only a `from` and an exit only a `to`: the other end is the element's own style. The flips need
//! `perspective()`, which only `transform` has, so they add theirs to the element's own
//! (`animation-composition: add`).
//!
//! An easing runs again between every two steps, so a movement written in steps stops at each one.
//! What overshoots (`pop-in`, `bounce-in`) is one step with an easing that does it.

use super::{decl, effects, layout, resolve_length, Declaration};
use crate::parser::ParsedClass;
use crate::theme::ThemeConfig;

/// A built-in animation's defaults. Its `@keyframes` is `kb-<name>`.
struct Preset {
    duration: &'static str,
    ease: &'static str,
    repeat: &'static str,
    /// `both` for entrances and exits: hidden before a delay ends, and staying where they stop.
    fill: &'static str,
    keyframes: &'static str,
}

const OUT: &str = "cubic-bezier(0, 0, 0.2, 1)";
const IN: &str = "cubic-bezier(0.4, 0, 1, 1)";

const fn enter(keyframes: &'static str) -> Preset {
    Preset { duration: "500ms", ease: OUT, repeat: "1", fill: "both", keyframes }
}

const fn exit(keyframes: &'static str) -> Preset {
    Preset { duration: "300ms", ease: IN, repeat: "1", fill: "both", keyframes }
}

/// An entrance or exit that goes past its end and comes back, or draws back before it leaves.
const fn springy(duration: &'static str, ease: &'static str, keyframes: &'static str) -> Preset {
    Preset { duration, ease, repeat: "1", fill: "both", keyframes }
}

/// Runs once to draw attention, then the element is as it was.
const fn attention(duration: &'static str, keyframes: &'static str) -> Preset {
    Preset { duration, ease: "ease-in-out", repeat: "1", fill: "none", keyframes }
}

const fn repeating(duration: &'static str, ease: &'static str, keyframes: &'static str) -> Preset {
    Preset { duration, ease, repeat: "infinite", fill: "none", keyframes }
}

/// Up, down, left and right are the way the element moves.
fn preset(name: &str) -> Option<Preset> {
    Some(match name {
        "fade-in" => enter("from { opacity: 0 }"),
        "fade-in-up" => enter("from { opacity: 0; translate: 0 var(--kb-animate-distance, 1rem) }"),
        "fade-in-down" => enter("from { opacity: 0; translate: 0 calc(var(--kb-animate-distance, 1rem) * -1) }"),
        "fade-in-left" => enter("from { opacity: 0; translate: var(--kb-animate-distance, 1rem) 0 }"),
        "fade-in-right" => enter("from { opacity: 0; translate: calc(var(--kb-animate-distance, 1rem) * -1) 0 }"),
        "slide-in-up" => enter("from { translate: 0 var(--kb-animate-distance, 100%) }"),
        "slide-in-down" => enter("from { translate: 0 calc(var(--kb-animate-distance, 100%) * -1) }"),
        "slide-in-left" => enter("from { translate: var(--kb-animate-distance, 100%) 0 }"),
        "slide-in-right" => enter("from { translate: calc(var(--kb-animate-distance, 100%) * -1) 0 }"),
        "zoom-in" => enter("from { opacity: 0; scale: var(--kb-animate-scale, 0.9) }"),
        "pop-in" => springy("400ms", effects::OUT_BACK, "from { opacity: 0; scale: var(--kb-animate-scale, 0.6) }"),
        "bounce-in" => springy("800ms", effects::SPRING, "from { opacity: 0; scale: var(--kb-animate-scale, 0.3) }"),
        "blur-in" => enter("from { opacity: 0; filter: blur(8px) }"),
        "rotate-in" => enter("from { opacity: 0; rotate: -45deg; scale: var(--kb-animate-scale, 0.6) }"),
        "flip-in-x" => enter("from { opacity: 0; transform: perspective(40rem) rotateX(90deg); animation-composition: add }"),
        "flip-in-y" => enter("from { opacity: 0; transform: perspective(40rem) rotateY(90deg); animation-composition: add }"),

        "fade-out" => exit("to { opacity: 0 }"),
        "fade-out-up" => exit("to { opacity: 0; translate: 0 calc(var(--kb-animate-distance, 1rem) * -1) }"),
        "fade-out-down" => exit("to { opacity: 0; translate: 0 var(--kb-animate-distance, 1rem) }"),
        "fade-out-left" => exit("to { opacity: 0; translate: calc(var(--kb-animate-distance, 1rem) * -1) 0 }"),
        "fade-out-right" => exit("to { opacity: 0; translate: var(--kb-animate-distance, 1rem) 0 }"),
        "slide-out-up" => exit("to { translate: 0 calc(var(--kb-animate-distance, 100%) * -1) }"),
        "slide-out-down" => exit("to { translate: 0 var(--kb-animate-distance, 100%) }"),
        "slide-out-left" => exit("to { translate: calc(var(--kb-animate-distance, 100%) * -1) 0 }"),
        "slide-out-right" => exit("to { translate: var(--kb-animate-distance, 100%) 0 }"),
        "zoom-out" => exit("to { opacity: 0; scale: var(--kb-animate-scale, 0.9) }"),
        "pop-out" => springy("300ms", effects::IN_BACK, "to { opacity: 0; scale: var(--kb-animate-scale, 0.6) }"),
        "blur-out" => exit("to { opacity: 0; filter: blur(8px) }"),
        "rotate-out" => exit("to { opacity: 0; rotate: 45deg; scale: var(--kb-animate-scale, 0.6) }"),
        "flip-out-x" => exit("to { opacity: 0; transform: perspective(40rem) rotateX(90deg); animation-composition: add }"),
        "flip-out-y" => exit("to { opacity: 0; transform: perspective(40rem) rotateY(90deg); animation-composition: add }"),

        "shake" => attention("500ms", "15% { translate: -6px 0 } 30% { translate: 6px 0 } 45% { translate: -5px 0 } 60% { translate: 4px 0 } 75% { translate: -3px 0 } 90% { translate: 1px 0 }"),
        "nod" => attention("800ms", "20% { translate: 0 6px } 45% { translate: 0 -2px } 65% { translate: 0 4px } 85% { translate: 0 -1px }"),
        "wiggle" => attention("600ms", "15% { rotate: -5deg } 30% { rotate: 5deg } 45% { rotate: -4deg } 60% { rotate: 3deg } 75% { rotate: -2deg } 90% { rotate: 1deg }"),
        "swing" => {
            attention("1s", "0%, 100% { transform-origin: top } 20% { rotate: 15deg } 40% { rotate: -10deg } 60% { rotate: 5deg } 80% { rotate: -5deg }")
        }
        "wobble" => attention(
            "1s",
            "15% { translate: max(-20%, -20px) 0; rotate: -5deg } 30% { translate: min(15%, 15px) 0; rotate: 3deg } 45% { translate: max(-10%, -10px) 0; rotate: -3deg } 60% { translate: min(7%, 7px) 0; rotate: 2deg } 75% { translate: max(-3%, -3px) 0; rotate: -1deg }",
        ),
        "jelly" => attention("800ms", "20% { scale: 1.12 0.88 } 40% { scale: 0.92 1.08 } 60% { scale: 1.05 0.95 } 80% { scale: 0.98 1.02 }"),
        "tada" => attention("1s", "10%, 20% { scale: 0.9; rotate: -3deg } 30%, 50%, 70% { scale: 1.1; rotate: 3deg } 40%, 60%, 80% { scale: 1.1; rotate: -3deg }"),
        "flash" => attention("1s", "25%, 75% { opacity: 0 } 50% { opacity: 1 }"),

        // Tailwind's four, with its timings
        "spin" => repeating("1s", "linear", "from { transform: rotate(0deg) } to { transform: rotate(360deg) }"),
        "ping" => repeating("1s", OUT, "75%, 100% { transform: scale(2); opacity: 0 }"),
        "pulse" => repeating("2s", "cubic-bezier(0.4, 0, 0.6, 1)", "50% { opacity: 0.5 }"),
        "bounce" => repeating(
            "1s",
            "ease",
            "0%, 100% { transform: translateY(-25%); animation-timing-function: cubic-bezier(0.8,0,1,1) } 50% { transform: none; animation-timing-function: cubic-bezier(0,0,0.2,1) }",
        ),
        "float" => repeating("3s", "ease-in-out", "50% { translate: 0 calc(var(--kb-animate-distance, 0.5rem) * -1) }"),
        "breathe" => repeating("4s", "ease-in-out", "50% { scale: var(--kb-animate-scale, 1.05) }"),
        "heartbeat" => repeating("1.5s", "ease-in-out", "14%, 42% { scale: var(--kb-animate-scale, 1.15) } 28%, 70% { scale: 1 }"),
        "wave" => {
            repeating("2s", "ease-in-out", "0%, 60%, 100% { rotate: 0deg; transform-origin: 70% 70% } 10%, 30% { rotate: 14deg } 20% { rotate: -8deg } 40% { rotate: -4deg } 50% { rotate: 10deg }")
        }
        "blink" => repeating("1s", "steps(1)", "50% { opacity: 0 }"),
        "marquee" => repeating("20s", "linear", "to { translate: -50% 0 }"),
        "marquee-y" => repeating("20s", "linear", "to { translate: 0 -50% }"),
        "progress" => repeating("1.5s", "ease-in-out", "from { translate: -100% 0 } to { translate: 300% 0 }"),
        "shimmer" => repeating("2s", "linear", "from { background-position: 150% 0 } to { background-position: -50% 0 }"),
        "gradient" => repeating("6s", "ease-in-out", "0%, 100% { background-position: 0% 50% } 50% { background-position: 100% 50% }"),
        _ => return None,
    })
}

/// What an animation paints with, apart from its keyframes.
fn extra_declarations(name: &str) -> Vec<Declaration> {
    match name {
        // The band is a tint of the text color, so it shows on light and dark backgrounds.
        "shimmer" => vec![
            decl("background-image", "linear-gradient(110deg, transparent 35%, var(--kb-animate-shimmer, color-mix(in srgb, currentColor 12%, transparent)) 50%, transparent 65%)"),
            decl("background-size", "200% 100%"),
        ],
        "gradient" => vec![decl("background-size", "200% 200%")],
        _ => Vec::new(),
    }
}

fn preset_declarations(name: &str, p: &Preset) -> Vec<Declaration> {
    let mut out = extra_declarations(name);
    out.push(decl(
        "animation",
        &format!(
            "kb-{name} var(--kb-animate-duration, {}) var(--kb-animate-ease, {}) var(--kb-animate-delay, 0ms) var(--kb-animate-repeat, {}) var(--kb-animate-direction,) var(--kb-animate-fill, {}) var(--kb-animate-play,)",
            p.duration, p.ease, p.repeat, p.fill
        ),
    ));
    // `animation` resets both, so they come after it
    out.push(decl("animation-timeline", "var(--kb-animate-timeline, auto)"));
    out.push(decl("animation-range", "var(--kb-animate-range, normal)"));
    out
}

/// One option: the variable the built-in animations read, and the property itself.
fn option(name: &str, property: &str, value: &str) -> Vec<Declaration> {
    vec![decl(&format!("--kb-animate-{name}"), value), decl(property, value)]
}

/// A number of milliseconds (`200`) or a value in brackets; `-animate-delay-200` starts part way in.
fn time(parsed: &ParsedClass, negative_allowed: bool) -> Option<String> {
    let value = parsed.value.as_deref()?;
    if parsed.negative && !negative_allowed {
        return None;
    }
    let time = if parsed.is_arbitrary {
        value.to_string()
    } else if layout::is_whole_number(value) {
        format!("{value}ms")
    } else {
        return None;
    };
    Some(if parsed.negative { super::negate(&time) } else { time })
}

/// The options that are a word: `animate-once`, `animate-reverse`, `animate-on-view` …
fn word_option(value: &str) -> Option<Vec<Declaration>> {
    let timeline = |timeline: &str, range: &str| {
        let mut out = option("timeline", "animation-timeline", timeline);
        out.extend(option("range", "animation-range", range));
        out
    };
    Some(match value {
        "once" => option("repeat", "animation-iteration-count", "1"),
        "twice" => option("repeat", "animation-iteration-count", "2"),
        "infinite" => option("repeat", "animation-iteration-count", "infinite"),
        "normal" | "reverse" | "alternate" | "alternate-reverse" => option("direction", "animation-direction", value),
        "fill-none" | "fill-forwards" | "fill-backwards" | "fill-both" => option("fill", "animation-fill-mode", &value["fill-".len()..]),
        "running" | "paused" => option("play", "animation-play-state", value),
        // Plays as the element scrolls into view, and is done once all of it shows. Not a part of
        // `cover`: the last element of a page can't scroll that far, and would stay half faded.
        "on-view" => timeline("view()", "entry"),
        "on-view-x" => timeline("view(inline)", "entry"),
        // Follows the nearest scrolling ancestor, from its top to its end.
        "on-scroll" => timeline("scroll()", "normal"),
        "on-scroll-x" => timeline("scroll(inline)", "normal"),
        "on-scroll-page" => timeline("scroll(root)", "normal"),
        _ => return None,
    })
}

/// How far an option sorts above the animations, so it also wins over an `animation` shorthand from
/// the config or brackets. A range sorts above `animate-on-view`, which sets one too.
pub(crate) fn order_offset(parsed: &ParsedClass) -> f64 {
    match parsed.utility.as_str() {
        "animate-duration" | "animate-delay" | "animate-ease" | "animate-repeat" => 0.05,
        "animate-range" => 0.06,
        "animate" if !parsed.is_arbitrary && parsed.value.as_deref().and_then(word_option).is_some() => 0.05,
        _ => 0.0,
    }
}

pub fn resolve(parsed: &ParsedClass, theme: &ThemeConfig) -> Option<Vec<Declaration>> {
    match parsed.utility.as_str() {
        "animate" => {
            let value = parsed.value.as_deref()?;
            if parsed.is_arbitrary {
                return Some(vec![decl("animation", &link_builtin_keyframes(value, theme))]);
            }
            // a config animation (`extend.animation`) wins over a built-in of the same name
            if let Some(custom) = theme.animation.get(value) {
                return Some(vec![decl("animation", &link_builtin_keyframes(custom, theme))]);
            }
            if value == "none" {
                return Some(vec![decl("animation", "none")]);
            }
            preset(value).map(|p| preset_declarations(value, &p)).or_else(|| word_option(value))
        }
        "animate-duration" => time(parsed, false).map(|v| option("duration", "animation-duration", &v)),
        "animate-delay" => time(parsed, true).map(|v| option("delay", "animation-delay", &v)),
        "animate-ease" => {
            let value = parsed.value.as_deref()?;
            let ease = if parsed.is_arbitrary { value } else { effects::ease_value(value)? };
            Some(option("ease", "animation-timing-function", ease))
        }
        "animate-repeat" => {
            let value = parsed.value.as_deref()?;
            (parsed.is_arbitrary || layout::is_whole_number(value)).then(|| option("repeat", "animation-iteration-count", value))
        }
        // How far a fade, slide or float moves; the spacing scale, or a percentage in brackets.
        "animate-distance" => resolve_length(theme, parsed).map(|v| vec![decl("--kb-animate-distance", &v)]),
        // The size a zoom, pop or breathe starts from (or goes to), in percent like `scale-*`.
        "animate-scale" => super::resolve_percent(parsed).map(|v| vec![decl("--kb-animate-scale", &v)]),
        // Which part of the way through the screen an `animate-on-view` plays in.
        "animate-range" => {
            let value = parsed.value.as_deref()?;
            (parsed.is_arbitrary || matches!(value, "entry" | "exit" | "cover" | "contain")).then(|| option("range", "animation-range", value))
        }
        "stagger" | "stagger-reverse" => time(parsed, false).map(|v| vec![decl("--kb-stagger", &v)]),
        _ => None,
    }
}

/// How many children `stagger-*` gives a delay of their own. The rest start with the last one, so a
/// long list doesn't take forever to appear.
const STAGGERED_CHILDREN: usize = 12;

/// `stagger-100`: the rule each child gets, as the class with a child variant added and its
/// declaration. The first child has no delay. `stagger-reverse-*` counts from the last child.
///
/// `sibling-index()` would need one rule, but only the newest browsers have it.
pub(crate) fn stagger_rules(parsed: &ParsedClass) -> Vec<(ParsedClass, Vec<Declaration>)> {
    let nth = match parsed.utility.as_str() {
        "stagger" => "nth",
        "stagger-reverse" => "nth-last",
        _ => return Vec::new(),
    };
    (1..=STAGGERED_CHILDREN)
        .map(|i| {
            let mut child = parsed.clone();
            child.modifiers.push("*".to_string());
            child.modifiers.push(if i == STAGGERED_CHILDREN { format!("{nth}-[n+{}]", i + 1) } else { format!("{nth}-{}", i + 1) });
            (child, vec![decl("animation-delay", &format!("calc(var(--kb-stagger) * {i} + var(--kb-animate-delay, 0ms))"))])
        })
        .collect()
}

/// The `@keyframes` of a built-in animation: its name, prefixed `kb-` so it can't collide with an
/// app's own, and its body.
fn keyframes_for(name: &str) -> Option<(String, String)> {
    preset(name).map(|p| (format!("kb-{name}"), p.keyframes.to_string()))
}

/// An `animation` value with `spin`, `ping`, `pulse` and `bounce` swapped for their `kb-` keyframes,
/// unless the theme defines keyframes of that name. So `animate-[spin_3s_linear_infinite]` and a
/// config animation like `'spin-slow': 'spin 3s linear infinite'` run Kbach's spin. Only those four:
/// another name (`shake`) may be a `@keyframes` in the app's own CSS. `kb-shake` always works.
fn link_builtin_keyframes(value: &str, theme: &ThemeConfig) -> String {
    let mut out = String::with_capacity(value.len());
    let mut word = String::new();
    let flush = |word: &mut String, out: &mut String| {
        if matches!(word.as_str(), "spin" | "ping" | "pulse" | "bounce") && !theme.keyframes.contains_key(word.as_str()) {
            out.push_str("kb-");
        }
        out.push_str(word);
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
            None => word.strip_prefix("kb-").and_then(keyframes_for),
        };
        if let Some(block) = found {
            if !out.iter().any(|(name, _)| *name == block.0) {
                out.push(block);
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parser::parse_class;

    fn theme() -> ThemeConfig {
        ThemeConfig::default()
    }

    fn css(class: &str) -> Vec<(String, String)> {
        resolve(&parse_class(class), &theme()).unwrap_or_default().into_iter().map(|d| (d.property, d.value)).collect()
    }

    fn pair(property: &str, value: &str) -> (String, String) {
        (property.to_string(), value.to_string())
    }

    #[test]
    fn built_in_animations_read_every_option() {
        for class in [parse_class("animate-fade-in"), parse_class("animate-spin"), parse_class("animate-marquee")] {
            let decls = resolve(&class, &theme()).unwrap();
            let animation = &decls.iter().find(|d| d.property == "animation").unwrap().value;
            for name in ["duration", "ease", "delay", "repeat", "direction", "fill", "play"] {
                assert!(animation.contains(&format!("var(--kb-animate-{name},")), "{animation}");
            }
            // the shorthand resets the timeline, so it has to come first
            let at = |p: &str| decls.iter().position(|d| d.property == p).unwrap();
            assert!(at("animation") < at("animation-timeline") && at("animation") < at("animation-range"));
        }
    }

    #[test]
    fn every_animation_has_its_keyframes() {
        for class in [
            parse_class("animate-fade-in"), parse_class("animate-fade-in-up"), parse_class("animate-fade-in-down"),
            parse_class("animate-fade-in-left"), parse_class("animate-fade-in-right"),
            parse_class("animate-slide-in-up"), parse_class("animate-slide-in-down"),
            parse_class("animate-slide-in-left"), parse_class("animate-slide-in-right"),
            parse_class("animate-zoom-in"), parse_class("animate-pop-in"), parse_class("animate-bounce-in"),
            parse_class("animate-blur-in"), parse_class("animate-rotate-in"),
            parse_class("animate-flip-in-x"), parse_class("animate-flip-in-y"),
            parse_class("animate-fade-out"), parse_class("animate-fade-out-up"), parse_class("animate-fade-out-down"),
            parse_class("animate-fade-out-left"), parse_class("animate-fade-out-right"),
            parse_class("animate-slide-out-up"), parse_class("animate-slide-out-down"),
            parse_class("animate-slide-out-left"), parse_class("animate-slide-out-right"),
            parse_class("animate-zoom-out"), parse_class("animate-pop-out"), parse_class("animate-blur-out"),
            parse_class("animate-rotate-out"), parse_class("animate-flip-out-x"), parse_class("animate-flip-out-y"),
            parse_class("animate-shake"), parse_class("animate-nod"), parse_class("animate-wiggle"),
            parse_class("animate-swing"), parse_class("animate-wobble"), parse_class("animate-jelly"),
            parse_class("animate-tada"), parse_class("animate-flash"),
            parse_class("animate-spin"), parse_class("animate-ping"), parse_class("animate-pulse"), parse_class("animate-bounce"),
            parse_class("animate-float"), parse_class("animate-breathe"), parse_class("animate-heartbeat"),
            parse_class("animate-wave"), parse_class("animate-blink"), parse_class("animate-marquee"),
            parse_class("animate-marquee-y"), parse_class("animate-progress"), parse_class("animate-shimmer"),
            parse_class("animate-gradient"),
        ] {
            let decls = resolve(&class, &theme()).unwrap_or_else(|| panic!("{}", class.original));
            let animation = decls.iter().find(|d| d.property == "animation").unwrap();
            let blocks = keyframes_in(&animation.value, &theme());
            assert_eq!(blocks.len(), 1, "{}", class.original);
            assert_eq!(blocks[0].0, class.original.replace("animate-", "kb-"));
        }
    }

    #[test]
    fn a_flip_adds_to_the_elements_own_transform_and_has_depth() {
        for name in ["flip-in-x", "flip-in-y", "flip-out-x", "flip-out-y"] {
            let frames = preset(name).unwrap().keyframes;
            assert!(frames.contains("perspective(") && frames.contains("animation-composition: add"), "{name}");
        }
    }

    #[test]
    fn wobble_stays_small_on_a_wide_element() {
        let frames = preset("wobble").unwrap().keyframes;
        assert_eq!(frames.matches('%').count() - 5, frames.matches("px)").count(), "every percentage has a limit in pixels: {frames}");
    }

    #[test]
    fn only_tailwinds_four_animations_set_transform() {
        for name in ["fade-in-up", "zoom-in", "rotate-out", "shake", "wobble", "float", "marquee"] {
            assert!(!preset(name).unwrap().keyframes.contains("transform:"), "{name}");
        }
    }

    #[test]
    fn options_set_the_variable_and_the_property() {
        assert_eq!(css("animate-duration-700"), vec![pair("--kb-animate-duration", "700ms"), pair("animation-duration", "700ms")]);
        assert_eq!(css("animate-duration-[1.2s]")[1], pair("animation-duration", "1.2s"));
        assert_eq!(css("animate-delay-200")[1], pair("animation-delay", "200ms"));
        assert_eq!(css("-animate-delay-200")[1], pair("animation-delay", "-200ms"));
        assert_eq!(css("animate-ease-linear")[1], pair("animation-timing-function", "linear"));
        assert!(css("animate-ease-spring")[1].1.starts_with("linear("));
        assert_eq!(css("animate-repeat-3")[1], pair("animation-iteration-count", "3"));
        assert_eq!(css("animate-once")[1], pair("animation-iteration-count", "1"));
        assert_eq!(css("animate-infinite")[1], pair("animation-iteration-count", "infinite"));
        assert_eq!(css("animate-alternate-reverse")[1], pair("animation-direction", "alternate-reverse"));
        assert_eq!(css("animate-fill-forwards")[1], pair("animation-fill-mode", "forwards"));
        assert_eq!(css("animate-paused")[1], pair("animation-play-state", "paused"));
        assert_eq!(css("animate-distance-8"), vec![pair("--kb-animate-distance", "32px")]);
        assert_eq!(css("animate-scale-50"), vec![pair("--kb-animate-scale", "0.5")]);
        for bad in ["-animate-duration-200", "animate-duration-fast", "animate-ease-nope", "animate-repeat-x", "animate-range-nope", "animate-nope"] {
            assert!(css(bad).is_empty(), "{bad}");
        }
    }

    #[test]
    fn scroll_animations_set_a_timeline_and_a_range() {
        assert!(css("animate-on-view").contains(&pair("animation-timeline", "view()")));
        assert!(css("animate-on-view").contains(&pair("animation-range", "entry")));
        assert!(css("animate-on-scroll").contains(&pair("animation-timeline", "scroll()")));
        assert!(css("animate-on-scroll-page").contains(&pair("animation-timeline", "scroll(root)")));
        assert_eq!(css("animate-range-exit")[1], pair("animation-range", "exit"));
        assert_eq!(css("animate-range-[entry_0%_cover_50%]")[1], pair("animation-range", "entry 0% cover 50%"));
        // a range beats the one `animate-on-view` sets
        assert!(order_offset(&parse_class("animate-range-exit")) > order_offset(&parse_class("animate-on-view")));
        assert!(order_offset(&parse_class("animate-on-view")) > order_offset(&parse_class("animate-fade-in")));
    }

    #[test]
    fn a_config_animation_wins_over_a_built_in_and_an_app_keeps_its_own_keyframes() {
        let mut t = theme();
        t.animation.insert("fade-in".to_string(), "mine 1s".to_string());
        assert_eq!(resolve(&parse_class("animate-fade-in"), &t), Some(vec![decl("animation", "mine 1s")]));
        // `shake` may be a @keyframes in the app's own CSS
        assert_eq!(css("animate-[shake_1s]"), vec![pair("animation", "shake 1s")]);
        assert_eq!(css("animate-[kb-shake_1s]"), vec![pair("animation", "kb-shake 1s")]);
        assert_eq!(keyframes_in("kb-shake 1s", &theme()).len(), 1);
    }

    #[test]
    fn stagger_gives_each_child_a_later_start() {
        let rules = stagger_rules(&parse_class("stagger-100"));
        assert_eq!(rules.len(), STAGGERED_CHILDREN);
        assert_eq!(rules[0].0.modifiers, ["*", "nth-2"]);
        assert_eq!(rules[0].1[0].value, "calc(var(--kb-stagger) * 1 + var(--kb-animate-delay, 0ms))");
        assert_eq!(rules[11].0.modifiers, ["*", "nth-[n+13]"]);
        assert_eq!(stagger_rules(&parse_class("stagger-reverse-50"))[0].0.modifiers, ["*", "nth-last-2"]);
        assert_eq!(css("stagger-[80ms]"), vec![pair("--kb-stagger", "80ms")]);
        assert!(css("stagger-fast").is_empty());
        assert!(stagger_rules(&parse_class("animate-fade-in")).is_empty());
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

    #[test]
    fn resolves_arbitrary_animations() {
        let t = ThemeConfig::default();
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
}
