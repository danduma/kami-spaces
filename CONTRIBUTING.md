# Contributing

Start from `main` on a topic branch. Use `feat(apps): ...`, `fix(apps): ...`
or `docs: ...` commit and PR titles. Keep unrelated changes separate.

Add an ordinary static browser application under `apps/<public-id>/`. Add its
English and Chinese display metadata, build command, output directory and real
screenshots to `publish.json`. IDs are stable lowercase words separated by hyphens.

An app with `"publish": false` in `publish.json` is built and checked by `npm run check` and stays
out of the market. Remove the line once it has passed its security audit.

Apps do not have market categories. The optional `icon` field selects a
monochrome list icon: `wallet`, `calendar`, `map`, `gamepad`, `layers` or `book`.
Missing or unknown names use `layers`. Screenshots remain available for the
Web/Desktop market; the mobile market uses a text list without screenshots.

## Made for Kami Apps

Kami's [guide to its app platform](https://github.com/kamiagent/kami/blob/main/internal/host/skills/app-builder/references/platform.md)
describes the SDK. `npm test` checks the points marked with *.

- `kami.json`* beside `package.json` with `icon`, `accent` and `titleBar`, and `widget`
  if the app is useful inside a chat. Leave out `name`, so the market's title in the
  owner's language stays.
- Give the title bar its title with `kami.ui.setTitle`*, close dialogs and panels with
  `kami.ui.onBack`, and ask with `kami.ui.confirm` before something is deleted.
- Keep data in `kami.records`, one record for each thing, and watch it. Never use browser
  storage for it. Describe the records in the project's README or `SOURCE.md`, since Kami
  reads and writes them too.
- Start in `kami.environment.language`, and respect `reducedMotion`.
- Use `--kami-safe-top` and the other three* rather than `env(safe-area-inset-top)`.
  Follow `html[data-kami-theme]`, unless one fixed look belongs to the app.
- No native `<select>`*. `src/kami.jsx` of Money Desk has a list, `Choice`, to copy.

The output must contain `index.html` and all code/media it needs, use relative
asset URLs, and fit the Host's 512 MiB / 4096-file application limits. Keep source
editable using normal tools. Use the app SDK for private records and uploads.
Build for phones first, test touch/keyboard interactions, and preview/check the
application using tools appropriate to the project. Screenshots show the actual
application. Preserve third-party licenses and attribution where applicable.

Run `npm test` and `node scripts/pack.mjs <id>` before submitting. `npm run check` builds all
registered applications, but publishing is a separate maintainer action. A single-project publication reuses
the other packages from the previous complete Release; all packages, assets.zip
and the current catalog are published in one Release. Do not
commit build output, generated catalogs by hand, credentials or demo recordings.
