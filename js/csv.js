/**
 * Curriculum CSV helpers (template-compatible).
 * Columns: date, weekNumber, weekTitle, weekPhase, weekFocus, weekEvidence,
 *          title, detail, kind, status, notes
 */

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let i = 0;
  let inQuotes = false;
  const input = text.replace(/^\uFEFF/, "");

  while (i < input.length) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      cell += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (ch === ",") {
      row.push(cell);
      cell = "";
      i += 1;
      continue;
    }
    if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i += 1;
      row.push(cell);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
      i += 1;
      continue;
    }
    cell += ch;
    i += 1;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

function weekdayName(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "long" });
}

function weekIdFromNumber(n) {
  return `week-${String(n).padStart(2, "0")}`;
}

const ALLOWED_STATUS = new Set(["pending", "complete", "incoming"]);
const ALLOWED_KIND = new Set(["learn", "project", "review"]);

/**
 * @param {string} text CSV file contents
 * @param {{ learner?: string, tagline?: string, commitment?: string }} [metaDefaults]
 */
export function curriculumFromCsv(text, metaDefaults = {}) {
  const table = parseCsv(text);
  if (table.length < 2) throw new Error("CSV needs a header row and at least one task row.");

  const headers = table[0].map((h) => h.trim());
  const required = ["date", "weekNumber", "title", "detail"];
  for (const key of required) {
    if (!headers.includes(key)) throw new Error(`CSV missing required column: ${key}`);
  }

  const idx = Object.fromEntries(headers.map((h, i) => [h, i]));
  const get = (cols, key, fallback = "") => {
    const i = idx[key];
    if (i === undefined || i >= cols.length) return fallback;
    return String(cols[i] ?? "").trim();
  };

  const weekMap = new Map();
  const days = [];

  for (let r = 1; r < table.length; r += 1) {
    const cols = table[r];
    const date = get(cols, "date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error(`Row ${r + 1}: date must be YYYY-MM-DD (got "${date}")`);
    }

    const weekNumber = Number(get(cols, "weekNumber"));
    if (!Number.isInteger(weekNumber) || weekNumber < 1) {
      throw new Error(`Row ${r + 1}: weekNumber must be a positive integer`);
    }

    let kind = (get(cols, "kind", "learn") || "learn").toLowerCase();
    if (!ALLOWED_KIND.has(kind)) kind = "learn";

    let status = (get(cols, "status", "pending") || "pending").toLowerCase();
    if (!ALLOWED_STATUS.has(status)) status = "pending";

    const weekId = weekIdFromNumber(weekNumber);
    if (!weekMap.has(weekId)) {
      weekMap.set(weekId, {
        id: weekId,
        number: weekNumber,
        title: get(cols, "weekTitle", `Week ${weekNumber}`) || `Week ${weekNumber}`,
        phase: get(cols, "weekPhase", "Custom") || "Custom",
        focus: get(cols, "weekFocus", "") || "",
        evidence: get(cols, "weekEvidence", "") || "",
        resources: [],
        status: "pending",
        startDate: date,
        endDate: date,
      });
    } else {
      const w = weekMap.get(weekId);
      if (date < w.startDate) w.startDate = date;
      if (date > w.endDate) w.endDate = date;
      if (!w.title && get(cols, "weekTitle")) w.title = get(cols, "weekTitle");
    }

    days.push({
      id: date,
      date,
      weekday: weekdayName(date),
      weekId,
      weekNumber,
      title: get(cols, "title") || `Task ${date}`,
      detail: get(cols, "detail") || "",
      kind,
      status,
      notes: get(cols, "notes", ""),
    });
  }

  days.sort((a, b) => a.date.localeCompare(b.date));
  const weeks = [...weekMap.values()].sort((a, b) => a.number - b.number);

  const startDate = days[0].date;
  const targetDate = days[days.length - 1].date;

  return {
    meta: {
      learner: metaDefaults.learner || "Learner",
      title: "Progress Terminal",
      tagline: metaDefaults.tagline || "Custom learning roadmap",
      startDate,
      targetDate,
      commitment: metaDefaults.commitment || "Custom cadence",
      timezoneNote: "Local study log",
    },
    weeks,
    days,
  };
}
