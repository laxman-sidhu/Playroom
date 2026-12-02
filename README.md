# 🎉 Playroom

**Your friends. Your chaos. Your game.**

Playroom is a free multiplayer party-games website. One friend creates a private room, everyone joins with a code, link or QR code, and the whole group plays together in real time on phones or laptops.

It runs entirely on free tiers:

- **GitHub Pages** for hosting.
- **Firebase Spark** for multiplayer.
- **Google Sheets** for game content.
- **Cloudinary Free** for optional photos.
- **Google Apps Script** for photo cleanup.

No credit card, no billing account and no server are needed.

| Game | Type | Players |
|---|---|---|
| 🗳️ Who's More Likely To? | Voting | 3–12 |
| 🎡 Wheel of Bad Decisions | Party | 2–12 |
| 🎬 Daily Brain Battle: Movie Edition | Trivia | 2–12 |
| 😈 Truth or Dare | Party | 2–12 |
| 🕵️ Guess the Friend | Deduction | 3–12 |
| 🔥 Roast or Compliment | Party | 3–12 |
| ⚖️ This or That | Voting | 2–12 |
| 🤫 Impostor: Word Edition | Deduction | 3–12 |

**Room features:**

- Live lobby with ready status, and host controls for game, rounds, categories and options.
- Chaos Mode and Rivalry Mode, a random-game button and rematches.
- Emoji reactions, scoreboards, session stats and round history.
- Optional profile photos.
- Light theme plus a Midnight Arcade theme.
- Automatic host hand-over when the host disconnects.
- Demo Mode with bot players.

---

## Contents

