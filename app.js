"use strict";
/* To Do List — samostatná PWA. Veškerá data zůstávají pouze
   v localStorage tohoto prohlížeče/telefonu. Žádný server. */

const STORAGE_KEY = "to-do-list-pwa-v1";
const PRESET_COLORS = ["#e07a3f", "#d94f4f", "#e8a13a", "#7fb069", "#3d9970", "#2a7fbe", "#6c5ce7", "#c65d9e", "#8a6f63", "#546e7a"];
const DEFAULT_SETTINGS = { theme: "warm", accent: "#e07a3f", background: null, readable: false, font: "system", fontSamples: null, textColor: null, cardColor: null, customThemes: [], activeCustomThemeId: null };
const MONTHS_CS = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];
const DAYS_CS = ["po", "út", "st", "čt", "pá", "so", "ne"];

let state = loadState();
let view = "list"; // "list" | "calendar" | "remaining"
let calCursor = startOfMonth(new Date());
let calSelectedDay = dayKey(new Date());
let flashTaskId = null;
let addPriority = false;
let addDueOpen = false;
let suppressListClickUntil = 0;

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.lists) && Array.isArray(parsed.tasks)) {
        parsed.settings = Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {});
        parsed.tasks = normalizeTasks(parsed.tasks);
        return parsed;
      }
    }
  } catch (e) { /* poškozená data -> začít znovu */ }
  return { lists: [], tasks: [], settings: Object.assign({}, DEFAULT_SETTINGS), activeListId: null };
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch (e) { toast("Nepodařilo se uložit – úložiště telefonu je plné."); }
}
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function listById(id) { return state.lists.find((l) => l.id === id) || null; }
function taskGroupId(task) { return task.groupId || task.id; }
function normalizeTasks(tasks) {
  const out = [];
  tasks.forEach((t) => {
    t.groupId = t.groupId || t.id;
    const ids = Array.isArray(t.listIds) && t.listIds.length ? t.listIds : (t.listId ? [t.listId] : []);
    delete t.listIds;
    if (!ids.length) { out.push(t); return; }
    ids.forEach((lid, i) => {
      if (i === 0) { t.listId = lid; out.push(t); }
      else out.push(Object.assign({}, t, { id: uid(), listId: lid }));
    });
  });
  return out;
}
function taskById(id) { return state.tasks.find((t) => t.id === id) || null; }
function activeList() { return listById(state.activeListId) || state.lists[0] || null; }
function remainingTasks() { return state.tasks.filter((t) => !t.done); }
function pluralUkoly(n) {
  if (n === 1) return "úkol";
  if (n >= 2 && n <= 4) return "úkoly";
  return "úkolů";
}
function remainingLabel() {
  const n = remainingTasks().length;
  if (n === 0) return "Vše hotovo";
  return "Zbývá " + n + " " + pluralUkoly(n);
}

/* ---------- Datum a čas ---------- */
function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function dayKey(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function dueDate(task) { return task.due ? new Date(task.due) : null; }
function isOverdue(task) {
  const d = dueDate(task);
  return !!d && !task.done && d.getTime() < Date.now();
}
function fmtTime(d) { return d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0"); }
function dueLabel(task) {
  const d = dueDate(task);
  if (!d) return "";
  const today = dayKey(new Date());
  const tomorrow = dayKey(new Date(Date.now() + 86400000));
  const yesterday = dayKey(new Date(Date.now() - 86400000));
  const k = dayKey(d);
  let day;
  if (k === today) day = "Dnes";
  else if (k === tomorrow) day = "Zítra";
  else if (k === yesterday) day = "Včera";
  else {
    const dow = DAYS_CS[(d.getDay() + 6) % 7];
    day = dow + " " + d.getDate() + ". " + (d.getMonth() + 1) + ".";
    if (d.getFullYear() !== new Date().getFullYear()) day += " " + d.getFullYear();
  }
  return day + " " + fmtTime(d);
}
function toLocalInputValue(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
}

/* ---------- Barvy ---------- */
function hexToHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return { h: 24, s: 70, l: 55 };
  const n = parseInt(m[1], 16);
  let r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return { h: h, s: s * 100, l: l * 100 };
}
function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x) => Math.round(255 * x).toString(16).padStart(2, "0");
  return "#" + to(f(0)) + to(f(8)) + to(f(4));
}

/* Výběr barvy: přednastavené barvy + barevné kolečko + jas + paleta zařízení.
   Vrací objekt s getColor(). */
function buildColorPicker(container, initialColor) {
  let hsl = hexToHsl(initialColor);
  let color = initialColor;
  container.innerHTML =
    '<div class="preset-row">' +
    PRESET_COLORS.map((c) => '<button type="button" class="preset" data-color="' + c + '" style="background:' + c + '" aria-label="Barva ' + c + '"></button>').join("") +
    "</div>" +
    '<div class="wheel-wrap">' +
      '<canvas class="wheel" width="176" height="176" aria-label="Barevné kolečko"></canvas>' +
      '<div class="wheel-side">' +
        "<label>Jas</label>" +
        '<input type="range" class="brightness" min="18" max="82" step="1">' +
        '<div class="color-preview"><span class="swatch"></span><span class="hex"></span></div>' +
      "</div>" +
    "</div>" +
    '<label class="native-color">Paleta zařízení <input type="color"></label>';

  const canvas = container.querySelector(".wheel");
  const ctx = canvas.getContext ? canvas.getContext("2d") : null;
  if (!ctx) canvas.style.display = "none"; // záloha: přednastavené barvy + paleta zařízení
  const slider = container.querySelector(".brightness");
  const swatch = container.querySelector(".swatch");
  const hexLabel = container.querySelector(".hex");
  const native = container.querySelector('input[type="color"]');
  slider.value = Math.round(hsl.l);

  function drawWheel() {
    if (!ctx) return;
    const size = canvas.width, r = size / 2;
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - r, dy = y - r;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const i = (y * size + x) * 4;
        if (dist > r) { img.data[i + 3] = 0; continue; }
        let hue = Math.atan2(dy, dx) * 180 / Math.PI;
        if (hue < 0) hue += 360;
        const sat = Math.min(100, dist / r * 100);
        const hex = hslToHex(hue, sat, hsl.l);
        const n = parseInt(hex.slice(1), 16);
        img.data[i] = (n >> 16) & 255;
        img.data[i + 1] = (n >> 8) & 255;
        img.data[i + 2] = n & 255;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // značka zvoleného odstínu
    const ang = hsl.h * Math.PI / 180;
    const rad = hsl.s / 100 * r;
    const mx = r + Math.cos(ang) * rad, my = r + Math.sin(ang) * rad;
    ctx.beginPath(); ctx.arc(mx, my, 11, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "#ffffff"; ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(0,0,0,.35)";
    ctx.beginPath(); ctx.arc(mx, my, 12.5, 0, Math.PI * 2); ctx.stroke();
  }
  function refresh() {
    color = hslToHex(hsl.h, hsl.s, hsl.l);
    drawWheel();
    swatch.style.background = color;
    hexLabel.textContent = color.toUpperCase();
    native.value = color;
    container.querySelectorAll(".preset").forEach((b) => {
      b.classList.toggle("selected", b.dataset.color.toLowerCase() === color.toLowerCase());
    });
  }
  function pickFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const scale = canvas.width / rect.width;
    const x = (e.clientX - rect.left) * scale, y = (e.clientY - rect.top) * scale;
    const r = canvas.width / 2;
    const dx = x - r, dy = y - r;
    const dist = Math.min(r, Math.sqrt(dx * dx + dy * dy));
    let hue = Math.atan2(dy, dx) * 180 / Math.PI;
    if (hue < 0) hue += 360;
    hsl.h = hue;
    hsl.s = dist / r * 100;
    refresh();
  }
  let dragging = false;
  canvas.addEventListener("pointerdown", (e) => { dragging = true; canvas.setPointerCapture(e.pointerId); pickFromEvent(e); });
  canvas.addEventListener("pointermove", (e) => { if (dragging) pickFromEvent(e); });
  canvas.addEventListener("pointerup", () => { dragging = false; });
  canvas.addEventListener("pointercancel", () => { dragging = false; });
  slider.addEventListener("input", () => { hsl.l = Number(slider.value); refresh(); });
  native.addEventListener("input", () => { hsl = hexToHsl(native.value); slider.value = Math.round(hsl.l); refresh(); });
  container.querySelectorAll(".preset").forEach((b) => {
    b.addEventListener("click", () => { hsl = hexToHsl(b.dataset.color); slider.value = Math.round(hsl.l); refresh(); });
  });
  refresh();
  return { getColor: () => color };
}

