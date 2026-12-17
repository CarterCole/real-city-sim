// Real City Sim as a desktop app: one window showing the same page the browser shows.
//
// The page is ES modules plus fetch() of the city pack, which a browser refuses from
// file://, so the game files are served on a private app:// scheme. The save is the page's
// localStorage, which Electron keeps in the user's profile under the app://game origin.

const { app, BrowserWindow, Menu, protocol, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

// Packaged, the game sits beside this file in game/. Run from the repo, it is the repo root.
const PACKED = path.join(__dirname, "game");
const ROOT = fs.existsSync(path.join(PACKED, "index.html")) ? PACKED : path.resolve(__dirname, "..");
const ORIGIN = "app://game";

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png",
  ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".woff2": "font/woff2",
};

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

let win = null;

function serve(request) {
  let rel;
  try { rel = decodeURIComponent(new URL(request.url).pathname); } catch { return new Response("bad request", { status: 400 }); }
  if (rel === "/" || rel === "") rel = "/index.html";
  const file = path.join(ROOT, rel);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return new Response("forbidden", { status: 403 });
  try {
    return new Response(fs.readFileSync(file), { headers: { "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream" } });
  } catch {
    return new Response("not found", { status: 404 });
  }
}

// ---- which city: remembered between runs
const settingsFile = () => path.join(app.getPath("userData"), "settings.json");
function readSettings() { try { return JSON.parse(fs.readFileSync(settingsFile(), "utf8")); } catch { return {}; } }
function writeSettings(s) { try { fs.writeFileSync(settingsFile(), JSON.stringify(s)); } catch (e) { console.warn("settings not saved", e); } }

function cities() {
  const dir = path.join(ROOT, "data", "cities");
  const out = [];
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".json") && n !== "index.json").sort()) {
    try {
      const p = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      out.push({ id: p.id || path.basename(f, ".json"), label: [p.name, p.state].filter(Boolean).join(", ") || f });
    } catch { /* a pack that does not parse is not offered */ }
  }
  return out;
}

const gameURL = (city) => `${ORIGIN}/index.html${city && city !== "houston" ? `?city=${encodeURIComponent(city)}` : ""}`;

function openCity(id) {
  writeSettings({ ...readSettings(), city: id });
  win.loadURL(gameURL(id));
  buildMenu();
}

function buildMenu() {
  const current = readSettings().city || "houston";
  const template = [
    { label: "&Game", submenu: [
      { label: "Sprite gallery", click: () => win.loadURL(`${ORIGIN}/gallery.html`) },
      { label: "Back to the city", click: () => win.loadURL(gameURL(current)) },
      { type: "separator" },
      { role: "quit" },
    ] },
    { label: "&City", submenu: cities().map((c) => ({ label: c.label, type: "radio", checked: c.id === current, click: () => openCity(c.id) })) },
    { label: "&View", submenu: [
      { role: "togglefullscreen" },
      { role: "reload" },
      { type: "separator" },
      { role: "toggleDevTools" },
    ] },
  ];
  if (process.platform === "darwin") template.unshift({ role: "appMenu" });
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600,
    backgroundColor: "#0a1424", title: "Real City Sim",
    show: !process.env.RCS_HIDDEN,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: !process.env.RCS_HIDDEN },
  });
  // The Almanac links to its sources: those open in the user's browser, never in the game window.
  const external = (url) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (ev, url) => { if (!url.startsWith(ORIGIN + "/")) { ev.preventDefault(); external(url); } });
  // The page has its own city picker: remember what it chose, and keep the City menu in step.
  win.webContents.on("did-navigate", (_e, url) => {
    let u;
    try { u = new URL(url); } catch { return; }
    if (!url.startsWith(ORIGIN + "/") || !/^\/(index\.html)?$/.test(u.pathname)) return;
    const id = u.searchParams.get("city") || "houston";
    if (id !== (readSettings().city || "houston") && cities().some((c) => c.id === id)) { writeSettings({ ...readSettings(), city: id }); buildMenu(); }
  });
  win.on("closed", () => { win = null; });
  win.loadURL(gameURL(readSettings().city));
}

// Time passes while the game is closed and the save is one key, so two copies would fight over it.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    protocol.handle("app", serve);
    buildMenu();
    createWindow();
    app.on("activate", () => { if (!win) createWindow(); });
  });
  app.on("window-all-closed", () => app.quit());
}