1. [How it works](#how-it-works)
2. [Project structure](#project-structure)
3. [Quick start: Demo Mode](#quick-start-demo-mode)
4. [Step 1 — GitHub Pages](#step-1--github-pages)
5. [Step 2 — Firebase (Spark, free)](#step-2--firebase-spark-free)
6. [Step 3 — Google Sheets](#step-3--google-sheets)
7. [Step 4 — Cloudinary (optional photos)](#step-4--cloudinary-optional-photos)
8. [Step 5 — Google Apps Script (photo cleanup)](#step-5--google-apps-script-photo-cleanup)
9. [Step 6 — Final testing checklist](#step-6--final-testing-checklist)
10. [Managing game content](#managing-game-content)
11. [Limitations — please read](#limitations--please-read)
12. [Troubleshooting](#troubleshooting)
13. [Customising](#customising)

---

## How it works

```text
                  PLAYROOM WEBSITE
                         |
                 GitHub Pages (static)
                         |
              HTML + CSS + Vanilla JS
                         |
          +--------------+--------------+
          |              |              |
          v              v              v
    Firebase RTDB    Google Sheets   Cloudinary
    rooms, votes,    published CSV   optional player
    scores, turns    game content    photos (per room)
          |                             |
          +--------------+--------------+
                         |
                  Google Apps Script
           verified photo deletion + scheduled cleanup
```

| Service | Job | Plan |
|---|---|---|
| GitHub Pages | Serves the website files | Free |
| Firebase Realtime Database | Live room state, synced to every player | Spark (no-cost) |
| Firebase Anonymous Auth | A temporary player ID: no email, no password | Spark (no-cost) |
| Google Sheets | Questions, dares, movie clues and more, as published CSV | Free |
| Cloudinary | Optional profile photos in `Playroom/rooms/<CODE>/` | Free plan |
| Google Apps Script | Holds the Cloudinary secret and deletes photos securely | Free quotas |

**Security model, in short:**

- The Firebase web config in `js/config.js` is **not** a secret. Protection comes from Anonymous Auth plus `database.rules.json`.
- The Cloudinary **API secret exists only in Apps Script Script Properties**. The browser uploads through an unsigned, restricted preset and can never delete anything.
- Hidden game information lives in nodes that only the right person can read:
  - Movie answers and impostor identities: host only.
  - Each player's secret card: that player only.
  - Guess the Friend answers: host only.
- Photo deletion only happens after Firebase confirms the caller is the **host** of an **ended** room. It only touches that room's folder.

---

## Project structure

```text
Playroom/
├── index.html              App shell (header, footer, toasts)
├── README.md               This file
├── database.rules.json     Firebase Realtime Database security rules
├── css/
│   ├── style.css           Themes, layout, site pages, components
│   ├── games.css           Lobby, game engine and per-game styles
│   ├── animations.css      Motion (respects "reduce motion")
│   └── responsive.css      Tablet and phone layouts
├── js/
│   ├── app.js              Routes, pages, create/join, lobby, wiring
│   ├── config.js           ← THE ONLY FILE YOU EDIT TO DEPLOY
│   ├── firebase.js         Loads the Firebase SDK from Google's CDN
│   ├── auth.js             Anonymous sign-in
│   ├── database.js         One API over Firebase or the local Demo store
│   ├── room.js             Create/join, presence, host transfer, end room, cleanup request
│   ├── player.js           Profile form (nickname, emoji, optional photo)
│   ├── storage.js          Photo validation, resizing (Canvas) and Cloudinary upload
│   ├── data.js             Google Sheets CSV loading, parsing and caching
│   ├── games.js            Shared multiplayer game engine
│   ├── ui.js               Toasts, dialogs, avatars, timers, confetti
│   ├── navigation.js       Hash router with back/forward support
│   ├── qr.js               Built-in QR code generator (no external service)
│   └── utils.js            Helpers (escaping, random, answer matching…)
├── games/                  One file per game
├── apps-script/
│   ├── Code.gs             Photo cleanup service
│   ├── appsscript.json     Apps Script manifest
│   └── README.md           Apps Script setup guide
├── sheets-template/        Sample content: one CSV per Google Sheets tab
└── assets/                 images/, icons/, sounds/ (spare folders for your own files)
```

The CSVs in `sheets-template/` have two jobs. They're the **starting content** you import into Google Sheets. They're also the **built-in fallback**, used in Demo Mode and whenever a sheet can't be reached.

---

## Quick start: Demo Mode

You can try everything before setting up any accounts.

1. Upload the project to GitHub Pages ([Step 1](#step-1--github-pages)). Alternatively, open the folder in VS Code and use the **Live Server** extension.
   - Opening `index.html` by double-clicking **won't work**. Browsers block JavaScript modules on `file://` pages.
2. While `config.js` still contains `YOUR_...` values, the site runs in **Demo Mode**:
   - A banner says so.
   - Rooms live only in your browser tab, with bot players.
   - Photos stay on your device and are never uploaded.
3. After Firebase is configured, you can still force Demo Mode with `?demo=1`, for example `https://you.github.io/Playroom/?demo=1`.

Demo Mode is **not** multiplayer. Other devices can't join a demo room.

---

## Step 1 — GitHub Pages

1. Sign in to <https://github.com> and click **New repository**.
   - Name: `Playroom`.
   - Visibility: **Public**. On a free account, GitHub Pages works with public repositories.
   - Click **Create repository**.
2. On the new repository page, click **uploading an existing file**, or **Add file → Upload files**.
3. Open your built `Playroom` folder. Select **everything inside it** (not the folder itself) and drag it into the browser.
   - Folders such as `css/` and `js/` upload with their contents.
   - `.nojekyll` is optional. It's fine if your computer hides it.
4. Click **Commit changes**.
5. Go to **Settings → Pages**.
   - Under **Build and deployment**, choose **Source: Deploy from a branch**.
   - Choose **Branch: `main`** and folder **`/ (root)`**, then click **Save**.
6. Wait a minute or two, then refresh the Pages settings. Your site address appears there: `https://YOUR-USERNAME.github.io/Playroom/`.
7. Open it. You should see the Playroom home page with the Demo Mode banner.

**To change a file later**, for example `js/config.js`: open it on GitHub, click ✏️ **Edit**, make your change and click **Commit changes**. The site updates within a minute or two. If you still see the old version, hard-refresh with Ctrl + F5 or ⌘ + Shift + R.

---

## Step 2 — Firebase (Spark, free)

> ⚠️ **Stay on the Spark plan.** Never add billing details, never upgrade to Blaze, and **never enable Firebase Storage**. Storage needs the Blaze billing plan for new buckets, and Playroom doesn't use it. If the console suggests upgrading, decline.

### 2.1 Create the project

1. Go to <https://console.firebase.google.com> and click **Create a project**. Name it something like `playroom-yourname`.
2. Google Analytics isn't needed, so you can turn it off. Click **Create project**.
   - New projects start on the no-cost **Spark** plan. No payment method is needed.

### 2.2 Register the web app

1. On the project overview, click the **Web** icon `</>`.
2. Enter the nickname `Playroom`. **Don't** tick "Firebase Hosting". Click **Register app**.
3. Firebase shows a `firebaseConfig` object. Copy these values into `js/config.js`:

```javascript
firebase: {
  apiKey: "AIza…",
  authDomain: "playroom-yourname.firebaseapp.com",
  databaseURL: "…",            // filled in step 2.4
  projectId: "playroom-yourname",
  appId: "1:123…:web:abc…"
},
```

You can find these again later under ⚙️ **Project settings → General → Your apps**.

### 2.3 Turn on Anonymous sign-in

1. Go to **Build → Authentication → Get started → Sign-in method**.
2. Choose **Anonymous → Enable → Save**.
3. Go to **Authentication → Settings → Authorized domains → Add domain** and add `YOUR-USERNAME.github.io`.

### 2.4 Create the Realtime Database

1. Go to **Build → Realtime Database → Create Database**.
2. Pick the location closest to your players. For India, **Singapore (asia-southeast1)** is usually closest.
3. Choose **Start in locked mode**, then **Enable**.
4. Copy the database URL shown at the top of the **Data** tab, for example `https://playroom-yourname-default-rtdb.asia-southeast1.firebasedatabase.app`. Paste it into `databaseURL` in `config.js`.

### 2.5 Publish the security rules

1. In **Realtime Database → Rules**, delete everything in the editor.
2. Paste in the full contents of `database.rules.json` and click **Publish**.
3. **Never** use open rules (`".read": true, ".write": true`). They would let anyone read or delete every room.

The rules contain the placeholder `JANITOR_UID_NOT_SET`. Leave it for now. It's an optional extra explained in `apps-script/README.md`.

### 2.6 Test

1. Commit the updated `config.js` to GitHub.
2. Open your site. The Demo Mode banner should be gone.
3. Create a room in one browser. Open the invite link in a second browser, or a private/incognito window, and join.
4. Both lobbies should update instantly.

---

## Step 3 — Google Sheets

### 3.1 Create the spreadsheet

1. Go to <https://sheets.new> and name the file **Playroom – Game Content Database**.
2. For each of the 10 files in `sheets-template/`:
   - Go to **File → Import → Upload** and choose the CSV, for example `MLT_Questions.csv`.
   - Set **Import location** to **Insert new sheet(s)**. This creates a tab named after the file.
   - Click **Import data**.
3. Delete the empty `Sheet1` tab. You should now have these tabs:

| Tab | Used by | `config.js` key |
|---|---|---|
| `MLT_Questions` | Who's More Likely To? | `mostLikely` |
| `Wheel_Tasks` | Wheel of Bad Decisions | `wheelTasks` |
| `Movie_Emoji` | Movie Edition (emoji) | `movieEmoji` |
| `Movie_Clues` | Movie Edition (progressive clues) | `movieClues` |
| `Movie_RapidFire` | Movie Edition (rapid fire) | `movieRapidFire` |
| `Truth_Dare` | Truth or Dare | `truthDare` |
| `Guess_Friend` | Guess the Friend | `guessFriend` |
| `This_Or_That` | This or That | `thisOrThat` |
| `Impostor_Words` | Impostor: Word Edition | `impostorWords` |
| `Roast_Compliment` | Roast or Compliment | `roastCompliment` |

### 3.2 Publish each tab as CSV

1. Go to **File → Share → Publish to web**.
2. In the first dropdown pick **one tab**, for example `MLT_Questions`. In the second pick **Comma-separated values (.csv)**.
3. Click **Publish → OK**, then copy the link.
4. Paste the link into the matching key in `config.js → sheets`.
5. Repeat for all 10 tabs. Each tab gets its own link.
6. Under **Published content & settings**, keep **Automatically republish when changes are made** ticked.

To test, open one of the links in your browser. It should download or show CSV text, not a web page.

Published CSV is **public**. Anyone with the link can read it. Only put game content in this spreadsheet.

---

## Step 4 — Cloudinary (optional photos)

Photos are optional. If you skip this step, everyone uses emoji avatars and every game works the same.

1. Create a free account at <https://cloudinary.com>. No credit card is needed.
2. On the **Dashboard**, copy your **Cloud name** into `config.js → cloudinary.cloudName`.
3. Go to ⚙️ **Settings → Upload → Upload presets → Add upload preset** and set:

| Setting | Value |
|---|---|
| Preset name | `playroom_avatars` (copy it into `config.js → cloudinary.uploadPreset`) |
| Signing mode | **Unsigned** |
| Asset folder | Leave empty, or `Playroom`. Playroom picks the room folder itself. |
| Use asset folder as public ID prefix | **Off** |
| Use filename / Unique filename | **Off** |
| Overwrite | **Off** |
| Allowed formats | `jpg,jpeg,png,webp` |
| Incoming transformation *(recommended)* | `c_limit,w_400,h_400` — keeps stored images small even if someone bypasses the website |
| Max file size *(if your screen offers it)* | 2 MB |
| Delivery / access type | Public (needed so players can see each other's photos) |
| Return delete token | Off |

4. Save the preset.
5. Find the **API Key** and **API Secret** under ⚙️ **Settings → API Keys**. These go **only** into Apps Script ([Step 5](#step-5--google-apps-script-photo-cleanup)). Never put them in `config.js`, GitHub, Firebase or Sheets.
6. **Test:** commit `config.js`, join a room with a photo, and open Cloudinary's **Media Library**.
   - The asset's public ID should look like `Playroom/rooms/ABCD12/player_<id>_<code>`.
   - If extra folders or random suffixes appear, recheck the preset settings above. The database rules and the cleanup script expect this exact pattern.
   - If you change `rootFolder` in `config.js`, set the same value in the Apps Script `ROOT_FOLDER` property.

**What uses credits:** Playroom resizes photos in the browser to 400 × 400, so each is roughly 30–60 KB. It shows the original upload rather than requesting Cloudinary transformations. Storage is tiny and is freed when photos are deleted. Bandwidth grows with how often photos are viewed. You can watch usage on the Cloudinary Dashboard.

If the free credits run out, uploads fail. Playroom then pauses photo uploads for that visit and everyone continues with emoji avatars.

---

## Step 5 — Google Apps Script (photo cleanup)

Full instructions are in **[`apps-script/README.md`](apps-script/README.md)**. In short:

1. Create a project at <https://script.google.com>. Paste in `Code.gs` and `appsscript.json`.
2. Add these **Script Properties**:
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
   - `FIREBASE_DATABASE_URL`
   - `FIREBASE_API_KEY` (recommended — the public key from `config.js`)
3. Run **`testSetup`** and approve the permissions.
4. **Deploy → Web app**, with **Execute as: Me** and **Who has access: Anyone**. Copy the `/exec` URL into `config.js → appsScript.cleanupEndpoint`.
5. Run **`setupTrigger`** to schedule cleanup every 6 hours.
6. *(Optional)* Run **`setupJanitor`** and paste its UID into `database.rules.json` so stale room data is purged.

**How deletion works:**

- **When the host ends a room:** the host's browser sends the room code and the host's Firebase sign-in token to Apps Script.
  - Apps Script asks Firebase, using that token, to mark the room's cleanup as running. Firebase's rules only allow this for the host of an ended room.
  - Only then does Apps Script read the photo IDs from the room record and delete them from `Playroom/rooms/<CODE>/`.
  - The browser never chooses what gets deleted.
- **If something fails** (offline, quota, outage): the room is queued and retried every 6 hours.
- **If a room is abandoned** (everyone just closed their tabs): the scheduled job removes its photos once the room has been idle for 18 hours. With the 6-hour schedule, that gives a **24-hour target**.
- **Photos of active rooms are never deleted** just because they're old.

---

## Step 6 — Final testing checklist

Test with at least two devices: for example a laptop browser plus a phone, or a normal window plus a private window. Tick each item.

**Website and Demo Mode**

- [ ] Home page, Games, How to Play and About open. Back and Forward buttons work.
- [ ] 🌙 / ☀️ switches between Light and Midnight Arcade, and the choice is remembered after reload.
- [ ] `?demo=1` shows the Demo banner, and each of the 8 games can be played with bots.

**Rooms and multiplayer**

- [ ] Create a room. The code, invite link and QR code appear.
- [ ] Join from a second browser using the link. The code is prefilled.
- [ ] Join from a phone by scanning the QR code.
- [ ] The lobby updates instantly for everyone: joins, leaves, ready status.
- [ ] Only the host can change the game, rounds, categories and options. Others see a read-only summary.
- [ ] Start each game: voting, reveal, next round, final results, 🔁 Rematch, 🎮 Pick another game.
- [ ] Reactions float up on every screen. Tapping fast shows "Easy there!"
- [ ] Turn a phone's Wi-Fi off for 10 seconds. That player shows "Reconnecting…", then returns.
- [ ] Close the **host's** tab. Within a minute or two another player becomes host and everyone gets a notice.
- [ ] Leave the room. As the last player, leaving ends the room.

**Photos** (if Cloudinary is set up)

- [ ] Upload a JPG, PNG or WebP under 2 MB. It shows a preview and needs the consent tick.
- [ ] A file over 2 MB, or a GIF, is rejected with a friendly message.
- [ ] Change the photo, then remove it. The emoji avatar returns.
- [ ] Delete a photo in Cloudinary while a room is open. That player falls back to their emoji.

**Ending and cleanup**

- [ ] End the room as host. Everyone sees the end screen, and the host sees a cleanup message.
- [ ] Cloudinary's Media Library no longer has `Playroom/rooms/<CODE>/`.
- [ ] In Firebase, `rooms/<CODE>/cleanup/status` is `done`.
- [ ] **Simulate a failure:** set a wrong `CLOUDINARY_API_SECRET`, end a room, and see "will retry". Restore the secret, run `runCleanupNow`, and see `retry-done` in `showLog`.
- [ ] **Abandoned room:** upload a photo, close every tab without ending the room, and after 18+ hours run `runCleanupNow`. The photos are swept.

**Graceful degradation**

- [ ] **Without Cloudinary:** set `cloudName` back to `YOUR_CLOUD_NAME`. The photo field explains it's off, and the games work.
- [ ] **Without Apps Script:** blank the `cleanupEndpoint`. Ending a room still works, with an honest "not configured" message.
- [ ] **Sheets down:** break one CSV URL. That game still loads, using the built-in sample content.
- [ ] **Offline:** turn the internet off. A banner says you're offline and nothing pretends to sync.
- [ ] **Free-tier limits:** these can't be triggered safely on purpose. The paths above cover the same behaviour. Check usage occasionally on the Firebase **Usage** tab and the Cloudinary **Dashboard**.

**Security rules** (Firebase → Realtime Database → Rules → **Rules Playground**)

- [ ] Simulate **read** `/rooms/ABCD12/hostOnly` as an *Authenticated* user → **denied**.
- [ ] Simulate **write** `/rooms/ABCD12/settings/totalRounds` = `5` as *Authenticated* → **denied**.
- [ ] Simulate **read** `/rooms` as *Authenticated* → **denied**, unless you set up the janitor.
- [ ] Simulate **read** `/rooms/ABCD12/roomInfo` as *Authenticated* → allowed. This is needed so players can check a code before joining.

---

## Managing game content

Edit the Google Sheet and changes appear automatically. Publishing can take a few minutes, and players who already have a game open see new content after a page reload.

| Task | How |
|---|---|
| **Add** a question, dare, clue… | Add a row. Give it a new unique **ID** (e.g. `MLT043`), fill in the columns and set **Active** to `TRUE`. |
| **Edit** | Change the text. Keep the ID the same. |
| **Disable** without deleting | Set **Active** to `FALSE`. A blank Active cell counts as active. |
| **New category** | Type a new name in the **Category** column. It appears automatically as a chip in the lobby. |
| **Movie content** | Use the same category names (`Bollywood`, `Hollywood`, `South Indian`, `Animated`) in all three movie tabs. The lobby's category chips come from `Movie_Emoji`. |

**Column rules:**

- **Header names:** keep row 1 exactly as provided. Column order can change, but names can't.
- **Multiple accepted answers:** `Aliases` (Movie_Emoji) and `Accepted Answers` (Movie_RapidFire) separate answers with `|`, for example `Dangal|Dangal 2016`. Small typos are forgiven automatically.
- **Movie_Clues:** needs three clues, from vague to obvious. Early correct answers score more.
- **Type columns:** in `Truth_Dare` the Type is `Truth` or `Dare`. In `Roast_Compliment` it's `Roast` or `Compliment`.
- **Name placeholder:** `{player}` is replaced with a player's name.
- **Intensity** (Truth_Dare): `1` mild, `2` spicy, `3` wild. The host picks the maximum.
- **Weight** (Wheel_Tasks): higher numbers land more often.
- **Impostor_Words:** keep at least two words per category so the "decoy word" mode has something similar to choose.
- **Guess_Friend:** rows are prompts that players answer secretly, like "My most useless talent is…".

**Content guidelines:**

- Write original wording. Don't paste movie scripts, long dialogue, song lyrics or promotional text.
- Keep it playful and kind: no content about looks, identity or trauma, and nothing that pressures someone.
- Never put personal data, passwords, room information or secret answers in the sheet. It's public.

---

## Limitations — please read

**No paid services.** Playroom is designed for free tiers, but providers set and change those limits and policies. Nothing here is guaranteed to stay free forever. If a limit is reached, the affected feature pauses. Playroom never switches to a paid service and never asks you to pay.

**Firebase (Spark)**

- **Connections:** the Spark plan allows **100 simultaneous connections**, and this can't be raised. Each open tab inside a room counts as one, so roughly 100 people across all rooms at the same moment. Playroom only connects while you're in a room and disconnects when you leave. When the limit is reached, new connections are refused until others leave.
- **Storage and downloads:** about **1 GB stored** and **10 GB downloaded per month** at the time of writing. Rooms are tiny, history is capped at 20 rounds, and ended rooms can be purged by the optional janitor.
- **Temporary identities:** anonymous identities disappear if a player clears their browser data. They rejoin as a new player.
- **Not cheat-proof.** There is no game server: the host's browser runs each game.
  - During a round, room members can technically see other players' votes with developer tools.
  - The host's device deals the impostor cards and holds the movie answers.
  - The database rules block the obvious abuses, but a determined person with developer tools can still peek or meddle.
- **Room limits:** 12 players, 30 rounds and 20 stored history entries. Room creation is rate-limited only in the browser, because the database rules can't count rooms.

**Google Sheets**

- Published CSV is public and can lag behind your edits by a few minutes.
- It's suitable only for public game content, never for player data, room state or secrets.

**Cloudinary (free plan)**

- **Credits:** 25 credits on a rolling 30-day window at the time of writing. One credit is roughly 1,000 transformations, 1 GB of storage or 1 GB of bandwidth.
- When credits run out, uploads are paused and emoji avatars continue.
- **Photo URLs are public:** anyone who has a photo's link can open it until it's deleted.
- **Deletion isn't instant:** it can fail or be delayed and is retried. Cloudinary may keep backups or CDN-cached copies under its own policies.

**Google Apps Script**

- **Daily quotas** (consumer accounts, at the time of writing): 20,000 URL fetches per day, 90 minutes of trigger runtime per day and 6 minutes per execution.
- Cleanup runs every 6 hours, so it isn't instantaneous.
- The web app is a public URL. It acts only after Firebase confirms the request comes from the host of an ended room.

**Photo deletion is a target, not a guarantee.**

- Playroom asks for deletion as soon as a room ends, retries failures, and sweeps abandoned rooms with a **24-hour target**.
- It can't guarantee every copy disappears instantly or permanently.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Still in Demo Mode after configuring | A `config.js` value still starts with `YOUR_`, or the old file is cached. Hard-refresh (Ctrl + F5). |
| Blank page, or "Failed to load module script" | You opened `index.html` from your computer. Use GitHub Pages or Live Server. If online, check that every file uploaded (browser console: F12). |
| "Anonymous sign-in is not enabled" | Firebase → Authentication → Sign-in method → Anonymous → Enable. |
| "The server refused that action" when creating or joining | Publish `database.rules.json` again. Check that `databaseURL` is the exact URL from the Data tab. |
| Can't join: "room expired" | Rooms expire after 24 hours without activity. Create a new one. |
| Games use sample content instead of your sheet | The tab isn't published, or the link isn't the **CSV** format. Opening the link should show CSV text. |
| Photo upload: "Upload preset not found" or 401 | Check the preset name in `config.js` and that it's **Unsigned**. |
| Photo uploads, but joining then fails | The preset changed the public ID: a folder prefix, unique filename or use-filename setting. Fix the preset as in [Step 4](#step-4--cloudinary-optional-photos). |
| "Photo cleanup isn't configured" | Add the Apps Script `/exec` URL to `config.js`. |
| Cleanup: "Firebase did not authorise this cleanup" | Republish the current `database.rules.json`. Only the host can end a room and request cleanup. |
| No QR code in the lobby | The invite link is longer than the built-in generator supports (134 characters). Share the link instead. |
| Host hand-over feels slow | Firebase can take a minute or two to notice a phone that lost signal. A cleanly closed tab is noticed faster. |

---

## Customising

- **Limits:** change them in `config.js → limits`. If you change `maxPlayers` or `maxRounds`, update the matching numbers in `database.rules.json` too: `maxPlayers`, `totalRounds`, `round` and `total`.
- **Colours and themes:** the CSS variables at the top of `css/style.css` control both themes. Each game's accent colour is set in its `games/*.js` file.
- **Adding a game:**
  1. Create `games/your-game.js` following the contract documented at the top of `js/games.js`.
  2. Import it and add it to `GAMES` in `js/games.js`.
  3. For a new content tab, add it to `SHEETS` in `js/data.js`, add a CSV in `sheets-template/` and add a key in `config.js → sheets`.

Have fun, be kind, and may the chaos be with you. 🎉