/* ---------- Modaly a toast ---------- */
function openModal(html) {
  const root = document.getElementById("modal-root");
  root.innerHTML = '<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">' + html + "</div></div>";
  const backdrop = root.querySelector(".modal-backdrop");
  backdrop.addEventListener("pointerdown", (e) => { if (e.target === backdrop) closeModal(); });
  return root.querySelector(".modal");
}
function closeModal() { document.getElementById("modal-root").innerHTML = ""; }
let toastTimer = null;
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}
function confirmModal(title, text, confirmLabel, onConfirm, danger) {
  const modal = openModal(
    "<h2>" + esc(title) + "</h2><p class=\"sub\">" + esc(text) + "</p>" +
    '<div class="modal-actions">' +
      '<button type="button" class="ghost-btn" data-act="cancel">Zrušit</button>' +
      '<button type="button" class="' + (danger ? "danger-btn" : "primary-btn") + '" data-act="ok">' + esc(confirmLabel) + "</button>" +
    "</div>"
  );
  modal.querySelector('[data-act="cancel"]').addEventListener("click", closeModal);
  modal.querySelector('[data-act="ok"]').addEventListener("click", () => { closeModal(); onConfirm(); });
}

/* ---------- Vykreslení ---------- */
const FONTS = [
  { id: "system", name: "Systémové", group: "sans", stack: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif' },
  { id: "helvetica", name: "Helvetica", group: "sans", stack: '"Helvetica Neue",Helvetica,Arial,sans-serif' },
  { id: "arial", name: "Arial", group: "sans", stack: 'Arial,"Helvetica Neue",sans-serif' },
  { id: "verdana", name: "Verdana", group: "sans", stack: 'Verdana,Geneva,"DejaVu Sans",sans-serif' },
  { id: "trebuchet", name: "Trebuchet", group: "sans", stack: '"Trebuchet MS","Segoe UI",sans-serif' },
  { id: "georgia", name: "Georgia", group: "serif", stack: 'Georgia,"Times New Roman",serif' },
  { id: "times", name: "Times", group: "serif", stack: '"Times New Roman",Times,serif' },
  { id: "palatino", name: "Palatino", group: "serif", stack: 'Palatino,"Palatino Linotype","Book Antiqua",serif' },
  { id: "baskerville", name: "Baskerville", group: "serif", stack: 'Baskerville,"Baskerville Old Face",Georgia,serif' },
  { id: "didot", name: "Didot", group: "serif", stack: 'Didot,"Bodoni MT","Playfair Display",serif' }
];
const THEME_BG = { warm: "#f7e8d5", light: "#eceef2", dark: "#1e2026", cold: "#d9e9f4", pipboy: "#0a1f0d", stredozem: "#e8d5ae" };
function shadeHex(hex, percent) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const mix = (c) => Math.max(0, Math.min(255, Math.round(c + (percent < 0 ? c : 255 - c) * percent)));
  const r = mix((n >> 16) & 255), g = mix((n >> 8) & 255), b = mix(n & 255);
  return "#" + [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("");
}
function isDarkHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const lum = 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  return lum < 128;
}
function applyAppearance() {
  document.documentElement.dataset.theme = state.settings.theme;
  document.documentElement.dataset.readable = state.settings.readable ? "true" : "false";
  if (state.settings.textColor && state.settings.theme !== "pipboy") document.documentElement.style.setProperty("--text", state.settings.textColor);
  else document.documentElement.style.removeProperty("--text");
  if (state.settings.cardColor && state.settings.theme !== "pipboy") {
    document.documentElement.style.setProperty("--surface", state.settings.cardColor);
    document.documentElement.style.setProperty("--surface2", shadeHex(state.settings.cardColor, isDarkHex(state.settings.cardColor) ? 0.08 : -0.05));
  } else {
    document.documentElement.style.removeProperty("--surface");
    document.documentElement.style.removeProperty("--surface2");
  }
  const font = FONTS.find((f) => f.id === state.settings.font) || FONTS[0];
  if (state.settings.theme === "pipboy") {
    // Pip-Boy má vlastní zelenou a terminálové písmo, uložené volby se nemění
    document.documentElement.style.setProperty("--accent", "#33ff66");
    document.documentElement.style.setProperty("--font-family", '"Courier New",Courier,monospace');
  } else if (state.settings.theme === "stredozem") {
    document.documentElement.style.setProperty("--accent", "#9a6b12");
    document.documentElement.style.setProperty("--font-family", 'Palatino,"Palatino Linotype","Book Antiqua",Georgia,serif');
  } else {
    document.documentElement.style.setProperty("--font-family", font.stack);
  }
  document.documentElement.style.setProperty("--accent", state.settings.accent);
  const meta = document.querySelector('meta[name="theme-color"]');
  const customBg = state.settings.theme === "pipboy" ? null : state.settings.background;
  if (customBg) {
    document.documentElement.style.setProperty("--bg", customBg);
    document.documentElement.style.setProperty("--bg2", shadeHex(customBg, isDarkHex(customBg) ? 0.10 : -0.08));
    if (meta) meta.setAttribute("content", customBg);
  } else {
    document.documentElement.style.removeProperty("--bg");
    document.documentElement.style.removeProperty("--bg2");
    if (meta) meta.setAttribute("content", THEME_BG[state.settings.theme] || "#f7e8d5");
  }
}

function sortedTasks(listId) {
  return state.tasks
    .filter((t) => t.listId === listId)
    .sort((a, b) => (a.order || 0) - (b.order || 0));
}
function groupsFor(listId) {
  const all = sortedTasks(listId);
  return {
    priority: all.filter((t) => !t.done && t.priority),
    normal: all.filter((t) => !t.done && !t.priority),
    done: all.filter((t) => t.done)
  };
}

function starSvg(filled) {
  // šesticípá hvězda kreslená jako tvar, ne znak Davidovy hvězdy
  return '<svg class="star-svg" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12.0,1.5 14.5,7.7 21.1,6.8 17.0,12.0 21.1,17.2 14.5,16.3 12.0,22.5 9.5,16.3 2.9,17.3 7.0,12.0 2.9,6.7 9.5,7.7" fill="' +
    (filled ? "currentColor" : "none") + '" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
}
function taskRowHtml(task, opts) {
  opts = opts || {};
  let chips = "";
  if (task.due) {
    chips += '<span class="chip due' + (isOverdue(task) ? " overdue" : "") + '">📅 ' + esc(dueLabel(task)) + (isOverdue(task) ? " · po termínu" : "") + "</span>";
  }
  if (opts.showList) {
    const list = listById(task.listId);
    if (list) chips += '<span class="chip list-chip"><span class="dot" style="background:' + esc(list.color) + '"></span>' + esc(list.name) + "</span>";
  }
  return (
    '<div class="task' + (task.priority && !task.done ? " priority" : "") + (task.done ? " done" : "") +
      (flashTaskId === task.id ? " flash" : "") + '" data-task-id="' + task.id + '">' +
      (opts.draggable ? '<div class="handle" title="Přetáhnout" aria-label="Přetáhnout úkol">⠿</div>' : "") +
      '<div class="checkbox" aria-hidden="true">' + (task.done ? "✓" : "") + "</div>" +
      '<div class="task-main">' +
        '<div class="task-title">' + esc(task.title) + "</div>" +
        (task.note ? '<div class="task-note">' + esc(task.note) + "</div>" : "") +
        (chips ? '<div class="chips">' + chips + "</div>" : "") +
      "</div>" +
      '<div class="task-actions">' +
        '<button type="button" class="star-btn' + (task.priority ? " on" : "") + '" data-act="star" aria-label="Priorita" title="Priorita">' + starSvg(task.priority) + "</button>" +
        '<button type="button" class="edit-btn" data-act="edit" aria-label="Upravit úkol" title="Upravit">✏️</button>' +
      "</div>" +
    "</div>"
  );
}

