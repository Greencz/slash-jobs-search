import React, { useState, useEffect, useRef } from "react";
import Check from "lucide-react/icons/check";
import X from "lucide-react/icons/x";
import LockKeyhole from "lucide-react/icons/lock-keyhole";
import Undo2 from "lucide-react/icons/undo-2";
import {
  unique,
  split,
  key,
  id,
  review,
  redact,
  approval,
  permitted,
  manual,
} from "./model";
import { collect, readFile, integrate } from "./imports";
import { agent, desktop, backup } from "./native";

export function Tags({ s, set, field }) {
  const [value, edit] = useState("");
  function add(e) {
    e.preventDefault();
    if (!value.trim()) return;
    set(manual(s, field, split(value)));
    edit("");
  }
  return (
    <>
      <form className="line" onSubmit={add}>
        <input
          aria-label={field}
          placeholder={
            field === "skills"
              ? "Add skills, separated by commas"
              : "Add a work habit"
          }
          value={value}
          onChange={(e) => edit(e.target.value)}
        />
        <button className="primary">Add</button>
      </form>
      <div className="tags">
        {s[field].map((x) => (
          <button
            key={x}
            className="chip ok"
            title={"Remove " + x}
            onClick={() =>
              set({
                ...s,
                [field]: s[field].filter((y) => y !== x),
                notes: s.notes.map((n) =>
                  n.status === "confirmed" &&
                  key(n.label) === key(x) &&
                  n.type === (field === "skills" ? "skill" : "habit")
                    ? { ...n, status: "pending", own: false }
                    : n,
                ),
              })
            }
          >
            {x}
            <X size={14} />
          </button>
        ))}
      </div>
    </>
  );
}
function Experience({ s, set, r }) {
  const [draft, edit] = useState(r || { role: "", company: "", dates: "" });
  const clash = s.history.filter(
    (x) =>
      x.id !== r?.id && key(x.company) === key(draft.company) && !x.pending,
  );
  return (
    <form
      className="section"
      onSubmit={(e) => {
        e.preventDefault();
        const item = { ...draft, id: r?.id || id(), pending: false };
        set({
          ...s,
          history: r
            ? s.history.map((x) => (x.id === r.id ? item : x))
            : [item, ...s.history],
        });
        if (!r) edit({ company: "", role: "", dates: "" });
      }}
    >
      {r?.pending && <p>Review import · {r.source}</p>}
      {clash.length > 0 && (
        <p className="warn">
          Check dates and titles against{" "}
          {clash.map((x) => x.role + " " + x.dates).join(", ")}. Saving keeps
          both.
        </p>
      )}
      <div className="fields">
        {["company", "role", "dates"].map((k) => (
          <label key={k}>
            {k}
            <input
              value={draft[k]}
              required
              onChange={(e) => edit({ ...draft, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <div className="tags">
        <button>{r ? "Save entry" : "Add position"}</button>
        {r && (
          <button
            type="button"
            onClick={() =>
              set({ ...s, history: s.history.filter((x) => x.id !== r.id) })
            }
          >
            Remove
          </button>
        )}
      </div>
    </form>
  );
}
export function Profile({ s, set, go, notify, erase, agentBusy }) {
  const [wipe, confirm] = useState(false);
  return (
    <div className="grid">
      <div>
        <article>
          <h2>Confirmed skills</h2>
          <p>Only these count toward a job match.</p>
          <Tags {...{ s, set }} field="skills" />
        </article>
        <article>
          <h2>Work habits</h2>
          <p>For reflection only. These never change a score.</p>
          <Tags {...{ s, set }} field="habits" />
        </article>
        <article>
          <h2>Local data</h2>
          <p>Exports include evidence and job details. Store them privately.</p>
          <div className="tags">
            <button
              onClick={() =>
                Promise.resolve(backup(s)).catch((e) => notify(String(e)))
              }
            >
              Export JSON
            </button>
            <button onClick={() => confirm(!wipe)}>
              {wipe ? "Cancel" : "Erase local data"}
            </button>
          </div>
          {wipe && (
            <p>
              Erase searches, history and evidence? Disconnect signed-in agents
              first to revoke their sessions.{" "}
              <button
                disabled={
                  agentBusy || Object.values(s.agents).some((x) => x.connected)
                }
                onClick={erase}
              >
                Confirm erase
              </button>
            </p>
          )}
        </article>
      </div>
      <article>
        <div className="between">
          <h2>Work history</h2>
          <button onClick={() => go("Evidence")}>Import CV</button>
        </div>
        <Experience {...{ s, set }} />
        {s.history.map((r) => (
          <Experience key={r.id} {...{ r, s, set }} />
        ))}
      </article>
    </div>
  );
}
function Note({ n, s, set, send }) {
  const [value, edit] = useState(n.label);
  const change = (action) => set(review(s, n, action, value));
  return (
    <article>
      <small>
        {n.type} · {n.source} {n.date}
      </small>
      <p>{n.text}</p>
      {n.status === "pending" ? (
        <>
          <label>
            Suggested {n.type}
            <input value={value} onChange={(e) => edit(e.target.value)} />
          </label>
          <div className="tags">
            <button
              className="primary"
              disabled={!value.trim()}
              onClick={() => change("confirmed")}
            >
              <Check />
              Confirm
            </button>
            <button onClick={() => change("dismissed")}>Dismiss</button>
            {desktop && (
              <button onClick={() => send(n.text)}>Review with agent</button>
            )}
          </div>
        </>
      ) : (
        <div className="between">
          <b>
            {n.label} · {n.status}
          </b>
          <button onClick={() => change("pending")}>
            <Undo2 />
            Undo
          </button>
        </div>
      )}
      <button
        className="text"
        onClick={() =>
          set({ ...s, notes: s.notes.filter((x) => x.id !== n.id) })
        }
      >
        Remove evidence
      </button>
    </article>
  );
}
export function Evidence({ s, set, notify, send }) {
  const [kind, pick] = useState("chat"),
    [result, report] = useState(""),
    [raw, edit] = useState("");
  const active = useRef(true);
  useEffect(
    () => () => {
      active.current = false;
    },
    [],
  );
  async function importFiles(files) {
    try {
      const batch = [],
        terms = unique(s.jobs.flatMap((j) => j.req));
      for (const f of files) {
        if (!active.current) return;
        if (!/\.(txt|md|json|jsonl|csv|pdf|docx)$/i.test(f.name)) continue;
        if (kind === "chat" && !/\.(json|jsonl|txt|md)$/i.test(f.name))
          continue;
        batch.push(collect(await readFile(f), f.name, kind, terms));
      }
      if (!active.current) return;
      set((prev) => integrate(prev, batch));
      report(
        "Read " +
          batch.length +
          " files. Found " +
          batch.reduce((a, x) => a + x.notes.length, 0) +
          " suggestions and " +
          batch.reduce((a, x) => a + x.history.length, 0) +
          " positions before merging duplicates. Review positions in Profile.",
      );
    } catch (e) {
      notify(String(e));
    }
  }
  return (
    <div className="grid">
      <div>
        <article>
          <h2>Import evidence</h2>
          <p>
            Select files to read locally. Keep this tab open until the import
            finishes.
          </p>
          <label>
            Source
            <select value={kind} onChange={(e) => pick(e.target.value)}>
              <option value="chat">Codex, Claude Code or chat export</option>
              <option value="profile">CV or LinkedIn export</option>
            </select>
          </label>
          <p>
            {kind === "chat"
              ? "JSON, JSONL or text with User: or You: prefixes. Only user messages are considered."
              : "Choose Skills.csv, Positions.csv, a text PDF, DOCX or plain text. Extracted text needs review."}
          </p>
          <label>
            Choose files
            <input
              type="file"
              multiple
              accept={
                kind === "chat"
                  ? ".json,.jsonl,.txt,.md"
                  : ".csv,.pdf,.docx,.txt,.md"
              }
              onChange={(e) => {
                importFiles([...e.target.files]);
                e.target.value = "";
              }}
            />
          </label>
          {kind === "chat" && (
            <label>
              Choose a session folder
              <input
                type="file"
                webkitdirectory=""
                multiple
                onChange={(e) => {
                  importFiles([...e.target.files]);
                  e.target.value = "";
                }}
              />
            </label>
          )}
          <p role="status">{result}</p>
        </article>
        <article>
          <h2>Review a passage</h2>
          <p>
            Paste your own words. Check redaction and destination before sending
            anything.
          </p>
          <textarea value={raw} onChange={(e) => edit(e.target.value)} />
          <button disabled={!raw.trim()} onClick={() => send(raw)}>
            Preview redactions
          </button>
        </article>
      </div>
      <div>
        <h2>Notebook · {s.notes.length}</h2>
        <p>
          Edits and dismissals stay across repeat imports. Removing evidence
          keeps confirmed skills.
        </p>
        {s.notes.map((n) => (
          <Note key={n.id} {...{ n, s, set, send }} />
        ))}
      </div>
    </div>
  );
}
export function Agents({
  s,
  set,
  excerpt,
  edit,
  notify,
  agentBusy: busy,
  setAgentBusy: wait,
}) {
  const [provider, select] = useState("codex"),
    [receipt, approve] = useState("");
  const config = {
    provider,
    model: "",
    effort: "medium",
    allowed: false,
    ...s.agents[provider],
  };
  const name =
    provider === "codex" ? "Codex · OpenAI" : "Claude Code · Anthropic";
  function update(p) {
    approve("");
    set((prev) => ({
      ...prev,
      agents: { ...prev.agents, [provider]: { ...config, ...p } },
    }));
  }
  async function run(action) {
    wait(true);
    approve("");
    try {
      const data = await agent(
        action,
        config,
        action === "analyze" ? excerpt : "",
        receipt,
      );
      if (action !== "analyze") {
        update({ connected: action === "login", allowed: false });
        return;
      }
      const json = JSON.parse(
        data.slice(data.indexOf("{"), data.lastIndexOf("}") + 1),
      );
      const notes = [];
      for (const k of ["skills", "habits"])
        for (const x of (Array.isArray(json[k]) ? json[k] : []).slice(0, 30)) {
          if (typeof x === "string" && x.trim())
            notes.push({
              type: k.slice(0, -1),
              label: x.slice(0, 120),
              text: excerpt,
              source: name,
              date: new Date().toISOString().slice(0, 10),
              status: "pending",
              id: id(),
            });
        }
      set((prev) => integrate(prev, [{ notes, history: [] }]));
      notify("Received " + notes.length + " suggestions. Review in Evidence.");
      edit((current) => (current === excerpt ? "" : current));
    } catch (e) {
      notify(
        e instanceof SyntaxError
          ? "The agent returned an unreadable answer. No suggestions added."
          : String(e),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <div className="grid">
      <article>
        <h2>Desktop agents</h2>
        <p>
          Install the official Codex or Claude Code CLI and put it on PATH. Sign
          in through its browser flow. Each uses its own app directory.
        </p>
        {!desktop && (
          <p className="warn">
            Agent connections require the desktop app. Local imports work here.
          </p>
        )}
        <fieldset disabled={busy}>
          <label>
            Destination
            <select
              value={provider}
              onChange={(e) => {
                approve("");
                select(e.target.value);
              }}
            >
              <option value="codex">Codex · OpenAI</option>
              <option value="claude">Claude Code · Anthropic</option>
            </select>
          </label>
          <label>
            Model ID
            <input
              list="models"
              placeholder="Provider default"
              value={config.model}
              onChange={(e) => update({ model: e.target.value })}
            />
            <datalist id="models">
              {(provider === "codex"
                ? ["gpt-5.3-codex", "gpt-5.4"]
                : ["sonnet", "opus", "haiku"]
              ).map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </label>
          <label>
            Reasoning effort
            <select
              value={config.effort}
              onChange={(e) => update({ effort: e.target.value })}
            >
              {["low", "medium", "high"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <button
            disabled={!desktop}
            onClick={() => run(config.connected ? "logout" : "login")}
          >
            {config.connected ? "Disconnect" : "Sign in"}
          </button>
          <label className="line">
            <input
              type="checkbox"
              disabled={!config.connected}
              checked={config.allowed}
              onChange={(e) => update({ allowed: e.target.checked })}
            />
            Allow individually approved requests
          </label>
        </fieldset>
      </article>
      <article>
        <small>
          <LockKeyhole /> One request
        </small>
        <h2>{name}</h2>
        <p>
          {config.model || "Default model"} · {config.effort} effort · Extract
          skills and habits only. No shell or browsing requested.
        </p>
        <fieldset disabled={busy}>
          <label>
            Exact excerpt
            <textarea
              rows={7}
              maxLength={4000}
              value={excerpt}
              onChange={(e) => {
                approve("");
                edit(e.target.value);
              }}
            />
          </label>
          <p>
            Automatic masking can miss names and secrets. Remove those manually.
            Provider terms and costs apply.
          </p>
          {excerpt !== redact(excerpt) && (
            <button
              onClick={() => {
                edit(redact(excerpt));
                approve("");
              }}
            >
              Mask detected private details
            </button>
          )}
          <label className="line">
            <input
              type="checkbox"
              disabled={
                !config.allowed ||
                !excerpt.trim() ||
                excerpt !== redact(excerpt)
              }
              checked={permitted(config, excerpt, receipt)}
              onChange={(e) =>
                approve(e.target.checked ? approval(config, excerpt) : "")
              }
            />
            I approve this excerpt for {name}
          </label>
          <div className="tags">
            <button
              disabled={!permitted(config, excerpt, receipt)}
              onClick={() => run("analyze")}
              className="primary"
            >
              Send once
            </button>
            <button
              onClick={() => {
                approve("");
                edit("");
              }}
            >
              Cancel
            </button>
          </div>
        </fieldset>
        {busy && <p>Waiting for the CLI…</p>}
      </article>
    </div>
  );
}
