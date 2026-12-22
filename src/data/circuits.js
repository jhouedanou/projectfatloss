/**
 * Circuits façon armée : des tours enchaînés avec peu de repos.
 *
 * Matériel : barre 30 kg, haltères 5, 10 et 15 kg, un banc, un gilet lesté de
 * 10 kg, des poids de chevilles de 4 kg chacun, des poids de main de 2 kg.
 * Limites : aucun saut ; chaque exercice a une charge ; le banc sert seulement
 * allongé (il n'est pas très stable) ; au sol, seulement les crunchs.
 * Chaque exercice a sa fiche : illustration, charge, consigne, vidéo.
 *
 * Un circuit par jour du lundi au samedi, en alternant les muscles : 4 tours
 * de 5 exercices. Le dimanche : repos complet (voir data/week.js), pas de
 * circuit. Les circuits sans jour fixe (EXTRA_CIRCUITS) se choisissent à la
 * place de celui du jour.
 *
 * Durée (voir circuitMinutes dans services/Plan.js) : échauffement, puis
 * `rounds` tours ; chaque exercice dure `seconds` secondes, avec une pause
 * entre deux exercices (5 s d'office, réglable) et une pause plus longue entre
 * deux tours. Avec la pause de 5 s, tout tient largement sous 30 min.
 */

export const WARMUP_SECONDS = 180;
/** Pause entre deux exercices : 5 s d'office, réglable dans l'onglet Séance. */
export const STATION_REST = 5;
export const REST_CHOICES = [5, 10, 15, 30];
/** Pause entre deux tours : quatre fois la pause entre exercices, 60 s au plus. */
export const roundRest = (stationRest) => Math.min(60, stationRest * 4);
export const ROUND_REST = roundRest(STATION_REST);
/** Charge du jour de fatigue : tout se fait avec des haltères de 5 kg. */
export const LIGHT_KG = 5;
/** Durée d'un exercice quand il se compte en répétitions (12 répétitions posées). */
export const REPS_SECONDS = 40;

export const WARMUP = 'Échauffement, 3 min : marche sur place, cercles de bras, 10 squats sans charge, 10 flexions du buste dos droit.';

const BAR = 'Barre 30 kg';
const VEST = 'Gilet lesté 10 kg';
const ANKLES = 'Chevilles 2 × 4 kg';
const HANDS = 'Poids de main 2 × 2 kg';
/** Illustration de la fiche d'un exercice : une image par groupe de muscles (public/illustrations). */
export const ILLUSTRATIONS = {
  legs: 'Jambes',
  shoulders: 'Épaules',
  chest: 'Pectoraux',
  back: 'Dos',
  arms: 'Bras',
  abs: 'Abdominaux',
  cardio: 'Cardio',
};

const reps = (illustration, name, load, tip, count = 12) => ({ name, load, tip, illustration, reps: count, seconds: REPS_SECONDS });
const timed = (illustration, name, load, tip, seconds = 40) => ({ name, load, tip, illustration, reps: null, seconds });

const VERTICAL_CRUNCH = 'Sur le tapis, jambes levées vers le plafond, haltère contre la poitrine, décollez les épaules, bas du dos au sol. Pliez les genoux si ça tire.';