function render() {
  applyAppearance();
  const app = document.getElementById("app");
  const list = activeList();
  if (list && state.activeListId !== list.id) state.activeListId = list.id;

  let html = "";
  html += '<header class="top"><h1>To Do List</h1>' +
    '<button type="button" class="remaining-pill" id="remaining-pill" title="Zobrazit všechny zbývající úkoly">' +
      esc(remainingLabel()) + ' <span class="chev">›</span></button>' +
    '<button type="button" class="icon-btn" id="settings-btn" aria-label="Nastavení" title="Nastavení">⚙️</button>' +
  "</header>";

  if (state.lists.length === 0) {
    html += '<div class="card hero">' +
      '<div class="big-check">✓</div>' +
      "<h2>Vítej ve svém To Do Listu</h2>" +
      "<p>Vytvoř si seznamy podle toho, co potřebuješ – třeba Domov, Práce a Nákupy. " +
      "V každém seznamu budou tvoje úkoly přehledně pohromadě a data zůstanou jen v tomto telefonu.</p>" +
      '<div class="row">' +
        '<button type="button" class="primary-btn" id="create-first">Vytvořit první seznam</button>' +
        '<button type="button" class="ghost-btn" id="create-three">Vytvořit 3 seznamy</button>' +
      "</div></div>";
    app.innerHTML = html;
    bindHeader();
    document.getElementById("create-first").addEventListener("click", () => openListModal(null));
    document.getElementById("create-three").addEventListener("click", () => {
      const names = ["Seznam 1", "Seznam 2", "Seznam 3"];
      names.forEach((name, i) => {
        state.lists.push({ id: uid(), name: name, color: PRESET_COLORS[i % PRESET_COLORS.length] });
      });
      state.activeListId = state.lists[0].id;
      view = "list";
      save(); render();
      toast("Tři seznamy jsou připravené – přejmenuj si je podle sebe.");
    });
    return;
  }

  // Horní lišta seznamů
  html += '<nav class="tabs" aria-label="Seznamy">';
  html += '<button type="button" class="tab' + (view === "calendar" ? " active" : "") + '" id="tab-calendar" style="--tab-color:var(--accent)">📅 Kalendář</button>';
  state.lists.forEach((l) => {
    const count = state.tasks.filter((t) => t.listId === l.id && !t.done).length;
    const isActive = view === "list" && list && l.id === list.id;
    html += '<button type="button" class="tab' + (isActive ? " active" : "") + '" data-list-tab="' + l.id + '" style="--tab-color:' + esc(l.color) + '">' +
      '<span class="tab-handle" title="Přetáhnout seznam" aria-hidden="true">⠿</span>' +
      '<span class="dot" style="background:' + (isActive ? "#fff" : esc(l.color)) + '"></span>' + esc(l.name) +
      (count ? '<span class="count">' + count + "</span>" : "") + "</button>";
  });
  html += '<button type="button" class="tab add" id="tab-add">＋ Nový seznam</button>';
  html += "</nav>";

  if (view === "calendar") html += calendarHtml();
  else if (view === "remaining") html += remainingHtml();
  else html += listHtml(list);

  app.innerHTML = html;
  bindHeader();
  document.getElementById("tab-calendar").addEventListener("click", () => { view = "calendar"; render(); });
  document.getElementById("tab-add").addEventListener("click", () => openListModal(null));
  app.querySelectorAll("[data-list-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (Date.now() < suppressListClickUntil) return;
      state.activeListId = btn.dataset.listTab;
      view = "list";
      save(); render();
    });
    const handle = btn.querySelector(".tab-handle");
    if (handle) attachListDrag(handle, btn);
  });
  if (view === "calendar") bindCalendar();
  else if (view === "remaining") bindRemaining();
  else bindListView(list);
  bindTaskRows(app);
  if (flashTaskId) {
    const el = app.querySelector('[data-task-id="' + flashTaskId + '"]');
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    const id = flashTaskId;
    setTimeout(() => { if (flashTaskId === id) flashTaskId = null; }, 1500);
  }
}

function bindHeader() {
  document.getElementById("settings-btn").addEventListener("click", openSettings);
  document.getElementById("remaining-pill").addEventListener("click", () => { view = "remaining"; render(); });
}

function listHtml(list) {
  const g = groupsFor(list.id);
  let html = '<section class="card">';
  html += '<div class="list-head"><span class="dot" style="background:' + esc(list.color) + '"></span>' +
    "<h2>" + esc(list.name) + "</h2>" +
    '<button type="button" class="small-btn" id="edit-list">Upravit seznam</button></div>';
  html += '<p class="hint">Dvojitým klepnutím úkol odškrtneš, hvězdička ho pošle nahoru mezi prioritní a za tečkovaný úchyt ho přetáhneš, kam chceš. Stejně přetáhneš i seznamy na horní liště.</p>';

  html += '<form class="add-form" id="add-form">' +
    '<input type="text" id="add-title" placeholder="Nový úkol…" autocomplete="off" enterkeyhint="done">' +
    '<button type="button" class="toggle-btn' + (addPriority ? " on" : "") + '" id="add-star" title="Priorita" aria-label="Priorita nového úkolu">' + starSvg(addPriority) + "</button>" +
    '<button type="button" class="toggle-btn cal' + (addDueOpen ? " on" : "") + '" id="add-cal" title="Datum a čas" aria-label="Datum a čas nového úkolu">📅</button>' +
    '<button type="submit" class="primary-btn">Přidat</button>' +
  "</form>";
  html += '<div class="add-due' + (addDueOpen ? " open" : "") + '" id="add-due-row">' +
    "<label for=\"add-due\">Termín:</label>" +
    '<input type="datetime-local" id="add-due">' +
    '<button type="button" class="small-btn" id="add-due-clear">Bez termínu</button></div>';

  if (g.priority.length + g.normal.length + g.done.length === 0) {
    html += '<div class="empty-note">Zatím tu žádné úkoly nejsou.<br>Přidej první úkol výše. 🌱</div>';
  }
  if (g.priority.length) {
    html += '<div class="group-title">' + starSvg(true) + ' Prioritní</div><div class="task-list" data-group="priority">' +
      g.priority.map((t) => taskRowHtml(t, { draggable: true })).join("") + "</div>";
  }
  if (g.normal.length) {
    if (g.priority.length) html += '<div class="group-title">Úkoly</div>';
    html += '<div class="task-list" data-group="normal">' +
      g.normal.map((t) => taskRowHtml(t, { draggable: true })).join("") + "</div>";
  }
  if (g.done.length) {
    html += '<div class="group-title">✓ Hotovo<span class="spacer"></span>' +
      '<button type="button" class="small-btn danger" id="clear-done">Smazat hotové</button></div>' +
      '<div class="task-list" data-group="done">' +
      g.done.map((t) => taskRowHtml(t, { draggable: false })).join("") + "</div>";
  }
  html += "</section>";
  return html;
}

function bindListView(list) {
  document.getElementById("edit-list").addEventListener("click", () => openListModal(list));
  const form = document.getElementById("add-form");
  const titleInput = document.getElementById("add-title");
  document.getElementById("add-star").addEventListener("click", () => {
    addPriority = !addPriority;
    const btn = document.getElementById("add-star");
    btn.classList.toggle("on", addPriority);
    btn.innerHTML = starSvg(addPriority);
    titleInput.focus();
  });
  document.getElementById("add-cal").addEventListener("click", () => {
    addDueOpen = !addDueOpen;
    document.getElementById("add-due-row").classList.toggle("open", addDueOpen);
    document.getElementById("add-cal").classList.toggle("on", addDueOpen);
    if (addDueOpen) document.getElementById("add-due").focus();
  });
  document.getElementById("add-due-clear").addEventListener("click", () => {
    document.getElementById("add-due").value = "";
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    if (!title) { titleInput.focus(); return; }
    const dueVal = document.getElementById("add-due").value;
    const maxOrder = state.tasks.reduce((m, t) => Math.max(m, t.order || 0), 0);
    state.tasks.push({
      id: uid(), listId: list.id, title: title, note: "",
      priority: addPriority, done: false,
      due: dueVal ? new Date(dueVal).toISOString() : null,
      order: maxOrder + 1, createdAt: new Date().toISOString(), completedAt: null
    });
    addPriority = false;
    save(); render();
    const input = document.getElementById("add-title");
    if (input) input.focus();
  });
  const clearBtn = document.getElementById("clear-done");
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      const n = state.tasks.filter((t) => t.listId === list.id && t.done).length;
      confirmModal("Smazat hotové úkoly?",
        "Ze seznamu „" + list.name + "“ se trvale smaže " + n + " hotových " + pluralUkoly(n) + ". Kopie v jiných seznamech zůstanou.",
        "Smazat hotové", () => {
          state.tasks = state.tasks.filter((t) => !(t.listId === list.id && t.done));
          save(); render(); toast("Hotové úkoly smazány.");
        }, true);
    });
  }
}

