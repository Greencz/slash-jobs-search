import { jobsFor, link } from "./model.js";

export function sync(state, source, rows, error = "", now = Date.now()) {
  if (!state.sources.some((x) => x.id === source.id)) return state;
  const sources = state.sources.map((x) =>
    x.id === source.id
      ? { ...x, attempt: now, error, last: error ? x.last : now }
      : x,
  );
  if (error) return { ...state, sources };
  const old = jobsFor(state);
  const fresh = new Set(rows.map((j) => link(j.url)));
  const keep = state.jobs
    .filter(
      (j) =>
        j.source !== source.id ||
        (!fresh.has(link(j.url)) && state.saved.includes(link(j.url))),
    )
    .map((j) => (j.source === source.id ? { ...j, archived: true } : j));
  const next = { ...state, sources, jobs: [...keep, ...rows] };
  const before = new Set(
    old.flatMap((j) => j.passes.map((q) => q.id + "|" + j.k)),
  );
  const added = jobsFor(next).flatMap((j) =>
    j.passes
      .filter((q) => !before.has(q.id + "|" + j.k))
      .map((q) => ({ search: q.id, k: j.k })),
  );
  return { ...next, alerts: [...added, ...state.alerts].slice(0, 500) };
}
