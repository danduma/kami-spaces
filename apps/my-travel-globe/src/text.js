// The app is written in English. `t` gives the text in Kami's language.
import { language } from "./kami.jsx";
export const lang = language();
const chinese = {
  "My Travel Globe": "我的旅行地球仪",
  "Travel globe": "旅行地球仪",
  Unknown: "未知",
  Visited: "去过",
  Inferred: "推断",
  Booked: "已预订",
  Uncertain: "不确定",
  Transit: "中转",
  Cancelled: "已取消",
  Upcoming: "即将出发",
  All: "全部",
  Counted: "计入统计",
  "All years": "所有年份",
  "Duration unknown": "停留时间未知",
  "No counted time": "没有计入的时间",
  Place: "地点",
  "New place": "新地点",
  City: "城市",
  Country: "国家",
  Latitude: "纬度",
  Longitude: "经度",
  "Start or known visit date": "到达日期或已知到访日期",
  Departure: "离开日期",
  "Leave blank if unknown": "不清楚可以留空",
  Status: "状态",
  Notes: "备注",
  "Saving…": "正在保存…",
  "Save stay": "保存停留",
  "Stay saved": "已保存",
  "Check your arrival and departure dates.": "请检查到达和离开日期。",
  "Enter a city, country and valid coordinates.": "请填写城市、国家和有效的坐标。",
  "Could not save. Your entry is still here, so try again.": "没能保存。填写的内容还在，请再试一次。",
  "Could not read your travel history.": "无法读取旅行记录。",
  "Loading your travel history…": "正在读取旅行记录…",
  Retry: "重试",
  "Add stay": "添加停留",
  "Edit stay": "编辑停留",
  Edit: "编辑",
  "Add another stay": "再添加一次停留",
  Countries: "国家",
  Places: "地点",
  Nights: "晚数",
  Timeline: "时间线",
  "How to add history with Kami": "如何让 Kami 添加记录",
  "Add history with Kami": "让 Kami 添加记录",
  "Search city or country": "搜索城市或国家",
  Filters: "筛选",
  "Start year": "到达年份",
  "Show results": "查看结果",
  "Clear filters": "清除筛选",
  "No matches": "没有匹配的记录",
  "No stays yet": "还没有停留记录",
  "Try a different city, country or filter.": "换一个城市、国家或筛选条件试试。",
  "Add your first stay or ask Kami to help reconstruct your trips.": "添加第一次停留，或请 Kami 帮你整理过去的旅行。",
  "All years · Only visited and inferred time counts": "所有年份 · 只统计“去过”和“推断”的时间",
  " so far": "（至今）",
  "Excluded from time spent": "不计入停留时间",
  "Ask in your Kami chat": "在 Kami 的对话里提出",
  "This app starts empty and cannot read email. If your Kami has access to your mailbox, choose a date range and try this request.":
    "应用一开始是空的，也不能读取邮件。如果你的 Kami 可以访问邮箱，选好日期范围，试试这样说：",
  "Review my travel emails for the past year. Propose stays for My Travel Globe. Check cancellations and duplicates, flag uncertain visits and leave unknown departures blank. Show me the list first. After I confirm, add only the approved stays to this app, preserving my edits and leaving out message details.":
    "查看我过去一年的旅行邮件，为“我的旅行地球仪”整理停留记录。检查取消和重复的行程，标出不确定的到访，不清楚的离开日期留空。先把清单给我看。我确认之后，只把同意的停留加进应用，保留我改过的内容，不要写入邮件细节。",
  "New stays appear here as soon as Kami adds them.": "Kami 添加后，新的停留会立刻出现在这里。",
  "How totals work": "统计方式",
  "Only Visited and Inferred stays count. Coral pins include a counted stay. Gold pins show other places. Nights run until checkout. Days include both dates. Overlaps count once per total. Unknown departures add no time. Totals stop at today in your local time zone.":
    "只统计“去过”和“推断”的停留。珊瑚色图钉表示有计入的停留，金色图钉表示其他地点。晚数算到离开那天，天数包含首尾两天，重叠的日期只算一次。离开日期未知时不计时间。统计截止到你所在时区的今天。",
  "Year filters use arrival dates. Place details show all years. Select a stay to edit it.":
    "年份按到达日期筛选，地点详情显示所有年份。选择一次停留即可编辑。",
  "Natural Earth geography via World Atlas.": "地理数据：Natural Earth（World Atlas）。",
  Close: "关闭",
  "Rotating globe. Drag to explore or use the places list below.": "旋转的地球仪。拖动浏览，或使用下方的地点列表。",
  "Visited or inferred": "去过或推断",
  Other: "其他",
  "Zoom in": "放大",
  "Zoom out": "缩小",
  Recenter: "回到中心",
};
const units = { night: "晚", day: "天", record: "条记录", country: "个国家", place: "个地方" };
const plural = { country: "countries" };
export const t = (english) =>
  lang === "en" ? english : (chinese[english] ?? english);
export const amount = (n, unit) =>
  lang === "en"
    ? `${n} ${n === 1 ? unit : (plural[unit] ?? unit + "s")}`
    : `${n} ${units[unit]}`;
