# 习惯打卡 / Habit Tracker

为习惯安排重复日期，完成每日打卡，在日历中补签，查看连续天数和完成率。

Build a simple routine with recurring habits, daily check-ins, calendar backfill and completion statistics.

## 功能 / Features

- 选择模板或新建习惯，自定义名称、图标、时间、开始日期及重复星期。
- 每日打卡、撤销、过去日期补签；未来日期不可提前完成。
- 月历、近 7 天完成率、当前连续完成天数；休息日不打断连续计数。
- 时间仅排序，不发送系统通知。编辑重复日会按当前安排重新计算统计。

Create/edit/delete habits, customize weekdays and optional times, check in, undo and
backfill, browse a calendar and track scheduled completion rates and streaks.
No notifications, device permissions or Agent scheduling.

界面默认使用 Kami 的语言；右上角的 `EN` / `中文` 按钮可切换整套界面，选择随数据保存。
用户自己输入的名称、备注和文字保持原样，不做自动翻译。

The app starts in Kami's language. The top-right button switches between Simplified Chinese and English.
Navigation, forms, feedback, summaries, dates and number formatting switch together.
Your own text is preserved as entered. The language preference survives reload.

## 本地开发 / Development

```sh
npm ci
npm run dev -- --port 4181
npm test
npm run build
```

Vite builds a complete static `dist/` using relative asset URLs. React, icons,
fonts and app-owned media are bundled. No external business API or account is needed.
CI uses the same locked install and build as local development.

## 保存 / Persistence

The app uses `window.kami.records`: one record in `habits` for each habit, with a field `checks:<date>` for each day done.
The language is in `settings/main`. Only fields that changed are written, and the app
watches its records, so changes from other devices and from Kami appear by themselves.
Writes are debounced and serialized. A failed save keeps the working state and shows
Retry; a failed first read never writes anything. An incomplete record is not shown and
stays as it is.

In a chat the app is a widget with today's habits to check off.

The app runs only inside Kami; opened elsewhere it says so. A new installation starts
empty; screenshot fixtures and personal content are not bundled.

The app does not use Agents, conversations, plugins or other apps. Records and uploads
are all it needs from the Host.

See [DESIGN.md](DESIGN.md) and [SOURCE.md](SOURCE.md).
