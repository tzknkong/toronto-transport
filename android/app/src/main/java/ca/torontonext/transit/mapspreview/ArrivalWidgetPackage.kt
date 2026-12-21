package ca.torontonext.transit.mapspreview

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

class ArrivalWidgetPackage : ReactPackage {
    override fun createNativeModules(c: ReactApplicationContext): List<NativeModule> = listOf(ArrivalWidgetModule(c))
    override fun createViewManagers(c: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}

private class ArrivalWidgetModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "ArrivalWidget"
    @ReactMethod
    fun syncChoices(json: String, promise: Promise) {
        try {
            WidgetChoices.write(context, json)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("WIDGET_CHOICES", "Could not save widget choices", e)
        }
    }
}
