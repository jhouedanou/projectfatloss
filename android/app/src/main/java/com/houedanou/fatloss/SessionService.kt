package com.houedanou.fatloss

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import androidx.core.app.NotificationCompat

/**
 * Notification de la séance guidée, visible sur l'écran verrouillé.
 *
 * C'est un service de premier plan : tant qu'il tourne, Android ne met pas
 * l'application en sommeil, et le minuteur de la séance continue téléphone
 * verrouillé. La notification porte le nom de l'exercice, un compte à rebours
 * géré par Android (il avance seul chaque seconde), une barre de progression
 * et deux boutons. Ce sont des éléments standards : les applications qui
 * lisent les notifications (capsule autour de la caméra, « Live Updates »
 * d'Android 16) peuvent les afficher.
 */
class SessionService : Service() {

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_SHOW -> show(intent.extras ?: Bundle())
            ACTION_TOGGLE, ACTION_SKIP -> listener?.invoke(if (intent.action == ACTION_TOGGLE) "toggle" else "skip")
            else -> stop()
        }
        return START_NOT_STICKY
    }

    private fun show(data: Bundle) {
        val notification = build(this, data)
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
        } catch (error: Exception) {
            // Premier plan refusé : la notification simple reste affichée.
            try {
                (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(NOTIFICATION_ID, notification)
            } catch (ignored: Exception) {
            }
        }
    }

    private fun stop() {
        stopForeground(STOP_FOREGROUND_REMOVE)
        (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(NOTIFICATION_ID)
        stopSelf()
    }

    companion object {
        const val ACTION_SHOW = "com.houedanou.fatloss.session.SHOW"
        const val ACTION_TOGGLE = "com.houedanou.fatloss.session.TOGGLE"
        const val ACTION_SKIP = "com.houedanou.fatloss.session.SKIP"
        const val ACTION_STOP = "com.houedanou.fatloss.session.STOP"
        const val EXTRA_TAB = "tab"
        private const val CHANNEL_ID = "session"
        private const val NOTIFICATION_ID = 4201

        /** Reçoit « toggle » ou « skip » quand un bouton de la notification est touché. */
        @Volatile
        var listener: ((String) -> Unit)? = null

        private fun ensureChannel(context: Context) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (manager.getNotificationChannel(CHANNEL_ID) != null) return
            val channel = NotificationChannel(CHANNEL_ID, "Séance en cours", NotificationManager.IMPORTANCE_LOW)
            channel.description = "Exercice en cours, compte à rebours, boutons Pause et Passer."
            channel.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            channel.setShowBadge(false)
            manager.createNotificationChannel(channel)
        }

        private fun servicePending(context: Context, action: String, requestCode: Int): PendingIntent =
            PendingIntent.getService(
                context,
                requestCode,
                Intent(context, SessionService::class.java).setAction(action),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

        fun build(context: Context, data: Bundle): Notification {
            ensureChannel(context)
            val paused = data.getBoolean("paused", false)
            val endsAt = data.getLong("endsAtMs", 0L)
            val max = data.getInt("max", 0)
            val progress = data.getInt("progress", 0)
            val shortText = data.getString("shortText") ?: ""

            val open = PendingIntent.getActivity(
                context,
                0,
                Intent(context, MainActivity::class.java)
                    .putExtra(EXTRA_TAB, "seance")
                    .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val builder = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_session)
                .setContentTitle(data.getString("title") ?: "Séance")
                .setContentText(data.getString("text") ?: "")
                .setSubText(if (paused) "En pause" else shortText)
                .setContentIntent(open)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setCategory(NotificationCompat.CATEGORY_WORKOUT)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setColor(0xFFC9271D.toInt())
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .addAction(0, if (paused) "Reprendre" else "Pause", servicePending(context, ACTION_TOGGLE, 1))
                .addAction(0, "Passer", servicePending(context, ACTION_SKIP, 2))

            // Compte à rebours tenu par Android : il descend seul, même écran verrouillé.
            if (!paused && endsAt > 0L) {
                builder.setWhen(endsAt).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
            } else {
                builder.setShowWhen(false)
            }
            if (max > 0) builder.setProgress(max, progress.coerceIn(0, max), false)

            // Android 16 : demande d'affichage en « Live Update » (pastille de la
            // barre d'état, écran verrouillé). Sans effet sur les versions d'avant.
            val extras = Bundle()
            extras.putBoolean("android.requestPromotedOngoing", true)
            if (shortText.isNotEmpty()) extras.putString("android.shortCriticalText", shortText)
            builder.addExtras(extras)

            return builder.build()
        }
    }
}
