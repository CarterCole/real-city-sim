---
name: verify-real-city-sim
description: Launch, check and drive Real City Sim (the history-driven isometric city builder) to prove a change works. Use before calling any change to the simulation, the city pack, the renderer or the UI done.
---

# Verify Real City Sim

Everything runs locally against the built city pack. There is no account, server state or
production data; the only state is the browser's localStorage key `rcs.save.<city>`.

## Launch

`python3 tools/serve.py 8765` (or the `real-city-sim` entry in `.claude/launch.json`), then
http://localhost:8765. The server sends `Cache-Control: no-store`, so a reload always gets
the edited modules.

URL parameters: `?new=1` starts over, `?pace=sprint|season|chronicle` picks the pace,
`?spm=<seconds>` overrides seconds per game month, `?away=<seconds>` pretends the page was
closed that long.

## Doctor

`node .claude/skills/verify-real-city-sim/verify.mjs doctor` checks that every module
parses and the pack is built. If the pack is missing: `python3 tools/build_city.py houston`
(add `--offline` to reuse the cached downloads in `tools/cache/`). After changing a city's design
file: `python3 tools/curate.py <city>`, rebuild with `--offline`, then
`node tools/check_city.mjs <city>`. Adding a city is the `add-city` skill.

## Drive

Headless, the whole history in about four seconds:

- `verify.mjs history` replays what the real city did and fails if the result strays from
  the record (worst decade over 20%, final population over 5% off, or a stalled project).
- `verify.mjs idle` replays with nothing funded and fails if that still keeps up.
- `node tools/sim_check.mjs houston --why` prints the growth terms by decade.

In the browser, the page exposes `window.game`:
`game.city` (state in `game.city.s`), `game.tickN(months)`, `game.save()`, `game.reset()`,
`game.ui`, `game.view`. Set `game.city.s.council = "historian"` and `game.tickN(12 * 100)`
to reach a mature city quickly. Close pop-ups with `game.ui.closeModal()`.
`gallery.html` shows every sprite.

## Evidence

Keep the JSON from `verify.mjs`, and a screenshot of the state you changed. For a
simulation change, quote the decade table from `sim_check.mjs` before and after.

## Cleanup

Stop the server you started. `game.reset()` or `?new=1` clears the save.
