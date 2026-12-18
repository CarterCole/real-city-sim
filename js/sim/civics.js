// City hall: the ordinances a council can pass, and the advisers and residents who complain.
// The history council passes none, so none of this moves the replay of the real city.

export const passed = (city) => (city.usa.ordinances || []).filter((o) => city.s.ord?.[o.id] && city.year >= o.from);
const sum = (city, key) => passed(city).reduce((a, o) => a + (o[key] || 0), 0);
const product = (city, key) => passed(city).reduce((a, o) => a * (o[key] ?? 1), 1);

export const growth = (city) => sum(city, "growth");
export const revenueMult = (city) => 1 + sum(city, "revenue");
export const costShare = (city) => sum(city, "cost");
export const demandMult = (city, kind) => product(city, kind);
export const nuisanceMult = (city) => product(city, "nuisance");

const pct = (v) => `${Math.round(v * 100)}%`;

// Who is unhappy, worst first. Each says what would put it right.
export function advisers(city) {
  const s = city.s, st = s.stat, out = [];
  const say = (who, weight, text) => out.push({ who, weight, text });
  const limit = city.debtLimit();
  if (s.money < -0.8 * limit) say("Treasurer", 3, "We are close to the most anyone will lend us. Raise the tax rate or cut a department, and start nothing new.");
  else if (s.money < -0.4 * limit) say("Treasurer", 1.5, "The bonds are mounting. Interest is eating money that could pave streets.");
  else if (s.money > (st.rev || 0) * 2 && s.tax > city.usa.services.tax_default) say("Treasurer", 0.6, "There is money in the vault and the tax rate is above the habit of the country. Lower it and people will come.");
  if (s.pop > 2000) {
    for (const [key, svc, who, place] of [["safety", "safety", "Chief of police and fire", "a police or fire station"], ["health", "health", "Health officer", "a hospital or clinic"], ["schools", "schools", "School superintendent", "a school"]]) {
      const cov = st.cov?.[key] ?? 1;
      if (cov < 0.6) say(who, 2 - cov, `Only ${pct(cov)} of residents live within reach of ${place}. Build more where the lens shows red.`);
      else if (s.svc[svc] < 0.9) say(who, 1 - s.svc[svc], `My department runs on ${pct(s.svc[svc])} of what it needs. It shows.`);
    }
    if (s.svc.works < 0.9) say("City engineer", 1 - s.svc.works, "Streets and drains are being let go. Blocks are running down.");
  }
  // one engineer, one letter: everything that is short goes in it
  const kinds = [["power", "power"], ["water", "water"], ["sewage", "sewers"]];
  const short = kinds.filter(([k]) => (s.util?.short?.[k] || 0) > 0.03);
  const tight = s.council === "off" ? kinds.filter(([k]) => (s.util?.cap?.[k] || 0) > 0 && (s.util.dem?.[k] || 0) > s.util.cap[k] * 0.9) : [];
  if (short.length) {
    const more = short.filter(([k]) => (s.util.cap[k] || 0) < (s.util.dem[k] || 0)).map(([, n]) => n);
    say("Utilities engineer", 2 + Math.max(...short.map(([k]) => s.util.short[k])), `Going without: ${short.map(([k, n]) => `${n} ${pct(s.util.short[k])}`).join(", ")}. ${more.length ? `We need more plant for ${more.join(" and ")}.` : "The plants can cope; the lines and mains do not reach everyone."}`);
  } else if (tight.length) say("Utilities engineer", 0.8, `The ${tight.map(([, n]) => n).join(" and ")} plants are nearly at their limit. Order the next one now.`);
  const lots = (st.roomR || 0) + (st.vacantR ?? st.vacant ?? 0) * 600;
  if ((st.shortage || 0) > 0.05) say("City planner", 2, "Families are leaving because there is nowhere to build. Open more land.");
  else if (lots < (city._want || 0) * 8) say("City planner", 0.9, "The lots are running out. Open land before the newcomers give up.");
  if ((st.crowded || 0) > s.pop * 0.08) say("City planner", 1.2, "Blocks near town are packed two families to a room. People need a faster way to work.");
  if (city.has("automobile") && (st.congestion || 0) > 1) say("Traffic engineer", st.congestion - 0.4, "The roads are jammed. Build the next freeway or transit line.");
  if ((st.floodIdx || 0) > 0.012) say("Drainage district", 1.6, "Too many homes sit where the water goes. Look at the flood lens before opening more land.");
  if ((st.nuisR || 0) > 0.35) say("Health officer", 0.7, "Smoke and noise hang over the houses. Keep works and freeways away from homes.");
  out.sort((a, b) => b.weight - a.weight);
  return out;
}
