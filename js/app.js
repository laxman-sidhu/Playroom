// Playroom app: routes, pages, create/join flows, the room lobby and the
// wiring between rooms (room.js) and the game engine (games.js).
import { CONFIG } from './config.js';
import { db, DEMO } from './database.js';
import { ensureUser } from './auth.js';
import { route, go, startRouter, onLeave } from './navigation.js';
import { $, esc, copyText, friendlyError, isRoomCode, pick } from './utils.js';
import { initUI, toast, banner, confirmDialog, playerCard, loadingHTML, errorHTML, showDemoBadge, leaderboardHTML } from './ui.js';
import { mountProfileForm, buildAvatar, CONSENT } from './player.js';
import { createRoom, joinRoom, peekRoom, existingMembership, resumeRoom, inviteLink, addDemoBots, ROOM_ERRORS } from './room.js';
import { GAMES, getGame, GAME_CATEGORIES, GameRunner, startGame, statsHTML, optionDefaults } from './games.js';
import { loadSheet, categoriesOf } from './data.js';
import { qrSVG } from './qr.js';

const L = CONFIG.limits;
const main = () => $('#main');
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

let session = null;        // current RoomSession
let runner = null;         // current GameRunner
let offRoom = null;        // unsubscribe from session events
let currentView = null;    // 'lobby' | 'game' | 'ended'
let lastCleanup = null;    // result of the host's cleanup request
const lobbyKeys = {};
const catCache = {};
const catLoading = new Set();

function bindRetry(fn) { main().querySelector('[data-retry]')?.addEventListener('click', fn); }

// ═════════════ Content pages ═════════════

const gameCard = g => `
  <article class="game-card" style="--accent:${g.accent}">
    <a class="game-thumb" href="#/create/${g.id}" aria-hidden="true" tabindex="-1"><span>${g.emoji}</span></a>
    <div class="game-body">
      <span class="chip">${esc(g.category)}</span>
      <h3>${esc(g.title)}</h3>
      <p>${esc(g.short)}</p>
      <div class="game-meta"><span>👥 ${esc(g.players)}</span><span>⏱ ${esc(g.duration)}</span></div>
      <a class="btn btn-primary btn-block" href="#/create/${g.id}">Play</a>
    </div>
  </article>`;

