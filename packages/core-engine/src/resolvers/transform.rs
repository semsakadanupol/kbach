//! Transform utilities for the web. React Native's array form is `native_resolve` at the bottom.
//!
//! ## Composition
//!
//! CSS allows one `transform` per element, but `scale-110 rotate-45 translate-x-4` must stack. Each
//! utility sets its own `--kb-*` variable holding a whole function call (`"scaleX(1.5)"`,
//! `"rotate(45deg)"`) and writes the same `transform: TRANSFORM_COMPOSE_CPU`. `var(--kb-foo,)` adds
//! nothing when unset, so only the parts present end up in the value, and utilities never overwrite
//! each other.
//!
//! `translate-x`/`translate-y` hold bare values (`--kb-translate-x: 16px`, read with a `0`
//! fallback, since `translate(x, y)` can't skip an argument), so `transform-gpu`/`transform-cpu`
//! can switch between `translate(...)` and `translate3d(...)` around the same values, as Tailwind
//! does. All of them write the same compose string, so which shape wins is plain source order.
//! `translate-z` is a separate optional part that `transform-gpu` doesn't touch.
//!
//! Bare `scale-*` sets both `--kb-scale-x` and `--kb-scale-y`, so a later `scale-x-*` combines with
//! it.
//!
//! Negatives: translate through `resolve_negatable_length`/`resolve_negatable_size`
//! (`-translate-x-4`), rotate and skew through `angle` (`-rotate-45`), scale through `scale_factor`
//! (`-scale-x-100` mirrors).

use super::{decl, resolve_negatable_length, resolve_negatable_size, Declaration};
use crate::parser::ParsedClass;
use crate::theme::ThemeConfig;

const TRANSFORM_COMPOSE_CPU: &str = "translate(var(--kb-translate-x,0),var(--kb-translate-y,0)) var(--kb-translate-z,) var(--kb-rotate,) var(--kb-rotate-x,) var(--kb-rotate-y,) var(--kb-rotate-z,) var(--kb-skew-x,) var(--kb-skew-y,) var(--kb-scale-x,) var(--kb-scale-y,) var(--kb-scale-z,)";
const TRANSFORM_COMPOSE_GPU: &str = "translate3d(var(--kb-translate-x,0),var(--kb-translate-y,0),0) var(--kb-translate-z,) var(--kb-rotate,) var(--kb-rotate-x,) var(--kb-rotate-y,) var(--kb-rotate-z,) var(--kb-skew-x,) var(--kb-skew-y,) var(--kb-scale-x,) var(--kb-scale-y,) var(--kb-scale-z,)";

fn composed(var_decls: Vec<Declaration>) -> Vec<Declaration> {
    let mut decls = var_decls;
    decls.push(decl("transform", TRANSFORM_COMPOSE_CPU));
    decls
}

/// `scale-150` -> 1.5; `scale-[1.75]` -> 1.75. A leading `-` mirrors (`-scale-x-100` is -1,
/// Tailwind v4's flip).
fn scale_factor(parsed: &ParsedClass) -> Option<f64> {
    let value = parsed.value.as_deref()?;
    let n: f64 = value.parse().ok()?;
    let n = if parsed.is_arbitrary { n } else { n / 100.0 };
    Some(if parsed.negative { -n } else { n })
}

/// The web's scale operand: `scale_factor`, or a runtime value as written
/// (`scale-(--s)`, `scale-x-[calc(…)]`). Native needs the number.
fn scale_operand(parsed: &ParsedClass) -> Option<String> {
    if let Some(n) = scale_factor(parsed) {
        return Some(format!("{n}"));
    }
    let value = parsed.value.as_deref().filter(|_| parsed.is_arbitrary)?;
    (value.starts_with("var(") || value.starts_with("calc(")).then(|| if parsed.negative { super::negate(value) } else { value.to_string() })
}

