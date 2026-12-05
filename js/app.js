import {
  loadProgress,
  todayISO,
  formatShortDate,
  formatLongDate,
  progressStats,
  currentWeek,
} from "./data.js";

const els = {
  tagline: document.getElementById("tagline"),
  learner: document.getElementById("learner-name"),
  window: document.getElementById("date-window"),
  commitment: document.getElementById("commitment"),
  overall: document.getElementById("overall-stat"),
  bar: document.getElementById("overall-bar"),
  hint: document.getElementById("data-source-hint"),
  todayDate: document.getElementById("today-date"),
  todayCard: document.getElementById("today-card"),
  weekHeading: document.getElementById("week-heading"),
  weekDays: document.getElementById("week-days"),
  weeksList: document.getElementById("weeks-list"),
};

function statusPill(status) {
  const label = status ? status.charAt(0).toUpperCase() + status.slice(1) : "Unknown";
  return `<span class="status-pill ${status || ""}">${label}</span>`;
}

function kindPill(kind) {
  const label = kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : "";
  return `<span class="kind-pill">${label}</span>`;
}

function sourceLabel(source, error) {
  switch (source) {
    case "firestore":
      return "Live data from Firestore";
    case "firestore-empty":
      return error || "Firestore is empty — seed from Admin";
    case "firestore-error":
      return error || "Could not read Firestore";
    case "firebase-disabled":
      return error || "Firebase is disabled in config";
    default:
      return "Loading…";
  }
}

function renderEmpty(message) {
  els.todayCard.innerHTML = `<div class="state-empty"><p>${escapeHtml(message)}</p><p class="small">Open <code>admin.html</code>, sign in, then seed the curriculum.</p></div>`;
  els.weekHeading.textContent = "No week data";
  els.weekDays.innerHTML = "";
  els.weeksList.innerHTML = `<div class="state-empty">${escapeHtml(message)}</div>`;
  els.learner.textContent = "—";
  els.window.textContent = "—";
  els.commitment.textContent = "—";
  els.overall.textContent = "0%";
  els.bar.style.width = "0%";
}

function renderToday(data) {
  const iso = todayISO();
  els.todayDate.textContent = formatLongDate(iso);

  if (!data.days.length) {
    els.todayCard.innerHTML = `<p class="muted">No tasks loaded.</p>`;
    return;
  }

  const day = data.days.find((d) => d.date === iso);
  if (!day) {
    const first = data.days[0];
    const last = data.days[data.days.length - 1];
    if (iso < first.date) {
      els.todayCard.innerHTML = `<p class="muted">Roadmap starts ${formatLongDate(first.date)}. First topic: <strong>${escapeHtml(first.title)}</strong>.</p>`;
      return;
    }
    els.todayCard.innerHTML = `<p class="muted">Past the planned window (ended ${formatLongDate(last.date)}).</p>`;
    return;
  }

  els.todayCard.innerHTML = `
    <div class="status-row">
      ${statusPill(day.status)}
      ${kindPill(day.kind)}
      <span class="muted small">Week ${day.weekNumber}</span>
    </div>
    <h3>${escapeHtml(day.title)}</h3>
    <p>${escapeHtml(day.detail)}</p>
    ${day.notes ? `<p class="muted" style="margin-top:0.75rem">Notes: ${escapeHtml(day.notes)}</p>` : ""}
  `;
}

function renderWeek(data) {
  const iso = todayISO();
  const week = currentWeek(data, iso);
  if (!week) {
    els.weekHeading.textContent = "—";
    els.weekDays.innerHTML = "";
    return;
  }

  const days = data.days.filter((d) => d.weekId === week.id);
  const done = days.filter((d) => d.status === "complete").length;
  els.weekHeading.textContent = `Week ${week.number} · ${week.title} · ${done}/${days.length} complete`;
  els.weekDays.innerHTML = days
    .map((day) => {
      const isToday = day.date === iso;
      return `
      <li class="${isToday ? "is-today" : ""}">
        <div class="date-col">
          <strong>${formatShortDate(day.date)}</strong>
          ${day.weekday.slice(0, 3)}${isToday ? " · today" : ""}
        </div>
        <div>
          <h3>${escapeHtml(day.title)}</h3>
          <p>${escapeHtml(day.detail)}</p>
        </div>
        <div>${statusPill(day.status)}</div>
      </li>`;
    })
    .join("");
}

function renderWeeks(data) {
  if (!data.weeks.length) {
    els.weeksList.innerHTML = "";
    return;
  }

  els.weeksList.innerHTML = data.weeks
    .map((week) => {
      const days = data.days.filter((d) => d.weekId === week.id);
      const done = days.filter((d) => d.status === "complete").length;
      return `
      <article class="week-item" data-week="${week.id}">
        <button type="button" class="week-toggle" aria-expanded="false">
          <span class="week-num">W${String(week.number).padStart(2, "0")}</span>
          <span>
            <h3 class="week-title">${escapeHtml(week.title)}</h3>
            <p class="week-meta">${escapeHtml(week.phase)} · ${formatShortDate(week.startDate)} – ${formatShortDate(week.endDate)}</p>
          </span>
          <span class="status-pill ${week.status}">${done}/${days.length}</span>
        </button>
        <div class="week-body">
          <div class="week-body-inner">
            <p class="focus">${escapeHtml(week.focus)}</p>
            <p class="muted small">Evidence: ${escapeHtml(week.evidence)}</p>
            <ul class="day-list">
              ${days
                .map(
                  (day) => `
                <li>
                  <div class="date-col">
                    <strong>${formatShortDate(day.date)}</strong>
                    ${day.weekday.slice(0, 3)}
                  </div>
                  <div>
                    <h3>${escapeHtml(day.title)}</h3>
                    <p>${escapeHtml(day.detail)}</p>
                  </div>
                  <div>${statusPill(day.status)}</div>
                </li>`
                )
                .join("")}
            </ul>
          </div>
        </div>
      </article>`;
    })
    .join("");

  els.weeksList.querySelectorAll(".week-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = btn.closest(".week-item");
      const open = item.classList.toggle("open");
      btn.setAttribute("aria-expanded", String(open));
    });
  });

  const active = currentWeek(data);
  const activeEl = active && els.weeksList.querySelector(`[data-week="${active.id}"]`);
  if (activeEl) {
    activeEl.classList.add("open");
    activeEl.querySelector(".week-toggle")?.setAttribute("aria-expanded", "true");
  }
}

function renderMeta(data) {
  const stats = progressStats(data);
  if (data.meta.tagline) els.tagline.textContent = data.meta.tagline;
  els.learner.textContent = data.meta.learner || "—";
  els.window.textContent =
    data.meta.startDate && data.meta.targetDate
      ? `${formatShortDate(data.meta.startDate)} → ${formatShortDate(data.meta.targetDate)}`
      : "—";
  els.commitment.textContent = data.meta.commitment || "—";
  els.overall.textContent = stats.total ? `${stats.complete}/${stats.total} · ${stats.pct}%` : "0%";
  requestAnimationFrame(() => {
    els.bar.style.width = `${stats.pct}%`;
  });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function init() {
  const { data, source, error } = await loadProgress();
  els.hint.textContent = sourceLabel(source, error);

  if (!data.days.length) {
    renderEmpty(error || "No curriculum in Firebase yet.");
    return;
  }

  renderMeta(data);
  renderToday(data);
  renderWeek(data);
  renderWeeks(data);
}

init().catch((err) => {
  console.error(err);
  els.hint.textContent = "Failed to load progress from Firebase.";
  renderEmpty(err.message || "Unexpected error");
});
