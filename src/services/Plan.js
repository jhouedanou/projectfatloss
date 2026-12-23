/**
 * Calculs de la séance du jour et de l'objectif de perte de poids.
 * Fonctions pures : aucun stockage, aucun import d'écran.
 *
 * Repères :
 *   - 1 kg de graisse ≈ 7 700 kcal ;
 *   - dépense d'un effort : kcal/min = (MET − 1) × 3,5 × poids ÷ 200. On
 *     retire 1 MET : c'est la dépense de repos, déjà comptée dans la journée.
 *   - MET (Compendium of Physical Activities) : circuit avec charges,
 *     effort soutenu : 8 ; vélo d'appartement, effort modéré : 6,8.
 *   - Cardio pour compléter : voir CARDIO_ACTIVITIES (valeurs du Compendium
 *     2024, effort modéré ; boxe VR : étude JMIR Serious Games 2024).
 */

import { isWalk } from './FitMetrics';
import { STATION_REST, WARMUP_SECONDS, roundRest } from '../data/circuits';

export const KCAL_PER_KG = 7700;
export const CIRCUIT_MET = 8;
/** Circuit du jour de fatigue (haltères de 5 kg) : effort plus doux. */
export const LIGHT_CIRCUIT_MET = 5;
export const BIKE_MET = 6.8;

/** Objectifs proposés sans poids connu, en kg par semaine. */
export const WEEKLY_GOALS = [1, 1.5, 2];
export const DEFAULT_WEEKLY_GOAL = 2;
/** Au-delà de 1 % du poids par semaine : rythme rapide, à suivre avec un médecin. */
export const FAST_PACE_SHARE = 0.01;
const GOAL_STEP = 0.5;

/**
 * Objectifs proposés : de 0,5 kg en 0,5 kg jusqu'à 1 % du poids (arrondi au
 * 0,5 inférieur), et au moins jusqu'à 1 kg. Sans poids connu : 1, 1,5 et 2 kg.
 */
export function goalChoices(weightKg) {
  if (!(weightKg > 0)) return WEEKLY_GOALS;
  const cap = Math.max(1, Math.floor((weightKg * FAST_PACE_SHARE) / GOAL_STEP) * GOAL_STEP);
  const choices = [];
  for (let kg = GOAL_STEP; kg <= cap + 1e-9; kg += GOAL_STEP) choices.push(Math.round(kg * 10) / 10);
  return choices;
}

/** Objectif ramené au plus haut choix permis par le poids. */
export function clampGoal(kgPerWeek, weightKg) {
  const choices = goalChoices(weightKg);
  const max = choices[choices.length - 1];
  return Math.min(Number(kgPerWeek) || DEFAULT_WEEKLY_GOAL, max);
}

/** Complément visé, en minutes de vélo (l'intensité en choisit une d'office). */
export const BIKE_CHOICES = [20, 30, 45];
export const DEFAULT_BIKE_MINUTES = 30;

/**
 * Activités proposées pour compléter le circuit. Effort modéré : des valeurs
 * prudentes, les montres et casques annoncent souvent plus.
 *   - vélo d'appartement, général : 6,8 (Compendium 2024, 02011) ;
 *   - boxe et combat VR : 7,6, mesuré au masque sur la boxe de Supernatural,
 *     intensité moyenne (JMIR Serious Games 2024) ; aucune étude sur Thrill of
 *     the Fight, Creed, Boxing Underdog, Punch Fit, Les Mills Bodycombat ou
 *     PowerBeats VR : la valeur sert d'estimation ;
 *   - HIIT sans sauts, effort modéré : 7 (Compendium 2024, 02210) ;
 *   - rameur, moins de 100 W, effort modéré : 5 (02071) ;
 *   - elliptique, effort modéré : 5 (02048) ;
 *   - marche rapide, 5,6 à 6,2 km/h : 4,8 (17200).
 * Ces valeurs servent tant qu'aucune séance de l'activité n'est lue dans Health
 * (voir cardioRates). `match` : mots qui rattachent une séance importée.
 * `always` : toujours visible dans la liste, même un jour où une autre est conseillée.
 * `kind` : famille des statistiques ; `hcType` : type écrit dans Health Connect.
 */
export const CARDIO_ACTIVITIES = [
  { key: 'bike', label: "Vélo d'appartement", hint: 'Ou vélo dehors', met: BIKE_MET, kind: 'bike', hcType: 'bike' },
  { key: 'boxing', label: 'Boxe et combat VR', hint: 'Thrill of the Fight, Creed, Boxing Underdog, Punch Fit, Les Mills Bodycombat, PowerBeats VR', met: 7.6, kind: 'other', hcType: 'boxing', match: /box|fight|creed|combat|punch|powerbeats/i },
  { key: 'hiit', label: 'HIIT sans sauts', hint: 'Fractionné, effort modéré', met: 7, kind: 'other', hcType: 'hiit', match: /hiit|fractionn|interval|circuit intense/i },
  { key: 'rowing', label: 'Rameur', hint: 'Effort modéré', met: 5, kind: 'other', hcType: 'rowing', match: /rameur|aviron|row/i },
  { key: 'elliptical', label: 'Elliptique', hint: 'Effort modéré', met: 5, kind: 'other', hcType: 'elliptical', match: /ellipt/i },
  { key: 'walk', label: 'Marche', hint: 'Marche rapide, 5,5 à 6 km/h', met: 4.8, kind: 'walk', hcType: 'walk', always: true },
];

