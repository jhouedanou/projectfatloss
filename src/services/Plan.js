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

/** Minutes de vélo proposées pour compléter la séance. */
export const BIKE_CHOICES = [20, 30, 45];
export const DEFAULT_BIKE_MINUTES = 30;

/** Déficit à tenir chaque jour pour perdre `kgPerWeek`. */
export const dailyDeficit = (kgPerWeek) => Math.round((kgPerWeek * KCAL_PER_KG) / 7);

/** kcal brûlées en plus du repos. */
export const activityKcal = (met, minutes, weightKg) =>
  Math.round(((met - 1) * 3.5 * weightKg) / 200 * minutes);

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
 * @param {number} p.bikeMin - minutes de vélo (prévues ou faites)
 * @returns {{ deficit, circuitKcal, bikeKcal, sportKcal, foodKcal, fast }}
 *   foodKcal : ce qu'il reste à retirer de l'assiette ; fast : rythme au-dessus de 1 % du poids par semaine
 */
export function dayPlan({ kgPerWeek, weightKg, circuitMin, bikeMin, circuitMet = CIRCUIT_MET }) {
  const deficit = dailyDeficit(kgPerWeek);
  const circuitKcal = activityKcal(circuitMet, circuitMin, weightKg);
  const bikeKcal = activityKcal(BIKE_MET, bikeMin, weightKg);
  const sportKcal = circuitKcal + bikeKcal;
  return {
    deficit,
    circuitKcal,
    bikeKcal,
    sportKcal,
    foodKcal: Math.max(0, deficit - sportKcal),
    fast: kgPerWeek > weightKg * FAST_PACE_SHARE,
  };
}
