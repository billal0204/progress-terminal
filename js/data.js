/**
 * Data layer — public UI reads Firestore only.
 * Seed payload (js/seed-data.js) is used by Admin to push curriculum into Firebase.
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  deleteDoc,
  collection,
  getDocs,
  writeBatch,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { curriculumFromCsv } from "./csv.js";

const cfg = window.FIREBASE_CONFIG || { USE_FIREBASE: false };
const firebaseReady =
  cfg.USE_FIREBASE === true &&
  cfg.apiKey &&
  cfg.apiKey !== "YOUR_API_KEY" &&
  cfg.projectId &&
  cfg.projectId !== "YOUR_PROJECT_ID";

let app = null;
let auth = null;
let db = null;

if (firebaseReady) {
  app = initializeApp(cfg);
  auth = getAuth(app);
  db = getFirestore(app);
}

function emptyData() {
  return {
    meta: {
      learner: "",
      title: "Progress Terminal",
      tagline: "Python → Data Engineering → AI Engineering",
      startDate: "",
      targetDate: "",
      commitment: "",
    },
    weeks: [],
    days: [],
  };
}

function cloneSeed() {
  const seed = window.PROGRESS_SEED;
  if (!seed) {
    throw new Error("Seed payload missing. Load js/seed-data.js on the Admin page before seeding.");
  }
  return {
    meta: { ...seed.meta },
    weeks: seed.weeks.map((w) => ({ ...w, resources: [...(w.resources || [])], status: "pending" })),
    days: seed.days.map((d) => ({ ...d, status: "pending", notes: d.notes || "" })),
  };
}

export function isFirebaseEnabled() {
  return firebaseReady;
}

export function watchAuth(callback) {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function login(email, password) {
  if (!auth) {
    throw new Error("Firebase is not configured. Set USE_FIREBASE and config in js/firebase-config.js.");
  }
  return signInWithEmailAndPassword(auth, email, password);
}

export async function logout() {
  if (!auth) return;
  return signOut(auth);
}

function recomputeWeekStatuses(data) {
  for (const week of data.weeks) {
    const days = data.days.filter((d) => d.weekId === week.id);
    const done = days.filter((d) => d.status === "complete").length;
    const pending = days.filter((d) => d.status === "pending").length;
    if (days.length && done === days.length) week.status = "complete";
    else if (pending > 0 || done > 0) week.status = "pending";
    else week.status = "incoming";
  }
  return data;
}

export function recomputeStatuses(data) {
  return recomputeWeekStatuses(data);
}

async function fetchFirestore() {
  const metaSnap = await getDoc(doc(db, "tracker", "meta"));
  if (!metaSnap.exists()) return null;

  const weeksSnap = await getDocs(collection(db, "weeks"));
  const daysSnap = await getDocs(collection(db, "days"));
  const weeks = [];
  weeksSnap.forEach((s) => weeks.push(s.data()));
  const days = [];
  daysSnap.forEach((s) => days.push(s.data()));
  weeks.sort((a, b) => a.number - b.number);
  days.sort((a, b) => a.date.localeCompare(b.date));
  return { meta: metaSnap.data(), weeks, days };
}

/**
 * Public + admin read path: Firebase only.
 */
export async function loadProgress() {
  if (!firebaseReady) {
    return {
      data: emptyData(),
      source: "firebase-disabled",
      error: "Set USE_FIREBASE: true and paste your config in js/firebase-config.js.",
    };
  }

  try {
    const remote = await fetchFirestore();
    if (!remote || !remote.days?.length) {
      return {
        data: emptyData(),
        source: "firestore-empty",
        error: "No curriculum in Firestore yet. Sign in to Admin and click “Load default roadmap”.",
      };
    }
    return { data: remote, source: "firestore" };
  } catch (err) {
    console.error(err);
    return {
      data: emptyData(),
      source: "firestore-error",
      error: err.message || "Failed to read Firestore.",
    };
  }
}

export async function seedCurriculum({ force = true } = {}) {
  if (!firebaseReady) {
    throw new Error("Firebase is not configured.");
  }

  const data = recomputeWeekStatuses(cloneSeed());

  if (!force) {
    const existing = await getDoc(doc(db, "tracker", "meta"));
    if (existing.exists()) {
      const remote = await fetchFirestore();
      return { data: remote, source: "firestore", skipped: true };
    }
  }

  // Replace so old date ranges are removed when the roadmap window changes.
  const written = await replaceCurriculum(data, { preserveLearnerMeta: true });
  return { data: written, source: "firestore" };
}

