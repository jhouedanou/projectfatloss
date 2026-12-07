package com.houedanou.fatloss

import android.Manifest
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

/**
 * Ce que l'application montre hors de son écran :
 *   - la notification de la séance guidée (écran verrouillé) : showSession,
 *     clearSession, événement « sessionAction » (boutons Pause et Passer) ;
 *   - le widget du bureau : updateWidget ;
 *   - l'onglet à ouvrir quand on arrive par le widget ou la notification :
 *     événement « openTab ».
 */
@CapacitorPlugin(
    name = "DeviceSurfaces",
    permissions = [Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS])]
)
class DeviceSurfacesPlugin : Plugin() {

    override fun load() {
        SessionService.listener = { action ->
            notifyListeners("sessionAction", JSObject().put("action", action))
        }
        announceTab(activity?.intent)
    }

    override fun handleOnNewIntent(intent: Intent?) {
        super.handleOnNewIntent(intent)
        announceTab(intent)
    }

    override fun handleOnDestroy() {
        SessionService.listener = null
        super.handleOnDestroy()
    }

    /** Arrivée par le widget ou la notification : la page ouvre l'onglet demandé. */
    private fun announceTab(intent: Intent?) {
        val tab = intent?.getStringExtra(SessionService.EXTRA_TAB) ?: return
        intent.removeExtra(SessionService.EXTRA_TAB)
        notifyListeners("openTab", JSObject().put("tab", tab), true)
    }

    private fun notificationsAllowed(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || getPermissionState("notifications") == PermissionState.GRANTED

    /** Android 13 et plus : demande une fois le droit d'afficher des notifications. */
    @PluginMethod
    fun requestNotifications(call: PluginCall) {
        if (notificationsAllowed()) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        requestPermissionForAlias("notifications", call, "notificationsResult")
    }

    @PermissionCallback
    private fun notificationsResult(call: PluginCall) {
        call.resolve(JSObject().put("granted", notificationsAllowed()))
    }

    /** Affiche ou met à jour la notification de la séance guidée. */
    @PluginMethod
    fun showSession(call: PluginCall) {
        val intent = Intent(context, SessionService::class.java).setAction(SessionService.ACTION_SHOW)
            .putExtra("title", call.getString("title") ?: "Séance")
            .putExtra("text", call.getString("text") ?: "")
            .putExtra("shortText", call.getString("shortText") ?: "")
            .putExtra("paused", call.getBoolean("paused", false) ?: false)
            .putExtra("endsAtMs", (call.getDouble("endsAtMs") ?: 0.0).toLong())
            .putExtra("max", call.getInt("max") ?: 0)
            .putExtra("progress", call.getInt("progress") ?: 0)
        try {
            ContextCompat.startForegroundService(context, intent)
            call.resolve()
        } catch (error: Exception) {
            call.reject("Notification de séance impossible : ${error.message}")
        }
    }

    /** Retire la notification de la séance. */
    @PluginMethod
    fun clearSession(call: PluginCall) {
        try {
            context.startService(Intent(context, SessionService::class.java).setAction(SessionService.ACTION_STOP))
        } catch (error: Exception) {
            context.stopService(Intent(context, SessionService::class.java))
        }
        call.resolve()
    }

    /** Range les textes du widget du bureau et le redessine. */
    @PluginMethod
    fun updateWidget(call: PluginCall) {
        val editor = context.getSharedPreferences(StatsWidgetProvider.PREFS, Context.MODE_PRIVATE).edit()
        for (key in StatsWidgetProvider.KEYS) editor.putString(key, call.getString(key) ?: "")
        editor.apply()
        StatsWidgetProvider.refresh(context)
        call.resolve()
    }
}
