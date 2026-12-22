/**
 * Objectif d'exercice de la semaine : jours faits, semaines réussies de suite
 * et muscles travaillés. Un jour d'exercice est un jour avec au moins une
 * séance, faite dans l'app ou lue ailleurs (même règle que l'onglet Activité).
 */
import { CIRCUITS, ILLUSTRATIONS, findCircuit } from '../data/circuits';
import { addDays, dailyActivity, dayKey, weekStart } from './FitMetrics';

/** Semaines regardées pour compter les réussites de suite. */
const HISTORY_WEEKS = 52;

/** Groupes suivis : tous ceux des illustrations, sauf le cardio. */
export const MUSCLES = Object.entries(ILLUSTRATIONS)
  .filter(([key]) => key !== 'cardio')
  .map(([key, label]) => ({ key, label }));

const addSets = (sets, circuit, rounds) => {
  circuit.exercises.forEach(({ illustration }) => {
    if (illustration !== 'cardio') sets[illustration] = (sets[illustration] || 0) + rounds;
  });
};

/** Séries prévues par muscle dans la semaine : les six circuits du programme. */
export const PLANNED_SETS = (() => {
  const sets = {};
  CIRCUITS.forEach((circuit) => addSets(sets, circuit, circuit.rounds));
  return sets;
})();

/** Séries faites par muscle, d'après les circuits terminés dans l'app. */
export function muscleSets(sessions, from, to) {
  const sets = {};
  (sessions || []).forEach((s) => {
    if (!String(s.id).startsWith('app-circuit-')) return;
    const day = dayKey(new Date(s.startMs));
    if (day < from || day > to) return;
    const circuit = findCircuit(String(s.title || '').replace(/^Circuit · /, '').replace(/ \(jour de fatigue\)$/, ''));
    if (circuit) addSets(sets, circuit, Number(s.rounds) || circuit.rounds);
  });
  return sets;
}

/**
 * @param {number} target - jours d'exercice visés par semaine
 * @returns {{ week: Array<{day, done}>, count, weeksInRow, sets }}
 *   weeksInRow : semaines réussies de suite ; celle en cours compte dès que l'objectif est atteint
 */
export function exerciseWeek({ days, sessions, today, target }) {
  const monday = weekStart(today);
  const start = addDays(monday, -7 * (HISTORY_WEEKS - 1));
  const daily = dailyActivity(days, sessions, start, addDays(monday, 6));
  const done = daily.map((d) => ({ day: d.day, done: d.sportMinutes > 0 }));
  const countAt = (index) => done.slice(index * 7, index * 7 + 7).filter((d) => d.done).length;
  const current = HISTORY_WEEKS - 1;
  const count = countAt(current);
  let weeksInRow = count >= target ? 1 : 0;
  for (let i = current - 1; i >= 0 && countAt(i) >= target; i -= 1) weeksInRow += 1;
  return { week: done.slice(current * 7), count, weeksInRow, sets: muscleSets(sessions, monday, today) };
}

/** Jours d'exercice des 30 derniers jours, pour le widget Android. */
export const recentExerciseDays = (days, sessions, today) =>
  dailyActivity(days, sessions, addDays(today, -29), today).filter((d) => d.sportMinutes > 0).map((d) => d.day);