/** Indexés par jour de la semaine : 0 = lundi … 5 = samedi ; pas de circuit le dimanche. */
export const CIRCUITS = [
  {
    name: 'Bas du corps',
    focus: 'Cuisses, fessiers, mollets',
    rounds: 4,
    exercises: [
      reps('legs', 'Squat à la barre', BAR, 'Barre sur les trapèzes, descendez les cuisses à l\'horizontale, dos droit.'),
      reps('back', 'Soulevé de terre roumain', BAR, 'Hanches en arrière, la barre glisse le long des cuisses, dos plat.'),
      reps('legs', 'Fentes arrière', 'Haltères 2 × 10 kg', 'Un pas en arrière, genou vers le sol, remontez. 6 par jambe.'),
      reps('legs', 'Montées sur pointes', 'Haltères 2 × 15 kg', 'Debout, haltères le long du corps, montez sur la pointe des pieds, redescendez lentement.'),
      timed('cardio', 'Montées de genoux en marchant', VEST, 'Gilet bien serré, genou à hauteur de hanche, bras qui accompagnent, sans sauter.'),
    ],
  },
  {
    name: 'Poussée',
    focus: 'Épaules, pectoraux, triceps, ventre',
    rounds: 4,
    exercises: [
      reps('shoulders', 'Développé militaire', BAR, 'Debout, gainé, poussez la barre au-dessus de la tête sans cambrer.'),
      reps('chest', 'Développé couché haltères', 'Haltères 2 × 15 kg', 'Sur le banc, descendez les haltères au niveau de la poitrine.'),
      reps('shoulders', 'Élévations latérales', 'Haltères 2 × 5 kg', 'Bras presque tendus, montez jusqu\'aux épaules, descendez lentement.'),
      reps('arms', 'Extension des triceps', 'Haltère 10 kg', 'Haltère tenu à deux mains derrière la tête, tendez les bras.'),
      reps('abs', 'Crunch vertical', 'Haltère 5 kg', VERTICAL_CRUNCH, 15),
    ],
  },
  {
    name: 'Corps entier',
    focus: 'Tout le corps, rythme soutenu',
    rounds: 4,
    exercises: [
      reps('legs', 'Thruster à la barre', BAR, 'Squat barre aux épaules, puis poussez-la au-dessus de la tête en remontant.', 10),
      reps('back', 'Swing à l\'haltère', 'Haltère 15 kg', 'Haltère à deux mains, hanches en arrière puis en avant, bras tendus jusqu\'aux yeux.'),
      reps('back', 'Rowing à la barre', BAR, 'Buste penché à 45°, tirez la barre vers le bas du ventre.'),
      reps('arms', 'Curl puis développé', 'Haltères 2 × 10 kg', 'Flexion des bras, puis poussez au-dessus de la tête.'),
      timed('cardio', 'Marche du fermier', 'Haltères 2 × 15 kg', 'Marchez droit, épaules basses, haltères le long du corps.'),
    ],
  },
  {
    name: 'Tirage',
    focus: 'Dos, biceps, arrière des épaules',
    rounds: 4,
    exercises: [
      reps('back', 'Rowing à la barre', BAR, 'Buste penché à 45°, dos plat, tirez vers le bas du ventre.'),
      reps('back', 'Rowing à un bras debout', 'Haltère 15 kg', 'Un pied devant, buste penché, main libre sur la cuisse, tirez le coude vers la hanche. 6 par bras.'),
      reps('shoulders', 'Haussements d\'épaules', BAR, 'Barre devant les cuisses, montez les épaules vers les oreilles, bras tendus.'),
      reps('arms', 'Curl des biceps', 'Haltères 2 × 10 kg', 'Coudes collés au corps, montez sans balancer le buste.'),
      reps('shoulders', 'Oiseau buste penché', 'Haltères 2 × 5 kg', 'Buste penché, ouvrez les bras sur les côtés en serrant les omoplates.'),
    ],
  },
  {
    name: 'Jambes et gainage',
    focus: 'Cuisses, fessiers, ventre',
    rounds: 4,
    exercises: [
      reps('legs', 'Squat gobelet', 'Haltère 15 kg', 'Haltère contre la poitrine, descendez buste droit, coudes entre les genoux.'),
      reps('back', 'Good morning', BAR, 'Barre sur les trapèzes, penchez le buste hanches en arrière, genoux à peine fléchis.', 10),
      reps('legs', 'Fentes latérales', 'Haltère 10 kg', 'Un grand pas sur le côté, poussez les hanches en arrière. 6 par côté.'),
      reps('abs', 'Crunchs lestés', 'Haltère 5 kg', 'Sur le tapis, haltère contre la poitrine, décollez les épaules, bas du dos au sol.', 15),
      reps('legs', 'Écarts de jambe debout', ANKLES, 'Une main au mur, jambe tendue, montez-la sur le côté sans pencher le buste, redescendez lentement. 6 par jambe.'),
    ],
  },
  {
    name: 'Endurance de force',
    focus: 'Tout le corps, charges légères, sans pause',
    rounds: 4,
    exercises: [
      reps('shoulders', 'Push press', BAR, 'Petite impulsion des jambes, puis poussez la barre au-dessus de la tête.'),
      reps('back', 'Soulevé de terre', BAR, 'Barre au sol ou sur des cales, dos plat, poussez dans les jambes.'),
      reps('legs', 'Squat puis développé', 'Haltères 2 × 10 kg', 'Squat haltères aux épaules, poussez en remontant.'),
      reps('back', 'Rowing haltères', 'Haltères 2 × 15 kg', 'Buste penché, tirez les deux haltères vers les hanches.'),
      timed('cardio', 'Boxe aux poids de main', HANDS, 'Directs et crochets rapides, pieds au sol, sans bloquer les coudes.'),
    ],
  },
];

