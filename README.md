# NoteShelf — Study Material Portal

A study-materials site: students browse **Semester → Subject → Files** and
download what they need, no login required. You manage everything from a
separate `/admin` page — upload files, organize subjects, add semesters —
all backed by Firebase (free tier is plenty for this).

No build step. No npm. Just static HTML/CSS/JS you can open locally, edit
in any text editor, and deploy anywhere that hosts static files.

```
study-portal/
├── index.html        ← public site
├── admin.html         ← admin login + dashboard
├── css/
│   ├── style.css      ← shared design system (colors, type, components)
│   └── admin.css       ← admin-only layout (sidebar, tables, dropzone)
├── js/
│   ├── firebase-config.js  ← YOUR Firebase keys go here
│   ├── app.js          ← public site logic
│   └── admin.js         ← admin panel logic
├── firestore.rules    ← paste into Firebase Console
└── storage.rules       ← paste into Firebase Console
```

---

## 1. Create your Firebase project

1. Go to [console.firebase.google.com](https://console.firebase.google.com) → **Add project** → give it a name → finish the wizard (you can disable Google Analytics, it's not needed).
2. In the left sidebar, click **Build → Firestore Database → Create database**. Choose **Production mode** and any region close to your users.
3. Click **Build → Storage → Get started**. Accept the default settings.
4. Click **Build → Authentication → Get started**. Under **Sign-in method**, enable **Email/Password**.
5. Still in Authentication, go to the **Users** tab → **Add user**. Enter the email/password you (the admin) will log in with at `/admin.html`. You can add more than one admin account this way.

## 2. Get your config keys

In the Firebase Console: **Project settings** (gear icon, top left) → scroll to **Your apps** → click the **</>** (Web) icon → register the app (any nickname) → it'll show a `firebaseConfig` object.

Copy those values into `js/firebase-config.js`, replacing the placeholders:

```js
const firebaseConfig = {
  apiKey: "...",
  authDomain: "...",
  projectId: "...",
  storageBucket: "...",
  messagingSenderId: "...",
  appId: "..."
};
```

## 3. Apply the security rules

These rules let anyone *view* materials, but only your signed-in admin account can *upload, edit, or delete*.

- Firestore: **Build → Firestore Database → Rules** tab → paste in the contents of `firestore.rules` → **Publish**.
- Storage: **Build → Storage → Rules** tab → paste in the contents of `storage.rules` → **Publish**.

## 4. Try it locally

Because the pages use `fetch`-based Firebase SDKs, opening `index.html` directly as a `file://` URL works fine for a quick look, but for full functionality (especially Storage uploads) it's best to serve it over `http://`. Easiest way, if you have Python installed:

```bash
cd study-portal
python3 -m http.server 8000
```

Then visit `http://localhost:8000` for the public site and `http://localhost:8000/admin.html` to log in and upload your first materials.

## 5. Deploy it

Any static host works. Two easy options:

**Netlify (drag and drop)** — go to [app.netlify.com/drop](https://app.netlify.com/drop) and drag the whole `study-portal` folder in. Done — you'll get a live URL immediately, and you can rename it in the site settings.

**Netlify (connected to GitHub)** — push this folder to a GitHub repo, then in Netlify choose **Add new site → Import an existing project**, pick the repo, leave the build command empty and the publish directory as `/`.

---

## How content is organized

Three Firestore collections, created automatically the first time you add data from the admin panel:

- **semesters** — `{ name, order }` — the top-level drawers (e.g. "Semester 1").
- **subjects** — `{ name, code, semesterId, order }` — belongs to one semester.
- **materials** — `{ title, description, tags, subjectId, semesterId, fileName, fileURL, fileSize, storagePath, uploadedAt }` — belongs to one subject; the actual file lives in Firebase Storage.

To add content: log into `/admin.html` → add a **Semester** → add a **Subject** under it → go to **Upload** and add files to that subject. Editing or deleting any of these updates the public site instantly — no redeploy needed, since everything reads live from Firebase.

Subjects can't be deleted while they still have materials, and semesters can't be deleted while they still have subjects — this is intentional, to stop you from orphaning files by accident. Delete the materials/subjects inside first.

## Customizing the look

Everything visual is driven by CSS variables at the top of `css/style.css`:

```css
:root {
  --paper: #F2E8D5;   /* page background */
  --ink: #1B2A4A;      /* primary text/headings */
  --teal: #2F6B5E;      /* accent / active states */
  --stamp: #B43E2A;      /* download buttons, highlights */
  ...
}
```

Change the hex values there to re-theme the whole site (public + admin) consistently. Fonts are loaded from Google Fonts at the top of the same file (`Zilla Slab` for headings, `Inter` for body text, `IBM Plex Mono` for codes/metadata) — swap the `@import` URL and the `--font-*` variables to use different typefaces.

## Notes & limits

- File size cap is 30 MB per upload (adjust the `30 * 1024 * 1024` checks in `js/admin.js` and `storage.rules` if you need a different limit — Firebase's free Spark plan includes 5 GB of storage and 1 GB/day of downloads, which is generous for class notes).
- There's no user sign-up flow by design — students browse freely, and you add admin accounts manually from the Firebase Console (Step 1.5) when someone new needs upload access.
- Search on the public site matches subject names, subject codes, file titles, and tags.
