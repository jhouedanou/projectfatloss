package com.houedanou.fatloss

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import java.time.LocalDate

/**
 * Widget du bureau : poids et tendance, graisse, jours d'exercice, activité du jour, circuit du
 * jour. Il ne lit rien lui-même : l'application lui donne ses textes à chaque
 * ouverture et à chaque synchronisation (DeviceSurfacesPlugin.updateWidget).
 * Un toucher ouvre l'application sur l'onglet Séance.
 */
class StatsWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        for (id in ids) manager.updateAppWidget(id, render(context))
    }

    companion object {
        const val PREFS = "widget_stats"
        /** Textes fournis par l'application. `circuits` : 7 noms séparés par « | », lundi d'abord. */
        val KEYS = listOf("weight", "weightDetail", "fat", "fatDetail", "day", "activity", "circuits", "circuitDoneDay", "exerciseDays", "exerciseGoal")

        fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, StatsWidgetProvider::class.java))
            for (id in ids) manager.updateAppWidget(id, render(context))
        }

        private fun render(context: Context): RemoteViews {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val text = { key: String, fallback: String -> prefs.getString(key, "")?.takeIf { it.isNotEmpty() } ?: fallback }
            val today = LocalDate.now()
            val isToday = prefs.getString("day", "") == today.toString()

            val circuits = (prefs.getString("circuits", "") ?: "").split("|")
            val circuitName = circuits.getOrNull(today.dayOfWeek.value - 1)?.takeIf { it.isNotEmpty() }
            val circuitDone = prefs.getString("circuitDoneDay", "") == today.toString()
            val circuit = when {
                circuitName == null -> "Ouvrez l'application"
                // Dimanche : pas de circuit, rien « à faire ».
                circuitName == "Repos" -> "Repos complet"
                circuitDone -> "$circuitName · fait"
                else -> "$circuitName · à faire"
            }

            // Jours d'exercice : comptés ici, pour rester justes quand le jour ou la semaine change.
            val exerciseDays = (prefs.getString("exerciseDays", "") ?: "").split("|").filter { it.isNotEmpty() }
            val monday = today.minusDays((today.dayOfWeek.value - 1).toLong()).toString()
            val monthStart = today.minusDays(29).toString()
            val weekCount = exerciseDays.count { it >= monday }
            val monthCount = exerciseDays.count { it >= monthStart }
            val goal = prefs.getString("exerciseGoal", "")?.toIntOrNull()

            val views = RemoteViews(context.packageName, R.layout.widget_stats)
            views.setTextViewText(R.id.widget_weight, text("weight", "—"))
            views.setTextViewText(R.id.widget_weight_detail, text("weightDetail", "Aucune pesée"))
            views.setTextViewText(R.id.widget_fat, text("fat", "—"))
            views.setTextViewText(R.id.widget_fat_detail, text("fatDetail", "Graisse non mesurée"))
            views.setTextViewText(R.id.widget_exercise, if (goal != null) "$weekCount/$goal j" else "$weekCount j")
            views.setTextViewText(R.id.widget_exercise_detail, "cette semaine\n$monthCount j sur 30")
            views.setTextViewText(
                R.id.widget_activity,
                if (isToday) text("activity", "Rien d'enregistré aujourd'hui") else "Ouvrez l'application pour l'activité du jour"
            )
            views.setTextViewText(R.id.widget_circuit, circuit)

            val open = PendingIntent.getActivity(
                context,
                10,
                Intent(context, MainActivity::class.java)
                    .putExtra(SessionService.EXTRA_TAB, "seance")
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_root, open)
            return views
        }
    }
}
