# DICOM Desk

A lightweight, browser-based DICOM viewer built with Next.js and Cornerstone3D. Open a folder of CT or MR images and DICOM Desk lists the studies it found, sorts each into series, displays them in a stack viewport, and provides window/level, zoom, pan, invert, length, angle and elliptical ROI tools, plus MPR: axial, sagittal and coronal planes linked by crosshairs.

> **Educational portfolio project. Not a medical device.** DICOM Desk has not been clinically validated and must not be used for diagnosis, treatment or any other clinical decision.

**Files never leave your computer.** They are read in the browser with the File API. There is no backend, and in production builds a Content Security Policy (`connect-src 'self'`) makes the browser itself refuse requests to any other origin.

![Viewer with measurements on the synthetic chest CT phantom](docs/screenshots/viewer-measurements.png)

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Getting started](#getting-started)
- [Testing](#testing)
- [Architecture](#architecture)
- [Design decisions](#design-decisions)
- [Bundler configuration](#bundler-configuration)
- [Known limitations](#known-limitations)
- [Disclaimer](#disclaimer)

## Features

### Landing page

The site opens on a landing page (`/`) that shows what DICOM Desk does; **Open DICOM Desk** leads to the viewer, at **`/app`**. Its pictures of the app are drawn in HTML and SVG, with a made-up study. It mentions importing Word templates only where `WORD_SERVER_URL` is set when the site is built (see [Getting started](#getting-started)).

![Landing page](docs/screenshots/landing.png)

### Study list

- The viewer's home screen lists every study: patient, patient ID, study date, modalities, description, accession, and series and image counts. Sort by any column (newest first by default), and search by patient, ID, description, accession or modality.
- Studies come only from your own files. Below the list, **Upload** adds more studies. Imported studies appear in the list, and a notice links to the import report when files could not be loaded.
- Click a study (or press Enter) to open it in the viewer. **Studies** in the viewer toolbar returns here, and reopening a study returns to the series you were looking at.

### Opening files

- **Upload** (on the study list and in the viewer toolbar) opens a dialog: drop DICOM files, folders or ZIP archives on it, or use **Select files**, **Select folder** or **Select ZIP**. Files and folders can also be dropped anywhere in the window. Folders are walked recursively, and paths relative to the chosen folder are kept for the import report.
- **ZIP archives** are unpacked in the browser by a small built-in reader using the browser's `DecompressionStream`: stored and deflated entries, ZIP64 and UTF-8 names. Each file is extracted on its own, so the archive is never read into memory whole, and its path inside the archive (`study.zip/CT/IM1`) is shown in the import report. macOS `__MACOSX` metadata is skipped. Encrypted entries, other compression methods (e.g. BZIP2, LZMA), split archives and archives inside archives are not supported; a damaged archive or an entry that cannot be extracted gets its own reason in the report. A file counts as a ZIP archive by its `.zip` extension or ZIP file type.
- Each file's DICOM Part 10 header is parsed without reading its pixel data. Only the first 128 KiB is read, with a full read as fallback, so large folders import quickly.
- Patient, study, series and image attributes are extracted. Text is decoded with the file's declared character set (UTF-8, Latin-1, Cyrillic, GB18030, ISO 2022 and others).
- Every file that isn't loaded gets a plain-language reason in the **import report**, grouped as:
  - **Could not be read:** not DICOM, empty, corrupted or truncated, or missing its study, series or SOP identifiers.
  - **Not supported in this version:** multi-frame images, no pixel data (such as structured reports), or a compression the decoder cannot handle.
  - **Skipped:** duplicates (same SOP Instance UID, within a selection or across imports) and DICOMDIR index files.
- Operating-system files such as `.DS_Store` and `Thumbs.db` are ignored silently.

### Accounts

**Sign in** and **Create account** sit in the study list header. An account is optional: opening and viewing studies works the same without one. What it adds is the saved study list below, kept per user.

- Accounts are stored in **MongoDB** (`users` and `sessions` collections): name, email, a **scrypt** password hash and sessions. **No DICOM data, study list or file ever goes to the server**; the saved list stays in the browser.
- The session is a random token in an **httpOnly, SameSite=Lax** cookie (Secure over HTTPS), valid for 30 days. The database keeps only its SHA-256, and MongoDB deletes expired sessions itself.
- Sign-in and registration are limited to 20 attempts per address every ten minutes, account requests from other sites are refused, and a wrong email and a wrong password get the same answer.
- **Sign out** closes the open studies, so the next person at the browser does not see them; the user's saved list stays for their next sign-in.

### Saved study list (survives a reload)

For **signed-in users only**: with **Remember studies on this device** on (the default, under Add studies), every import is saved to a local library in this browser (IndexedDB), and the study list comes back after a reload or a browser restart. Each user has their own library (`medlens-library-<user id>`); a list saved before accounts existed moves to the first user who signs in on that browser. Signed out, the switch is hidden and nothing is kept. No image is read or decoded until a study is opened. Nothing is uploaded, and **no DICOM file is copied**: the library holds metadata (patient names and IDs included) and the way back to each file.

- **Chrome and Edge (File System Access API):** Select files, Select folder, Select ZIP and drops give the app *handles* to the original files and folders. They are stored with the library, and an opened study is read again in place: from the folder, the file, or the entry inside the ZIP archive (extracted one at a time).
  - **Reconnect:** after a restart the browser may need permission again. The image area shows **Reconnect**; one click allows it.
  - **Relink:** if the folder or archive was moved, renamed or deleted, the study stays listed and the image area offers **Relink** to locate it. A file whose size changed is refused as changed; one with only a new date (a copied folder) is accepted after checking that its header holds the same SOP Instance UID.
- **Firefox and Safari** cannot reopen files after a reload. Their studies come back listed, and opening one offers **Choose files again**: importing the same images again relinks them (instead of reporting duplicates).
- **Remove study** and **Close all** also remove the studies from the library. Turning **Remember studies** off forgets the saved list; the open studies stay open until the reload.

### Studies, series and the viewport

- Images are grouped by Study and Series Instance UID. Each series is ordered **by slice position along its normal**, following the scanner's instance numbering for direction. If positions are missing or the slices are not parallel, ordering falls back to instance number, then file name.
- **Layout:** the viewer has an icon toolbar across the top of the image. The left column holds the logo; the open study (description, modalities, date and image count); a **Measurements** count for the study, which opens the metadata panel; and the series as cards with a preview of the middle slice, modality, series number, images loaded out of the total, and measurement count. Other loaded studies are opened from the study list.
- Opening a study shows its first series in a Cornerstone3D **stack viewport**, and the series column switches between series. If the first image cannot be decoded, the next ones are tried, so the **first valid image** is shown, with a notice saying how many were skipped.
- **Overlays:**
  - Patient details (name, ID, sex and age) and study date.
  - The series, study description and protocol.
  - Image *n* of *N*, with slice location, thickness and kVp.
  - Live window/level, zoom, matrix size and pixel spacing.
  - Orientation markers (radiological convention) derived from Image Orientation (Patient).
- **Decoding:** uncompressed images (Implicit/Explicit VR, little and big endian) and compressed ones (JPEG, JPEG-LS, JPEG 2000, HTJ2K, RLE, JPEG XL) are decoded in web workers, using Cornerstone's WASM codecs where needed. JPEG 2000 and JPEG-LS decoding is verified pixel for pixel in the browser tests.
- A slim **slice scrollbar** inside the right edge of the image shows the position in the stack: drag its thumb or click the track to jump. The buttons above it copy the image to the clipboard (as a PNG with its measurements, without the overlay text, so no patient name is copied) and invert it, like Invert in the toolbar.
- Loading and error states are shown in the viewport. The badge at the bottom of the series column shows whether rendering uses the GPU, a software rasteriser, or Cornerstone's CPU fallback when WebGL is unavailable.
- **Prefetch:** the whole displayed series loads in the background, nearest images first, and its card in the series column shows a live *Loading* bar. The image cache is sized to the device: a quarter of reported memory, between 512 MiB and 3 GiB.

### Tools

| Tool | Toolbar | Key | Notes |
| --- | --- | --- | --- |
| Window/Level | Window Level | W | Drag horizontally for width, vertically for level |
| Zoom | Zoom | Z | Also on right-drag, whatever tool is selected |
| Pan | Pan | P | Also on middle-drag, whatever tool is selected |
| Stack Scroll | Stack Scroll | S | Drag up or down to move through the slices. Selected when the viewer opens |
| Magnify | Magnify | G | Hold the button (or a finger) for a 3× lens that follows the pointer; stack panes only |
| Length | Length | L | Press at one end, drag to the other |
| Angle | Measurement (menu) | A | Drag along the first arm to the vertex, then click the second arm's end |
| Cobb angle | Measurement (menu) | C | Drag along the first line, then along the second; shows the angle between them. In MPR, C is Crosshairs |
| Bidirectional | Measurement (menu) | — | Drag along the long axis; the short axis across it is added, with handles to adjust it. Shows length × width |
| Rectangle ROI | Measurement (menu) | U | Drag from one corner to the opposite one; shows area, mean, max, min and standard deviation |
| Circle ROI | Measurement (menu) | — | Press at the centre, drag outwards to set the radius; shows radius, area and the same statistics |
| Elliptical ROI | Ellipse | E | Press at the **centre**, drag outwards to set the radii |
| Annotate | Annotate | T | Drag from the point of interest to where the text goes, then type the text. Double-click an arrow to edit its text |
| Invert | Invert | I | Persists while scrolling |
| Rotate / flip | Rotate (menu) | Ctrl+→ / Ctrl+← rotate, Ctrl+↓ / Ctrl+↑ flip horizontal / vertical | Quarter turns and mirroring; kept while scrolling, edge labels follow. Clear Transform undoes them. Not in MPR |
| Reset | Reset View | R | Restores default window/level, inversion, zoom, pan, rotation and flips |
| Slices | Slice scrollbar | ↑ ↓, Page Up/Down (±10), Home/End | Mouse wheel scrolls slices |
| Erase | Erase | X | Click a measurement to delete it; clicks elsewhere do nothing |
| Delete measurement | — | Delete / Backspace | Removes the selected measurement |
| Undo / redo | — | Ctrl+Z / Ctrl+Y or Ctrl+Shift+Z (Cmd on a Mac) | Undoes drawing, moving, editing, erasing or deleting a measurement, on any image. Closing or removing a study clears the history. Not in MPR |
| MPR | MPR | M | Opens or closes multiplanar reconstruction of the active series (below) |
| Crosshairs | Crosshairs (MPR only) | C (in MPR) | Click or drag in a plane to move the other two planes to that point |

- The toolbar also has **Studies** (back to the study list), **Series** and **Metadata** (show or hide the side panels), **Upload** (the upload dialog), **Report** (the report editor, below), **Issues** (the import report, shown while some files could not be loaded; the study list's header always has it) and **Close** (close all images).
- **Report** opens the report of the open study beside the image, in place of the metadata panel, in a Word-like editor ([Syncfusion Document Editor](https://www.syncfusion.com/react-components/react-word-processor)) with pages and a ribbon. A new report starts from a choice: the built-in **Standard report** (the patient and exam, then clinical history, technique with the study's series, comparison, findings and impression) or one of your active **report templates** (signed in; see Templates below), those for the study's modality first and, among them, its body part. The patient and exam details are filled into the template's fields. **Key image** adds the image in the active pane, with its measurements and without the text overlay, captioned with its series and image number. **Measurements** adds every measurement drawn on the study as a list. Both go after the paragraph holding the caret (at the end before you click into the report). **Start over** discards the draft and offers the choice again. The ribbon has formatting, lists, tables, images, page layout and **File**: Export (.docx, .sfdt, .txt) and Print (or save as PDF). Each study keeps its own draft while it is open in the tab. While the report is closed, a dot on **Report** shows that the open study has a draft, and the study list marks each study with one **Draft**, beside the patient. Drag the panel's left edge to make it wider or narrower (or focus the edge and use ← →, Shift for bigger steps, Home and End; double-click for the default width). The page zooms to the panel's width. The image always keeps at least 480px with the series column, and the width is remembered in this browser.
- **Templates** (in the study list's header; sign-in required) lists the templates you may use: your own report templates (no one else sees them) and every master. A **Master** template holds the letterhead and layout; a **Report** template, for a modality and body part, names the master it builds on and starts from its document. Each has a type, doctor, modality, body part, master, name, title, summary, subject, status (Active / In-Active), Is_Generic and Is_Institute (labels kept with it; neither shares it), and its document in the same editor. **Insert field** adds a placeholder such as `{{PatientName}}`, `{{PatientID}}`, `{{PatientAge}}`, `{{PatientSex}}`, `{{StudyDate}}`, `{{Modality}}`, `{{BodyPart}}`, `{{Series}}`, `{{ReportDate}}` or `{{Doctor}}`, filled when a report starts from the template. A template opens read-only: **Edit** and **Delete** (its creator; a master still in use is kept), **Duplicate**. A save over a newer version is refused, with the newer version offered. Templates are stored in MongoDB with the accounts; they hold no patient data.
- Only one tool holds the left mouse button: Stack Scroll to begin with, and again whenever the selected tool is chosen a second time (turned off). The toolbar highlights it, and it reads the active tool back from Cornerstone's tool group, so the toolbar can't drift out of sync.
- Measurements are in millimetres when the image has Pixel Spacing, otherwise in pixels. ROI statistics (mean, SD, range, area) are in modality units: Hounsfield units for CT.
- Measurements stay on the image they were drawn on, and reappear when you scroll back. Their handles can be dragged at any time, even with another tool selected.
- Switching tools mid-drawing abandons that measurement. An angle missing its third point is removed rather than left waiting for a click.

### MPR (multiplanar reconstruction)

**MPR** (or **M**) rebuilds the active series as a 3D volume and shows it as **axial, sagittal and coronal** planes side by side. **MPR** again (or **M**) returns to the panes exactly as they were.

- **Volume:** built in the browser from the slices the viewer has already decoded, so no file is read twice. A progress bar shows any slices still loading, with Cancel. Every slice must decode; otherwise MPR explains why it cannot be built.
- **Which series:** only a stack that really forms a volume: at least 5 slices of the same size, parallel, evenly spaced (within 10%) and without gantry tilt. Otherwise the MPR button is disabled and its tooltip gives the reason, e.g. "MPR needs at least 5 slices; this series has 1." These rules are pure and unit tested.
- **Planes:** each has its own colour (axial red, sagittal yellow, coronal green) on its frame, its label and its reference line in the other planes; its own slice scrollbar and slice counter; and orientation labels derived from the camera, so they stay correct for rotated planes.
- **Crosshairs (C):** a click or drag in one plane moves the other two to that point; dragging a reference line moves that plane, and its ends rotate it for oblique planes. With another tool selected, the lines stay visible.
- **Window/level, invert and reset** apply to all three planes at once (a Cornerstone VOI synchronizer). Pan, zoom, Stack Scroll and the wheel work per plane; the arrow, Page and Home/End keys act on the plane clicked last.
- **Measuring and Magnify are off in MPR:** Length, the Measurement menu, Ellipse, Pointer HU, Annotate, Erase and Magnify are disabled there, with a tooltip. Measurements on the original slices are kept.
- Choosing another series in MPR reconstructs it if it qualifies, or else shows it in the panes. Changing the layout, opening another study or returning to the study list closes MPR.

### Phones, tablets and touch

Every tool works by touch, and the layout adapts to small screens.

| Gesture | Does |
| --- | --- |
| One finger | The selected tool: Window/Level, Pan, Stack Scroll, Zoom, Magnify, Length, Angle, Ellipse, Pointer HU, Erase, Crosshairs |
| Two-finger pinch | Zoom, whatever tool is selected |
| Three-finger drag | Pan, whatever tool is selected |
| Drag the slice scrollbar | Move through the slices |

- **Angle by touch:** drag along the first arm, then tap where the second arm ends.
- **Loupe:** while one finger works a tool, a round 2× magnifier above it shows the image and measurements under the fingertip, with crosshairs on the touch point, in stack panes and MPR planes alike. Near the top it moves beside the finger. A second finger (pinch, pan) puts it away until the fingers lift. Not with Magnify, which has its own lens. On a phone it stands in for Pointer HU's corner loupe.
- **Phones:**
  - The study list shows one card per study, with a Sort control.
  - Both side panels open as overlays, the metadata panel full width.
  - The toolbar sits below the image: the tools used most in its top row, the rest in a row that slides sideways, starting with Series and Report.
  - MPR stacks its three planes vertically when the screen is in portrait.
  - The report covers the image and is laid out for a finger:
    - **Back** returns to the image and keeps the draft, without asking.
    - The patient and exam stay in sight at the top, with the template under them.
    - **Add image**, **Key images** and **Measurements** are labelled buttons, with the study's counts.
    - The text reflows to the screen's width at 100%, and images shrink to fit it. They keep their own size for printing, Page view and the Word file.
    - A formatting bar at the bottom offers undo, redo, bold, italic, underline and lists, and keeps the keyboard open. On Chrome for Android it stays above the keyboard. **All tools** shows the full ribbon.
    - A sheet holds the report's name, **Page view** (the printed page, fitted to the width), **Print or save as PDF**, **Export Word file** and **Discard report**.
- **Disabled buttons:** a tap on one that is unavailable for a reason (for example MPR on a single image) shows the reason, since touch screens have no hover tooltips.
- **Under the hood:** after a touch, browsers also send imitation mouse events. The image areas cancel them, because Cornerstone replays a held mouse-down later and a Pointer HU tap would leave a second point. The Angle tool's third point, which Cornerstone places only by mouse, gets a move and a click at the tapped spot instead.

### Metadata panel

Closed by default so the image gets the full width; **Metadata** in the toolbar opens it. It follows the displayed image:

- **Measurements on this image:** values and statistics. Click one to select it (it highlights in the viewport), delete it individually or all at once, and see a count of measurements on other images of the series.
- **Patient:** name, ID, birth date, sex, age.
- **Study:** date and time, description, accession, Study Instance UID.
- **Series:** modality, description, number, body part, protocol, Series Instance UID.
- **Image:** instance number, dimensions, pixel spacing, slice thickness, kVp, window center and width, photometric interpretation, bits stored.
- **File:** name and path, size, transfer syntax, SOP Instance UID.

Missing attributes show as "—". UIDs can be copied. Both side panels slide open and closed (instantly with reduced motion), collapse to give the image the full width, and on small screens open as overlays.

## Screenshots

All screenshots use the generated phantoms and contain no patient data. They are captured with `npm run screenshots`.

| | |
| --- | --- |
| ![Empty study list with the upload options](docs/screenshots/study-list-start.png) | ![Study list after uploading the synthetic sample folder](docs/screenshots/study-list.png) |
| Home: the study list, with the upload options below | The study list after uploading a folder |
| ![MR phantom, zoomed with adjusted window/level](docs/screenshots/viewer-mr.png) | ![MPR of the CT phantom with crosshairs](docs/screenshots/viewer-mpr.png) |
| MR phantom, zoomed, with adjusted window/level | MPR: axial, sagittal and coronal planes linked by crosshairs |
| ![Import report listing files that were not loaded](docs/screenshots/import-report.png) | ![Small-screen layout](docs/screenshots/small-screen.png) |
| Import report: why each file was not loaded | Small screens: panels become overlays |

## Getting started

Requirements: **Node.js 22.18 or later** (the sample generator runs TypeScript directly) and npm. The browser tests use the installed Microsoft Edge by default.

```bash
npm install
cp .env.example .env.local   # then set MONGODB_URI (accounts only)
npm run samples   # writes synthetic phantom DICOM files to ./sample-data/synthetic
npm run dev       # http://localhost:3000 (the viewer: http://localhost:3000/app)
```

`.env.local` holds the MongoDB connection string (`MONGODB_URI`) and database name (`MONGODB_DB`, default `medlens`). It is git-ignored: never commit it. Without it the viewer works, but signing in and registering report that accounts are unavailable.

It also holds the Syncfusion license key for the report and template editor (Document Editor), `NEXT_PUBLIC_SYNCFUSION_LICENSE_KEY`. The key must cover the Document Editor (Document SDK or Essential Studio; an RTE-only key does not). It is inlined into the browser bundle when the app is built, so restart `npm run dev` or rebuild after changing it. Without a valid key the editor still works, but Syncfusion shows a license banner across the top of the window. Syncfusion's usage telemetry is turned off (`src/lib/syncfusion/setup.ts`). The editor itself runs without Syncfusion's document server, so text pasted from other applications loses its formatting. The editor's theme (`@syncfusion/ej2-tailwind3-theme`) imports the Inter font from Google Fonts; a small PostCSS plugin (`scripts/postcss-drop-remote-imports.cjs`) removes that import at build time, so the app still loads nothing from other origins.

Open the viewer, click **Upload**, then **Select folder** and choose `sample-data/synthetic` (or a folder or ZIP of your own studies), or drag it onto the page. Then click a study in the list to open it.

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server (webpack; see [Bundler configuration](#bundler-configuration)) |
| `npm run build` / `npm start` | Production build and server (with the Content Security Policy) |
| `npm run typecheck` | TypeScript, strict mode |
| `npm run lint` | ESLint (Next.js core-web-vitals and TypeScript rules) |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Production build, then browser workflow tests (Playwright) against a throwaway in-memory MongoDB, never the real one |
| `npm run screenshots` | Production build, then recapture `docs/screenshots` and the sharing image, `src/app/opengraph-image.png` |
| `npm run samples` | Regenerate the synthetic sample data in `sample-data/synthetic` |

Importing Word files (.docx, .doc) into a template needs Syncfusion's Word Processor server, a Docker container that converts them for the editor. Start it with the license key from `.env.local`, and point the app at it with `WORD_SERVER_URL` (already in `.env.example`):

```bash
docker compose --env-file .env.local up -d word-processor   # listens on 127.0.0.1:6002
```

Only the app's server calls it (`POST /api/documents/import`); browsers never do. Without it, Import still takes .sfdt and .txt files, and a Word file gets "Word import is unavailable right now".

### Sample data

`npm run samples` writes computer-generated phantoms with no patient information to `sample-data/synthetic/`. It only ever replaces that one folder, so you can keep your own studies elsewhere in `sample-data`, which is git-ignored and never committed. Keep real patient data out of `docs/` and anywhere else that is committed.

- `phantom-ct/`: a 48-slice axial chest CT phantom with lungs (-840 HU), heart (45 HU), spine, a lung nodule and calibration rods. File names deliberately do not follow slice order. There is also a one-image scout series.
- `phantom-mr/`: a 24-slice MR head phantom stored as Implicit VR Little Endian, with instance numbers running opposite to slice position.
- `phantom-compressed/`: the MR phantom as **JPEG-LS lossless** and the CT phantom as **JPEG 2000 lossless**. They are encoded with the same Cornerstone WASM codecs the browser decodes with, and each frame is decoded again during generation to prove the round trip is lossless.
- `edge-cases/`: one file for each intake error path (truncated, multi-frame, structured report, MPEG-2 video, deflated, missing UIDs, DICOMDIR, a duplicate, a text file and a `.DS_Store`). It also holds a three-image "Decode fallback" series whose first image passes intake but cannot be decoded.

## Testing

**Unit tests (Vitest, 243 tests)** cover the pure logic:

- Header parsing and metadata extraction, against Part 10 files built by a small test writer. Its output was cross-checked with the independent dcmjs parser.
- Character sets and missing or malformed attributes.
- Invalid, truncated, unsupported and duplicate files.
- The ZIP reader (stored, deflated, ZIP64, legacy names, encrypted and unsupported entries, damaged archives) and importing DICOM files from inside an archive, against archives built by a small test writer.
- Study and series grouping, slice ordering (including oblique stacks and fallbacks), and orientation labels.
- Which series can be reconstructed in MPR (slice count, missing geometry, sizes, localisers, duplicate positions, uneven spacing, gantry tilt), the orientation of the reformatted planes, and the store's MPR rules.
- File sources: the session source, the File System Access source (reading through folder, file and ZIP handles, permission prompts and Reconnect, moved folders and Relink, changed files, copies with new dates), and the IndexedDB library (save, reload, relink, remove, clear), against in-memory handles and fake-indexeddb.
- Formatting, the tool binding plan, keyboard shortcuts, measurement summaries, the store's navigation and study-opening rules, and the study list (rows, search and sorting).

**Browser tests (Playwright, 26 tests)** run the main workflow in Microsoft Edge against a production build, using real mouse, wheel, keyboard and file-chooser input:

- The empty study list, the upload dialog and its three choosers, and the security policy.
- A ZIP archive dropped on the upload dialog and chosen with Select ZIP: its images load, and its text file, encrypted entry and macOS metadata are reported or skipped.
- Uploading the whole synthetic folder: 3 studies in the list (with every series counted), 148 images, and the 9 rejected files with their reasons.
- Slice navigation with the wheel, keyboard, slice scrollbar and the Stack Scroll tool, and the series card reaching 48/48 images loaded.
- An undecodable image counted as settled, so its series finishes loading at 2 of 3.
- Window/level, zoom, invert and reset.
- Opening the metadata panel from the toolbar, then length, angle and ROI measurements: listing, persistence across slices, and deletion.
- JPEG 2000 and JPEG-LS decoding.
- Viewport layouts: presets, the custom grid and dropping a series on a pane.
- MPR of the 48-slice CT phantom: the button disabled for a single image, with its reason; 48, 256 and 256 slices in the three planes, each showing real anatomy; orientation labels; measurement tools disabled; keys on the active plane; a Crosshairs click moving the other planes; window/level shared by all three; and closing back to the panes.
- Removing one study, and close all.
- Phones and touch, on an emulated 390 × 844 touch screen with real touch events (one to three fingers, through the Chrome DevTools Protocol): study cards that fit the screen, opened with a tap; Window/Level, pinch zoom, three-finger pan, Stack Scroll and the scrollbar; Length, Angle, Ellipse, Pointer HU and Erase by touch, with no stray points; MPR planes stacked, a Crosshairs tap, and the reason shown when tapping a disabled button; copying the image to the clipboard; writing a report by touch (formatting bar, adding the image on screen, the actions sheet, Page view, and Back keeping the draft, marked on the Report button and the study's card).
- The saved library, through File System Access handles backed by the origin private file system (Playwright cannot operate the native pickers, so the tests stand in pickers that return real handles): a folder and a ZIP archive read again after a reload; Reconnect after the permission is withdrawn; Relink after the folder is moved, remembered across another reload; studies from a file input listed after a reload and relinked by choosing them again; Remove study and turning Remember off.

Every browser test also asserts that the Content Security Policy blocked nothing.

```bash
npm test
npm run test:e2e                      # uses Microsoft Edge
$env:PW_CHANNEL="chrome"; npx playwright test --project=e2e   # PowerShell: use Chrome instead
$env:PW_PORT="3200"; npx playwright test                         # PowerShell: if port 3100 is in use
```

**Measurement accuracy** was checked against the phantom's known geometry and values:

| Measurement | DICOM Desk | Ground truth |
| --- | --- | --- |
| Length | 120.000 mm | 120 mm |
| Angle | 90.000° | 90° |
| Lung ROI mean | -840.1 HU | -840 HU |
| Lung ROI range | -852 to -828 HU | the exact ±12 HU noise bounds |
| Heart ROI mean | 45.0 HU | 45 HU |
| Heart ROI area | 201.1 mm² | 201.1 mm² (π·8²) |

This checks the software against synthetic data; it is not clinical validation.

## Architecture

```
src/
  app/                     Next.js App Router entry: layout, error page, global styles, the landing page (/)
    app/                   The viewer (/app)
  components/              React UI only: no DICOM parsing or Cornerstone calls
    app/                   Shell, study-list header, logo, engine status, error banner
    landing/               The landing page: its sections, and the pictures of the app (mock/, images/)
    studies/               Study list: sortable, searchable table and the upload options
    intake/                Empty state, drop overlay, progress, import report dialog
    metadata/              Metadata panel and its Measurements section
    report/                Report panel: template choice and the report document (loaded on first open)
    templates/             Report templates page: list, template form and document
    document/              The Document Editor (Syncfusion), shared by reports and templates
    series/                Study/series sidebar and thumbnails
    viewer/                Stack viewport host, toolbar, slice scrollbar, overlays, loading/error states
    ui/                    Buttons and other primitives
  hooks/                   Window-wide file drop, viewer keyboard shortcuts
  lib/
    dicom/                 Pure DICOM logic: header parsing, metadata extraction, validation,
                           grouping, slice sorting, orientation labels, character sets,
                           transfer syntaxes, formatting
    studyList.ts           Study list rows: building, search and sorting
    intake/                File collection (inputs, drag and drop, folders), ZIP reading,
                           and the concurrent intake pipeline
    sources/               File sources: where each loaded file's bytes come from
                           (FileSource interface, session source, source registry)
    cornerstone/           Cornerstone3D services: initialisation, file-to-imageId mapping
                           and release, stack viewport controller, tool groups and binding
                           plans, measurement summaries, thumbnails
    report/                Report documents (SFDT): fields, the standard report, key images, measurement lists
    templates/             Template fields and rules, the list filters
    shims/                 Build-time module replacements (see Bundler configuration)
  services/                Application services connecting lib/ to the store: intake,
                           engine start-up, viewer commands, measurement sync and report content
  store/                   Zustand application state (metadata and UI state only)
  types/                   Domain models: DicomInstance, DicomSeries, DicomStudy, intake types
tests/
  support/                 A small DICOM Part 10 writer, fixtures and instance builders
  unit/                    Vitest suites
  e2e/                     Playwright workflow tests and the screenshot capture
scripts/                   Synthetic sample-data generator
```

### How the pieces fit together

```
 File / folder / drop
        │  lib/intake/collectFiles       folder traversal, OS-file filtering
        ▼
 services/intakeService ──► lib/intake/runIntake   (6 files in parallel, abortable)
        │
        ▼
 lib/dicom/parseDicomFile                header only: stops at the Pixel Data tag
        ▼
 lib/dicom/extractMetadata ──► assessInstance   (DICOMDIR? identifiers? pixel data?
        │                                         transfer syntax? frames? truncated?)
        ▼
 DicomInstance (metadata only) ──► Zustand store ──► groupInstances ──► studies/series
                                       │              ──► study list
 File ──► file source (sessionSource)  │ open study, selected series, image index, tool
                                       ▼
 components/viewer/StackViewer ──► StackViewportController ──► Cornerstone RenderingEngine
        (ref callback)                 │  dicomfile: image ids, setStack, prefetch
                                       ▼
 services/viewerService ◄── Cornerstone events (new image, VOI, camera, annotations)
        └──► store: displayed image, window/level, zoom, invert, measurements
```

## Design decisions

- **Headers are parsed with dicom-parser, the parser Cornerstone's own image loader is built on.** In Cornerstone 5, `@cornerstonejs/metadata` naturalises the *entire* instance, pixel data included, when an image is loaded. That suits display, but it is too heavy for scanning hundreds of files just to sort them into series. A parse that stops at the Pixel Data tag is cheap, needs no WebGL, and runs in Node for unit tests. The Cornerstone loader reads each file through its `dicomfile:` scheme only when the image is displayed.
- **Imports land on the study list.** After files are read you see what was found (and what was not) and choose which study to open, rather than being taken straight to whichever series happened to sort first.
- **No binary data in state.** Zustand holds plain, serialisable metadata and a `fileId` per image. The `File` behind it is held by a **file source** (`src/lib/sources`): each import is one source, and a `fileId` (`<sourceId>:<n>`) leads back to it. Image ids are resolved asynchronously (`resolveImageIds`) right before a series is displayed, so a source may reopen a file handle or report the file unavailable. Session sources hold files from inputs and drops for this session; File System Access sources read through stored handles, so they can be reopened after a reload.
- **Cornerstone initialises once, in the browser only.** It is imported with dynamic `import()`, so it is never server-rendered and is split out of the initial page bundle. The init promise is memoised, because the image loader's `init()` purges the image cache on every call, so React Strict Mode double effects can't re-initialise it.
- **The rendering engine lives outside React.** `StackViewportController` owns one `RenderingEngine` with one stack viewport. React creates it in a ref callback and destroys it on unmount. Changing series reuses the engine, and requests are versioned, so a slow load never overwrites a newer selection.
- **Load failures are detected by checking the cache, not the promise.** In Cornerstone 5's GPU path, a failed load does not reject `setStack`: the loader reports an `IMAGE_LOAD_ERROR` event and resolves anyway. An image counts as displayed only once it is in the image cache, which is what makes the first-valid-image fallback work.
- **Image ids are never reused.** "Close all" removes files from the loader's `fileManager` one by one, rather than with `purge()`, which would restart numbering at `dicomfile:0`. Otherwise a decode still in flight for a closed file could be served for a new file.
- **Thumbnails go through the shared image cache and Cornerstone's CPU renderer**, one at a time, and are cached as data URLs. `loadImageToCanvas` is avoided on purpose:
  - Its GPU path stalled indefinitely in testing: on overlapping calls in development, and on every call in production.
  - Its CPU path caches colour images as RGBA, which the GPU viewport would then reuse.

  Images are also marked as pre-scaled, as Cornerstone does internally. Without that, CT previews were shifted by a further -1024 HU and rendered black.
- **Tool bindings are a pure, tested plan, applied exactly.** `toolPlan.ts` decides which input each tool listens to, and tests check that exactly one tool holds the left button. Bindings are cleared before the plan is applied, because Cornerstone's `setToolActive` merges new bindings into old ones.
- **Cornerstone is the source of truth.** Toolbar and keyboard commands go to the viewport, and the store is then updated from what Cornerstone reports: the active tool, window/level, zoom, inversion, the displayed image, and every annotation. Measurements exist only in Cornerstone's annotation state, and a tested pure function turns them into panel rows. Event-driven syncs are coalesced to one per animation frame.
- **Navigation requests are versioned, never dropped.** A fast wheel flick or held arrow key issues many requests, and a late result can't snap the index back.
- **Keyboard shortcuts ignore `defaultPrevented`.** Cornerstone's viewport element calls `preventDefault()` on every key press while focused, to track modifier keys, which is exactly after you click on the image. The Playwright tests found this; tests that dispatched events directly to `window` could not have.
- **MPR reuses the image cache.** The volume is made with `createAndCacheVolumeFromImages` once every slice is in the cache, so it shares the stack view's decoded pixels instead of streaming the files again. MPR has its own rendering engine, an MPR-only tool group (manipulation tools plus Crosshairs) and a VOI synchronizer; all three, and the volume, are released when it closes.
- **Cornerstone holds each click for 400 ms** to tell it from a double click, and only then gives it to the active tool. The browser tests wait that long between a click and a tool switch; switching sooner hands the held click to the new tool.
- **Orientation markers** use the radiological convention (patient left on the image's right). Direction components below cos 75° are ignored, so a slightly tilted axial image reads "L"/"P" rather than "LFH".

## Bundler configuration

The npm scripts run Next.js with **webpack** (`next dev --webpack`, `next build --webpack`). Turbopack, the Next.js 16 default, is not used, for the first reason below.

- **A self-spawning worker in `@cornerstonejs/tools`.** `workers/computeWorker.js` imports `utilities/registerComputeWorker.js`, which creates `new Worker(new URL('../workers/computeWorker.js', ...))`, so the worker's bundle spawns itself.
  - **Turbopack** production builds deadlock on this.
  - **Webpack** leaves two chunks unable to hash each other, which sent the development server into an endless reload loop.

  `next.config.ts` uses webpack's `NormalModuleReplacementPlugin` to replace that one module with `src/lib/shims/registerComputeWorker.ts`, which throws if called. The worker only serves segmentation statistics and labelmap contours, which DICOM Desk does not use. Turbopack has no equivalent hook.
- **Node-only `fs` references.** Cornerstone's Emscripten codec loaders contain `require("fs")` in branches that only run under Node. `fs` is aliased to an empty module for browser bundles.
- **Workers and WASM.** The decode worker and WASM codecs are referenced with `new Worker(new URL(..., import.meta.url))` and `new URL('<codec>/decodewasm', import.meta.url)`, which webpack emits as hashed assets. Decoding JPEG 2000 and JPEG-LS through them is covered by the browser tests, under the production Content Security Policy.
- **Content Security Policy (production only).**
  - `connect-src 'self' data: blob:` blocks network requests to other origins.
  - `'wasm-unsafe-eval'` allows the codecs.
  - `worker-src 'self' blob:` allows the decode workers.
  - `'unsafe-inline'` scripts are needed for Next.js's inline bootstrap without nonces.

  The development server skips the policy, because hot reload needs `eval` and WebSockets.

## Technology

Next.js 16 (App Router, webpack) · React 19 · TypeScript 6 (strict) · Tailwind CSS 4 · Zustand 5 · Lucide · Cornerstone3D 5.17 (`core`, `tools`, `dicom-image-loader`, `metadata`) · dicom-parser · Vitest 5 · Playwright

All Cornerstone packages are pinned to the same exact version, because the image loader requires matching peer versions.

## Known limitations

- **Not supported:**
  - Multi-frame images, including enhanced multi-frame CT/MR.
  - 3D volume rendering, slab/MIP views, and MPR of series that are not evenly spaced parallel slices.
  - Measuring on MPR planes.
  - Files that aren't DICOM Part 10 (a 128-byte preamble and the `DICM` prefix are required).
- **Deflated Explicit VR Little Endian is reported as unsupported.** The decoder lists it, but in Cornerstone 5 local files are parsed by dcmjs (through `@cornerstonejs/metadata`), which does not inflate the data set, so no pixel data is found. This was verified in the browser.
- **Compression coverage:** JPEG 2000 and JPEG-LS are verified in the browser tests. The other compressed syntaxes the decoder lists (JPEG baseline/lossless, HTJ2K, RLE, JPEG XL) have not been tested with real files. An undecodable image is skipped, with a notice.
- **Saved library:** only the study list and file locations are kept, not measurements or the import report. Firefox and Safari cannot reopen files after a reload (choose them again). Permission prompts and native pickers are covered in the browser tests by stand-ins, not by the real browser dialogs.
- **Measurements** last only for the session; they are not saved or exported (for example as DICOM SR).
- **Reports** are drafts kept in memory while the study is open: they are lost on reload, when the study is removed and on Close, and never stored or sent anywhere. Print or export the report to keep it. There is no sign-off, versioning or export to DICOM SR or HL7.
- **MPR memory:** the volume is assembled from the decoded slices in Cornerstone's image cache (a quarter of device memory, up to 3 GiB), so very large series may not fit. It is released when MPR closes.
- **Touch:** series cannot be dragged onto a pane by touch (tap a series to show it in the active pane). Pinch zoom and three-finger pan are tested with emulated touch in Chrome and Edge, not on physical devices.
- **Memory:** for each displayed image, Cornerstone also keeps the parsed instance, pixel data included, in its metadata cache. Unlike the image cache, that cache has no size limit. "Close all" releases it, but very long sessions with large series use correspondingly more memory.
- **Console noise:** for files that cannot be decoded, Cornerstone logs "Uncaught (in promise)" errors from its own internal promise chains. They are harmless, and the app shows its own message.
- **Turbopack:** not supported (see [Bundler configuration](#bundler-configuration)).
- **npm audit:** reports advisories in transitive dependencies of Cornerstone (`adm-zip` via `dcmjs`, `fflate` via `vtk.js`). The affected code is those libraries' ZIP extraction, which DICOM Desk never uses (it has its own reader for ZIP uploads), and the suggested fix would downgrade Cornerstone to 0.x.

## Disclaimer

DICOM Desk is an independent educational project. It is not affiliated with, derived from or endorsed by OHIF or the Cornerstone project, and it uses no OHIF code. It is not a medical device, has not been clinically validated, and must not be used for diagnosis or patient care.