/// `rotate-45` -> "45deg", `-rotate-45` -> "-45deg". An arbitrary angle (`rotate-[0.5turn]`) is
/// used with its unit as written.
fn angle(parsed: &ParsedClass) -> Option<String> {
    let value = parsed.value.as_deref()?;
    if parsed.is_arbitrary {
        if !parsed.negative {
            return Some(value.to_string());
        }
        // A plain angle flips its sign (so native, which can't read calc(), gets a number);
        // anything else (var(), calc()) is multiplied by -1.
        return Some(match value.strip_prefix('-') {
            Some(positive) => positive.to_string(),
            None if value.starts_with(|c: char| c.is_ascii_digit() || c == '.') => format!("-{value}"),
            None => format!("calc({value} * -1)"),
        });
    }
    let n: f64 = value.parse().ok()?;
    let n = if parsed.negative { -n } else { n };
    Some(format!("{n}deg"))
}

/// Real Tailwind's named `perspective` scale.
fn perspective_value(key: &str) -> Option<&'static str> {
    Some(match key {
        "dramatic" => "100px",
        "near" => "300px",
        "normal" => "500px",
        "midrange" => "800px",
        "distant" => "1200px",
        "none" => "none",
        _ => return None,
    })
}

const ORIGIN_KEYWORDS: &[(&str, &str)] = &[
    ("center", "center"),
    ("top", "top"),
    ("top-right", "top right"),
    ("right", "right"),
    ("bottom-right", "bottom right"),
    ("bottom", "bottom"),
    ("bottom-left", "bottom left"),
    ("left", "left"),
    ("top-left", "top left"),
];

