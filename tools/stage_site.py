#!/usr/bin/env python3
"""Stage the public site: the game's static files, plus what only the published copy has.

    python3 tools/stage_site.py [--host city.cartercole.net] [--out dist/site]

The published pages get the carterlitics page counter (anonymous mode: page views, errors
and the events in js/track.js, with no cookie, no id and no banner), a favicon and link
preview tags. The files in the repo stay free of all three, so the local server, the
desktop app and a fork send nothing anywhere.
"""
import argparse
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = ["index.html", "gallery.html"]
TREES = ["css", "js", "data"]

ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
ap.add_argument("--host", default="city.cartercole.net", help="the public host name, for the link preview tags")
ap.add_argument("--out", default="dist/site", help="where to stage, relative to the project root")
args = ap.parse_args()

out = (ROOT / args.out).resolve()
if out == ROOT or ROOT not in out.parents:
    raise SystemExit(f"--out must be a folder inside {ROOT}")
shutil.rmtree(out, ignore_errors=True)
out.mkdir(parents=True)
for tree in TREES:
    shutil.copytree(ROOT / tree, out / tree)
shutil.copyfile(ROOT / "desktop" / "icon.png", out / "favicon.png")
shutil.copyfile(ROOT / "docs" / "houston-1986.jpg", out / "preview.jpg")
shutil.copyfile(ROOT / "tools" / "site.content-allow", out / ".content-allow")  # for the publish check; not uploaded

TITLE = "Real City Sim"
BLURB = "An isometric city builder where the city is a real one and its history is the tech tree. Start Houston in 1836 and try to outgrow the real one."
HEAD = f"""<meta name="description" content="{BLURB}">
<meta property="og:title" content="{TITLE}">
<meta property="og:description" content="{BLURB}">
<meta property="og:type" content="website">
<meta property="og:url" content="https://{args.host}/">
<meta property="og:image" content="https://{args.host}/preview.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="favicon.png">
<!-- carterlitics, anonymous: page views, errors and the game's events (js/track.js), nothing identifying -->
<script>window.cl=window.cl||function(){{(cl.q=cl.q||[]).push(arguments)}}</script>
<script async src="/_c/c.js" data-mode="anonymous"></script>"""

for page in PAGES:
    html = (ROOT / page).read_text()
    if html.count("</title>") != 1:
        raise SystemExit(f"{page}: expected exactly one </title> to put the tags after")
    (out / page).write_text(html.replace("</title>", "</title>\n" + HEAD))

files = [p for p in out.rglob("*") if p.is_file()]
print(f"staged {len(files)} files, {sum(p.stat().st_size for p in files) / 1e6:.1f} MB, in {out}")