const STEPS = [
  ['🏠', 'Create a room', 'Pick a game and a nickname. You become the host.'],
  ['🔗', 'Invite friends', 'Share the link, the 6-letter code or the QR code.'],
  ['🎮', 'Play together', 'Everyone sees the same screen in real time — vote, guess, react.'],
  ['🏆', 'Crown a winner', 'See the results, then rematch or switch games.']
];
const stepsHTML = () => `<div class="steps">${STEPS.map(([e, t, d], i) =>
  `<div class="step card"><span class="step-num">${i + 1}</span><span class="step-emoji">${e}</span><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>`;

const heroArt = () => `
  <div class="hero-bubbles">${['🎡', '🗳️', '🎬', '😈', '🕵️', '🔥', '😂', '🍿'].map((e, i) => `<span style="--i:${i}">${e}</span>`).join('')}</div>
  <div class="hero-card card">
    <p class="tiny muted">Round 3 of 10 · Who's More Likely To?</p>
    <h3>Who would accidentally become famous?</h3>
    <div class="result-bars">${[['🦊', 'Rahul', 62], ['🐼', 'Sam', 25], ['🐸', 'Priya', 13]].map(([e, n, p], i) => `
      <div class="result-row ${i === 0 ? 'top' : ''}" style="--pct:${p}%;--i:${i}">
        <div class="result-label"><span class="avatar avatar-sm">${e}</span><span>${n}</span></div>
        <div class="result-track"><div class="result-fill"></div></div>
        <div class="result-num">${p}%</div>
      </div>`).join('')}</div>
  </div>`;

function renderHome() {
  const featured = GAMES.filter(g => g.featured);
  main().innerHTML = `
    <section class="hero">
      <div class="hero-text">
        <span class="eyebrow">🎉 Free multiplayer party games</span>
        <h1>Your friends. <span class="grad">Your chaos.</span> Your game.</h1>
        <p class="lead">Bring your friends together for ridiculous questions, unexpected challenges, and unforgettable game nights.</p>
        <div class="row wrap">
          <a class="btn btn-primary btn-lg" href="#/games">Explore Games</a>
          <a class="btn btn-accent btn-lg" href="#/create">Create Room</a>
          <a class="btn btn-ghost btn-lg" href="#/join">Join Room</a>
        </div>
        <p class="tiny muted">No sign-up · works on phones · ${GAMES.length} games</p>
      </div>
      <div class="hero-art" aria-hidden="true">${heroArt()}</div>
    </section>

    <section class="section">
      <div class="section-head"><h2>Featured games</h2><a href="#/games">See all →</a></div>
      <div class="game-grid featured">${featured.map(gameCard).join('')}</div>
    </section>

    <section class="section">
      <h2>Game categories</h2>
      <div class="cat-grid">${GAME_CATEGORIES.map(c =>
        `<a class="cat-card" href="#/games/${c.id}"><span>${c.emoji}</span><strong>${c.id}</strong><small>${c.text}</small></a>`).join('')}</div>
    </section>

    <section class="section">
      <h2>All games</h2>
      <div class="game-grid">${GAMES.map(gameCard).join('')}</div>
    </section>

    <section class="section">
      <div class="section-head"><h2>How to play</h2><a href="#/how">Game rules →</a></div>
      ${stepsHTML()}
    </section>

    <section class="section about-strip card">
      <h2>About Playroom</h2>
      <p>Playroom is a free party-game website for friends — on a couch together or on a video call. No accounts, no ads and no downloads. Just a room code and a lot of chaos.</p>
      <a class="btn btn-ghost" href="#/about">Privacy &amp; how it works</a>
    </section>`;
}

function renderGames(cat) {
  const valid = GAME_CATEGORIES.some(c => c.id === cat) ? cat : '';
  const list = valid ? GAMES.filter(g => g.category === valid) : GAMES;
  main().innerHTML = `
    <section class="section page-head">
      <h1>Games</h1>
      <p class="lead">Pick a game, create a room and send the code to your friends.</p>
      <div class="chip-row">
        <a class="chip-toggle" aria-pressed="${!valid}" href="#/games">All</a>
        ${GAME_CATEGORIES.map(c => `<a class="chip-toggle" aria-pressed="${valid === c.id}" href="#/games/${c.id}">${c.emoji} ${c.id}</a>`).join('')}
      </div>
      <div class="game-grid">${list.map(gameCard).join('') || '<p class="muted">No games in this category yet.</p>'}</div>
    </section>`;
}

function renderHow() {
  main().innerHTML = `
    <section class="section page-head">
      <h1>How to Play</h1>
      <p class="lead">Every game works the same way: one person hosts, everyone else joins with a code.</p>
      ${stepsHTML()}
    </section>
    <section class="section">
      <h2>Good to know</h2>
      <ul class="tips card">
        <li>👑 Only the host can change settings, start the game, move to the next round or end the room.</li>
        <li>📶 Lost connection? Just reopen the link — you'll slot back in. If the host disappears for a while, another player becomes host automatically.</li>
        <li>📷 Photos are optional. Emoji avatars work everywhere.</li>
        <li>😂 Tap the reaction buttons any time. Keep it playful and kind — everyone should be in on the joke.</li>
      </ul>
    </section>
    <section class="section">
      <h2>Game rules</h2>
      <div class="rules-grid">${GAMES.map(g => `
        <article class="card rule-card" style="--accent:${g.accent}">
          <h3><span>${g.emoji}</span> ${esc(g.title)}</h3>
          <p class="muted">${esc(g.description)}</p>
          <ol>${(g.rules || []).map(r => `<li>${esc(r)}</li>`).join('')}</ol>
          <p class="tiny muted">👥 ${esc(g.players)} · ⏱ ${esc(g.duration)}</p>
          <a class="btn btn-primary btn-sm" href="#/create/${g.id}">Play ${esc(g.title)}</a>
        </article>`).join('')}</div>
    </section>`;
}

function renderAbout() {
  main().innerHTML = `
    <section class="section page-head narrow-text">
      <h1>About Playroom</h1>
      <p class="lead">Playroom is a free, open party-game website: create a room, invite friends with a code, and play together in real time.</p>

      <h2>No accounts</h2>
      <p>When you play, your browser gets a temporary anonymous ID. There's no email, password or phone number. Clearing your browser data gives you a new ID.</p>

      <h2>Photos &amp; privacy</h2>
      <p>${esc(CONSENT)}</p>
      <p>Photos are resized to 400×400 in your browser before upload and stored in a folder for that room only. When the host ends the room, Playroom asks for them to be deleted. Abandoned rooms are cleaned up by a scheduled job with a 24-hour target. Deletion can fail or be delayed — it is retried — and the photo provider may keep backups under its own policies, so we can't promise instant, permanent erasure. Playroom never builds a photo gallery, reuses photos in other rooms or uses them for advertising.</p>

      <h2>Fair play</h2>
      <p>There is no game server: the host's browser runs each game and the database checks who's allowed to do what. That keeps Playroom free, but it means games are <strong>not cheat-proof</strong> — a determined player with developer tools could peek or meddle. It's a party, not a tournament!</p>

      <h2>Free tiers</h2>
      <p>Playroom runs only on free plans (GitHub Pages, Firebase Spark, Google Sheets, Google Apps Script and Cloudinary's free plan). If a free quota runs out, the affected feature pauses until the quota resets — multiplayer may stop briefly, or photo uploads may turn off while emoji avatars keep working. Free-plan limits are set by those providers and can change.</p>

      <h2>Game content</h2>
      <p>Questions, dares and movie clues come from a public Google Sheet maintained by the site owner. It contains only game content — never player data.</p>
    </section>`;
}

function renderNotFound() {
  main().innerHTML = errorHTML("That page doesn't exist.", { title: 'Lost in the Playroom 🙃', retryLabel: '' });
}

// ═════════════ Create & join ═════════════

function renderCreate(gameId) {
  let chosen = GAMES.find(g => g.id === gameId) || getGame('most-likely');
  main().innerHTML = `
    <section class="narrow">
      <div class="join-head" data-head></div>
      <label class="field"><span>Game</span>
        <select data-pick-game>${GAMES.map(g => `<option value="${g.id}" ${g.id === chosen.id ? 'selected' : ''}>${g.emoji} ${esc(g.title)}</option>`).join('')}</select>
      </label>
      ${DEMO ? '<p class="note tiny">🧪 Demo Mode: Firebase isn\'t configured yet, so this room lives only in this tab with bot players.</p>' : ''}
      <div data-form></div>
    </section>`;
  const head = () => {
    $('[data-head]').innerHTML = `<span class="game-emoji big">${chosen.emoji}</span><div><p class="muted tiny">Create a room for</p><h1>${esc(chosen.title)}</h1><p class="muted">${esc(chosen.short)}</p></div>`;
  };
  head();
  $('[data-pick-game]').addEventListener('change', e => {
    chosen = getGame(e.target.value);
    history.replaceState(null, '', `#/create/${chosen.id}`);
    head();
  });

  mountProfileForm($('[data-form]'), {
    submitLabel: 'Create room',
    onSubmit: async f => {
      const code = await createRoom(chosen.id, { totalRounds: chosen.defaultRounds });
      const uid = await ensureUser();
      const avatar = await buildAvatar(f, code, uid);
      await teardownRoom();
      session = await joinRoom(code, { nickname: f.nickname, avatar });
      if (DEMO) await addDemoBots(code, Math.max(3, chosen.minPlayers));
      go(`/room/${code}`);
    }
  });
}

