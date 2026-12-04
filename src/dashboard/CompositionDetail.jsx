import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { fatMassKg } from '../services/FitMetrics';
import { MeasureChart, longDate, shortDate } from './charts';

/**
 * Mesures de la balance à impédance, dans l'ordre de l'écran.
 * - read : lit la valeur d'un jour pesé (weightSeries) ;
 * - better : sens d'une bonne évolution ('down', 'up'), absent si aucun.
 */
export const COMPOSITION_METRICS = [
  { key: 'bodyFat', label: 'Graisse', unit: '%', decimals: 1, better: 'down', read: (p) => p.composition?.bodyFat },
  { key: 'fatMass', label: 'Masse grasse', unit: 'kg', decimals: 1, better: 'down', read: fatMassKg },
  { key: 'muscleKg', label: 'Muscles', unit: 'kg', decimals: 1, better: 'up', read: (p) => p.composition?.muscleKg },
  { key: 'visceral', label: 'Graisse viscérale', unit: '', decimals: 0, better: 'down', read: (p) => p.composition?.visceral },
  { key: 'water', label: 'Eau', unit: '%', decimals: 1, better: 'up', read: (p) => p.composition?.water },
  { key: 'protein', label: 'Protéines', unit: '%', decimals: 1, better: 'up', read: (p) => p.composition?.protein },
  { key: 'boneKg', label: 'Masse osseuse', unit: 'kg', decimals: 1, read: (p) => p.composition?.boneKg },
  { key: 'bmi', label: 'IMC', unit: '', decimals: 1, better: 'down', read: (p) => p.composition?.bmi },
  { key: 'bmr', label: 'Métabolisme de base', unit: 'kcal', decimals: 0, read: (p) => p.composition?.bmr },
];

const LIST_SHOWN = 8;

const fmt = (value, decimals) =>
  Number(value).toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/** « +1,2 », « −0,4 », « 0,0 » : le signe suit la valeur arrondie. */
const signed = (value, decimals) => {
  const rounded = Number(Math.abs(value).toFixed(decimals));
  return `${rounded === 0 ? '' : value > 0 ? '+' : '−'}${fmt(rounded, decimals)}`;
};

function Change({ value, metric }) {
  if (value == null) return <span className="db-delta flat">–</span>;
  const text = signed(value, metric.decimals);
  const flat = !/^[+−]/.test(text);
  const good = metric.better && !flat && (metric.better === 'down' ? value < 0 : value > 0);
  const Icon = value > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`db-delta ${flat || !metric.better ? 'flat' : good ? 'good' : 'bad'}`}>
      {!flat && <Icon size={14} aria-hidden="true" />}
      {text}
    </span>
  );
}

/**
 * Détail d'une mesure de composition : courbe dans le temps, repères
 * (début, fin, écart, plus bas, plus haut) et liste des mesures.
 * @param {Array} points - jours pesés qui portent une composition, du plus ancien au plus récent
 * @param {string} from - premier jour de la période ('AAAA-MM-JJ')
 * @param {string} periodLabel - « 30 j », « 1 an »… ou '' pour « depuis le début »
 */
export default function CompositionDetail({ points, from, periodLabel }) {
  const available = COMPOSITION_METRICS.filter((metric) => points.some((p) => Number(metric.read(p)) > 0));
  const [key, setKey] = useState(available[0]?.key);
  const [showAll, setShowAll] = useState(false);
  const metric = available.find((m) => m.key === key) || available[0];
  if (!metric) return null;

  const all = points
    .map((p) => ({ day: p.day, t: p.t, value: Number(metric.read(p)) }))
    .filter((p) => p.value > 0);
  const inPeriod = all.filter((p) => p.day >= from);
  // Moins de deux mesures sur la période : on montre tout l'historique.
  const widened = inPeriod.length < 2 && all.length > inPeriod.length;
  const series = widened ? all : inPeriod;
  const first = series[0];
  const last = series[series.length - 1];
  const values = series.map((p) => p.value);
  const unit = metric.unit ? ` ${metric.unit}` : '';
  const show = (value) => `${fmt(value, metric.decimals)}${unit}`;

  const rows = [...series].reverse().map((p, i, list) => ({ ...p, change: list[i + 1] ? p.value - list[i + 1].value : null }));
  const shown = showAll ? rows : rows.slice(0, LIST_SHOWN);

  return (
    <section className="db-card db-wide cd" aria-labelledby="cd-title">
      <div className="db-card-head">
        <h3 id="cd-title">Évolution de la composition</h3>
        <span className="db-card-note">{widened ? 'tout l\'historique' : periodLabel || 'depuis le début'}</span>
      </div>

      <div className="cd-metrics" role="radiogroup" aria-label="Mesure affichée">
        {available.map((m) => (
          <button
            key={m.key}
            type="button"
            role="radio"
            aria-checked={m.key === metric.key}
            className={`cd-metric${m.key === metric.key ? ' active' : ''}`}
            onClick={() => { setKey(m.key); setShowAll(false); }}
          >
            {m.label}
          </button>
        ))}
      </div>

      {series.length === 0 ? (
        <div className="viz-empty">Pas de mesure de « {metric.label} ».</div>
      ) : (
        <>
          <div className="db-facts">
            <div className="db-fact"><strong>{show(last.value)}</strong><span>le {shortDate(last.day)}</span></div>
            {series.length > 1 && (
              <>
                <div className="db-fact"><Change value={last.value - first.value} metric={metric} /><span>depuis le {shortDate(first.day)} ({show(first.value)})</span></div>
                <div className="db-fact"><strong>{show(Math.min(...values))}</strong><span>plus bas</span></div>
                <div className="db-fact"><strong>{show(Math.max(...values))}</strong><span>plus haut</span></div>
              </>
            )}
          </div>

          {series.length > 1
            ? <MeasureChart points={series} label={metric.label} format={show} decimals={metric.decimals} />
            : <div className="viz-empty">Une seule mesure : la courbe apparaîtra à la deuxième.</div>}
          {widened && <p className="db-caption">Moins de deux mesures sur {periodLabel} : tout l'historique est affiché.</p>}

          <table className="db-table cd-table">
            <caption className="sr-only">{metric.label} : mesures, de la plus récente à la plus ancienne</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">{metric.label}</th>
                <th scope="col">Écart</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.day}>
                  <th scope="row">{longDate(row.day)}</th>
                  <td>{show(row.value)}</td>
                  <td><Change value={row.change} metric={metric} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > LIST_SHOWN && (
            <button type="button" className="db-link db-more" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Afficher moins' : `Afficher les ${rows.length} mesures`}
            </button>
          )}
          <p className="db-caption">Écart : différence avec la mesure d'avant. Vert : dans le bon sens ; orange : dans l'autre.</p>
        </>
      )}
    </section>
  );
}
