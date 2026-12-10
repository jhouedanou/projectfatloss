/**
 * Programme de la semaine : deux séances par jour, du lundi au samedi.
 *
 *   - Séance 1, le matin : le circuit du jour (data/circuits.js).
 *   - Séance 2, au moins 6 h plus tard : du cardio, vélo et VR un jour sur
 *     deux. Les minutes viennent du complément visé (onglet Séance).
 *   - Dimanche : repos complet.
 *
 * Les jours de vélo suivent un circuit du haut du corps, les jours de VR un
 * circuit des jambes ou du corps entier : un muscle n'est pas chargé deux fois
 * de suite. Les jeux nommés sont ceux du casque de l'utilisateur.
 *
 * `activity` : clé de CARDIO_ACTIVITIES (services/Plan.js), mise en tête de
 * la liste du cardio et marquée « Conseillé aujourd'hui ».
 */

/** Indexé par jour de la semaine : 0 = lundi … 6 = dimanche. */
export const WEEK = [
  {
    activity: 'boxing',
    title: 'Boxe VR',
    games: ['Thrill of the Fight', 'Creed: Rise to Glory'],
    how: 'Reprises de 3 min, 1 min de pause entre deux. Effort moyen à soutenu.',
    why: 'Les jambes ont travaillé le matin : la boxe charge surtout le haut du corps et le cœur.',
  },
  {
    activity: 'bike',
    title: "Vélo d'endurance",
    games: [],
    how: 'Rythme facile et régulier : vous pouvez parler en phrases entières.',
    why: 'Épaules et pectoraux se reposent ; les jambes, reposées depuis lundi, font le travail.',
  },
  {
    activity: 'boxing',
    title: 'Combat VR en rythme',
    games: ['Les Mills Bodycombat', 'PowerBeats VR'],
    how: 'Niveau moyen : essoufflé, mais vous pouvez dire quelques mots.',
    why: 'Après le circuit corps entier, un cardio sans charge, en musique.',
  },
  {
    activity: 'bike',
    title: 'Vélo fractionné',
    games: [],
    how: '5 min faciles, puis 5 fois : 3 min fort (parler devient difficile) et 2 min faciles. 5 min faciles pour finir.',
    why: 'Le dos et les bras ont travaillé le matin ; les jambes sont reposées.',
  },
  {
    activity: 'boxing',
    title: 'Boxe VR',
    games: ['Boxing Underdog', 'Punch Fit'],
    how: 'Reprises de 3 min, 1 min de pause entre deux. Restez sur place si les jambes sont lourdes.',
    why: 'Les jambes ont travaillé le matin : la boxe charge surtout le haut du corps et le cœur.',
  },
  {
    activity: 'bike',
    title: 'Vélo long et facile',
    games: [],
    how: 'Rythme facile, sans à-coups : c\'est la séance la plus longue de la semaine.',
    why: 'Fin de semaine : beaucoup de calories, peu de fatigue avant le dimanche de repos.',
    bonus: 'En plus, si l\'envie : Shardfall, One Last Man, Fable (non comptés dans le calcul).',
  },
  {
    rest: true,
    title: 'Repos complet',
    how: 'Pas de circuit ni de cardio. Une marche tranquille de 20 à 30 min si l\'envie, sans plus.',
    why: 'Les muscles se reconstruisent pendant le repos : c\'est là qu\'on progresse.',
  },
];

/** Jour de la semaine, 0 = lundi. */
export const weekdayIndex = (date = new Date()) => (date.getDay() + 6) % 7;

/** Programme du jour. */
export const dayProgram = (date = new Date()) => WEEK[weekdayIndex(date)];

/** Rappels de récupération, affichés sous les horaires. */
export const REST_TIPS = [
  '48 h entre deux séances du même muscle : le programme de la semaine le respecte.',
  'Fatigue, courbatures fortes ou nuit courte : cochez « Jour de fatigue » ou passez l\'intensité à « Douce ».',
  'Une semaine plus douce toutes les 4 semaines : intensité « Douce » pendant 7 jours.',
  'Le dimanche, repos complet : c\'est le jour où le corps récupère le plus.',
];
