/**
 * Apple Santé vers le site, par l'app Raccourcis de l'iPhone.
 *
 * Un site web ne peut pas lire Apple Santé (HealthKit est réservé aux
 * applications iOS). Un raccourci, lui, le peut : il lit les mesures du jour
 * puis ouvre le site avec les valeurs dans l'adresse :
 *
 *   https://exercise.houedanou.com/#sante?pas=8234&kcal=512&km=6,1&poids=140,2&graisse=38,1
 *
 * Tout est après « # » : le navigateur n'envoie pas cette partie au serveur.
 * Rien n'est enregistré sans un appui : n'importe quel lien pourrait contenir
 * des valeurs.
 */
import { addDays, dayKey } from './FitMetrics';
import { mergeFitDays } from './FitStore';
import { addWeightRecord, getWeightHistory } from './WeightStorage';

export const SHORTCUT_URL = 'https://exercise.houedanou.com/#sante?pas=[Pas]&kcal=[Calories]&km=[Distance]&poids=[Poids]';

const LIMITS = { pas: [0, 100000], kcal: [0, 10000], km: [0, 200], poids: [30, 300], graisse: [3, 75] };

/** « 6,1 km » ou « 8 234 » → nombre ; null si vide, illisible ou hors limites. */
function readNumber(params, name) {
  const text = String(params.get(name) ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (!/^\d/.test(text)) return null;
  const value = parseFloat(text);
  const [min, max] = LIMITS[name];
  return value >= min && value <= max ? value : null;
}

/**
 * Lit les mesures d'une adresse « #sante?… ».
 * @returns {{ day, steps, activeKcal, km, weight, bodyFat }|null} null si l'adresse n'en contient pas
 */
export function readAppleHealthHash(hash, today = dayKey(new Date())) {
  const match = /^#sante\?(.*)$/s.exec(String(hash || ''));
  if (!match) return null;
  const params = new URLSearchParams(match[1]);
  const asked = params.get('jour') || today;
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today && asked >= addDays(today, -365);
  const data = {
    day: valid ? asked : today,
    steps: readNumber(params, 'pas'),
    activeKcal: readNumber(params, 'kcal'),
    km: readNumber(params, 'km'),
    weight: readNumber(params, 'poids'),
    bodyFat: readNumber(params, 'graisse'),
  };
  const empty = [data.steps, data.activeKcal, data.km, data.weight].every((v) => v == null);
  return { ...data, empty };
}

/** Range les mesures avec les autres. Une pesée déjà notée ce jour-là (à 0,1 kg près) n'est pas doublée. */
export function saveAppleHealth(data) {
  mergeFitDays({
    [data.day]: {
      steps: data.steps,
      activeKcal: data.activeKcal,
      distanceM: data.km == null ? null : data.km * 1000,
    },
  });
  if (data.weight != null) {
    const kg = Math.round(data.weight * 10) / 10;
    const known = getWeightHistory().some((r) => dayKey(new Date(r.date)) === data.day && Math.abs(Number(r.weight) - kg) < 0.1);
    if (!known) {
      const date = data.day === dayKey(new Date()) ? null : new Date(`${data.day}T08:00:00`).toISOString();
      addWeightRecord(kg, date, 'Apple Santé', data.bodyFat != null ? { bodyFat: Math.round(data.bodyFat * 10) / 10 } : null);
    }
  }
  import('./SyncService').then(({ syncData }) => syncData()).catch(() => {});
}
