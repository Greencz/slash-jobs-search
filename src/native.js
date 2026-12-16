import { invoke, isTauri } from "@tauri-apps/api/core";
import { blank, permitted, link } from "./model";
import { listings } from "./imports";
export const installed = isTauri(),
  desktop =
    installed && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
export async function restore() {
  const raw = installed
    ? await invoke("load")
    : sessionStorage.getItem("slash-jobs-search.preview.v1");
  return raw ? JSON.parse(raw) : blank();
}
let pending = Promise.resolve();
export function persist(s) {
  const body = JSON.stringify(s);
  pending = pending
    .catch(() => {})
    .then(() =>
      installed
        ? invoke("save", { body })
        : sessionStorage.setItem("slash-jobs-search.preview.v1", body),
    );
  return pending;
}
export function backup(s) {
  const body = JSON.stringify(s, null, 2);
  if (installed) return invoke("export_data", { body });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type: "application/json" }));
  a.download = "slash-jobs.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function open(url) {
  url = link(url);
  if (!url) return;
  if (installed) return invoke("open", { url });
  window.open(url, "_blank", "noopener,noreferrer");
}
export async function fetchBoard(source) {
  const { kind, board } = source;
  if (!installed)
    throw Error("Live boards need the installed app. Paste a listing instead.");
  return listings(
    JSON.parse(await invoke("fetch_jobs", { kind, board })),
    source,
  );
}
export async function agent(action, config, excerpt = "", receipt = "") {
  if (!desktop) throw Error("Install the desktop app and CLI first.");
  if (action === "analyze" && !permitted(config, excerpt, receipt))
    throw Error("Review the exact request again.");
  const { provider, model, effort } = config;
  return invoke("agent", { action, provider, model, effort, excerpt });
}