const BIKE = "Vélo d'appartement";

/**
 * Circuits en plus, sans jour fixe : on les choisit dans l'onglet Séance à la
 * place du circuit du jour. Aux haltères (le premier est l'ancien
 * circuit du dimanche), au gilet lesté avec poids de chevilles et de main ; le
 * dernier mêle vélo et musculation.
 */
export const EXTRA_CIRCUITS = [
  {
    name: 'Haut du corps aux haltères',
    focus: 'Épaules, bras, dos ; séance plus légère',
    rounds: 3,
    exercises: [
      reps('legs', 'Squat avec élévation frontale', 'Haltères 2 × 5 kg', 'En descendant, montez les haltères devant vous, bras tendus, jusqu\'aux épaules.', 10),
      reps('shoulders', 'Rotations externes', 'Haltères 2 × 5 kg', 'Coudes pliés à 90° collés au corps, écartez les avant-bras vers l\'extérieur, lentement.'),
      reps('arms', 'Extension des triceps debout', 'Haltère 10 kg', 'Haltère tenu à deux mains derrière la tête, tendez les bras, coudes serrés.', 10),
      reps('back', 'Rowing haltères penché', 'Haltères 2 × 15 kg', 'Buste penché, dos plat, tirez les deux haltères vers les hanches.'),
      reps('shoulders', 'Élévations latérales', 'Haltères 2 × 5 kg', 'Bras presque tendus, montez jusqu\'aux épaules, descendez lentement.'),
      reps('arms', 'Curl des biceps', 'Haltères 2 × 10 kg', 'Coudes collés au corps, montez sans balancer le buste.'),
      reps('shoulders', 'Oiseau penché puis curl marteau', 'Haltères 2 × 5 kg', 'Buste penché, ouvrez les bras sur les côtés ; redressez-vous, puis pliez les bras, pouces vers le haut.'),
    ],
  },
  {
    name: 'Épaules aux haltères',
    focus: 'Épaules surtout, biceps, dos',
    rounds: 3,
    exercises: [
      reps('shoulders', 'Presse alternée aux haltères', 'Haltères 2 × 10 kg', 'Haltères aux épaules, poussez un bras au-dessus de la tête, puis l\'autre, sans pencher le buste.'),
      reps('arms', 'Curl des biceps', 'Haltères 2 × 10 kg', 'Coudes collés au corps, montez sans balancer le buste.'),
      reps('shoulders', 'Développé épaules alterné', 'Haltères 2 × 10 kg', 'Coudes écartés, paumes vers l\'avant, poussez un bras puis l\'autre. 6 par bras.'),
      reps('shoulders', 'Développé à un bras, gauche', 'Haltère 10 kg', 'Main droite sur la hanche, ventre serré, poussez l\'haltère au-dessus de la tête.'),
      reps('shoulders', 'Développé à un bras, droit', 'Haltère 10 kg', 'Main gauche sur la hanche, ventre serré, poussez l\'haltère au-dessus de la tête.'),
      reps('back', 'Rowing penché, fesses au mur', 'Haltères 2 × 15 kg', 'Fesses contre le mur, buste penché, dos plat, tirez les haltères vers les hanches.'),
      reps('shoulders', 'Élévations frontales', 'Haltères 2 × 5 kg', 'Bras tendus, montez les haltères devant vous jusqu\'aux épaules, descendez lentement.'),
    ],
  },
  {
    name: 'Dos et épaules aux haltères',
    focus: 'Dos, épaules, biceps, un peu de jambes',
    rounds: 3,
    exercises: [
      reps('shoulders', 'Oiseau penché puis curl marteau', 'Haltères 2 × 5 kg', 'Buste penché, ouvrez les bras sur les côtés ; redressez-vous, puis pliez les bras, pouces vers le haut.'),
      reps('arms', 'Curl des biceps', 'Haltères 2 × 10 kg', 'Coudes collés au corps, montez sans balancer le buste.'),
      reps('shoulders', 'Développé à un bras, gauche', 'Haltère 10 kg', 'Main droite sur la hanche, ventre serré, poussez l\'haltère au-dessus de la tête.'),
      reps('shoulders', 'Développé à un bras, droit', 'Haltère 10 kg', 'Main gauche sur la hanche, ventre serré, poussez l\'haltère au-dessus de la tête.'),
      reps('shoulders', 'Presse alternée aux haltères', 'Haltères 2 × 10 kg', 'Haltères aux épaules, poussez un bras au-dessus de la tête, puis l\'autre, sans pencher le buste.'),
      reps('legs', 'Squat avec élévation frontale', 'Haltères 2 × 5 kg', 'En descendant, montez les haltères devant vous, bras tendus, jusqu\'aux épaules.', 10),
      reps('back', 'Rowing haltères penché', 'Haltères 2 × 15 kg', 'Buste penché, dos plat, tirez les deux haltères vers les hanches.'),
      reps('back', 'Rowing penché, fesses au mur', 'Haltères 2 × 15 kg', 'Fesses contre le mur, buste penché, dos plat, tirez les haltères vers les hanches.'),
    ],
  },
  {
    name: 'Gilet lesté, bas du corps',
    focus: 'Cuisses, fessiers, hanches ; gilet et chevilles',
    rounds: 3,
    exercises: [
      reps('legs', 'Squat au gilet lesté', VEST, 'Gilet bien serré, pieds largeur d\'épaules, descendez cuisses à l\'horizontale, dos droit.'),
      reps('legs', 'Fentes arrière au gilet', VEST, 'Un pas en arrière, genou vers le sol, remontez. Une main au mur si besoin. 6 par jambe.'),
      reps('legs', 'Écarts de jambe debout', ANKLES, 'Une main au mur, jambe tendue, montez-la sur le côté sans pencher le buste. 6 par jambe.'),
      reps('legs', 'Extension de hanche debout', ANKLES, 'Mains au mur, jambe tendue vers l\'arrière, serrez la fesse, sans creuser le dos. 6 par jambe.'),
      reps('legs', 'Montées sur pointes au gilet', VEST, 'Debout, montez sur la pointe des pieds, tenez une seconde, redescendez lentement.', 15),
      timed('cardio', 'Montées de genoux lentes', ANKLES, 'Sur place, genou à hauteur de hanche, une main au mur si besoin, sans sauter.'),
    ],
  },
  {
    name: 'Gilet lesté, cardio et bras',
    focus: 'Cardio debout, épaules, bras ; gilet et poids de main',
    rounds: 3,
    exercises: [
      timed('cardio', 'Boxe aux poids de main', HANDS, 'Directs et crochets rapides, pieds au sol, sans bloquer les coudes.'),
      reps('legs', 'Squat puis développé au gilet', `${VEST} + haltères 2 × 5 kg`, 'Gilet sur le dos, haltères aux épaules : squat, puis poussez au-dessus de la tête en remontant.', 10),
      timed('cardio', 'Marche sur place au gilet', `${VEST} + ${HANDS.toLowerCase()}`, 'Marche rapide sur place, bras qui balancent avec les poids de main, sans sauter.'),
      reps('shoulders', 'Élévations latérales', HANDS, 'Bras presque tendus, montez jusqu\'aux épaules, descendez lentement.', 15),
      reps('back', 'Rowing haltères au gilet', `${VEST} + haltères 2 × 10 kg`, 'Buste penché, dos plat, tirez les deux haltères vers les hanches.'),
      timed('cardio', 'Cercles de bras', HANDS, 'Bras tendus sur les côtés, petits cercles vers l\'avant puis vers l\'arrière.', 30),
    ],
  },
  {
    // Par tour : 4 min de vélo en deux blocs, 5 exercices de muscu.
    // 3 tours, pause de 5 s : environ 27 min.
    name: 'Vélo, cardio et muscu',
    focus: 'Vélo, tout le corps',
    rounds: 3,
    exercises: [
      timed('cardio', BIKE, BIKE, 'Rythme soutenu : vous pouvez parler, pas chanter. Gardez le vélo à côté des haltères.', 120),
      reps('legs', 'Squat gobelet', 'Haltère 15 kg', 'Haltère contre la poitrine, descendez buste droit, coudes entre les genoux.'),
      reps('back', 'Rowing haltères penché', 'Haltères 2 × 15 kg', 'Buste penché, dos plat, tirez les deux haltères vers les hanches.'),
      reps('abs', 'Crunch vertical', 'Haltère 5 kg', VERTICAL_CRUNCH, 15),
      timed('cardio', BIKE, BIKE, 'Un peu plus vite que le premier bloc, sans être à bout de souffle.', 120),
      reps('chest', 'Développé couché haltères', 'Haltères 2 × 15 kg', 'Sur le banc, descendez les haltères au niveau de la poitrine.'),
      reps('shoulders', 'Presse alternée aux haltères', 'Haltères 2 × 10 kg', 'Haltères aux épaules, poussez un bras au-dessus de la tête, puis l\'autre, sans pencher le buste.'),
    ],
  },
];