/* Dvojité klepnutí, hvězdička, úprava, přetahování */
let lastTap = { id: null, time: 0 };
function bindTaskRows(root) {
  root.querySelectorAll(".task").forEach((row) => {
    const id = row.dataset.taskId;
    row.addEventListener("click", (e) => {
      if (e.target.closest("button") || e.target.closest(".handle")) return;
      const now = Date.now();
      if (view === "remaining" || view === "calendar") {
        const task = taskById(id);
        if (!task) return;
        state.activeListId = task.listId;
        view = "list";
        flashTaskId = id;
        save(); render();
        return;
      }
      if (lastTap.id === id && now - lastTap.time < 380) {
        lastTap = { id: null, time: 0 };
        toggleDone(id);
      } else {
        lastTap = { id: id, time: now };
      }
    });
    const star = row.querySelector('[data-act="star"]');
    if (star) star.addEventListener("click", (e) => { e.stopPropagation(); togglePriority(id); });
    const edit = row.querySelector('[data-act="edit"]');
    if (edit) edit.addEventListener("click", (e) => { e.stopPropagation(); openTaskModal(taskById(id)); });
    const handle = row.querySelector(".handle");
    if (handle) attachDrag(handle, row);
  });
}
function toggleDone(id) {
  const task = taskById(id);
  if (!task) return;
  task.done = !task.done;
  task.completedAt = task.done ? new Date().toISOString() : null;
  if (task.done) {
    const maxOrder = state.tasks.reduce((m, t) => Math.max(m, t.order || 0), 0);
    task.order = maxOrder + 1;
  }
  save(); render();
  toast(task.done ? "Hotovo ✓" : "Úkol je zpět mezi nesplněnými.");
}
function togglePriority(id) {
  const task = taskById(id);
  if (!task) return;
  task.priority = !task.priority;
  save(); render();
}

function attachDrag(handle, row) {
  handle.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const container = row.parentElement;
    if (!container) return;
    const startY = e.clientY;
    const rowRect = row.getBoundingClientRect();
    const offsetY = startY - rowRect.top;
    let moved = false;
    row.classList.add("dragging");
    row.style.width = rowRect.width + "px";
    handle.setPointerCapture(e.pointerId);

    function onMove(ev) {
      const dy = ev.clientY - startY;
      if (Math.abs(dy) > 4) moved = true;
      row.style.transform = "translateY(" + dy + "px)";
      // automatické posouvání u okrajů
      if (ev.clientY < 90) window.scrollBy(0, -10);
      else if (ev.clientY > window.innerHeight - 90) window.scrollBy(0, 10);
      const siblings = Array.from(container.querySelectorAll(".task:not(.dragging)"));
      const centerY = ev.clientY - offsetY + rowRect.height / 2;
      let placed = false;
      for (const sib of siblings) {
        const r = sib.getBoundingClientRect();
        if (centerY < r.top + r.height / 2) {
          if (sib !== row.nextElementSibling) container.insertBefore(row, sib);
          placed = true;
          break;
        }
      }
      if (!placed) container.appendChild(row);
      // po přesunu v DOM přepočítat posun, aby řádek zůstal pod prstem
      const newRect = row.getBoundingClientRect();
      const current = parseFloat((row.style.transform.match(/-?[\d.]+/) || [0])[0]);
      const adjust = (ev.clientY - offsetY) - (newRect.top - current);
      row.style.transform = "translateY(" + adjust + "px)";
    }
    function onUp() {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      row.classList.remove("dragging");
      row.style.transform = "";
      row.style.width = "";
      if (moved) {
        // uložit nové pořadí v rámci skupiny
        const ids = Array.from(container.querySelectorAll(".task")).map((el) => el.dataset.taskId);
        const orders = ids.map((tid) => (taskById(tid) || {}).order || 0).sort((a, b) => a - b);
        ids.forEach((tid, i) => { const t = taskById(tid); if (t) t.order = orders[i]; });
        save();
      }
      render();
    }
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  });
}

function attachListDrag(handle, btn) {
  handle.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const container = btn.parentElement;
    if (!container) return;
    const startX = e.clientX;
    const btnRect = btn.getBoundingClientRect();
    const offsetX = startX - btnRect.left;
    let moved = false;
    btn.classList.add("dragging");
    handle.setPointerCapture(e.pointerId);

    function onMove(ev) {
      const dx = ev.clientX - startX;
      if (Math.abs(dx) > 4) moved = true;
      btn.style.transform = "translateX(" + dx + "px)";
      // automatické posouvání lišty u okrajů
      const cRect = container.getBoundingClientRect();
      if (ev.clientX < cRect.left + 40) container.scrollLeft -= 10;
      else if (ev.clientX > cRect.right - 40) container.scrollLeft += 10;
      const siblings = Array.from(container.querySelectorAll("[data-list-tab]:not(.dragging)"));
      const centerX = ev.clientX - offsetX + btnRect.width / 2;
      let placed = false;
      for (const sib of siblings) {
        const r = sib.getBoundingClientRect();
        if (centerX < r.left + r.width / 2) {
          if (sib !== btn.nextElementSibling) container.insertBefore(btn, sib);
          placed = true;
          break;
        }
      }
      if (!placed) {
        const addBtn = container.querySelector("#tab-add");
        if (addBtn) container.insertBefore(btn, addBtn);
        else container.appendChild(btn);
      }
      // po přesunu v DOM přepočítat posun, aby tlačítko zůstalo pod prstem
      const newRect = btn.getBoundingClientRect();
      const current = parseFloat((btn.style.transform.match(/-?[\d.]+/) || [0])[0]);
      const adjust = (ev.clientX - offsetX) - (newRect.left - current);
      btn.style.transform = "translateX(" + adjust + "px)";
    }
    function onUp() {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      btn.classList.remove("dragging");
      btn.style.transform = "";
      if (moved) {
        suppressListClickUntil = Date.now() + 350;
        const ids = Array.from(container.querySelectorAll("[data-list-tab]")).map((el) => el.dataset.listTab);
        state.lists.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
        save();
        render();
      }
    }
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  });
}

/* ---------- Přehled zbývajících úkolů ---------- */
function remainingHtml() {
  const remaining = remainingTasks();
  let html = '<section class="card"><div class="list-head"><h2>Zbývající úkoly</h2>' +
    '<button type="button" class="small-btn" id="remaining-back">Zpět</button></div>';
  if (!remaining.length) {
    html += '<div class="empty-note">🎉 Nic nezbývá – všechny úkoly jsou hotové.</div>';
  } else {
    html += '<p class="hint">Všechny nedokončené úkoly ze všech seznamů. Klepnutím na úkol přejdeš do jeho seznamu.</p>';
    state.lists.forEach((l) => {
      const tasks = remaining.filter((t) => t.listId === l.id)
        .sort((a, b) => (b.priority - a.priority) || ((a.order || 0) - (b.order || 0)));
      if (!tasks.length) return;
      html += '<div class="group-title"><span class="dot" style="width:11px;height:11px;border-radius:50%;background:' + esc(l.color) + '"></span>' +
        esc(l.name) + " · " + tasks.length + "</div>" +
        '<div class="task-list">' + tasks.map((t) => taskRowHtml(t, { draggable: false })).join("") + "</div>";
    });
  }
  html += "</section>";
  return html;
}
function bindRemaining() {
  document.getElementById("remaining-back").addEventListener("click", () => { view = "list"; render(); });
}