pub fn resolve(parsed: &ParsedClass, theme: &ThemeConfig) -> Option<Vec<Declaration>> {
    match parsed.utility.as_str() {
        "transform-none" => Some(vec![decl("transform", "none")]),
        // `transform-[rotateX(10deg)]`, `transform-(--t)`: the whole transform, replacing the
        // composed one. "transform-" isn't a prefix, so the bracket is part of the utility name.
        u if u.starts_with("transform-[") || u.starts_with("transform-(") => {
            crate::parser::arbitrary_modifier(&u["transform-".len()..]).map(|v| vec![decl("transform", &v)])
        }
        // Bare `transform`: the compose chain with nothing set (Tailwind v4's meaning).
        "transform" if parsed.value.is_none() => Some(vec![decl("transform", TRANSFORM_COMPOSE_CPU)]),
        // `rotate-none`/`scale-none`: Tailwind v4 sets the CSS `rotate`/`scale` property to `none`.
        // Here the same is the identity value for that part, which cancels an earlier
        // `rotate-*`/`scale-*`.
        "rotate" if !parsed.is_arbitrary && parsed.value.as_deref() == Some("none") => {
            Some(composed(vec![decl("--kb-rotate", "rotate(0deg)")]))
        }
        "scale" if !parsed.is_arbitrary && parsed.value.as_deref() == Some("none") => {
            Some(composed(vec![decl("--kb-scale-x", "scaleX(1)"), decl("--kb-scale-y", "scaleY(1)")]))
        }
        // `translate-none`: no translation (Tailwind v4 sets `translate: none`).
        "translate" if !parsed.is_arbitrary && parsed.value.as_deref() == Some("none") => {
            Some(composed(vec![decl("--kb-translate-x", "0"), decl("--kb-translate-y", "0")]))
        }
        // `translate-3d`/`scale-3d` turn on the z axis in Tailwind v4. The composed transform
        // always has the z parts, so they just apply it.
        "translate" | "scale" if !parsed.is_arbitrary && parsed.value.as_deref() == Some("3d") => {
            Some(vec![decl("transform", TRANSFORM_COMPOSE_CPU)])
        }
        "transform-content" => Some(vec![decl("transform-box", "content-box")]),
        "transform-border" => Some(vec![decl("transform-box", "border-box")]),
        "transform-fill" => Some(vec![decl("transform-box", "fill-box")]),
        "transform-stroke" => Some(vec![decl("transform-box", "stroke-box")]),
        "transform-view" => Some(vec![decl("transform-box", "view-box")]),
        // Both axes at once (`translate-4`, `-translate-1/2`, `translate-px`),
        // same scale as translate-x/y below.
        "translate" => {
            let v = resolve_negatable_size(theme, parsed)?;
            Some(composed(vec![decl("--kb-translate-x", &v), decl("--kb-translate-y", &v)]))
        }
        "skew" => {
            let deg = angle(parsed)?;
            Some(composed(vec![decl("--kb-skew-x", &format!("skewX({deg})")), decl("--kb-skew-y", &format!("skewY({deg})"))]))
        }
        // Tailwind's technique: the whole chain uses `translate()` (CPU) or `translate3d(x, y, 0)`
        // (GPU, its own compositor layer). Whichever of the two classes sorts last wins.
        "transform-gpu" => Some(vec![decl("transform", TRANSFORM_COMPOSE_GPU)]),
        "transform-cpu" => Some(vec![decl("transform", TRANSFORM_COMPOSE_CPU)]),
        "transform-3d" => Some(vec![decl("transform-style", "preserve-3d")]),
        "transform-flat" => Some(vec![decl("transform-style", "flat")]),
        // `zoom-100` -> "100%"; an arbitrary value (`zoom-[1.1]`) passes through, since zoom takes
        // a percentage or a number.
        "zoom" => {
            let value = parsed.value.as_deref()?;
            if parsed.is_arbitrary {
                return Some(vec![decl("zoom", value)]);
            }
            let n: f64 = value.parse().ok()?;
            Some(vec![decl("zoom", &format!("{n}%"))])
        }
        "backface-visible" => Some(vec![decl("backface-visibility", "visible")]),
        "backface-hidden" => Some(vec![decl("backface-visibility", "hidden")]),
        "perspective-origin" => {
            let value = parsed.value.as_deref()?;
            if parsed.is_arbitrary {
                return Some(vec![decl("perspective-origin", value)]);
            }
            ORIGIN_KEYWORDS.iter().find(|(k, _)| *k == value).map(|(_, v)| vec![decl("perspective-origin", v)])
        }
        // CSS `perspective` on the parent of the 3D element: Tailwind's named scale in px;
        // arbitrary values pass through.
        "perspective" => {
            let value = parsed.value.as_deref()?;
            if parsed.is_arbitrary {
                return Some(vec![decl("perspective", value)]);
            }
            perspective_value(value).map(|v| vec![decl("perspective", v)])
        }
        "rotate-x" => {
            let deg = angle(parsed)?;
            Some(composed(vec![decl("--kb-rotate-x", &format!("rotateX({deg})"))]))
        }
        "rotate-y" => {
            let deg = angle(parsed)?;
            Some(composed(vec![decl("--kb-rotate-y", &format!("rotateY({deg})"))]))
        }
        "rotate-z" => {
            let deg = angle(parsed)?;
            Some(composed(vec![decl("--kb-rotate-z", &format!("rotateZ({deg})"))]))
        }
        "translate-z" => {
            let v = resolve_negatable_length(theme, parsed)?;
            Some(composed(vec![decl("--kb-translate-z", &format!("translateZ({v})"))]))
        }
        "scale-z" => {
            let n = scale_operand(parsed)?;
            Some(composed(vec![decl("--kb-scale-z", &format!("scaleZ({n})"))]))
        }
        "scale" => {
            let n = scale_operand(parsed)?;
            Some(composed(vec![decl("--kb-scale-x", &format!("scaleX({n})")), decl("--kb-scale-y", &format!("scaleY({n})"))]))
        }
        "scale-x" => {
            let n = scale_operand(parsed)?;
            Some(composed(vec![decl("--kb-scale-x", &format!("scaleX({n})"))]))
        }
        "scale-y" => {
            let n = scale_operand(parsed)?;
            Some(composed(vec![decl("--kb-scale-y", &format!("scaleY({n})"))]))
        }
        "rotate" => {
            let deg = angle(parsed)?;
            Some(composed(vec![decl("--kb-rotate", &format!("rotate({deg})"))]))
        }
        "skew-x" => {
            let deg = angle(parsed)?;
            Some(composed(vec![decl("--kb-skew-x", &format!("skewX({deg})"))]))
        }
        "skew-y" => {
            let deg = angle(parsed)?;
            Some(composed(vec![decl("--kb-skew-y", &format!("skewY({deg})"))]))
        }
        "translate-x" => {
            // `resolve_negatable_size`, so fractions work (`-translate-x-1/2` for centering).
            let v = resolve_negatable_size(theme, parsed)?;
            Some(composed(vec![decl("--kb-translate-x", &v)]))
        }
        "translate-y" => {
            let v = resolve_negatable_size(theme, parsed)?;
            Some(composed(vec![decl("--kb-translate-y", &v)]))
        }
        "origin" => {
            let value = parsed.value.as_deref()?;
            if parsed.is_arbitrary {
                return Some(vec![decl("transform-origin", value)]);
            }
            ORIGIN_KEYWORDS.iter().find(|(k, _)| *k == value).map(|(_, v)| vec![decl("transform-origin", v)])
        }
        _ => None,
    }
}

