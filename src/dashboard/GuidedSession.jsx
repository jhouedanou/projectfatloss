import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, SkipForward, Volume2, VolumeX, X } from 'lucide-react';
import { ILLUSTRATIONS, STATION_REST, WARMUP, WARMUP_SECONDS, roundRest } from '../data/circuits';

/** Secondes ajoutées par le bouton « + 10 s » pendant une pause. */
const EXTRA_REST = 10;
import { getAssetPath } from '../utils/paths';
import {
  clearSessionNotification, onSessionAction, requestSessionNotifications, showSessionNotification,
} from '../services/DeviceSurfaces';

const VOICE_KEY = 'fit_guided_voice';
const SPEED_KEY = 'fit_guided_speed';
/** Vitesses des répétitions ; chaque toucher du bouton passe à la suivante. */
export const SPEEDS = [1, 1.5, 2, 3, 4];
/** À partir de cette vitesse, la voix ne suit plus : un bip par répétition. */
const BEEP_ONLY_SPEED = 3;

/** Vitesse des répétitions enregistrée (1 par défaut). */
export function loadSpeed() {
  try {
    const saved = Number(localStorage.getItem(SPEED_KEY));
    return SPEEDS.includes(saved) ? saved : 1;
  } catch {
    return 1;
  }
}

/** « 1,5x » */
export const speedLabel = (speed) => `${String(speed).replace('.', ',')}x`;
const NUMBERS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix',
  'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf', 'vingt'];

const clock = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * Étapes de la séance, dans l'ordre : échauffement, puis pour chaque tour
 * chaque exercice suivi de sa pause (`stationRest` secondes entre deux
 * exercices, plus longue entre deux tours ; aucune après le dernier exercice).
 */
export function buildSteps(circuit, stationRest = STATION_REST) {
  const steps = [{ type: 'warmup', seconds: WARMUP_SECONDS }];
  for (let round = 0; round < circuit.rounds; round += 1) {
    circuit.exercises.forEach((exercise, index) => {
      steps.push({ type: 'work', round, index, exercise, seconds: exercise.seconds });
      const lastOfRound = index === circuit.exercises.length - 1;
      const lastOfAll = lastOfRound && round === circuit.rounds - 1;
      if (!lastOfAll) steps.push({ type: 'rest', round, seconds: lastOfRound ? roundRest(stationRest) : stationRest, endsRound: lastOfRound });
    });
  }
  return steps;
}

const RING_RADIUS = 46;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/**
 * Anneau qui se vide pendant l'étape, autour du grand chiffre.
 * @param {number} left - part de l'étape qui reste, de 1 à 0
 * @param {boolean} [rest] - pause ou échauffement : couleur neutre
 */
function CountRing({ left, rest = false }) {
  return (
    <svg className={`gs-ring${rest ? ' rest' : ''}`} viewBox="0 0 100 100" aria-hidden="true">
      <circle className="gs-ring-track" cx="50" cy="50" r={RING_RADIUS} />
      <circle
        className="gs-ring-fill"
        cx="50"
        cy="50"
        r={RING_RADIUS}
        strokeDasharray={RING_LENGTH}
        strokeDashoffset={RING_LENGTH * (1 - left)}
      />
    </svg>
  );
}

/** Bip court, sans fichier son. */
function beep(context, high = false) {
  if (!context) return;
  try {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = high ? 1320 : 880;
    gain.gain.setValueAtTime(0.18, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.18);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.2);
  } catch { /* son indisponible */ }
}

/**
 * Séance guidée, plein écran : un exercice à la fois, répétitions comptées à
 * voix haute, repos qui s'enchaînent tout seuls. Lisible à 1–2 m, mains occupées.
 * @param {Object} circuit - circuit du jour (data/circuits.js)
 * @param {number} [stationRest] - pause entre deux exercices, en secondes
 * @param {(seconds:number) => void} onFinish - séance finie : durée réelle en secondes
 * @param {(round:number) => void} onRound - un tour vient d'être terminé (1, 2…)
 * @param {() => void} onClose - quitter sans enregistrer
 */
