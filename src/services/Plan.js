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

import { STATION_REST, WARMUP_SECONDS, roundRest } from '../data/circuits';

export const KCAL_PER_KG = 7700;
export const CIRCUIT_MET = 8;
/** Circuit du jour de fatigue (haltères de 5 kg) : effort plus doux. */
export const LIGHT_CIRCUIT_MET = 5;
export const BIKE_MET = 6.8;

/** Objectifs proposés, en kg par semaine. */
export const WEEKLY_GOALS = [1, 1.5, 2];
export const DEFAULT_WEEKLY_GOAL = 2;
/** Au-delà de 1 % du poids par semaine : rythme rapide, à suivre avec un médecin. */
export const FAST_PACE_SHARE = 0.01;

/** Complément visé, en minutes de vélo (l'intensité en choisit une d'office). */
export const BIKE_CHOICES = [20, 30, 45];
export const DEFAULT_BIKE_MINUTES = 30;

/**
 * Activités proposées pour compléter le circuit. Effort modéré : des valeurs
 * prudentes, les montres et casques annoncent souvent plus.
 *   - vélo d'appartement, général : 6,8 (Compendium 2024, 02011) ;
 *   - boxe VR : 7,6, mesuré au masque sur la boxe de Supernatural, intensité
 *     moyenne (JMIR Serious Games 2024) ; aucune étude sur Thrill of the Fight
 *     ou Punch Fit MR, la valeur sert d'estimation ;
 *   - HIIT sans sauts, effort modéré : 7 (Compendium 2024, 02210) ;
 *   - rameur, moins de 100 W, effort modéré : 5 (02071) ;
 *   - elliptique, effort modéré : 5 (02048) ;
 *   - marche rapide, 5,6 à 6,2 km/h : 4,8 (17200).
 * `kind` : famille des statistiques ; `hcType` : type écrit dans Health Connect.
 */
export const CARDIO_ACTIVITIES = [
  { key: 'bike', label: "Vélo d'appartement", hint: 'Ou vélo dehors', met: BIKE_MET, kind: 'bike', hcType: 'bike' },
  { key: 'boxing', label: 'Boxe VR', hint: 'Thrill of the Fight, Punch Fit MR', met: 7.6, kind: 'other', hcType: 'boxing' },
  { key: 'hiit', label: 'HIIT sans sauts', hint: 'Fractionné, effort modéré', met: 7, kind: 'other', hcType: 'hiit' },
  { key: 'rowing', label: 'Rameur', hint: 'Effort modéré', met: 5, kind: 'other', hcType: 'rowing' },
  { key: 'elliptical', label: 'Elliptique', hint: 'Effort modéré', met: 5, kind: 'other', hcType: 'elliptical' },
  { key: 'walk', label: 'Marche rapide', hint: '5,5 à 6 km/h', met: 4.8, kind: 'walk', hcType: 'walk' },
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
