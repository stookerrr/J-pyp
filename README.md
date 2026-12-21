# JEE Main PYQ Test Platform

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

## Your data

Attempts are stored in your browser on that device (IndexedDB, falling back to localStorage).
They survive refresh, closing the browser and adding papers later.

- **Attempt history** lists every attempt; open one to see the full analysis.
- **Reattempt this paper** stores a new attempt and never overwrites the old one.
- **Export data / Import backup** (History screen) moves your attempts between devices.

Clearing site data / browser storage will delete your attempts — export a backup first.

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

Build 1.0.1 · 2026-12-21
