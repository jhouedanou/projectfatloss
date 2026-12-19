/**
 * Repas : journal par jour, réglages (1 ou 3 repas, objectif de calories) et
 * recherche dans la liste des aliments.
 *
 * Le journal garde la forme de l'ancienne application (clé `pfl_nutrition_logs`,
 * collection `nutrition` du compte) : { 'AAAA-MM-JJ': { meals: { breakfast,
 * lunch, dinner, snacks }, updatedAt } }. Les jours déjà notés restent donc lus.
 */
import { foodDatabase } from '../data/foods';
import { getLatestCompositions } from './BodyComposition';
import { getWeeklyGoalKg } from './FitStore';
import { clampGoal, dailyDeficit } from './Plan';

export const MEAL_LOGS_KEY = 'pfl_nutrition_logs';
export const MEAL_SETTINGS_KEY = 'pfl_meal_settings';

const SLOT_KEYS = ['breakfast', 'lunch', 'dinner', 'snacks'];

/** Repas affichés selon le réglage : un seul, ou matin, midi et soir. */
export const MEAL_SLOTS = {
  1: [{ key: 'lunch', label: 'Repas du jour', phrase: 'au repas du jour' }],
  3: [
    { key: 'breakfast', label: 'Matin', phrase: 'au repas du matin' },
    { key: 'lunch', label: 'Midi', phrase: 'au repas du midi' },
    { key: 'dinner', label: 'Soir', phrase: 'au repas du soir' },
  ],
};

export const DEFAULT_TARGET_KCAL = 2000;
export const MIN_TARGET_KCAL = 1500;
/** Dépense d'une journée sans sport, en part du métabolisme de base. */
const REST_FACTOR = 1.2;

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

// ── Réglages ─────────────────────────────────────────────────────────

/** @returns {{ mode: 1|3, targetKcal: number|null, updatedAt?: string }} */
export function getMealSettings() {
  const stored = read(MEAL_SETTINGS_KEY, {});
  const target = Number(stored.targetKcal);
  return {
    mode: Number(stored.mode) === 1 ? 1 : 3,
    targetKcal: Number.isFinite(target) && target > 0 ? Math.round(target) : null,
    updatedAt: stored.updatedAt,
  };
}

export function setMealSettings(patch) {
  const next = { ...getMealSettings(), ...patch, updatedAt: new Date().toISOString() };
  localStorage.setItem(MEAL_SETTINGS_KEY, JSON.stringify(next));
  import('./SyncService').then(({ pushMealSettings }) => pushMealSettings(next)).catch(() => {});
  return next;
}

/**
 * Objectif de calories du jour.
 * Réglé à la main, sinon calculé : métabolisme de base de la dernière pesée
 * avec composition × 1,2, moins le déficit de l'objectif de perte ; jamais
 * sous 1 500 kcal. Sans mesure du métabolisme : 2 000 kcal.
 * @param {number} [weightKg] - dernier poids : il borne l'objectif de perte, comme dans l'onglet Séance
 * @returns {{ kcal: number, source: 'manual'|'bmr'|'default', bmr?: number, deficit?: number }}
 */
export function calorieTarget(weightKg) {
  const { targetKcal } = getMealSettings();
  if (targetKcal) return { kcal: targetKcal, source: 'manual' };
  const bmr = Number(getLatestCompositions().latest?.composition?.bmr);
  if (!(bmr > 0)) return { kcal: DEFAULT_TARGET_KCAL, source: 'default' };
  const deficit = dailyDeficit(clampGoal(getWeeklyGoalKg(), weightKg));
  return {
    kcal: Math.max(MIN_TARGET_KCAL, Math.round((bmr * REST_FACTOR - deficit) / 10) * 10),
    source: 'bmr',
    bmr,
    deficit,
  };
}

// ── Journal ──────────────────────────────────────────────────────────

export const getMealLogs = () => {
  const logs = read(MEAL_LOGS_KEY, {});
  return logs && typeof logs === 'object' ? logs : {};
};

const emptyMeals = () => ({ breakfast: [], lunch: [], dinner: [], snacks: [] });

/** Journal d'un jour, toujours avec ses quatre listes. */
export function getDayLog(day) {
  const stored = getMealLogs()[day];
  const meals = emptyMeals();
  SLOT_KEYS.forEach((key) => {
    if (Array.isArray(stored?.meals?.[key])) meals[key] = stored.meals[key];
  });
  return { ...stored, meals };
}