export default function GuidedSession({ circuit, stationRest = STATION_REST, onFinish, onRound, onClose }) {
  const steps = useMemo(() => buildSteps(circuit, stationRest), [circuit, stationRest]);
  // Secondes ajoutées à la pause en cours avec « + 10 s ».
  const [extra, setExtra] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [voice, setVoice] = useState(() => {
    try { return localStorage.getItem(VOICE_KEY) !== 'off'; } catch { return true; }
  });
  const [now, setNow] = useState(() => Date.now());
  const [speed, setSpeed] = useState(loadSpeed);

  // Temps : durée déjà passée dans l'étape + temps depuis la dernière reprise.
  // Le calcul part des heures réelles : il reste juste après une mise en veille.
  const timing = useRef({ stepElapsed: 0, resumedAt: Date.now(), total: 0 });
  const audio = useRef(null);
  const announced = useRef({ step: -1, rep: 0, second: null });
  const finished = useRef(false);

  const baseStep = steps[stepIndex];
  // Durée d'une étape : les répétitions suivent la vitesse choisie ; pauses,
  // échauffement et exercices au temps gardent leur durée.
  const stepDuration = (s, atSpeed) => (s.type === 'work' && s.exercise.reps ? s.seconds / atSpeed : s.seconds);
  const step = { ...baseStep, seconds: stepDuration(baseStep, speed) + extra };
  const stepSeconds = timing.current.stepElapsed + (paused ? 0 : (now - timing.current.resumedAt) / 1000);
  const totalSeconds = Math.round(timing.current.total + stepSeconds);
  const remaining = Math.max(0, Math.ceil(step.seconds - stepSeconds));
  const reps = step.type === 'work' ? step.exercise.reps : null;
  // Répétitions : une toutes les (durée ÷ nombre) secondes, la première tout de suite.
  const rep = reps ? Math.min(reps, Math.floor(stepSeconds / (step.seconds / reps)) + 1) : null;
  const next = steps.slice(stepIndex + 1).find((s) => s.type === 'work');

  const say = (text) => {
    if (!voice || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'fr-FR';
      utterance.rate = 1.05;
      window.speechSynthesis.speak(utterance);
    } catch { /* voix indisponible */ }
  };

  const goTo = (index) => {
    if (finished.current) return;
    timing.current = { stepElapsed: 0, resumedAt: Date.now(), total: timing.current.total + Math.min(stepSeconds, step.seconds) };
    if (step.type === 'work' && step.index === circuit.exercises.length - 1) onRound(step.round + 1);
    if (index >= steps.length) {
      finished.current = true;
      say('Séance terminée. Bravo.');
      onFinish(Math.max(60, Math.round(timing.current.total)));
      return;
    }
    setExtra(0);
    setStepIndex(index);
    setNow(Date.now());
  };

  // Horloge : 5 fois par seconde, arrêtée en pause.
  useEffect(() => {
    if (paused) return undefined;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [paused]);

  // Fin d'étape : on passe à la suivante.
  useEffect(() => {
    if (!paused && stepSeconds >= step.seconds) goTo(stepIndex + 1);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // Annonces : début d'étape, chaque répétition, trois bips avant la fin d'un repos.
  useEffect(() => {
    if (paused) return;
    const memo = announced.current;
    if (memo.step !== stepIndex) {
      memo.step = stepIndex;
      memo.rep = 0;
      memo.second = null;
      if (step.type === 'warmup') say('Échauffement, trois minutes.');
      if (step.type === 'rest') say(step.endsRound ? `Tour ${step.round + 1} terminé. ${step.seconds} secondes de pause.` : 'Pause.');
      if (step.type === 'work') {
        beep(audio.current, true);
        say(`${step.exercise.name}. ${step.exercise.reps ? `${step.exercise.reps} répétitions` : `${step.exercise.seconds} secondes`}.`);
      }
    }
    if (rep && rep !== memo.rep) {
      memo.rep = rep;
      // La première répétition est couverte par l'annonce du nom.
      if (rep > 1) {
        beep(audio.current);
        // Trop rapide pour la voix : le bip suffit.
        if (speed < BEEP_ONLY_SPEED) say(NUMBERS[rep] || String(rep));
      }
    }
    if (step.type !== 'work' || !reps) {
      if (remaining <= 3 && remaining >= 1 && memo.second !== remaining) {
        memo.second = remaining;
        beep(audio.current);
      }
    }
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // Notification de l'écran verrouillé (APK) : exercice en cours, compte à
  // rebours tenu par Android, barre de progression. Mise à jour à chaque
  // étape, répétition, pause, et chaque seconde pour les étapes au temps.
  const noticeKey = `${stepIndex}|${paused}|${rep ?? remaining}|${extra}`;
  useEffect(() => {
    const where = step.type === 'warmup' ? 'Échauffement' : `Tour ${step.round + 1} / ${circuit.rounds}`;
    const count = reps ? `${rep} / ${reps}` : clock(remaining);
    showSessionNotification({
      title: step.type === 'work' ? step.exercise.name : step.type === 'warmup' ? 'Échauffement' : `Pause${next ? ` · ensuite : ${next.exercise.name}` : ''}`,
      text: step.type === 'work'
        ? `${where} · exercice ${step.index + 1} / ${circuit.exercises.length} · ${reps ? `${count} rép.` : count} · ${step.exercise.load}`
        : `${where} · ${count}`,
      shortText: count,
      paused,
      endsAtMs: paused ? 0 : Math.round(Date.now() + Math.max(0, step.seconds - stepSeconds) * 1000),
      max: reps || Math.round(step.seconds),
      progress: reps ? rep : Math.min(Math.round(step.seconds), Math.round(stepSeconds)),
    });
  }, [noticeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Boutons de la notification : Pause / Reprendre, Passer.
  const controls = useRef({});
  controls.current = { togglePause: () => togglePause(), skip: () => goTo(stepIndex + 1) };
  useEffect(() => {
    requestSessionNotifications();
    const stop = onSessionAction((action) => {
      if (action === 'toggle') controls.current.togglePause();
      if (action === 'skip') controls.current.skip();
    });
    return () => { stop(); clearSessionNotification(); };
  }, []);

  // Écran allumé pendant la séance, son prêt, voix coupée en sortant.
  useEffect(() => {
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (Context) audio.current = new Context();
    } catch { /* son indisponible */ }
    let lock = null;
    navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => {
      lock?.release?.().catch(() => {});
      audio.current?.close?.().catch(() => {});
      window.speechSynthesis?.cancel();
    };
  }, []);

  const togglePause = () => {
    if (paused) {
      timing.current.resumedAt = Date.now();
      setNow(Date.now());
    } else {
      timing.current.stepElapsed = stepSeconds;
      window.speechSynthesis?.cancel();
    }
    setPaused(!paused);
  };

  // Vitesse suivante. La part faite de l'exercice est gardée : à 6 sur 12, on
  // reste à 6 et seul le rythme change.
  const changeSpeed = () => {
    const nextSpeed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    const done = Math.min(1, stepSeconds / step.seconds);
    timing.current.stepElapsed = done * (stepDuration(baseStep, nextSpeed) + extra);
    timing.current.resumedAt = Date.now();
    setSpeed(nextSpeed);
    setNow(Date.now());
    try { localStorage.setItem(SPEED_KEY, String(nextSpeed)); } catch { /* stockage indisponible */ }
  };

  const toggleVoice = () => {
    const on = !voice;
    setVoice(on);
    if (!on) window.speechSynthesis?.cancel();
    try { localStorage.setItem(VOICE_KEY, on ? 'on' : 'off'); } catch { /* stockage indisponible */ }
  };

  const quit = () => {
    if (window.confirm('Quitter la séance guidée ? La séance ne sera pas enregistrée.')) onClose();
  };

  // Échap quitte (avec confirmation), Espace met en pause.
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') quit();
      if (event.key === ' ' && event.target === document.body) { event.preventDefault(); togglePause(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = step.type === 'work' ? step.exercise : next?.exercise;
  const progress = ((stepIndex + Math.min(1, stepSeconds / step.seconds)) / steps.length) * 100;
  // Part de l'étape qui reste (1 → 0) : l'anneau se vide avec elle.
  const left = Math.max(0, Math.min(1, 1 - stepSeconds / step.seconds));

  return (
    <div className="gs" role="dialog" aria-modal="true" aria-label="Séance guidée">
      <div className="gs-top">
        <button type="button" className="db-icon-btn" onClick={quit} aria-label="Quitter la séance guidée"><X size={22} /></button>
        <div className="gs-where">
          <strong>
            {step.type === 'warmup' ? 'Échauffement' : `Tour ${step.round + 1} / ${circuit.rounds}`}
            {step.type === 'work' ? ` · exercice ${step.index + 1} / ${circuit.exercises.length}` : ''}
          </strong>
          <span>{clock(totalSeconds)} depuis le début</span>
        </div>
        <button
          type="button"
          className={`gs-speed${speed !== 1 ? ' on' : ''}`}
          onClick={changeSpeed}
          aria-label={`Vitesse des répétitions : ${speedLabel(speed)}. Toucher pour changer`}
        >
          {speedLabel(speed)}
        </button>
        <button type="button" className="db-icon-btn" onClick={toggleVoice} aria-label={voice ? 'Couper la voix' : 'Activer la voix'} aria-pressed={voice}>
          {voice ? <Volume2 size={22} /> : <VolumeX size={22} />}
        </button>
      </div>
      <div className="gs-progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>

      <div className="gs-body">
        {step.type === 'work' ? (
          <>
            <p className="gs-kicker">Exercice</p>
            <h2 className="gs-name">{step.exercise.name}</h2>
            <p className="gs-load">{step.exercise.load}</p>
            <div className="gs-count" role="timer" aria-live="off">
              <CountRing left={left} />
              {reps ? (
                <><span className="gs-big">{rep}</span><span className="gs-of">sur {reps}</span></>
              ) : (
                <><span className="gs-big">{remaining}</span><span className="gs-of">secondes</span></>
              )}
            </div>
            <p className="gs-tip">{step.exercise.tip}</p>
          </>
        ) : (
          <>
            <p className="gs-kicker">{step.type === 'warmup' ? 'Échauffement' : step.endsRound ? 'Pause entre deux tours' : 'Pause'}</p>
            <div className={`gs-count${step.type === 'warmup' ? ' wide' : ''}`} role="timer" aria-live="off">
              <CountRing left={left} rest />
              <span className="gs-big">{step.type === 'warmup' ? clock(remaining) : remaining}</span>
              {step.type !== 'warmup' && <span className="gs-of">secondes</span>}
            </div>
            {step.type === 'warmup' && <p className="gs-tip">{WARMUP.replace(/^Échauffement, 3 min : /, '')}</p>}
            {next && (
              <div className="gs-next">
                <span>Ensuite</span>
                <strong>{next.exercise.name}</strong>
                <span>{next.exercise.reps ? `${next.exercise.reps} rép.` : `${next.exercise.seconds} s`} · {next.exercise.load}</span>
              </div>
            )}
          </>
        )}
        {shown && (
          <img
            className="gs-illu"
            src={getAssetPath(`/illustrations/${shown.illustration}.webp`)}
            alt={`Illustration : ${ILLUSTRATIONS[shown.illustration]}`}
            width="640"
            height="640"
          />
        )}
      </div>

      <div className="gs-actions">
        <button type="button" className="db-btn gs-main" onClick={togglePause}>
          {paused ? <><Play size={20} aria-hidden="true" /> Reprendre</> : <><Pause size={20} aria-hidden="true" /> Pause</>}
        </button>
        {step.type === 'rest' && (
          <button type="button" className="db-btn" onClick={() => setExtra(extra + EXTRA_REST)} aria-label={`Ajouter ${EXTRA_REST} secondes de pause`}>
            + {EXTRA_REST} s
          </button>
        )}
        <button type="button" className="db-btn" onClick={() => goTo(stepIndex + 1)}>
          <SkipForward size={18} aria-hidden="true" /> Passer
        </button>
      </div>
    </div>
  );
}
