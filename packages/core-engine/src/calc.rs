//! Reduces a `calc()`, `clamp()`, `min()` or `max()` made only of constants to one px number, so
//! `p-[calc(16px+8px)]` or `p-[clamp(1rem,2rem,3rem)]` work on native, which has no CSS engine.
//!
//! Only px, rem and plain numbers. A percentage, viewport unit, `var()` or anything else makes the
//! whole expression `None`: reducing part of it would give a wrong number. Percentages need the
//! parent's size; see `rn_style_value` in resolve_style.rs for how those are dropped with a
//! warning.

/// `raw` is the arbitrary value without its `[...]` (e.g. `calc(16px+8px)`).
pub(crate) fn reduce_constant_math(raw: &str) -> Option<f64> {
    let raw = raw.trim();
    if let Some(inner) = strip_call(raw, "calc") {
        return Evaluator::new(inner).parse_expr_to_end();
    }
    if let Some(inner) = strip_call(raw, "clamp") {
        let args = split_top_level_commas(inner);
        let [min, preferred, max] = <[&str; 3]>::try_from(args).ok()?;
        let (min, preferred, max) = (
            Evaluator::new(min).parse_expr_to_end()?,
            Evaluator::new(preferred).parse_expr_to_end()?,
            Evaluator::new(max).parse_expr_to_end()?,
        );
        // Real CSS clamp(MIN, PREFERRED, MAX) semantics: max(MIN, min(PREFERRED, MAX)).
        return Some(min.max(preferred.min(max)));
    }
    if let Some(inner) = strip_call(raw, "min") {
        return split_top_level_commas(inner)
            .into_iter()
            .map(|arg| Evaluator::new(arg).parse_expr_to_end())
            .try_fold(f64::INFINITY, |acc, v| v.map(|v| acc.min(v)));
    }
    if let Some(inner) = strip_call(raw, "max") {
        return split_top_level_commas(inner)
            .into_iter()
            .map(|arg| Evaluator::new(arg).parse_expr_to_end())
            .try_fold(f64::NEG_INFINITY, |acc, v| v.map(|v| acc.max(v)));
    }
    None
}

fn strip_call<'a>(raw: &'a str, name: &str) -> Option<&'a str> {
    let inner = raw.strip_prefix(name)?.trim_start();
    let inner = inner.strip_prefix('(')?;
    inner.strip_suffix(')')
}

/// Splits on commas outside parentheses.
fn split_top_level_commas(s: &str) -> Vec<&str> {
    let mut parts = Vec::new();
    let mut depth = 0i32;
    let mut start = 0usize;
    for (i, ch) in s.char_indices() {
        match ch {
            '(' => depth += 1,
            ')' => depth -= 1,
            ',' if depth == 0 => {
                parts.push(s[start..i].trim());
                start = i + 1;
            }
            _ => {}
        }
    }
    parts.push(s[start..].trim());
    parts
}

/// Evaluates one calc expression:
///   expr   := term (('+' | '-') term)*
///   term   := factor (('*' | '/') factor)*
///   factor := NUMBER[UNIT] | '(' expr ')'
/// Every length becomes px as it's read (rem × 16), so plain float math is enough. The depth limit
/// stops a crafted value with thousands of nested parentheses or `-` signs: on Android a stack
/// overflow aborts the app instead of panicking.
const MAX_CALC_DEPTH: usize = 64;

struct Evaluator<'a> {
    bytes: &'a [u8],
    pos: usize,
    depth: usize,
}

impl<'a> Evaluator<'a> {
    fn new(s: &'a str) -> Self {
        Evaluator { bytes: s.as_bytes(), pos: 0, depth: 0 }
    }

    fn parse_expr_to_end(mut self) -> Option<f64> {
        let value = self.expr()?;
        self.skip_ws();
        if self.pos == self.bytes.len() { Some(value) } else { None }
    }

    fn skip_ws(&mut self) {
        while self.pos < self.bytes.len() && self.bytes[self.pos].is_ascii_whitespace() {
            self.pos += 1;
        }
    }

    fn peek(&mut self) -> Option<u8> {
        self.skip_ws();
        self.bytes.get(self.pos).copied()
    }

    fn expr(&mut self) -> Option<f64> {
        let mut value = self.term()?;
        loop {
            match self.peek() {
                Some(b'+') => {
                    self.pos += 1;
                    value += self.term()?;
                }
                Some(b'-') => {
                    self.pos += 1;
                    value -= self.term()?;
                }
                _ => return Some(value),
            }
        }
    }

