import { CONFIG, cloneDefaultSchedule } from "./config.js";
import { state } from "./state.js";
import { esc, normalize, pad } from "./utils.js";
import { fetchScheduleTable } from "./sheets.js";

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function parseTimeToMin(val) {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") {
    if (val >= 0 && val < 1) return Math.round(val * 24 * 60);
    if (val >= 0 && val <= 24) return Math.round(val * 60);
  }
  const s = String(val).trim();
  const m = s.match(/^(\d{1,2})(?::(\d{1,2}))?(?:\s*(?:hs|hrs|h))?$/i);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] || 0);
  if (h < 0 || h > 24 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function parseRangesText(txt) {
  const s = normalize(txt);
  if (!s || /cerrad|no abre|no atend|franco|descanso/.test(s)) return [];
  const ranges = [];
  const re =
    /(\d{1,2}(?::\d{2})?)\s*(?:hs|hrs|h)?\s*(?:a|-|–|hasta)\s*(\d{1,2}(?::\d{2})?)\s*(?:hs|hrs|h)?/gi;
  let match;
  while ((match = re.exec(String(txt))) !== null) {
    const a = parseTimeToMin(match[1]);
    const b = parseTimeToMin(match[2]);
    if (a !== null && b !== null && b > a) ranges.push([a, b]);
  }
  return ranges;
}

function matchDaysFromText(txt) {
  const s = normalize(txt);
  if (!s) return [];
  if (/todos|lunes a domingo/.test(s)) return [0, 1, 2, 3, 4, 5, 6];
  if (/lunes a viernes/.test(s)) return [1, 2, 3, 4, 5];
  if (/lunes a sabado/.test(s)) return [1, 2, 3, 4, 5, 6];
  if (/fin de semana/.test(s)) return [6, 0];
  const map = [
    [0, /dom/],
    [1, /lun/],
    [2, /mar/],
    [3, /mie/],
    [4, /jue/],
    [5, /vie/],
    [6, /sab/],
  ];
  return map.filter(([, rx]) => rx.test(s)).map(([d]) => d);
}

function fmtMin(m) {
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

function formatRanges(ranges, sep = " a ") {
  return ranges.map(([a, b]) => `${fmtMin(a)}${sep}${fmtMin(b)} h`).join(" y ");
}

function nowInStore() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CONFIG.timezone,
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).formatToParts(new Date());
  const get = type => parts.find(p => p.type === type)?.value;
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  const hour = Number(get("hour")) % 24;
  return { day, minutes: hour * 60 + Number(get("minute")) };
}

function getOpenStatus() {
  const { day, minutes } = nowInStore();
  for (const [a, b] of state.schedule[day] || []) {
    if (minutes >= a && minutes < b) {
      return { open: true, text: `Abierto · cierra ${fmtMin(b)} h` };
    }
  }
  for (let i = 0; i < 8; i++) {
    const d = (day + i) % 7;
    for (const [a] of state.schedule[d] || []) {
      if (i === 0 && a <= minutes) continue;
      const when = i === 0 ? "hoy" : i === 1 ? "mañana" : CONFIG.dayNames[d].toLowerCase();
      return { open: false, text: `Cerrado · abre ${when} ${fmtMin(a)} h` };
    }
  }
  return { open: false, text: "Cerrado" };
}

function buildScheduleSummary() {
  const first = JSON.stringify(state.schedule[DAY_ORDER[0]]);
  const allSame = DAY_ORDER.every(d => JSON.stringify(state.schedule[d]) === first);
  if (allSame && state.schedule[DAY_ORDER[0]].length) {
    return {
      label: "Todos los días",
      text: formatRanges(state.schedule[DAY_ORDER[0]], " — "),
      compactText: formatRanges(state.schedule[DAY_ORDER[0]], " a "),
      allSame: true,
    };
  }
  const { day } = nowInStore();
  const todayRanges = state.schedule[day] || [];
  return {
    label: `Hoy (${CONFIG.dayNames[day]})`,
    text: todayRanges.length ? formatRanges(todayRanges, " — ") : "Cerrado hoy",
    compactText: todayRanges.length ? formatRanges(todayRanges, " a ") : "Cerrado hoy",
    allSame: false,
  };
}

export function applySheetSchedule(newSched) {
  if (!newSched) return;
  const hash = JSON.stringify(newSched);
  if (hash === state.lastScheduleHash) return;
  state.lastScheduleHash = hash;
  state.schedule = newSched;
  renderSchedule();
}