/// Transforms for React Native, whose `transform` is an ordered array (`[{ translateX: 16 }, {
/// rotate: '45deg' }]`) with no cascade. Each utility gives one `"transform-op-*"` declaration;
/// `resolve_style.rs` collects them and builds the array. `transform-op-none` clears it.
///
/// Not on native: `translate-z`, `scale-z` (React Native has no translateZ or scaleZ),
/// `perspective`, `perspective-origin`, `origin`, and `transform-gpu`/`transform-cpu`.
/// `backface-visible` and `backface-hidden` work: React Native has `backfaceVisibility`.
pub fn native_resolve(parsed: &ParsedClass, theme: &ThemeConfig) -> Option<Vec<Declaration>> {
    match parsed.utility.as_str() {
        "transform-none" => Some(vec![decl("transform-op-none", "1")]),
        // Same identity values as the web `resolve()` above.
        "rotate" if !parsed.is_arbitrary && parsed.value.as_deref() == Some("none") => {
            Some(vec![decl("transform-op-rotate", "0deg")])
        }
        "scale" if !parsed.is_arbitrary && parsed.value.as_deref() == Some("none") => {
            Some(vec![decl("transform-op-scale-x", "1"), decl("transform-op-scale-y", "1")])
        }
        "translate" if !parsed.is_arbitrary && parsed.value.as_deref() == Some("none") => {
            Some(vec![decl("transform-op-translate-x", "0"), decl("transform-op-translate-y", "0")])
        }
        "translate" => {
            let v = resolve_negatable_size(theme, parsed)?;
            Some(vec![decl("transform-op-translate-x", &v), decl("transform-op-translate-y", &v)])
        }
        "skew" => {
            let deg = angle(parsed)?;
            Some(vec![decl("transform-op-skew-x", &deg), decl("transform-op-skew-y", &deg)])
        }
        "backface-visible" => Some(vec![decl("backface-visibility", "visible")]),
        "backface-hidden" => Some(vec![decl("backface-visibility", "hidden")]),
        "translate-x" => {
            // Same fraction-scale fix as the web `resolve()` above — see its
            // own doc comment on this arm.
            let v = resolve_negatable_size(theme, parsed)?;
            Some(vec![decl("transform-op-translate-x", &v)])
        }
        "translate-y" => {
            let v = resolve_negatable_size(theme, parsed)?;
            Some(vec![decl("transform-op-translate-y", &v)])
        }
        "scale" => {
            let n = scale_factor(parsed)?;
            Some(vec![decl("transform-op-scale-x", &format!("{n}")), decl("transform-op-scale-y", &format!("{n}"))])
        }
        "scale-x" => {
            let n = scale_factor(parsed)?;
            Some(vec![decl("transform-op-scale-x", &format!("{n}"))])
        }
        "scale-y" => {
            let n = scale_factor(parsed)?;
            Some(vec![decl("transform-op-scale-y", &format!("{n}"))])
        }
        "rotate" => {
            let deg = angle(parsed)?;
            Some(vec![decl("transform-op-rotate", &deg)])
        }
        "rotate-x" => {
            let deg = angle(parsed)?;
            Some(vec![decl("transform-op-rotate-x", &deg)])
        }
        "rotate-y" => {
            let deg = angle(parsed)?;
            Some(vec![decl("transform-op-rotate-y", &deg)])
        }
        "rotate-z" => {
            let deg = angle(parsed)?;
            Some(vec![decl("transform-op-rotate-z", &deg)])
        }
        "skew-x" => {
            let deg = angle(parsed)?;
            Some(vec![decl("transform-op-skew-x", &deg)])
        }
        "skew-y" => {
            let deg = angle(parsed)?;
            Some(vec![decl("transform-op-skew-y", &deg)])
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parser::parse_class;

    fn theme() -> ThemeConfig {
        let mut spacing = std::collections::HashMap::new();
        spacing.insert("4".to_string(), 16.0);
        ThemeConfig { spacing, ..Default::default() }
    }

    #[test]
    fn resolves_scale_both_axes_and_per_axis() {
        let t = theme();
        assert_eq!(
            resolve(&parse_class("scale-150"), &t),
            Some(vec![
                decl("--kb-scale-x", "scaleX(1.5)"),
                decl("--kb-scale-y", "scaleY(1.5)"),
                decl("transform", TRANSFORM_COMPOSE_CPU),
            ]),
        );
        assert_eq!(
            resolve(&parse_class("scale-x-75"), &t),
            Some(vec![decl("--kb-scale-x", "scaleX(0.75)"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
        assert_eq!(
            resolve(&parse_class("scale-[1.75]"), &t),
            Some(vec![
                decl("--kb-scale-x", "scaleX(1.75)"),
                decl("--kb-scale-y", "scaleY(1.75)"),
                decl("transform", TRANSFORM_COMPOSE_CPU),
            ]),
        );
    }

    #[test]
    fn resolves_rotate_and_skew() {
        let t = theme();
        assert_eq!(
            resolve(&parse_class("rotate-45"), &t),
            Some(vec![decl("--kb-rotate", "rotate(45deg)"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
        assert_eq!(
            resolve(&parse_class("rotate-[0.5turn]"), &t),
            Some(vec![decl("--kb-rotate", "rotate(0.5turn)"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
        assert_eq!(
            resolve(&parse_class("skew-x-12"), &t),
            Some(vec![decl("--kb-skew-x", "skewX(12deg)"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
    }

    #[test]
    fn resolves_translate_via_the_shared_spacing_scale() {
        let t = theme();
        assert_eq!(
            resolve(&parse_class("translate-x-4"), &t),
            Some(vec![decl("--kb-translate-x", "16px"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
        assert_eq!(
            resolve(&parse_class("translate-y-full"), &t),
            Some(vec![decl("--kb-translate-y", "100%"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
        assert_eq!(
            resolve(&parse_class("translate-x-[10px]"), &t),
            Some(vec![decl("--kb-translate-x", "10px"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
    }

    #[test]
    fn resolves_translate_fractions_to_a_percentage_for_the_left_half_translate_x_half_centering_trick() {
        // Fractions work on translate (`left-1/2 -translate-x-1/2`).
        let t = theme();
        assert_eq!(
            resolve(&parse_class("translate-x-1/2"), &t),
            Some(vec![decl("--kb-translate-x", "50%"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
        assert_eq!(
            resolve(&parse_class("-translate-x-1/2"), &t),
            Some(vec![decl("--kb-translate-x", "-50%"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
        assert_eq!(
            resolve(&parse_class("translate-y-1/3"), &t),
            Some(vec![decl("--kb-translate-y", "33.333333%"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
        assert_eq!(
            native_resolve(&parse_class("-translate-x-1/2"), &t),
            Some(vec![decl("transform-op-translate-x", "-50%")]),
        );
    }

    #[test]
    fn resolves_negative_rotate_and_skew_via_the_leading_dash_convention() {
        let t = theme();
        assert_eq!(
            resolve(&parse_class("-rotate-45"), &t),
            Some(vec![decl("--kb-rotate", "rotate(-45deg)"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
        assert_eq!(
            resolve(&parse_class("-skew-x-12"), &t),
            Some(vec![decl("--kb-skew-x", "skewX(-12deg)"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
        // Arbitrary angles already express negation directly in the value —
        // parsed.negative is ignored for that branch.
        assert_eq!(
            resolve(&parse_class("rotate-[-45deg]"), &t),
            Some(vec![decl("--kb-rotate", "rotate(-45deg)"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
    }

    #[test]
    fn resolves_negative_translate_via_the_leading_dash_convention() {
        let t = theme();
        assert_eq!(
            resolve(&parse_class("-translate-x-4"), &t),
            Some(vec![decl("--kb-translate-x", "-16px"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
    }

    #[test]
    fn resolves_negative_translate_via_the_leading_dash_on_an_arbitrary_value_too() {
        // translate-x/y take the leading dash on arbitrary values too.
        let t = theme();
        assert_eq!(
            resolve(&parse_class("-translate-x-[10px]"), &t),
            Some(vec![decl("--kb-translate-x", "calc(10px * -1)"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
    }

    #[test]
    fn resolves_3d_rotate_translate_and_scale() {
        let t = theme();
        assert_eq!(
            resolve(&parse_class("rotate-x-45"), &t),
            Some(vec![decl("--kb-rotate-x", "rotateX(45deg)"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
        assert_eq!(
            resolve(&parse_class("rotate-y-45"), &t),
            Some(vec![decl("--kb-rotate-y", "rotateY(45deg)"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
        assert_eq!(
            resolve(&parse_class("translate-z-4"), &t),
            Some(vec![decl("--kb-translate-z", "translateZ(16px)"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
        assert_eq!(
            resolve(&parse_class("scale-z-150"), &t),
            Some(vec![decl("--kb-scale-z", "scaleZ(1.5)"), decl("transform", TRANSFORM_COMPOSE_CPU)]),
        );
    }

    #[test]
    fn resolves_backface_visibility_and_gpu_cpu_hints() {
        let t = theme();
        assert_eq!(resolve(&parse_class("backface-hidden"), &t), Some(vec![decl("backface-visibility", "hidden")]));
        assert_eq!(resolve(&parse_class("backface-visible"), &t), Some(vec![decl("backface-visibility", "visible")]));
        assert_eq!(resolve(&parse_class("transform-gpu"), &t), Some(vec![decl("transform", TRANSFORM_COMPOSE_GPU)]));
        assert_eq!(resolve(&parse_class("transform-cpu"), &t), Some(vec![decl("transform", TRANSFORM_COMPOSE_CPU)]));
    }

    #[test]
    fn transform_gpu_swaps_translate_for_translate3d_around_the_same_bare_operand_variables() {
        // `transform-gpu` only changes the call around the same
        // `--kb-translate-x`/`--kb-translate-y` variables, so `translate-x-4 transform-gpu` keeps
        // the translation.
        assert!(TRANSFORM_COMPOSE_CPU.starts_with("translate(var(--kb-translate-x,0),var(--kb-translate-y,0))"));
        assert!(TRANSFORM_COMPOSE_GPU.starts_with("translate3d(var(--kb-translate-x,0),var(--kb-translate-y,0),0)"));
        // Beyond the translate call shape, both variants reference the
        // exact same remaining slots in the exact same order.
        let cpu_rest = TRANSFORM_COMPOSE_CPU.split_once(' ').unwrap().1;
        let gpu_rest = TRANSFORM_COMPOSE_GPU.split_once(' ').unwrap().1;
        assert_eq!(cpu_rest, gpu_rest);
    }

    #[test]
    fn resolves_perspective_and_perspective_origin() {
        let t = theme();
        assert_eq!(resolve(&parse_class("perspective-normal"), &t), Some(vec![decl("perspective", "500px")]));
        assert_eq!(resolve(&parse_class("perspective-none"), &t), Some(vec![decl("perspective", "none")]));
        assert_eq!(resolve(&parse_class("perspective-[1000px]"), &t), Some(vec![decl("perspective", "1000px")]));
        assert_eq!(resolve(&parse_class("perspective-origin-top-left"), &t), Some(vec![decl("perspective-origin", "top left")]));
    }

    #[test]
    fn resolves_transform_origin_named_and_arbitrary() {
        let t = theme();
        assert_eq!(resolve(&parse_class("origin-top-left"), &t), Some(vec![decl("transform-origin", "top left")]));
        assert_eq!(resolve(&parse_class("origin-[10px_20px]"), &t), Some(vec![decl("transform-origin", "10px 20px")]));
    }

    #[test]
    fn resolves_transform_style_and_zoom() {
        let t = theme();
        assert_eq!(resolve(&parse_class("transform-3d"), &t), Some(vec![decl("transform-style", "preserve-3d")]));
        assert_eq!(resolve(&parse_class("transform-flat"), &t), Some(vec![decl("transform-style", "flat")]));
        assert_eq!(resolve(&parse_class("zoom-75"), &t), Some(vec![decl("zoom", "75%")]));
        assert_eq!(resolve(&parse_class("zoom-[1.1]"), &t), Some(vec![decl("zoom", "1.1")]));
    }

    #[test]
    fn native_resolves_translate_scale_rotate_and_skew_as_bare_op_markers() {
        let t = theme();
        assert_eq!(native_resolve(&parse_class("translate-x-4"), &t), Some(vec![decl("transform-op-translate-x", "16px")]));
        assert_eq!(native_resolve(&parse_class("-translate-y-4"), &t), Some(vec![decl("transform-op-translate-y", "-16px")]));
        assert_eq!(
            native_resolve(&parse_class("scale-150"), &t),
            Some(vec![decl("transform-op-scale-x", "1.5"), decl("transform-op-scale-y", "1.5")]),
        );
        assert_eq!(native_resolve(&parse_class("scale-x-75"), &t), Some(vec![decl("transform-op-scale-x", "0.75")]));
        assert_eq!(native_resolve(&parse_class("rotate-45"), &t), Some(vec![decl("transform-op-rotate", "45deg")]));
        assert_eq!(native_resolve(&parse_class("rotate-x-45"), &t), Some(vec![decl("transform-op-rotate-x", "45deg")]));
        assert_eq!(native_resolve(&parse_class("rotate-z-90"), &t), Some(vec![decl("transform-op-rotate-z", "90deg")]));
        assert_eq!(native_resolve(&parse_class("skew-x-12"), &t), Some(vec![decl("transform-op-skew-x", "12deg")]));
    }

    #[test]
    fn native_resolves_transform_none_sentinel_and_backface_visibility() {
        let t = theme();
        assert_eq!(native_resolve(&parse_class("transform-none"), &t), Some(vec![decl("transform-op-none", "1")]));
        assert_eq!(native_resolve(&parse_class("backface-hidden"), &t), Some(vec![decl("backface-visibility", "hidden")]));
        assert_eq!(native_resolve(&parse_class("backface-visible"), &t), Some(vec![decl("backface-visibility", "visible")]));
    }

    #[test]
    fn native_resolve_excludes_z_axis_perspective_origin_and_gpu_cpu_hints() {
        let t = theme();
        assert_eq!(native_resolve(&parse_class("translate-z-4"), &t), None);
        assert_eq!(native_resolve(&parse_class("scale-z-150"), &t), None);
        assert_eq!(native_resolve(&parse_class("perspective-normal"), &t), None);
        assert_eq!(native_resolve(&parse_class("perspective-origin-top-left"), &t), None);
        assert_eq!(native_resolve(&parse_class("origin-top-left"), &t), None);
        assert_eq!(native_resolve(&parse_class("transform-gpu"), &t), None);
        assert_eq!(native_resolve(&parse_class("transform-cpu"), &t), None);
    }
}
