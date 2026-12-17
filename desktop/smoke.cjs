// Starts the desktop app with no visible window and a throwaway profile, plays a century
// with the council that does what the real city did, and writes a screenshot.
//
//   npx electron smoke.cjs [out.png]
//
// Prints one line of JSON and exits 0 if the game booted and drew, 1 if not.

const { app } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const out = path.resolve(process.argv.find((a) => a.endsWith(".png")) || "smoke.png");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "rcs-smoke-"));
process.env.RCS_HIDDEN = "1";
app.setPath("userData", profile);
if (app.dock) app.dock.hide();

let done = false;
const finish = (result) => {
  if (done) return;
  done = true;
  console.log(JSON.stringify(result));
  // Windows will not delete a profile the app still has open: leave it for the temp cleaner.
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* still in use */ }
  app.exit(result.ok ? 0 : 1);
};
// An error in the main process would otherwise open a dialog and wait for someone to click it.
process.on("uncaughtException", (e) => finish({ ok: false, error: String(e && e.stack || e) }));
setTimeout(() => finish({ ok: false, error: "timed out after 60 s" }), 60000);

app.on("browser-window-created", (_e, win) => {
  const wc = win.webContents;
  const errors = [];
  wc.on("console-message", (e) => { if (e.level === "error") errors.push(e.message); });
  wc.once("did-finish-load", () => {
    wc.once("did-finish-load", async () => {
      try {
        const state = await wc.executeJavaScript(`(async () => {
          for (let i = 0; i < 200 && !window.game; i++) await new Promise((r) => setTimeout(r, 50));
          if (!window.game) return { booted: false };
          game.city.s.council = "historian";
          game.tickN(12 * 100);
          game.ui.closeModal();
          game.save();
          await new Promise((r) => setTimeout(r, 600));
          return { booted: true, origin: location.origin, year: game.city.year, pop: Math.round(game.city.s.pop), saved: !!localStorage.getItem("rcs.save.houston") };
        })()`);
        const png = (await wc.capturePage()).toPNG();
        fs.writeFileSync(out, png);
        finish({ ok: !!state.booted && state.pop > 1000 && state.saved && errors.length === 0, ...state, errors, screenshot: out, bytes: png.length });
      } catch (e) {
        finish({ ok: false, error: String(e), errors });
      }
    });
    win.loadURL("app://game/index.html?new=1&pace=sprint");
  });
});

require(process.env.RCS_MAIN || "./main.cjs"); // RCS_MAIN: test a packaged copy, e.g. …/resources/app.asar/main.cjs
