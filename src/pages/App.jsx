import React, { useCallback, useEffect, useState } from 'react';
import Header from '../components/Header/Header';
import LoginForm from '../components/LoginForm';
import Dashboard from '../dashboard/Dashboard';
import { hasPasswordLogin, onAuthChange, signOut } from '../services/AuthService';
import { fullSync } from '../services/SyncService';
import { syncFit } from '../services/FitSync';
import { canReadDriveSilently, importFromDrive } from '../services/DriveImport';
import { isHealthConnectApp } from '../services/HealthConnect';
import { trackSource } from '../services/SyncStatus';
import { PRIVACY_URL, TERMS_URL } from '../utils/legal';

const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`;

/** Résumé d'un import, pour le message affiché après la synchro. */
const importMessage = (result) =>
  `${result.source} : ${plural(result.days, 'jour')}, ${plural(result.sessions, 'séance')}`
  + `${result.weights ? `, ${plural(result.weights, 'pesée')}` : ''} lus.`;

/**
 * L'application : un tableau de bord (poids, composition, activité).
 * Les données viennent de Health Connect dans l'APK ; le site les reçoit par
 * le compte, ou les lit dans le dossier Health Sync, Google Health ou Google Fit.
 * Chaque lecture passe par trackSource, qui note son résultat par source.
 */
export default function App() {
  const [user, setUser] = useState(null);
  const [showLogin, setShowLogin] = useState(false);
  // Incrémenté quand les données locales changent hors du tableau de bord.
  const [dataVersion, setDataVersion] = useState(0);
  const bump = useCallback(() => setDataVersion((v) => v + 1), []);
  // Nombre de lectures automatiques en cours : l'écran affiche « Lecture en cours… ».
  const [reading, setReading] = useState(0);

  /** Lecture lancée sans clic : état noté par source, erreur gardée pour l'onglet Données. */
  const readSilently = useCallback((source, action) => {
    setReading((n) => n + 1);
    trackSource(source, action)
      .catch((error) => console.warn(`[${source}] lecture automatique :`, error?.message))
      .finally(() => {
        setReading((n) => n - 1);
        bump();
      });
  }, [bump]);

  /** Synchro du compte : une erreur renvoyée devient une erreur levée. */
  const syncAccount = async () => {
    const result = await fullSync();
    if (!result.success) throw new Error(result.error);
    return result;
  };

  // Compte : à la connexion, reçoit puis envoie les données.
  useEffect(() => onAuthChange((u) => {
    setUser(u);
    if (!u) return;
    setShowLogin(false);
    readSilently('account', syncAccount);
  }), [readSilently]); // eslint-disable-line react-hooks/exhaustive-deps

  // APK : lecture de Health Connect à l'ouverture, sans demande d'autorisation.
  useEffect(() => {
    if (!isHealthConnectApp()) return;
    // Sans autorisation déjà donnée, syncFit renvoie null : rien n'est noté.
    syncFit({ prompt: false })
      .then((result) => { if (result) readSilently('healthConnect', async () => result); })
      .catch((error) => readSilently('healthConnect', async () => { throw error; }));
  }, [readSilently]);

  // Site : lecture du dossier Health Sync à l'ouverture quand le lien et la clé
  // sont connus (aucune fenêtre Google), au plus une fois par quart d'heure.
  useEffect(() => {
    if (isHealthConnectApp() || !canReadDriveSilently()) return;
    const KEY = 'pfl_drive_autosync_at';
    let last = 0;
    try { last = Number(sessionStorage.getItem(KEY)) || 0; } catch { /* stockage indisponible */ }
    if (Date.now() - last < 15 * 60 * 1000) return;
    try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* idem */ }
    readSilently('healthSync', importFromDrive);
  }, [readSilently]);

  // Échap ferme la fenêtre de connexion.
  useEffect(() => {
    if (!showLogin) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setShowLogin(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showLogin]);

  /**
   * Bouton « Synchroniser » : lit toutes les sources qui ne demandent pas de
   * fenêtre Google. APK : Health Connect, puis le compte. Site : le compte et
   * le dossier Health Sync (lien et clé connus).
   */
  const handleSync = async () => {
    const steps = [];
    if (isHealthConnectApp()) {
      steps.push(['healthConnect', async () => {
        const result = await syncFit({ prompt: true });
        return result ? importMessage(result) : 'Health Connect : accès non donné.';
      }]);
    } else if (canReadDriveSilently()) {
      steps.push(['healthSync', async () => {
        const result = await importFromDrive();
        return `Health Sync : ${plural(result.sessions, 'nouvelle séance').replace('nouvelle séances', 'nouvelles séances')}.`;
      }]);
    }
    if (user) steps.push(['account', async () => { await syncAccount(); return 'Compte à jour.'; }]);

    if (!steps.length) {
      setShowLogin(true);
      return 'Connectez-vous pour recevoir les données de votre téléphone.';
    }

    const done = [];
    const failed = [];
    for (const [source, action] of steps) {
      try {
        done.push(await trackSource(source, action));
      } catch (error) {
        failed.push(error.message);
      }
    }
    if (failed.length && !done.length) throw new Error(failed.join(' '));
    return [...done, ...(failed.length ? [`Une source est en erreur : voir l'onglet Données.`] : [])].join(' ');
  };

  const handleGoogleFit = () => trackSource('googleFit', async () => {
    const result = await syncFit({ prompt: true });
    return result ? importMessage(result) : undefined;
  });

  const handleAccount = async () => {
    if (!user) {
      setShowLogin(true);
      return;
    }
    if (window.confirm('Se déconnecter du compte ? Les données restent sur cet appareil.')) {
      await signOut();
      setUser(null);
    }
  };

  return (
    <div className="fit-app">
      <Header user={user} onAccountClick={handleAccount} />

      <main>
        <Dashboard
          dataVersion={dataVersion}
          signedIn={!!user}
          account={user ? { email: user.email || '', hasPassword: hasPasswordLogin(user) } : null}
          onSync={handleSync}
          onLogin={() => setShowLogin(true)}
          syncing={reading > 0}
          onGoogleFit={isHealthConnectApp() ? null : handleGoogleFit}
        />
      </main>

      <footer className="fit-footer">
        <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">Politique de confidentialité</a>
        <a href={TERMS_URL} target="_blank" rel="noopener noreferrer">Conditions d'utilisation</a>
      </footer>

      {showLogin && !user && (
        <div className="fit-modal" role="dialog" aria-modal="true" aria-label="Connexion au compte" onClick={() => setShowLogin(false)}>
          <div className="fit-modal-box" onClick={(e) => e.stopPropagation()}>
            <LoginForm onClose={() => setShowLogin(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
