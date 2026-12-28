# 记账工作台 / Money Desk

手动记录收入与支出，筛选月度明细，查看分类占比和每日收支。

Manually track income and expenses, browse monthly records and see category and daily reports.

## 功能 / Features

- 收入 / 支出新增、编辑、删除，整数分保存金额，统一使用人民币 CNY；切换语言不换币种。
- 月份选择、关键词搜索、收入 / 支出与分类筛选。
- 本月收入、支出、结余，分类占比与每日收支图。无银行连接、自动识别或投资建议。

Manual income/expense CRUD in CNY, month/category/type/search filters, monthly totals,
category breakdown and daily charts. No bank connections or external financial services.

界面默认使用 Kami 的语言；右上角的 `EN` / `中文` 按钮可切换整套界面，选择随数据保存。
用户自己输入的名称、备注和文字保持原样，不做自动翻译。

The app starts in Kami's language. The top-right button switches between Simplified Chinese and English.
Navigation, forms, feedback, summaries, dates and number formatting switch together.
Your own text is preserved as entered. The language preference survives reload.

## 本地开发 / Development

```sh
npm ci
npm run dev -- --port 4180
npm test
npm run build
```

Vite builds a complete static `dist/` using relative asset URLs. React, icons,
fonts and app-owned media are bundled. No external business API or account is needed.
CI uses the same locked install and build as local development.

## 保存 / Persistence

The app uses `window.kami.records`: one record in `records` for each entry.
The language is in `settings/main`. Only fields that changed are written, and the app
watches its records, so changes from other devices and from Kami appear by themselves.
Writes are debounced and serialized. A failed save keeps the working state and shows
Retry; a failed first read never writes anything. An incomplete record is not shown and
stays as it is.

In a chat the app is a widget with the month's totals and a form for a new entry, which
Kami can fill in with `kind`, `amount`, `category`, `note` and `date`.

The app runs only inside Kami; opened elsewhere it says so. A new installation starts
empty; screenshot fixtures and personal content are not bundled.

The app does not use Agents, conversations, plugins or other apps. Records and uploads
are all it needs from the Host.

See [DESIGN.md](DESIGN.md) and [SOURCE.md](SOURCE.md).
