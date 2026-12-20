package com.kbachnative

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.facebook.react.uimanager.ViewManager

/**
 * `BaseReactPackage`, not plain `ReactPackage`: `TurboModuleRegistry` only finds modules from
 * packages that answer `getModule(name, ...)`. Built like react-native-safe-area-context's
 * `SafeAreaContextPackage.kt`.
 *
 * Found by Android autolinking, so the app never registers it by hand.
 */
class KbachPackage : BaseReactPackage() {
    override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? {
        return if (name == NativeKbachModuleSpec.NAME) KbachModule(reactContext) else null
    }

    override fun getReactModuleInfoProvider(): ReactModuleInfoProvider {
        return ReactModuleInfoProvider {
            mapOf(
                NativeKbachModuleSpec.NAME to
                    ReactModuleInfo(
                        NativeKbachModuleSpec.NAME,
                        KbachModule::class.java.name,
                        false, // canOverrideExistingModule
                        false, // needsEagerInit
                        false, // isCxxModule
                        true, // isTurboModule
                    )
            )
        }
    }

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
        return emptyList()
    }
}
