// Packages the game as a desktop app and zips it.
//
//   node build.mjs [platform] [arch]      default: win32 x64
//
// Writes dist/RealCitySim-<version>-<platform>-<arch>.zip at the project root. Runs on
// Windows, macOS and Linux. Nothing here code-signs the build.

import { packager } from "@electron/packager";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const [platform = "win32", arch = "x64"] = process.argv.slice(2);
const pkg = JSON.parse(fs.readFileSync(path.join(here, "package.json"), "utf8"));
const electronVersion = JSON.parse(fs.readFileSync(path.join(here, "node_modules", "electron", "package.json"), "utf8")).version;

// Stage only what the page needs: the app shell, and the game under game/.
const stage = path.join(root, "dist", "stage");
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(path.join(stage, "game"), { recursive: true });
fs.copyFileSync(path.join(here, "main.cjs"), path.join(stage, "main.cjs"));
fs.writeFileSync(path.join(stage, "package.json"), JSON.stringify({ name: pkg.name, productName: pkg.productName, version: pkg.version, description: pkg.description, main: pkg.main }, null, 2));
for (const item of ["index.html", "gallery.html", "css", "js", "data"]) fs.cpSync(path.join(root, item), path.join(stage, "game", item), { recursive: true });

const icon = path.join(here, platform === "win32" ? "icon.ico" : "icon.png");
const [appDir] = await packager({
  dir: stage, out: path.join(root, "dist"), overwrite: true, asar: true, prune: false,
  name: pkg.productName, platform, arch, appVersion: pkg.version, electronVersion,
  appBundleId: "com.cartertech.realcitysim", appCopyright: "Carter Cole",
  icon: fs.existsSync(icon) ? icon : undefined,
  win32metadata: { CompanyName: "CarterTech", ProductName: pkg.productName, FileDescription: pkg.productName },
});
fs.rmSync(stage, { recursive: true, force: true });

const short = { win32: "win", darwin: "mac", linux: "linux" }[platform] || platform;
const folder = path.join(path.dirname(appDir), "Real City Sim");
fs.rmSync(folder, { recursive: true, force: true });
fs.renameSync(appDir, folder);
const zip = path.join(root, "dist", `RealCitySim-${pkg.version}-${short}-${arch}.zip`);
fs.rmSync(zip, { force: true });
// Windows has no zip command, but its tar writes a zip when the name ends in .zip.
if (process.platform === "win32") execFileSync("tar", ["-a", "-c", "-f", zip, path.basename(folder)], { cwd: path.dirname(folder) });
else execFileSync("zip", ["-qry", zip, path.basename(folder)], { cwd: path.dirname(folder) });
console.log(`${zip}  ${(fs.statSync(zip).size / 1e6).toFixed(0)} MB`);
