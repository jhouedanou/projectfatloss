import React from 'react';
import { Activity, Database, Dumbbell, House, Scale, Utensils } from 'lucide-react';

/** Onglets de l'écran, dans l'ordre de la barre. L'identifiant est aussi l'ancre de l'adresse. */
export const TABS = [
  { id: 'resume', label: 'Résumé', icon: House },
  { id: 'seance', label: 'Séance', icon: Dumbbell },
  { id: 'repas', label: 'Repas', icon: Utensils },
  { id: 'poids', label: 'Poids', icon: Scale },
  { id: 'activite', label: 'Activité', icon: Activity },
  { id: 'donnees', label: 'Données', icon: Database },
];

/** Onglet lu dans l'adresse (« #poids »), « resume » par défaut. */
export function tabFromHash(hash) {
  const id = String(hash || '').replace(/^#/, '');
  return TABS.some((tab) => tab.id === id) ? id : 'resume';
}

/**
 * Barre d'onglets : fixée en bas sur téléphone, en rangée sous l'en-tête à
 * partir de 900 px. Chaque onglet est un lien : le bouton Retour revient à
 * l'onglet d'avant, et une adresse ouvre le bon onglet.
 */
export default function TabBar({ current }) {
  return (
    <nav className="db-tabs" aria-label="Parties du tableau de bord">
      {TABS.map(({ id, label, icon: Icon }) => (
        <a
          key={id}
          href={`#${id}`}
          className={`db-tab${id === current ? ' active' : ''}`}
          aria-current={id === current ? 'page' : undefined}
        >
          <Icon size={22} aria-hidden="true" />
          <span>{label}</span>
        </a>
      ))}
    </nav>
  );
}
