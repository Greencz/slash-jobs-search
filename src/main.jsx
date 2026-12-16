import React, { useEffect, useRef, useState, useMemo } from "react";
import { createRoot } from "react-dom/client";
import Inbox from "lucide-react/icons/inbox";
import Orbit from "lucide-react/icons/orbit";
import Bookmark from "lucide-react/icons/bookmark";
import UserRound from "lucide-react/icons/user-round";
import Notebook from "lucide-react/icons/notebook";
import Radio from "lucide-react/icons/radio";
import Bot from "lucide-react/icons/bot";
import Plus from "lucide-react/icons/plus";
import SlidersHorizontal from "lucide-react/icons/sliders-horizontal";
import X from "lucide-react/icons/x";
import ArrowRight from "lucide-react/icons/arrow-right";
import { blank, jobsFor, scope, inbox, redact, link } from "./model";
import { restore, persist, fetchBoard, installed } from "./native";
import { sync } from "./feeds";
import { JobForm, SearchForm, Sources } from "./Forms";
import { Profile, Evidence, Agents } from "./Profile";
import { Details, Matrix, Row } from "./Jobs";
import Sky from "./Map";
import "./styles.css";
import logo from "../mark.svg";
const tabs = {
  Inbox,
  Constellation: Orbit,
  Saved: Bookmark,
  Sources: Radio,
  Profile: UserRound,
  Evidence: Notebook,
  Agents: Bot,
};
function Modal({ close, children }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-label="Job search details">
      <button className="close" onClick={close} aria-label="Close">
        <X />
      </button>
      {children}
    </dialog>
  );
}
function App({ initial }) {
  const [s, set] = useState(initial),
    [tab, switchTo] = useState("Inbox"),
    [search, choose] = useState(""),
    [modal, show] = useState(""),
    [k, pick] = useState(""),
    [message, notify] = useState(""),
    [excerpt, edit] = useState(""),
    [err, fail] = useState("");
  const busy = useRef(new Set());
  const [agentBusy, setAgentBusy] = useState(false);
  function erase() {
    edit("");
    notify("");
    choose("");
    pick("");
    go("Inbox");
    set(blank());
  }
  const jobs = useMemo(() => jobsFor(s), [s]),
    q = s.searches.find((x) => x.id === search) || s.searches[0];
  const matches = inbox(jobs, q),
    eligible = scope(jobs, q),
    unknown = eligible.filter((j) => j.percent == null),
    saved = jobs.filter((j) => s.saved.includes(j.k)),
    j = jobs.find((j) => j.k === k);
  const alerts = s.alerts.filter(
    (a) => a.search === q.id && matches.some((j) => j.k === a.k),
  );
  const close = () => show("");
  function go(name) {
    switchTo(name);
    close();
    window.scrollTo(0, 0);
  }
  function inspect(id) {
    pick(id);
    show("detail");
  }
  function send(raw) {
    edit(redact(raw).slice(0, 4000));
    go("Agents");
  }
  function cutoff(n) {
    set({
      ...s,
      searches: s.searches.map((x) =>
        x.id === q.id ? { ...x, cutoff: n } : x,
      ),
    });
  }
  async function refresh(src) {
    if (busy.current.has(src.id)) return;
    busy.current.add(src.id);
    try {
      const rows = await fetchBoard(src);
      set((prev) => sync(prev, src, rows));
    } catch (e) {
      set((prev) => sync(prev, src, [], String(e)));
    } finally {
      busy.current.delete(src.id);
    }
  }
  useEffect(() => {
    if (s !== initial)
      persist(s).then(
        () => fail(""),
        (e) => fail("Changes are not saved. " + String(e)),
      );
  }, [s]);
  useEffect(() => {
    if (!installed) return;
    const check = () =>
      s.sources.forEach((src) => {
        if (
          src.interval &&
          Date.now() - (src.attempt || 0) >= src.interval * 3600000
        )
          refresh(src);
      });
    check();
    const timer = setInterval(check, 60000);
    return () => clearInterval(timer);
  }, [s.sources]);
  const add = () => show("add"),
    props = {
      s,
      set,
      go,
      notify,
      inspect,
      send,
      refresh,
      add,
      close,
      erase,
      agentBusy,
      setAgentBusy,
    };
  const rows = (arr) =>
    arr.map((j) => (
      <Row key={j.k} {...props} j={j} fresh={alerts.some((a) => a.k === j.k)} />
    ));
  return (
    <>
      <header>
        <div className="brand">
          <img src={logo} width="36" height="36" alt="" />
          Slash Jobs Search
        </div>
        <nav>
          {Object.entries(tabs).map(([name, Icon]) => (
            <button
              aria-current={tab === name ? "page" : undefined}
              key={name}
              onClick={() => go(name)}
            >
              <Icon />
              {name}
            </button>
          ))}
        </nav>
        <div className="local">
          {installed ? "Local profile" : "Preview · session only"}
        </div>
      </header>
      <main>
        <div className="between title">
          <div>
            <small>
              Workspace /{" "}
              {["Profile", "Evidence", "Agents"].includes(tab)
                ? "Personal"
                : "Job search"}
            </small>
            <h1>{tab}</h1>
          </div>
          <button className="primary" onClick={add}>
            <Plus />
            Add job
          </button>
        </div>
        {err && (
          <p role="alert" className="warn">
            {err}
          </p>
        )}
        {message && (
          <div role="status" className="between banner">
            {message}
            <button onClick={() => notify("")}>
              <X />
            </button>
          </div>
        )}
        {tab === "Inbox" && (
          <>
            <article className="filters">
              <div className="line">
                <select
                  aria-label="Active search"
                  value={q.id}
                  onChange={(e) => choose(e.target.value)}
                >
                  {s.searches.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
                <button
                  aria-label="Edit search"
                  onClick={() => show("editSearch")}
                >
                  <SlidersHorizontal />
                </button>
                <button onClick={() => show("search")}>
                  <Plus />
                  Search
                </button>
              </div>
              <label className="line">
                Minimum match
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={q.cutoff}
                  onChange={(e) => cutoff(+e.target.value)}
                />
                <output>{q.cutoff}%</output>
              </label>
            </article>
            {!s.jobs.length ? (
              <article className="welcome">
                <div>
                  <small>Getting started</small>
                  <h2>Which jobs fit your skills?</h2>
                  <p>
                    Confirm your skills and add a listing to see the match, the
                    gaps and the evidence behind it.
                  </p>
                  <div className="tags">
                    <button className="primary" onClick={() => go("Profile")}>
                      {s.skills.length
                        ? s.skills.length + " skills confirmed"
                        : "Add your skills"}
                      <ArrowRight />
                    </button>
                    <button onClick={() => go("Sources")}>
                      Explore sources
                    </button>
                  </div>
                </div>
                <div className="orbit" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <Orbit />
                </div>
              </article>
            ) : (
              <>
                <div className="between">
                  <h2>
                    {matches.length}{" "}
                    {matches.length === 1 ? "match" : "matches"}
                  </h2>
                  {alerts.length > 0 && (
                    <button
                      onClick={() =>
                        set({
                          ...s,
                          alerts: s.alerts.filter((x) => x.search !== q.id),
                        })
                      }
                    >
                      {alerts.length} new · Mark read
                    </button>
                  )}
                </div>
                {rows(matches)}
                {!matches.length && (
                  <p>
                    Nothing meets these filters yet. Adjust this search or
                    review the listings below.
                  </p>
                )}
                {unknown.length > 0 && (
                  <>
                    <h2>Needs review · {unknown.length}</h2>
                    <p>Check required skills before scoring.</p>
                    {rows(unknown)}
                  </>
                )}
                {jobs.length > matches.length + unknown.length && (
                  <details>
                    <summary>
                      Outside this search or below cutoff ·{" "}
                      {jobs.length - matches.length - unknown.length}
                    </summary>
                    {rows(
                      jobs.filter(
                        (j) =>
                          !eligible.includes(j) ||
                          (j.percent != null && j.percent < q.cutoff),
                      ),
                    )}
                  </details>
                )}
              </>
            )}
          </>
        )}
        {tab === "Saved" &&
          (saved.length ? (
            <>
              {saved.length > 1 && <Matrix jobs={saved} {...props} />}
              {rows(saved)}
            </>
          ) : (
            <article>
              Bookmark a job to keep it here at any cutoff. Save two to compare
              their skills.
            </article>
          ))}
        {tab === "Constellation" && <Sky {...props} jobs={jobs} q={q} />}
        {tab === "Sources" && <Sources {...props} />}
        {tab === "Profile" && <Profile {...props} />}
        {tab === "Evidence" && <Evidence {...props} />}
        {tab === "Agents" && (
          <Agents {...props} excerpt={excerpt} edit={edit} />
        )}
        {modal && (
          <Modal close={close}>
            {modal === "detail" && j && (
              <Details
                {...props}
                j={j}
                edit={() => show("edit")}
                remove={
                  j.origins.includes("Manual")
                    ? () => {
                        set({
                          ...s,
                          jobs: s.jobs.filter(
                            (x) =>
                              x.source ||
                              !j.aliases.includes(link(x.url) || x.id),
                          ),
                          saved: s.saved.filter((x) => !j.aliases.includes(x)),
                          edits: Object.fromEntries(
                            Object.entries(s.edits).filter(
                              ([id]) => !j.aliases.includes(id),
                            ),
                          ),
                        });
                        close();
                      }
                    : null
                }
              />
            )}
            {["add", "edit"].includes(modal) && (
              <JobForm {...props} j={modal === "edit" ? j : null} />
            )}
            {["search", "editSearch"].includes(modal) && (
              <SearchForm
                {...props}
                choose={choose}
                q={modal === "editSearch" ? q : null}
              />
            )}
          </Modal>
        )}
      </main>
    </>
  );
}
const root = createRoot(document.getElementById("root"));
restore()
  .then((initial) => root.render(<App initial={initial} />))
  .catch((e) =>
    root.render(
      <article>
        Could not open your profile. No data was changed. {String(e)}
      </article>,
    ),
  );
