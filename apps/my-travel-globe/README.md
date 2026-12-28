# 我的旅行地球仪 / My Travel Globe

在地球仪上查看去过的地方和每次停留。

See where you have been, and when, on a globe. Move through time, look up a place, and
add or correct stays by hand, or ask Kami to reconstruct them from what you allow it to read.

```sh
npm ci
npm test
npm run build
```

Everything is bundled in `dist/`; no map service or account is needed. The app runs only
inside Kami and keeps its history in Kami's private records. A new installation is empty.

See [SOURCE.md](SOURCE.md) for the records, for how Kami can help with them, and for the
sources of the geography.