/* ---------- Kalendář ---------- */
function datedTasks() {
  return state.tasks.filter((t) => t.due).sort((a, b) => new Date(a.due) - new Date(b.due));
}
function calendarHtml() {
  const year = calCursor.getFullYear(), month = calCursor.getMonth();
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() + 6) % 7; // pondělí = 0
  const gridStart = new Date(year, month, 1 - startOffset);
  const byDay = {};
  datedTasks().forEach((t) => {
    const k = dayKey(new Date(t.due));
    (byDay[k] = byDay[k] || []).push(t);
  });
  let html = '<section class="card">';
  html += '<div class="cal-head"><button type="button" class="icon-btn" id="cal-prev" aria-label="Předchozí měsíc">‹</button>' +
    "<h2>" + MONTHS_CS[month] + " " + year + "</h2>" +
    '<button type="button" class="small-btn" id="cal-today">Dnes</button>' +
    '<button type="button" class="icon-btn" id="cal-next" aria-label="Další měsíc">›</button></div>';
  html += '<div class="cal-grid">' + DAYS_CS.map((d) => '<div class="cal-dow">' + d + "</div>").join("");
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const k = dayKey(d);
    const dayTasks = byDay[k] || [];
    const dots = dayTasks.slice(0, 4).map((t) => {
      const l = listById(t.listId);
      const color = isOverdue(t) ? "var(--danger)" : (l ? l.color : "#999");
      return '<i style="background:' + color + '"></i>';
    }).join("");
    html += '<button type="button" class="cal-day' + (d.getMonth() !== month ? " other" : "") +
      (k === dayKey(new Date()) ? " today" : "") + (k === calSelectedDay ? " selected" : "") +
      '" data-day="' + k + '">' + d.getDate() + '<span class="dots">' + dots + "</span></button>";
  }
  html += "</div>";

  const selTasks = (byDay[calSelectedDay] || []).slice().sort((a, b) => new Date(a.due) - new Date(b.due));
  const selDate = new Date(calSelectedDay + "T12:00:00");
  html += '<div class="group-title">' + selDate.getDate() + ". " + (selDate.getMonth() + 1) + ". " + selDate.getFullYear() + "</div>";
  if (selTasks.length) {
    html += '<div class="task-list">' + selTasks.map((t) => taskRowHtml(t, { draggable: false, showList: true })).join("") + "</div>";
  } else {
    html += '<div class="empty-note">Na tento den nejsou žádné úkoly s termínem.</div>';
  }

  const upcoming = datedTasks().filter((t) => !t.done && new Date(t.due).getTime() >= Date.now() - 86400000).slice(0, 8);
  const overdue = datedTasks().filter((t) => isOverdue(t));
  if (overdue.length) {
    html += '<div class="group-title">⚠️ Po termínu</div><div class="task-list">' +
      overdue.map((t) => taskRowHtml(t, { draggable: false, showList: true })).join("") + "</div>";
  }
  if (upcoming.length) {
    html += '<div class="group-title">Nejbližší termíny</div><div class="task-list">' +
      upcoming.map((t) => taskRowHtml(t, { draggable: false, showList: true })).join("") + "</div>";
  }

  html += '<div class="btn-stack" style="margin-top:20px">' +
    '<button type="button" class="primary-btn" id="export-ics-btn">Přenést do kalendáře mimo aplikaci</button>' +
    "</div>";
  html += '<p class="hint" style="margin-top:10px">Vybereš úkoly, potvrdíš a stáhne se soubor .ics, který otevřeš ve svém kalendáři v telefonu.</p>';
  html += "</section>";
  return html;
}
function bindCalendar() {
  document.getElementById("cal-prev").addEventListener("click", () => {
    calCursor = new Date(calCursor.getFullYear(), calCursor.getMonth() - 1, 1); render();
  });
  document.getElementById("cal-next").addEventListener("click", () => {
    calCursor = new Date(calCursor.getFullYear(), calCursor.getMonth() + 1, 1); render();
  });
  document.getElementById("cal-today").addEventListener("click", () => {
    calCursor = startOfMonth(new Date());
    calSelectedDay = dayKey(new Date());
    render();
  });
  document.querySelectorAll("[data-day]").forEach((btn) => {
    btn.addEventListener("click", () => { calSelectedDay = btn.dataset.day; render(); });
  });
  document.getElementById("export-ics-btn").addEventListener("click", openIcsExport);
}

/* ---------- Seznam: vytvoření / úprava ---------- */
function openListModal(list) {
  const isNew = !list;
  const modal = openModal(
    "<h2>" + (isNew ? "Nový seznam" : "Upravit seznam") + "</h2>" +
    '<p class="sub">' + (isNew ? "Dej seznamu jméno a barvu." : "Přejmenuj seznam nebo mu změň barvu.") + "</p>" +
    '<label class="field-label" for="list-name">Název</label>' +
    '<input type="text" class="field" id="list-name" placeholder="Např. Domov" value="' + esc(list ? list.name : "") + '" autocomplete="off">' +
    '<span class="field-label">Barva seznamu</span>' +
    '<div id="list-color"></div>' +
    '<div class="modal-actions">' +
      (isNew ? "" : '<button type="button" class="danger-btn" id="list-delete">Smazat seznam</button>') +
      '<button type="button" class="ghost-btn" id="list-cancel">Zrušit</button>' +
      '<button type="button" class="primary-btn" id="list-save">' + (isNew ? "Vytvořit seznam" : "Uložit") + "</button>" +
    "</div>"
  );
  const picker = buildColorPicker(modal.querySelector("#list-color"),
    list ? list.color : PRESET_COLORS[state.lists.length % PRESET_COLORS.length]);
  const nameInput = modal.querySelector("#list-name");
  setTimeout(() => nameInput.focus(), 60);
  modal.querySelector("#list-cancel").addEventListener("click", closeModal);
  modal.querySelector("#list-save").addEventListener("click", () => {
    const name = nameInput.value.trim();
    if (!name) { nameInput.focus(); toast("Seznam potřebuje název."); return; }
    if (isNew) {
      const created = { id: uid(), name: name, color: picker.getColor() };
      state.lists.push(created);
      state.activeListId = created.id;
      view = "list";
      toast("Seznam „" + name + "“ vytvořen.");
    } else {
      list.name = name;
      list.color = picker.getColor();
      toast("Seznam uložen.");
    }
    save(); closeModal(); render();
  });
  nameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") modal.querySelector("#list-save").click();
  });
  const delBtn = modal.querySelector("#list-delete");
  if (delBtn) {
    delBtn.addEventListener("click", () => {
      const n = state.tasks.filter((t) => t.listId === list.id).length;
      confirmModal("Smazat seznam „" + list.name + "“?",
        n ? "Smaže se i jeho " + n + " " + pluralUkoly(n) + ". Kopie úkolů v jiných seznamech zůstanou. Tuto akci nelze vrátit."
          : "Seznam je prázdný. Tuto akci nelze vrátit.",
        "Smazat seznam", () => {
          state.tasks = state.tasks.filter((t) => t.listId !== list.id);
          state.lists = state.lists.filter((l) => l.id !== list.id);
          if (state.activeListId === list.id) {
            state.activeListId = state.lists.length ? state.lists[0].id : null;
          }
          view = "list";
          save(); render(); toast("Seznam smazán.");
        }, true);
    });
  }
}

