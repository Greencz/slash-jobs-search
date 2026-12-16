import React, { useState } from "react";
import Check from "lucide-react/icons/check";
import Orbit from "lucide-react/icons/orbit";
import List from "lucide-react/icons/list";
import Undo2 from "lucide-react/icons/undo-2";
import ChevronLeft from "lucide-react/icons/chevron-left";
import ChevronRight from "lucide-react/icons/chevron-right";
import { key, pct, scope, clusters, score, unique } from "./model";
export default function Sky({ s, set, jobs, q, inspect }) {
  const [local, filter] = useState(false),
    [list, toggle] = useState(false),
    [focus, select] = useState(""),
    [page, move] = useState(0);
  const visible = scope(jobs, local ? q : null),
    graded = visible.filter((j) => j.percent != null),
    unknown = visible.filter((j) => j.percent == null);
  const groups = clusters(graded);
  const overview = { skill: "All jobs", jobs: graded },
    chosen = groups.find((g) => key(g.skill) === key(focus)) || overview;
  const skill = chosen?.skill,
    have = s.skills.some((x) => key(x) === key(skill));
  const related = chosen?.jobs || [],
    projected = have
      ? s.skills.filter((x) => key(x) !== key(skill))
      : unique([...s.skills, skill]);
  const n = Math.min(page, Math.max(0, Math.ceil(related.length / 6) - 1));
  const positions = related.slice(n * 6, n * 6 + 6).map((j, i, a) => ({
    j,
    x: 50 + 32 * Math.sin((i * Math.PI * 2) / a.length),
    y: 50 - 36 * Math.cos((i * Math.PI * 2) / a.length),
  }));
  const pass = (j) => j.passes.some((x) => !local || x.id === q.id);
  function change() {
    set({
      ...s,
      skills: projected,
      notes: s.notes.map((x) =>
        have &&
        x.status === "confirmed" &&
        x.type === "skill" &&
        key(x.label) === key(skill)
          ? { ...x, status: "pending", own: false }
          : x,
      ),
    });
    select(skill);
  }
  const show = (j) => (
    <button key={j.k} className="job" onClick={() => inspect(j.k)}>
      <span>
        <b>{j.company}</b>
        <br />
        {j.role}
        {!pass(j) && j.percent != null ? " · Below cutoff" : ""}
      </span>
      <strong>
        {pct(j.percent)}
        {!list &&
          chosen !== overview &&
          " → " + pct(score(j.need, projected).percent)}
      </strong>
    </button>
  );
  return (
    <>
      <div className="between">
        <div>
          <b>
            {visible.length} distinct {visible.length === 1 ? "job" : "jobs"} ·{" "}
            {groups.length} {groups.length === 1 ? "skill" : "skills"}
          </b>
          <p>Includes matches below the inbox cutoff.</p>
        </div>
        <div className="line">
          <select
            aria-label="Map scope"
            value={local ? "one" : "all"}
            onChange={(e) => {
              filter(e.target.value === "one");
              move(0);
            }}
          >
            <option value="all">All searches</option>
            <option value="one">{q.name} only</option>
          </select>
          <button onClick={() => toggle(!list)}>
            {list ? <Orbit /> : <List />}
            {list ? "Map" : "List"}
          </button>
        </div>
      </div>
      {!visible.length && (
        <article>
          Add a job or broaden your search to see connections here.
        </article>
      )}
      {list
        ? graded.map(show)
        : graded.length > 0 && (
            <div className="grid skygrid">
              <article className="sky">
                <div className="between">
                  <small>Shared skills</small>
                  <span>Dashed ring · below cutoff</span>
                </div>
                <div className="tags">
                  <button
                    className={chosen === overview ? "selected" : ""}
                    onClick={() => {
                      select("");
                      move(0);
                    }}
                  >
                    All jobs
                  </button>
                  {groups.map((g) => (
                    <button
                      className={skill === g.skill ? "selected" : ""}
                      key={g.skill}
                      onClick={() => {
                        select(g.skill);
                        move(0);
                      }}
                    >
                      {g.skill} · {g.jobs.length}
                    </button>
                  ))}
                </div>
                <div className="space">
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    {positions.map(({ j, x, y }) => (
                      <path
                        key={j.k}
                        d={"M50 50L" + x + " " + y}
                        stroke={pass(j) ? "#bafa96" : "#74999c"}
                        strokeDasharray={pass(j) ? "" : "4 4"}
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                  </svg>
                  <b className="sun">{skill}</b>
                  {positions.map(({ j, x, y }) => (
                    <button
                      key={j.k}
                      title={j.company + " · " + j.role}
                      style={{ left: x + "%", top: y + "%" }}
                      className={"star " + (pass(j) ? "bright" : "")}
                      onClick={() => inspect(j.k)}
                    >
                      <strong>
                        {pct(j.percent)}
                        {chosen !== overview
                          ? " → " + pct(score(j.need, projected).percent)
                          : ""}
                      </strong>
                      <span>{j.company}</span>
                    </button>
                  ))}
                </div>
                {related.length > 6 && (
                  <div className="between">
                    <button
                      aria-label="Previous jobs"
                      disabled={!n}
                      onClick={() => move(n - 1)}
                    >
                      <ChevronLeft />
                    </button>
                    {n + 1} / {Math.ceil(related.length / 6)}
                    <button
                      aria-label="Next jobs"
                      disabled={(n + 1) * 6 >= related.length}
                      onClick={() => move(n + 1)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                )}
              </article>
              <article>
                {chosen === overview ? (
                  <>
                    <small>Across shared skills</small>
                    <h2>
                      {graded.length} scored{" "}
                      {graded.length === 1 ? "job" : "jobs"}
                    </h2>
                    <p>
                      Select a skill on the map to highlight the jobs it
                      connects and preview their new scores.
                    </p>
                    {related.map(show)}
                  </>
                ) : (
                  <>
                    <small>Preview · {have ? "Remove" : "Confirm"}</small>
                    <h2>
                      {skill} · {related.length}{" "}
                      {related.length === 1 ? "job" : "jobs"}
                    </h2>
                    <p>Current match → projected match</p>
                    {s.notes
                      .filter(
                        (n) =>
                          n.type === "skill" &&
                          key(n.label) === key(skill) &&
                          n.status !== "dismissed",
                      )
                      .slice(0, 2)
                      .map((n) => (
                        <p key={n.id}>
                          “{n.text}” · {n.source}
                        </p>
                      ))}
                    <button className="primary" onClick={change}>
                      {have ? <Undo2 /> : <Check />}
                      {have ? "Remove" : "Confirm"} {skill}
                    </button>
                    {related.map(show)}
                  </>
                )}
              </article>
            </div>
          )}
      {unknown.length > 0 && (
        <article>
          <h2>Unscored · {unknown.length}</h2>
          <p>Check required skills to place these on the map.</p>
          {unknown.map((j) => (
            <button className="job" key={j.k} onClick={() => inspect(j.k)}>
              {j.company} · {j.role}
            </button>
          ))}
        </article>
      )}
    </>
  );
}