/** Repère d'effort d'une séance venue d'ailleurs, quand elle n'a pas ses kcal. */
export const KIND_MET = { bike: BIKE_MET, walk: 4.8, other: 5, strength: 5 };

/** Déficit à tenir chaque jour pour perdre `kgPerWeek`. */
export const dailyDeficit = (kgPerWeek) => Math.round((kgPerWeek * KCAL_PER_KG) / 7);

/** kcal brûlées en plus du repos. */
export const activityKcal = (met, minutes, weightKg) =>
  Math.round(((met - 1) * 3.5 * weightKg) / 200 * minutes);

/** Minutes d'une activité pour brûler `kcal` (en plus du repos), arrondies au-dessus. */
export function minutesFor(kcal, met, weightKg) {
  if (!(kcal > 0)) return 0;
  const perMinute = ((met - 1) * 3.5 * weightKg) / 200;
  // activityKcal arrondit à la kcal : on cherche la plus petite durée qui
  // atteint `kcal` une fois arrondie (30 min de vélo couvrent 30 min de vélo).
  return Math.max(1, Math.ceil((kcal - 0.5) / perMinute));
}

// ── Rythme réel, d'après les séances lues dans Health ────────────────

const RATE_DAYS = 90;
const RATE_SESSIONS = 8;
const RATE_MIN_MINUTES = 10;
// kcal par minute plausibles : en dehors, la séance est mal mesurée.
const RATE_MIN = 2;
const RATE_MAX = 30;

/** MET de la marche selon la vitesse (Compendium 2024 : 17170, 17190, 17200, 17220). */
const WALK_METS = [[6.4, 5.5], [5.6, 4.8], [4.5, 3.8], [0, 3]];

/** kcal d'une séance : celles mesurées, sinon estimées (marche : d'après sa vitesse). */
export function sessionKcal(session, weightKg) {
  if (Number(session.kcal) > 0) return Number(session.kcal);
  const minutes = Number(session.minutes) || 0;
  const speed = isWalk(session) && minutes > 0 ? (Number(session.km) || 0) / (minutes / 60) : 0;
  const met = speed > 0 ? WALK_METS.find(([from]) => speed >= from)[1] : KIND_MET[session.kind] || KIND_MET.other;
  return activityKcal(met, minutes, weightKg);
}

/** Activité de la liste à laquelle une séance importée correspond, ou null. */
export function cardioKeyOf(session) {
  if (session.kind === 'bike') return 'bike';
  if (session.kind === 'walk') return isWalk(session) ? 'walk' : null;
  const text = `${session.label || ''} ${session.title || ''} ${session.app || ''}`;
  return CARDIO_ACTIVITIES.find((a) => a.match && a.match.test(text))?.key || null;
}

/**
 * kcal par minute de chaque activité, d'après les séances venues de Health
 * (Health Connect, Google Fit, Health Sync) : médiane des 8 dernières séances
 * de 10 min ou plus, sur 90 jours. Les séances cochées dans l'app ne comptent
 * pas : leurs calories sont déjà une estimation. Une marche sans calories mais
 * avec sa distance compte aussi, d'après sa vitesse.
 * @returns {Object<string, { perMinute: number, count: number }>}
 */
export function cardioRates(sessions, weightKg = 0, now = Date.now()) {
  const byKey = {};
  [...(sessions || [])]
    .sort((a, b) => b.startMs - a.startMs)
    .forEach((s) => {
      if (s.source === 'app' || String(s.id).startsWith('app-')) return;
      const minutes = Number(s.minutes);
      const kcal = Number(s.kcal) || (isWalk(s) && s.km > 0 ? sessionKcal(s, weightKg) : 0);
      if (!(minutes >= RATE_MIN_MINUTES) || !(kcal > 0) || now - s.startMs > RATE_DAYS * 86400000) return;
      const rate = kcal / minutes;
      if (rate < RATE_MIN || rate > RATE_MAX) return;
      const key = cardioKeyOf(s);
      if (!key) return;
      const list = (byKey[key] = byKey[key] || []);
      if (list.length < RATE_SESSIONS) list.push(rate);
    });
  const rates = {};
  Object.entries(byKey).forEach(([key, list]) => {
    const sorted = [...list].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    rates[key] = { perMinute: median, count: sorted.length };
  });
  return rates;
}

/** kcal par minute d'une activité : mesurées si des séances existent, sinon estimées. */
export const cardioRate = (activity, weightKg, rates = {}) =>
  rates[activity.key]?.perMinute || ((activity.met - 1) * 3.5 * weightKg) / 200;

/** Minutes pour brûler `kcal` à `perMinute` kcal par minute, arrondies au-dessus. */
export function minutesAtRate(kcal, perMinute) {
  if (!(kcal > 0) || !(perMinute > 0)) return 0;
  return Math.max(1, Math.ceil((kcal - 0.5) / perMinute));
}

