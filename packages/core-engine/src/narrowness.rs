//! How narrow a class is: `pl-8` (one side) is narrower than `px-4` (two), which is narrower than
//! `p-4` (all). When an element has both, the narrower one wins, whatever their order and whichever
//! the site used first.
//!
//! It only decides between classes with the same variants, and says nothing about two classes of
//! the same kind (`p-4 p-8`). On the web it's a tiny part of a rule's `order` (css.rs); on native a
//! part of the specificity (resolve_style.rs). react-native/src/jsEngine/narrowness.ts is a copy.

use crate::parser::ParsedClass;

/// A class with no wider or narrower one: all of it.
pub const PLAIN: u8 = 2;
/// Above every narrowness.
pub const LIMIT: u8 = 10;

const AXIS: u8 = PLAIN + 1;
const SIDE: u8 = PLAIN + 2;
/// `border-2` also writes a solid style, so each `border-dashed` comes after every width.
const STYLE: u8 = 3;

pub fn narrowness(parsed: &ParsedClass) -> u8 {
    let utility = parsed.utility.as_str();
    if matches!(utility, "border" | "border-x" | "border-y" | "border-t" | "border-r" | "border-b" | "border-l" | "border-s" | "border-e" | "border-bs" | "border-be")
        && !parsed.is_arbitrary
        && matches!(parsed.value.as_deref(), Some("solid" | "dashed" | "dotted" | "double" | "hidden" | "none"))
    {
        return STYLE + reach(utility);
    }
    reach(utility)
}

fn reach(utility: &str) -> u8 {
    match utility {
        // several things at once, each of which a class of its own can change
        "sr-only" | "not-sr-only" | "container" | "truncate" | "line-clamp" => 0,
        // from the parent: a child's own margin or border wins. The line's style after its width,
        // which writes a solid one
        "divide-solid" | "divide-dashed" | "divide-dotted" | "divide-double" | "divide-none" => 1,
        _ if utility.starts_with("divide-") || utility.starts_with("space-") => 0,

        "px" | "py" | "mx" | "my" | "scroll-px" | "scroll-py" | "scroll-mx" | "scroll-my" | "inset-x" | "inset-y" | "border-x" | "border-y" => AXIS,
        "rounded-t" | "rounded-r" | "rounded-b" | "rounded-l" | "rounded-s" | "rounded-e" => AXIS,
        "gap-x" | "gap-y" | "border-spacing-x" | "border-spacing-y" | "overflow-x" | "overflow-y" | "overscroll-x" | "overscroll-y" => AXIS,
        "translate-x" | "translate-y" | "translate-z" | "scale-x" | "scale-y" | "scale-z" | "skew-x" | "skew-y" => AXIS,
        // one part of size-*, flex-*, col-span-* (and row-span-*), text-sm/6
        "w" | "h" | "grow" | "shrink" | "basis" | "col-start" | "col-end" | "row-start" | "row-end" | "leading" => AXIS,
        // one direction of place-items-*, place-content-*, place-self-*
        "justify-items" | "justify-self" | "content" => AXIS,
        _ if ["items-", "justify-", "content-", "self-"].iter().any(|one| utility.starts_with(one)) => AXIS,

        "pt" | "pr" | "pb" | "pl" | "ps" | "pe" | "pbs" | "pbe" | "mt" | "mr" | "mb" | "ml" | "ms" | "me" | "mbs" | "mbe" => SIDE,
        "scroll-pt" | "scroll-pr" | "scroll-pb" | "scroll-pl" | "scroll-ps" | "scroll-pe" | "scroll-pbs" | "scroll-pbe" => SIDE,
        "scroll-mt" | "scroll-mr" | "scroll-mb" | "scroll-ml" | "scroll-ms" | "scroll-me" | "scroll-mbs" | "scroll-mbe" => SIDE,
        "top" | "right" | "bottom" | "left" | "start" | "end" | "inset-s" | "inset-e" | "inset-bs" | "inset-be" => SIDE,
        "border-t" | "border-r" | "border-b" | "border-l" | "border-s" | "border-e" | "border-bs" | "border-be" => SIDE,
        "rounded-tl" | "rounded-tr" | "rounded-br" | "rounded-bl" | "rounded-ss" | "rounded-se" | "rounded-ee" | "rounded-es" => SIDE,
        _ => PLAIN,
    }
}
