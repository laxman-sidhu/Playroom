// One small API over two back-ends:
//  • Firebase Realtime Database (real multiplayer)
//  • An in-memory LocalStore (Demo Mode — this tab only, never synced)
// Game code calls db.* and does not care which one is active.
import { FEATURES } from './config.js';
import { loadFirebase, getFB } from './firebase.js';

export const DEMO = !FEATURES.firebase || new URLSearchParams(location.search).get('demo') === '1';

const SV = '__serverTime__';
let offset = 0;            // estimated server clock offset (ms)
let initPromise = null;

const clone = v => (v === undefined || v === null) ? null : JSON.parse(JSON.stringify(v));
const parts = p => String(p).split('/').filter(Boolean);

// Demo: resolve server-timestamp placeholders and drop nulls (mirrors RTDB).
function resolve(v) {
  if (v && typeof v === 'object') {
    if (v[SV]) return Date.now();
    const out = Array.isArray(v) ? [] : {};
    for (const [k, x] of Object.entries(v)) {
      const r = resolve(x);
      if (r !== null && r !== undefined) out[k] = r;
    }
    return Object.keys(out).length ? out : null;
  }
  return v === undefined ? null : v;
}

class LocalStore {
  constructor() { this.tree = {}; this.subs = new Set(); }

  read(p) {
    let o = this.tree;
    for (const k of parts(p)) {
      if (o === null || typeof o !== 'object') return null;
      o = o[k];
    }
    return o === undefined ? null : o;
  }

  write(p, value) {
    const ks = parts(p);
    const v = resolve(value);
    if (!ks.length) this.tree = v || {};
    else {
      let o = this.tree;
      for (const k of ks.slice(0, -1)) {
        if (!o[k] || typeof o[k] !== 'object') o[k] = {};
        o = o[k];
      }
      const last = ks[ks.length - 1];
      if (v === null) delete o[last]; else o[last] = v;
    }
    this.notify(ks.join('/'));
  }

  notify(changed) {
    for (const s of this.subs) {
      const k = s.key;
      const related = changed === k || !changed || !k || changed.startsWith(k + '/') || k.startsWith(changed + '/');
      if (!related || s.queued) continue;
      s.queued = true;
      queueMicrotask(() => {
        s.queued = false;
        if (this.subs.has(s)) s.cb(clone(this.read(s.key)));
      });
    }
  }

  on(p, cb) {
    const s = { key: parts(p).join('/'), cb, queued: false };
    this.subs.add(s);
    queueMicrotask(() => { if (this.subs.has(s)) cb(clone(this.read(s.key))); });
    return () => this.subs.delete(s);
  }
}

const local = new LocalStore();
const fb = () => getFB();
const ref = p => fb().dbMod.ref(fb().db, p);

export const db = {
  async init() {
    if (DEMO) return;
    if (!initPromise) {
      initPromise = loadFirebase()
        .then(f => {
          f.dbMod.onValue(f.dbMod.ref(f.db, '.info/serverTimeOffset'), s => { offset = s.val() || 0; });
        })
        .catch(e => { initPromise = null; throw e; });
    }
    return initPromise;
  },

  TS: () => (DEMO ? { [SV]: true } : fb().dbMod.serverTimestamp()),
  now: () => Date.now() + offset,

  on(p, cb, onError) {
    if (DEMO) return local.on(p, cb);
    return fb().dbMod.onValue(
      ref(p),
      s => cb(s.val()),
      e => { console.warn('Listener error', p, e?.code); onError?.(e); }
    );
  },

  async get(p) {
    if (DEMO) return clone(local.read(p));
    return (await fb().dbMod.get(ref(p))).val();
  },

  async set(p, v) {
    if (DEMO) return local.write(p, v);
    return fb().dbMod.set(ref(p), v);
  },

  // Multi-path update relative to p (keys may contain "/").
  async update(p, obj) {
    if (DEMO) {
      for (const [k, v] of Object.entries(obj)) local.write(`${p}/${k}`, v);
      return;
    }
    return fb().dbMod.update(ref(p), obj);
  },

  async remove(p) { return db.set(p, null); },

  // fn(current) → new value, or undefined to abort.
  async tx(p, fn) {
    if (DEMO) {
      const r = fn(clone(local.read(p)));
      if (r === undefined) return { committed: false };
      local.write(p, r);
      return { committed: true };
    }
    const r = await fb().dbMod.runTransaction(ref(p), fn);
    return { committed: r.committed };
  },

  onDisconnectUpdate(p, obj) {
    if (!DEMO) fb().dbMod.onDisconnect(ref(p)).update(obj).catch(() => {});
  },

  async cancelDisconnect(p) {
    if (DEMO) return;
    try { await fb().dbMod.onDisconnect(ref(p)).cancel(); } catch { /* ignore */ }
  },

  onConnected(cb) {
    if (DEMO) { cb(true); return () => {}; }
    return fb().dbMod.onValue(ref('.info/connected'), s => cb(s.val() === true));
  },

  // Close the socket when not in a room → fewer simultaneous connections on Spark.
  offline() { if (!DEMO && fb()) fb().dbMod.goOffline(fb().db); },
  online() { if (!DEMO && fb()) fb().dbMod.goOnline(fb().db); }
};
