// Game content from Google Sheets (published as CSV).
// Order of preference: live sheet → session cache → bundled sample CSV
// in /sheets-template (also used in Demo Mode and when a sheet is down).
import { CONFIG, isSet } from './config.js';

export const SHEETS = {
  mostLikely: 'MLT_Questions',
  wheelTasks: 'Wheel_Tasks',
  movieEmoji: 'Movie_Emoji',
  movieClues: 'Movie_Clues',
  movieRapidFire: 'Movie_RapidFire',
  truthDare: 'Truth_Dare',
  guessFriend: 'Guess_Friend',
  thisOrThat: 'This_Or_That',
  impostorWords: 'Impostor_Words',
  roastCompliment: 'Roast_Compliment'
};

const mem = new Map();
const inflight = new Map();

// RFC 4180-style parser: quoted fields, escaped quotes, commas/newlines in quotes.
export function parseCSV(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  text = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

// "Emoji Clue" → emojiClue, "Clue 1" → clue1, "Accepted Answers" → acceptedAnswers
const camel = h => String(h).trim().toLowerCase().replace(/[^a-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : ''));

export function toObjects(rows) {
  if (!rows.length) return [];
  const keys = rows[0].map(camel);
  return rows.slice(1).map(r => {
    const o = {};
    keys.forEach((k, i) => { if (k) o[k] = (r[i] ?? '').trim(); });   // missing cells → ''
    return o;
  });
}

// Blank "Active" counts as active; FALSE/no/0 disables a row.
const isActive = v => v === undefined || v === '' || /^(true|yes|y|1)$/i.test(v);

async function fetchText(url, ms = 9000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const txt = await r.text();
    if (/^\s*<(!doctype|html)/i.test(txt)) throw new Error('Received a web page instead of CSV — is the tab published as CSV?');
    return txt;
  } finally {
    clearTimeout(t);
  }
}

export async function loadSheet(key, { refresh = false } = {}) {
  if (!SHEETS[key]) throw new Error('Unknown sheet: ' + key);
  if (!refresh && mem.has(key)) return mem.get(key);
  if (inflight.has(key)) return inflight.get(key);

  const p = (async () => {
    const url = CONFIG.sheets[key];
    let text = null, source = 'sheet', error = null;

    if (isSet(url)) {
      try {
        text = await fetchText(url);
        try { sessionStorage.setItem('sheet:' + key, text); } catch { /* full */ }
      } catch (e) { error = e; }
    }
    if (!text) {
      try {
        const cached = sessionStorage.getItem('sheet:' + key);
        if (cached) { text = cached; source = 'cache'; }
      } catch { /* ignore */ }
    }
    if (!text) {
      try {
        text = await fetchText(`sheets-template/${SHEETS[key]}.csv`);
        source = isSet(url) ? 'fallback' : 'sample';
      } catch (e) { error = error || e; }
    }
    if (!text) throw new Error(`Couldn't load game content (${SHEETS[key]}). ${error?.message || ''}`.trim());

    const rows = toObjects(parseCSV(text)).filter(r => r.id && isActive(r.active));
    const res = { rows, source };
    mem.set(key, res);
    return res;
  })().finally(() => inflight.delete(key));

  inflight.set(key, p);
  return p;
}

export const categoriesOf = rows =>
  [...new Set(rows.map(r => r.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));

export function filterRows(rows, { categories = [], difficulty, maxIntensity } = {}) {
  const cats = categories.map(c => c.toLowerCase());
  return rows.filter(r =>
    (!cats.length || cats.includes((r.category || '').toLowerCase())) &&
    (!difficulty || difficulty === 'any' || !r.difficulty || r.difficulty.toLowerCase() === String(difficulty).toLowerCase()) &&
    (!maxIntensity || !r.intensity || (+r.intensity || 1) <= maxIntensity)
  );
}

export function clearCache() {
  mem.clear();
  try {
    Object.keys(sessionStorage).filter(k => k.startsWith('sheet:')).forEach(k => sessionStorage.removeItem(k));
  } catch { /* ignore */ }
}
