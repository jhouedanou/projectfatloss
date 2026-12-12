import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, CircleCheck, Plus, Search, Trash2, Utensils, X } from 'lucide-react';
import { foodCategories } from '../data/foods';
import { addDays, dayDate, dayKey } from '../services/FitMetrics';
import {
  MEAL_SLOTS, MIN_TARGET_KCAL, addFood, addManual, calorieTarget, dayItems, defaultQuantity, getDayLog,
  getMealSettings, mealsOfDay, nutrientsFor, quantityChoices, quantityLabel, recentFoods, removeItem,
  searchFoods, setMealSettings, totals, unitInfo,
} from '../services/Meals';

const fmt = (value, decimals = 0) =>
  Number(value).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: decimals });

const MODES = [
  { mode: 1, label: '1 repas par jour' },
  { mode: 3, label: '3 repas par jour' },
];

/** Raccourcis de la feuille d'ajout : une recherche ou une catégorie en une touche. */
const SHORTCUTS = [
  { key: 'recent', label: 'Récents' },
  { key: 'escalope', label: 'Escalopes', query: 'escalope' },
  { key: 'fruits', label: 'Fruits', category: 'fruits' },
  { key: 'ivorian', label: 'Plats ivoiriens', category: 'ivorian' },
];

function dayTitle(day, today) {
  if (day === today) return "Aujourd'hui";
  if (day === addDays(today, -1)) return 'Hier';
  return dayDate(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

/**
 * Onglet Repas : ce qui a été mangé dans la journée, en 1 ou 3 repas, face à
 * l'objectif de calories.
 * @param {number} weightKg - dernier poids connu
 * @param {string} stamp - change quand les données locales ont changé ailleurs (synchro)
 */
export default function MealsTab({ weightKg, stamp }) {
  const today = dayKey(new Date());
  const [day, setDay] = useState(today);
  const [version, setVersion] = useState(0);
  const [adding, setAdding] = useState(null); // repas en cours d'ajout { key, label, phrase }
  const [editTarget, setEditTarget] = useState(false);
  const [targetDraft, setTargetDraft] = useState('');
  const [targetError, setTargetError] = useState('');

  const refresh = () => setVersion((v) => v + 1);
  const key = `${stamp}-${version}`;
  const settings = useMemo(() => getMealSettings(), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const log = useMemo(() => getDayLog(day), [day, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const target = useMemo(() => calorieTarget(weightKg), [weightKg, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const meals = mealsOfDay(log, settings.mode);
  const eaten = totals(dayItems(log));
  const left = target.kcal - eaten.calories;
  const share = Math.round(target.kcal / settings.mode);
  const ratio = Math.min(1, eaten.calories / target.kcal);

  const saveTarget = (event) => {
    event.preventDefault();
    const value = Number(String(targetDraft).replace(',', '.'));
    if (!Number.isFinite(value) || value < MIN_TARGET_KCAL || value > 6000) {
      setTargetError(`Entrez un nombre entre ${fmt(MIN_TARGET_KCAL)} et 6 000 kcal.`);
      return;
    }
    setMealSettings({ targetKcal: Math.round(value) });
    setEditTarget(false);
    refresh();
  };
  const autoTarget = () => {
    setMealSettings({ targetKcal: null });
    setEditTarget(false);
    refresh();
  };

  const targetSource = target.source === 'manual' ? 'Objectif réglé à la main.'
    : target.source === 'bmr'
      ? `Objectif calculé : métabolisme de base de la balance (${fmt(target.bmr)} kcal) × 1,2, moins le déficit du jour (${fmt(target.deficit)} kcal), sans descendre sous ${fmt(MIN_TARGET_KCAL)} kcal.`
      : "Objectif d'office : 2 000 kcal. Il se calcule seul dès qu'une pesée donne le métabolisme de base (BMR).";

  return (
    <>
      <section className="db-card" aria-labelledby="me-day-title">
        <div className="me-day">
          <button type="button" className="db-icon-btn" onClick={() => setDay(addDays(day, -1))} aria-label="Jour précédent">
            <ChevronLeft size={22} />
          </button>
          <h2 id="me-day-title">{dayTitle(day, today)}</h2>
          <button type="button" className="db-icon-btn" onClick={() => setDay(addDays(day, 1))} disabled={day >= today} aria-label="Jour suivant">
            <ChevronRight size={22} />
          </button>
        </div>

        <div className="me-total">
          <span className="me-total-value">{fmt(eaten.calories)}</span>
          <span className="me-total-unit">sur {fmt(target.kcal)} kcal</span>
        </div>
        <div
          className={`me-bar${left < 0 ? ' over' : ''}`}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={target.kcal}
          aria-valuenow={Math.min(eaten.calories, target.kcal)}
          aria-label="Calories mangées sur l'objectif du jour"
        >
          <span style={{ width: `${ratio * 100}%` }} />
        </div>
        <p className="me-left">
          {left >= 0
            ? <>Il reste <strong>{fmt(left)} kcal</strong> pour la journée.</>
            : <>Objectif dépassé de <strong>{fmt(-left)} kcal</strong>.</>}
        </p>
        <dl className="me-macros">
          <div><dt>Protéines</dt><dd>{fmt(eaten.protein)} g</dd></div>
          <div><dt>Glucides</dt><dd>{fmt(eaten.carbs)} g</dd></div>
          <div><dt>Lipides</dt><dd>{fmt(eaten.fat)} g</dd></div>
        </dl>

        <div className="db-metrics me-modes" role="radiogroup" aria-label="Nombre de repas par jour">
          {MODES.map(({ mode, label }) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={mode === settings.mode}
              className={`db-metric${mode === settings.mode ? ' active' : ''}`}
              onClick={() => { setMealSettings({ mode }); refresh(); }}
            >
              {label}
            </button>
          ))}
        </div>

        {editTarget ? (
          <form className="me-target-form" onSubmit={saveTarget} noValidate>
            <label htmlFor="me-target">Objectif de calories par jour (kcal)</label>
            <div className="me-target-row">
              <input
                id="me-target"
                type="number"
                inputMode="numeric"
                min={MIN_TARGET_KCAL}
                max={6000}
                step={10}
                value={targetDraft}
                onChange={(e) => { setTargetDraft(e.target.value); setTargetError(''); }}
                aria-invalid={Boolean(targetError)}
                aria-describedby={targetError ? 'me-target-error' : undefined}
                autoFocus
              />
              <button type="submit" className="db-btn primary">Enregistrer</button>
            </div>
            {targetError && <p id="me-target-error" className="me-error" role="alert">{targetError}</p>}
            <div className="me-target-row">
              {target.source === 'manual' && (
                <button type="button" className="db-btn small" onClick={autoTarget}>Revenir au calcul</button>
              )}
              <button type="button" className="db-btn small" onClick={() => setEditTarget(false)}>Annuler</button>
            </div>
          </form>
        ) : (
          <p className="db-caption me-source">
            {targetSource}{' '}
            <button
              type="button"
              className="db-link"
              onClick={() => { setTargetDraft(String(target.kcal)); setTargetError(''); setEditTarget(true); }}
            >
              Changer l'objectif
            </button>
          </p>
        )}
      </section>

      {meals.map((meal) => {
        const sum = totals(meal.items);
        return (
          <section key={meal.key} className="db-card" aria-labelledby={`me-${meal.key}`}>
            <div className="db-card-head">
              <h2 id={`me-${meal.key}`}><Utensils size={18} aria-hidden="true" />{meal.label}</h2>
              <span className="db-card-note">{fmt(sum.calories)} kcal sur environ {fmt(share)}</span>
            </div>
            {meal.items.length === 0 ? (
              <p className="me-empty">Rien de noté pour ce repas.</p>
            ) : (
              <ul className="me-items">
                {meal.items.map((item) => (
                  <li key={`${item.slot}-${item.id}`}>
                    <div className="me-item-copy">
                      <span className="me-item-name">{item.name}</span>
                      <span className="me-item-sub">
                        {item.manual ? 'Saisi à la main' : quantityLabel(item)}
                        {item.protein > 0 && ` · ${fmt(item.protein)} g de protéines`}
                      </span>
                    </div>
                    <strong className="me-item-kcal">{fmt(item.calories)} kcal</strong>
                    <button
                      type="button"
                      className="db-icon-btn"
                      onClick={() => { removeItem(day, item.slot, item.id); refresh(); }}
                      aria-label={`Retirer ${item.name}`}
                    >
                      <Trash2 size={17} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="db-btn me-add" onClick={() => setAdding(meal)}>
              <Plus size={18} aria-hidden="true" />Ajouter un aliment
            </button>
          </section>
        );
      })}

      {adding && (
        <AddSheet
          meal={MEAL_SLOTS[settings.mode].find((slot) => slot.key === adding.key) || adding}
          day={day}
          onAdded={refresh}
          onClose={() => setAdding(null)}
        />
      )}
    </>
  );
}

/** Feuille d'ajout : chercher un aliment, choisir la quantité, l'ajouter au repas. */
function AddSheet({ meal, day, onAdded, onClose }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [shortcut, setShortcut] = useState(null);
  const [food, setFood] = useState(null);
  const [quantity, setQuantity] = useState('');
  const [added, setAdded] = useState(null);
  const [manual, setManual] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualKcal, setManualKcal] = useState('');
  const [manualProtein, setManualProtein] = useState('');
  const [error, setError] = useState('');
  const searchRef = useRef(null);

  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const recents = useMemo(() => recentFoods(), [added]); // eslint-disable-line react-hooks/exhaustive-deps
  const shortcuts = SHORTCUTS.filter((s) => s.key !== 'recent' || recents.length > 0);
  const results = useMemo(
    () => (shortcut === 'recent' ? recents : searchFoods(query, category)),
    [query, category, shortcut, recents],
  );
  const browsing = !query.trim() && !category && shortcut !== 'recent';

  const pickShortcut = (s) => {
    if (shortcut === s.key) {
      setShortcut(null); setQuery(''); setCategory('');
      return;
    }
    setShortcut(s.key);
    setQuery(s.query || '');
    setCategory(s.category || '');
  };

  const choose = (item) => {
    setFood(item);
    setQuantity(String(defaultQuantity(item)));
    setError('');
    setAdded(null);
  };

  const amount = Number(String(quantity).replace(',', '.'));
  const valid = Number.isFinite(amount) && amount > 0 && amount <= 5000;
  const preview = food && valid ? nutrientsFor(food, amount) : null;

  const confirm = (event) => {
    event.preventDefault();
    if (!valid) {
      setError('Entrez une quantité plus grande que 0.');
      return;
    }
    addFood(day, meal.key, food, amount);
    setAdded(`${food.name}, ${preview.calories} kcal`);
    setFood(null);
    onAdded();
    searchRef.current?.focus();
  };

  const confirmManual = (event) => {
    event.preventDefault();
    const kcal = Number(String(manualKcal).replace(',', '.'));
    const protein = Number(String(manualProtein).replace(',', '.')) || 0;
    if (!manualName.trim()) {
      setError("Donnez un nom à l'aliment.");
      return;
    }
    if (!Number.isFinite(kcal) || kcal <= 0 || kcal > 10000) {
      setError('Entrez les calories de ce que vous avez mangé.');
      return;
    }
    addManual(day, meal.key, { name: manualName, calories: kcal, protein });
    setAdded(`${manualName.trim()}, ${Math.round(kcal)} kcal`);
    setManual(false); setManualName(''); setManualKcal(''); setManualProtein(''); setError('');
    onAdded();
  };

  const info = food ? unitInfo(food.unit) : null;

  return (
    <div className="db-sheet-backdrop" onClick={onClose}>
      <div
        className="db-sheet me-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="me-sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="db-card-head">
          <h2 id="me-sheet-title">Ajouter {meal.phrase}</h2>
          <button type="button" className="db-icon-btn" onClick={onClose} aria-label="Fermer">
            <X size={20} />
          </button>
        </div>

        <p className="me-added" role="status">
          {added && <><CircleCheck size={16} aria-hidden="true" />Ajouté : {added}</>}
        </p>

        {food ? (
          <form className="me-qty" onSubmit={confirm} noValidate>
            <p className="me-qty-name">{food.name}</p>
            <p className="me-qty-ref">
              {fmt(food.calories)} kcal et {fmt(food.protein, 1)} g de protéines pour {food.unit.replace(/(\d)(g|ml)$/, '$1 $2')}
            </p>
            <div className="me-chips" role="group" aria-label="Quantités courantes">
              {quantityChoices(food).map((choice) => (
                <button
                  key={choice.label}
                  type="button"
                  className={`me-chip${amount === choice.amount ? ' active' : ''}`}
                  aria-pressed={amount === choice.amount}
                  onClick={() => { setQuantity(String(choice.amount)); setError(''); }}
                >
                  {choice.label}
                </button>
              ))}
            </div>
            <label htmlFor="me-qty-input">Quantité ({info.weighed ? (info.label === 'g' ? 'grammes' : 'millilitres') : 'nombre'})</label>
            <input
              id="me-qty-input"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={quantity}
              onChange={(e) => { setQuantity(e.target.value); setError(''); }}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'me-qty-error' : undefined}
            />
            {error && <p id="me-qty-error" className="me-error" role="alert">{error}</p>}
            <p className="me-qty-preview" aria-live="polite">
              {preview
                ? <><strong>{fmt(preview.calories)} kcal</strong> · {fmt(preview.protein, 1)} g de protéines · {fmt(preview.carbs, 1)} g de glucides · {fmt(preview.fat, 1)} g de lipides</>
                : ' '}
            </p>
            <div className="me-qty-actions">
              <button type="button" className="db-btn" onClick={() => { setFood(null); setError(''); }}>Retour à la liste</button>
              <button type="submit" className="db-btn primary">Ajouter</button>
            </div>
          </form>
        ) : manual ? (
          <form className="me-qty" onSubmit={confirmManual} noValidate>
            <p className="me-qty-name">Aliment absent de la liste</p>
            <label htmlFor="me-manual-name">Nom</label>
            <input id="me-manual-name" type="text" value={manualName} onChange={(e) => { setManualName(e.target.value); setError(''); }} autoFocus />
            <label htmlFor="me-manual-kcal">Calories de ce que vous avez mangé (kcal)</label>
            <input id="me-manual-kcal" type="number" inputMode="numeric" min="0" value={manualKcal} onChange={(e) => { setManualKcal(e.target.value); setError(''); }} />
            <label htmlFor="me-manual-protein">Protéines (g), si vous les connaissez</label>
            <input id="me-manual-protein" type="number" inputMode="decimal" min="0" step="any" value={manualProtein} onChange={(e) => setManualProtein(e.target.value)} />
            {error && <p className="me-error" role="alert">{error}</p>}
            <div className="me-qty-actions">
              <button type="button" className="db-btn" onClick={() => { setManual(false); setError(''); }}>Retour à la liste</button>
              <button type="submit" className="db-btn primary">Ajouter</button>
            </div>
          </form>
        ) : (
          <>
            <div className="me-search">
              <Search size={18} aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setShortcut(null); }}
                placeholder="Poulet, riz, mangue…"
                aria-label="Chercher un aliment"
                autoFocus
              />
            </div>
            <div className="me-chips" role="group" aria-label="Raccourcis">
              {shortcuts.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={`me-chip${shortcut === s.key ? ' active' : ''}`}
                  aria-pressed={shortcut === s.key}
                  onClick={() => pickShortcut(s)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="se-pick me-cat">
              <label htmlFor="me-category">Catégorie</label>
              <select
                id="me-category"
                value={category}
                onChange={(e) => { setCategory(e.target.value); setShortcut(null); }}
              >
                <option value="">Toutes</option>
                {foodCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            {results.length === 0 ? (
              <p className="me-empty">Aucun aliment ne correspond à « {query.trim()} ».</p>
            ) : (
              <>
                {browsing && <p className="db-caption me-hint">Tapez un nom pour chercher dans toute la liste.</p>}
                <ul className="me-results">
                  {results.map((item) => (
                    <li key={item.name}>
                      <button type="button" onClick={() => choose(item)}>
                        <span className="me-item-name">{item.name}</span>
                        <span className="me-item-sub">
                          {fmt(item.calories)} kcal pour {item.unit.replace(/(\d)(g|ml)$/, '$1 $2')}
                          {item.portion && ` · ${item.portion.label} : ${fmt(nutrientsFor(item, item.portion.amount).calories)} kcal`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <button
              type="button"
              className="db-btn me-add"
              onClick={() => { setManual(true); setManualName(query.trim()); setError(''); }}
            >
              <Plus size={18} aria-hidden="true" />Saisir un aliment absent de la liste
            </button>
          </>
        )}
      </div>
    </div>
  );
}
