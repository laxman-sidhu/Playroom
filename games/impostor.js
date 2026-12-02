// Impostor: Word Edition — everyone gets the secret word except the impostor.
// Each player's card is stored at rooms/<CODE>/secret/<uid> (readable only by that
// player); who the impostor is lives in hostOnly (readable only by the host).
// Fair-play limitation: the host's browser deals the cards, so the host's device
// technically knows the roles. The UI never shows them, but it isn't cheat-proof.
import { esc, pick, shuffle } from '../js/utils.js';
import { avatarHTML } from '../js/ui.js';
import { db } from '../js/database.js';

const revealed = new Set();   // which rounds this tab has flipped the secret card for

export default {
  id: 'impostor',
  title: 'Impostor: Word Edition',
  emoji: '🤫',
  short: 'Everyone knows the secret word… except the impostor. Find them!',
  description: 'Everyone gets the same secret word except the impostor. Give one clue each, then vote out the faker before they blend in.',
  category: 'Deduction',
  players: '3–12',
  minPlayers: 3,
  duration: '10–30 min',
  accent: '#16a34a',
  featured: true,
  rules: [
    'Tap your card to see your secret word — hide your screen!',
    'In the shown order, everyone gives a one-word or one-line clue about the word, without saying it.',
    'The impostor only knows the category (or, in Decoy mode, secretly has a different word).',
    'Vote for the impostor. Catch them: +1 for each correct voter. Impostor escapes: +3.',
    'Fair-play note: the host\'s device deals the cards, so it is not cheat-proof.'
  ],
  content: ['impostorWords'],
  categorySheet: 'impostorWords',
  defaultRounds: 5,
  progressLabel: 'voted',
  options: [
    { key: 'mode', label: 'Impostor gets', type: 'select', default: 'blank', choices: [['blank', 'Only the category (knows they are the impostor)'], ['decoy', 'A similar decoy word (may not realise!)']] },
    { key: 'impostors', label: 'Impostors', type: 'select', default: 1, choices: [[1, '1 impostor'], [2, '2 impostors (5+ players)']] },
    { key: 'difficulty', label: 'Word difficulty', type: 'select', default: 'any', choices: [['any', 'Any'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']] },
    { key: 'timer', label: 'Discussion & voting time', type: 'select', default: 120, choices: [[0, 'No timer'], [90, '1½ minutes'], [120, '2 minutes'], [180, '3 minutes']] }
  ],
  timer: ctx => Number(ctx.options.timer) || 0,

  makeRound(ctx) {
    const row = ctx.draw('impostorWords', { difficulty: ctx.options.difficulty });
    if (!row) return null;
    const ids = shuffle(ctx.players.map(p => p.id));
    const count = Math.min(Number(ctx.options.impostors) || 1, Math.max(1, Math.floor((ids.length - 1) / 2)));
    const imps = ids.slice(0, count);

    let decoy = null;
    if (ctx.options.mode === 'decoy') {
      const d = ctx.draw('impostorWords', {
        categories: [],
        filter: r => (r.category || '') === (row.category || '') && r.word.toLowerCase() !== row.word.toLowerCase()
      });
      decoy = d?.word || null;
    }

    const secret = {};
    for (const id of ids) {
      if (!imps.includes(id)) secret[id] = { role: 'crew', word: row.word, category: row.category || '' };
      else if (decoy) secret[id] = { role: 'crew', word: decoy, category: row.category || '' };   // decoy doesn't know
      else secret[id] = { role: 'impostor', category: row.category || '' };
    }
    const order = shuffle(ctx.players.map(p => p.id));
    return {
      turn: order[0],
      data: { category: row.category || '', order, mode: decoy ? 'decoy' : 'blank', count: imps.length },
      secret,
      hostOnly: { impostors: imps, word: row.word, decoy }
    };
  },

  renderPlay(ctx) {
    const s = ctx.secret;
    const k = `${ctx.game.startedAt}:${ctx.round}`;
    const shown = revealed.has(k);
    const card = !s ? ctx.kit.waiting('Dealing secret cards…') : `
      <button class="secret-card ${shown ? 'revealed' : ''}" data-secret aria-pressed="${shown}">
        <span class="secret-front">🤫 Tap to see your secret</span>
        <span class="secret-back">${s.role === 'impostor'
          ? `<strong>You're the IMPOSTOR!</strong><small>Category: ${esc(s.category)} — blend in and work out the word.</small>`
          : `<small>Your secret word</small><strong>${esc(s.word)}</strong><small>Category: ${esc(s.category)}</small>`}</span>
      </button>`;
    const order = (ctx.data.order || []).map(id => ctx.player(id)).filter(Boolean);
    return `
      <div class="impostor-top">${card}<p class="tiny muted center">Hide your screen! Tap the card again to cover it.</p></div>
      <div class="speak-order">
        <h3>Give one clue each, in this order:</h3>
        <ol>${order.map(p => `<li>${avatarHTML(p, 'sm')} ${esc(p.nickname)}</li>`).join('')}</ol>
        <p class="tiny muted">${ctx.data.mode === 'decoy'
          ? 'Careful: the impostor got a similar word and might not know it!'
          : "Don't say the word itself. The impostor only knows the category."}${ctx.data.count > 1 ? ` There are ${ctx.data.count} impostors this round.` : ''}</p>
      </div>
      <h3 class="center">Who's the impostor?</h3>
      ${ctx.kit.playerVote(ctx)}`;
  },

  bindPlay(ctx, el) {
    const k = `${ctx.game.startedAt}:${ctx.round}`;
    el.querySelector('[data-secret]')?.addEventListener('click', e => {
      const b = e.currentTarget;
      const on = !b.classList.contains('revealed');
      b.classList.toggle('revealed', on);
      b.setAttribute('aria-pressed', String(on));
      if (on) revealed.add(k); else revealed.delete(k);
    });
  },

  async reveal(ctx) {
    const h = ctx.hostData || (await db.get(ctx.session.path('hostOnly'))) || {};
    const imps = h.impostors || [];
    const { rows, total, winners } = ctx.kit.playerTally(ctx);
    const caught = winners.length === 1 && imps.includes(winners[0]);   // a tie lets the impostor escape
    const scores = {};
    for (const [voter, v] of Object.entries(ctx.votes)) {
      if (imps.includes(v) && !imps.includes(voter)) scores[voter] = 1;
    }
    if (!caught) imps.forEach(id => { scores[id] = (scores[id] || 0) + 3; });
    return {
      result: { imps, word: h.word || '?', decoy: h.decoy || null, rows, total, winners, caught },
      scores,
      voted: Object.fromEntries(rows.map(r => [r.id, r.count])),
      history: { emoji: '🤫', text: `${ctx.kit.names(ctx, imps)} ${caught ? 'got caught' : 'escaped'} — word: ${h.word || '?'}` }
    };
  },

  renderReveal(ctx) {
    const r = ctx.result || {};
    const imps = r.imps || [];
    const plural = imps.length > 1;
    return `
      <div class="winner-spot pop">
        <p class="muted">The impostor${plural ? 's were' : ' was'}…</p>
        <div class="avatar-row">${imps.map(id => avatarHTML(ctx.player(id), 'xl')).join('')}</div>
        <h2>${esc(ctx.kit.names(ctx, imps))}!</h2>
      </div>
      <p class="commentary">${r.caught ? '🎯 Caught red-handed! Crew members who voted correctly get +1.' : `😎 ${plural ? 'They' : 'The impostor'} escaped! +3 for blending in.`}</p>
      <div class="word-reveal">
        <span>Secret word: <strong>${esc(r.word)}</strong></span>
        ${r.decoy ? `<span>Impostor's decoy: <strong>${esc(r.decoy)}</strong></span>` : ''}
      </div>
      ${r.total ? ctx.kit.playerBars(ctx, r.rows, r.winners || []) : '<p class="muted center">No votes this round.</p>'}`;
  },

  bot(ctx, id) {
    const options = ctx.players.filter(p => p.id !== id);
    return options.length ? { vote: pick(options).id, delay: 4000 + Math.floor(Math.random() * 6000) } : null;
  }
};
