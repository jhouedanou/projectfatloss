/**
 * Ce que l'application Android montre hors de son écran (plugin
 * DeviceSurfacesPlugin.kt) :
 *   - la notification de la séance guidée, visible sur l'écran verrouillé ;
 *   - le widget du bureau.
 * Sur le site, rien de tout cela n'existe : chaque fonction ne fait rien.
 */
import { registerPlugin } from '@capacitor/core';
import { isHealthConnectApp } from './HealthConnect';

const DeviceSurfaces = registerPlugin('DeviceSurfaces');

const available = () => isHealthConnectApp();
const quiet = (promise) => Promise.resolve(promise).catch(() => {});

/** Android 13 et plus : demande une fois le droit d'afficher des notifications. */
export const requestSessionNotifications = () => (available() ? quiet(DeviceSurfaces.requestNotifications()) : Promise.resolve());

/**
 * Affiche ou met à jour la notification de la séance.
 * @param {{ title:string, text:string, shortText:string, paused:boolean, endsAtMs:number, max:number, progress:number }} state
 *   endsAtMs : fin de l'étape (compte à rebours tenu par Android) ; max et progress : barre de progression
 */
export const showSessionNotification = (state) => (available() ? quiet(DeviceSurfaces.showSession(state)) : Promise.resolve());

export const clearSessionNotification = () => (available() ? quiet(DeviceSurfaces.clearSession()) : Promise.resolve());

/**
 * Écoute les boutons de la notification.
 * @param {(action:'toggle'|'skip') => void} handler
 * @returns {() => void} pour arrêter d'écouter
 */
export function onSessionAction(handler) {
  if (!available()) return () => {};
  const handle = DeviceSurfaces.addListener('sessionAction', (event) => handler(event?.action));
  return () => { quiet(Promise.resolve(handle).then((h) => h?.remove?.())); };
}

/**
 * Arrivée par le widget ou la notification : onglet à ouvrir.
 * @param {(tab:string) => void} handler
 */
export function onOpenTab(handler) {
  if (!available()) return () => {};
  const handle = DeviceSurfaces.addListener('openTab', (event) => event?.tab && handler(event.tab));
  return () => { quiet(Promise.resolve(handle).then((h) => h?.remove?.())); };
}

/**
 * Textes du widget du bureau.
 * @param {{ weight, weightDetail, fat, fatDetail, day, activity, circuits, circuitDoneDay, exerciseDays, exerciseGoal }} texts - tous des textes ;
 *   exerciseDays : jours d'exercice des 30 derniers jours, séparés par « | »
 */
export const updateStatsWidget = (texts) => (available() ? quiet(DeviceSurfaces.updateWidget(texts)) : Promise.resolve());
