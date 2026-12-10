import React, { useEffect, useMemo, useState } from 'react';
import { Bike, Check, CircleAlert, CirclePlay, Gauge, Pause, Play, RotateCcw, Timer, Volume2 } from 'lucide-react';
import { INTENSITY_LEVELS, INTENSITY_MODES, getIntensityMode, resolveIntensity, roundsFor, setIntensityMode } from '../services/Intensity';
import {
  ALL_CIRCUITS, ILLUSTRATIONS, LIGHT_KG, REST_CHOICES, WARMUP,
  circuitForDate, findCircuit, lightCircuit, roundRest,
} from '../data/circuits';
import { getAssetPath } from '../utils/paths';
import GuidedSession, { loadSpeed, speedLabel } from './GuidedSession';
import {
  BIKE_CHOICES, BIKE_MET, CIRCUIT_MET, LIGHT_CIRCUIT_MET, DEFAULT_WEEKLY_GOAL, WEEKLY_GOALS,
  activityKcal, circuitMinutes, circuitSeconds, dayPlan,
} from '../services/Plan';
import { dayKey } from '../services/FitMetrics';
import { addOwnSession, getWeeklyGoalKg, removeFitSession, setWeeklyGoalKg } from '../services/FitStore';

const PROGRESS_KEY = 'fit_session_progress';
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