/** Durée prévue d'un circuit, échauffement et repos compris, en secondes. */
export function circuitSeconds(circuit, stationRest = STATION_REST) {
  const stations = circuit.exercises.reduce((sum, exercise) => sum + exercise.seconds, 0);
  const round = stations + stationRest * (circuit.exercises.length - 1);
  return WARMUP_SECONDS + circuit.rounds * round + roundRest(stationRest) * (circuit.rounds - 1);
}

export const circuitMinutes = (circuit, stationRest) => Math.round(circuitSeconds(circuit, stationRest) / 60);

/**
 * Bilan du jour pour un objectif.
 * @param {Object} p
 * @param {number} p.kgPerWeek
 * @param {number} p.weightKg
 * @param {number} p.circuitMin - minutes de circuit (prévues ou faites), 0 un jour sans circuit
 * @param {number} [p.cardioKcal] - kcal du cardio (fait, ou visé si rien n'est fait)
 * @param {number} [p.bikeMin] - à défaut : minutes de vélo (prévues ou faites)
 * @returns {{ deficit, circuitKcal, cardioKcal, sportKcal, foodKcal, fast }}
 *   foodKcal : ce qu'il reste à retirer de l'assiette ; fast : rythme au-dessus de 1 % du poids par semaine
 */
export function dayPlan({ kgPerWeek, weightKg, circuitMin, cardioKcal, bikeMin = 0, circuitMet = CIRCUIT_MET }) {
  const deficit = dailyDeficit(kgPerWeek);
  const circuitKcal = activityKcal(circuitMet, circuitMin, weightKg);
  const cardio = cardioKcal ?? activityKcal(BIKE_MET, bikeMin, weightKg);
  const sportKcal = circuitKcal + cardio;
  return {
    deficit,
    circuitKcal,
    cardioKcal: cardio,
    sportKcal,
    foodKcal: Math.max(0, deficit - sportKcal),
    fast: kgPerWeek > weightKg * FAST_PACE_SHARE,
  };
}

// ── Horaires de la journée ───────────────────────────────────────────

/** Repères de récupération, en minutes. */
export const SLEEP_MINUTES = 8 * 60;
/** Séance 1 : un peu après le lever (s'hydrater, se réveiller). */
const FIRST_SESSION_DELAY = 30;
/** Entre la fin de la séance 1 et le début de la séance 2. */
export const MIN_GAP_MINUTES = 6 * 60;
/** Séance 2 finie au plus tard 3 h avant le coucher, pour bien dormir. */
export const LAST_EFFORT_BEFORE_BED = 3 * 60;
/** Séance 2 conseillée : 1 h 30 avant la limite, si la fenêtre le permet. */
const CARDIO_MARGIN = 90;
const QUARTER = 15;

/**
 * Horaires conseillés d'une journée à deux séances, en minutes depuis minuit
 * (le coucher peut dépasser 24 h ; l'affichage reprend modulo 24 h).
 * @param {number} wake - heure de lever, en minutes depuis minuit
 * @param {number} circuitMin - durée de la séance 1 (0 : pas de circuit)
 * @param {number} cardioMin - durée de la séance 2 (0 : pas de cardio)
 * @returns {{ wake, bed, first, firstEnd, cardio, cardioEarliest, cardioLatest, lastMeal, screensOff, tight }}
 *   tight : la fenêtre de la séance 2 est trop courte, les deux règles ne tiennent pas ensemble
 */
export function daySchedule(wake, circuitMin, cardioMin) {
  const bed = wake + 24 * 60 - SLEEP_MINUTES;
  const first = circuitMin > 0 ? wake + FIRST_SESSION_DELAY : null;
  const firstEnd = first != null ? first + circuitMin : null;
  const cardioEarliest = firstEnd != null ? firstEnd + MIN_GAP_MINUTES : wake + FIRST_SESSION_DELAY;
  const cardioLatest = bed - LAST_EFFORT_BEFORE_BED - Math.max(0, cardioMin);
  const tight = cardioMin > 0 && cardioLatest < cardioEarliest;
  let cardio = null;
  if (cardioMin > 0) {
    const wanted = Math.max(cardioEarliest, cardioLatest - CARDIO_MARGIN);
    // Arrondi au quart d'heure, sans sortir de la fenêtre.
    const rounded = Math.ceil(wanted / QUARTER) * QUARTER;
    cardio = tight ? cardioEarliest : Math.min(rounded, Math.max(cardioEarliest, cardioLatest));
  }
  return {
    wake,
    bed,
    first,
    firstEnd,
    cardio,
    cardioEarliest,
    cardioLatest,
    lastMeal: bed - 3 * 60,
    screensOff: bed - 60,
    tight,
  };
}

/** « 06:30 » → 390 ; null si le texte n'est pas une heure. */
export function parseClock(text) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(text || '').trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 1050 → « 17 h 30 » ; au-delà de minuit, l'heure du lendemain. */
export function clockLabel(minutes) {
  const day = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${Math.floor(day / 60)} h ${String(day % 60).padStart(2, '0')}`;
}