async function renderJoin(rawCode) {
  const code = String(rawCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  if (!code) {
    main().innerHTML = `
      <section class="narrow">
        <form class="card join-code" data-code-form>
          <h1>Join a room</h1>
          <p class="muted">Enter the 6-character code your friend shared.</p>
          <input class="code-input" name="code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD12" aria-label="Room code" required>
          <p class="form-error" data-error></p>
          <button class="btn btn-primary btn-lg btn-block">Continue</button>
          <p class="tiny muted center">Hosting instead? <a href="#/create">Create a room</a></p>
        </form>
      </section>`;
    const form = $('[data-code-form]');
    form.code.addEventListener('input', () => { form.code.value = form.code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
    form.code.focus();
    form.addEventListener('submit', e => {
      e.preventDefault();
      const c = form.code.value;
      if (!isRoomCode(c)) { $('[data-error]').textContent = ROOM_ERRORS.invalid; return; }
      go(`/join/${c}`);
    });
    return;
  }

  main().innerHTML = loadingHTML('Finding room…');
  try {
    if (!isRoomCode(code)) throw new Error(ROOM_ERRORS.invalid);
    const m = await existingMembership(code);
    if (m) return go(`/room/${code}`);

    if (DEMO) {
      main().innerHTML = errorHTML("This site isn't connected to Firebase yet, so it's running in Demo Mode — rooms live only inside one browser tab and can't be joined from other devices.", {
        title: 'Demo Mode can’t join rooms', retryLabel: 'Create a demo room'
      });
      bindRetry(() => go('/create'));
      return;
    }

    const peek = await peekRoom(code);
    if (!peek.ok) {
      main().innerHTML = errorHTML(ROOM_ERRORS[peek.reason], { title: 'Room not available', retryLabel: 'Try another code' });
      bindRetry(() => go('/join'));
      return;
    }

    const mod = getGame(peek.info.gameId);
    main().innerHTML = `
      <section class="narrow">
        <div class="join-head"><span class="game-emoji big">${mod.emoji}</span><div><p class="muted tiny">You're invited to play</p><h1>${esc(mod.title)}</h1></div></div>
        <div data-form></div>
      </section>`;
    mountProfileForm($('[data-form]'), {
      roomCode: code,
      submitLabel: 'Join room',
      onSubmit: async f => {
        const uid = await ensureUser();
        const avatar = await buildAvatar(f, code, uid);
        await teardownRoom();
        session = await joinRoom(code, { nickname: f.nickname, avatar });
        go(`/room/${code}`);
      }
    });
  } catch (e) {
    main().innerHTML = errorHTML(friendlyError(e));
    bindRetry(() => renderJoin(code));
  }
}

// ═════════════ Room ═════════════

async function teardownRoom() {
  runner?.destroy();
  runner = null;
  currentView = null;
  offRoom?.();
  offRoom = null;
  const s = session;
  session = null;
  lastCleanup = null;
  banner(null);
  if (s) await s.detach();
}

async function renderRoom(rawCode) {
  const code = String(rawCode || '').toUpperCase();
  if (!isRoomCode(code)) return go('/join');
  main().innerHTML = loadingHTML('Entering room…');

  try {
    if (!session || session.code !== code) {
      await teardownRoom();
      const m = await existingMembership(code);
      if (!m) return go(`/join/${code}`);
      session = resumeRoom(code, m.uid);
    }
  } catch (e) {
    main().innerHTML = errorHTML(friendlyError(e));
    bindRetry(() => renderRoom(code));
    return;
  }

  const s = session;
  runner?.destroy();
  runner = null;
  currentView = null;

  main().innerHTML = `
    <section class="room">
      <div class="room-header">
        <button class="room-code" data-copy-link title="Copy invite link"><span class="tiny muted">Room</span><strong>${esc(code)}</strong><span aria-hidden="true">📋</span></button>
        <span class="room-game" data-room-game></span>
        <span class="conn-dot" data-conn title="Connected"></span>
        <button class="btn btn-ghost btn-sm" data-leave>Leave</button>
      </div>
      <div data-room-body>${loadingHTML('Syncing with friends…')}</div>
    </section>`;
  bindRoom(main().querySelector('.room'));

  offRoom?.();
  offRoom = s.on(onRoomEvent);
  s.start();
  renderRoomState();

  onLeave(async next => {
    if (next.name === 'room' && String(next.params[0] || '').toUpperCase() === code) return;
    await teardownRoom();
  });
}

function onRoomEvent(type, data, s) {
  if (s !== session) return;
  switch (type) {
    case 'info':
    case 'settings':
    case 'players':
      renderRoomState();
      break;
    case 'joined':
      if (data && data.id !== s.uid) toast(`👋 ${data.nickname} joined`);
      break;
    case 'left':
      toast(`${data.nickname} left the room`);
      break;
    case 'hostChanged':
      toast(data.hostId === s.uid ? '👑 You are now the host.' : `👑 ${data.name} is now the host.`, 'info', 4500);
      break;
    case 'connection':
      banner(data ? null : 'Connection lost — reconnecting… Your actions will sync when you are back online.', { type: 'warn' });
      updateRoomHeader();
      break;
    case 'removed':
      handleRemoved(s.code);
      break;
    case 'gone':
      teardownRoom().then(() => {
        main().innerHTML = errorHTML('This room no longer exists.', { title: 'Room closed', retryLabel: 'Create a new room' });
        bindRetry(() => go('/create'));
      });
      break;
    case 'error':
      banner(friendlyError(data), { type: 'error', actionLabel: 'Reload', onAction: () => location.reload() });
      break;
  }
}

async function handleRemoved(code) {
  await teardownRoom();
  main().innerHTML = errorHTML('You were removed from this room — usually because you were offline for a while. You can rejoin with the same code.', {
    title: 'You left the room', retryLabel: 'Rejoin'
  });
  bindRetry(() => go(`/join/${code}`));
}

function updateRoomHeader() {
  const s = session;
  if (!s?.info) return;
  const g = getGame(s.info.gameId);
  const el = $('[data-room-game]');
  if (el) el.textContent = `${g.emoji} ${g.title}`;
  const dot = $('[data-conn]');
  if (dot) {
    dot.classList.toggle('off', !s.connected);
    dot.title = s.connected ? 'Connected' : 'Reconnecting…';
  }
}

function renderRoomState() {
  const s = session;
  if (!s || !s.info) return;
  const body = $('[data-room-body]');
  if (!body) return;
  updateRoomHeader();

  const st = s.status;
  if (st === 'ended') {
    if (currentView !== 'ended') {
      runner?.destroy();
      runner = null;
      renderEnded();
    }
    return;
  }
  if (!s.me) return;   // our player record hasn't synced yet

  if (st === 'waiting') {
    if (runner) { runner.destroy(); runner = null; }
    renderLobby();
    return;
  }

  // playing / finished
  const gid = s.info.gameId;
  if (currentView !== 'game' || !runner || runner.gameId !== gid) {
    runner?.destroy();
    currentView = 'game';
    body.innerHTML = '<div data-game></div>';
    runner = new GameRunner(s, getGame(gid), body.firstElementChild, { onEndRoom: endRoomFlow });
    runner.start();
  } else {
    runner.refresh();
  }
}

// ── Lobby ───────────────────────────────────────────────────
function setPart(sel, key, html) {
  const el = $(sel);
  if (!el || lobbyKeys[sel] === key) return;
  lobbyKeys[sel] = key;
  el.innerHTML = html;
}

function renderLobby() {
  const s = session;
  const body = $('[data-room-body]');
  if (currentView !== 'lobby') {
    currentView = 'lobby';
    for (const k of Object.keys(lobbyKeys)) delete lobbyKeys[k];
    body.innerHTML = `
      <div class="lobby">
        <div class="lobby-main">
          <div class="card invite-card" data-invite-box></div>
          <div class="card">
            <div class="row between wrap"><h3 data-pcount>Players</h3><div class="row" data-me-box></div></div>
            <div class="player-list" data-players-box></div>
          </div>
        </div>
        <aside class="lobby-side">
          <div class="card" data-settings-box></div>
          <div class="card start-card" data-start-box></div>
        </aside>
      </div>`;
  }

  const mod = getGame(s.info.gameId);
  const max = s.settings.maxPlayers || L.maxPlayers;
  const list = s.playerList();
  const active = s.activePlayers();
  const sheet = mod.categorySheet;
  if (sheet && !catCache[sheet] && !catLoading.has(sheet)) loadCategories(sheet);

  setPart('[data-invite-box]', s.code, inviteHTML(s.code));
  setPart('[data-pcount]', `${active.length}/${max}`, `Players <span class="muted">(${active.length}/${max})</span>`);
  setPart('[data-players-box]',
    JSON.stringify([s.info.hostId, list.map(p => [p.id, p.nickname, p.avatar, p.isReady, p.connected])]),
    list.map(p => playerCard(p, { hostId: s.info.hostId, meId: s.uid })).join(''));
  setPart('[data-me-box]', `${s.isHost}|${!!s.me?.isReady}`, meActionsHTML(s));
  setPart('[data-settings-box]', JSON.stringify([s.info.gameId, s.isHost, s.settings, sheet ? catCache[sheet] || null : null]), settingsHTML(s, mod));
  setPart('[data-start-box]', JSON.stringify([s.isHost, s.info.gameId, active.map(p => [p.id, p.isReady])]), startHTML(s, mod));
}

async function loadCategories(sheet) {
  catLoading.add(sheet);
  try { catCache[sheet] = categoriesOf((await loadSheet(sheet)).rows); }
  catch { catCache[sheet] = []; }
  catLoading.delete(sheet);
  if (currentView === 'lobby' && session) renderLobby();
}

function inviteHTML(code) {
  const link = inviteLink(code);
  const qr = DEMO ? null : qrSVG(link);
  return `
    <div class="invite">
      <div>
        <p class="muted tiny">Room code</p>
        <div class="big-code">${esc(code)}</div>
        ${DEMO
          ? '<p class="tiny muted">Demo Mode: invites work once Firebase is configured. The other players here are bots.</p>'
          : `<p class="tiny muted">Friends open the link or enter the code on <strong>Join Room</strong>.</p>
             <div class="row wrap">
               <button class="btn btn-primary btn-sm" data-copy-link>🔗 Copy invite link</button>
               <button class="btn btn-ghost btn-sm" data-copy-code>Copy code</button>
               ${navigator.share ? '<button class="btn btn-ghost btn-sm" data-share>📤 Share</button>' : ''}
             </div>`}
      </div>
      ${qr ? `<div class="qr-box">${qr}<span class="tiny muted">Scan to join</span></div>` : ''}
    </div>`;
}

const meActionsHTML = s => `
  ${s.isHost ? '' : `<button class="btn btn-sm ${s.me?.isReady ? 'btn-success' : 'btn-ghost'}" data-ready>${s.me?.isReady ? '✅ Ready' : "I'm ready"}</button>`}
  <button class="btn btn-ghost btn-sm" data-edit-profile>✏️ Edit me</button>`;

function optionField(o, v) {
  const help = o.help ? `<small class="tiny muted">${esc(o.help)}</small>` : '';
  switch (o.type) {
    case 'toggle':
      return `<label class="check"><input type="checkbox" data-opt="${o.key}" ${v ? 'checked' : ''}> ${esc(o.label)}</label>${help}`;
    case 'number':
      return `<label class="field"><span>${esc(o.label)}</span><input type="number" data-opt="${o.key}" min="${o.min ?? 0}" max="${o.max ?? 999}" value="${esc(v)}">${help}</label>`;
    case 'textarea':
      return `<label class="field"><span>${esc(o.label)}</span><textarea data-opt="${o.key}" rows="4" maxlength="1500" placeholder="${esc(o.placeholder || '')}">${esc(v || '')}</textarea>${help}</label>`;
    default:
      return `<label class="field"><span>${esc(o.label)}</span><select data-opt="${o.key}">${(o.choices || []).map(([val, lab]) =>
        `<option value="${esc(val)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(lab)}</option>`).join('')}</select>${help}</label>`;
  }
}

function optionText(o, v) {
  if (o.type === 'toggle') return v ? 'On' : 'Off';
  if (o.type === 'textarea') { const n = String(v || '').split(/\r?\n/).filter(x => x.trim()).length; return n ? `${n} custom` : 'None'; }
  if (o.type === 'number') return String(v);
  return (o.choices || []).find(([val]) => String(val) === String(v))?.[1] ?? String(v);
}

function settingsHTML(s, mod) {
  const set = s.settings || {};
  const opts = { ...optionDefaults(mod), ...(set.gameOptions || {}) };
  const rounds = set.totalRounds || mod.defaultRounds || 10;
  const selected = set.categories || [];
  const cats = mod.categorySheet ? catCache[mod.categorySheet] : null;

  if (!s.isHost) {
    return `
      <h3>${mod.emoji} ${esc(mod.title)}</h3>
      <p class="muted">${esc(mod.short)}</p>
      <ul class="settings-summary">
        <li><span>Rounds</span><strong>${rounds}</strong></li>
        ${mod.categorySheet ? `<li><span>Categories</span><strong>${selected.length ? esc(selected.join(', ')) : 'All'}</strong></li>` : ''}
        ${(mod.options || []).map(o => `<li><span>${esc(o.label)}</span><strong>${esc(optionText(o, opts[o.key]))}</strong></li>`).join('')}
        ${set.modes?.chaos ? '<li><span>🌀 Chaos Mode</span><strong>On</strong></li>' : ''}
        ${set.modes?.rivalry ? '<li><span>🥊 Rivalry Mode</span><strong>On</strong></li>' : ''}
      </ul>
      <p class="tiny muted">Only the host can change settings.</p>`;
  }

  return `
    <h3>Game settings</h3>
    <div class="row">
      <select data-set="game" aria-label="Game">${GAMES.map(g => `<option value="${g.id}" ${g.id === mod.id ? 'selected' : ''}>${g.emoji} ${esc(g.title)}</option>`).join('')}</select>
      <button class="btn btn-ghost btn-sm" data-set="random" title="Random game">🎲</button>
    </div>
    <p class="tiny muted">${esc(mod.short)}</p>
    <label class="field"><span>Rounds</span><input type="number" min="1" max="${L.maxRounds}" value="${rounds}" data-set="rounds"></label>
    ${mod.categorySheet ? `
      <fieldset class="field"><legend>Categories <span class="tiny muted">(none selected = all)</span></legend>
        ${cats ? `<div class="chip-row">${cats.map(c => `<button type="button" class="chip-toggle" aria-pressed="${selected.includes(c)}" data-cat="${esc(c)}">${esc(c)}</button>`).join('') || '<span class="tiny muted">No categories found.</span>'}</div>`
          : '<p class="tiny muted">Loading categories…</p>'}
      </fieldset>` : ''}
    ${(mod.options || []).map(o => optionField(o, opts[o.key])).join('')}
    <fieldset class="field"><legend>Modes</legend>
      <label class="check"><input type="checkbox" data-mode="chaos" ${set.modes?.chaos ? 'checked' : ''}> 🌀 Chaos Mode <span class="tiny muted">surprise double-point rounds</span></label>
      <label class="check"><input type="checkbox" data-mode="rivalry" ${set.modes?.rivalry ? 'checked' : ''}> 🥊 Rivalry Mode <span class="tiny muted">top-two battle bar</span></label>
    </fieldset>`;
}

function startHTML(s, mod) {
  const active = s.activePlayers();
  const need = Math.max(0, mod.minPlayers - active.length);
  const ready = active.filter(p => p.isReady || p.id === s.info.hostId).length;
  if (s.isHost) {
    return `
      <button class="btn btn-primary btn-lg btn-block" data-start ${need ? 'disabled' : ''}>▶ Start ${esc(mod.title)}</button>
      <p class="tiny muted center">${need ? `Need ${need} more player${need > 1 ? 's' : ''} to start.` : `${ready}/${active.length} ready — you can start anytime.`}</p>
      <button class="btn btn-ghost btn-sm btn-block" data-end-room>End room</button>`;
  }
  return `
    <p class="center"><strong>Waiting for the host to start…</strong></p>
    <p class="tiny muted center">${ready}/${active.length} ready</p>`;
}

function bindRoom(el) {
  el.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b || !session) return;
    const s = session;
    try {
      if (b.matches('[data-copy-link]')) {
        toast((await copyText(inviteLink(s.code))) ? 'Invite link copied!' : 'Copy failed — share the code instead.', 'success');
      } else if (b.matches('[data-copy-code]')) {
        await copyText(s.code);
        toast('Room code copied!', 'success');
      } else if (b.matches('[data-share]')) {
        await navigator.share({ title: 'Join my Playroom', text: `Join my ${getGame(s.info?.gameId).title} room! Code: ${s.code}`, url: inviteLink(s.code) }).catch(() => {});
      } else if (b.matches('[data-leave]')) {
        await leaveFlow();
      } else if (b.matches('[data-ready]')) {
        await s.setReady(!s.me?.isReady);
      } else if (b.matches('[data-edit-profile]')) {
        editProfile();
      } else if (b.matches('[data-start]')) {
        b.disabled = true;
        b.textContent = 'Starting…';
        await startGame(s);
      } else if (b.matches('[data-end-room]')) {
        await endRoomFlow();
      } else if (b.matches('[data-set="random"]')) {
        const g = pick(GAMES.filter(x => x.id !== s.info.gameId));
        await s.setGame(g.id);
        toast(`🎲 Random pick: ${g.title}!`);
      } else if (b.matches('[data-cat]')) {
        const cur = s.settings.categories || [];
        const c = b.dataset.cat;
        const next = cur.includes(c) ? cur.filter(x => x !== c) : [...cur, c];
        await s.updateSettings({ categories: next.length ? next : null });
      }
    } catch (err) {
      toast(friendlyError(err), 'error');
      if (currentView === 'lobby') { delete lobbyKeys['[data-start-box]']; renderLobby(); }
    }
  });

  el.addEventListener('change', async e => {
    const t = e.target;
    if (!session) return;
    const s = session;
    try {
      if (t.matches('[data-set="game"]')) {
        await s.setGame(t.value);
      } else if (t.matches('[data-set="rounds"]')) {
        await s.updateSettings({ totalRounds: clamp(Math.round(+t.value || 1), 1, L.maxRounds) });
      } else if (t.matches('[data-opt]')) {
        const o = (getGame(s.info.gameId).options || []).find(x => x.key === t.dataset.opt);
        if (!o) return;
        let v = t.type === 'checkbox' ? t.checked : t.value;
        if (o.type === 'number') v = clamp(Number(v) || 0, o.min ?? 0, o.max ?? 999);
        else if (typeof o.default === 'number') v = Number(v);
        if (typeof v === 'string') v = v.slice(0, 1500);
        await s.updateSettings({ [`gameOptions/${o.key}`]: v });
      } else if (t.matches('[data-mode]')) {
        await s.updateSettings({ [`modes/${t.dataset.mode}`]: t.checked });
      }
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}

function editProfile() {
  const s = session;
  if (!s?.me) return;
  const d = document.createElement('dialog');
  d.className = 'modal modal-wide';
  d.innerHTML = '<div data-pf></div><button class="btn btn-ghost btn-block" data-close>Cancel</button>';
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.querySelector('[data-close]').addEventListener('click', () => d.close());
  mountProfileForm(d.querySelector('[data-pf]'), {
    title: 'Edit your profile',
    submitLabel: 'Save',
    roomCode: s.code,
    initial: s.me,
    onSubmit: async f => {
      const avatar = await buildAvatar(f, s.code, s.uid);
      await s.setProfile({ nickname: f.nickname, avatar });
      toast('Profile updated', 'success');
      d.close();
    }
  });
  d.showModal();
}

async function leaveFlow() {
  const s = session;
  if (!s) return go('/');
  const others = s.activePlayers().filter(p => p.id !== s.uid && !p.isBot).length;
  const body = s.isHost && s.status !== 'ended'
    ? (others ? 'Hosting will pass to another player.' : "You're the last player, so the room will end.")
    : '';
  if (!(await confirmDialog({ title: 'Leave this room?', body, ok: 'Leave', danger: true }))) return;
  runner?.destroy();
  runner = null;
  offRoom?.();
  offRoom = null;
  session = null;
  currentView = null;
  banner(null);
  const res = await s.leave();
  if (res?.message) toast(res.message, res.status === 'done' ? 'success' : 'info', 6000);
  go('/');
}

async function endRoomFlow() {
  const s = session;
  if (!s?.isHost) return;
  const ok = await confirmDialog({
    title: 'End this room for everyone?',
    body: 'Everyone will see the final screen and any photos will be queued for deletion.',
    ok: 'End room',
    danger: true
  });
  if (!ok) return;
  try {
    toast('Ending room…');
    lastCleanup = await s.endRoom();
    if (currentView === 'ended') renderEnded();
  } catch (e) { toast(friendlyError(e), 'error'); }
}

const CLEANUP_TEXT = {
  pending: "Photo deletion has been requested. If it can't finish right away, scheduled cleanup retries it (target: within 24 hours).",
  done: 'Photo deletion was confirmed by the photo service.',
  failed: 'Photo deletion is being retried by scheduled cleanup.',
  none: ''
};

async function renderEnded() {
  const s = session;
  const body = $('[data-room-body]');
  if (!s || !body) return;
  currentView = 'ended';
  body.innerHTML = loadingHTML('Wrapping up…');
  let scores = {}, stats = {}, cleanup = null;
  try {
    [scores, stats, cleanup] = await Promise.all(['scores', 'stats', 'cleanup'].map(k => db.get(s.path(k))));
  } catch { /* show what we can */ }
  if (currentView !== 'ended' || session !== s) return;

  const players = s.playerList();
  const rows = players.map(p => ({ player: p, score: (scores || {})[p.id] || 0 })).sort((a, b) => b.score - a.score);
  const cleanText = lastCleanup?.message || CLEANUP_TEXT[cleanup?.status] || '';
  body.innerHTML = `
    <div class="card ended">
      <div class="state-emoji">🎉</div>
      <h2>Thanks for playing!</h2>
      <p class="muted">This room has ended.</p>
      ${rows.some(r => r.score) ? leaderboardHTML(rows) : ''}
      <h3>Session stats</h3>
      ${statsHTML(stats || {}, players, scores || {})}
      ${cleanText ? `<p class="cleanup-note tiny">📷 ${esc(cleanText)}</p>` : ''}
      <div class="row center wrap">
        <a class="btn btn-primary" href="#/create">Create another room</a>
        <a class="btn btn-ghost" href="#/">Home</a>
      </div>
    </div>`;
}

// ═════════════ Boot ═════════════

function boot() {
  initUI();
  if (DEMO) showDemoBadge(true);

  // Invite links look like ?room=ABCD12 → open the join screen for that code.
  const params = new URLSearchParams(location.search);
  const code = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code) {
    params.delete('room');
    const qs = params.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + '#/join/' + code);
  }

  window.addEventListener('offline', () => banner("You're offline. Playroom will reconnect when your internet is back.", { type: 'warn' }));
  window.addEventListener('online', () => { if (!session || session.connected) banner(null); });

  route('home', renderHome);
  route('games', renderGames);
  route('how', renderHow);
  route('about', renderAbout);
  route('create', renderCreate);
  route('join', renderJoin);
  route('room', renderRoom);
  route('notfound', renderNotFound);
  startRouter();
}

boot();