/* ---------- Úkol: úprava ---------- */
function openTaskModal(task) {
  if (!task) return;
  const modal = openModal(
    "<h2>Upravit úkol</h2>" +
    '<label class="field-label" for="task-title">Úkol</label>' +
    '<input type="text" class="field" id="task-title" value="' + esc(task.title) + '" autocomplete="off">' +
    '<label class="field-label" for="task-note">Poznámka</label>' +
    '<textarea class="field" id="task-note" rows="3" placeholder="Volitelná poznámka…">' + esc(task.note || "") + "</textarea>" +
    '<span class="field-label">Seznamy, ve kterých má úkol svou kopii</span>' +
    '<div id="task-lists">' +
      state.lists.map((l) =>
        '<label class="check-row"><input type="checkbox" data-task-list="' + l.id + '"' + (state.tasks.some((t) => taskGroupId(t) === taskGroupId(task) && t.listId === l.id) ? " checked" : "") + ">" +
        '<span class="dot" style="width:12px;height:12px;border-radius:50%;flex:none;background:' + esc(l.color) + '"></span>' +
        '<span class="grow"><span class="t">' + esc(l.name) + "</span></span></label>"
      ).join("") +
    "</div>" +
    '<p class="hint">Zaškrtni seznamy, kam se má úkol zkopírovat. Každá kopie pak žije samostatně – odškrtnutí, priorita i úpravy v jednom seznamu ostatní kopie neovlivní. Odškrtnutím seznamu se jeho kopie smaže.</p>' +
    '<label class="field-label" for="task-due">Datum a čas (volitelné)</label>' +
    '<div style="display:flex;gap:8px;align-items:center">' +
      '<input type="datetime-local" id="task-due" value="' + toLocalInputValue(task.due) + '">' +
      '<button type="button" class="small-btn" id="task-due-clear">Bez termínu</button>' +
    "</div>" +
    '<div style="margin-top:14px">' +
      '<label class="switch-row"><input type="checkbox" id="task-priority"' + (task.priority ? " checked" : "") + ">" + starSvg(true) + " Prioritní úkol (nahoře)</label>" +
      '<label class="switch-row"><input type="checkbox" id="task-done"' + (task.done ? " checked" : "") + "> Hotovo</label>" +
    "</div>" +
    '<div class="modal-actions">' +
      '<button type="button" class="danger-btn" id="task-delete">Smazat úkol</button>' +
      '<button type="button" class="ghost-btn" id="task-cancel">Zrušit</button>' +
      '<button type="button" class="primary-btn" id="task-save">Uložit</button>' +
    "</div>"
  );
  modal.querySelector("#task-due-clear").addEventListener("click", () => {
    modal.querySelector("#task-due").value = "";
  });
  modal.querySelector("#task-cancel").addEventListener("click", closeModal);
  modal.querySelector("#task-save").addEventListener("click", () => {
    const title = modal.querySelector("#task-title").value.trim();
    if (!title) { modal.querySelector("#task-title").focus(); toast("Úkol potřebuje název."); return; }
    const dueVal = modal.querySelector("#task-due").value;
    task.title = title;
    task.note = modal.querySelector("#task-note").value.trim();
    const selectedLists = Array.from(modal.querySelectorAll("[data-task-list]:checked")).map((el) => el.dataset.taskList);
    if (!selectedLists.length) { toast("Vyber aspoň jeden seznam."); return; }
    task.groupId = taskGroupId(task);
    task.due = dueVal ? new Date(dueVal).toISOString() : null;
    task.priority = modal.querySelector("#task-priority").checked;
    const done = modal.querySelector("#task-done").checked;
    if (done !== task.done) {
      task.done = done;
      task.completedAt = done ? new Date().toISOString() : null;
    }
    // kopie v zaškrtnutých seznamech vytvořit, v odškrtnutých smazat
    const gid = taskGroupId(task);
    state.tasks = state.tasks.filter((t) =>
      taskGroupId(t) !== gid || selectedLists.includes(t.listId));
    selectedLists.forEach((lid) => {
      if (!state.tasks.some((t) => taskGroupId(t) === gid && t.listId === lid)) {
        const maxOrder = state.tasks.reduce((m, t) => Math.max(m, t.order || 0), 0);
        state.tasks.push(Object.assign({}, task, {
          id: uid(), groupId: gid, listId: lid, order: maxOrder + 1
        }));
      }
    });
    save(); closeModal(); render(); toast("Úkol uložen.");
  });
  modal.querySelector("#task-delete").addEventListener("click", () => {
    confirmModal("Smazat úkol?", "„" + task.title + "“ se trvale smaže.", "Smazat úkol", () => {
      state.tasks = state.tasks.filter((t) => t.id !== task.id);
      save(); render(); toast("Úkol smazán.");
    }, true);
  });
}

/* ---------- Export do externího kalendáře (.ics) ---------- */
function icsEscape(s) {
  return String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}
function icsLocalDate(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "T" +
    pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
}
function buildIcs(tasks, durationMin, reminder) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//To Do List PWA//CS", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  tasks.forEach((t) => {
    const start = new Date(t.due);
    const end = new Date(start.getTime() + durationMin * 60000);
    const list = listById(t.listId);
    lines.push("BEGIN:VEVENT");
    lines.push("UID:" + t.id + "@to-do-list-pwa");
    lines.push("DTSTAMP:" + icsLocalDate(new Date()));
    lines.push("DTSTART:" + icsLocalDate(start));
    lines.push("DTEND:" + icsLocalDate(end));
    lines.push("SUMMARY:" + icsEscape(t.title));
    const desc = [t.note, list ? "Seznam: " + list.name : ""].filter(Boolean).join("\n");
    if (desc) lines.push("DESCRIPTION:" + icsEscape(desc));
    if (reminder) {
      lines.push("BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", "DESCRIPTION:" + icsEscape(t.title), "END:VALARM");
    }
    lines.push("END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function openIcsExport() {
  const tasks = datedTasks();
  if (!tasks.length) {
    toast("Žádný úkol zatím nemá datum a čas.");
    return;
  }
  const modal = openModal(
    "<h2>Přenést do kalendáře</h2>" +
    '<p class="sub">Zaškrtni úkoly, které chceš přenést do kalendáře mimo aplikaci, a potvrď. ' +
    "Stáhne se soubor <strong>moje-ukoly.ics</strong> – otevři ho ve svém kalendáři a ten nabídne přidání událostí.</p>" +
    '<div style="display:flex;gap:8px;margin-bottom:12px">' +
      '<button type="button" class="small-btn" id="ics-all">Vybrat všechny</button>' +
      '<button type="button" class="small-btn" id="ics-none">Zrušit výběr</button>' +
    "</div>" +
    '<div id="ics-list">' +
      tasks.map((t) => {
        const l = listById(t.listId);
        return '<label class="check-row"><input type="checkbox" data-ics-task="' + t.id + '"' + (t.done ? "" : " checked") + ">" +
          '<span class="grow"><span class="t">' + esc(t.title) + (t.done ? " (hotovo)" : "") + "</span>" +
          '<div class="s">📅 ' + esc(dueLabel(t)) + (l ? " · " + esc(l.name) : "") + "</div></span></label>";
      }).join("") +
    "</div>" +
    '<div class="two-col">' +
      '<div><label class="field-label" for="ics-duration">Délka události</label>' +
      '<select class="field" id="ics-duration">' +
        '<option value="15">15 minut</option><option value="30" selected>30 minut</option>' +
        '<option value="60">1 hodina</option><option value="120">2 hodiny</option>' +
      "</select></div>" +
      '<div><span class="field-label">Připomenutí</span>' +
      '<label class="switch-row"><input type="checkbox" id="ics-reminder" checked> 15 minut předem</label></div>' +
    "</div>" +
    '<div class="modal-actions">' +
      '<button type="button" class="ghost-btn" id="ics-cancel">Zrušit</button>' +
      '<button type="button" class="primary-btn" id="ics-confirm"></button>' +
    "</div>"
  );
  const confirmBtn = modal.querySelector("#ics-confirm");
  function selected() {
    return Array.from(modal.querySelectorAll("[data-ics-task]:checked"))
      .map((cb) => taskById(cb.dataset.icsTask)).filter(Boolean);
  }
  function refreshBtn() {
    const n = selected().length;
    confirmBtn.textContent = "Potvrdit a stáhnout .ics (" + n + ")";
    confirmBtn.disabled = n === 0;
  }
  modal.querySelectorAll("[data-ics-task]").forEach((cb) => cb.addEventListener("change", refreshBtn));
  modal.querySelector("#ics-all").addEventListener("click", () => {
    modal.querySelectorAll("[data-ics-task]").forEach((cb) => { cb.checked = true; });
    refreshBtn();
  });
  modal.querySelector("#ics-none").addEventListener("click", () => {
    modal.querySelectorAll("[data-ics-task]").forEach((cb) => { cb.checked = false; });
    refreshBtn();
  });
  modal.querySelector("#ics-cancel").addEventListener("click", closeModal);
  confirmBtn.addEventListener("click", async () => {
    const chosen = selected();
    if (!chosen.length) return;
    const ics = buildIcs(chosen, Number(modal.querySelector("#ics-duration").value),
      modal.querySelector("#ics-reminder").checked);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const file = new File([blob], "moje-ukoly.ics", { type: "text/calendar" });
    closeModal();
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Moje úkoly" });
        toast("Soubor moje-ukoly.ics je připravený pro tvůj kalendář.");
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
        // jinak pokračovat stažením
      }
    }
    downloadBlob(blob, "moje-ukoly.ics");
    toast("Soubor moje-ukoly.ics se stáhl – otevři ho ve svém kalendáři.");
  });
  refreshBtn();
}

/* ---------- Záloha (JSON export / import) ---------- */
function exportBackup() {
  const payload = {
    app: "to-do-list-pwa", version: 1, exportedAt: new Date().toISOString(),
    lists: state.lists, tasks: state.tasks, settings: state.settings, activeListId: state.activeListId
  };
  downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
    "to-do-list-zaloha.json");
  toast("Záloha se stáhla.");
}
function importBackupFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let data = null;
    try { data = JSON.parse(String(reader.result)); } catch (e) { /* níže */ }
    if (!data || !Array.isArray(data.lists) || !Array.isArray(data.tasks)) {
      toast("Tenhle soubor nevypadá jako záloha To Do Listu.");
      return;
    }
    confirmModal("Obnovit ze zálohy?",
      "Současné seznamy a úkoly v tomto telefonu nahradí záloha: " +
        data.lists.length + " seznamů a " + data.tasks.length + " " + pluralUkoly(data.tasks.length) + ".",
      "Obnovit zálohu", () => {
        state = {
          lists: data.lists,
          tasks: normalizeTasks(data.tasks),
          settings: Object.assign({}, DEFAULT_SETTINGS, data.settings || {}),
          activeListId: data.activeListId || (data.lists[0] && data.lists[0].id) || null
        };
        view = "list";
        save(); render(); toast("Záloha obnovena ✓");
      }, true);
  };
  reader.readAsText(file);
}

