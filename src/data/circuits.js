/**
 * Circuits façon armée : des tours enchaînés avec peu de repos.
 *
 * Matériel : barre 30 kg, haltères 5, 10 et 15 kg, un banc ou une marche stable.
 * Limites : aucun saut ; debout ou sur banc ; au sol, seulement les crunchs.
 *
 * Un circuit par jour, du lundi au samedi, en alternant les muscles. Le
 * dimanche : pas de circuit, seulement le vélo.
 *
 * Durée (voir circuitMinutes dans services/Plan.js) : échauffement, puis
 * `rounds` tours ; chaque exercice dure `seconds` secondes, avec STATION_REST
 * entre deux exercices et ROUND_REST entre deux tours. Tout tient sous 30 min.
 */

export const WARMUP_SECONDS = 180;
export const STATION_REST = 15;
export const ROUND_REST = 60;
/** Durée d'un exercice quand il se compte en répétitions (12 répétitions posées). */
export const REPS_SECONDS = 40;

export const WARMUP = 'Échauffement, 3 min : marche sur place, cercles de bras, 10 squats sans charge, 10 flexions du buste dos droit.';

const BAR = 'Barre 30 kg';
const reps = (name, load, tip, count = 12) => ({ name, load, tip, reps: count, seconds: REPS_SECONDS });
const timed = (name, load, tip, seconds = 40) => ({ name, load, tip, reps: null, seconds });

/** Indexés par jour de la semaine : 0 = lundi … 5 = samedi. */
export const CIRCUITS = [
  {
    name: 'Bas du corps',
    focus: 'Cuisses, fessiers, mollets',
    rounds: 4,
    exercises: [
      reps('Squat à la barre', BAR, 'Barre sur les trapèzes, descendez les cuisses à l\'horizontale, dos droit.'),
      reps('Soulevé de terre roumain', BAR, 'Hanches en arrière, la barre glisse le long des cuisses, dos plat.'),
      reps('Fentes arrière', 'Haltères 2 × 10 kg', 'Un pas en arrière, genou vers le sol, remontez. 6 par jambe.'),
      reps('Montées sur banc', 'Haltères 2 × 5 kg', 'Montez complètement, descendez sans vous laisser tomber. 6 par jambe.'),
      timed('Montées de genoux en marchant', 'Sans charge', 'Genou à hauteur de hanche, bras qui balancent, sans sauter.'),
    ],
  },
  {
    name: 'Poussée',
    focus: 'Épaules, pectoraux, triceps',
    rounds: 4,
    exercises: [
      reps('Développé militaire', BAR, 'Debout, gainé, poussez la barre au-dessus de la tête sans cambrer.'),
      reps('Développé couché haltères', 'Haltères 2 × 15 kg', 'Sur le banc, descendez les haltères au niveau de la poitrine.'),
      reps('Élévations latérales', 'Haltères 2 × 5 kg', 'Bras presque tendus, montez jusqu\'aux épaules, descendez lentement.'),
      reps('Extension des triceps', 'Haltère 10 kg', 'Haltère tenu à deux mains derrière la tête, tendez les bras.'),
      timed('Boxe avec haltères', 'Haltères 2 × 5 kg', 'Directs devant vous, rapides, pieds au sol, ventre serré.'),
    ],
  },
  {
    name: 'Corps entier',
    focus: 'Tout le corps, rythme soutenu',
    rounds: 4,
    exercises: [
      reps('Thruster à la barre', BAR, 'Squat barre aux épaules, puis poussez-la au-dessus de la tête en remontant.', 10),
      reps('Swing à l\'haltère', 'Haltère 15 kg', 'Haltère à deux mains, hanches en arrière puis en avant, bras tendus jusqu\'aux yeux.'),
      reps('Rowing à la barre', BAR, 'Buste penché à 45°, tirez la barre vers le bas du ventre.'),
      reps('Curl puis développé', 'Haltères 2 × 10 kg', 'Flexion des bras, puis poussez au-dessus de la tête.'),
      timed('Marche du fermier', 'Haltères 2 × 15 kg', 'Marchez droit, épaules basses, haltères le long du corps.'),
    ],
  },
  {
    name: 'Tirage',
    focus: 'Dos, biceps, arrière des épaules',
    rounds: 4,
    exercises: [
      reps('Rowing à la barre', BAR, 'Buste penché à 45°, dos plat, tirez vers le bas du ventre.'),
      reps('Rowing à un bras', 'Haltère 15 kg', 'Une main et un genou sur le banc, tirez le coude vers la hanche. 6 par bras.'),
      reps('Haussements d\'épaules', BAR, 'Barre devant les cuisses, montez les épaules vers les oreilles, bras tendus.'),
      reps('Curl des biceps', 'Haltères 2 × 10 kg', 'Coudes collés au corps, montez sans balancer le buste.'),
      reps('Oiseau buste penché', 'Haltères 2 × 5 kg', 'Buste penché, ouvrez les bras sur les côtés en serrant les omoplates.'),
    ],
  },
  {
    name: 'Jambes et gainage',
    focus: 'Cuisses, fessiers, ventre',
    rounds: 4,
    exercises: [
      reps('Squat gobelet', 'Haltère 15 kg', 'Haltère contre la poitrine, descendez buste droit, coudes entre les genoux.'),
      reps('Good morning', BAR, 'Barre sur les trapèzes, penchez le buste hanches en arrière, genoux à peine fléchis.', 10),
      reps('Fentes latérales', 'Haltère 10 kg', 'Un grand pas sur le côté, poussez les hanches en arrière. 6 par côté.'),
      reps('Crunchs', 'Sans charge', 'Sur le tapis, décollez les épaules, bas du dos au sol.', 15),
      timed('Marche du fermier', 'Haltères 2 × 15 kg', 'Marchez droit, ventre serré, sans vous pencher.'),
    ],
  },
  {
    name: 'Endurance de force',
    focus: 'Tout le corps, charges légères, sans pause',
    rounds: 4,
    exercises: [
      reps('Push press', BAR, 'Petite impulsion des jambes, puis poussez la barre au-dessus de la tête.'),
      reps('Soulevé de terre', BAR, 'Barre au sol ou sur des cales, dos plat, poussez dans les jambes.'),
      reps('Squat puis développé', 'Haltères 2 × 10 kg', 'Squat haltères aux épaules, poussez en remontant.'),
      reps('Rowing haltères', 'Haltères 2 × 15 kg', 'Buste penché, tirez les deux haltères vers les hanches.'),
      timed('Boxe avec haltères', 'Haltères 2 × 5 kg', 'Directs et crochets, pieds au sol, sans bloquer les coudes.'),
    ],
  },
];

/** Circuit du jour, ou null le dimanche. */
export function circuitForDate(date = new Date()) {
  const weekday = (date.getDay() + 6) % 7; // 0 = lundi
  return weekday < CIRCUITS.length ? CIRCUITS[weekday] : null;
}
