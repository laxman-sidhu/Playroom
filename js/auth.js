// Temporary player identity via Firebase Anonymous Authentication.
// No email, password, phone or social login. Clearing browser data = new identity.
import { DEMO } from './database.js';
import { loadFirebase, getFB } from './firebase.js';
import { lsGet, lsSet } from './utils.js';

let uid = null;

export async function ensureUser() {
  if (uid) return uid;

  if (DEMO) {
    uid = lsGet('demoUid') || 'demo_' + Math.random().toString(36).slice(2, 10);
    lsSet('demoUid', uid);
    return uid;
  }

  const { auth, authMod } = await loadFirebase();
  if (!auth.currentUser) {
    // Wait for persisted session restore before creating a new anonymous user.
    await new Promise(res => {
      const off = authMod.onAuthStateChanged(auth, () => { off(); res(); });
    });
  }
  if (!auth.currentUser) await authMod.signInAnonymously(auth);
  uid = auth.currentUser.uid;
  return uid;
}

export const currentUid = () => uid;

// Used only for the photo-cleanup request; the token is never logged or stored.
export async function getIdToken() {
  const f = getFB();
  return f?.auth.currentUser ? f.auth.currentUser.getIdToken() : null;
}