/** Recherche YouTube d'une vidéo de démonstration (comme l'ancien bouton « Tutoriel »). */
const tutorialUrl = (name) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`exercice ${name} tutoriel`)}`;

/** Avancement de la séance du jour, gardé sur l'appareil : tours faits, chrono, vélo choisi. */
function loadProgress(day) {
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {};
    if (saved.day === day) return saved;
  } catch { /* stockage indisponible */ }
  return { day, rounds: 0, elapsed: 0, startedAt: null, bikeMinutes: null };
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
  const [goalKg, setGoalKg] = useState(() => getWeeklyGoalKg() || DEFAULT_WEEKLY_GOAL);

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
  const bikeId = `app-bike-${today}`;
  const todaySessions = sessions.filter((s) => dayKey(new Date(s.startMs)) === today);
  const circuitDone = todaySessions.some((s) => String(s.id) === circuitId);
  const ownBike = todaySessions.find((s) => String(s.id) === bikeId);
  // Vélo du jour venu d'ailleurs (Strava, Holofit, Health Connect…).
  const otherBikeMinutes = todaySessions
    .filter((s) => s.kind === 'bike' && String(s.id) !== bikeId)
    .reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
  const bikeDone = !!ownBike || otherBikeMinutes > 0;
  const chosenBike = progress.bikeMinutes ?? intensity.bikeMinutes;
  const bikeMinutes = ownBike ? ownBike.minutes : otherBikeMinutes || chosenBike;

  const plannedMinutes = circuit ? circuitMinutes(circuit, stationRest) : 0;
  const doneMinutes = circuitDone ? todaySessions.find((s) => String(s.id) === circuitId).minutes : plannedMinutes;
  const plan = dayPlan({ kgPerWeek: goalKg, weightKg, circuitMin: doneMinutes, bikeMin: bikeMinutes, circuitMet: circuit?.light ? LIGHT_CIRCUIT_MET : CIRCUIT_MET });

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
    });
  };

  const undo = (id) => {
    removeFitSession(id);
    import('../services/SyncService').then(({ syncData }) => syncData()).catch(() => {});
    onChange();
  };

  const toggleBike = () => {
    if (ownBike) return undo(bikeId);
    const endMs = Date.now();
    return record({
      id: bikeId,
      kind: 'bike',
      label: 'Vélo',
      title: 'Vélo',
      app: 'Project Fat Loss',
      startMs: endMs - chosenBike * 60000,
      endMs,
      minutes: chosenBike,
      kcal: activityKcal(BIKE_MET, chosenBike, weightKg),
      km: null,
      source: 'app',
    });
  };

  const chooseGoal = (kg) => {
    setGoalKg(kg);
    setWeeklyGoalKg(kg);
    import('../services/SyncService').then(({ syncData }) => syncData()).catch(() => {});
    onChange();
  };


  return (
    <>
      {/* ── Intensité : réglée d'après la graisse ───────────────── */}
      <section className="db-card db-wide se-intensity" aria-labelledby="se-int-title">
        <div className="db-card-head">
          <h3 id="se-int-title"><Gauge size={17} aria-hidden="true" /> Intensité : {intensity.label.toLowerCase()}</h3>
          <span className="db-card-note">{intensity.auto ? 'Réglée d\'après vos pesées' : 'Choisie à la main'}</span>
        </div>
        <p className="se-int-reason">{intensity.reason}</p>
        <p className="se-int-effect">
          {circuit ? `${circuit.rounds} tours` : 'Pas de circuit'} · vélo {intensity.bikeMinutes} min · pause {intensity.stationRest} s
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
          <p className="se-rest">Jour de repos pour les muscles. Seul le vélo est au programme, plus bas.</p>
        ) : (
          <>
            {!circuitDone && (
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
            )}
            {!circuitDone && (
              <>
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
              </>
            )}
            <p className="se-focus">{circuit.focus}. {stationRest} s entre deux exercices, {roundRest(stationRest)} s entre deux tours.</p>
            <p className="se-warmup">{WARMUP}</p>

            <ol className="se-list">
              {circuit.exercises.map((exercise) => (
                <li key={exercise.name}>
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

            {/* Séance guidée : un exercice à la fois, répétitions comptées à voix haute */}
            {!circuitDone && (
              <button type="button" className="db-btn primary se-guided" onClick={() => setGuided(true)}>
                <Volume2 size={18} aria-hidden="true" /> Lancer la séance guidée
              </button>
            )}
            {/* Vitesse réglée dans la séance guidée : l'estimation suppose 1x. */}
            {!circuitDone && !guided && loadSpeed() !== 1 && (
              <p className="se-or">Répétitions en {speedLabel(loadSpeed())} : séance plus courte que l'estimation.</p>
            )}
            {!circuitDone && <p className="se-or">Ou suivez la liste à votre rythme, avec les tours et le chrono :</p>}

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
                  <button type="button" className="db-btn small primary" onClick={() => save({ startedAt: Date.now() })} disabled={circuitDone}>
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

      {/* ── Vélo pour compléter ─────────────────────────────────── */}
      <section className="db-card se-bike" aria-labelledby="se-bike-title">
        <div className="db-card-head">
          <h3 id="se-bike-title"><Bike size={17} aria-hidden="true" /> Vélo pour compléter</h3>
        </div>
        {otherBikeMinutes > 0 ? (
          <p className="se-done"><Check size={18} strokeWidth={3} aria-hidden="true" /><span>{otherBikeMinutes} min de vélo déjà enregistrées aujourd'hui.</span></p>
        ) : (
          <>
            <div className="db-metrics se-choices" role="radiogroup" aria-label="Minutes de vélo">
              {BIKE_CHOICES.map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  role="radio"
                  aria-checked={minutes === bikeMinutes}
                  className={`db-metric${minutes === bikeMinutes ? ' active' : ''}`}
                  disabled={!!ownBike}
                  onClick={() => save({ bikeMinutes: minutes })}
                >
                  {minutes} min
                </button>
              ))}
            </div>
            <button type="button" className={`se-check${bikeDone ? ' done' : ''}`} role="checkbox" aria-checked={bikeDone} onClick={toggleBike}>
              <span className="se-box">{bikeDone && <Check size={15} strokeWidth={3} aria-hidden="true" />}</span>
              <span>
                {bikeDone ? `Vélo fait : ${bikeMinutes} min` : `J'ai fait ${bikeMinutes} min de vélo`}
                <small> · environ {fmt(plan.bikeKcal)} kcal</small>
              </span>
            </button>
          </>
        )}
      </section>

      {/* ── Le calcul du jour ───────────────────────────────────── */}
      <section className="db-card se-plan" aria-labelledby="se-plan-title">
        <div className="db-card-head">
          <h3 id="se-plan-title">Objectif par semaine</h3>
        </div>
        <div className="db-metrics se-choices" role="radiogroup" aria-label="Kilos à perdre par semaine">
          {WEEKLY_GOALS.map((kg) => (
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
            <tr><th scope="row">Vélo ({bikeMinutes} min)</th><td>− {fmt(plan.bikeKcal)} kcal</td></tr>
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
    </>
  );
}
