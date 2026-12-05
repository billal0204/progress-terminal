# Progress Terminal

Minimal public learning tracker for a sample **Python → Data Engineering → AI Engineering** roadmap (demo learner: John Doe).

- **Public dashboard** (`index.html`) — weekly/daily topics with Complete / Pending / Incoming
- **Admin console** (`admin.html`) — Firebase Auth sign-in to update status and notes
- **Firestore** — shared source of truth (public read, authenticated write)
- **Free shareable URL** — Firebase Hosting gives you `https://YOUR_PROJECT_ID.web.app` (no custom domain required)

Default roadmap window: **6 Dec 2026 → 27 Feb 2027** (all tasks Pending until you update them).

See **FEATURES.md** for CSV import, sharing the repo safely, and the full feature list.

---

## Quick local preview

Curriculum and statuses live in **Firestore**, not in HTML.

```bash
# If you don't have a local config yet:
copy js\firebase-config.example.js js\firebase-config.js
# then paste your Firebase web keys into js/firebase-config.js

python -m http.server 5500
```

1. Visit `http://localhost:5500/admin.html` → sign in  
2. **Seed default curriculum** *or* upload a CSV from `templates/`  
3. Visit `http://localhost:5500` — public dashboard reads Firestore  

Light/dark theme toggle is in the header. `js/firebase-config.js` is **gitignored** so your keys are not committed.

---

## Free public link (yes — without buying a domain)

Firebase Hosting (Spark / free plan) provides:

- `https://YOUR_PROJECT_ID.web.app`
- `https://YOUR_PROJECT_ID.firebaseapp.com`

Anyone with the link can view the public dashboard. Only you can sign in to update. No paid domain needed.

---

## Step-by-step Firebase setup

### 1. Create a Firebase project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. **Add project** → name it (e.g. `progress-terminal`)
3. Disable Google Analytics if you do not need it → Create

### 2. Register a Web app

1. Project overview → **</> Web**
2. App nickname: `Progress Terminal`
3. Check **Also set up Firebase Hosting** (optional but recommended)
4. Copy the `firebaseConfig` object values

### 3. Paste config into the site (keep secrets out of Git)

```bash
copy js\firebase-config.example.js js\firebase-config.js
```

Edit **`js/firebase-config.js`** (local only — gitignored) with your web app values.  
Commit **`js/firebase-config.example.js`** only (placeholders).

Also set `.firebaserc` → `"default": "YOUR_PROJECT_ID"`.

### 4. Enable Email/Password authentication

1. Console → **Build → Authentication → Get started**
2. **Sign-in method** → **Email/Password** → Enable → Save
3. **Users** → **Add user**
4. Enter **your** email + a strong password (this is the only account that should update content)
5. Do **not** build a public “Sign up” page — only Admin sign-in exists

### 5. Create Firestore

1. **Build → Firestore Database → Create database**
2. Start in **production mode**
3. Choose a region close to you → Enable

### 6. Deploy security rules

Rules in `firestore.rules`:

- Anyone can **read** (public dashboard)
- Only signed-in users can **write**

Install CLI (once):

```bash
npm install -g firebase-tools
firebase login
firebase use YOUR_PROJECT_ID
firebase deploy --only firestore:rules
```

Or paste the contents of `firestore.rules` manually in Console → Firestore → Rules → Publish.

### 7. Seed or import the curriculum

1. Serve / open the site with a valid `js/firebase-config.js`
2. Go to `/admin.html` and sign in
3. Either:
   - **Seed default curriculum** (6 Dec 2026 plan), or
   - Download `templates/curriculum-template.csv` / blank sample → edit → **Upload CSV**
4. Open the public dashboard — data should load from Firestore

You can also **Add task** / **Edit** / **Delete** individual days in Admin.

### 8. Deploy Hosting (shareable link)

```bash
firebase deploy --only hosting
```

Firebase prints your free URL, for example:

`https://progress-terminal-xxxxx.web.app`

Share that link. Viewers never need an account.

---

## Daily workflow

1. Open Admin → sign in
2. Filter to **Pending** (or this week)
3. Edit today’s topic → set status to **Complete**, add notes
4. Public page updates for anyone watching the link

Statuses:

| Status | Meaning |
|--------|---------|
| Complete | Done |
| Pending | Current / in progress |
| Incoming | Upcoming |

---

## Project structure

```
Progress-Terminal/
├── index.html              # Public dashboard
├── admin.html              # Owner updates
├── css/styles.css
├── js/
│   ├── firebase-config.js  # Your keys + USE_FIREBASE flag
│   ├── seed-data.js        # Enhanced 12-week / 84-day curriculum
│   ├── data.js             # Firestore + localStorage layer
│   ├── app.js              # Public UI
│   └── admin.js            # Admin UI
├── firestore.rules
├── firebase.json
├── .firebaserc
└── README.md
```

---

## Security notes

- Firebase **web API keys are expected in frontend code**; protection comes from **Auth + security rules**, not hiding the key.
- Keep Auth limited to your one user.
- Never commit service-account JSON or private keys (this vanilla app does not use them).
- If you later restrict writes further, you can add `request.auth.token.email == "you@example.com"` in rules.

---

## Roadmap source

Default seed topics are a sample 12-week Python → Data → AI roadmap (6 Dec 2026 → 27 Feb 2027). Replace the learner name and tasks via Admin or CSV for your own plan.