/* ---------- Nastavení ---------- */
const APPEARANCE_FIELDS = ["theme", "accent", "background", "cardColor", "textColor", "font", "readable"];
function appearanceSnapshot() {
  const snap = {};
  APPEARANCE_FIELDS.forEach((f) => { snap[f] = state.settings[f]; });
  return snap;
}
function applyAppearanceSnapshot(snap) {
  APPEARANCE_FIELDS.forEach((f) => { state.settings[f] = snap[f]; });
}
function activeCustomTheme() {
  return (state.settings.customThemes || []).find((t) => t.id === state.settings.activeCustomThemeId) || null;
}
function customThemeDirty() {
  const t = activeCustomTheme();
  if (!t) return false;
  return JSON.stringify(appearanceSnapshot()) !== JSON.stringify(t.snapshot);
}
function openSettings() {
  const themes = [
    { id: "light", name: "Světlý" },
    { id: "dark", name: "Tmavý" },
    { id: "warm", name: "Hřejivý" },
    { id: "cold", name: "Chladivý" },
    { id: "pipboy", name: "Pip-Boy ☢" },
    { id: "stredozem", name: "Středozem 💍" }
  ];
  const FONT_SAMPLES = [
    "Pomni, abys den sváteční světil 123", // neděle
    "Buď dobrý/á 123",                    // pondělí
    "Žíj dlouho a blaze 123",              // úterý
    "Usměj se 123",                        // středa
    "Ať Tě provází Síla 123",              // čtvrtek
    "Já se vrátím 123",                    // pátek
    "Následuj bílého králíka 123"          // sobota
  ];
  const fontSample = FONT_SAMPLES[new Date().getDay()];
  function fontCard(f) {
    return '<button type="button" class="font-card' + (state.settings.font === f.id ? " selected" : "") + '" data-font="' + f.id + '" style="font-family:' + esc(f.stack) + '">' +
      '<span class="font-name">' + f.name + "</span>" +
      '<span class="font-sample">' + fontSample + "</span></button>";
  }
  const modal = openModal(
    '<div class="modal-head"><h2>Nastavení</h2>' +
    '<button type="button" class="icon-btn" id="settings-toggle" aria-label="Zavřít nastavení" title="Zavřít nastavení">✕</button></div>' +
    '<div class="settings-section"><h3>🎨 Barvy</h3>' +
    '<div class="settings-subcard">' +
      '<span class="field-label" style="margin-top:0">Moje uložené vzhledy</span>' +
      ((state.settings.customThemes || []).length
        ? '<div class="custom-theme-list">' + state.settings.customThemes.map((t) =>
            '<div class="custom-theme-row' + (t.id === state.settings.activeCustomThemeId ? " active" : "") + '">' +
              '<button type="button" class="custom-theme-apply" data-apply-theme="' + t.id + '">' + esc(t.name) + "</button>" +
              '<button type="button" class="small-btn" data-rename-theme="' + t.id + '" aria-label="Přejmenovat vzhled ' + esc(t.name) + '">✏️</button>' +
              '<button type="button" class="small-btn danger" data-delete-theme="' + t.id + '" aria-label="Smazat vzhled ' + esc(t.name) + '">🗑</button>' +
            "</div>").join("") + "</div>"
        : '<p class="hint" style="margin-top:0">Zatím žádný uložený vzhled nemáš. Nastav si barvy a písmo podle sebe a ulož si je pod vlastním názvem.</p>') +
      (activeCustomTheme()
        ? '<div class="custom-theme-edit"><strong>Upravuješ vzhled „' + esc(activeCustomTheme().name) + '“</strong>' +
          (customThemeDirty()
            ? '<div class="btn-stack" style="margin-top:10px">' +
              '<button type="button" class="primary-btn" id="custom-theme-save-changes">Uložit změny do vzhledu</button>' +
              '<button type="button" class="ghost-btn" id="custom-theme-discard">Neuložit změny</button></div>'
            : '<p class="hint" style="margin:6px 0 0">Změň cokoli v barvách nebo písmu a pak změny ulož, nebo je zahoď.</p>') +
          "</div>"
        : "") +
      '<div class="sample-row" style="margin-top:12px"><input type="text" id="custom-theme-name" placeholder="Název nového vzhledu…" autocomplete="off">' +
      '<button type="button" class="small-btn" id="custom-theme-save" style="flex:none">Uložit současný vzhled</button></div>' +
      '<span class="field-label" style="margin-top:0">Základní vzhled</span>' +
      '<div class="theme-grid">' +
        themes.map((t) =>
          '<button type="button" class="theme-card theme-' + t.id + (state.settings.theme === t.id ? " selected" : "") + '" data-theme="' + t.id + '">' +
            '<div class="preview"><i></i><i></i><b>✓</b></div>' +
            '<div class="name">' + t.name + "</div></button>"
        ).join("") +
      "</div>" +
      '<span class="field-label">Barva tlačítek a zvýraznění</span>' +
      '<div id="accent-color"></div>' +
      '<span class="field-label">Barva pozadí</span>' +
      '<div id="background-color"></div>' +
      '<div class="btn-stack" style="margin-top:10px">' +
        '<button type="button" class="ghost-btn" id="background-theme">Pozadí podle zvoleného vzhledu</button>' +
      "</div>" +
      '<span class="field-label">Barva karet</span>' +
      '<div id="card-color"></div>' +
      '<div class="btn-stack" style="margin-top:10px">' +
        '<button type="button" class="ghost-btn" id="card-color-theme">Barva karet podle vzhledu</button>' +
      "</div>" +
      '<div class="btn-stack" style="margin-top:16px">' +
        '<button type="button" class="ghost-btn" id="reset-appearance">Vrátit původní vzhled</button>' +
      "</div>" +
      '<p class="hint">Barvy jednotlivých seznamů se nastavením barev nemění.</p>' +
    "</div></div>" +
    '<div class="settings-section"><h3>Písmo</h3>' +
    '<div class="settings-subcard">' +
      '<label class="switch-row readable-row" style="padding-top:0"><input type="checkbox" id="readable-text"' + (state.settings.readable ? " checked" : "") + '> Větší a vzdušnější písmo</label>' +
      '<p class="hint" style="margin-top:0">Větší písmo a širší rozestupy mezi písmeny a řádky pomáhají lidem, kterým se hůř čte, například s dyslexií.</p>' +
      '<span class="field-label">Barva písma</span>' +
      '<div id="text-color"></div>' +
      '<div class="btn-stack" style="margin-top:10px">' +
        '<button type="button" class="ghost-btn" id="text-color-theme">Barva písma podle vzhledu</button>' +
      "</div>" +
      '<span class="field-label">Bezpatkové</span>' +
      '<p class="hint" style="margin-top:0">Jednodušší tvary písmen, obvykle se čtou snáz i lidem s dyslexií.</p>' +
      '<div class="font-grid">' +
        FONTS.filter((f) => f.group === "sans").map(fontCard).join("") +
      "</div>" +
      '<span class="field-label">Patkové</span>' +
      '<p class="hint" style="margin-top:0">Klasický vzhled jako v knihách, pro někoho hůř čitelné.</p>' +
      '<div class="font-grid">' +
        FONTS.filter((f) => f.group === "serif").map(fontCard).join("") +
      "</div>" +
    "</div></div>" +
    '<div class="settings-section"><h3>Záloha dat</h3>' +
      '<div class="btn-stack">' +
        '<button type="button" class="primary-btn" id="backup-export">Stáhnout zálohu (JSON)</button>' +
        '<button type="button" class="ghost-btn" id="backup-import">Obnovit ze zálohy (JSON)</button>' +
        '<input type="file" id="backup-file" accept="application/json,.json" hidden>' +
      "</div>" +
      '<p class="hint">Záloha se hodí při přesunu na nový telefon a chrání data, která jinak existují jen tady.</p>' +
    "</div>" +
    '<div class="settings-section"><h3>Tvoje data</h3>' +
      '<div class="data-note"><strong>Data zůstávají pouze v tomto telefonu</strong> (v úložišti prohlížeče). ' +
      "Aplikace nic neposílá na server a nemá žádný účet. Pozor: smazání aplikace z plochy nebo vymazání dat Safari může úkoly nenávratně smazat – proto si občas stáhni zálohu výše.</div>" +
    "</div>" +
    '<div class="modal-actions"><button type="button" class="primary-btn" id="settings-close">Hotovo</button></div>'
  );

  const picker = buildColorPicker(modal.querySelector("#accent-color"), state.settings.accent);
  // průběžné ukládání zvoleného zbarvení
  const accentBox = modal.querySelector("#accent-color");
  accentBox.addEventListener("pointerup", applyAccent);
  accentBox.addEventListener("input", applyAccent);
  accentBox.addEventListener("click", () => setTimeout(applyAccent, 0));
  function applyAccent() {
    state.settings.accent = picker.getColor();
    save(); applyAppearance();
  }
  const bgPicker = buildColorPicker(
    modal.querySelector("#background-color"),
    state.settings.background || THEME_BG[state.settings.theme] || "#f7e8d5"
  );
  const bgBox = modal.querySelector("#background-color");
  bgBox.addEventListener("pointerup", applyBackground);
  bgBox.addEventListener("input", applyBackground);
  bgBox.addEventListener("click", () => setTimeout(applyBackground, 0));
  function applyBackground() {
    state.settings.background = bgPicker.getColor();
    save(); applyAppearance();
  }
  modal.querySelector("#background-theme").addEventListener("click", () => {
    state.settings.background = null;
    save(); applyAppearance();
    toast("Pozadí je zpět podle zvoleného vzhledu.");
  });
  const cardPicker = buildColorPicker(
    modal.querySelector("#card-color"),
    state.settings.cardColor || "#fffaf1"
  );
  const cardBox = modal.querySelector("#card-color");
  const applyCardColor = () => {
    state.settings.cardColor = cardPicker.getColor();
    save(); applyAppearance();
  };
  cardBox.addEventListener("pointerup", applyCardColor);
  cardBox.addEventListener("input", applyCardColor);
  cardBox.addEventListener("click", () => setTimeout(applyCardColor, 0));
  modal.querySelector("#card-color-theme").addEventListener("click", () => {
    state.settings.cardColor = null;
    save(); applyAppearance();
    toast("Barva karet je zpět podle vzhledu.");
  });
  modal.querySelectorAll("[data-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.settings.theme = btn.dataset.theme;
      save(); applyAppearance();
      modal.querySelectorAll("[data-theme]").forEach((b) =>
        b.classList.toggle("selected", b.dataset.theme === state.settings.theme));
    });
  });
  const textPicker = buildColorPicker(
    modal.querySelector("#text-color"),
    state.settings.textColor || "#43302a"
  );
  const textBox = modal.querySelector("#text-color");
  const applyTextColor = () => {
    state.settings.textColor = textPicker.getColor();
    save(); applyAppearance();
  };
  textBox.addEventListener("pointerup", applyTextColor);
  textBox.addEventListener("input", applyTextColor);
  textBox.addEventListener("click", () => setTimeout(applyTextColor, 0));
  modal.querySelector("#text-color-theme").addEventListener("click", () => {
    state.settings.textColor = null;
    save(); applyAppearance();
    toast("Barva písma je zpět podle vzhledu.");
  });
  modal.querySelectorAll("[data-font]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.settings.font = btn.dataset.font;
      save(); applyAppearance();
      modal.querySelectorAll("[data-font]").forEach((b) =>
        b.classList.toggle("selected", b.dataset.font === state.settings.font));
    });
  });
  modal.querySelector("#readable-text").addEventListener("change", (e) => {
    state.settings.readable = e.target.checked;
    save(); applyAppearance();
  });
  modal.querySelector("#custom-theme-save").addEventListener("click", () => {
    const name = modal.querySelector("#custom-theme-name").value.trim();
    if (!name) { modal.querySelector("#custom-theme-name").focus(); toast("Vzhled potřebuje název."); return; }
    if (!Array.isArray(state.settings.customThemes)) state.settings.customThemes = [];
    const theme = { id: uid(), name: name, snapshot: appearanceSnapshot() };
    state.settings.customThemes.push(theme);
    state.settings.activeCustomThemeId = theme.id;
    save(); openSettings(); toast("Vzhled „" + name + "“ uložen.");
  });
  modal.querySelectorAll("[data-apply-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const theme = (state.settings.customThemes || []).find((t) => t.id === btn.dataset.applyTheme);
      if (!theme) return;
      applyAppearanceSnapshot(theme.snapshot);
      state.settings.activeCustomThemeId = theme.id;
      save(); applyAppearance(); openSettings();
      toast("Vzhled „" + theme.name + "“ použit.");
    });
  });
  modal.querySelectorAll("[data-rename-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const theme = (state.settings.customThemes || []).find((t) => t.id === btn.dataset.renameTheme);
      if (!theme) return;
      const renameModal = openModal(
        "<h2>Přejmenovat vzhled</h2>" +
        '<label class="field-label" for="rename-theme-name">Název vzhledu</label>' +
        '<input type="text" class="field" id="rename-theme-name" value="' + esc(theme.name) + '" autocomplete="off">' +
        '<div class="modal-actions">' +
          '<button type="button" class="ghost-btn" id="rename-theme-cancel">Zrušit</button>' +
          '<button type="button" class="primary-btn" id="rename-theme-save">Uložit název</button>' +
        "</div>"
      );
      renameModal.querySelector("#rename-theme-cancel").addEventListener("click", openSettings);
      renameModal.querySelector("#rename-theme-save").addEventListener("click", () => {
        const name = renameModal.querySelector("#rename-theme-name").value.trim();
        if (!name) { renameModal.querySelector("#rename-theme-name").focus(); toast("Vzhled potřebuje název."); return; }
        theme.name = name;
        save(); openSettings(); toast("Vzhled přejmenován na „" + name + "“.");
      });
    });
  });
  modal.querySelectorAll("[data-delete-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const theme = (state.settings.customThemes || []).find((t) => t.id === btn.dataset.deleteTheme);
      if (!theme) return;
      confirmModal("Smazat vzhled „" + theme.name + "“?",
        "Uložený vzhled se smaže. Současné nastavení aplikace zůstane, jak je.",
        "Smazat vzhled", () => {
          state.settings.customThemes = state.settings.customThemes.filter((t) => t.id !== theme.id);
          if (state.settings.activeCustomThemeId === theme.id) state.settings.activeCustomThemeId = null;
          save(); openSettings(); toast("Vzhled smazán.");
        }, true);
    });
  });
  const saveChangesBtn = modal.querySelector("#custom-theme-save-changes");
  if (saveChangesBtn) saveChangesBtn.addEventListener("click", () => {
    const theme = activeCustomTheme();
    if (!theme) return;
    theme.snapshot = appearanceSnapshot();
    save(); openSettings(); toast("Změny uloženy do vzhledu „" + theme.name + "“.");
  });
  const discardBtn = modal.querySelector("#custom-theme-discard");
  if (discardBtn) discardBtn.addEventListener("click", () => {
    const theme = activeCustomTheme();
    if (!theme) return;
    applyAppearanceSnapshot(theme.snapshot);
    save(); applyAppearance(); openSettings();
    toast("Změny neuloženy, vzhled je zpět jako uložený.");
  });
  modal.querySelector("#reset-appearance").addEventListener("click", () => {
    const savedThemes = state.settings.customThemes || [];
    state.settings = Object.assign({}, DEFAULT_SETTINGS, { customThemes: savedThemes });
    save(); closeModal(); render(); toast("Vzhled vrácen na původní hřejivý.");
  });
  modal.querySelector("#backup-export").addEventListener("click", exportBackup);
  const fileInput = modal.querySelector("#backup-file");
  modal.querySelector("#backup-import").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    if (fileInput.files && fileInput.files[0]) importBackupFile(fileInput.files[0]);
  });
  modal.querySelector("#settings-toggle").addEventListener("click", () => { closeModal(); render(); });
  modal.querySelector("#settings-close").addEventListener("click", () => { closeModal(); render(); });
}

/* ---------- Start ---------- */
render();
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => { /* offline režim je bonus */ });
  });
}
