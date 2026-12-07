/**
 * Intensité des séances, réglée d'après les mesures de la balance.
 *
 * Trois niveaux. Chacun change : le nombre de tours du circuit, les minutes de
 * vélo conseillées, la pause entre deux exercices et, pour le niveau doux, les
 * charges (haltères de 5 kg, comme le jour de fatigue). Les charges ne montent
 * jamais toutes seules.
 *
 * Le niveau « automatique » compare la dernière pesée à une pesée d'environ
 * quatre semaines plus tôt (entre 10 et 60 jours d'écart) :
 *   1. FREIN — niveau « douce » :
 *      - la masse musculaire baisse d'au moins 1 kg par mois ;
 *      - ou le poids baisse de plus que l'objectif + 1,5 kg par mois.
 *   2. sinon ACCÉLÉRATION — niveau « soutenue » :
 *      - la masse grasse (poids × % de graisse) baisse de moins de la moitié
 *        de l'objectif mensuel.
 *   3. sinon niveau « normale ».
 * Le frein passe avant l'accélération : on ne pousse pas quelqu'un qui perd du
 * muscle. Sans pesée récente (21 jours), sans point de comparaison ou sans
 * mesure de graisse, le niveau reste « normale ».
 *
 * Limite connue : une balance à impédance se trompe facilement d'un point de
 * graisse d'un jour à l'autre. D'où l'écart minimal de 10 jours entre les deux
 * mesures et des seuils larges.
 *
 * Calculs seuls : les pesées sont passées par l'appelant (points de
 * weightSeries, dans FitMetrics.js).
 */
import { diffDays, fatMassKg } from './FitMetrics';

export const INTENSITY_LEVELS = {
  light: { key: 'light', label: 'Douce', roundsDelta: -1, bikeMinutes: 20, stationRest: 15, lightLoads: true },
  normal: { key: 'normal', label: 'Normale', roundsDelta: 0, bikeMinutes: 30, stationRest: 5, lightLoads: false },
  hard: { key: 'hard', label: 'Soutenue', roundsDelta: 1, bikeMinutes: 45, stationRest: 5, lightLoads: false },
};

export const INTENSITY_MODES = ['auto', 'light', 'normal', 'hard'];
const MODE_KEY = 'fit_intensity_mode';

const DAYS_PER_MONTH = 30.4;
const WEEKS_PER_MONTH = DAYS_PER_MONTH / 7;
// Dernière pesée plus vieille que cela : on ne déduit rien.
const MAX_AGE_DAYS = 21;
// Fenêtre où chercher la pesée de comparaison, et écart visé.
const MIN_SPAN_DAYS = 10;
const MAX_SPAN_DAYS = 60;
const TARGET_SPAN_DAYS = 28;

const MUSCLE_LOSS_KG_PER_MONTH = 1;
const TOO_FAST_MARGIN_KG = 1.5;
const FAT_SHARE_OF_GOAL = 0.5;
/** Un circuit ne passe pas en dessous de deux tours. */
const MIN_ROUNDS = 2;

// ── Réglage (automatique ou niveau choisi) ───────────────────────────

export function getIntensityMode() {
  try {
    const stored = localStorage.getItem(MODE_KEY);
    return INTENSITY_MODES.includes(stored) ? stored : 'auto';
  } catch {
    return 'auto';
  }
}

export function setIntensityMode(mode) {
  if (!INTENSITY_MODES.includes(mode)) return false;
  try {
    if (mode === 'auto') localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, mode);
    return true;
  } catch {
    return false;
  }
}

// ── Niveau automatique ───────────────────────────────────────────────

