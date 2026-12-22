import React from 'react';
import { HeartPulse } from 'lucide-react';
import { SHORTCUT_URL } from '../services/AppleHealth';
import { dayDate } from '../services/FitMetrics';

const fmt = (value, decimals = 0) => Number(value).toLocaleString('fr-FR', { maximumFractionDigits: decimals });

/** Mesures reçues d'un raccourci iPhone : à vérifier, puis à enregistrer. */
export function AppleHealthReceived({ data, onSave, onDismiss }) {
  const parts = [
    data.steps != null && `${fmt(data.steps)} pas`,
    data.activeKcal != null && `${fmt(data.activeKcal)} kcal actives`,
    data.km != null && `${fmt(data.km, 1)} km`,
    data.weight != null && `${fmt(data.weight, 1)} kg`,
    data.weight != null && data.bodyFat != null && `${fmt(data.bodyFat, 1)} % de graisse`,
  ].filter(Boolean);
  return (
    <section className="db-card db-setup" aria-labelledby="ah-title">
      <h2 id="ah-title">{data.empty ? 'Aucune mesure lisible' : 'Mesures reçues d\'Apple Santé'}</h2>
      {data.empty ? (
        <p>Le raccourci a ouvert le site sans valeur utilisable. Vérifiez l'adresse dans l'action « Ouvrir les URL ».</p>
      ) : (
        <p>{dayDate(data.day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} : <strong>{parts.join(' · ')}</strong></p>
      )}
      <div className="db-setup-actions">
        {!data.empty && <button type="button" className="db-btn primary" onClick={onSave}>Enregistrer</button>}
        <button type="button" className="db-btn" onClick={onDismiss}>{data.empty ? 'Fermer' : 'Ignorer'}</button>
      </div>
    </section>
  );
}

/** Mode d'emploi du raccourci, dans l'onglet Données. */
export function AppleHealthSource() {
  return (
    <li className="src-block">
      <HeartPulse size={20} className="src-icon" aria-hidden="true" />
      <div className="src-copy">
        <strong>iPhone : Apple Santé</strong>
        <p>
          Un site web ne peut pas lire Apple Santé. L'app Raccourcis de l'iPhone le peut : elle lit vos mesures du
          jour et ouvre ce site avec. Pas, calories, distance et poids ; pas les séances.
        </p>
        <details className="src-steps">
          <summary>Créer le raccourci</summary>
          <ol>
            <li>Dans l'app Raccourcis, créez un raccourci et ajoutez « Rechercher des échantillons de santé » : type Pas, date de début : aujourd'hui.</li>
            <li>Ajoutez « Calculer des statistiques » : Somme. Puis « Arrondir le nombre ».</li>
            <li>Refaites les deux étapes pour l'énergie active (en kcal) et la distance à pied (en km).</li>
            <li>Pour le poids : même recherche, type Poids, triée par date, la plus récente d'abord, limitée à 1.</li>
            <li>Ajoutez « Ouvrir les URL » avec l'adresse ci-dessous ; remplacez chaque mot entre crochets par le résultat de l'étape. Retirez ce que vous ne mesurez pas.</li>
            <li>Lancez le raccourci, autorisez l'accès à Santé, puis touchez « Enregistrer » sur le site.</li>
          </ol>
          <code className="src-code">{SHORTCUT_URL}</code>
          <p>
            Le site s'ouvre dans Safari : connectez-vous-y à votre compte pour retrouver les mesures partout.
            Avec une Apple Watch, l'iPhone et la montre peuvent compter les mêmes pas : dans la recherche, ajoutez
            le filtre « Source » et gardez un seul appareil.
          </p>
        </details>
      </div>
    </li>
  );
}