function saveDayLog(day, log) {
  const logs = getMealLogs();
  const next = { ...log, updatedAt: new Date().toISOString() };
  logs[day] = next;
  localStorage.setItem(MEAL_LOGS_KEY, JSON.stringify(logs));
  import('./SyncService').then(({ pushMealDay }) => pushMealDay(day, next)).catch(() => {});
  return next;
}

/**
 * Fusionne les jours du compte : pour un même jour, la version la plus
 * récente gagne (un aliment supprimé ici ne revient pas).
 */
export function mergeMealLogs(remote) {
  const logs = getMealLogs();
  let changed = false;
  Object.entries(remote || {}).forEach(([day, log]) => {
    if (!log || typeof log !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    const local = logs[day];
    if (!local || String(log.updatedAt || '') > String(local.updatedAt || '')) {
      logs[day] = log;
      changed = true;
    }
  });
  if (changed) localStorage.setItem(MEAL_LOGS_KEY, JSON.stringify(logs));
}

// ── Unités et quantités ──────────────────────────────────────────────

/**
 * Lit l'unité d'un aliment (« 100g », « 100ml », « 1 œuf »).
 * @returns {{ base: number, label: string, weighed: boolean }} base : quantité des valeurs de la fiche
 */
export function unitInfo(unit = '100g') {
  const text = String(unit || '100g').trim();
  const base = parseFloat(text.replace(',', '.')) || 1;
  const rest = text.replace(/^[\d.,]+\s*/, '').trim().toLowerCase();
  if (rest === 'g' || rest === 'ml') return { base, label: rest, weighed: true };
  return { base, label: rest || 'pièce', weighed: false };
}

const round1 = (value) => Math.round(value * 10) / 10;

/** Valeurs d'un aliment pour une quantité (dans l'unité de sa fiche). */
export function nutrientsFor(food, quantity) {
  const factor = quantity / unitInfo(food.unit).base;
  return {
    calories: Math.round(food.calories * factor),
    protein: round1((food.protein || 0) * factor),
    carbs: round1((food.carbs || 0) * factor),
    fat: round1((food.fat || 0) * factor),
  };
}

/** « 130 g », « 2 œufs », « 1 portion ». */
export function quantityLabel(item) {
  const amount = Number(item.quantity);
  const label = item.unitLabel || unitInfo(item.unit).label;
  const number = Number.isFinite(amount) ? amount.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : '';
  if (label === 'g' || label === 'ml') return `${number} ${label}`;
  return `${number} ${amount > 1 && !label.endsWith('s') ? `${label}s` : label}`;
}

/** Quantités proposées d'un geste : la portion usuelle d'abord, puis des repères. */
export function quantityChoices(food) {
  const { base, label, weighed } = unitInfo(food.unit);
  if (!weighed) return [1, 2, 3].map((n) => ({ amount: n * base, label: quantityLabel({ quantity: n * base, unitLabel: label }) }));
  const marks = base >= 100 ? [100, 150, 200, 300] : [base, base * 2, base * 3];
  const choices = marks.map((amount) => ({ amount, label: `${amount} ${label}` }));
  if (food.portion) {
    choices.unshift(
      { amount: food.portion.amount, label: `${food.portion.label} · ${food.portion.amount} ${label}` },
      { amount: food.portion.amount * 2, label: `Le double · ${food.portion.amount * 2} ${label}` },
    );
  }
  return choices;
}

export const defaultQuantity = (food) => food.portion?.amount || unitInfo(food.unit).base;

// ── Écritures ────────────────────────────────────────────────────────

let lastId = 0;
const newId = () => {
  lastId = Math.max(lastId + 1, Date.now());
  return String(lastId);
};

/** Ajoute un aliment de la liste à un repas. */
export function addFood(day, slot, food, quantity) {
  const log = getDayLog(day);
  const info = unitInfo(food.unit);
  log.meals[slot] = [...log.meals[slot], {
    id: newId(),
    name: food.name,
    quantity,
    unit: food.unit || '100g',
    unitLabel: info.label,
    ...nutrientsFor(food, quantity),
  }];
  return saveDayLog(day, log);
}

/** Ajoute un aliment absent de la liste : nom et calories de ce qui a été mangé. */
export function addManual(day, slot, { name, calories, protein = 0 }) {
  const log = getDayLog(day);
  log.meals[slot] = [...log.meals[slot], {
    id: newId(),
    name: String(name).trim(),
    quantity: 1,
    unit: '1 portion',
    unitLabel: 'portion',
    calories: Math.round(calories),
    protein: round1(protein),
    carbs: 0,
    fat: 0,
    manual: true,
  }];
  return saveDayLog(day, log);
}

/** Retire un aliment (repéré par son repas d'origine et son identifiant). */
export function removeItem(day, slot, id) {
  const log = getDayLog(day);
  log.meals[slot] = (log.meals[slot] || []).filter((item) => String(item.id) !== String(id));
  return saveDayLog(day, log);
}

// ── Lectures ─────────────────────────────────────────────────────────

export function totals(items) {
  const sum = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  items.forEach((item) => {
    sum.calories += Number(item.calories) || 0;
    sum.protein += Number(item.protein) || 0;
    sum.carbs += Number(item.carbs) || 0;
    sum.fat += Number(item.fat) || 0;
  });
  return { calories: Math.round(sum.calories), protein: round1(sum.protein), carbs: round1(sum.carbs), fat: round1(sum.fat) };
}

/**
 * Aliments d'un jour rangés selon le réglage. Chaque aliment garde `slot`,
 * son repas d'origine. En « 1 repas », tout est dans la même liste ; en
 * « 3 repas », les anciens « en-cas » sont montrés avec le soir.
 */
export function mealsOfDay(log, mode) {
  const tagged = (key) => (log.meals[key] || []).map((item) => ({ ...item, slot: key }));
  if (mode === 1) {
    return [{ ...MEAL_SLOTS[1][0], items: SLOT_KEYS.flatMap(tagged) }];
  }
  return MEAL_SLOTS[3].map((slot) => ({
    ...slot,
    items: slot.key === 'dinner' ? [...tagged('dinner'), ...tagged('snacks')] : tagged(slot.key),
  }));
}

export const dayItems = (log) => SLOT_KEYS.flatMap((key) => log.meals[key] || []);

// ── Recherche ────────────────────────────────────────────────────────

const normalize = (value) => String(value || '')
  .toLowerCase()
  .replace(/œ/g, 'oe')
  .replace(/æ/g, 'ae')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '');

