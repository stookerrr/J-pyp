# Rpyp — JEE Main PYQ Test Platform

A personal, offline-first test platform built from 18 real JEE Main papers (2024 and 2025).
Every test is one complete original examination paper with its official answer key.

## How to open

**Option A — folder (recommended, fastest)**
1. Unzip `JEE_Main_PYQ_Test_Platform.zip`.
2. Open `index.html` in Chrome, Edge or Safari.
3. Tap **TAKE A TEST**.

**Option B — single file**
Open `JEE_Main_PYQ_Test_Platform.html`. It contains everything (images included) in one file.

Both work offline. No server, no account, no internet needed.

## Papers included (18)

| Year | Papers |
|------|--------|
| 2024 | 27 Jan S1, 4 Apr S1, 4 Apr S2, 5 Apr S1, 5 Apr S2, 6 Apr S1, 6 Apr S2, 8 Apr S2, 9 Apr S1, 9 Apr S2 |
| 2025 | 22 Jan S1, 22 Jan S2, 23 Jan S1, 23 Jan S2, 24 Jan S1, 24 Jan S2, 28 Jan S1, 28 Jan S2 |

Every paper: 75 questions used, 25 per subject (20 MCQ + 5 numerical), 180 minutes, 300 marks,
+4 / −1 / 0.

**2024 numerical rule:** those papers print 10 numerical questions per subject (Section B) where any
5 must be attempted. This app keeps the original 10 in the bank and puts a **fixed** set of 5 into
the test — questions 21–25 of each subject block (i.e. the first five of Section B). The other five
never appear in that paper. The choice is stored in the data, not made at runtime, so every attempt
of the same paper gets the same question set.

## What is in the box

```
index.html          the app
styles.css
app.js
data/papers.js      the question bank (papers, questions, answers, marking scheme)
img/<paper>/        one image per question stem and per option
README.md
```

Question text is stored as high-resolution renders of the original paper (220 dpi), because the
equations in these PDFs are vector drawings, not extractable text. This keeps every formula,
diagram, table and chemical structure exactly as printed. Text is therefore not selectable.

**Subject order:** NTA does not keep one order across shifts. Every 2024 paper runs
Physics → Chemistry → Mathematics; every 2025 paper here runs Mathematics → Physics → Chemistry.
The order is stored per paper in `data/papers.js` (`subjects[].from/to`, `subjectOrder`).

**Reading size:** each question is drawn at one scale for the stem and its options, with A− / A+
zoom (remembered between questions) and an **Enlarge** viewer. On narrow screens the zoom is
raised automatically so the text stays legible; long lines then scroll sideways.

## AI coach (Gemini)

The app ships with a Cloudflare Worker (`worker.js`) that proxies every AI request to Google
Gemini. The key never reaches the browser.

**Deploy as a Worker (recommended — serves the site and the API together):**

```
npm i -g wrangler
wrangler login
cd <this folder>
wrangler secret put GEMINI_API_KEY     # paste your key when prompted
wrangler deploy
```

`wrangler.toml` already points at `worker.js` and serves this folder as static assets, so the
same URL serves `index.html` and `/api/ai`. The model defaults to `gemini-3.8-flash`; change
`GEMINI_MODEL` in `wrangler.toml` if you prefer another.

**If your site is hosted statically** (Pages, or a Worker with no script), deploy `worker.js`
as its own Worker and point the app at it in `index.html`:

```html
<script>window.RPYP_CONFIG = { aiEndpoint: 'https://<your-worker>.workers.dev/api/ai' };</script>
```

The Worker allows cross-origin POSTs, so a separate static host can call it.

What the AI does: performance analysis of an attempt, comparison of repeated attempts, and a
per-question explanation in the review screen. It is given only the numbers of the attempt (or,
for an explanation, that one question's images). It cannot change your score or the answer key.
Results are cached per attempt, so the same analysis is not paid for twice. If Gemini is
unavailable, the result screen still works and the AI card shows the error.

## Your data

Attempts are stored in your browser on that device (IndexedDB, falling back to localStorage).
They survive refresh, closing the browser and adding papers later.

- **Attempt history** lists every attempt; open one to see the full analysis.
- **Reattempt this paper** stores a new attempt and never overwrites the old one.
- **Export data / Import backup** (History screen) moves your attempts between devices.

Clearing site data / browser storage will delete your attempts — export a backup first.

## Test integrity

- Pressing the browser back button during a test asks before leaving, every time.
- Reloading asks **Resume test / Discard**; the timer keeps running from the original start.
- Submitting always shows the answered / unanswered / marked counts first.

## Fresh-test rule

A paper is offered as a fresh test only until it has been submitted once. After that it is only
reachable through its history page (reattempt). This is tracked by paper ID, so it holds across
refreshes and after new papers are added.

## Adding papers later (developer step)

The app deliberately has no PDF import UI. To add papers:

1. Put the new PDF in the input folder and run `extract.py` — it crops every stem and option,
   parses the ANSWER KEYS page and matches answers by question number.
2. Run `build_data.py` — it writes `data/papers.js` and copies the new images into `img/`.
3. Drop the new `data/papers.js` and `img/<new-paper-id>/` into the deployed folder.

Existing paper IDs, question IDs and attempts are untouched: attempts reference paper IDs, which
never change. Bump the `?v=` query on the CSS/JS links and the build stamp when you deploy.

## Known limitations

- **No percentile estimate.** No verified shift-wise marks-versus-percentile data is bundled, so
  the result page shows your marks only. Nothing is estimated or invented.
- **No solutions/ explanations.** The source papers contain answer keys, not worked solutions.
- Marks per question are 4 / −1 / 0 as printed in the papers.
- The faint "mathongo" watermark visible in some question images comes from the source PDFs.

Build 1.2.0 · 2026-12-21
