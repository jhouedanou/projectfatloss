import React from 'react';
import { CircleAlert, CircleCheck, RefreshCw } from 'lucide-react';
import { SOURCE_LABELS } from '../services/SyncStatus';

/** « il y a 5 min », « il y a 3 h », « le 12 nov. ». */
export function ago(time) {
  const minutes = Math.round((Date.now() - time) / 60000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  if (minutes < 24 * 60) return `il y a ${Math.round(minutes / 60)} h`;
  return `le ${new Date(time).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`;
}

/**
 * Ligne d'état en haut de chaque onglet : où en est la synchro, et le bouton
 * qui la relance.
 * @param {Object} sources - état par source (SyncStatus.getSources)
 * @param {boolean} reading - une lecture est en cours
 * @param {() => void} onSync
 */
export function SyncLine({ sources, reading, onSync }) {
  const states = Object.entries(sources).filter(([key]) => SOURCE_LABELS[key]);
  const failed = states.filter(([, state]) => !state.ok);
  const lastOk = Math.max(0, ...states.filter(([, state]) => state.ok).map(([, state]) => state.at));

  let text;
  let tone = 'idle';
  if (reading) {
    text = 'Lecture en cours…';
  } else if (failed.length) {
    tone = 'err';
    text = failed.length === 1 ? `${SOURCE_LABELS[failed[0][0]]} : erreur de lecture` : `${failed.length} sources en erreur`;
  } else if (lastOk) {
    tone = 'ok';
    text = `À jour · ${ago(lastOk)}`;
  } else {
    text = 'Pas encore synchronisé';
  }

  return (
    <div className="db-sync">
      <p className={`db-sync-state ${tone}`} role="status" aria-live="polite">
        {tone === 'err' && <CircleAlert size={16} aria-hidden="true" />}
        {tone === 'ok' && <CircleCheck size={16} aria-hidden="true" />}
        <span>{text}</span>
        {tone === 'err' && <a className="db-link" href="#donnees">Voir</a>}
      </p>
      <button type="button" className="db-btn" onClick={onSync} disabled={reading}>
        <RefreshCw size={16} className={reading ? 'db-spin' : ''} aria-hidden="true" />
        Synchroniser
      </button>
    </div>
  );
}

/** État d'une source dans la carte « Sources de données ». */
export function SourceState({ state }) {
  if (!state) return <p className="src-state none">Jamais lue sur cet appareil.</p>;
  if (state.ok) {
    return <p className="src-state ok"><CircleCheck size={14} aria-hidden="true" /> Lue {ago(state.at)}.</p>;
  }
  return (
    <p className="src-state err" role="alert">
      <CircleAlert size={14} aria-hidden="true" />
      <span>Erreur {ago(state.at)} : {state.message}</span>
    </p>
  );
}
