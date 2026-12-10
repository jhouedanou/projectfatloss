/**
 * État de chaque source de données : dernière lecture, réussite ou erreur.
 * Gardé dans `fit_meta.sources` (FitStore), pour que l'écran dise quelle
 * source a été lue, quand, et quoi faire après une erreur.
 */

import { getFitMeta, setFitMeta } from './FitStore';

/** Sources connues, dans l'ordre d'affichage. */
export const SOURCE_LABELS = {
  account: 'Compte',
  healthConnect: 'Health Connect',
  healthSync: 'Health Sync',
  googleHealth: 'Google Health',
  googleFit: 'Google Fit',
};

/** { [source]: { at, ok, message } } */
export const getSources = () => getFitMeta().sources || {};

export function recordSource(key, { ok, message = '' }) {
  if (!SOURCE_LABELS[key]) return;
  setFitMeta({ sources: { ...getSources(), [key]: { at: Date.now(), ok: !!ok, message: ok ? '' : message } } });
}

// Messages techniques → cause et action, en français.
const EXPLANATIONS = [
  // Erreurs Google Drive : DriveImport donne déjà la cause et l'action.
  [/^Google Drive \(/, null],
  // Health Connect : lecture refusée alors que l'accès semblait donné.
  [/Health Connect.*(background|foreground)/i,
    "Health Connect refuse la lecture quand l'application n'est pas à l'écran. Gardez l'application ouverte, puis appuyez sur « Lire »."],
  [/Autorisation Health Connect manquante/i,
    "Health Connect refuse la lecture. Ouvrez Health Connect → Autorisations des applis → Project Fat Loss, cochez « Tout autoriser », puis appuyez sur « Lire »."],
  [/disallowed OAuth scope/i,
    "Google Health refuse cette connexion : le jeton porte une autorisation qu'il n'accepte pas. Réessayez. Si l'erreur revient, vérifiez dans Google Cloud, page « Data Access », que les deux autorisations Google Health sont ajoutées."],
  [/popup_closed|popup_failed_to_open|access_denied|user_cancel/i,
    'Connexion Google annulée. Réessayez et acceptez les autorisations demandées.'],
  [/failed to fetch|networkerror|load failed|network request failed|ne répond pas/i,
    "Le service ne répond pas. Vérifiez la connexion Internet, puis réessayez."],
  [/missing or insufficient permissions|permission[-_ ]denied/i,
    "Le compte refuse l'accès aux données. Déconnectez-vous, reconnectez-vous, puis réessayez."],
  [/quota|rate limit|429/i,
    'Trop de demandes en peu de temps. Réessayez dans quelques minutes.'],
  [/origin_mismatch/i,
    "Ce site n'est pas autorisé pour la connexion Google. Ajoutez son adresse aux origines autorisées du client OAuth, dans Google Cloud."],
];

/** Message d'erreur lisible : la cause, puis ce qu'il faut faire. */
export function explainError(error) {
  const raw = String(error?.message || error || '').trim();
  const hit = EXPLANATIONS.find(([pattern]) => pattern.test(raw));
  if (hit) return hit[1] ?? raw;
  return raw || 'La lecture a échoué, sans autre précision. Réessayez.';
}

/**
 * Lance la lecture d'une source et note son résultat. En cas d'échec,
 * l'erreur relancée porte le message expliqué.
 */
export async function trackSource(key, action) {
  try {
    const result = await action();
    recordSource(key, { ok: true });
    return result;
  } catch (error) {
    const message = explainError(error);
    recordSource(key, { ok: false, message });
    throw new Error(message);
  }
}
