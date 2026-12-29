# Kami Apps

Based on [Go Bot Spaces](https://github.com/xyc999-ai/go-bot-spaces) (MIT), adapted for Kami.

Public applications for [Kami](https://github.com/kamiagent/kami). Browse the
App Market in your client and install applications onto your own Host. Each
installation becomes an ordinary, editable app with independent private data.

## Repository

- `apps/<id>/`: ordinary application source; authors choose the layout and tools.
- `publish.json`: author-maintained display metadata and build configuration.
- `catalog.json` in each Release: generated complete market directory. The repository copy is the pre-batch bootstrap index.
- `scripts/`: package validation, packaging and publication.

Run `npm test`, then `node scripts/pack.mjs growing-city` to build an installable
ZIP under `.output/`. Python 3 and Node.js 22.12+ are required. Applications can
use the Host's React, Three.js and `@kami/apps` SDK; take those from the
pinned Kami commit in `toolchain.json`. Use the same shared dependency
environment or install the project's declared dependencies normally.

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
`dist` with the editable source. GLB models, WASM decoders, images, fonts and audio
are packaged like other application files; Three.js requires no separate build mode.
Project-specific dependency versions are pinned in each `package-lock.json`.
Source listings in `publish.json` become market entries only after an explicit
successful Release; `catalog.json` remains the published directory.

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

Merge reviewed source changes into `main`, then publish from a
maintainer's computer, on that committed and pushed `main` with `gh` signed in:

```bash
npm test
node scripts/publish.mjs all
```

This repository never uses GitHub Actions or other hosted CI.
`all` (the default) rebuilds every application; a public app ID
rebuilds just that project. Other application ZIPs and screenshots are copied from
the previous publication without running their build tools. If no complete prior
publication exists, publish `all` first. Pushing commits or tags does not
publish anything.

Every publication produces **one** `apps-<source-commit>` Release containing all
application ZIPs, one `assets.zip` and one complete `catalog.json`. The directory
is available at `releases/latest/download/catalog.json`; it is not committed back
to the source branch. A draft becomes public and latest only after every file has
uploaded. Retries resume incomplete drafts without overwriting uploaded assets.
Published attachments are immutable. No manual application version is required;
reused application packages retain their original source identity.

`assets.zip` contains screenshots grouped by public ID, for example
`money-desk/cover.png`. They are not separate Release attachments. The Host downloads
and extracts this bundle on demand into `/tmp/kami/assets/apps/`, outside account
storage. Cache loss causes a redownload. Clients request images through their Host
and Controller, without visiting repository image URLs. Hosts do not update
installed apps by themselves when the catalog changes: the market offers **Update**.

The package has `project/` (source) and `app/` (complete static output containing
`index.html`). These are transport folders only. Host installation places source
under `workspaces/apps/<local UUID>/`, publishes the app through its existing
app engine, and deletes temporary package files. It does not run package code,
install npm dependencies, or require a copy of `dist/` in the source workspace.

Do not ship personal SDK data, uploaded content, account IDs, tokens, caches,
`node_modules`, or private configuration. Application-owned media and defaults
may be bundled. Runtime data and uploads use the ordinary app SDK and remain
private to each account. Public IDs such as `growing-city` identify catalog
entries; local UUIDs identify independent installed instances.

Installed items show **Installed**, or **Update** once the catalog has another package;
open them from the regular list of apps. An update keeps the records and uploads.

See [CONTRIBUTING.md](CONTRIBUTING.md) for adding applications.
