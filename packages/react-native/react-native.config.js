/**
 * Tells autolinking the Android package name. Without this it guesses it from build.gradle's
 * `namespace` (com.kbachnative.nativemodule), but the Kotlin files use `package com.kbachnative` to
 * match the JNI symbol names in packages/core-engine/src/jni_bridge.rs. The namespace must differ
 * because the app itself uses "com.kbachnative", and AGP 9+ rejects a manifest package that differs
 * from the namespace, so this override is the only fix.
 */
module.exports = {
  dependency: {
    platforms: {
      android: {
        packageImportPath: 'import com.kbachnative.KbachPackage;',
        packageInstance: 'new KbachPackage()',
      },
    },
  },
};
