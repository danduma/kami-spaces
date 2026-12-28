# 旅行手帐 / Travel Journal

把多个旅程、每日行程、照片手帐与行李清单收进自己的旅行笔记。

Keep trips, day-by-day plans, photo memories and a packing checklist in your own travel notebook.

## 功能 / Features

- 新建、搜索、筛选、编辑、删除多个旅程，左右滑动浏览卡片；预置封面随应用打包，可换自己的照片。
- 纯图标底部导航仅保留旅程、手帐。手帐支持直接阅读、写入、编辑、删除、全文搜索和按旅程筛选。
- 新建手帐时选择所属旅程；旅程内复用同一份记录，行李清单留在具体旅程中。
- 每日安排的新增、编辑、删除、上下排序，记录时间、地点和备注。
- 文字与多照片手帐、编辑与删除；日期修改移除范围外内容前会确认。
- 行李清单新增、勾选与移除。每个旅程最多 366 天。
- 无机酒预订、地图服务、位置权限或外部账号。

Swipeable trips and two icon-only destinations: Trips and Journal. Read, write,
edit, delete, search and filter memories directly in Journal. New memories belong
to a selected trip; the trip view uses the same records. Per-day plans and packing
checklists remain inside each trip. Bundled cover presets work offline. Runtime uploads stay private.
No booking providers, mapping services, location permissions or external accounts.

界面默认使用 Kami 的语言；右上角的 `EN` / `中文` 按钮可切换整套界面，选择随数据保存。
用户自己输入的名称、备注和文字保持原样，不做自动翻译。

The app starts in Kami's language. The top-right button switches between Simplified Chinese and English.
Navigation, forms, feedback, summaries, dates and number formatting switch together.
Your own text is preserved as entered. The language preference survives reload.

## 本地开发 / Development

```sh
npm ci
npm run dev -- --port 4182
npm test
npm run build
```

Vite builds a complete static `dist/` using relative asset URLs. React, icons,
fonts and app-owned media are bundled. No external business API or account is needed.
CI uses the same locked install and build as local development.

## 保存 / Persistence

The app uses `window.kami.records`: one record in `trips` for each trip, with fields `activities:<id>`, `entries:<id>` and
`packing:<id>` for what belongs to it, and `:order` after each for its place.
The language is in `settings/main`. Only fields that changed are written, and the app
watches its records, so changes from other devices and from Kami appear by themselves.
Writes are debounced and serialized. A failed save keeps the working state and shows
Retry; a failed first read never writes anything. An incomplete record is not shown and
stays as it is.

Photos are chosen and stored through Kami. The app keeps its dark look in both themes.

The app runs only inside Kami; opened elsewhere it says so. A new installation starts
empty; screenshot fixtures and personal content are not bundled.

The app does not use Agents, conversations, plugins or other apps. Records and uploads
are all it needs from the Host.

See [DESIGN.md](DESIGN.md) and [SOURCE.md](SOURCE.md).
