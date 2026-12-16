import Papa from "papaparse";
import { key, unique, split, id, link, redact } from "./model.js";
const words = (s) =>
  String(s || "")
    .trim()
    .slice(0, 2000);
function date(x) {
  if (!x) return "";
  const d = new Date(typeof x === "number" && x < 1e12 ? x * 1000 : x);
  return isNaN(+d) ? "" : d.toISOString().slice(0, 10);
}
export function messages(raw) {
  let records;
  try {
    records = JSON.parse(raw);
  } catch {
    records = raw.split("\n").flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
  }
  const result = [];
  function read(rec) {
    if (!rec || typeof rec !== "object") return;
    if (Array.isArray(rec)) return rec.forEach(read);
    if (rec.mapping) return Object.values(rec.mapping).forEach(read);
    if (rec.isSidechain || rec.toolUseResult || rec.isCompactSummary) return;
    if (rec.messages || rec.chat_messages)
      return read(rec.messages || rec.chat_messages);
    const m = rec.payload || rec.message || rec;
    const role = m.role || m.author?.role || m.sender || m.type;
    if (
      !["user", "human", "user_message"].includes(role) ||
      m.isMeta ||
      rec.isMeta
    )
      return;
    const content = m.content?.parts || m.content || m.text || m.message;
    for (const part of [].concat(content || [])) {
      if (part?.type && !["input_text", "text"].includes(part.type)) continue;
      const t = words(typeof part === "string" ? part : part?.text);
      if (
        t &&
        !/^<(environment_context|system|permission|instructions)|^# AGENTS\.md/i.test(
          t,
        )
      )
        result.push({
          text: t,
          date: date(
            rec.timestamp || rec.created_at || m.create_time || m.created_at,
          ),
        });
    }
  }
  read(records);
  return result;
}
export function collect(raw, name, kind, terms = []) {
  const notes = [],
    history = [];
  function add(type, label, text, when = "") {
    label = words(label).slice(0, 160).trim();
    if (label)
      notes.push({
        type,
        label,
        id: id(),
        text: redact(words(text)).slice(0, 700),
        date: when,
        source: name,
        status: "pending",
      });
  }
  if (/\.csv$/i.test(name)) {
    const data = Papa.parse(
      raw
        .replace(/^\uFEFF/, "")
        .replace(
          /^(?:.|\n)*?(?=^(?:"?Company Name"?|"?Name"?,|"?Skill"?\s*$))/im,
          "",
        ),
      { header: true, skipEmptyLines: true },
    ).data;
    for (const r of data) {
      if (r["Company Name"] && r.Title)
        history.push({
          id: id(),
          company: r["Company Name"],
          role: r.Title,
          dates: [r["Started On"], r["Finished On"]]
            .filter(Boolean)
            .join(" – "),
          pending: true,
          source: name,
        });
      else if (r.Skill || (/skills/i.test(name) && r.Name))
        add("skill", r.Skill || r.Name, "LinkedIn skills export");
    }
  } else {
    const chat = kind === "chat";
    const rows =
      chat && /^\s*[\[{]/.test(raw)
        ? messages(raw)
        : raw.split(/\r?\n/).flatMap((line) => {
            if (chat && !/^(you|user|human):/i.test(line)) return [];
            return [
              {
                text: words(line.replace(/^(you|user|human):\s*/i, "")),
                date: "",
              },
            ];
          });
    for (const row of rows) {
      const t = row.text;
      if (!t) continue;
      const list = t.match(
        /^(?:technical )?(?:skills|tools|technologies|competencies|expertise)\s*[:–-]\s*(.+)/i,
      );
      if (list) split(list[1]).forEach((x) => add("skill", x, t, row.date));
      for (const m of t.matchAll(
        /\b(?:using|used|with|in|use|proficient in|skilled in|experience in)\s+([A-Z][\w+#.-]*(?: [A-Z][\w+#.-]*){0,2})/g,
      ))
        add("skill", m[1].replace(/\.$/, ""), t, row.date);
      for (const x of terms)
        if (
          (" " + key(t).replace(/[,:;!?]/g, " ") + " ").includes(
            " " + key(x) + " ",
          )
        )
          add("skill", x, t, row.date);
      if (
        /\b(?:I (?:always|prefer|usually|review|verify|test|check)|please (?:review|test|verify|check)|before (?:shipping|sending|publishing))\b/i.test(
          t,
        )
      )
        add("habit", t, t, row.date);
      else if (
        chat &&
        !notes.some((n) => n.text === redact(t).slice(0, 700)) &&
        /\bI (built|created|designed|managed|implemented|wrote|led|developed)\b/i.test(
          t,
        )
      )
        add("habit", t, t, row.date);
      if (!chat && /\b(?:19|20)\d{2}\b/.test(t) && t.length < 180) {
        const [role, company, ...dates] = t.split(/\s+(?:at|[|–—-])\s+/);
        if (role && company && dates.length)
          history.push({
            id: id(),
            company,
            role,
            dates: dates.join(" – "),
            pending: true,
            source: name,
          });
      }
    }
  }
  return { notes, history };
}
export function integrate(state, imports) {
  const seen = new Set(
    state.notes.map(
      (n) => n.original || key(JSON.stringify([n.type, n.label, n.text])),
    ),
  );
  const h = new Set(
    state.history.map(
      (r) => r.original || key(JSON.stringify([r.company, r.role, r.dates])),
    ),
  );
  const notes = [...state.notes],
    history = [...state.history];
  for (const data of imports) {
    for (const n of data.notes) {
      const k = key(JSON.stringify([n.type, n.label, n.text]));
      if (!seen.has(k)) {
        seen.add(k);
        notes.push({ ...n, original: k });
      }
    }
    for (const r of data.history) {
      const k = key(JSON.stringify([r.company, r.role, r.dates]));
      if (!h.has(k)) {
        h.add(k);
        history.push({ ...r, original: k });
      }
    }
  }
  return { ...state, notes, history };
}
export async function readFile(file) {
  if (file.size > 25000000) throw Error("Choose a file under 25 MB.");
  if (/\.pdf$/i.test(file.name)) {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = (
      await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
    ).default;
    return extractPdf(file, pdf);
  }
  if (/\.docx$/i.test(file.name)) {
    const { unzipSync, strFromU8 } = await import("fflate");
    const zip = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (x) =>
        x.name === "word/document.xml" && x.originalSize < 10000000,
    });
    const xml = new DOMParser().parseFromString(
      strFromU8(zip["word/document.xml"]),
      "application/xml",
    );
    return [...xml.getElementsByTagNameNS("*", "p")]
      .map((e) => e.textContent)
      .join("\n");
  }
  return file.text();
}
// Listing text is never put into the DOM as markup.
export function plain(s) {
  return String(s || "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/<\/?(?:li|p|br|div|h\d)\b[^>]*>/gi, "\n")
    .replace(/<[^>]{0,800}>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n/g, "\n")
    .trim()
    .slice(0, 25000);
}
import { requirements } from "./requirements.js";
export { requirements };
export function listings(json, source) {
  const rows = Array.isArray(json) ? json : json.jobs || json.data;
  if (!Array.isArray(rows)) throw Error("Unexpected feed format");
  return rows
    .filter((x) => x.isListed !== false)
    .map((x) => {
      const url = link(x.absolute_url || x.hostedUrl || x.jobUrl || x.url);
      const text = plain(
        x.content ||
          (x.descriptionPlain &&
            [
              x.descriptionPlain,
              ...(x.lists || []).flatMap((l) => [l.text, l.content]),
            ].join("\n")) ||
          x.descriptionHtml ||
          x.description ||
          x.descriptionText,
      );
      const location = words(
        x.location?.name || x.categories?.location || x.location,
      );
      return {
        id: url,
        source: source.id,
        url,
        company: words(x.company_name || source.board),
        role: words(x.title || x.text),
        location,
        remote: Boolean(
          x.remote ||
          x.isRemote ||
          x.workplaceType === "remote" ||
          /\bremote\b/i.test(location),
        ),
        contract: words(
          x.categories?.commitment ||
            x.employmentType ||
            x.job_types?.join(", "),
        ),
        language: words(text.match(/languages?\s*:\s*([^\n]+)/i)?.[1]),
        pay:
          x.salaryRange?.min ||
          x.compensation?.summaryComponents?.[0]?.minValue ||
          "",
        currency:
          x.salaryRange?.currency ||
          x.compensation?.summaryComponents?.[0]?.currencyCode ||
          "",
        text,
        req: requirements(text),
        unclear: true,
      };
    })
    .filter((x) => x.url && x.role && x.company);
}

export async function extractPdf(file, pdf) {
  const task = pdf.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
  });
  try {
    const doc = await task.promise;
    let raw = "";
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      raw +=
        (await page.getTextContent()).items
          .map((x) => x.str + (x.hasEOL ? "\n" : " "))
          .join("") + "\n";
    }

    return raw;
  } finally {
    await task.destroy();
  }
}
