import React from 'react';
import { ArrowDownRight, ArrowUpRight, ChevronRight, Plus, Scale } from 'lucide-react';
import { diffDays } from '../services/FitMetrics';
import { Sparkline, longDate } from './charts';

const fmt = (value, decimals = 1) =>
  Number(value).toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/** « −0,4 kg », « +1,2 kg », « 0,0 kg » : le signe suit la valeur arrondie. */
const signedKg = (value) => {
  const rounded = Number(Math.abs(value).toFixed(1));
  return `${rounded === 0 ? '' : value > 0 ? '+' : '−'}${fmt(rounded)} kg`;
};

function Change({ value, label }) {
  if (value == null) return null;
  const flat = Number(Math.abs(value).toFixed(1)) === 0;
  const Icon = value > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <div className="ws-change">
      <span className={`db-delta ${flat ? 'flat' : value < 0 ? 'good' : 'bad'}`}>
        {!flat && <Icon size={14} aria-hidden="true" />}
        {signedKg(value)}
      </span>
      <span>{label}</span>
    </div>
  );
}

/**
 * Le poids en tête de l'écran : dernière pesée, tendance, écart sur 7 jours,
 * rythme, mini-courbe des 30 derniers jours, reste à perdre.
 * @param {Array} points - jours pesés (weightSeries), du plus ancien au plus récent
 * @param {Object|null} latestRecord - dernière pesée telle qu'elle a été faite
 * @param {number|null} slope - kg par semaine sur les 4 dernières semaines
 * @param {number|null} goalKg
 * @param {Date|null} goalDate - date estimée de l'objectif
 * @param {number} weeklyGoalKg - kilos à perdre par semaine (onglet Séance)
 * @param {() => void} onWeigh - ouvre la saisie d'une pesée
 */
export default function WeightSummary({ points, latestRecord, slope, goalKg, goalDate, weeklyGoalKg, onWeigh }) {
  const last = points[points.length - 1] || null;

  if (!last || !latestRecord) {
    return (
      <section className="db-card ws" aria-labelledby="ws-title">
        <div className="db-card-head">
          <h2 id="ws-title"><Scale size={17} aria-hidden="true" /> Poids</h2>
        </div>
        <p className="ws-empty">Pas encore de pesée. Ajoutez la première pour suivre votre tendance.</p>
        <button type="button" className="db-btn primary" onClick={onWeigh}>
          <Plus size={16} aria-hidden="true" /> Ajouter une pesée
        </button>
      </section>
    );
  }

  // Tendance d'il y a une semaine : le dernier jour pesé au moins 7 jours avant.
  const weekAgo = [...points].reverse().find((p) => diffDays(p.day, last.day) >= 7) || null;
  const weekChange = weekAgo ? last.trend - weekAgo.trend : null;
  const recent = points.filter((p) => diffDays(p.day, last.day) < 30);
  const remaining = goalKg ? last.trend - goalKg : null;

  return (
    <section className="db-card ws" aria-labelledby="ws-title">
      <div className="db-card-head">
        <h2 id="ws-title"><Scale size={17} aria-hidden="true" /> Poids</h2>
        <button type="button" className="db-btn small" onClick={onWeigh}>
          <Plus size={15} aria-hidden="true" /> Pesée
        </button>
      </div>

      <div className="ws-main">
        <div>
          <div className="ws-value">{fmt(latestRecord.weight)}<span> kg</span></div>
          <p className="ws-sub">{longDate(last.day)} · tendance {fmt(last.trend)} kg</p>
        </div>
        {recent.length >= 2 && <Sparkline values={recent.map((p) => p.trend)} width={112} height={44} />}
      </div>

      <div className="ws-changes">
        <Change value={weekChange} label="en 7 jours" />
        <Change value={slope} label="par semaine, sur 4 semaines" />
      </div>

      {weeklyGoalKg > 0 && (
        <p className="ws-pace">
          Objectif : <strong>−{fmt(weeklyGoalKg, weeklyGoalKg % 1 ? 1 : 0)} kg par semaine</strong>
          {slope != null && <> · rythme actuel : <strong>{signedKg(slope)}</strong></>}.
        </p>
      )}

      {goalKg && (
        <p className="ws-goal">
          {remaining <= 0
            ? <>Objectif de <strong>{fmt(goalKg, goalKg % 1 ? 1 : 0)} kg</strong> atteint.</>
            : (
              <>
                Encore <strong>{fmt(remaining)} kg</strong> avant {fmt(goalKg, goalKg % 1 ? 1 : 0)} kg
                {goalDate && <>, vers <strong>{goalDate.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</strong> à ce rythme</>}.
              </>
            )}
        </p>
      )}

      <a className="ws-more" href="#poids">
        Courbe, objectif et composition <ChevronRight size={16} aria-hidden="true" />
      </a>
    </section>
  );
}