const INDEX = foodDatabase.map((food) => ({
  food,
  name: normalize(food.name),
  aliases: (food.aliases || []).map(normalize),
}));

/**
 * Aliments qui contiennent tous les mots cherchés, les noms qui commencent
 * par la recherche d'abord.
 * @param {string} query
 * @param {string} [category] - identifiant de catégorie, ou vide pour toutes
 */
export function searchFoods(query, category = '', limit = 60) {
  const text = normalize(query).trim();
  const words = text.split(/\s+/).filter(Boolean);
  const ranked = [];
  INDEX.forEach((entry) => {
    if (category && entry.food.category !== category) return;
    if (!words.length) {
      ranked.push([0, entry]);
      return;
    }
    const inName = words.every((word) => entry.name.includes(word));
    const inAlias = !inName && entry.aliases.some((alias) => words.every((word) => alias.includes(word)));
    if (!inName && !inAlias) return;
    const rank = entry.name.startsWith(text) ? 0
      : inName && entry.name.split(/[^a-z0-9]+/).some((part) => part.startsWith(words[0])) ? 1
        : inName ? 2 : 3;
    ranked.push([rank, entry]);
  });
  return ranked
    .sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name))
    .slice(0, limit)
    .map(([, entry]) => entry.food);
}

/** Derniers aliments notés (ceux de la liste), le plus récent d'abord. */
export function recentFoods(limit = 8) {
  const byName = new Map(foodDatabase.map((food) => [food.name, food]));
  const logs = getMealLogs();
  const seen = new Map();
  Object.keys(logs).sort().reverse().slice(0, 30).forEach((day) => {
    SLOT_KEYS.forEach((key) => {
      (logs[day]?.meals?.[key] || []).forEach((item) => {
        const food = byName.get(item.name);
        if (food && !seen.has(food.name)) seen.set(food.name, { food, id: Number(item.id) || 0, day });
      });
    });
  });
  return [...seen.values()]
    .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.id - a.id))
    .slice(0, limit)
    .map((entry) => entry.food);
}