const signed = (value) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(1).replace('.', ',')}`;

/**
 * Niveau déduit des pesées.
 * @param {Array<{day:string, kg:number, composition?:Object}>} points - pesées, la plus ancienne d'abord
 * @param {number} weeklyGoalKg - kilos à perdre par semaine
 * @param {string} today - jour courant 'AAAA-MM-JJ'
 * @returns {{ level: 'light'|'normal'|'hard', reason: string }}
 */
export function autoIntensity(points, weeklyGoalKg, today) {
  const normal = (reason) => ({ level: 'normal', reason });
  const last = points?.[points.length - 1];
  if (!last) return normal('Aucune pesée : niveau normal.');
  if (diffDays(last.day, today) > MAX_AGE_DAYS) return normal('Dernière pesée trop ancienne (plus de 3 semaines) : niveau normal.');

  // Pesée de comparaison : la plus proche de 28 jours avant la dernière.
  const candidates = points.filter((p) => {
    const span = diffDays(p.day, last.day);
    return span >= MIN_SPAN_DAYS && span <= MAX_SPAN_DAYS;
  });
  if (!candidates.length) return normal('Pas encore de pesée 10 jours ou plus avant la dernière : niveau normal.');
  const pick = (list) => list.reduce((best, p) => (
    Math.abs(diffDays(p.day, last.day) - TARGET_SPAN_DAYS) < Math.abs(diffDays(best.day, last.day) - TARGET_SPAN_DAYS) ? p : best
  ));

  const monthlyGoal = weeklyGoalKg * WEEKS_PER_MONTH;
  const perMonth = (from, read) => {
    const span = diffDays(from.day, last.day);
    return { span, change: read(last) - read(from), monthly: ((read(last) - read(from)) / span) * DAYS_PER_MONTH };
  };

  // 1. Frein : perte de muscle.
  const muscleKg = (p) => Number(p.composition?.muscleKg);
  const withMuscle = candidates.filter((p) => muscleKg(p) > 0);
  if (muscleKg(last) > 0 && withMuscle.length) {
    const muscle = perMonth(pick(withMuscle), muscleKg);
    if (muscle.monthly <= -MUSCLE_LOSS_KG_PER_MONTH) {
      return { level: 'light', reason: `Muscles : ${signed(muscle.change)} kg en ${muscle.span} jours. On ralentit pour les garder.` };
    }
  }

  // 1 bis. Frein : poids qui baisse bien plus vite que l'objectif.
  const weight = perMonth(pick(candidates), (p) => p.kg);
  if (weight.monthly < -(monthlyGoal + TOO_FAST_MARGIN_KG)) {
    return { level: 'light', reason: `Poids : ${signed(weight.change)} kg en ${weight.span} jours, plus vite que l'objectif. On ralentit.` };
  }

  // 2. Accélération : masse grasse qui baisse trop lentement.
  const withFat = candidates.filter((p) => fatMassKg(p) != null);
  if (fatMassKg(last) == null || !withFat.length) return normal('Pas de mesure de graisse à comparer : niveau normal.');
  const fat = perMonth(pick(withFat), fatMassKg);
  if (fat.monthly > -(monthlyGoal * FAT_SHARE_OF_GOAL)) {
    return { level: 'hard', reason: `Masse grasse : ${signed(fat.change)} kg en ${fat.span} jours, moins que prévu. On accélère.` };
  }
  return normal(`Masse grasse : ${signed(fat.change)} kg en ${fat.span} jours. Le rythme est bon.`);
}

/** Niveau appliqué : celui choisi à la main, ou l'automatique. */
export function resolveIntensity(mode, points, weeklyGoalKg, today) {
  const auto = autoIntensity(points, weeklyGoalKg, today);
  if (mode && mode !== 'auto' && INTENSITY_LEVELS[mode]) {
    return { ...INTENSITY_LEVELS[mode], auto: false, reason: 'Niveau choisi à la main.' };
  }
  return { ...INTENSITY_LEVELS[auto.level], auto: true, reason: auto.reason };
}

/**
 * Nombre de tours d'un circuit à ce niveau. Un tour de plus n'est donné que si
 * la séance reste sous `maxSeconds`.
 * @param {Object} circuit
 * @param {Object} level - INTENSITY_LEVELS[…]
 * @param {(circuit:Object) => number} seconds - durée d'un circuit, en secondes
 * @param {number} maxSeconds
 */
export function roundsFor(circuit, level, seconds, maxSeconds) {
  const wanted = Math.max(MIN_ROUNDS, circuit.rounds + level.roundsDelta);
  if (wanted <= circuit.rounds) return wanted;
  return seconds({ ...circuit, rounds: wanted }) <= maxSeconds ? wanted : circuit.rounds;
}
