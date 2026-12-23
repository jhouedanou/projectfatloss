import React, { useEffect, useMemo, useState } from 'react';
import { Check, CircleAlert, CirclePlay, Gauge, HeartPulse, Minus, Moon, Pause, Play, Plus, RotateCcw, Timer } from 'lucide-react';
import { INTENSITY_LEVELS, INTENSITY_MODES, getIntensityMode, resolveIntensity, roundsFor, setIntensityMode } from '../services/Intensity';
import {
  ALL_CIRCUITS, ILLUSTRATIONS, LIGHT_KG, REST_CHOICES, WARMUP,
  circuitForDate, findCircuit, lightCircuit, roundRest,
} from '../data/circuits';
import { getAssetPath } from '../utils/paths';
import GuidedSession, { loadSpeed, speedLabel } from './GuidedSession';
import {
  BIKE_CHOICES, CARDIO_ACTIVITIES, CIRCUIT_MET, LIGHT_CIRCUIT_MET, DEFAULT_WEEKLY_GOAL,
  activityKcal, circuitMinutes, circuitSeconds, clampGoal, clockLabel, dailyDeficit, dayPlan, daySchedule, goalChoices,
  cardioRate, cardioRates, minutesAtRate, parseClock, sessionKcal as kcalOf,
} from '../services/Plan';
import { REST_TIPS, dayProgram } from '../data/week';
import { REAL_WALK_MINUTES, dayKey, isWalk } from '../services/FitMetrics';
import { addOwnSession, getWeeklyGoalKg, removeFitSession, setWeeklyGoalKg } from '../services/FitStore';

const PROGRESS_KEY = 'fit_session_progress';
// Heure de lever, pour les horaires conseillés (« 06:30 »).
const WAKE_KEY = 'fit_wake_time';
const DEFAULT_WAKE = '06:30';

function loadWake() {
  try {
    const saved = localStorage.getItem(WAKE_KEY);
    if (parseClock(saved) != null) return saved;
  } catch { /* stockage indisponible */ }
  return DEFAULT_WAKE;
}
// Pause entre deux exercices : réglage gardé d'un jour à l'autre.
const REST_KEY = 'fit_station_rest';

function loadRest() {
  try {
    const saved = Number(localStorage.getItem(REST_KEY));
    if (REST_CHOICES.includes(saved)) return saved;
  } catch { /* stockage indisponible */ }
  return null;
}
const MAX_SECONDS = 30 * 60;

const fmt = (value, decimals = 0) =>
  Number(value).toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
const clock = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
const kgLabel = (kg) => `${fmt(kg, kg % 1 ? 1 : 0)} kg`;
/** « 52 min », « 2 h 05 » */
const duration = (minutes) => (minutes >= 60 ? `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}` : `${minutes} min`);
const CARDIO_STEP = 5;
const CARDIO_MAX = 180;
const CARDIO_EXTRA = 15;