export async function saveDay(day, allData) {
  if (!firebaseReady) throw new Error("Firebase is not configured.");

  const next = {
    ...allData,
    days: allData.days.map((d) => (d.id === day.id ? { ...day } : d)),
  };
  recomputeWeekStatuses(next);
  const week = next.weeks.find((w) => w.id === day.weekId);

  const batch = writeBatch(db);
  batch.set(doc(db, "days", day.id), day);
  if (week) batch.set(doc(db, "weeks", week.id), week);
  batch.set(
    doc(db, "tracker", "meta"),
    { ...next.meta, updatedAt: serverTimestamp() },
    { merge: true }
  );
  await batch.commit();
  return next;
}

async function commitInBatches(operations) {
  const CHUNK = 400;
  for (let i = 0; i < operations.length; i += CHUNK) {
    const batch = writeBatch(db);
    const slice = operations.slice(i, i + CHUNK);
    for (const op of slice) op(batch);
    await batch.commit();
  }
}

export async function saveAll(data) {
  if (!firebaseReady) throw new Error("Firebase is not configured.");

  const next = recomputeWeekStatuses({
    meta: { ...data.meta },
    weeks: data.weeks.map((w) => ({ ...w })),
    days: data.days.map((d) => ({ ...d })),
  });

  const ops = [
    (batch) =>
      batch.set(doc(db, "tracker", "meta"), {
        ...next.meta,
        updatedAt: serverTimestamp(),
      }),
  ];
  for (const week of next.weeks) {
    ops.push((batch) => batch.set(doc(db, "weeks", week.id), week));
  }
  for (const day of next.days) {
    ops.push((batch) => batch.set(doc(db, "days", day.id), day));
  }
  await commitInBatches(ops);
  return next;
}

/**
 * Replace curriculum in Firestore (used by CSV upload / full reset).
 * Removes days/weeks that are not in the new payload.
 */
export async function replaceCurriculum(data, { preserveLearnerMeta = true } = {}) {
  if (!firebaseReady) throw new Error("Firebase is not configured.");

  const existing = await fetchFirestore();
  const next = recomputeWeekStatuses({
    meta: { ...data.meta },
    weeks: data.weeks.map((w) => ({ ...w })),
    days: data.days.map((d) => ({ ...d })),
  });

  if (preserveLearnerMeta && existing?.meta) {
    next.meta = {
      ...next.meta,
      learner: existing.meta.learner || next.meta.learner,
      tagline: existing.meta.tagline || next.meta.tagline,
      commitment: existing.meta.commitment || next.meta.commitment,
    };
  }

  const newDayIds = new Set(next.days.map((d) => d.id));
  const newWeekIds = new Set(next.weeks.map((w) => w.id));
  const ops = [];

  if (existing) {
    for (const day of existing.days) {
      if (!newDayIds.has(day.id)) {
        ops.push((batch) => batch.delete(doc(db, "days", day.id)));
      }
    }
    for (const week of existing.weeks) {
      if (!newWeekIds.has(week.id)) {
        ops.push((batch) => batch.delete(doc(db, "weeks", week.id)));
      }
    }
  }

  ops.push((batch) =>
    batch.set(doc(db, "tracker", "meta"), {
      ...next.meta,
      updatedAt: serverTimestamp(),
    })
  );
  for (const week of next.weeks) {
    ops.push((batch) => batch.set(doc(db, "weeks", week.id), week));
  }
  for (const day of next.days) {
    ops.push((batch) => batch.set(doc(db, "days", day.id), day));
  }

  await commitInBatches(ops);
  return next;
}

export async function importCurriculumCsv(csvText, metaDefaults = {}) {
  const parsed = curriculumFromCsv(csvText, metaDefaults);
  return replaceCurriculum(parsed, { preserveLearnerMeta: true });
}

