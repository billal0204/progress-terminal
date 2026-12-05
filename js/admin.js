import {
  loadProgress,
  seedCurriculum,
  saveDay,
  saveAll,
  watchAuth,
  login,
  logout,
  isFirebaseEnabled,
  formatShortDate,
  recomputeStatuses,
  importCurriculumCsv,
  deleteDay,
  upsertDay,
} from "./data.js";

const authPanel = document.getElementById("auth-panel");
const consolePanel = document.getElementById("console-panel");
const loginForm = document.getElementById("login-form");
const authError = document.getElementById("auth-error");
const signOutBtn = document.getElementById("sign-out-btn");
const signedInAs = document.getElementById("signed-in-as");
const weekFilter = document.getElementById("week-filter");
const statusFilter = document.getElementById("status-filter");
const adminList = document.getElementById("admin-day-list");
const seedBtn = document.getElementById("seed-btn");
const addDayBtn = document.getElementById("add-day-btn");
const recomputeBtn = document.getElementById("recompute-btn");
const csvFile = document.getElementById("csv-file");
const toolbarMsg = document.getElementById("toolbar-msg");
const dialog = document.getElementById("edit-dialog");
const editForm = document.getElementById("edit-form");
const editError = document.getElementById("edit-error");
const cancelEditBtn = document.getElementById("cancel-edit-btn");
const createDateWrap = document.getElementById("create-date-wrap");
const createWeekWrap = document.getElementById("create-week-wrap");
const createWeekTitleWrap = document.getElementById("create-week-title-wrap");

let state = null;
let editingId = null;
let createMode = false;

function setMsg(text) {
  toolbarMsg.textContent = text || "";
}

function showAuthError(msg) {
  if (!msg) {
    authError.hidden = true;
    authError.textContent = "";
    return;
  }
  authError.hidden = false;
  authError.textContent = msg;
}

function setAuthedUI(user) {
  const allowed = Boolean(user);
  authPanel.hidden = allowed;
  consolePanel.hidden = !allowed;
  signOutBtn.hidden = !user;
  if (user) signedInAs.textContent = `Signed in as ${user.email}`;
}

function fillWeekFilter() {
  if (!state) return;
  const previous = weekFilter.value;
  weekFilter.innerHTML =
    `<option value="all">All weeks</option>` +
    state.weeks
      .map((w) => `<option value="${w.id}">Week ${w.number} — ${escapeHtml(w.title)}</option>`)
      .join("");
  if ([...weekFilter.options].some((o) => o.value === previous)) {
    weekFilter.value = previous;
  }
}

function statusLabel(status) {
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : status;
}

function renderList() {
  if (!state) return;
  const weekVal = weekFilter.value;
  const statusVal = statusFilter.value;
  const days = state.days.filter((d) => {
    if (weekVal !== "all" && d.weekId !== weekVal) return false;
    if (statusVal !== "all" && d.status !== statusVal) return false;
    return true;
  });

  if (!days.length) {
    adminList.innerHTML = `<li class="empty-state">No tasks yet. Load the default roadmap, upload a CSV, or click Add task.</li>`;
    return;
  }

  adminList.innerHTML = days
    .map(
      (day) => `
    <li data-id="${day.id}">
      <div class="date-col">
        <strong>${formatShortDate(day.date)}</strong>
        W${day.weekNumber}
      </div>
      <div>
        <h3>${escapeHtml(day.title)}</h3>
        <p>${escapeHtml(day.detail)}</p>
      </div>
      <div class="actions">
        <span class="status-pill ${day.status}">${statusLabel(day.status)}</span>
        <button type="button" class="btn" data-edit="${day.id}">Edit</button>
        <button type="button" class="btn" data-delete="${day.id}">Delete</button>
      </div>
    </li>`
    )
    .join("");
}

function setCreateFieldsVisible(visible) {
  createDateWrap.hidden = !visible;
  createWeekWrap.hidden = !visible;
  createWeekTitleWrap.hidden = !visible;
  document.getElementById("edit-day-date").required = visible;
  document.getElementById("edit-week-number").required = visible;
}

function openEditor(day) {
  createMode = false;
  editingId = day.id;
  setCreateFieldsVisible(false);
  editError.hidden = true;
  document.getElementById("edit-title").textContent = "Edit day";
  document.getElementById("edit-date").textContent = `${day.date} · ${day.weekday}`;
  document.getElementById("edit-day-title").value = day.title;
  document.getElementById("edit-detail").value = day.detail;
  document.getElementById("edit-status").value = day.status;
  document.getElementById("edit-kind").value = day.kind;
  document.getElementById("edit-notes").value = day.notes || "";
  dialog.showModal();
}

function openCreate() {
  createMode = true;
  editingId = null;
  setCreateFieldsVisible(true);
  editError.hidden = true;
  document.getElementById("edit-title").textContent = "Add task";
  document.getElementById("edit-date").textContent = "Creates a new day document in Firestore";
  document.getElementById("edit-day-date").value = state?.meta?.startDate || "2026-12-06";
  document.getElementById("edit-week-number").value = "1";
  document.getElementById("edit-week-title").value = "";
  document.getElementById("edit-day-title").value = "";
  document.getElementById("edit-detail").value = "";
  document.getElementById("edit-status").value = "pending";
  document.getElementById("edit-kind").value = "learn";
  document.getElementById("edit-notes").value = "";
  dialog.showModal();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  showAuthError("");
  if (!isFirebaseEnabled()) {
    showAuthError("Missing js/firebase-config.js — copy from firebase-config.example.js");
    return;
  }
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const btn = document.getElementById("login-btn");
  btn.disabled = true;
  try {
    await login(email, password);
  } catch (err) {
    showAuthError(err.message || "Sign-in failed");
  } finally {
    btn.disabled = false;
  }
});