export function applyInlineSchedule(lines) {
  if (state.hasDedicatedHoursTab || !lines.length) return;
  const parts = lines
    .flatMap(l => String(l).split(/[\n;|]+/))
    .map(s => s.trim())
    .filter(Boolean);
  if (!parts.length) return;

  const nextSched = cloneDefaultSchedule();
  let changed = false;

  parts.forEach(part => {
    const days = matchDaysFromText(part);
    const isClosed = /cerrad|no abre|no atend|franco|descanso/.test(normalize(part));
    const ranges = isClosed ? [] : parseRangesText(part);
    if (!isClosed && !ranges.length) return;
    const targets = days.length ? days : [0, 1, 2, 3, 4, 5, 6];
    targets.forEach(d => {
      nextSched[d] = ranges;
    });
    changed = true;
  });

  if (changed) applySheetSchedule(nextSched);
}

export async function loadScheduleFromSheet() {
  const parsed = await fetchScheduleTable();
  if (!parsed) return;

  const { rows, cols, cellVal, cellFmt } = parsed;
  const nextSched = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  let foundAny = false;

  for (const row of rows) {
    const days = matchDaysFromText(cellFmt(row, cols.dia));
    if (!days.length) continue;
    foundAny = true;

    const estado = normalize(cellFmt(row, cols.estado));
    let ranges = [];

    if (!/cerrad|^no$|false|inactiv/.test(estado)) {
      if (cols.horario >= 0) ranges = parseRangesText(cellFmt(row, cols.horario));
      if (!ranges.length && cols.desde >= 0 && cols.hasta >= 0) {
        const a1 = parseTimeToMin(cellVal(row, cols.desde)) ?? parseTimeToMin(cellFmt(row, cols.desde));
        const b1 = parseTimeToMin(cellVal(row, cols.hasta)) ?? parseTimeToMin(cellFmt(row, cols.hasta));
        if (a1 !== null && b1 !== null && b1 > a1) ranges.push([a1, b1]);

        if (cols.desde2 >= 0 && cols.hasta2 >= 0) {
          const a2 = parseTimeToMin(cellVal(row, cols.desde2)) ?? parseTimeToMin(cellFmt(row, cols.desde2));
          const b2 = parseTimeToMin(cellVal(row, cols.hasta2)) ?? parseTimeToMin(cellFmt(row, cols.hasta2));
          if (a2 !== null && b2 !== null && b2 > a2) ranges.push([a2, b2]);
        }
      }
    }

    days.forEach(d => {
      nextSched[d] = ranges;
    });
  }

  if (foundAny) {
    state.hasDedicatedHoursTab = true;
    applySheetSchedule(nextSched);
  }
}

export function renderSchedule() {
  const today = nowInStore().day;
  const html = DAY_ORDER.map(d => {
    const ranges = state.schedule[d] || [];
    const txt = ranges.length
      ? esc(formatRanges(ranges, " a "))
      : '<span style="color:var(--danger);font-weight:600">Cerrado</span>';
    return `<div class="hours-row ${d === today ? "today" : ""}">
      <span>${CONFIG.dayNames[d]}${d === today ? " (Hoy)" : ""}</span>
      <span>${txt}</span>
    </div>`;
  }).join("");

  ["hoursListModal", "hoursListDrawer"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  });

  const summary = buildScheduleSummary();
  const topHours = document.getElementById("topHoursText");
  if (topHours) topHours.textContent = `${summary.label} · ${summary.compactText}`;

  const visitDays = document.getElementById("visitDaysLabel");
  const visitHours = document.getElementById("visitHoursBig");
  if (visitDays) visitDays.textContent = summary.label;
  if (visitHours) visitHours.textContent = summary.text;

  const hasMorning = DAY_ORDER.some(d => (state.schedule[d] || []).some(([a]) => a < 720));
  const morningNote = document.getElementById("morningClosedNote");
  if (morningNote) morningNote.classList.toggle("d-none", hasMorning);

  const detailHours = document.getElementById("detailHoursText");
  if (detailHours) {
    detailHours.textContent = summary.allSame
      ? `Todos los días · ${summary.compactText}`
      : `${summary.label}: ${summary.compactText}`;
  }

  updateOpenStatus();
}

export function updateOpenStatus() {
  const s = getOpenStatus();
  ["Top", "Modal", "Drawer"].forEach(k => {
    const dot = document.getElementById(`statusDot${k}`);
    const txt = document.getElementById(`statusText${k}`);
    if (dot) dot.className = `status-dot ${s.open ? "status-open" : "status-closed"}`;
    if (txt) txt.textContent = s.text;
  });
}
