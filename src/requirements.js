import { unique, split } from "./model.js";

// Literal labels only. Never count desired traits or alternatives as mandatory.
export function requirements(text) {
  const labels = [];
  let section = false;
  const add = (raw) => {
    if (
      /\b(or|preferred|optional|ideally|bonus|advantage|nice to have|not required|a plus|alternatively|either)\b/i.test(
        raw,
      )
    )
      return;
    for (const item of split(
      raw.replace(/\s+and\s+/gi, ",").replace(/\.$/, ""),
    )) {
      const s = item.trim();
      if (
        s.length > 55 ||
        s.split(/\s+/).length > 6 ||
        /^(a |an |the |you |we |must |your |our |is |have |[0-9])/i.test(s) ||
        /[<>()?!]/.test(s)
      )
        continue;
      labels.push(s);
    }
  };
  for (const raw of text.split(/\r?\n/)) {
    let line = raw
      .trim()
      .replace(/^[-•*]+\s*/, "")
      .trim();
    if (!line) continue;
    if (
      /^(preferred|nice[- ]to[- ]have|bonus|desirable|optional|about |(?:core )?responsibilities|what we value|technologies we use|to apply|what (we|you) offer|benefits|perks|compensation|what you'll do|our |we offer|how to |salary|apply|location|standort|bewerbung|was wir bieten|wir bieten|das bieten)/i.test(
        line,
      )
    ) {
      section = false;
      continue;
    }
    const head = line.match(
      /^(?:(?:minimum |basic |essential |required )?(?:skills|qualifications|requirements)|required (?:tools|technologies)|skills required|must[- ]haves?|what we require|what you bring|dein profil|ihr profil|anforderungen|das bringst du mit)(?:\s*:\s*(.*))?$/i,
    );
    if (
      head &&
      /^(skills|tools|technologies)$/i.test(line.split(":")[0]) &&
      !section
    )
      continue;
    if (head) {
      section = true;
      if (head[1]) add(head[1]);
      continue;
    }
    if (!section) continue;
    if (
      /\b(optional|preferred|preferably|plus|bonus|or|not required|ideally)\b/i.test(
        line,
      )
    )
      continue;
    const phrase = line
      .replace(/[.;]$/, "")
      .replace(
        /^(?:strong|superior|excellent|demonstrated|solid|proven|advanced|good|hands-on|practical|deep|extensive|working|fundierte|gute|sehr gute)\s+/i,
        "",
      );
    const m = phrase.match(
      /^(?:(?:(?:at least )?\d+\+? years? (?:of )?)?(?:experience|proficiency|expertise|knowledge|familiarity|skills|erfahrung|kenntnisse) (?:with|of|using|in|mit)|proficient in|skilled in)\s+([^;:]{1,110})$/i,
    );
    const skill = phrase.match(
      /^([^,;:]{2,45}?) (?:skills|experience|expertise|proficiency)(?:[,.]|$)/i,
    );
    if (m) add(m[1]);
    else if (skill) add(skill[1]);
    else if (
      /^\s*[-•*]\s+/.test(raw) &&
      phrase.split(/\s+/).length <= 3 &&
      !/[.:]/.test(phrase)
    )
      add(phrase);
  }
  return unique(labels);
}