/** Recherche YouTube d'une vidéo de démonstration (comme l'ancien bouton « Tutoriel »). */
const tutorialUrl = (name) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`exercice ${name} tutoriel`)}`;

/** Avancement de la séance du jour, gardé sur l'appareil : tours faits, chrono, complément visé, minutes du cardio. */
function loadProgress(day) {
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {};
    if (saved.day === day) return saved;
  } catch { /* stockage indisponible */ }
  return { day, rounds: 0, elapsed: 0, startedAt: null, bikeMinutes: null, cardioMinutes: {} };
}

/**
 * Onglet « Séance » : le circuit du jour avec la fiche de chaque exercice
 * (illustration, charge, consigne, vidéo), la séance guidée ou les tours à
 * cocher avec un chrono de 30 minutes, le vélo en complément et le calcul du
 * jour pour l'objectif.
 * @param {Array} sessions - toutes les séances connues (pour voir ce qui est déjà fait aujourd'hui)
 * @param {number} weightKg - dernier poids connu
 * @param {Array} points - pesées (weightSeries), pour régler l'intensité
 * @param {() => void} onChange - appelé après un enregistrement, pour relire les données
 */
export default function SessionTab({ sessions, weightKg, points = [], onChange }) {
  const today = dayKey(new Date());
  const dayCircuit = circuitForDate(new Date());
  const [progress, setProgress] = useState(() => loadProgress(today));
  // Circuit du jour, sauf si un autre a été choisi aujourd'hui.
  const baseCircuit = findCircuit(progress.circuitName) || dayCircuit;
  const [storedGoalKg, setGoalKg] = useState(() => getWeeklyGoalKg() || DEFAULT_WEEKLY_GOAL);
  // Au plus 1 % du poids par semaine : un objectif plus haut est ramené au plafond.
  const goals = goalChoices(weightKg);
  const goalKg = clampGoal(storedGoalKg, weightKg);
  // Programme de la semaine : séance 2 du jour, ou repos le dimanche.
  const program = dayProgram(new Date());
  const [wake, setWake] = useState(loadWake);
  const chooseWake = (value) => {
    setWake(value);
    if (parseClock(value) == null) return;
    try { localStorage.setItem(WAKE_KEY, value); } catch { /* stockage indisponible */ }
  };

  // Intensité : réglée d'après la graisse (ou choisie). Elle donne les tours,
  // le vélo, la pause et les charges ; un réglage fait à la main gagne.
  const [intensityMode, setMode] = useState(getIntensityMode);
  const intensity = useMemo(() => resolveIntensity(intensityMode, points, goalKg, today), [intensityMode, points, goalKg, today]);
  const chooseIntensity = (mode) => { setIntensityMode(mode); setMode(mode); };

  const [chosenRest, setChosenRest] = useState(loadRest);
  const stationRest = chosenRest ?? intensity.stationRest;
  const chooseRest = (seconds) => {
    setChosenRest(seconds);
    try { localStorage.setItem(REST_KEY, String(seconds)); } catch { /* stockage indisponible */ }
  };

  // Jour de fatigue (ou niveau doux) : mêmes exercices, tout avec des haltères de 5 kg.
  const light = progress.light ?? intensity.lightLoads;
  const circuit = useMemo(() => {
    if (!baseCircuit) return null;
    const withLoads = light ? lightCircuit(baseCircuit) : baseCircuit;
    // Jour de fatigue : jamais de tour en plus, même au niveau soutenu.
    const level = light && intensity.roundsDelta > 0 ? { ...intensity, roundsDelta: 0 } : intensity;
    const rounds = roundsFor(withLoads, level, (c) => circuitSeconds(c, stationRest), MAX_SECONDS);
    return { ...withLoads, rounds };
  }, [baseCircuit, light, intensity, stationRest]);
  const [, tick] = useState(0);
  const [guided, setGuided] = useState(false);

  const save = (patch) => setProgress((current) => {
    const next = { ...current, ...patch };
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(next)); } catch { /* stockage indisponible */ }
    return next;
  });

  // Chrono : le temps écoulé se calcule depuis l'heure de départ, il reste
  // juste même si l'app est mise en veille ou rechargée.
  const running = progress.startedAt != null;
  const elapsed = Math.round(progress.elapsed + (running ? (Date.now() - progress.startedAt) / 1000 : 0));
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  const circuitId = `app-circuit-${today}`;
  const todaySessions = sessions.filter((s) => dayKey(new Date(s.startMs)) === today);
  const circuitDone = todaySessions.some((s) => String(s.id) === circuitId);

  // ── Cardio pour compléter ──
  // Séance cochée ici : `app-cardio-<activité>-<jour>` (`app-bike-<jour>` avant).
  const cardioId = (key) => `app-cardio-${key}-${today}`;
  const ownCardio = (key) => todaySessions.find((s) => String(s.id) === cardioId(key) || (key === 'bike' && String(s.id) === `app-bike-${today}`));
  const ownIds = new Set(CARDIO_ACTIVITIES.map((a) => ownCardio(a.key)).filter(Boolean).map((s) => String(s.id)));
  // Séances du jour venues d'ailleurs (Strava, Holofit, Health Connect…), hors musculation.
  const outside = todaySessions.filter((s) => s.kind !== 'strength' && !String(s.id).startsWith('app-'));
  const sessionKcal = (s) => kcalOf(s, weightKg);
  // Marche du jour déjà mesurée (Strava…) : rien à cocher dans la liste.
  const measuredWalk = outside.find((s) => isWalk(s) && s.minutes >= REAL_WALK_MINUTES);
  const cardioDone = [...todaySessions.filter((s) => ownIds.has(String(s.id))), ...outside];
  const cardioDoneKcal = cardioDone.reduce((sum, s) => sum + sessionKcal(s), 0);
  // Complément visé : des minutes de vélo, réglées d'office par l'intensité.
  // Jour de repos : rien de visé, sauf choix fait à la main.
  const chosenBike = progress.bikeMinutes ?? (program.rest ? 0 : intensity.bikeMinutes);
  // kcal par minute de chaque activité : mesurées sur les séances lues dans Health, sinon estimées.
  const rates = useMemo(() => cardioRates(sessions, weightKg), [sessions, weightKg]);
  const rateOf = (activity) => cardioRate(activity, weightKg, rates);
  const targetKcal = Math.round(rateOf(CARDIO_ACTIVITIES[0]) * chosenBike);

  const plannedMinutes = circuit ? circuitMinutes(circuit, stationRest) : 0;
  const doneMinutes = circuitDone ? todaySessions.find((s) => String(s.id) === circuitId).minutes : plannedMinutes;
  const circuitMet = circuit?.light ? LIGHT_CIRCUIT_MET : CIRCUIT_MET;
  const plan = dayPlan({
    kgPerWeek: goalKg, weightKg, circuitMin: doneMinutes, circuitMet,
    // Rien de fait : on compte le complément visé ; sinon ce qui est fait.
    cardioKcal: cardioDone.length ? cardioDoneKcal : targetKcal,
  });
  // Ce qui reste après les séances cochées : complément, et tout le déficit.
  const leftComplement = Math.max(0, targetKcal - cardioDoneKcal);
  const leftDeficit = Math.max(0, dailyDeficit(goalKg) - activityKcal(circuitMet, doneMinutes, weightKg) - cardioDoneKcal);

  const record = (session) => {
    addOwnSession(session);
    import('../services/FitSync').then(({ sendSessionToHealth }) => sendSessionToHealth(session)).catch(() => {});
    import('../services/SyncService').then(({ syncData }) => syncData()).catch(() => {});
    onChange();
  };

  /** @param {number} [guidedSeconds] - durée réelle, quand la séance guidée vient de finir */
  const finishCircuit = (guidedSeconds) => {
    const seconds = Math.max(60, guidedSeconds || elapsed || plannedMinutes * 60);
    const minutes = Math.round(seconds / 60);
    const endMs = Date.now();
    save({ elapsed: seconds, startedAt: null, rounds: Math.max(progress.rounds, circuit.rounds) });
    record({
      id: circuitId,
      kind: 'strength',
      label: 'Circuit',
      title: `Circuit · ${circuit.name}${circuit.light ? ' (jour de fatigue)' : ''}`,
      app: 'Project Fat Loss',
      startMs: endMs - seconds * 1000,
      endMs,
      minutes,
      kcal: activityKcal(circuit.light ? LIGHT_CIRCUIT_MET : CIRCUIT_MET, minutes, weightKg),
      km: null,
      source: 'app',
      rounds: circuit.rounds,
    });
  };

  const undo = (id) => {
    removeFitSession(id);
    import('../services/SyncService').then(({ syncData }) => syncData()).catch(() => {});
    onChange();
  };

  /** Minutes proposées pour une activité : celles réglées à la main, sinon le complément restant. */
  const cardioMinutes = (activity) => {
    const chosen = progress.cardioMinutes?.[activity.key];
    if (chosen) return chosen;
    // Complément déjà atteint : une courte séance en plus, au choix.
    const needed = minutesAtRate(leftComplement, rateOf(activity)) || CARDIO_EXTRA;
    return Math.min(CARDIO_MAX, needed);
  };

  // Activité conseillée par le programme : en tête de liste.
  const advised = CARDIO_ACTIVITIES.find((a) => a.key === program.activity) || null;
  const cardioList = advised ? [advised, ...CARDIO_ACTIVITIES.filter((a) => a !== advised)] : CARDIO_ACTIVITIES;
  const advisedDone = advised ? ownCardio(advised.key) : null;
  const advisedMinutes = advised ? (advisedDone ? advisedDone.minutes : cardioMinutes(advised)) : 0;
  const schedule = daySchedule(parseClock(wake) ?? parseClock(DEFAULT_WAKE), circuit ? plannedMinutes : 0, advisedMinutes);
  const weekday = new Date().toLocaleDateString('fr-FR', { weekday: 'long' });

  const stepCardio = (activity, delta) => {
    const minutes = Math.min(CARDIO_MAX, Math.max(1, cardioMinutes(activity) + delta));
    save({ cardioMinutes: { ...(progress.cardioMinutes || {}), [activity.key]: minutes } });
  };

  const toggleCardio = (activity) => {
    const own = ownCardio(activity.key);
    if (own) return undo(own.id);
    const minutes = cardioMinutes(activity);
    const endMs = Date.now();
    return record({
      id: cardioId(activity.key),
      kind: activity.kind,
      label: activity.label,
      title: activity.label,
      app: 'Project Fat Loss',
      startMs: endMs - minutes * 60000,
      endMs,
      minutes,
      kcal: Math.round(rateOf(activity) * minutes),
      km: null,
      source: 'app',
      hcType: activity.hcType,
    });
  };

  const chooseGoal = (kg) => {
    setGoalKg(kg);
    setWeeklyGoalKg(kg);
    import('../services/SyncService').then(({ syncData }) => syncData()).catch(() => {});
    onChange();
  };

  // Visibles d'abord : l'activité conseillée, la marche et celles déjà faites. Sans conseil (repos), toutes.
  const mainCardio = advised ? cardioList.filter((a) => a === advised || a.always || ownCardio(a.key)) : cardioList;
  const otherCardio = cardioList.filter((a) => !mainCardio.includes(a));

  /** Une activité de la liste : minutes conseillées, réglage, case « Fait ». */
  const cardioItem = (activity) => {
    const own = ownCardio(activity.key);
    const outsideDone = activity.key === 'walk' ? measuredWalk : null;
    const minutes = own ? own.minutes : cardioMinutes(activity);
    const forComplement = minutesAtRate(leftComplement, rateOf(activity));
    const forDeficit = minutesAtRate(leftDeficit, rateOf(activity));
    const measured = rates[activity.key];
    return (
      <li key={activity.key} className={own || outsideDone ? 'done' : ''}>
        <div className="se-cardio-head">
          <div>
            <strong>{activity.label}</strong>
            {activity === advised && <em className="se-advised">Conseillé aujourd'hui</em>}
            <span>{activity.hint}</span>
            <span className="se-cardio-rate">
              {measured
                ? `${fmt(measured.perMinute, 1)} kcal par minute, d'après ${measured.count > 1 ? `vos ${measured.count} dernières séances` : 'votre dernière séance'} dans Health`
                : `Environ ${fmt(rateOf(activity), 1)} kcal par minute (estimation : aucune séance lue dans Health)`}
            </span>
          </div>
          {!own && !outsideDone && (
            <div className="se-cardio-need">
              <strong>{forComplement ? duration(forComplement) : '—'}</strong>
              <span>{forComplement ? 'pour le complément' : 'complément atteint'}</span>
            </div>
          )}
        </div>
        {!own && !outsideDone && (
          <p className="se-cardio-all">
            {forDeficit ? `Tout le déficit restant, sans rien retirer de l'assiette : ${duration(forDeficit)}` : 'Déficit du jour couvert.'}
          </p>
        )}
        {outsideDone ? (
          <p className="se-done">
            <Check size={18} strokeWidth={3} aria-hidden="true" />
            <span>
              Fait : {duration(outsideDone.minutes)}{outsideDone.km ? ` · ${fmt(outsideDone.km, 1)} km` : ''} · environ {fmt(sessionKcal(outsideDone))} kcal{outsideDone.app ? ` (${outsideDone.app})` : ''}
            </span>
          </p>
        ) : (
          <div className="se-cardio-act">
            {!own && (
              <div className="se-stepper" role="group" aria-label={`Minutes de ${activity.label}`}>
                <button type="button" onClick={() => stepCardio(activity, -CARDIO_STEP)} disabled={minutes <= CARDIO_STEP} aria-label={`5 minutes de moins de ${activity.label}`}><Minus size={18} aria-hidden="true" /></button>
                <span aria-live="polite">{minutes} min</span>
                <button type="button" onClick={() => stepCardio(activity, CARDIO_STEP)} disabled={minutes >= CARDIO_MAX} aria-label={`5 minutes de plus de ${activity.label}`}><Plus size={18} aria-hidden="true" /></button>
              </div>
            )}
            <button type="button" className={`se-check${own ? ' done' : ''}`} role="checkbox" aria-checked={!!own} onClick={() => toggleCardio(activity)}>
              <span className="se-box">{own && <Check size={15} strokeWidth={3} aria-hidden="true" />}</span>
              <span>
                {own ? `Fait : ${own.minutes} min` : 'Fait'}
                <small> · environ {fmt(own ? sessionKcal(own) : Math.round(rateOf(activity) * minutes))} kcal</small>
              </span>
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <>
      {/* ── Séance du jour : quoi faire, et le bouton pour commencer ── */}
      <section className="db-card db-wide se-hero" aria-labelledby="se-hero-title">
        <p className="se-hero-day">{weekday}{circuit && baseCircuit !== dayCircuit ? ' · circuit choisi' : ''}</p>
        <h3 id="se-hero-title">{circuit ? circuit.name : program.title}</h3>
        {circuit ? (
          <>
            <p className="se-hero-focus">{circuit.focus}</p>
            <dl className="se-hero-facts">
              <div><dt>Durée</dt><dd>{doneMinutes} min</dd></div>
              <div><dt>Exercices</dt><dd>{circuit.exercises.length} × {circuit.rounds} tours</dd></div>
              <div><dt>Dépense</dt><dd>{fmt(plan.circuitKcal)} kcal</dd></div>
            </dl>
            {circuitDone ? (
              <p className="se-done"><Check size={18} strokeWidth={3} aria-hidden="true" /> Circuit fait aujourd'hui.</p>
            ) : (
              <>
                <label className="se-light">
                  <input
                    type="checkbox"
                    checked={!!light}
                    disabled={running}
                    onChange={(event) => save({ light: event.target.checked })}
                  />
                  <span>
                    <strong>Jour de fatigue</strong>
                    Mêmes exercices, tout avec des haltères de {LIGHT_KG} kg.
                  </span>
                </label>
                <button type="button" className="db-btn primary se-guided" onClick={() => setGuided(true)}>
                  <Play size={20} aria-hidden="true" /> Commencer la séance guidée
                </button>
              </>
            )}
          </>
        ) : (
          <p className="se-hero-focus">{program.how} {program.why}</p>
        )}
        {!program.rest && (
          <div className="se-second">
            <p className="se-second-title">
              <strong>Plus tard : {program.title}, {advisedMinutes} min{advisedDone ? ' · fait' : ''}</strong>
              {schedule.cardio != null && <span>{clockLabel(schedule.cardio)}</span>}
            </p>
            <p>{program.how}</p>
            {program.games.length > 0 && <p>Jeux : {program.games.join(' ou ')}.</p>}
            {program.bonus && <p>{program.bonus}</p>}
          </div>
        )}
      </section>

      {/* ── Circuit du jour ─────────────────────────────────────── */}
      <section className="db-card db-wide se" aria-labelledby="se-title">
        <div className="db-card-head">
          <h3 id="se-title">
            {!circuit ? 'Pas de circuit aujourd\'hui' : `${baseCircuit === dayCircuit ? 'Circuit du jour' : 'Circuit choisi'} : ${circuit.name}`}
          </h3>
          {circuit && <span className="db-card-note">{circuit.rounds} tours · {plannedMinutes} min</span>}
        </div>

        {!circuit ? (
          <p className="se-rest">{program.rest ? `${program.title}. ${program.how}` : 'Jour de repos pour les muscles. Seul le cardio est au programme, plus bas.'}</p>
        ) : (
          <>
            {!circuitDone && (
              <details className="se-adapt">
                <summary>Changer de circuit, régler la pause</summary>
            <div className="se-pick">
                <label htmlFor="se-pick">Changer de circuit</label>
                <select
                  id="se-pick"
                  value={baseCircuit.name}
                  disabled={running}
                  onChange={(event) => save({ circuitName: event.target.value, rounds: 0, elapsed: 0, startedAt: null })}
                >
                  {ALL_CIRCUITS.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}{c === dayCircuit ? ' (circuit du jour)' : ''}
                    </option>
                  ))}
                </select>
              </div>
                <div className="se-option">
                  <span id="se-rest-label">Pause entre deux exercices</span>
                  <div className="db-metrics se-choices" role="radiogroup" aria-labelledby="se-rest-label">
                    {REST_CHOICES.map((seconds) => (
                      <button
                        key={seconds}
                        type="button"
                        role="radio"
                        aria-checked={seconds === stationRest}
                        className={`db-metric${seconds === stationRest ? ' active' : ''}`}
                        onClick={() => chooseRest(seconds)}
                      >
                        {seconds} s
                      </button>
                    ))}
                  </div>
                </div>
              </details>
            )}
            <p className="se-focus">{circuit.focus}. {stationRest} s entre deux exercices, {roundRest(stationRest)} s entre deux tours.</p>
            <p className="se-warmup">{WARMUP}</p>

            <ol className="se-list">
              {circuit.exercises.map((exercise, index) => (
                // Un même exercice peut revenir dans un tour (vélo) : l'index distingue.
                <li key={`${index}-${exercise.name}`}>
                  <img
                    className="se-ex-illu"
                    src={getAssetPath(`/illustrations/${exercise.illustration}.webp`)}
                    alt={`Illustration : ${ILLUSTRATIONS[exercise.illustration]}`}
                    width="96"
                    height="96"
                    loading="lazy"
                  />
                  <div className="se-ex-copy">
                    <div className="se-ex-head">
                      <span className="se-ex-name">{exercise.name}</span>
                      <span className="se-ex-count">{exercise.reps ? `${exercise.reps} rép.` : `${exercise.seconds} s`}</span>
                    </div>
                    <span className="se-ex-load">{exercise.load}</span>
                    <p className="se-ex-tip">{exercise.tip}</p>
                    <a className="se-ex-video" href={tutorialUrl(exercise.name)} target="_blank" rel="noopener noreferrer">
                      <CirclePlay size={16} aria-hidden="true" /> Tutoriel vidéo
                      <span className="sr-only"> pour {exercise.name} (nouvel onglet)</span>
                    </a>
                  </div>
                </li>
              ))}
            </ol>

            {/* Vitesse réglée dans la séance guidée : l'estimation suppose 1x. */}
            {!circuitDone && !guided && loadSpeed() !== 1 && (
              <p className="se-or">Répétitions en {speedLabel(loadSpeed())} : séance plus courte que l'estimation.</p>
            )}
            {!circuitDone && <p className="se-or">Sans la séance guidée : suivez la liste à votre rythme, avec les tours et le chrono.</p>}

            {/* Tours : une pastille par tour, à toucher quand il est fait */}
            <div className="se-rounds" role="group" aria-label="Tours faits">
              {Array.from({ length: circuit.rounds }, (_, i) => {
                const done = i < progress.rounds;
                return (
                  <button
                    key={i}
                    type="button"
                    className={`se-round${done ? ' done' : ''}`}
                    aria-pressed={done}
                    onClick={() => save({ rounds: done && i === progress.rounds - 1 ? i : i + 1 })}
                  >
                    {done ? <Check size={18} strokeWidth={3} aria-hidden="true" /> : null}
                    Tour {i + 1}
                  </button>
                );
              })}
            </div>

            {/* Chrono */}
            <div className={`se-timer${elapsed >= MAX_SECONDS ? ' over' : ''}`}>
              <Timer size={20} aria-hidden="true" />
              <span className="se-clock" role="timer" aria-label={`Chrono : ${Math.floor(elapsed / 60)} minutes ${elapsed % 60} secondes`}>
                {clock(elapsed)}
              </span>
              <span className="se-clock-max">/ 30:00</span>
              <div className="se-timer-actions">
                {running ? (
                  <button type="button" className="db-btn small" onClick={() => save({ elapsed, startedAt: null })}>
                    <Pause size={15} aria-hidden="true" /> Pause
                  </button>
                ) : (
                  <button type="button" className="db-btn small" onClick={() => save({ startedAt: Date.now() })} disabled={circuitDone}>
                    <Play size={15} aria-hidden="true" /> {elapsed ? 'Reprendre' : 'Démarrer'}
                  </button>
                )}
                <button
                  type="button"
                  className="db-icon-btn"
                  aria-label="Remettre le chrono à zéro"
                  disabled={circuitDone || (!elapsed && !running)}
                  onClick={() => save({ elapsed: 0, startedAt: null, rounds: 0 })}
                >
                  <RotateCcw size={18} />
                </button>
              </div>
            </div>
            {elapsed >= MAX_SECONDS && !circuitDone && (
              <p className="se-note warn"><CircleAlert size={15} aria-hidden="true" /> 30 minutes atteintes : terminez le tour en cours et arrêtez-vous.</p>
            )}

            {circuitDone ? (
              <p className="se-done">
                <Check size={18} strokeWidth={3} aria-hidden="true" />
                <span>Séance enregistrée : {doneMinutes} min, environ {fmt(plan.circuitKcal)} kcal.</span>
                <button type="button" className="db-link" onClick={() => undo(circuitId)}>Annuler</button>
              </p>
            ) : (
              <button type="button" className="db-btn se-finish" onClick={() => finishCircuit()}>
                <Check size={16} aria-hidden="true" /> Séance terminée
              </button>
            )}
          </>
        )}
      </section>

      {guided && circuit && (
        <GuidedSession
          circuit={circuit}
          stationRest={stationRest}
          onRound={(round) => save({ rounds: round })}
          onFinish={(seconds) => { setGuided(false); finishCircuit(seconds); }}
          onClose={() => setGuided(false)}
        />
      )}

      {/* ── Cardio pour compléter ───────────────────────────────── */}
      <section className="db-card se-bike" aria-labelledby="se-bike-title">
        <div className="db-card-head">
          <h3 id="se-bike-title"><HeartPulse size={17} aria-hidden="true" /> Cardio pour compléter</h3>
          <span className="db-card-note">{leftComplement > 0 ? `reste environ ${fmt(leftComplement)} kcal` : 'Complément atteint'}</span>
        </div>
        <p className="se-or se-cardio-label" id="se-target-label">Complément visé, en minutes de vélo (environ {fmt(targetKcal)} kcal)</p>
        <div className="db-metrics se-choices" role="radiogroup" aria-labelledby="se-target-label">
          {BIKE_CHOICES.map((minutes) => (
            <button
              key={minutes}
              type="button"
              role="radio"
              aria-checked={minutes === chosenBike}
              className={`db-metric${minutes === chosenBike ? ' active' : ''}`}
              onClick={() => save({ bikeMinutes: minutes })}
            >
              {minutes} min
            </button>
          ))}
        </div>
        {outside.length > 0 && (
          <p className="se-done">
            <Check size={18} strokeWidth={3} aria-hidden="true" />
            <span>
              Déjà enregistré ailleurs aujourd'hui : {outside.map((s) => `${s.label || s.title} ${s.minutes} min`).join(', ')} (environ {fmt(outside.reduce((sum, s) => sum + sessionKcal(s), 0))} kcal).
            </span>
          </p>
        )}
        <p className="se-or">Choisissez une ou plusieurs activités. Les minutes se recalculent à chaque case cochée.</p>
        <ul className="se-cardio">
          {mainCardio.map(cardioItem)}
        </ul>
        {otherCardio.length > 0 && (
          <details className="se-adapt">
            <summary>Autres activités : {otherCardio.map((a) => a.label).join(', ')}</summary>
            <ul className="se-cardio">{otherCardio.map(cardioItem)}</ul>
          </details>
        )}
        <p className="db-caption">
          Les minutes viennent de vos séances lues dans Health (8 dernières de 10 min ou plus, sur 90 jours). Sans séance : estimation prudente pour {fmt(weightKg, 1)} kg, effort modéré ; la boxe VR est estimée d'après une étude sur une autre app de boxe en réalité virtuelle.
        </p>
      </section>

      {/* ── Le calcul du jour ───────────────────────────────────── */}
      <section className="db-card se-plan" aria-labelledby="se-plan-title">
        <div className="db-card-head">
          <h3 id="se-plan-title">Objectif par semaine</h3>
        </div>
        <div className="db-metrics se-choices" role="radiogroup" aria-label="Kilos à perdre par semaine">
          {goals.map((kg) => (
            <button
              key={kg}
              type="button"
              role="radio"
              aria-checked={kg === goalKg}
              className={`db-metric${kg === goalKg ? ' active' : ''}`}
              onClick={() => chooseGoal(kg)}
            >
              −{kgLabel(kg)}
            </button>
          ))}
        </div>

        <table className="se-math">
          <caption className="sr-only">Calcul du jour pour {kgLabel(goalKg)} par semaine</caption>
          <tbody>
            <tr><th scope="row">Déficit à tenir chaque jour</th><td>{fmt(plan.deficit)} kcal</td></tr>
            <tr><th scope="row">Circuit ({doneMinutes} min)</th><td>− {fmt(plan.circuitKcal)} kcal</td></tr>
            {cardioDone.length ? cardioDone.map((session) => (
              <tr key={session.id}><th scope="row">{session.label || session.title} ({session.minutes} min)</th><td>− {fmt(sessionKcal(session))} kcal</td></tr>
            )) : (
              <tr><th scope="row">Cardio visé ({chosenBike} min de vélo)</th><td>− {fmt(plan.cardioKcal)} kcal</td></tr>
            )}
            <tr className="se-math-total"><th scope="row">Reste à retirer de l'assiette</th><td>{fmt(plan.foodKcal)} kcal</td></tr>
          </tbody>
        </table>
        <p className="db-caption">
          Estimations pour {fmt(weightKg, 1)} kg : 1 kg de graisse vaut environ 7 700 kcal ; la dépense du sport est comptée en plus du repos.
        </p>
        {plan.fast && (
          <p className="se-note warn">
            <CircleAlert size={15} aria-hidden="true" />
            <span>
              {kgLabel(goalKg)} par semaine dépasse 1 % de votre poids : c'est un rythme rapide, à suivre avec un médecin.
            </span>
          </p>
        )}
      </section>

      {/* ── Intensité : réglée d'après la graisse ───────────────── */}
      <details className="db-card db-wide se-intensity se-fold">
        <summary className="db-card-head">
          <h3 id="se-int-title"><Gauge size={17} aria-hidden="true" /> Intensité : {intensity.label.toLowerCase()}</h3>
          <span className="db-card-note">{intensity.auto ? 'Réglée d\'après vos pesées' : 'Choisie à la main'}</span>
        </summary>
        <p className="se-int-reason">{intensity.reason}</p>
        <p className="se-int-effect">
          {circuit ? `${circuit.rounds} tours` : 'Pas de circuit'} · cardio {intensity.bikeMinutes} min · pause {intensity.stationRest} s
          {intensity.lightLoads ? ` · haltères de ${LIGHT_KG} kg` : ' · charges normales'}
        </p>
        <div className="db-metrics se-choices" role="radiogroup" aria-label="Intensité">
          {INTENSITY_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={mode === intensityMode}
              className={`db-metric${mode === intensityMode ? ' active' : ''}`}
              disabled={running || circuitDone}
              onClick={() => chooseIntensity(mode)}
            >
              {mode === 'auto' ? 'Automatique' : INTENSITY_LEVELS[mode].label}
            </button>
          ))}
        </div>
      </details>

      {/* ── Repos et horaires ───────────────────────────────────── */}
      <details className="db-card db-wide se-sleep se-fold">
        <summary className="db-card-head">
          <h3 id="se-sleep-title"><Moon size={17} aria-hidden="true" /> Repos et horaires</h3>
          <span className="db-card-note">8 h de sommeil visées</span>
        </summary>
        <div className="se-option">
          <label htmlFor="se-wake">Heure de lever</label>
          <input
            id="se-wake"
            className="se-wake"
            type="time"
            step="900"
            value={wake}
            onChange={(event) => chooseWake(event.target.value)}
          />
        </div>
        <table className="se-math">
          <caption className="sr-only">Horaires conseillés pour un lever à {clockLabel(schedule.wake)}</caption>
          <tbody>
            {!program.rest && schedule.first != null && (
              <tr><th scope="row">Séance 1 (muscu)</th><td>{clockLabel(schedule.first)}</td></tr>
            )}
            {!program.rest && advised && (
              <tr>
                <th scope="row">Séance 2 (cardio) : au moins 6 h après, finie 3 h avant le coucher</th>
                <td>{schedule.tight ? `dès ${clockLabel(schedule.cardioEarliest)}` : `entre ${clockLabel(schedule.cardioEarliest)} et ${clockLabel(schedule.cardioLatest)}`}</td>
              </tr>
            )}
            <tr><th scope="row">Dernier repas</th><td>vers {clockLabel(schedule.lastMeal)}</td></tr>
            <tr><th scope="row">Casque VR et écrans rangés</th><td>{clockLabel(schedule.screensOff)}</td></tr>
            <tr className="se-math-total"><th scope="row">Coucher</th><td>{clockLabel(schedule.bed)}</td></tr>
          </tbody>
        </table>
        {!program.rest && schedule.tight && (
          <p className="se-note warn">
            <CircleAlert size={15} aria-hidden="true" />
            <span>Avec ce lever, 6 h entre les séances et 3 h avant le coucher ne tiennent pas ensemble : faites la séance 2 plus courte, dès {clockLabel(schedule.cardioEarliest)}.</span>
          </p>
        )}
        <ul className="se-tips">
          {REST_TIPS.map((tip) => <li key={tip}>{tip}</li>)}
        </ul>
        <p className="db-caption">Repères généraux pour un adulte (7 à 9 h de sommeil), pas un avis médical.</p>
      </details>
    </>
  );
}
