// What players do, counted on the public site by carterlitics. The published page loads its
// /_c/c.js in anonymous mode (tools/stage_site.py adds the tag); the local server, the
// desktop app and a fork have no window.cl, so nothing is sent from them. Only game facts
// go out: which city, the game year, what was clicked. The README lists every event.

export function track(name, props) {
  try { window.cl?.("track", name, props); } catch { /* counting must never break the game */ }
}

// The same, stamped with the city and the game year.
export const trackIn = (city, name, props) => track(name, { city: city.pack.id, year: city.year, ...props });

// A link off the site (the Almanac's sources): the host and path, never the query.
if (typeof document !== "undefined") document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[href]");
  if (!a) return;
  let url;
  try { url = new URL(a.href); } catch { return; }
  if (url.protocol.startsWith("http") && url.origin !== location.origin) track("outbound", { host: url.hostname, href: url.origin + url.pathname });
});