export async function deleteDay(dayId, allData) {
  if (!firebaseReady) throw new Error("Firebase is not configured.");

  const removed = allData.days.find((d) => d.id === dayId);
  await deleteDoc(doc(db, "days", dayId));
  const next = {
    ...allData,
    days: allData.days.filter((d) => d.id !== dayId),
    weeks: allData.weeks.map((w) => ({ ...w })),
  };
  recomputeWeekStatuses(next);
  const weekAfter = removed && next.weeks.find((w) => w.id === removed.weekId);

  const batch = writeBatch(db);
  if (weekAfter) {
    const stillHasDays = next.days.some((d) => d.weekId === weekAfter.id);
    if (!stillHasDays) {
      next.weeks = next.weeks.filter((w) => w.id !== weekAfter.id);
      batch.delete(doc(db, "weeks", weekAfter.id));
    } else {
      batch.set(doc(db, "weeks", weekAfter.id), weekAfter);
    }
  }
  batch.set(
    doc(db, "tracker", "meta"),
    {
      ...next.meta,
      startDate: next.days[0]?.date || next.meta.startDate,
      targetDate: next.days[next.days.length - 1]?.date || next.meta.targetDate,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  await batch.commit();

  next.meta = {
    ...next.meta,
    startDate: next.days[0]?.date || next.meta.startDate,
    targetDate: next.days[next.days.length - 1]?.date || next.meta.targetDate,
  };
  return next;
}

export async function upsertDay(day, weekFields, allData) {
  if (!firebaseReady) throw new Error("Firebase is not configured.");

  const weekId = day.weekId || `week-${String(day.weekNumber).padStart(2, "0")}`;
  const normalized = {
    ...day,
    id: day.date,
    weekId,
    weekday: day.weekday || (() => {
      const [y, m, d] = day.date.split("-").map(Number);
      return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "long" });
    })(),
  };

  let weeks = allData.weeks.map((w) => ({ ...w }));
  let week = weeks.find((w) => w.id === weekId);
  if (!week) {
    week = {
      id: weekId,
      number: normalized.weekNumber,
      title: weekFields?.title || `Week ${normalized.weekNumber}`,
      phase: weekFields?.phase || "Custom",
      focus: weekFields?.focus || "",
      evidence: weekFields?.evidence || "",
      resources: [],
      status: "pending",
      startDate: normalized.date,
      endDate: normalized.date,
    };
    weeks.push(week);
    weeks.sort((a, b) => a.number - b.number);
  } else {
    week.startDate = week.startDate <= normalized.date ? week.startDate : normalized.date;
    week.endDate = week.endDate >= normalized.date ? week.endDate : normalized.date;
    if (weekFields?.title) week.title = weekFields.title;
    if (weekFields?.phase) week.phase = weekFields.phase;
    if (weekFields?.focus) week.focus = weekFields.focus;
    if (weekFields?.evidence) week.evidence = weekFields.evidence;
  }

  const existingIdx = allData.days.findIndex((d) => d.id === normalized.id);
  const days =
    existingIdx >= 0
      ? allData.days.map((d) => (d.id === normalized.id ? normalized : d))
      : [...allData.days, normalized].sort((a, b) => a.date.localeCompare(b.date));

  const next = recomputeWeekStatuses({
    meta: {
      ...allData.meta,
      startDate: days[0]?.date || allData.meta.startDate,
      targetDate: days[days.length - 1]?.date || allData.meta.targetDate,
    },
    weeks,
    days,
  });

  const batch = writeBatch(db);
  batch.set(doc(db, "days", normalized.id), normalized);
  batch.set(doc(db, "weeks", weekId), next.weeks.find((w) => w.id === weekId));
  batch.set(
    doc(db, "tracker", "meta"),
    { ...next.meta, updatedAt: serverTimestamp() },
    { merge: true }
  );
  await batch.commit();
  return next;
}

export function todayISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatShortDate(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function formatLongDate(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function progressStats(data) {
  const total = data.days.length || 0;
  const complete = data.days.filter((d) => d.status === "complete").length;
  const pending = data.days.filter((d) => d.status === "pending").length;
  const pct = total ? Math.round((complete / total) * 100) : 0;
  return { total, complete, pending, pct };
}

export function currentWeek(data, iso = todayISO()) {
  if (!data.weeks.length) return null;
  const day = data.days.find((d) => d.date === iso);
  if (day) return data.weeks.find((w) => w.id === day.weekId) || data.weeks[0];
  const upcoming = data.days.find((d) => d.date >= iso);
  if (upcoming) return data.weeks.find((w) => w.id === upcoming.weekId) || data.weeks[0];
  return data.weeks[data.weeks.length - 1];
}
