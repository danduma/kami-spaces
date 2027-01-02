# Kami Apps

The app market of [Kami](https://github.com/kamiagent/kami): mini apps that install on your own Kami with one tap, under
**Apps → App market**. Each one is a [kamiapp](https://github.com/kamiagent/kamiapp), in a signed
[package](https://github.com/kamiagent/kamiapp/blob/main/PACKAGE.md), and the market is a
[store](https://github.com/kamiagent/kamiapp/blob/main/STORE.md): one file with a list of packages. Anybody can make another one.

**Made an app?** [Send it in](CONTRIBUTING.md#send-in-your-app). It stays yours, and only you can update it.

Based on [Go Bot Spaces](https://github.com/xyc999-ai/go-bot-spaces) (MIT), adapted for Kami.

## Repository

- `apps/<id>/`: the source of the apps that are made here, each with its `miniapp.json` and `icon.svg`.
- `publish.json`: what the market says about them in several languages, their pictures, and how they are built.
- `listings/<id>/`: apps of other people. Here is only the address of the package and its checksum.
- `scripts/`: packing, reviewing and publishing. `miniapp.mjs` is the tool of the
  [specification](https://github.com/kamiagent/kamiapp/blob/main/tools/miniapp.mjs), unchanged.

With Node.js 22.12 or later, `npm test` runs the checks, and `node scripts/pack.mjs money-desk` makes
`.output/money-desk-<version>.miniapp`, which **Apps → App market → Install from a file** takes.

## Apps

| Source | 中文名 | English name |
| --- | --- | --- |
| `apps/growing-city` | 生长之城 | Growing City |
| `apps/portal` | 传送门 | Portal |
| `apps/money-desk` | 记账工作台 | Money Desk |
| `apps/habit-tracker` | 习惯打卡 | Habit Tracker |
| `apps/travel-journal` | 旅行手帐 | Travel Journal |
| `apps/my-travel-globe` (not in the market yet) | 我的旅行地球仪 | My Travel Globe |

All applications are ordinary Vite source projects. `npm run check` runs each project's
locked dependency install, optional tests and build, then packages its complete
`dist` with the editable source. Models, WASM, images, fonts and audio are packaged like
other application files. Dependency versions are pinned in each `package-lock.json`.

All of them are made for Kami Apps and run only inside Kami: they use its title bar,
back gesture, language, safe areas and, where they have dialogs, its confirmations.
The four that keep something use its private records, so a change made on another
device or by Kami appears at once. Money Desk tracks manual CNY entries; Habit Tracker
provides check-ins and calendar backfill; Travel Journal keeps itineraries, photo
memories and packing; My Travel Globe shows the places and stays of a lifetime on a
globe. Money Desk and Habit Tracker also appear as a widget in the chat. Money Desk,
Habit Tracker and My Travel Globe follow the light or dark theme.
Fresh installations do not include the sample data used in market screenshots.

See each project's `SOURCE.md` and `LICENSE` for provenance and third-party terms.
The repository license does not relicense third-party projects or media.

## Publish

From a maintainer's computer, on a committed and pushed `main`, with `gh` signed in:

```bash
npm test
MARKET_KEY=<file with the market's key> node scripts/publish.mjs
```

`--dry-run` makes all files in `.output/release` and publishes nothing. There is no hosted CI, and pushing publishes nothing.

- An app of `apps/` is built and signed when its `version` in `miniapp.json` is new. With the same version the very same file
  is published again, so nobody gets an update that is none. If its source changed since, publishing stops: raise the version.
- An app of `listings/` is fetched from its maker, and has to be the file that was reviewed. Its maker's signature stays on it.
- An app never changes its key. Publishing stops if it would, since those who have the app would get no more updates.

Every publication is one Release, `apps-<commit>`, with all packages, icons and pictures, and `store.json`, which names them.
It is a draft until every file is there, and an interrupted one goes on where it stopped. The market is always at
`releases/latest/download/store.json`. `catalog.json` beside it is the list in the format before packages were signed. It no longer
changes, and is there for a Kami that was not updated yet.

Do not put personal data, uploads, account IDs, tokens, caches or private configuration into an app. What somebody keeps in
an app stays on their own Kami.
