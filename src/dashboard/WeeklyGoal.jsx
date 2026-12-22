import React, { useMemo, useState } from 'react';
import { Check, Flame, Play, Target } from 'lucide-react';
import { circuitForDate } from '../data/circuits';
import { dayProgram } from '../data/week';
import { MUSCLES, PLANNED_SETS, exerciseWeek } from '../services/ExerciseGoal';
import { dayDate } from '../services/FitMetrics';
import { EXERCISE_DAYS_CHOICES, getExerciseDaysGoal, setExerciseDaysGoal } from '../services/FitStore';

const RING = 104;
const RADIUS = 45;
const LENGTH = 2 * Math.PI * RADIUS;

/**
 * Objectif de la semaine (en tête du Résumé) : jours d'exercice faits sur
 * visés, séance du jour à lancer, muscles travaillés.
 */
export default function WeeklyGoal({ days, sessions, today, onChange }) {
  const [editing, setEditing] = useState(false);
  const target = getExerciseDaysGoal();
  const { week, count, weeksInRow, sets } = useMemo(
    () => exerciseWeek({ days, sessions, today, target }),
    [days, sessions, today, target],
  );
  const left = Math.max(0, target - count);
  const share = Math.min(1, count / target);
  const circuit = circuitForDate(dayDate(today));
  const rest = dayProgram(dayDate(today)).rest;
  const circuitDone = sessions.some((s) => String(s.id) === `app-circuit-${today}`);

  const choose = (value) => {
    setExerciseDaysGoal(value);
    import('../services/SyncService').then(({ pushGoal }) => pushGoal()).catch(() => {});
    setEditing(false);
    onChange();
  };

  return (
    <section className="db-card wg" aria-labelledby="wg-title">
      <div className="db-card-head">
        <h2 id="wg-title"><Target size={18} aria-hidden="true" /> Objectif de la semaine</h2>
        <button type="button" className="db-link" aria-expanded={editing} onClick={() => setEditing(!editing)}>
          {editing ? 'Fermer' : 'Modifier'}
        </button>
      </div>

      {editing && (
        <>
          <p className="wg-label" id="wg-choice">Jours d'exercice par semaine</p>
          <div className="db-metrics wg-choice" role="radiogroup" aria-labelledby="wg-choice">
            {EXERCISE_DAYS_CHOICES.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={value === target}
                className={`db-metric${value === target ? ' active' : ''}`}
                onClick={() => choose(value)}
              >
                {value} j
              </button>
            ))}
          </div>
        </>
      )}

      <div className="wg-main">
        <div className={`wg-ring${left === 0 ? ' done' : ''}`}>
          <svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} aria-hidden="true">
            <circle className="wg-track" cx={RING / 2} cy={RING / 2} r={RADIUS} />
            {share > 0 && (
              <circle className="wg-fill" cx={RING / 2} cy={RING / 2} r={RADIUS} strokeDasharray={`${LENGTH * share} ${LENGTH}`} transform={`rotate(-90 ${RING / 2} ${RING / 2})`} />
            )}
          </svg>
          <p className="wg-count"><strong>{count}</strong><span>sur {target} jours</span></p>
        </div>
        <div className="wg-copy">
          <p className="wg-status">
            {left === 0 ? 'Objectif atteint.' : `Encore ${left} jour${left > 1 ? 's' : ''} d'exercice.`}
          </p>
          {weeksInRow > 0 && (
            <p className="wg-row"><Flame size={16} aria-hidden="true" /> {weeksInRow} semaine{weeksInRow > 1 ? 's' : ''} réussie{weeksInRow > 1 ? 's' : ''} de suite</p>
          )}
        </div>
      </div>

      <ul className="wg-days">
        {week.map(({ day, done }) => {
          const date = dayDate(day);
          return (
            <li key={day} className={`${done ? 'done' : ''}${day === today ? ' today' : ''}`}>
              <span className="wg-dot" aria-hidden="true">{done && <Check size={16} strokeWidth={3} />}</span>
              <span aria-hidden="true">{date.toLocaleDateString('fr-FR', { weekday: 'narrow' })}</span>
              <span className="sr-only">
                {date.toLocaleDateString('fr-FR', { weekday: 'long' })} : {done ? 'exercice fait' : day > today ? 'à venir' : "pas d'exercice"}
              </span>
            </li>
          );
        })}
      </ul>

      {rest || !circuit ? (
        <p className="wg-today">Aujourd'hui : repos complet.</p>
      ) : circuitDone ? (
        <p className="wg-today done"><Check size={18} strokeWidth={3} aria-hidden="true" /> Circuit {circuit.name} fait aujourd'hui.</p>
      ) : (
        <a className="db-btn primary wg-start" href="#seance"><Play size={18} aria-hidden="true" /> Séance du jour : {circuit.name}</a>
      )}

      <h3 className="wg-sub">Muscles travaillés cette semaine</h3>
      <ul className="wg-muscles">
        {MUSCLES.map(({ key, label }) => {
          const done = sets[key] || 0;
          const planned = PLANNED_SETS[key] || 0;
          return (
            <li key={key} className={planned && done >= planned ? 'done' : ''}>
              <span className="wg-muscle">{label}</span>
              <span className="wg-bar" aria-hidden="true"><span style={{ width: `${planned ? Math.min(100, (done / planned) * 100) : 0}%` }} /></span>
              <span className="wg-sets">{done} / {planned}<span className="sr-only"> séries</span></span>
            </li>
          );
        })}
      </ul>
      <p className="db-caption">Séries des circuits terminés dans l'app, sur celles du programme de la semaine.</p>
    </section>
  );
}
