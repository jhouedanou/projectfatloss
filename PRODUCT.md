# Project Fat Loss — contexte produit

## Pour qui

Une seule personne : environ 147 kg pour 1,78 m, qui veut perdre du poids sur la durée. S'entraîne chez elle (vélo d'appartement **Domyos EB900**, haltères, barre, banc). Utilise un téléphone Android (APK) et le navigateur.

## Ce que fait l'app

Un **tableau de bord** pour suivre le poids et l'activité. L'app ne guide plus de séance, ne propose plus de programme et ne note plus les repas.

Quatre onglets, en bas sur téléphone, en rangée sous l'en-tête sur grand écran. L'onglet est dans l'adresse (`#poids`…) : le bouton Retour revient à l'onglet d'avant.

| Onglet | Contenu |
|---|---|
| **Résumé** | Le poids d'abord (dernière pesée, tendance, écart sur 7 jours, rythme, reste à perdre), puis la semaine : un anneau de pas par jour, le total, et six tuiles comparées à la semaine d'avant. |
| **Poids** | Courbe de tendance et pesées, poids visé et date estimée, composition corporelle (graisse, masse grasse, muscles, viscérale, eau, protéines, masse osseuse, IMC, métabolisme de base), puis l'évolution de chaque mesure : courbe, repères (début, fin, écart, plus bas, plus haut) et liste des mesures. |
| **Activité** | Pas, sport, calories actives, distance, comparés à la période d'avant ; régularité sur 16 semaines ; tableau semaine par semaine ; séances. |
| **Données** | État de chaque source (dernière lecture, erreur expliquée, bouton pour réessayer) et réglages des sources. |

Le filtre de période (7 j, 30 j, 90 j, 1 an, tout) s'applique aux onglets Poids et Activité. En haut de chaque onglet, une ligne dit où en est la synchro (« À jour · il y a 5 min », « Lecture en cours… », « Google Health : erreur de lecture »).

## D'où viennent les données

- **APK Android** : Health Connect (pas, calories, distance, séances de toutes les applications, pesées). Lecture à l'ouverture et par le bouton « Synchroniser ».
- **Site** : un site web ne peut pas lire Health Connect. Les données arrivent du téléphone par le compte (Firebase) : il faut être connecté au même compte dans l'APK et sur le site. Import Google Fit possible tant que ce service existe (fermeture fin 2026).
- **Health Sync (Google Drive)** : séances exportées par l'application Health Sync dans le dossier « Health Sync Activités » (dossier partagé par lien + clé API Google, ou connexion Google). Les autres fichiers du dossier (pas, poids…) ne sont pas lus.
- **Google Health** (à l'essai) : pas par jour, pesées et taux de graisse par l'API `health.googleapis.com`. Demande d'activer « Google Health API » sur le projet Google Cloud ; jamais essayé sur un vrai compte.
- **Pesée** : saisie à la main ou capture d'écran de l'app de la balance oraimo, lue sur l'appareil.
- **Historique de l'ancienne app** (séances guidées, vélo coché, pas) : toujours lu, jamais modifié.

Code : `src/dashboard/` (écran, graphiques), `src/services/FitStore.js` (stockage), `FitSync.js`, `DriveImport.js`, `GoogleHealth.js` (imports), `FitMetrics.js` (calculs), `SyncService.js` (compte), `SyncStatus.js` (état et messages d'erreur par source).

## Ton

Français, vouvoiement, simple et direct. Des chiffres avec leur unité et leur période ; pas de jargon.

## Mode de design

**Operate** (outil de suivi). L'interface doit disparaître derrière la question : « est-ce que mon poids et mon activité vont dans le bon sens ? »

## Contraintes

- Thème sombre uniquement (noir pur, accent rouge `#F03D32` pour l'action principale).
- Graphiques : violet pour une mesure seule ; vélo bleu, musculation orange, marche vert d'eau, autre jaune (ordre fixe). Vert et orange restent réservés au sens « bon / à surveiller ».
- Hors-ligne d'abord : tout marche sans compte ; Firebase synchronise quand on est connecté.
- Mobile d'abord (360–412 px), deux colonnes à partir de 900 px ; APK Android (WebView Capacitor) et navigateur.
