// The city council: an automatic player. Two uses.
//  - In the game, "keep up" mode opens land and sites schools, stations and hospitals while
//    you are away, so the town does not choke. It never adopts technology, starts projects
//    or answers decisions.
//  - Under node, "historian" mode also does everything in the year the real city did it.
//    That run is the calibration check: it should land close to the real population curve.

import { USE, ZONE } from "./city.js";

export function councilStep(city, mode) {
  if (mode === "off") return;
  const s = city.s, n = city.n;
  if (mode === "historian") {
    // Does what the real city did, when it did it, with ordinary prudence: it will not borrow past
    // 60% of the city's credit for something new, and it nudges the tax rate when the books go bad.
    const adopt = city.pack.real_adoption || {}, limit = city.debtLimit(), base = city.usa.services.tax_default;
    const afford = (cost) => s.money - cost > -0.6 * limit;
    if (city.month === 0) {
      if (s.money < -0.75 * limit && s.tax < base + 0.0075) city.setTax(s.tax + 0.0025);
      else if (s.money > 0 && s.tax > base) city.setTax(Math.max(base, s.tax - 0.0025));
    }
    for (const t of city.usa.techs) {
      if (adopt[t.id] != null && city.yearFrac >= adopt[t.id] - (t.policy ? 3 : 10) / 12 && !city.has(t.id) && !s.techWip[t.id] && afford(city.techCost(t))) city.adopt(t.id);
    }
    // Past the end of the record there is no history left to follow: the council takes each imagined thing as it becomes possible.
    if (city.beyondRecord()) for (const t of city.usa.techs) if (t.future && !city.has(t.id) && !s.techWip[t.id] && city.canAdopt(t).ok && afford(city.techCost(t))) city.adopt(t.id);
    for (const p of city.pack.projects || []) {
      if (s.proj[p.id] || p.auto) continue;
      const due = p.hist_start ? city.year >= p.hist_start : p.year && city.yearFrac >= p.year - (p.build_months || 24) / 12;
      if (due && afford(city.projectCost(p) * 0.5)) city.start(p.id);
    }
    for (const pd of [...s.pending]) {
      const ev = city.pack.events.find((e) => e.id === pd.id);
      city.decide(pd.id, Math.max(0, ev.decision.options.findIndex((o) => o.historical)));
    }
  }
  // Open land when lots are running out: the closest raw land first.
  const want = Math.max(0, city._want || 0);
  // Opened land counts as lots only where homes would really be built: land an hour out sits empty however short the city is.
  const open = s.stat.vacantR ?? s.stat.vacant ?? 0;
  const lots = (s.stat.roomR || 0) + open * 600; // room in built blocks plus that land
  const need = Math.max(want * 16, 80);
  if (lots < need || (s.stat.shortage > 0.05 && !(open > 3))) {
    const cand = [];
    for (let i = 0; i < city.n2; i++) {
      if (city.plat[i] || city.water[i] || city.access[i] > 70) continue;
      if (city.has("floodplain_rules") && city.hand[i] < 2.2) continue;
      const x = i % n, y = (i / n) | 0;
      let adj = false;
      for (let k = 0; k < 4 && !adj; k++) {
        const xx = x + (k === 0) - (k === 1), yy = y + (k === 2) - (k === 3);
        if (city.inMap(xx, yy) && (city.plat[yy * n + xx] || city.road[yy * n + xx])) adj = true;
      }
      if (adj) cand.push(i);
    }
    cand.sort((a, b) => city.access[a] - city.access[b]);
    const k = Math.max(1, Math.min(cand.length, Math.ceil((need - lots) / 600)));
    const pick = cand.slice(0, Math.min(k, 40));
    if (pick.length) city.apply("plat", pick, s.zoning ? ZONE.R : 0);
  }
  if (s.zoning) zoneForWork(city);
  // A school, a station and a hospital where the most people are without one.
  if (city.month === 2 && s.pop >= 6000) {
    city.usa.buildings.forEach((b, k) => {
      if (!b.service || city.year < b.year) return;
      if ((s.stat.cov?.[b.service] ?? 1) > 0.86) return;
      const bit = { schools: 1, safety: 2, health: 4 }[b.service];
      let best = -1, bp = 0;
      for (let i = 0; i < city.n2; i++) {
        if (city.cover[i] & bit || city.use[i] !== USE.R || city.bld[i] || city.water[i] || city.pop[i] < 1) continue;
        let p = 0; // people this building would newly reach, sampled on a coarse ring
        const x = i % n, y = (i / n) | 0, r = b.radius;
        for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) {
          const xx = x + dx, yy = y + dy;
          if (city.inMap(xx, yy) && !(city.cover[yy * n + xx] & bit)) p += city.pop[yy * n + xx];
        }
        if (p > bp) { bp = p; best = i; }
      }
      if (best >= 0 && city.apply("build", [best], k).ok) city._yearly(true);
    });
  }
}

// A zoned city builds shops and works only on land zoned for them, so the council keeps a few good empty lots of each.
function zoneForWork(city) {
  const auto = city.has("automobile"), want = 6;
  const uses = [[ZONE.C, (i) => city.scoreC(i, auto)], [ZONE.I, (i) => city.scoreI(i, auto)]];
  const ready = { [ZONE.C]: 0, [ZONE.I]: 0 }, spare = [];
  for (let i = 0; i < city.n2; i++) {
    if (!city.plat[i] || city.use[i] !== USE.EMPTY || city.wip[i]) continue;
    const z = city.zone[i];
    if (z === ZONE.C || z === ZONE.I) { if (uses[z === ZONE.C ? 0 : 1][1](i) > 0.02) ready[z]++; }
    else if (z !== ZONE.R_LOW) spare.push(i);
  }
  const taken = new Set();
  for (const [z, score] of uses) {
    if (ready[z] >= want) continue;
    const pick = spare.filter((i) => !taken.has(i)).map((i) => [score(i), i]).filter((c) => c[0] > 0.02)
      .sort((a, b) => b[0] - a[0]).slice(0, want - ready[z]).map((c) => c[1]);
    if (!pick.length) continue;
    for (const i of pick) taken.add(i);
    city.apply("zone", pick, z);
  }
}