/**
 * Version « jour de fatigue » d'un circuit : mêmes exercices, mais tout avec
 * des haltères de 5 kg (la barre est remplacée par deux haltères).
 */
export function lightCircuit(circuit) {
  return {
    ...circuit,
    light: true,
    exercises: circuit.exercises.map((exercise) => {
      // Chevilles et poids de main : déjà légers, gardés tels quels.
      if (exercise.load === ANKLES || exercise.load === HANDS) return exercise;
      // Gilet : retiré ; on garde la règle des haltères de 5 kg.
      if (exercise.load.startsWith(VEST)) {
        return {
          ...exercise,
          name: exercise.name.replace(/ au gilet( lesté)?/, ''),
          // Gilet + poids de main : on garde les poids de main.
          load: exercise.load.includes(HANDS.toLowerCase()) ? HANDS : `Haltères 2 × ${LIGHT_KG} kg`,
          tip: exercise.load.includes(HANDS.toLowerCase())
            ? `Sans le gilet. ${exercise.tip}`
            : `Sans le gilet, avec deux haltères de ${LIGHT_KG} kg. ${exercise.tip}`,
        };
      }
      const withBar = exercise.load === BAR;
      const single = /^Haltère \d/.test(exercise.load);
      // Sans charge à alléger (vélo) : l'exercice ne change pas.
      if (!withBar && !/^Haltères? /.test(exercise.load)) return exercise;
      return {
        ...exercise,
        name: exercise.name.replace(' à la barre', ' aux haltères'),
        load: single ? `Haltère ${LIGHT_KG} kg` : `Haltères 2 × ${LIGHT_KG} kg`,
        tip: withBar ? `Même mouvement, avec deux haltères de ${LIGHT_KG} kg à la place de la barre. ${exercise.tip}` : exercise.tip,
      };
    }),
  };
}

/** Tous les circuits : ceux de la semaine, puis ceux sans jour fixe. */
export const ALL_CIRCUITS = [...CIRCUITS, ...EXTRA_CIRCUITS];

/** Circuit par son nom, ou null. */
export const findCircuit = (name) => ALL_CIRCUITS.find((circuit) => circuit.name === name) || null;

/** Circuit du jour (null seulement si aucun circuit n'est prévu ce jour-là). */
export function circuitForDate(date = new Date()) {
  const weekday = (date.getDay() + 6) % 7; // 0 = lundi
  return weekday < CIRCUITS.length ? CIRCUITS[weekday] : null;
}