    fn term(&mut self) -> Option<f64> {
        let mut value = self.factor()?;
        loop {
            match self.peek() {
                Some(b'*') => {
                    self.pos += 1;
                    value *= self.factor()?;
                }
                Some(b'/') => {
                    self.pos += 1;
                    let divisor = self.factor()?;
                    if divisor == 0.0 {
                        return None;
                    }
                    value /= divisor;
                }
                _ => return Some(value),
            }
        }
    }

    fn factor(&mut self) -> Option<f64> {
        if self.depth >= MAX_CALC_DEPTH {
            return None;
        }
        self.depth += 1;
        let result = self.factor_inner();
        self.depth -= 1;
        result
    }

    fn factor_inner(&mut self) -> Option<f64> {
        match self.peek()? {
            b'(' => {
                self.pos += 1;
                let value = self.expr()?;
                if self.peek() != Some(b')') {
                    return None;
                }
                self.pos += 1;
                Some(value)
            }
            b'-' => {
                self.pos += 1;
                self.factor().map(|v| -v)
            }
            _ => self.number_with_unit(),
        }
    }

    fn number_with_unit(&mut self) -> Option<f64> {
        self.skip_ws();
        let start = self.pos;
        while self.pos < self.bytes.len() && (self.bytes[self.pos].is_ascii_digit() || self.bytes[self.pos] == b'.') {
            self.pos += 1;
        }
        if self.pos == start {
            return None;
        }
        let n: f64 = std::str::from_utf8(&self.bytes[start..self.pos]).ok()?.parse().ok()?;

        // Only px and rem; any other unit fails the whole expression.
        let unit_start = self.pos;
        while self.pos < self.bytes.len() && self.bytes[self.pos].is_ascii_alphabetic() {
            self.pos += 1;
        }
        let unit = std::str::from_utf8(&self.bytes[unit_start..self.pos]).ok()?;
        match unit {
            "" => Some(n),
            "px" => Some(n),
            "rem" => Some(n * 16.0),
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reduces_rem_to_px_at_the_16x_convention() {
        assert_eq!(reduce_constant_math("calc(1rem+8px)"), Some(24.0));
    }

    #[test]
    fn respects_multiplication_and_division_precedence() {
        assert_eq!(reduce_constant_math("calc(10px+2px*3)"), Some(16.0));
        assert_eq!(reduce_constant_math("calc(20px/2-2px)"), Some(8.0));
    }

    #[test]
    fn handles_nested_parens() {
        assert_eq!(reduce_constant_math("calc((16px+8px)*2)"), Some(48.0));
    }

    #[test]
    fn fails_to_reduce_a_percentage_operand() {
        assert_eq!(reduce_constant_math("calc(50%-0.5rem)"), None);
    }

    #[test]
    fn fails_on_division_by_zero() {
        assert_eq!(reduce_constant_math("calc(16px/0)"), None);
    }

    #[test]
    fn reduces_clamp_to_the_clamped_constant() {
        // preferred (2rem = 32px) is within [min, max] -> returns preferred.
        assert_eq!(reduce_constant_math("clamp(1rem,2rem,3rem)"), Some(32.0));
        // preferred (0.5rem = 8px) is below min (1rem = 16px) -> clamps up to min.
        assert_eq!(reduce_constant_math("clamp(1rem,0.5rem,3rem)"), Some(16.0));
        // preferred (5rem = 80px) is above max (3rem = 48px) -> clamps down to max.
        assert_eq!(reduce_constant_math("clamp(1rem,5rem,3rem)"), Some(48.0));
    }

    #[test]
    fn reduces_min_and_max_over_constant_arguments() {
        assert_eq!(reduce_constant_math("min(16px,1rem,2rem)"), Some(16.0));
        assert_eq!(reduce_constant_math("max(16px,1rem,2rem)"), Some(32.0));
    }

    #[test]
    fn returns_none_for_malformed_calc_syntax() {
        assert_eq!(reduce_constant_math("calc(16px+)"), None);
        assert_eq!(reduce_constant_math("calc(16px+8px"), None); // unbalanced parens caught by strip_call's suffix check
    }

    #[test]
    fn does_not_stack_overflow_on_pathologically_nested_parens() {
        let opens = "(".repeat(100_000);
        let closes = ")".repeat(100_000);
        let expr = format!("calc({opens}1px{closes})");
        assert_eq!(reduce_constant_math(&expr), None);
    }
}
