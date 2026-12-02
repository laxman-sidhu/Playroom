// Player profile: nickname, emoji avatar and the optional, consented photo.
import { esc, EMOJIS, pick, lsGet, lsSet, friendlyError } from './utils.js';
import { avatarHTML, toast } from './ui.js';
import { photoStatus, validatePhoto, processPhoto, uploadPhoto, blobToDataURL } from './storage.js';

export const CONSENT = 'Your photo is optional and will only be used in this room. It is intended to be deleted when the room ends or during automatic cleanup. Temporary copies may remain until deletion succeeds.';

export function cleanNickname(s) {
  return String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
}

export function savedProfile() {
  const emoji = lsGet('emoji');
  return { nickname: lsGet('nickname', ''), emoji: EMOJIS.includes(emoji) ? emoji : pick(EMOJIS) };
}

// initial: { nickname, avatar } when editing an existing profile in the lobby.
// onSubmit receives { nickname, emoji, photoBlob, keepPhoto }.
export function mountProfileForm(root, { title = 'How should your friends recognize you?', submitLabel = 'Join room', roomCode = '', initial = null, onSubmit }) {
  const saved = savedProfile();
  const photo = photoStatus();
  const state = {
    emoji: initial?.avatar?.value || saved.emoji,
    blob: null,
    preview: initial?.avatar?.type === 'photo' ? initial.avatar.url : null,
    keep: initial?.avatar?.type === 'photo' ? initial.avatar : null
  };

  root.innerHTML = `
    <form class="card profile-form" novalidate>
      <h2>${esc(title)}</h2>
      ${roomCode ? `<p class="muted">Room <strong class="code">${esc(roomCode)}</strong></p>` : ''}
      <div class="profile-preview" data-preview></div>
      <label class="field"><span>Nickname</span>
        <input name="nickname" maxlength="20" required autocomplete="nickname" placeholder="e.g. Lax" value="${esc(initial?.nickname || saved.nickname)}">
      </label>
      <fieldset class="field"><legend>Emoji avatar</legend>
        <div class="emoji-grid">${EMOJIS.map(e =>
          `<button type="button" class="emoji-btn" data-emoji="${e}" aria-pressed="${e === state.emoji}">${e}</button>`).join('')}</div>
      </fieldset>
      <fieldset class="field photo-field"><legend>Profile photo <span class="muted">(optional)</span></legend>
        ${photo.enabled ? `
          <p class="consent tiny">${esc(CONSENT)}</p>
          ${photo.local ? '<p class="tiny muted">Demo Mode: your photo stays in this browser tab and is never uploaded.</p>' : ''}
          <div class="photo-actions">
            <label class="btn btn-ghost btn-sm">📷 <span data-pick-label>Choose photo</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" data-file hidden>
            </label>
            <button type="button" class="btn btn-ghost btn-sm" data-remove hidden>Remove photo</button>
          </div>
          <label class="check tiny" data-consent-row hidden><input type="checkbox" data-consent> I agree to use this photo in this room only.</label>
          <p class="tiny muted" data-photo-msg></p>`
        : `<p class="tiny muted">${esc(photo.reason)}</p>`}
      </fieldset>
      <p class="form-error" role="alert" data-error></p>
      <button class="btn btn-primary btn-lg btn-block" type="submit">${esc(submitLabel)}</button>
    </form>`;

  const form = root.querySelector('form');
  const q = s => form.querySelector(s);
  const fileInput = q('[data-file]');
  const submitBtn = q('button[type=submit]');

  const setMsg = (m, bad = false) => { const el = q('[data-photo-msg]'); if (el) { el.textContent = m; el.classList.toggle('bad', bad); } };
  const showErr = m => { q('[data-error]').textContent = m || ''; };

  function refresh() {
    const avatar = state.preview ? { type: 'photo', url: state.preview, value: state.emoji } : { type: 'emoji', value: state.emoji };
    q('[data-preview]').innerHTML = avatarHTML({ avatar }, 'xl');
    const has = !!state.preview;
    const rm = q('[data-remove]'); if (rm) rm.hidden = !has;
    const lbl = q('[data-pick-label]'); if (lbl) lbl.textContent = has ? 'Change photo' : 'Choose photo';
    const cr = q('[data-consent-row]'); if (cr) cr.hidden = !state.blob;
  }

  form.addEventListener('click', e => {
    const b = e.target.closest('.emoji-btn');
    if (b) {
      state.emoji = b.dataset.emoji;
      form.querySelectorAll('.emoji-btn').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      refresh();
    }
    if (e.target.closest('[data-remove]')) {
      state.blob = null; state.preview = null; state.keep = null;
      setMsg('Photo removed. Your emoji will be used.');
      refresh();
    }
  });

  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const err = validatePhoto(file);
    if (err) { setMsg(err, true); return; }
    setMsg('Preparing photo…');
    try {
      state.blob = await processPhoto(file);
      state.preview = await blobToDataURL(state.blob);
      state.keep = null;
      setMsg(`Ready · ${Math.round(state.blob.size / 1024)} KB, cropped to 400×400. Not uploaded until you continue.`);
    } catch (e) {
      state.blob = null; state.preview = state.keep?.url || null;
      setMsg(e.message, true);
    }
    refresh();
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    showErr('');
    const nickname = cleanNickname(form.nickname.value);
    if (!nickname) return showErr('Please enter a nickname.');
    if (state.blob && !q('[data-consent]')?.checked) return showErr('Please tick the box to agree to use your photo, or remove it.');
    lsSet('nickname', nickname);
    lsSet('emoji', state.emoji);
    submitBtn.disabled = true;
    const label = submitBtn.textContent;
    submitBtn.textContent = state.blob ? 'Uploading photo…' : 'One moment…';
    try {
      await onSubmit({ nickname, emoji: state.emoji, photoBlob: state.blob, keepPhoto: state.keep });
    } catch (err) {
      showErr(friendlyError(err));
    } finally {
      if (submitBtn.isConnected) { submitBtn.disabled = false; submitBtn.textContent = label; }
    }
  });

  refresh();
  return { form };
}

// Turns the form result into the avatar stored in Firebase.
// A failed upload never blocks joining — the emoji is used instead.
export async function buildAvatar({ emoji, photoBlob, keepPhoto }, roomCode, uid) {
  if (!photoBlob) {
    if (keepPhoto) return { ...keepPhoto, value: emoji };
    return { type: 'emoji', value: emoji };
  }
  try {
    const ph = await uploadPhoto(photoBlob, roomCode, uid);
    return { ...ph, value: emoji };
  } catch (e) {
    toast(`${e.message} Using your emoji instead.`, 'warn', 5000);
    return { type: 'emoji', value: emoji };
  }
}
