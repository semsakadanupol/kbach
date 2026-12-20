//! The JNI bridge for Android, like lib.rs's wasm exports: it converts JNI strings and calls the
//! same functions, so there's no second copy of the logic.
//!
//! Compiled for Android only (see the `jni` dependency under `[target.'cfg(target_os =
//! "android")'.dependencies]` in Cargo.toml).
//!
//! The Java package is `com.kbachnative`, with no underscore: JNI writes "_" in names as "_1",
//! which is easy to get wrong by hand.
//!
//! The exports are `nativeGenerateCss` and `nativeResolveStyle`, not `generateCss` and
//! `resolveStyle`: KbachModule.kt overrides Codegen's `generateCss`/`resolveStyle`, and
//! `@JvmStatic` companion functions with the same names would clash in bytecode. JNI binds by the
//! extern's name, so these `#[no_mangle]` names must match KbachModule.kt.

use crate::resolve_class_string;
use crate::resolve_style::resolve_style_json;
use jni::errors::Result;
use jni::objects::{JClass, JObject, JString};
use jni::sys::{jboolean, jdouble, jstring};
use jni::{Env, EnvUnowned, Outcome};

/// A JNI string as a Rust `String`. One that can't be read becomes empty instead of failing.
fn read(env: &Env, s: &JString) -> String {
    s.try_to_string(env).unwrap_or_default()
}

/// Runs `resolve` with an `Env` and returns its text as a `jstring`, or null on a JNI error.
///
/// `resolve` runs inside `catch_unwind`: a panic crossing an `extern "system"` boundary kills
/// the Android app. A panic in the engine returns an empty string; `with_env` also catches any
/// other panic, which returns null.
fn to_java<'local>(unowned: &mut EnvUnowned<'local>, resolve: impl FnOnce(&mut Env<'local>) -> String) -> jstring {
    let outcome = unowned
        .with_env(|env| -> Result<jstring> {
            let text = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| resolve(env))).unwrap_or_default();
            Ok(JObject::from(env.new_string(text)?).into_raw())
        })
        .into_outcome();
    match outcome {
        Outcome::Ok(s) => s,
        _ => std::ptr::null_mut(),
    }
}

#[no_mangle]
pub extern "system" fn Java_com_kbachnative_KbachModule_nativeGenerateCss<'local>(
    mut env: EnvUnowned<'local>,
    _class: JClass<'local>,
    class_string: JString<'local>,
    theme_json: JString<'local>,
) -> jstring {
    to_java(&mut env, |env| resolve_class_string(&read(env, &class_string), &read(env, &theme_json)))
}

/// Returns a JSON style object (`{ "display": "flex", "backgroundColor": "#3b82f6" }`) instead of
/// CSS, for a React Native `style` prop. See resolve_style.rs. `color_scheme` ("light" or "dark")
/// turns `dark:` on, `pressed` (only from Pressable) turns `active:` on, and `width` (the window
/// width) picks the `sm:` to `2xl:` breakpoints.
#[no_mangle]
pub extern "system" fn Java_com_kbachnative_KbachModule_nativeResolveStyle<'local>(
    mut env: EnvUnowned<'local>,
    _class: JClass<'local>,
    class_string: JString<'local>,
    theme_json: JString<'local>,
    color_scheme: JString<'local>,
    pressed: jboolean,
    width: jdouble,
) -> jstring {
    to_java(&mut env, |env| {
        resolve_style_json(&read(env, &class_string), &read(env, &theme_json), &read(env, &color_scheme), pressed, width)
    })
}
