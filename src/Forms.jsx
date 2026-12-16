import React, { useState } from "react";
import { id, search, split, link, key } from "./model";
import { requirements } from "./imports";
import { installed } from "./native";
import RefreshCw from "lucide-react/icons/refresh-cw";
import Plus from "lucide-react/icons/plus";
function Fields({ value, edit, job }) {
  return (
    <>
      <div className="fields">
        {[
          ...(job ? ["company"] : ["name"]),
          "role",
          "location",
          "contract",
          "language",
          "pay",
          ...(job ? ["currency"] : []),
        ].map((k) => (
          <label key={k}>
            {k === "pay" ? "Minimum pay" : k}
            <input
              name={k}
              value={value[k] ?? ""}
              type={k === "pay" ? "number" : "text"}
              min={k === "pay" ? 0 : undefined}
              required={
                k === "name" || (job && ["company", "role"].includes(k))
              }
              onChange={(e) => edit({ ...value, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <label className="line">
        <input
          type="checkbox"
          checked={!!value.remote}
          onChange={(e) => edit({ ...value, remote: e.target.checked })}
        />
        {job ? "Remote eligible" : "Remote only"}
      </label>
    </>
  );
}
export function SearchForm({ s, set, q, choose, close }) {
  const [value, edit] = useState(q || search());
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        set({
          ...s,
          searches: q
            ? s.searches.map((x) => (x.id === q.id ? value : x))
            : [...s.searches, value],
        });
        choose(value.id);
        close();
      }}
    >
      <h2>{q ? "Edit search" : "New search"}</h2>
      <p>
        Filters apply to all imported jobs. Blank fields match anything. Pay
        uses reported amounts without currency or time conversion.
      </p>
      <Fields {...{ value, edit }} />
      <label>
        Minimum match (%)
        <input
          type="number"
          min="0"
          max="100"
          required
          value={value.cutoff}
          onChange={(e) => edit({ ...value, cutoff: Number(e.target.value) })}
        />
      </label>
      <div className="tags">
        <button className="primary">Save search</button>
        {q && s.searches.length > 1 && (
          <button
            type="button"
            onClick={() => {
              set({ ...s, searches: s.searches.filter((x) => x.id !== q.id) });
              close();
            }}
          >
            Delete search
          </button>
        )}
      </div>
    </form>
  );
}
export function JobForm({ s, set, j, close }) {
  const [value, edit] = useState(
    j
      ? { ...j, required: j.need.join(", ") }
      : { url: "", text: "", required: "" },
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const {
          company,
          role,
          location,
          contract,
          language,
          pay,
          currency,
          remote,
          text,
        } = value;
        const item = {
          company,
          role,
          location,
          contract,
          language,
          pay,
          currency,
          remote,
          text,
          req: split(value.required),
          unclear: !value.required.trim(),
        };
        if (j)
          set({
            ...s,
            edits: {
              ...s.edits,
              ...Object.fromEntries(j.aliases.map((alias) => [alias, item])),
            },
          });
        else
          set({
            ...s,
            jobs: [...s.jobs, { ...item, id: id(), url: link(value.url) }],
          });
        close();
      }}
    >
      <h2>{j ? "Review job" : "Add a job"}</h2>
      <p>
        Paste a listing and its original link. List only skills explicitly
        required.
      </p>
      {!j && (
        <label>
          Original URL
          <input
            type="url"
            pattern="https://.+"
            placeholder="https://"
            value={value.url}
            onChange={(e) => edit({ ...value, url: e.target.value })}
          />
        </label>
      )}
      <Fields {...{ value, edit, job: true }} />
      <label>
        Description
        <textarea
          value={value.text}
          onChange={(e) => edit({ ...value, text: e.target.value })}
          onBlur={(e) =>
            edit({
              ...value,
              required:
                value.required || requirements(e.target.value).join(", "),
            })
          }
        />
      </label>
      <label>
        Required skills
        <input
          name="requirements"
          placeholder="Separate with commas"
          value={value.required}
          onChange={(e) => edit({ ...value, required: e.target.value })}
        />
      </label>
      <button className="primary">{j ? "Save changes" : "Add job"}</button>
    </form>
  );
}
export function Sources({ s, set, refresh, add, notify }) {
  const [kind, pick] = useState("Arbeitnow"),
    [board, edit] = useState(""),
    [interval, schedule] = useState(0);
  return (
    <div className="grid">
      <article>
        <h2>Find openings</h2>
        <p>
          Connect an employer board or browse the latest regional and remote
          listings from Arbeitnow. Filters run locally.
        </p>
        {!installed && (
          <p className="warn">
            Live refresh requires the installed app. You can paste jobs in this
            preview.
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const src = {
              id: kind + (kind === "Arbeitnow" ? "" : " · " + board),
              board: kind === "Arbeitnow" ? "" : board,
              kind,
              interval,
            };
            if (s.sources.some((x) => x.id === src.id))
              return notify("Already connected.");
            set({ ...s, sources: [...s.sources, src] });
            refresh(src);
          }}
        >
          <label>
            Source
            <select value={kind} onChange={(e) => pick(e.target.value)}>
              {["Arbeitnow", "Greenhouse", "Lever", "Lever EU", "Ashby"].map(
                (x) => (
                  <option key={x}>{x}</option>
                ),
              )}
            </select>
          </label>
          {kind !== "Arbeitnow" && (
            <label>
              Board name from employer URL
              <input
                required
                pattern={"[a-zA-Z0-9_\\-]+"}
                placeholder="Board slug"
                value={board}
                onChange={(e) => edit(e.target.value)}
              />
            </label>
          )}
          <label>
            Refresh while open
            <select
              value={interval}
              onChange={(e) => schedule(+e.target.value)}
            >
              <option value="0">Manually</option>
              <option value="6">Every 6 hours</option>
              <option value="24">Daily</option>
            </select>
          </label>
          <button className="primary" disabled={!installed}>
            <Plus />
            Connect source
          </button>
        </form>
        <button onClick={add}>Paste a listing</button>
      </article>
      <div>
        <h2>Connected · {s.sources.length}</h2>
        {s.sources.map((x) => (
          <article key={x.id}>
            <b>{x.id}</b>
            <p>
              {x.error || x.last ? "" : "Connecting…"}
              {x.last &&
                "Last success " + new Date(x.last).toLocaleString()}{" "}
              {x.interval ? " · Every " + x.interval + " h" : ""}
            </p>
            <p>{s.jobs.filter((j) => j.source === x.id).length} listings</p>
            {(x.error || Date.now() - x.last > 86400000) && (
              <p className="warn">
                Stale · {x.error || "Refresh to check availability"}
              </p>
            )}
            <div className="tags">
              <button onClick={() => refresh(x)}>
                <RefreshCw />
                Refresh
              </button>
              <button
                onClick={() =>
                  set({
                    ...s,
                    sources: s.sources.filter((y) => y.id !== x.id),
                    jobs: s.jobs
                      .filter(
                        (j) => j.source !== x.id || s.saved.includes(j.url),
                      )
                      .map((j) =>
                        j.source === x.id
                          ? { ...j, source: "Archived", archived: true }
                          : j,
                      ),
                  })
                }
              >
                Remove source
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
