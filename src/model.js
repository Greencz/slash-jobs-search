export const key = (x) =>
  String(x ?? "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
export const unique = (xs) => [
  ...new Map(
    xs.filter((x) => key(x)).map((x) => [key(x), String(x).trim()]),
  ).values(),
];
export const split = (s) => unique(String(s || "").split(/[,;\n|]/));
export const id = () => crypto.randomUUID();
export const search = () => ({
  id: id(),
  name: "All roles",
  role: "",
  location: "",
  remote: false,
  pay: "",
  language: "",
  contract: "",
  cutoff: 0,
});
export const blank = () => ({
  searches: [search()],
  jobs: [],
  sources: [],
  saved: [],
  history: [],
  skills: [],
  habits: [],
  notes: [],
  edits: {},
  alerts: [],
  agents: {},
});
export function link(s) {
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" || u.username || u.password) return "";
    u.hash = "";
    for (const k of [...u.searchParams.keys()])
      if (/^(utm_.*|ref|source|gh_src|trackingId)$/i.test(k))
        u.searchParams.delete(k);
    return u.href;
  } catch {
    return "";
  }
}
export function fits(j, q) {
  return (
    ["role", "location", "contract", "language"].every((k) =>
      key(j[k]).includes(key(q[k])),
    ) &&
    (!q.remote || j.remote) &&
    (!q.pay || Number(j.pay) >= Number(q.pay))
  );
}
export function score(req, skills) {
  const need = unique(req),
    have = new Set(skills.map(key)),
    gaps = need.filter((x) => !have.has(key(x)));
  return {
    need,
    gaps,
    percent: need.length
      ? Math.floor((100 * (need.length - gaps.length)) / need.length)
      : null,
  };
}
export const pct = (x) => (x == null ? "Unscored" : x + "%");
// A later listing can connect two groups through its URL and its role.
function groupJobs(rows) {
  const aliases = new Map(),
    parents = rows.map((_, i) => i);
  function root(i) {
    while (parents[i] !== i) {
      parents[i] = parents[parents[i]];
      i = parents[i];
    }
    return i;
  }
  rows.forEach((job, i) => {
    const sig = [job.company, job.role, job.location].map(key).join("\n");
    for (const alias of [sig, link(job.url)]) {
      if (!alias) continue;
      if (aliases.has(alias)) parents[root(i)] = root(aliases.get(alias));
      else aliases.set(alias, i);
    }
  });
  const groups = new Map();
  rows.forEach((row, i) => {
    const r = root(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(row);
  });
  return [...groups.values()];
}
export function jobsFor(state) {
  const saved = new Set(state.saved);
  return groupJobs(state.jobs)
    .map((group) => {
      const current = group.filter((row) => !row.archived);
      const active = current.length ? current : group;
      const aliases = [...new Set(group.map((row) => link(row.url) || row.id))];
      const j = {
        ...active[0],
        aliases,
        urls: [...new Set(group.map((row) => link(row.url)).filter(Boolean))],
        origins: unique(group.map((row) => row.source || "Manual")),
        req: unique(active.flatMap((row) => row.req)),
        unclear: active.some((row) => row.unclear),
      };
      const edited = aliases.find((a) => Object.hasOwn(state.edits, a));
      const k = aliases.find((a) => saved.has(a)) || edited || aliases[0];
      const edit = state.edits[k] || state.edits[edited];
      const updated = { ...j, ...edit };
      const searches = state.searches.filter((q) => fits(updated, q));
      const s = score(updated.req, state.skills);
      if (updated.archived) searches.length = 0;
      return {
        ...updated,
        k,
        searches,
        ...s,
        passes: searches.filter(
          (q) => s.percent != null && s.percent >= q.cutoff,
        ),
      };
    })
    .sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1));
}
export const scope = (jobs, q) =>
  jobs.filter((j) => j.searches.some((s) => !q || s.id === q.id));
export const inbox = (jobs, q) =>
  jobs.filter((j) => j.passes.some((s) => s.id === q.id));
export function clusters(jobs) {
  const groups = new Map();
  for (const j of jobs)
    for (const skill of j.need) {
      const k = key(skill);
      if (!groups.has(k)) groups.set(k, { skill, jobs: [] });
      groups.get(k).jobs.push(j);
    }
  return [...groups.values()].sort((a, b) => b.jobs.length - a.jobs.length);
}
// Explicitly re-entering an imported skill transfers ownership to the profile.
export function manual(state, field, labels) {
  const values = new Set(labels.map(key));
  const type = field === "skills" ? "skill" : "habit";
  return {
    ...state,
    [field]: unique([...state[field], ...labels]),
    notes: state.notes.map((n) =>
      n.own && n.type === type && values.has(key(n.label))
        ? { ...n, own: false }
        : n,
    ),
  };
}
export function review(state, n, action, value) {
  const field = n.type === "habit" ? "habits" : "skills";
  const arr = state[field];
  const label = value?.trim() || n.label;
  const also = state.notes.find(
    (x) =>
      x.id !== n.id &&
      x.type === n.type &&
      x.status === "confirmed" &&
      key(x.label) === key(n.label),
  );
  const own = action === "confirmed" && !arr.some((x) => key(x) === key(label));
  return {
    ...state,
    [field]:
      action === "confirmed"
        ? unique([...arr, label])
        : n.own && !also
          ? arr.filter((x) => key(x) !== key(n.label))
          : arr,
    notes: state.notes.map((x) =>
      x.id === n.id
        ? { ...n, label, status: action, own }
        : n.own && x === also
          ? { ...x, own: true }
          : x,
    ),
  };
}
export function redact(s) {
  return s.replace(
    /(?:https?:\/\/|www\.)\S+|\S+@\S+|(?:[A-Za-z]:[\\/]|\/(?:home|Users|var|mnt)\/)\S+|(?:\+?\d[\s().-]*){8,}|(?:sk-|gh[pousr]_|github_pat_|AKIA|Bearer\s+)\S+|(?:password|token|key|secret)\s*[:=]\s*\S+|[A-Za-z0-9_-]{32,}/gi,
    "[redacted]",
  );
}
export function approval(config, excerpt) {
  return JSON.stringify([
    config.provider,
    config.model,
    config.effort,
    config.allowed,
    excerpt,
  ]);
}
export function permitted(config, excerpt, receipt) {
  return (
    config.connected === true &&
    config.allowed === true &&
    excerpt.trim().length > 0 &&
    excerpt.length <= 4000 &&
    redact(excerpt) === excerpt &&
    receipt === approval(config, excerpt)
  );
}