signOutBtn.addEventListener("click", async () => {
  await logout();
});

weekFilter.addEventListener("change", renderList);
statusFilter.addEventListener("change", renderList);
addDayBtn.addEventListener("click", openCreate);

adminList.addEventListener("click", async (e) => {
  const editBtn = e.target.closest("[data-edit]");
  if (editBtn && state) {
    const day = state.days.find((d) => d.id === editBtn.getAttribute("data-edit"));
    if (day) openEditor(day);
    return;
  }

  const delBtn = e.target.closest("[data-delete]");
  if (delBtn && state) {
    const id = delBtn.getAttribute("data-delete");
    if (!confirm(`Delete task ${id} from Firebase?`)) return;
    try {
      state = await deleteDay(id, state);
      fillWeekFilter();
      renderList();
      setMsg(`Deleted ${id}`);
    } catch (err) {
      setMsg(err.message || "Delete failed");
    }
  }
});

cancelEditBtn.addEventListener("click", () => dialog.close());

editForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  editError.hidden = true;

  try {
    if (createMode) {
      const date = document.getElementById("edit-day-date").value;
      const weekNumber = Number(document.getElementById("edit-week-number").value);
      if (!date || !weekNumber) throw new Error("Date and week number are required");
      const day = {
        date,
        weekNumber,
        title: document.getElementById("edit-day-title").value.trim(),
        detail: document.getElementById("edit-detail").value.trim(),
        status: document.getElementById("edit-status").value,
        kind: document.getElementById("edit-kind").value,
        notes: document.getElementById("edit-notes").value.trim(),
      };
      const weekTitle = document.getElementById("edit-week-title").value.trim();
      state = await upsertDay(day, weekTitle ? { title: weekTitle } : {}, state || { meta: {}, weeks: [], days: [] });
      setMsg(`Created ${date}`);
    } else {
      if (!editingId || !state) return;
      const existing = state.days.find((d) => d.id === editingId);
      if (!existing) return;
      const updated = {
        ...existing,
        title: document.getElementById("edit-day-title").value.trim(),
        detail: document.getElementById("edit-detail").value.trim(),
        status: document.getElementById("edit-status").value,
        kind: document.getElementById("edit-kind").value,
        notes: document.getElementById("edit-notes").value.trim(),
      };
      state = await saveDay(updated, state);
      setMsg(`Saved ${updated.date} to Firestore`);
    }
    fillWeekFilter();
    renderList();
    dialog.close();
  } catch (err) {
    editError.hidden = false;
    editError.textContent = err.message || "Save failed";
  }
});

seedBtn.addEventListener("click", async () => {
  const ok = confirm(
    "Load the built-in 12-week roadmap into Firebase (starts 6 Dec 2026, all Pending)? This overwrites existing tasks."
  );
  if (!ok) return;
  seedBtn.disabled = true;
  try {
    const result = await seedCurriculum({ force: true });
    state = result.data;
    fillWeekFilter();
    renderList();
    setMsg("Default roadmap loaded (6 Dec 2026 → 27 Feb 2027, all pending)");
  } catch (err) {
    setMsg(err.message || "Failed to load default roadmap");
  } finally {
    seedBtn.disabled = false;
  }
});

csvFile.addEventListener("change", async () => {
  const file = csvFile.files?.[0];
  csvFile.value = "";
  if (!file) return;
  const ok = confirm(
    `Import "${file.name}" and replace curriculum tasks in Firebase? Existing days not in the file will be removed.`
  );
  if (!ok) return;
  try {
    const text = await file.text();
    state = await importCurriculumCsv(text, {
      learner: state?.meta?.learner || "John Doe",
      tagline: state?.meta?.tagline,
      commitment: state?.meta?.commitment,
    });
    fillWeekFilter();
    renderList();
    setMsg(`Imported ${state.days.length} tasks from CSV`);
  } catch (err) {
    setMsg(err.message || "CSV import failed");
  }
});

recomputeBtn.addEventListener("click", async () => {
  if (!state?.days?.length) {
    setMsg("Nothing to refresh — load a roadmap or import CSV first");
    return;
  }
  recomputeBtn.disabled = true;
  try {
    state = await saveAll(recomputeStatuses(state));
    fillWeekFilter();
    renderList();
    setMsg("Week statuses refreshed in Firestore");
  } catch (err) {
    setMsg(err.message || "Failed to refresh week status");
  } finally {
    recomputeBtn.disabled = false;
  }
});

async function refreshFromFirebase() {
  const { data, source, error } = await loadProgress();
  state = data;
  fillWeekFilter();
  renderList();
  if (source === "firestore") setMsg("Loaded from Firestore");
  else setMsg(error || "Firestore empty — load default roadmap, upload CSV, or add a task");
}

async function boot() {
  if (!isFirebaseEnabled()) {
    setMsg("Configure Firebase: copy firebase-config.example.js → firebase-config.js");
    showAuthError("Firebase is not configured.");
    return;
  }

  watchAuth(async (user) => {
    setAuthedUI(user);
    if (user) await refreshFromFirebase();
  });
}

boot().catch((err) => {
  console.error(err);
  setMsg("Failed to start admin console");
});
