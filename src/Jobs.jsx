import React from "react";
import Bookmark from "lucide-react/icons/bookmark";
import Check from "lucide-react/icons/check";
import ArrowUpRight from "lucide-react/icons/arrow-up-right";
import Plus from "lucide-react/icons/plus";
import FilePenLine from "lucide-react/icons/file-pen-line";
import { key, pct, unique } from "./model";
import { open } from "./native";
export function Save({ s, set, j }) {
  const yes = s.saved.includes(j.k);
  return (
    <button
      aria-pressed={yes}
      aria-label={(yes ? "Unsave " : "Save ") + j.role}
      className={yes ? "selected" : ""}
      onClick={() =>
        set({
          ...s,
          saved: yes
            ? s.saved.filter((k) => !j.aliases.includes(k))
            : [...s.saved, j.k],
        })
      }
    >
      <Bookmark fill={yes ? "currentColor" : "none"} />
    </button>
  );
}
export function Row({ j, s, set, inspect, fresh }) {
  return (
    <article className="row">
      <button className="job" onClick={() => inspect(j.k)}>
        <span className="score">{pct(j.percent)}</span>
        <span>
          {fresh && <small>New · </small>}
          <b>{j.role}</b>
          {j.unclear && j.percent !== null && <small> · Check skills</small>}
          <br />
          {[
            j.company,
            j.location,
            j.remote ? "Remote" : "",
            j.pay && [j.currency, j.pay].join(" "),
            j.archived ? "Archived" : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </button>
      <Save {...{ j, s, set }} />
    </article>
  );
}
export function Details({ j, s, set, edit, remove, notify }) {
  return (
    <>
      <div className="between">
        <small>{j.origins.join(" · ")}</small>
        <Save {...{ j, s, set }} />
      </div>
      <h2>{j.role}</h2>
      <p>
        {[
          j.company,
          j.location,
          j.remote ? "Remote" : "",
          j.contract,
          j.language,
          j.pay && [j.currency, j.pay].join(" "),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <h2>{pct(j.percent)}</h2>
      <p>
        {j.need.length
          ? j.need.length -
            j.gaps.length +
            " of " +
            j.need.length +
            " required skills confirmed. Rounded down."
          : "Add the required skills to calculate a match."}
      </p>
      {j.unclear && (
        <p className="warn">Check requirements against the listing.</p>
      )}
      <div className="tags">
        {j.need.map((x) =>
          j.gaps.includes(x) ? (
            <button
              key={x}
              onClick={() => set({ ...s, skills: unique([...s.skills, x]) })}
            >
              <Plus />
              Confirm {x}
            </button>
          ) : (
            <span className="chip ok" key={x}>
              <Check />
              {x}
            </span>
          ),
        )}
      </div>
      {s.notes
        .filter(
          (n) =>
            n.type === "skill" &&
            n.status !== "dismissed" &&
            j.need.some((x) => key(x) === key(n.label)),
        )
        .map((n) => (
          <p key={n.id}>
            {n.label} · {n.status} · {n.source}
            <br />
            {n.text}
          </p>
        ))}
      <div className="tags">
        <button onClick={edit}>
          <FilePenLine />
          Review job
        </button>
        {j.urls.map((u, i) => (
          <button
            key={u}
            onClick={() =>
              Promise.resolve(open(u)).catch((e) => notify(String(e)))
            }
          >
            {new URL(u).hostname}
            <ArrowUpRight />
          </button>
        ))}
        {remove && <button onClick={remove}>Remove manual entries</button>}
      </div>
      <p className="description">{j.text}</p>
    </>
  );
}
export function Matrix({ jobs, s, inspect }) {
  return (
    <article className="matrix">
      <small>Compare saved</small>
      <p>✓ Confirmed · + Missing · — Not required</p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Skill</th>
              {jobs.map((j) => (
                <th key={j.k}>
                  <button onClick={() => inspect(j.k)}>
                    {j.company} · {j.role} · {pct(j.percent)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {unique(jobs.flatMap((j) => j.need)).map((x) => (
              <tr key={x}>
                <th>{x}</th>
                {jobs.map((j) => (
                  <td key={j.k}>
                    {!j.need.some((n) => key(n) === key(x))
                      ? "—"
                      : s.skills.some((n) => key(n) === key(x))
                        ? "✓"
                        : "+"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
