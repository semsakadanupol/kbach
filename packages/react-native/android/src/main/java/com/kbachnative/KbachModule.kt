package com.kbachnative

import com.facebook.react.bridge.ReactApplicationContext

/**
 * Calls the Rust core engine (packages/core-engine) through JNI.
 *
 * A TurboModule: it extends the Codegen-generated `NativeKbachModuleSpec` (from
 * specs/NativeKbachModule.ts), which declares `resolveStyle` as a synchronous method.
 *
 * The JNI extern is a static method in the companion object, because the Rust side takes `JClass`.
 * It's named `nativeResolveStyle`, not `resolveStyle` like the override: `@JvmStatic` copies
 * companion functions onto the class, and same names clash in bytecode. The name must match the
 * `Java_com_kbachnative_KbachModule_nativeResolveStyle` export in
 * packages/core-engine/src/jni_bridge.rs.
 *
 * This lives in the package's own `android/` folder because Android autolinking only finds native
 * modules in npm dependencies, never inside the app.
 */
class KbachModule(reactContext: ReactApplicationContext) : NativeKbachModuleSpec(reactContext) {

    companion object {
        init {
            System.loadLibrary("kbach_core_engine")
        }

        @JvmStatic
        external fun nativeResolveStyle(classString: String, themeJson: String, colorScheme: String, pressed: Boolean, width: Double): String
    }

    /**
     * `colorScheme` ("light" or "dark") turns `dark:` on, `pressed` turns `active:` on, and `width`
     * (the window width) picks the `sm:` to `2xl:` breakpoints.
     */
    override fun resolveStyle(classString: String, themeJson: String, colorScheme: String, pressed: Boolean, width: Double): String {
        return nativeResolveStyle(classString, themeJson, colorScheme, pressed, width)
    }
}
