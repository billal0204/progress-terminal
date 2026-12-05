# Progress Terminal — Features

Professional learning-progress tracker for a **Python → Data Engineering → AI Engineering** roadmap (or any custom CSV curriculum). The UI is a thin client; **all curriculum and status data live in Firebase Firestore**.

**Default learning window (sample seed):** 6 Dec 2026 → 27 Feb 2027 · all tasks start as **Pending**.

---

## Core features

### Public dashboard (`index.html`)
- Read-only view of learner meta, overall completion %, today, current week, and full roadmap
- Status indicators: **Complete**, **Pending**, **Incoming**
- Expandable week panels with daily topic title, detail, kind (learn / project / review)
- No login required to view
- Data loaded **only from Firestore** (public page does not embed tasks)

### Admin console (`admin.html`)
- Firebase Authentication (email/password)
- **Load default roadmap** into Firestore (sample 12-week plan)
- **CSV download templates** + **CSV upload** to load any custom roadmap
- **Add task**, **Edit**, **Delete** day documents
- Filter by week and status
- Recompute week-level statuses from day statuses
- All writes go to Firestore

### Shareable project setup (for others cloning the repo)
- `js/firebase-config.example.js` committed (placeholders only)
- `js/firebase-config.js` **gitignored** (each person uses their own Firebase project)
- `templates/curriculum-template.csv` — full default roadmap
- `templates/curriculum-blank-sample.csv` — minimal example for custom plans
- Excel workflow: open CSV/template → edit → **Save As CSV UTF-8** → Upload in Admin

### Firebase backend
- **Authentication** — only signed-in owners can write
- **Firestore** collections:
  - `tracker/meta` — learner name, dates, cadence, tagline
  - `weeks/{weekId}` — week metadata and status
  - `days/{dayId}` — daily tasks (title, detail, kind, status, notes)
- **Security rules** — public read, authenticated write (`firestore.rules`)
- **Hosting** — optional free `*.web.app` URL (no custom domain required)

### Theme
- Light and dark themes with header toggle
- Preference saved in `localStorage`
- Respects system preference on first visit

---

## What is *not* stored in HTML

| Content | Source of truth |
|--------|------------------|
| Daily task titles & details | Firestore `days` |
| Task status / notes | Firestore `days` |
| Week titles, focus, evidence | Firestore `weeks` |
| Learner meta & date window | Firestore `tracker/meta` |

`js/seed-data.js` is an **Admin bootstrap payload** only. The public page does not load it.

---

## CSV columns

`date,weekNumber,weekTitle,weekPhase,weekFocus,weekEvidence,title,detail,kind,status,notes`

- `date` — `YYYY-MM-DD` (also used as document id)
- `kind` — `learn` | `project` | `review`
- `status` — `pending` | `complete` | `incoming`

---

## Security notes (Git)

- Do **not** commit `js/firebase-config.js` (ignored)
- Do **not** commit Firebase service-account JSON (not used by this app)
- Web `apiKey` values are client-side by design; protect data with **Auth + Firestore rules**
- Each sharer should create **their own** Firebase project

---

## Typical workflows

### You (owner)
1. Keep local `firebase-config.js` (gitignored)
2. Admin → Seed default curriculum (or re-seed after date changes)
3. Update daily status/notes

### Someone cloning the repo
1. Copy `firebase-config.example.js` → `firebase-config.js` and paste their Firebase web config
2. Enable Auth + Firestore + deploy rules
3. Either **Seed default curriculum**, or download template / build CSV → **Upload CSV**
4. Deploy Hosting and share their `*.web.app` link

---

## Tech stack

- HTML, CSS, vanilla JavaScript (ES modules)
- Firebase Auth + Cloud Firestore
- Optional Firebase Hosting
- No build step required
