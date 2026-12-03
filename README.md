# 🎉 Playroom

**Your friends. Your chaos. Your game.**

Free multiplayer party games in the browser. One friend creates a room, everyone joins with a code, link or QR code, and the group plays together in real time on phones or laptops.

**Games:** Who's More Likely To?, Wheel of Bad Decisions, Daily Brain Battle: Movie Edition, Truth or Dare, Guess the Friend, Roast or Compliment, This or That, Impostor: Word Edition.

## How it's built

Plain HTML, CSS and JavaScript. No build step and no server.

| Part | Service | Plan |
|---|---|---|
| Website | GitHub Pages | Free |
| Rooms, votes, scores | Firebase Realtime Database + Anonymous Auth | Spark (no cost) |
| Game content | Google Sheets, published as CSV | Free |
| Optional photos | Cloudinary | Free plan |
| Photo cleanup | Google Apps Script | Free quotas |

Never add billing details, never upgrade Firebase to Blaze, and never enable Firebase Storage.

## Project structure

```text
Playroom/
├── index.html              App shell
├── database.rules.json     Firebase security rules (paste into the console)
├── css/                    style.css, games.css, animations.css, responsive.css
├── js/
│   ├── config.js           All settings: Firebase, sheet links, Cloudinary, limits
│   ├── app.js              Pages, create/join, lobby
│   ├── games.js            Shared game engine
│   ├── room.js             Rooms, presence, host hand-over, ending a room
│   ├── data.js             Loads game content from the sheet
│   └── …                   auth, database, firebase, navigation, player, qr, storage, ui, utils
├── games/                  One file per game
└── apps-script/            Photo cleanup service (Code.gs, appsscript.json, README.md)
```

## Everyday tasks

### Edit game content

Edit the Google Sheet. Changes appear on the site within a few minutes; players who already have a game open see them after a reload.

- **Add:** new row with a unique ID (e.g. `MLT043`) and Active set to `TRUE`.
- **Disable without deleting:** set Active to `FALSE`.
- **New category:** type a new name in the Category column. It shows up in the lobby automatically.
- **Keep the header row exactly as it is.** Column order can change, but names can't.
- `Aliases` and `Accepted Answers` separate answers with `|`. `{player}` becomes a player's name. `Intensity` is 1 to 3. Higher `Weight` lands more often on the wheel.
- Movie tabs should share the same category names (Bollywood, Hollywood, South Indian, Animated).
- The sheet is public, so only put game content in it.

### Publish code changes

1. Edit files locally (in a GitHub Desktop clone of this repo).
2. In GitHub Desktop: **Commit to main**, then **Push origin**.
3. Wait a minute and hard-refresh the site (Ctrl + F5).

### Change settings

Everything lives in `js/config.js`. The Firebase web config there is not a secret; security comes from `database.rules.json`. **Never** put the Cloudinary API secret in this repo: it belongs only in Apps Script Script Properties. If you raise `maxPlayers` or `maxRounds`, update the matching numbers in `database.rules.json` and publish the rules again.

### Photo cleanup

See `apps-script/README.md`. Run `showLog` in the Apps Script editor to see recent cleanups and the retry queue.

## Limitations

- Free-tier limits are set by each provider and can change. Firebase Spark allows 100 simultaneous connections; when limits are reached, the affected feature pauses until it resets.
- Games run on the host's device, so they are not cheat-proof.
- Photo deletion is requested when a room ends and retried automatically, with a 24-hour target for abandoned rooms. It is not guaranteed to be instant.
- Anonymous player IDs reset if a player clears their browser data.

## Troubleshooting

| Problem | Fix |
|---|---|
| Blank page | Don't open `index.html` from disk. Use the GitHub Pages address. |
| "The server refused that action" | Publish `database.rules.json` again in the Firebase console. |
| A game says its content couldn't load | Check that tab's CSV link opens in a browser and shows CSV text. |
| Photo upload fails | Check the Cloudinary upload preset (Unsigned, no folder prefix, no filename options). |
| No QR code in the lobby | The invite link is too long for the built-in generator. Share the link instead. |

## Credits

Game card photos come from Unsplash and are free to use under the Unsplash License.
