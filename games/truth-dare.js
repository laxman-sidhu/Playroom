// Truth or Dare — turns, categories, intensity levels, custom prompts and a skip penalty.
import { esc, pick, randInt, splitList } from '../js/utils.js';

const FALLBACK = {
  truth: "What's the most embarrassing thing in your camera roll right now?",
  dare: 'Do your best impression of another player until someone guesses who it is.'
};

export default {
  id: 'truth-dare',
  title: 'Truth or Dare',
  emoji: '😈',
  short: 'The sleepover classic, with intensity levels and your own custom prompts.',
  description: 'Take turns choosing Truth or Dare. Set the intensity, add your own prompts, and keep it fun for everyone.',
  category: 'Party',
  players: '2–12',
  minPlayers: 2,
  duration: '15–40 min',
  accent: '#ec4899',
  featured: false,
  rules: [
    'On your turn, choose Truth, Dare or Surprise me.',
    'Answer honestly or complete the dare. The host awards +1 when you do.',
    'Not comfortable? Skip — it is always allowed, though the host may apply the skip penalty.',
    'Keep it consensual: no dares that are unsafe, cost money someone has not agreed to, or embarrass someone outside the game.'
  ],
  content: ['truthDare'],
  categorySheet: 'truthDare',
  defaultRounds: 10,
  progressLabel: 'chosen',
  options: [
    { key: 'intensity', label: 'Max intensity', type: 'select', default: 2, choices: [[1, '🌱 Mild'], [2, '🌶️ Spicy'], [3, '🔥 Wild']] },
    { key: 'penalty', label: 'Skip penalty', type: 'select', default: 1, choices: [[0, 'No penalty'], [1, '−1 point'], [2, '−2 points']] },
    { key: 'customTruths', label: 'Custom truths', type: 'textarea', default: '', placeholder: 'One per line. Use {player} for a random other player.' },
    { key: 'customDares', label: 'Custom dares', type: 'textarea', default: '', placeholder: 'One per line. Use {player} for a random other player.' }
  ],

  makeRound(ctx) {
    const turn = ctx.turnPlayer();
    return turn ? { turn, data: {} } : null;
  },

  eligible: ctx => [ctx.turn],
  ready: ctx => ctx.votes[ctx.turn] != null,

  renderPlay(ctx) {
    const mine = ctx.turn === ctx.uid;
    if (!mine) return `${ctx.kit.turn(ctx)}${ctx.kit.waiting(`${ctx.name(ctx.turn)} is choosing…`)}`;
    if (ctx.myVote) return `${ctx.kit.turn(ctx)}${ctx.kit.waiting('Drawing your fate…')}`;
    return `
      ${ctx.kit.turn(ctx)}
      <h2 class="center">Truth or Dare?</h2>
      ${ctx.kit.choices([
        { value: 'truth', label: 'Truth', emoji: '🤔', cls: 'choice-a' },
        { value: 'dare', label: 'Dare', emoji: '😈', cls: 'choice-b' },
        { value: 'random', label: 'Surprise me', emoji: '🎲' }
      ], ctx.myVote)}`;
  },

  reveal(ctx) {
    const chose = ctx.votes[ctx.turn] || 'host';
    const type = chose === 'truth' || chose === 'dare' ? chose : pick(['truth', 'dare']);
    const customs = splitList(type === 'truth' ? ctx.options.customTruths : ctx.options.customDares).map(t => t.slice(0, 200));
    let prompt = customs.length && randInt(100) < 40 ? pick(customs) : null;
    if (!prompt) {
      const row = ctx.draw('truthDare', {
        maxIntensity: Number(ctx.options.intensity) || 2,
        filter: r => (r.type || '').toLowerCase() === type
      });
      prompt = row?.prompt || pick(customs) || FALLBACK[type];
    }
    const others = ctx.players.filter(p => p.id !== ctx.turn);
    prompt = prompt.replace(/\{player\}/gi, others.length ? pick(others).nickname : 'someone');
    return {
      result: { type, prompt, chose },
      votesCast: 0,
      history: { emoji: type === 'truth' ? '🤔' : '😈', text: `${ctx.name(ctx.turn)} — ${type === 'truth' ? 'Truth' : 'Dare'}: ${prompt}` }
    };
  },

  renderReveal(ctx) {
    const r = ctx.result || {};
    const pen = Number(ctx.options.penalty) || 0;
    return `
      ${ctx.kit.turn(ctx)}
      <div class="prompt-card ${r.type} pop">
        <span class="td-badge">${r.type === 'truth' ? '🤔 TRUTH' : '😈 DARE'}</span>
        <h2 class="big-question">${esc(r.prompt)}</h2>
        ${r.chose === 'random' ? '<p class="tiny muted">Surprise! The wheel of fate chose this.</p>' : ''}
      </div>
      ${ctx.kit.awardButtons(ctx, ctx.turn, [[1, '✅ Done (+1)', 'btn-success'], [-pen, `🐔 Skipped (${pen ? '−' + pen : '0'})`, 'btn-ghost']])}
      <p class="tiny muted center">Skipping is always okay. Nobody has to do anything they're not comfortable with.</p>`;
  },

  bot(ctx, id) {
    return id === ctx.turn ? { vote: pick(['truth', 'dare', 'random']), delay: 1500 } : null;
  }
};
