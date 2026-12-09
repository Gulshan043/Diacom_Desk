# DICOM Desk: Project Learning Guide

> A mentor-style walkthrough of **this** codebase (DICOM Desk), written for a developer who knows **Ionic + Angular** well, knows a little React, and is learning Next.js.
>
> Everything here was checked against the source code at commit `d3b3a0f` ("Uploads-only study list and a toolbar-first viewer layout"). When something does not exist in the project, the guide says **"Not found in the current codebase"** instead of pretending it does.
>
> ⚠️ **Work in progress at the time of writing:** uncommitted changes appeared in the working tree while this guide was being written (a per-series "images decoded" progress bar). See [the appendix](#appendix-what-could-not-be-verified) for the affected files. The guide describes the **committed** code.

---

## How to read this guide

**Labels used throughout:**

| Label | Meaning |
| --- | --- |
| ✅ **Implemented** | Exists in the code today. A file path is always given. |
| 🟡 **Partial** | Exists, but with known limits (stated). |
| 💡 **Suggested** | An improvement idea. Not in the code. |
| 📚 **Extra learning** | A concept worth knowing that this project does **not** use. |

**Recommended pace:** don't read it in one sitting. Read Chapters 1–3 first, then keep the app running (`npm run dev`) and the code open side by side while you read Chapters 6–8. Simple rule: *read, then click it in the browser, then find it in the code.*

**One big surprise up front.** This is a Next.js project, but it behaves almost entirely like a **single-page, client-side app**. There is **no backend API, no database, no login, and no `.env` file**. Next.js mostly serves one page, bundles the code, sets security headers, and optimises fonts. All the real work (reading DICOM files, rendering medical images) happens **in the browser**. Keep that in mind: many "Next.js things" in the requested chapters (API routes, middleware, auth, server actions) are honestly marked *not found*.

---

## Table of Contents

- [Important files to study, in order](#important-files-to-study-in-order)
- [Chapter 1: Project Overview](#chapter-1-project-overview)
- [Chapter 2: Technology Stack Explained](#chapter-2-technology-stack-explained)
- [Chapter 3: Complete Folder Structure](#chapter-3-complete-folder-structure)
- [Chapter 4: React Fundamentals Required for This Project](#chapter-4-react-fundamentals-required-for-this-project)
- [Chapter 5: Next.js Architecture](#chapter-5-nextjs-architecture)
- [Chapter 6: Complete Application Flow](#chapter-6-complete-application-flow)
- [Chapter 7: Feature-by-Feature Explanation](#chapter-7-feature-by-feature-explanation)
- [Chapter 8: Important Files Explained Line by Line](#chapter-8-important-files-explained-line-by-line)
- [Chapter 9: API and Data Flow](#chapter-9-api-and-data-flow)
- [Chapter 10: Authentication and Authorization](#chapter-10-authentication-and-authorization)
- [Chapter 11: State Management](#chapter-11-state-management)
- [Chapter 12: Database and Backend Architecture](#chapter-12-database-and-backend-architecture)
- [Chapter 13: Styling and UI Architecture](#chapter-13-styling-and-ui-architecture)
- [Chapter 14: Environment Configuration](#chapter-14-environment-configuration)
- [Chapter 15: Error Handling, Performance and Security](#chapter-15-error-handling-performance-and-security)
- [Chapter 16: Build, Run and Deployment](#chapter-16-build-run-and-deployment)
- [Chapter 17: Real Developer Workflow](#chapter-17-real-developer-workflow)
- [Chapter 18: Angular vs React vs Next.js Comparison](#chapter-18-angular-vs-react-vs-nextjs-comparison)
- [Chapter 19: Common Mistakes and Debugging](#chapter-19-common-mistakes-and-debugging)
- [Chapter 20: Learning Roadmap](#chapter-20-learning-roadmap)
- [Chapter 21: Practical Exercises](#chapter-21-practical-exercises)
- [Chapter 22: Interview Preparation](#chapter-22-interview-preparation)
- [Chapter 23: Glossary](#chapter-23-glossary)
- [Appendix: What could not be verified](#appendix-what-could-not-be-verified)

---

## Important files to study, in order

Study these in this order. Each one builds on the previous.

| # | File | Why at this point |
| --- | --- | --- |
| 1 | [package.json](../package.json) | What the project depends on and which commands exist. |
| 2 | [src/app/layout.tsx](../src/app/layout.tsx) | The root HTML shell: the Next.js entry point. |
| 3 | [src/app/app/page.tsx](../src/app/app/page.tsx) | The viewer's page, at `/app` (a few lines). The landing page, at `/`, is [src/app/page.tsx](../src/app/page.tsx). |
| 4 | [src/types/dicom.ts](../src/types/dicom.ts) | The data model: `DicomInstance`, `DicomSeries`, `DicomStudy`. Learn the nouns first. |
| 5 | [src/types/intake.ts](../src/types/intake.ts) | Import-related types: issues, results. |
| 6 | [src/store/viewerStore.ts](../src/store/viewerStore.ts) | **The heart of the app.** All shared state and every state-changing action. |
| 7 | [src/components/app/DicomDeskApp.tsx](../src/components/app/DicomDeskApp.tsx) | The top-level component. It decides between "study list" and "viewer". |
| 8 | [src/components/ui/Button.tsx](../src/components/ui/Button.tsx) | Smallest reusable component: props, variants, `...rest`. |
| 9 | [src/components/studies/StudyListView.tsx](../src/components/studies/StudyListView.tsx) + [StudyTable.tsx](../src/components/studies/StudyTable.tsx) | Local state, `useMemo`, props down / callbacks up. |
| 10 | [src/lib/studyList.ts](../src/lib/studyList.ts) | Pure functions for search and sort, easy to read. |
| 11 | [src/services/intakeService.ts](../src/services/intakeService.ts) | How a UI click becomes an import. |
| 12 | [src/lib/intake/runIntake.ts](../src/lib/intake/runIntake.ts) | The concurrent import pipeline. |
| 13 | [src/lib/dicom/parseDicomFile.ts](../src/lib/dicom/parseDicomFile.ts) → [assessInstance.ts](../src/lib/dicom/assessInstance.ts) | How a file is read and validated. |
| 14 | [src/lib/dicom/groupInstances.ts](../src/lib/dicom/groupInstances.ts) + [sortInstances.ts](../src/lib/dicom/sortInstances.ts) | How files become studies and series. |
| 15 | [src/hooks/useWindowFileDrop.ts](../src/hooks/useWindowFileDrop.ts) | A real custom hook with effects and refs. |
| 16 | [src/components/viewer/ViewerArea.tsx](../src/components/viewer/ViewerArea.tsx) | `next/dynamic` and client-only loading. |
| 17 | [src/components/viewer/StackViewer.tsx](../src/components/viewer/StackViewer.tsx) | The hardest React file: ref callbacks, effects, a non-React engine. |
| 18 | [src/lib/cornerstone/initCornerstone.ts](../src/lib/cornerstone/initCornerstone.ts) + [stackViewport.ts](../src/lib/cornerstone/stackViewport.ts) | The imaging-engine wrapper. |
| 19 | [src/services/viewerService.ts](../src/services/viewerService.ts) | Toolbar/keyboard commands and syncing Cornerstone back into the store. |
| 20 | [next.config.ts](../next.config.ts) | Security headers and bundler (webpack) customisation. |

---

## Chapter 1: Project Overview

### 1.1 What this project does

**DICOM Desk** is a **browser-based medical image viewer**. **DICOM** (Digital Imaging and Communications in Medicine) is the standard file format for CT, MR and X-ray images. A CT scan, for example, is a folder of hundreds of `.dcm` files, one per slice.

With DICOM Desk you:

1. Choose files or a folder (or drag and drop them onto the window).
2. The app reads each file's **header** (the metadata part, not the pixels) and decides if it can be displayed.
3. It groups files into **studies** (one patient visit) and **series** (one scan within that visit), and puts the slices of each series in the correct anatomical order.
4. It shows a **study list** (home screen). You click a study to open the **viewer**.
5. The viewer shows the images with professional radiology tools: window/level (brightness/contrast), zoom, pan, scroll through slices, invert, length, angle and elliptical ROI (region of interest) measurements.
6. A **metadata panel** shows patient, study, series and image attributes. An **import report** explains, in plain language, why any file was not loaded.

Simple bhasha mein: *a mini radiology workstation that runs in a browser tab, and never uploads anything.*

### 1.2 What problem it solves

- Opening DICOM normally needs installed desktop software. This works in any modern browser.
- **Privacy:** medical images contain patient data. Here, files are read only through the browser's **File API**. In production a **Content Security Policy** stops the browser from sending data to any other server ([next.config.ts](../next.config.ts)).
- Real-world DICOM folders are messy (duplicates, broken files, non-image files, index files). The app explains every rejected file.

### 1.3 Intended users

The package.json description says it all: *"Educational portfolio project, not for clinical use."* The intended users are developers, students and reviewers who want to see a well-engineered DICOM viewer. It is **not a medical device** (the UI says so in [StudyListView.tsx](../src/components/studies/StudyListView.tsx) and [README.md](../README.md)).

### 1.4 Main features (all ✅ Implemented)

| Feature | Main files |
| --- | --- |
| Import files, folders, ZIP archives, or drag and drop | [UploadDialog.tsx](../src/components/intake/UploadDialog.tsx), [intakeService.ts](../src/services/intakeService.ts), [zip.ts](../src/lib/intake/zip.ts), [expandArchives.ts](../src/lib/intake/expandArchives.ts), [useWindowFileDrop.ts](../src/hooks/useWindowFileDrop.ts) |
| Header-only parsing and validation with clear reasons | [parseDicomFile.ts](../src/lib/dicom/parseDicomFile.ts), [assessInstance.ts](../src/lib/dicom/assessInstance.ts) |
| Group into studies and series, smart slice ordering | [groupInstances.ts](../src/lib/dicom/groupInstances.ts), [sortInstances.ts](../src/lib/dicom/sortInstances.ts) |
| Searchable, sortable study list | [StudyListView.tsx](../src/components/studies/StudyListView.tsx), [studyList.ts](../src/lib/studyList.ts) |
| Import report dialog | [ImportReportDialog.tsx](../src/components/intake/ImportReportDialog.tsx) |
| Stack viewer (Cornerstone3D) with fallback to first decodable image | [StackViewer.tsx](../src/components/viewer/StackViewer.tsx), [stackViewport.ts](../src/lib/cornerstone/stackViewport.ts) |
| Tools: W/L, zoom, pan, stack scroll, invert, reset | [ViewerToolbar.tsx](../src/components/viewer/ViewerToolbar.tsx), [viewportTools.ts](../src/lib/cornerstone/viewportTools.ts), [toolPlan.ts](../src/lib/cornerstone/toolPlan.ts) |
| Measurements: length, angle, elliptical ROI | [viewerService.ts](../src/services/viewerService.ts), [measurements.ts](../src/lib/cornerstone/measurements.ts), [MeasurementsSection.tsx](../src/components/metadata/MeasurementsSection.tsx) |
| Keyboard shortcuts | [shortcuts.ts](../src/lib/shortcuts.ts), [useViewerShortcuts.ts](../src/hooks/useViewerShortcuts.ts) |
| Slice scrollbar | [SliceScrollbar.tsx](../src/components/viewer/SliceScrollbar.tsx) |
| Overlays: patient info, W/L, zoom, orientation letters | [ViewportOverlay.tsx](../src/components/viewer/ViewportOverlay.tsx), [orientation.ts](../src/lib/dicom/orientation.ts) |
| Series thumbnails | [SeriesThumbnail.tsx](../src/components/series/SeriesThumbnail.tsx), [thumbnails.ts](../src/lib/cornerstone/thumbnails.ts) |
| Metadata panel with copyable UIDs | [MetadataPanel.tsx](../src/components/metadata/MetadataPanel.tsx) |
| Rendering-engine status badge (GPU / CPU / error + retry) | [EngineStatusBadge.tsx](../src/components/app/EngineStatusBadge.tsx), [engineService.ts](../src/services/engineService.ts) |
| Close all images (frees memory) | `clearDataset` in [intakeService.ts](../src/services/intakeService.ts) |
| Responsive layout (panels become overlays on small screens) | [DicomDeskApp.tsx](../src/components/app/DicomDeskApp.tsx), [SeriesPanel.tsx](../src/components/series/SeriesPanel.tsx) |

### 1.5 Technologies at a glance

Next.js 16.4 (App Router, built with webpack) · React 19.3 · TypeScript 6 (strict) · Tailwind CSS 4 · Zustand 5 (state) · Cornerstone3D 5.17 (medical image rendering) · dicom-parser (header parsing) · pako (inflate) · lucide-react (icons) · Vitest (unit tests) · Playwright (browser tests). Chapter 2 explains each one.

### 1.6 How the application works (high level)

Think of the app as **four layers**. Each layer only talks to the one below it:

1. **UI layer** (`src/components`, `src/hooks`): React components draw the screen and react to clicks.
2. **Service layer** (`src/services`): plain TypeScript modules that coordinate work. A component calls `importFiles(...)` or `selectTool('Zoom')`, and the service does the rest.
3. **State layer** (`src/store/viewerStore.ts`): one Zustand store. It holds plain data (metadata, which series is selected, which tool is active). Components *subscribe* to it.
4. **Domain / engine layer** (`src/lib`): pure DICOM logic (`lib/dicom`), file handling (`lib/intake`), and a wrapper around Cornerstone3D (`lib/cornerstone`).

Angular way to think about it: `components` = your components, `services` = your `@Injectable({ providedIn: 'root' })` services, `store` = an NgRx store or a service with `BehaviorSubject`s, `lib` = framework-free helper classes and pure functions.

### 1.7 Architecture diagram

```mermaid
flowchart TD
    subgraph Browser["Browser tab (everything runs here)"]
        UI["UI layer<br/>src/components + src/hooks<br/>React components"]
        SVC["Service layer<br/>src/services<br/>intakeService, viewerService, engineService"]
        STORE["State layer<br/>src/store/viewerStore.ts<br/>Zustand store"]
        DICOM["lib/dicom<br/>parse, validate, group, sort"]
        INTAKE["lib/intake<br/>collect files, runIntake; lib/sources: file sources"]
        CS["lib/cornerstone<br/>engine init, viewport, tools, thumbnails"]
        CORE["Cornerstone3D libraries<br/>WebGL rendering, Web Workers, WASM codecs"]
        FILES["User's local files<br/>File API, never uploaded"]
    end
    NEXT["Next.js server<br/>serves the page, JS bundles,<br/>security headers"]

    NEXT -->|"HTML + JS + CSS"| UI
    UI -->|"calls functions"| SVC
    UI -->|"subscribes with selectors"| STORE
    SVC -->|"getState and actions"| STORE
    SVC --> INTAKE
    INTAKE --> DICOM
    INTAKE --> FILES
    SVC --> CS
    UI -->|"StackViewer creates the viewport"| CS
    CS --> CORE
    CORE -->|"reads pixels via dicomfile: ids"| FILES
    CS -->|"events: new image, VOI, camera, annotations"| SVC
```

---

## Chapter 2: Technology Stack Explained

Everything below comes from [package.json](../package.json). Versions are **pinned exactly** (no `^`), which makes builds reproducible.

### 2.1 Runtime dependencies (shipped to the browser)

| Package | Version | What it is | Why / where used | Essential? |
| --- | --- | --- | --- | --- |
| `next` | 16.4.6 | React framework: routing, bundling, server, fonts, headers | Whole app. Entry in [src/app](../src/app). Config in [next.config.ts](../next.config.ts) | Essential |
| `react`, `react-dom` | 19.3.1 | UI library and its browser renderer | Every component in [src/components](../src/components) | Essential |
| `zustand` | 5.1.0 | Tiny state-management library | One store: [viewerStore.ts](../src/store/viewerStore.ts) | Essential (could be replaced by Context + `useReducer`, but with more code) |
| `@cornerstonejs/core` | 5.17.1 | Medical image rendering engine (WebGL, viewports, cache) | [initCornerstone.ts](../src/lib/cornerstone/initCornerstone.ts), [stackViewport.ts](../src/lib/cornerstone/stackViewport.ts), [thumbnails.ts](../src/lib/cornerstone/thumbnails.ts) | Essential |
| `@cornerstonejs/tools` | 5.17.1 | Interaction tools: W/L, zoom, pan, scroll, measurements, annotation state | [viewportTools.ts](../src/lib/cornerstone/viewportTools.ts), [viewerService.ts](../src/services/viewerService.ts) | Essential |
| `@cornerstonejs/dicom-image-loader` | 5.17.1 | Loads and decodes DICOM pixel data (web workers + WASM codecs) | [initCornerstone.ts](../src/lib/cornerstone/initCornerstone.ts), [imageIds.ts](../src/lib/cornerstone/imageIds.ts) | Essential |
| `@cornerstonejs/metadata` | 5.17.1 | Metadata providers the loader uses | Initialised in [initCornerstone.ts](../src/lib/cornerstone/initCornerstone.ts), cache cleared in [imageIds.ts](../src/lib/cornerstone/imageIds.ts) | Essential (peer of the loader) |
| `dicom-parser` | 1.8.21 | Low-level DICOM byte parser | Header parsing in [parseDicomFile.ts](../src/lib/dicom/parseDicomFile.ts) and [dataSetReader.ts](../src/lib/dicom/dataSetReader.ts) | Essential |
| `pako` | 2.1.0 | zlib/deflate in JavaScript | `inflateRaw` for "Deflated" DICOM headers in [parseDicomFile.ts](../src/lib/dicom/parseDicomFile.ts) | Optional (only for one rare file type) |
| `lucide-react` | 1.72.0 | SVG icon set as React components | Every icon (`<Upload />`, `<Ruler />`, ...) | Optional (any icon set would do) |

> **Why are all Cornerstone packages on the same exact version?** The README explains it: the image loader requires matching peer versions. Upgrading one means upgrading all four.

### 2.2 Development dependencies (tools, not shipped)

| Package | What it is | Where used |
| --- | --- | --- |
| `typescript` 6.0.3 | Type checker | [tsconfig.json](../tsconfig.json), `npm run typecheck` |
| `@types/*` | Type definitions for Node, React, pako | Used by TypeScript only |
| `tailwindcss` 4.3.5 + `@tailwindcss/postcss` | Utility-first CSS framework and its PostCSS plugin | [postcss.config.mjs](../postcss.config.mjs), [globals.css](../src/app/globals.css) |
| `eslint` 9 + `eslint-config-next` | Linter with Next.js rules (core-web-vitals + TypeScript) | [eslint.config.mjs](../eslint.config.mjs) |
| `vitest` 5.1.0 (+ `vite`) | Unit-test runner (Jest-like) | [vitest.config.ts](../vitest.config.ts), [tests/unit](../tests/unit) |
| `@playwright/test` 1.65 | Real-browser end-to-end testing | [playwright.config.ts](../playwright.config.ts), [tests/e2e](../tests/e2e) |

📚 *Not used:* Axios, React Query/TanStack Query, Redux, React Hook Form, Zod, NextAuth, Prisma, any UI component library (MUI, shadcn, Ionic). Don't search for them.

### 2.3 What to learn for each

| Technology | Minimum you need for this project |
| --- | --- |
| React | Components, props, `useState`, `useEffect`, `useMemo`, `useCallback`, `useRef`, `memo` (Chapter 4) |
| Next.js | App Router files (`layout.tsx`, `page.tsx`, `error.tsx`), `'use client'`, `next/dynamic`, `next/font`, `next.config.ts` (Chapter 5) |
| Zustand | `create`, selectors, `getState()` (Chapter 11) |
| Tailwind | Utility classes, responsive prefixes, `@theme` tokens (Chapter 13) |
| Cornerstone3D | Rendering engine, viewport, imageId, tool group, annotation events (Chapters 7–8) |
| DICOM basics | Study / series / instance, UIDs, transfer syntax, window/level (Glossary) |

### 2.4 Key concept comparisons

**React vs Next.js.** React is a *library* for building UI out of components. That's all: no router, no build setup, no server. **Next.js** is a *framework* built on React. It adds file-based routing, a build system (webpack/Turbopack), server rendering, font/image optimisation, and a Node server. Angular is closer to Next.js in scope: Angular = framework, React = only the "component" part of it.

**JavaScript vs TypeScript.** TypeScript is JavaScript plus static types, which are removed at build time. You already know this from Angular. This project uses **strict** TypeScript with extra safety flags (see [tsconfig.json](../tsconfig.json)): `noUncheckedIndexedAccess` means `array[i]` has type `T | undefined`, so you will see many `?? null`, `as string` and `if (!x) return` guards. That's why.

**CSR vs SSR.**
- **Client-side rendering (CSR):** the browser downloads JS, then JS builds the HTML. Classic Angular/Ionic apps do this.
- **Server-side rendering (SSR):** the server (or the build) produces HTML first, and then JS "hydrates" it (attaches event handlers).
- **In this project:** the page HTML for `/` is produced by Next.js (during the build, see below), showing the empty study list. After that, **everything is client-side**: the store, imports, the viewer. The Cornerstone viewer is explicitly **never** server-rendered (`ssr: false` in [ViewerArea.tsx](../src/components/viewer/ViewerArea.tsx)).

**Static vs dynamic rendering.**
- **Static:** HTML generated once at `next build`, then served as-is to everyone.
- **Dynamic:** HTML generated per request (needed if you read cookies, headers or per-user data).
- **In this project:** the page uses no request-specific data (no cookies, no `headers()`, no dynamic params), so Next.js can prerender `/` statically. To confirm, run `npm run build` and look for `○ (Static)` next to `/` in the route table.

**Server Components vs Client Components** (the most important Next.js App Router idea).
- A **Server Component** runs only on the server or at build time. It can't use state, effects or browser APIs. Its code is not sent to the browser. In the App Router, files are Server Components **by default**.
- A **Client Component** starts with `'use client'`. It can use hooks, events and `window`. It is still pre-rendered to HTML once, then hydrated in the browser.
- **In this project:** [layout.tsx](../src/app/layout.tsx) and [app/page.tsx](../src/app/app/page.tsx) are Server Components. `app/page.tsx` renders `<DicomDeskApp />`, which starts with `'use client'`, so from there **everything below is client code**. [error.tsx](../src/app/error.tsx) must be a Client Component (a Next.js rule for error boundaries).

**Frontend vs backend responsibilities.**

| Responsibility | Usually | In DICOM Desk |
| --- | --- | --- |
| Draw UI, handle input | Frontend | Frontend (React) |
| Read and validate data | Backend | **Frontend** (`lib/dicom`, in the browser) |
| Store data | Backend DB | **Browser memory only** (Zustand + file sources + Cornerstone cache). Lost on reload. |
| Security headers | Backend | Next.js server ([next.config.ts](../next.config.ts)) |
| Serve assets | Backend/CDN | Next.js server |

---

## Chapter 3: Complete Folder Structure

### 3.1 The actual tree

Generated folders (`node_modules`, `.next`, `test-results`) and git-ignored data (`sample-data`) are omitted. There is **no `public/` folder** (the previous commit removed the built-in sample that lived there).

```
MedLens/                          (project folder; the app is called "dicom-desk")
├── package.json                  scripts + exact dependency versions
├── package-lock.json             npm lockfile
├── next.config.ts                Next.js config: security headers, webpack tweaks
├── tsconfig.json                 TypeScript (strict), "@/..." path alias
├── eslint.config.mjs             ESLint flat config (Next.js rules)
├── postcss.config.mjs            Enables Tailwind CSS v4
├── vitest.config.ts              Unit tests: node environment, tests/unit/**
├── playwright.config.ts          Browser tests: Edge, port 3100, production build
├── README.md                     Detailed project documentation
├── .gitignore                    Ignores node_modules, .next, sample-data, .env*, ...
├── docs/
│   ├── screenshots/              PNGs captured by `npm run screenshots`
│   └── PROJECT_LEARNING_GUIDE.md this guide
├── scripts/
│   └── generate-sample-data.ts   Writes synthetic phantom DICOM files
├── src/
│   ├── app/                      Next.js App Router (routing lives here)
│   │   ├── layout.tsx            <html>/<body>, fonts, metadata
│   │   ├── page.tsx              Route "/" → the landing page
│   │   ├── app/page.tsx          Route "/app" → <DicomDeskApp />
│   │   ├── error.tsx             Error boundary UI for the route
│   │   ├── globals.css           Tailwind import + design tokens
│   │   └── icon.svg              Favicon (file convention)
│   ├── components/               React UI, grouped by feature
│   │   ├── app/                  DicomDeskApp, AppHeader, EngineStatusBadge, ErrorBanner, Logo
│   │   ├── studies/              StudyListView, StudyTable
│   │   ├── intake/               DropOverlay, IntakeProgressView, ImportReportDialog,
│   │   │                         IntakeReport, InstanceTable, IssueList
│   │   ├── series/               SeriesPanel, SeriesThumbnail
│   │   ├── viewer/               ViewerArea, StackViewer, ViewerToolbar, SliceScrollbar,
│   │   │                         ViewportOverlay, ViewportStatus
│   │   ├── metadata/             MetadataPanel, MeasurementsSection
│   │   └── ui/                   Button, IconButton
│   ├── hooks/                    useWindowFileDrop, useViewerShortcuts
│   ├── services/                 intakeService, viewerService, engineService
│   ├── store/                    viewerStore (Zustand)
│   ├── types/                    dicom.ts, intake.ts (domain models)
│   └── lib/                      framework-free logic
│       ├── dicom/                parseDicomFile, extractMetadata, dataSetReader, assessInstance,
│       │                         groupInstances, sortInstances, orientation, charset,
│       │                         transferSyntax, tags, format
│       ├── intake/               collectFiles, zip, expandArchives, runIntake (file sources: src/lib/sources)
│       ├── cornerstone/          initCornerstone, imageIds, stackViewport, viewportTools,
│       │                         toolPlan, measurements, thumbnails
│       ├── shims/                empty-module, registerComputeWorker (build-time replacements)
│       ├── studyList.ts          study-list rows, search, sort
│       ├── shortcuts.ts          keyboard → command mapping
│       ├── path.ts               parentFolder(), plural()
│       └── cn.ts                 className joiner
└── tests/
    ├── unit/                     11 Vitest suites (153 tests)
    ├── e2e/                      Playwright specs, helpers, global setup
    └── support/                  test DICOM writer, fixtures, instance builders
```

### 3.2 What each important folder is for

| Folder | Purpose | What belongs here | Who depends on it | If you remove/modify it |
| --- | --- | --- | --- | --- |
| `src/app` | Next.js **routing**. Each folder = URL segment, `page.tsx` = page | Only route files and global CSS | Next.js itself | Removing `page.tsx` = 404 on `/`. Removing `layout.tsx` = build error (root layout is required) |
| `src/components` | Everything you **see** | React components, grouped by feature | `page.tsx` (via `DicomDeskApp`) | Visual/behaviour changes. Safe area to experiment |
| `src/components/ui` | Generic building blocks | Buttons and other primitives with no app knowledge | Almost every component | Changing `Button` changes buttons everywhere |
| `src/hooks` | Reusable React logic (custom hooks) | Functions named `useSomething` that use other hooks | `DicomDeskApp`, `ViewerArea` | Drag-drop or keyboard shortcuts stop working |
| `src/services` | **Coordinators** between UI, store and lib | Plain async functions; module-level singletons | Components, hooks | Most features break, because components call these |
| `src/store` | Shared state | One Zustand store | Components, services, tests | Everything breaks. Change carefully and update `tests/unit/viewerStore.test.ts` |
| `src/types` | Shared TypeScript types | Interfaces and type aliases only (no runtime code) | Everyone | Type errors across the project (caught by `npm run typecheck`) |
| `src/lib/dicom` | Pure DICOM logic | Functions with no React, no Cornerstone, no DOM | intake pipeline, components (formatting) | Wrong parsing or grouping. Heavily unit-tested, so tests tell you |
| `src/lib/intake` | Getting files in | File pickers, drag-drop traversal, file registry, pipeline | `intakeService`, `useWindowFileDrop` | Import breaks |
| `src/lib/cornerstone` | The **only** place that talks to Cornerstone3D | Engine init, viewport controller, tools, thumbnails | services, `StackViewer`, `SeriesThumbnail` | Viewer breaks |
| `src/lib/shims` | Build-time module replacements | Tiny files swapped in by [next.config.ts](../next.config.ts) | The bundler | Build fails or the dev server reload-loops (README explains) |
| `tests` | Automated tests | Unit, e2e, support utilities | `npm test`, `npm run test:e2e` | You lose your safety net |
| `scripts` | Developer scripts | Sample-data generator (runs in Node) | `npm run samples`, e2e global setup | You can't create test data |

### 3.3 Dependency direction (who imports whom)

```mermaid
flowchart LR
    app["src/app"] --> components
    components --> hooks
    components --> services
    components --> store
    components --> libpure["lib/dicom (format), lib/studyList, lib/path, lib/cn"]
    components -->|"StackViewer, SeriesThumbnail only"| libcs["lib/cornerstone"]
    hooks --> services
    hooks --> store
    hooks --> libintake["lib/intake"]
    services --> store
    services --> libintake
    services --> libcs
    store --> libdicom["lib/dicom (groupInstances)"]
    libintake --> libdicom
    libcs --> libintake
    types["src/types"] -.->|"used by everyone"| store
```

A good rule the code mostly follows: **`lib/` never imports React or the store.** That's why most of `lib/` can be unit-tested in plain Node ([vitest.config.ts](../vitest.config.ts) uses `environment: 'node'`). It's like keeping business logic out of Angular components so it can be tested without `TestBed`.

> Small note: the README's architecture section says `components/` makes "no DICOM parsing or Cornerstone calls". In practice, `StackViewer.tsx` and `SeriesThumbnail.tsx` call the Cornerstone *wrappers* in `lib/cornerstone` (never Cornerstone directly). The README also lists an "Empty state" under `intake/`, but no such component exists: the empty message is the `emptyMessage` prop of `StudyTable`.

### 3.4 Most important files to understand first

1. [src/store/viewerStore.ts](../src/store/viewerStore.ts): the shape of the whole app's state.
2. [src/components/app/DicomDeskApp.tsx](../src/components/app/DicomDeskApp.tsx): what renders, and when.
3. [src/services/intakeService.ts](../src/services/intakeService.ts) and [src/services/viewerService.ts](../src/services/viewerService.ts): what happens on user actions.
4. [src/types/dicom.ts](../src/types/dicom.ts): the data you're moving around.

---

## Chapter 4: React Fundamentals Required for This Project

Each concept uses the same structure: **definition → tiny example → where it's used in this project → Angular comparison → common mistakes.** Concepts that are *not* used in this project are clearly marked 📚.

### 4.1 Functional components ✅

**Definition.** A React component is just a **function that returns UI**. React calls it again every time its data changes. No classes, no decorators.

```tsx
function Hello({ name }: { name: string }) {
  return <p>Hello {name}</p>;
}
```

**In this project:** every component is a function. The simplest is [Logo.tsx](../src/components/app/Logo.tsx): no props, no state, just returns SVG + text.

**Angular comparison.** In Angular, a component is a class plus a template plus a `@Component` decorator, and Angular change detection updates the template. In React, **the function *is* the template**, and "change detection" means *React calls your function again* and compares the result (the "virtual DOM diff").

> Yeh yaad rakho: a component function runs **many times**. Never do expensive or side-effect work (like `fetch`, `addEventListener`, `new RenderingEngine()`) directly in the function body. Put it in `useEffect`, an event handler, or a ref callback.

**Common mistakes:** naming a component in lowercase (`function logo()`); React treats `<logo />` as an HTML tag. Components must start with a capital letter.

### 4.2 JSX and TSX ✅

**Definition.** JSX is HTML-like syntax inside JavaScript. `.tsx` = TypeScript + JSX. It compiles to function calls (`jsx('p', { children: ... })`).

Key differences from Angular templates and HTML:

| HTML / Angular | JSX |
| --- | --- |
| `class="..."` | `className="..."` |
| `for="..."` | `htmlFor="..."` |
| `{{ value }}` | `{value}` |
| `(click)="fn()"` | `onClick={fn}` or `onClick={() => fn(x)}` |
| `[disabled]="flag"` | `disabled={flag}` |
| `style="width: 50%"` | `style={{ width: '50%' }}` (an object) |
| `<!-- comment -->` | `{/* comment */}` |

**In this project:** [IntakeProgressView.tsx](../src/components/intake/IntakeProgressView.tsx) uses an inline style object for the progress bar width:

```tsx
<div className="h-full rounded-full bg-accent ..." style={{ width: `${percent}%` }} />
```

### 4.3 Props ✅

**Definition.** Props are the inputs to a component, passed like HTML attributes. Read-only for the child.

**In this project:** [StudyTable.tsx](../src/components/studies/StudyTable.tsx) declares its props with an interface:

```tsx
interface StudyTableProps {
  rows: StudyRow[];
  sort: StudySort;
  onSort: (key: StudySortKey) => void;   // a callback prop
  onOpen: (row: StudyRow) => void;       // a callback prop
  emptyMessage: ReactNode;               // any renderable content
}

export function StudyTable({ rows, sort, onSort, onOpen, emptyMessage }: StudyTableProps) { ... }
```

And [StudyListView.tsx](../src/components/studies/StudyListView.tsx) passes them:

```tsx
<StudyTable rows={rows} sort={sort} onSort={onSort} onOpen={(row) => openStudy(row.studyInstanceUID)} emptyMessage={...} />
```

**Angular comparison.**

| Angular | React |
| --- | --- |
| `@Input() rows!: StudyRow[]` | `rows` prop |
| `@Output() open = new EventEmitter<StudyRow>()` + `(open)="..."` | `onOpen` prop, which is just a function |
| `this.open.emit(row)` | `onOpen(row)` |

There's no `EventEmitter` in React. The parent passes a function down, and the child calls it. Simple.

**Props with defaults and "rest" props.** [Button.tsx](../src/components/ui/Button.tsx):

```tsx
export function Button({ variant = 'secondary', size = 'md', icon: Icon, className, children, ...props }: ButtonProps) {
  return (
    <button type="button" className={cn(base, variants[variant], sizes[size], className)} {...props}>
      {Icon && <Icon aria-hidden className="size-4" strokeWidth={1.75} />}
      {children}
    </button>
  );
}
```

- `variant = 'secondary'` is a default value.
- `icon: Icon` renames the prop to a capitalised variable, so it can be rendered as `<Icon />` (a component must be capitalised).
- `...props` collects *everything else* (`onClick`, `disabled`, `title`, ...) and spreads it onto the `<button>`. Because `ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>`, TypeScript knows every valid button attribute.

**Common mistakes:** mutating props (`props.rows.push(...)`); always create new data instead. Forgetting that `children` is also a prop.

### 4.4 State ✅

**Definition.** State is data that belongs to a component and, when changed, **causes a re-render**. Normal variables are reset on every render; state survives.

**In this project, there are two kinds:**

1. **Local component state** with `useState`: search text, sort order, a thumbnail's loading status, "copied!" feedback.
2. **Shared app state** in Zustand (`useViewerStore`): studies, selected series, active tool, and so on (Chapter 11).

### 4.5 `useState` ✅

```tsx
const [query, setQuery] = useState('');                         // initial value
const [sort, setSort] = useState<StudySort>(DEFAULT_STUDY_SORT); // typed
```

**Where:** [StudyListView.tsx](../src/components/studies/StudyListView.tsx) (search + sort), [SeriesThumbnail.tsx](../src/components/series/SeriesThumbnail.tsx) (loading/ready/error), [MetadataPanel.tsx](../src/components/metadata/MetadataPanel.tsx) `UidField` (copied flag), [IntakeReport.tsx](../src/components/intake/IntakeReport.tsx) (active tab), [StackViewer.tsx](../src/components/viewer/StackViewer.tsx) (the controller object), [useWindowFileDrop.ts](../src/hooks/useWindowFileDrop.ts) (`isDragging`).

**Functional updates.** When the new state depends on the old one, pass a function. From `StudyListView`:

```tsx
const onSort = (key: StudySortKey) =>
  setSort((current) =>
    current.key === key
      ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }   // same column: flip
      : { key, direction: key === 'studyDate' ? 'desc' : 'asc' },          // new column: default
  );
```

**Typed state machines.** [SeriesThumbnail.tsx](../src/components/series/SeriesThumbnail.tsx) uses a *discriminated union*, so impossible states (like "ready but no url") can't happen:

```tsx
type ThumbnailState = { status: 'loading' } | { status: 'ready'; url: string } | { status: 'error' };
```

**Angular comparison.** Like a component property (`query = ''`) in Angular, except that in React you **must** use the setter to trigger an update. Writing `query = 'x'` does nothing visible. With Angular Signals: `query = signal('')` / `query.set('x')` is the closest match.

**Common mistakes:**
- Mutating then setting the same object: `sort.key = 'x'; setSort(sort)`. React compares by reference, sees "same object", and skips the render. Always create a new object.
- Expecting the value to change immediately after `setX(...)`. It changes on the **next** render.

### 4.6 `useEffect` ✅

**Definition.** `useEffect(fn, deps)` runs `fn` **after** React has updated the screen, and again whenever a value in `deps` changes. If `fn` returns a function, React calls it as **cleanup** before re-running the effect and when the component unmounts.

```tsx
useEffect(() => {
  const id = setInterval(tick, 1000);    // setup
  return () => clearInterval(id);        // cleanup
}, []);                                  // [] = only on mount/unmount
```

**Where it's used, with what pattern:**

| File | What the effect does | Pattern |
| --- | --- | --- |
| [DicomDeskApp.tsx](../src/components/app/DicomDeskApp.tsx) | `startEngine()` once; closes the series panel on narrow screens | Run once on mount (`[]`) |
| [useWindowFileDrop.ts](../src/hooks/useWindowFileDrop.ts) | Adds 4 `window` drag listeners, removes them in cleanup | Subscribe + unsubscribe |
| [useViewerShortcuts.ts](../src/hooks/useViewerShortcuts.ts) | Adds a `keydown` listener | Subscribe + unsubscribe |
| [ImportReportDialog.tsx](../src/components/intake/ImportReportDialog.tsx) | Calls `dialog.showModal()` / `dialog.close()` when `open` changes | Sync React state → DOM API |
| [SeriesThumbnail.tsx](../src/components/series/SeriesThumbnail.tsx) | Starts an async thumbnail render, ignores the result if unmounted | Async with a `cancelled` flag |
| [MetadataPanel.tsx](../src/components/metadata/MetadataPanel.tsx) `UidField` | Resets "copied" after 1.5 s | Timer + cleanup |
| [StackViewer.tsx](../src/components/viewer/StackViewer.tsx) | Loads a new stack when the series changes; moves to another image when the index changes | Sync store → imaging engine |
| [error.tsx](../src/app/error.tsx) | Logs the error | Side effect on prop change |

The **async-with-cancel** pattern from `SeriesThumbnail` is worth memorising:

```tsx
useEffect(() => {
  if (!engineReady || !fileId) return;
  let cancelled = false;
  getThumbnail(fileId, Math.round(SIZE * (window.devicePixelRatio || 1))).then(
    (url) => !cancelled && setState({ status: 'ready', url }),
    (error: unknown) => { console.warn(...); if (!cancelled) setState({ status: 'error' }); },
  );
  return () => { cancelled = true; };     // component gone or deps changed → ignore late result
}, [engineReady, fileId]);
```

**Angular comparison.**

| Angular | React `useEffect` |
| --- | --- |
| `ngOnInit` + `ngOnDestroy` | `useEffect(() => { ...; return cleanup }, [])` |
| `ngOnChanges` for an input | `useEffect(..., [thatProp])` |
| `subscription.unsubscribe()` / `takeUntilDestroyed()` | The returned cleanup function |
| `ngAfterViewInit` (DOM is ready) | Effects run after the DOM is updated |

**Common mistakes:**
- **Missing dependencies** → the effect uses stale values. ESLint's `react-hooks/exhaustive-deps` rule (enabled through `eslint-config-next`) warns you.
- **Forgetting cleanup** → duplicate listeners and memory leaks.
- **Surprise double run in development.** `reactStrictMode: true` ([next.config.ts](../next.config.ts)) makes React mount → unmount → mount every component once in dev, so effects run twice. This is intentional: it exposes missing cleanups. This project protects itself. For example, `initCornerstone()` memoises its promise so double calls share one initialisation ([initCornerstone.ts](../src/lib/cornerstone/initCornerstone.ts)).

### 4.7 `useMemo` ✅

**Definition.** `useMemo(() => compute(), deps)` caches a computed value and recomputes only when deps change.

**Where:** [StudyListView.tsx](../src/components/studies/StudyListView.tsx):

```tsx
const allRows = useMemo(() => buildStudyRows(studies), [studies]);
const rows = useMemo(() => sortStudyRows(filterStudyRows(allRows, query), sort), [allRows, query, sort]);
```

Typing in the search box re-renders the component, but `buildStudyRows` doesn't re-run unless `studies` changed. Also used in [IntakeReport.tsx](../src/components/intake/IntakeReport.tsx) (counts) and [MeasurementsSection.tsx](../src/components/metadata/MeasurementsSection.tsx) (filtering measurements).

**Angular comparison:** a **pure pipe**, or `computed()` with Signals.

**Common mistake:** wrapping trivial calculations in `useMemo`. It has a cost too. Use it for lists, sorting, or when a stable reference matters.

### 4.8 `useCallback` ✅

**Definition.** `useCallback(fn, deps)` returns the **same function object** across renders until deps change. Same idea as `useMemo`, but for functions.

**Why it matters here (two real reasons):**

1. **A stable ref callback.** In [StackViewer.tsx](../src/components/viewer/StackViewer.tsx), `attachElement` creates a whole WebGL rendering engine. If it were a new function on every render, React would detach and re-attach it on every render, destroying and recreating the engine. `useCallback(..., [])` prevents that.
2. **Making `memo` work.** [SeriesPanel.tsx](../src/components/series/SeriesPanel.tsx) passes `onSelect` to `SeriesItem`, which is wrapped in `memo`. If `onSelect` were recreated each render, `memo` would see a "new prop" and re-render every item anyway. The same pattern appears in [InstanceTable.tsx](../src/components/intake/InstanceTable.tsx) with `openInstance` and `InstanceRow`.

**`memo` itself** (`React.memo`) wraps a component so it re-renders only when its props change (shallow compare). Used for list rows: `SeriesItem`, `InstanceRow`. *Angular comparison:* `ChangeDetectionStrategy.OnPush`.

### 4.9 `useRef` ✅

**Definition.** `useRef(initial)` gives a box `{ current }` that **survives re-renders** and **does not trigger a re-render** when changed. Two uses: (a) hold a DOM element; (b) hold any mutable value.

| File | Ref | Use |
| --- | --- | --- |
| [ImportReportDialog.tsx](../src/components/intake/ImportReportDialog.tsx) | `dialogRef` | DOM: call `showModal()` on the `<dialog>` |
| [SliceScrollbar.tsx](../src/components/viewer/SliceScrollbar.tsx) | `trackRef` | DOM: measure the track with `getBoundingClientRect()` |
| [SliceScrollbar.tsx](../src/components/viewer/SliceScrollbar.tsx) | `frame` | Value: the pending `requestAnimationFrame` id |
| [useWindowFileDrop.ts](../src/hooks/useWindowFileDrop.ts) | `onDropRef` | Value: the **latest** callback, without re-subscribing listeners |

The "latest callback in a ref" pattern in `useWindowFileDrop`:

```ts
const onDropRef = useRef(onDrop);
useEffect(() => { onDropRef.current = onDrop; }, [onDrop]);   // always up to date
// ...the window listeners (set up once per `enabled`) call onDropRef.current(files)
```

This means the expensive listener setup doesn't depend on `onDrop`, yet the listener never calls an outdated function.

**Ref callbacks (React 19).** Instead of a ref object, `ref` can be a **function** that React calls with the element. In React 19 that function may **return a cleanup**. [StackViewer.tsx](../src/components/viewer/StackViewer.tsx) uses exactly this to create the Cornerstone engine when the `<div>` appears and destroy it when it disappears:

```tsx
const attachElement = useCallback((element: HTMLDivElement | null) => {
  if (!element) return;
  const instance = StackViewportController.create(element);
  // ...create tools, attach, observe resizes...
  return () => { /* disconnect observer, detach, destroy tools and engine */ };
}, []);
// ...
<div ref={attachElement} className="absolute inset-0" data-testid="stack-viewport" />
```

**Angular comparison:** `@ViewChild('dialog') dialog!: ElementRef<HTMLDialogElement>` for DOM refs. For mutable values, a plain private class field (in Angular you don't need refs, because the class instance persists).

**Common mistakes:** reading `ref.current` during render (it may be `null` on first render); using a ref when the UI should update (use state instead).

### 4.10 Custom hooks ✅

**Definition.** A function whose name starts with `use` and that calls other hooks. It packages reusable *stateful* logic.

**In this project:**

| Hook | File | What it encapsulates | Returns |
| --- | --- | --- | --- |
| `useWindowFileDrop(onDrop, enabled)` | [src/hooks/useWindowFileDrop.ts](../src/hooks/useWindowFileDrop.ts) | Whole-window drag-and-drop, with nested `dragenter`/`dragleave` counting | `isDragging: boolean` |
| `useViewerShortcuts()` | [src/hooks/useViewerShortcuts.ts](../src/hooks/useViewerShortcuts.ts) | Global keyboard shortcuts while the viewer is shown | nothing |
| `useViewerStore(selector)` | [src/store/viewerStore.ts](../src/store/viewerStore.ts) | Created by Zustand's `create()`: subscribe to a slice of the store | the selected value |

**Angular comparison.** The closest thing is a service, but with a key difference: a custom hook's state is **per component that calls it**, not a singleton. Two components calling `useWindowFileDrop` would each get their own `isDragging`. For shared singletons, this project uses the Zustand store or service modules instead.

**Rules of hooks** (memorise these): call hooks **only at the top level** of a component or custom hook. Never call them inside `if`, loops or after an early `return`. That's why [ViewerArea.tsx](../src/components/viewer/ViewerArea.tsx) puts `useViewerShortcuts()` inside a separate `ReadyViewer` component instead of calling it conditionally:

```tsx
function ReadyViewer() {
  useViewerShortcuts();      // only mounted when the engine is ready
  return <StackViewer />;
}
```

### 4.11 Conditional rendering ✅

There's no `*ngIf` / `@if`. You use plain JavaScript.

| Pattern | Example from the project | File |
| --- | --- | --- |
| `cond && <X />` | `{isDragging && <DropOverlay />}` | [DicomDeskApp.tsx](../src/components/app/DicomDeskApp.tsx) |
| Ternary | `{isViewing ? <ViewerLayout /> : <StudyListLayout />}` | [DicomDeskApp.tsx](../src/components/app/DicomDeskApp.tsx) |
| Early `return null` | `if (!error) return null;` | [ErrorBanner.tsx](../src/components/app/ErrorBanner.tsx) |
| Multiple early returns (a "state machine view") | loading / error / notice / nothing | [ViewportStatus.tsx](../src/components/viewer/ViewportStatus.tsx) |
| `??` fallback | `{row.patientID ?? <Missing />}` | [StudyTable.tsx](../src/components/studies/StudyTable.tsx) |

**Common mistake:** `{count && <X />}` when `count` is `0` renders the text **"0"**. Use `{count > 0 && <X />}`, as the project does (`{issueCount > 0 && (...)}` in [AppHeader.tsx](../src/components/app/AppHeader.tsx)).

### 4.12 Lists and keys ✅

Use `array.map()` and give each item a stable, unique `key`:

```tsx
{rows.map((row) => (
  <tr key={row.key} ...>...</tr>          // row.key = Study Instance UID
))}
```

Keys used in the project are always **real IDs**: `row.key` (study UID), `series.seriesInstanceUID`, `issue.id`, `m.uid` (annotation UID), `column.key`. Never array indexes.

**Angular comparison:** `*ngFor="...; trackBy: trackById"` or `@for (row of rows; track row.key)`. A React `key` = Angular `track`.

**Common mistake:** `key={index}`. When items are sorted or filtered (like the study list), React would reuse the wrong DOM rows.

### 4.13 Event handling ✅

Events are camelCase props that take functions. Real examples:

- `onClick={() => setOpen(true)}`: [AppHeader.tsx](../src/components/app/AppHeader.tsx)
- `onKeyDown` making a table row work with Enter/Space: [StudyTable.tsx](../src/components/studies/StudyTable.tsx)
- `onPointerDown` / `onPointerMove` with **pointer capture** for dragging the scrollbar thumb: [SliceScrollbar.tsx](../src/components/viewer/SliceScrollbar.tsx)
- `onContextMenu={(e) => e.preventDefault()}` to stop the browser menu, because right-drag means zoom: [StackViewer.tsx](../src/components/viewer/StackViewer.tsx)
- Backdrop click on a `<dialog>`: `if (event.target === event.currentTarget) setOpen(false)` in [ImportReportDialog.tsx](../src/components/intake/ImportReportDialog.tsx)

Events on `window` (drag-drop, keyboard) are **not** React props. They're added in `useEffect` with `addEventListener`, as in the two custom hooks. *Angular comparison:* `@HostListener('window:keydown', ['$event'])`.

### 4.14 Controlled components ✅ (one place)

**Definition.** An input whose value comes from React state, and every keystroke updates that state. React is the "single source of truth".

```tsx
<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} ... />
```

Found in [StudyListView.tsx](../src/components/studies/StudyListView.tsx). This is the **only** text input in the app. *Angular comparison:* `[(ngModel)]="query"`, or a `FormControl` bound with `[formControl]`.

### 4.15 Forms 📚 (not used)

**Not found in the current codebase:** there is no `<form>` element, no submit handler, no validation library (no React Hook Form, no Zod). Validation in this app is about **files**, not forms: [assessInstance.ts](../src/lib/dicom/assessInstance.ts) is effectively the "validator", returning typed failures with user-facing messages.

📚 *For your own learning:* a React form is just controlled inputs + `onSubmit={(e) => { e.preventDefault(); ... }}`. Validation is either hand-written (`if (!value) setError('Required')`) or done with libraries like React Hook Form + Zod. Exercise 14 (Chapter 21) has you build one inside this project.

### 4.16 Context API 📚 (not used)

**Not found in the current codebase:** no `createContext`, no `useContext`, no `<Provider>`. The root layout has **no providers**. Shared state lives in the Zustand store, which needs no provider: you import `useViewerStore` anywhere.

📚 *For learning:* React Context lets a parent provide a value that any descendant can read without passing props through every level. It is the closest thing to Angular's hierarchical **dependency injection**. Many Next.js apps wrap `children` in providers (theme, auth, React Query) inside `layout.tsx`. This one doesn't need to.

### 4.17 Component composition ✅

**Definition.** Build bigger components by nesting smaller ones and passing UI as `children`.

Examples: `Section` and `Field` in [MetadataPanel.tsx](../src/components/metadata/MetadataPanel.tsx), `Group` in [ViewerToolbar.tsx](../src/components/viewer/ViewerToolbar.tsx), `Corner`/`Line` in [ViewportOverlay.tsx](../src/components/viewer/ViewportOverlay.tsx), and `ViewerMessage` in [ViewerArea.tsx](../src/components/viewer/ViewerArea.tsx):

```tsx
function ViewerMessage({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (<div ...><div ...>{icon}{children}</div></div>);
}
// usage
<ViewerMessage icon={spinner}>Starting the imaging engine…</ViewerMessage>
```

Notice that `icon` is a **prop that holds JSX**, like a named slot. *Angular comparison:* `children` = `<ng-content>`; a JSX prop like `icon` = `<ng-content select="[icon]">` or an `@Input() template: TemplateRef`.

Small private components live in the **same file** as their only user (e.g. `ImportReportButton`, `ToolbarButton`, `Divider` in `ViewerToolbar.tsx`). That's a common React convention. In Angular you would usually create separate component files.

### 4.18 Lifting state up ✅

**Definition.** When siblings or parent/child need the same state, keep it in the closest common parent and pass it down as props plus callbacks.

**Example:** the sort order is used by `StudyTable` (to draw arrows) but **owned** by `StudyListView`, which also needs it to sort the rows. So `StudyListView` holds `sort` and passes `sort` + `onSort` down. `StudyTable` is "dumb" (presentational): it doesn't know how sorting works.

When state is needed by components far apart in the tree (toolbar, overlay, panels, viewport), this project goes one step further and puts it in the **Zustand store** instead of lifting it to the top component.

### 4.19 Error handling ✅

| Mechanism | Where | What it catches |
| --- | --- | --- |
| **Error boundary** via Next.js `error.tsx` | [src/app/error.tsx](../src/app/error.tsx) | Exceptions thrown **while rendering** components on the route. Shows "Something went wrong" with **Try again** (`reset`) and **Reload page** |
| `try/catch` in services | [intakeService.ts](../src/services/intakeService.ts) | Import pipeline crashes → `setError(...)` → [ErrorBanner.tsx](../src/components/app/ErrorBanner.tsx) |
| Promise `.then(onOk, onError)` | [StackViewer.tsx](../src/components/viewer/StackViewer.tsx), [engineService.ts](../src/services/engineService.ts) | Image decode failures → viewport error state; engine init failure → "Engine error" badge with retry |
| Typed results instead of exceptions | [assessInstance.ts](../src/lib/dicom/assessInstance.ts) (`{ ok: false, code, message }`) | Bad files become `IntakeIssue`s, not crashes |

> Important: React error boundaries do **not** catch errors in event handlers, timers or promises. That's why the async code uses `try/catch` and `.then(_, onError)` explicitly.

### 4.20 Reusable components ✅

- [Button.tsx](../src/components/ui/Button.tsx): `Button` (variants `primary | secondary | ghost`, sizes `sm | md`, optional icon) and `IconButton` (icon-only, requires an accessible `label`, optional `active` state).
- [cn.ts](../src/lib/cn.ts): a 3-line helper that joins class names and skips falsy values. It's how conditional classes are written:

```ts
cn('base classes', active && 'bg-accent-soft text-accent', className)
```

*Angular comparison:* `[ngClass]="{ 'bg-accent-soft': active }"`.

### 4.21 React concepts used vs not used (summary)

| Used ✅ | Not used 📚 |
| --- | --- |
| Function components, props, children, `memo` | Class components |
| `useState`, `useEffect`, `useMemo`, `useCallback`, `useRef` | `useContext`, `useReducer`, `useLayoutEffect`, `useTransition`, `useOptimistic`, `use()` |
| Ref callbacks with cleanup (React 19) | `forwardRef` (not needed in React 19 anyway) |
| Custom hooks | Portals (`createPortal`). Native `<dialog>` is used instead |
| Error boundary (via `error.tsx`) | Suspense boundaries written by hand |

---

## Chapter 5: Next.js Architecture

### 5.1 Router: App Router ✅

The project uses the **App Router** (the `src/app` folder). There is **no `pages/` folder**, so the older Pages Router is not used.

### 5.2 Topic-by-topic status

| Topic | Status | Details |
| --- | --- | --- |
| File-based routing | ✅ (two pages) | `src/app/page.tsx` → `/` (landing page), `src/app/app/page.tsx` → `/app` (the viewer). |
| Layouts | ✅ (root only) | [src/app/layout.tsx](../src/app/layout.tsx) |
| Pages | ✅ | [src/app/page.tsx](../src/app/page.tsx) |
| Nested routes | Not found | No sub-folders inside `src/app` |
| Dynamic routes (`[id]`) | Not found | — |
| `loading.tsx` | Not found | Loading UI is done in-component (see `next/dynamic` below) |
| `error.tsx` | ✅ | [src/app/error.tsx](../src/app/error.tsx) |
| `not-found.tsx` | Not found | Unknown URLs get Next.js's default 404 page |
| Server Components | ✅ | `layout.tsx`, `page.tsx` |
| Client Components | ✅ | Everything from `DicomDeskApp` down, plus `error.tsx` |
| Server Actions (`'use server'`) | Not found | — |
| Route Handlers (`app/**/route.ts`) / API routes | Not found | No backend endpoints |
| Middleware / Proxy | Not found | No `middleware.ts` / `proxy.ts` (Next.js 16 calls this file convention "proxy") |
| Metadata & SEO | ✅ | `metadata` and `viewport` exports in `layout.tsx`; `icon.svg` favicon |
| Fonts | ✅ | `next/font/google` (Inter, JetBrains Mono) in `layout.tsx` |
| Images (`next/image`) | Not used, on purpose | Thumbnails are browser-generated data URLs. See the ESLint comment in [SeriesThumbnail.tsx](../src/components/series/SeriesThumbnail.tsx) |
| Lazy loading (`next/dynamic`) | ✅ | `StackViewer` with `ssr: false` in [ViewerArea.tsx](../src/components/viewer/ViewerArea.tsx) |
| Navigation (`<Link>`, `useRouter`) | Not found | Screen changes are **state**, not URLs (see 5.6) |
| Redirects / rewrites | Not found | — |
| Custom response headers | ✅ | `headers()` in [next.config.ts](../next.config.ts) (production CSP etc.) |
| Custom bundler config | ✅ | `webpack` + `turbopack` sections in [next.config.ts](../next.config.ts) |

### 5.3 The root layout, explained

```tsx
// src/app/layout.tsx  (Server Component: no 'use client')
import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains-mono', display: 'swap' });

export const metadata: Metadata = { title: 'DICOM Desk', description: '...', applicationName: 'DICOM Desk' };
export const viewport: Viewport = { themeColor: '#0d0f11', colorScheme: 'dark' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="overflow-hidden">{children}</body>
    </html>
  );
}
```

- `children` is the current page (`page.tsx`'s output). Every page is wrapped by this layout. *Angular comparison:* `index.html` + `AppComponent` with a `<router-outlet>`; here, `{children}` is the outlet.
- `metadata` / `viewport` become `<title>`, `<meta name="description">`, `<meta name="theme-color">` and so on. *Angular comparison:* the `Title` and `Meta` services, but declared statically.
- `next/font/google` **downloads the fonts at build time and self-hosts them**, so no request goes to Google at runtime. That's necessary here, because the CSP says `font-src 'self'`. The `variable` option exposes each font as a CSS variable, which [globals.css](../src/app/globals.css) plugs into Tailwind's `--font-sans` / `--font-mono`.
- `overflow-hidden` on `<body>`: the app is a full-screen workstation (`h-dvh`). Inner panels scroll, never the page.

### 5.4 The page: a Server Component that renders a Client Component

```tsx
// src/app/page.tsx
import { DicomDeskApp } from '@/components/app/DicomDeskApp';
export default function HomePage() {
  return <DicomDeskApp />;
}
```

`DicomDeskApp.tsx` begins with `'use client'`. That directive marks a **boundary**: the file and everything it imports become part of the client bundle. That's why some components like [Logo.tsx](../src/components/app/Logo.tsx), [DropOverlay.tsx](../src/components/intake/DropOverlay.tsx), [IssueList.tsx](../src/components/intake/IssueList.tsx) and [Button.tsx](../src/components/ui/Button.tsx) don't need their own `'use client'`: they're imported from client components, so they're client code too.

> Simple bhasha mein: `'use client'` is not "this runs only in the browser". It means "this is interactive. Send its JS to the browser and hydrate it." It is still pre-rendered to HTML once on the server.

### 5.5 Rendering strategy, step by step

1. **At `next build`:** Next.js renders `HomePage` → `DicomDeskApp` with the store's **initial** state (`view: 'studies'`, no studies). That produces the HTML for an empty study list. Effects do **not** run on the server.
2. **In the browser:** the HTML shows immediately. React then **hydrates** it (attaches handlers and runs effects). `startEngine()` begins loading Cornerstone.
3. **Cornerstone is loaded lazily twice over:**
   - `initCornerstone()` uses dynamic `import('@cornerstonejs/core')` and friends, so the heavy imaging libraries are separate chunks downloaded after the page is up.
   - `StackViewer` is loaded with `next/dynamic(..., { ssr: false })`, so its code is only fetched when you open a study, and it is never rendered on the server (it needs WebGL and the DOM).

```tsx
// src/components/viewer/ViewerArea.tsx
const StackViewer = dynamic(() => import('./StackViewer'), {
  ssr: false,
  loading: () => <ViewerMessage icon={spinner}>Loading viewer…</ViewerMessage>,
});
```

*Angular comparison:* `next/dynamic` ≈ a lazy-loaded route (`loadComponent: () => import(...)`) or a `@defer` block with a `@placeholder`.

### 5.6 "Navigation" without routes

Angular developers will look for routes like `/studies` and `/viewer/:id`. **They don't exist.** Instead, the store has:

```ts
export type AppView = 'studies' | 'viewer';
// state.view, plus selectedSeriesUID
```

and [DicomDeskApp.tsx](../src/components/app/DicomDeskApp.tsx) switches layouts:

```tsx
const selectIsViewing = (s) => s.view === 'viewer' && s.selectedSeriesUID !== null;
// ...
{isViewing ? <ViewerLayout /> : <StudyListLayout />}
```

**Why?** The data (local `File` handles) only exists in memory. A URL like `/viewer/1.2.3` would be meaningless after a reload, because the files are gone. State-based views also keep the Cornerstone engine and caches alive without route transitions.

**Trade-off:** the browser Back button doesn't go from viewer to study list, and you can't bookmark a view. 💡 *Suggested (learning):* you could mirror `view` into the URL with `useRouter`/`useSearchParams`, but you'd have to handle "files not loaded" on reload.

### 5.7 `next.config.ts`, explained

| Setting | What it does | Why |
| --- | --- | --- |
| `reactStrictMode: true` | Extra dev-only checks (double-invokes effects) | Catches missing cleanups |
| `headers()` | Adds `Content-Security-Policy`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff` to every response, **production only** | Privacy: the browser refuses to send data to other origins (`connect-src 'self' data: blob:`) |
| `turbopack.resolveAlias.fs` | Maps Node's `fs` to an empty module in the browser | Cornerstone's WASM glue mentions `require("fs")` in Node-only branches |
| `webpack(config)` | `fs: false` fallback + `NormalModuleReplacementPlugin` swapping Cornerstone's `registerComputeWorker.js` for [src/lib/shims/registerComputeWorker.ts](../src/lib/shims/registerComputeWorker.ts) | Removes a self-spawning worker cycle that deadlocks Turbopack builds and makes webpack's dev server reload forever |

That's also why the npm scripts force webpack: `"dev": "next dev --webpack"`, `"build": "next build --webpack"`. Turbopack is the Next.js 16 default, but it isn't supported here.

---

## Chapter 6: Complete Application Flow

This chapter follows the app from "user types the URL" to "a CT slice is on screen".

### 6.1 Step by step

**1. Application entry point.** The browser requests `/`. The Next.js server (`next dev` or `next start`) answers with the prerendered HTML, JS chunks and CSS. In production it also adds the security headers from [next.config.ts](../next.config.ts).

**2. Initial rendering (server/build side).** Next.js renders `RootLayout` ([layout.tsx](../src/app/layout.tsx)) → `HomePage` ([page.tsx](../src/app/page.tsx)) → `DicomDeskApp` ([DicomDeskApp.tsx](../src/components/app/DicomDeskApp.tsx)). The Zustand store starts with `view: 'studies'` and no data, so the HTML is the **empty study list**: `AppHeader` + `StudyListView` + a closed `<dialog>` for the import report.

**3. Root layout.** Sets `<html lang="en">`, font CSS variables, `globals.css`, and `<body class="overflow-hidden">`.

**4. Providers.** **None.** There's no Context provider. The store ([viewerStore.ts](../src/store/viewerStore.ts)) is a module-level singleton, created the first time any file imports it.

**5. Hydration and first effects.** In the browser React hydrates the HTML, then runs effects in `DicomDeskApp`:
- `useWindowFileDrop(...)` registers `dragenter/dragover/dragleave/drop` on `window`.
- `startEngine()` starts Cornerstone ([engineService.ts](../src/services/engineService.ts)).
- If `window.matchMedia('(max-width: 1023px)')` matches, the series panel is set to closed.

**6. Engine start-up.** `startEngine` sets `engine: { status: 'initializing' }` (the badge shows a spinner and "Starting"). `initCornerstone()` ([initCornerstone.ts](../src/lib/cornerstone/initCornerstone.ts)) dynamically imports the four Cornerstone packages, calls `core.init()`, sizes the image cache, starts the decode web workers (`dicomImageLoader.init({ maxWebWorkers })`) and calls `tools.init()`. On success the store becomes `engine: { status: 'ready', backend: 'gpu' | 'cpu', ... }` and the badge shows **GPU** (or **CPU** / **GPU · software**).

**7. User interaction.** The user clicks **Upload** in `StudyListView`, which opens `UploadDialog` ([UploadDialog.tsx](../src/components/intake/UploadDialog.tsx)). **Select folder** clicks the dialog's hidden `<input type="file" webkitdirectory>`; its `change` handler turns the selection into `IntakeFile`s with `filesFromFileList`, closes the dialog and calls `importFiles(files)` ([intakeService.ts](../src/services/intakeService.ts)).

**8. State update: import begins.** `importFiles(files)` calls `store.beginIntake(total)`. `intake.status` becomes `'running'`, so `ImportingOverlay` renders `IntakeProgressView` (progress bar + **Cancel**).

**9. "API requests" (really: local file reads).** There is no HTTP API. `runIntake` ([runIntake.ts](../src/lib/intake/runIntake.ts)) runs 6 workers that read each file's first 128 KiB with `file.slice(...).arrayBuffer()`. Progress is pushed to the store at most every 80 ms.

**10. Data processing.** For each file: `parseDicomFile` → `extractMetadata` → `assessInstance`. That yields either valid `metadata` or a failure code. Then duplicates are detected and accepted `File`s are handed to the import's file source (`source.add`).

**11. Response handling.** `store.completeIntake(result)` merges new instances, regroups **everything** with `groupInstances` (studies → series → sorted slices), and appends issues.

**12. UI updates.** `StudyListView` re-renders: `useMemo` rebuilds rows, the table shows the studies, and a yellow notice appears if some files were rejected.

**13. Opening a study.** Clicking a row calls `openStudy(uid)` → `view: 'viewer'`, first series selected, `viewport: { status: 'loading' }`. `DicomDeskApp` swaps to `ViewerLayout` (`SeriesPanel`, `ViewerToolbar`, `ViewerArea`, optional `MetadataPanel`).

**14. The viewport appears.** `ViewerArea` sees `engine.status === 'ready'` and renders `ReadyViewer` → keyboard shortcuts on → `StackViewer` (code chunk downloaded now, `ssr: false`). Its **ref callback** creates the `StackViewportController` (a Cornerstone rendering engine bound to the `<div>`) and `ViewportTools`, then calls `attachViewer` (which subscribes to Cornerstone events). Then an effect builds `dicomfile:` image ids and calls `controller.showStack(...)`.

**15. Image on screen.** When the first decodable image is in Cornerstone's cache, `setViewportDisplayed(index, viewState, notice)` sets `viewport: { status: 'ready', view }`. That makes the overlays, slice scrollbar and toolbar buttons (Invert/Reset) come alive.

### 6.2 Flow diagram (boot → import → view)

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant B as Browser
    participant N as Next.js server
    participant APP as DicomDeskApp
    participant ES as engineService
    participant CS as Cornerstone3D
    participant ST as viewerStore
    participant IS as intakeService
    participant RI as runIntake + lib/dicom
    participant SV as StackViewer

    U->>B: open http://localhost:3000/
    B->>N: GET /
    N-->>B: prerendered HTML (empty study list) + JS + CSP headers
    B->>APP: hydrate, run effects
    APP->>ES: startEngine()
    ES->>ST: engine = initializing
    ES->>CS: initCornerstone() with dynamic import
    CS-->>ES: environment (gpu or cpu)
    ES->>ST: engine = ready
    U->>APP: click Upload, then Select folder, pick folder
    APP->>IS: importFiles(files)
    IS->>ST: beginIntake(total), progress overlay shows
    IS->>RI: runIntake(files, options)
    RI->>RI: read 128 KiB headers, parse, assess, dedupe
    RI-->>IS: instances + issues
    IS->>ST: completeIntake(result) then groupInstances
    ST-->>APP: studies changed, study list re-renders
    U->>APP: click a study row
    APP->>ST: openStudy(uid), view = viewer
    ST-->>APP: ViewerLayout renders
    APP->>SV: mount (lazy chunk, ssr false)
    SV->>CS: create RenderingEngine + ToolGroup, attachViewer
    SV->>CS: showStack(imageIds, startIndex)
    CS-->>SV: first decodable image displayed
    SV->>ST: setViewportDisplayed(index, view, notice)
    ST-->>U: overlay, scrollbar and metadata update
```

### 6.3 The one big rule of this architecture

> **UI asks, Cornerstone acts, store reflects.**
>
> Toolbar and keyboard commands call service functions. Those tell Cornerstone what to do. Then the result is **read back from Cornerstone** and written into the store. Components only render what the store says. (From the comment at the top of [viewerService.ts](../src/services/viewerService.ts): *"After each command the result is read back from Cornerstone and written to the store, so the toolbar always reflects Cornerstone's actual state."*)

Once you understand this rule, every viewer feature looks the same.

---

## Chapter 7: Feature-by-Feature Explanation

There is only one route (`/`, [src/app/page.tsx](../src/app/page.tsx)), so "route" below means "which screen state". No feature calls a network API. "Server logic" is always *none*: the work is done in browser code.

### 7.1 Imaging engine start-up and status badge

| Aspect | Details |
| --- | --- |
| What it does | Starts Cornerstone3D once. Shows GPU / CPU / software-rasteriser / error in a badge |
| Screen | Both (badge in `AppHeader` on the study list, and at the bottom of `SeriesPanel` in the viewer) |
| Components | [EngineStatusBadge.tsx](../src/components/app/EngineStatusBadge.tsx), [ViewerArea.tsx](../src/components/viewer/ViewerArea.tsx) |
| Services / utils | `startEngine` in [engineService.ts](../src/services/engineService.ts) → `initCornerstone` in [initCornerstone.ts](../src/lib/cornerstone/initCornerstone.ts) |
| State | `engine: EngineState` (`idle` → `initializing` → `ready` or `failed`) |
| Errors | Init failure → `status: 'failed'` with a friendly message. The badge becomes a **retry button** (`onClick={isFailed ? startEngine : undefined}`), and `ViewerArea` shows "Images cannot be displayed" with **Try again** |
| Loading | Spinner in the badge; "Starting the imaging engine…" in the viewer |

**Flow:** App mounts → `useEffect` → `startEngine()` → `setEngineState(initializing)` → `initCornerstone()` (memoised promise) → `setEngineState(ready | failed)` → badge and viewer re-render.

The `describe(engine)` function in `EngineStatusBadge.tsx` is a nice pattern: it maps a discriminated-union state to `{ label, tone, description }` with a `switch`. TypeScript checks that every case is handled.

### 7.2 Importing with buttons (files or folder)

| Aspect | Details |
| --- | --- |
| What | One **Upload** button opens a dialog: drop files, folders or ZIP archives on it, or open the OS chooser for files, a folder or a ZIP |
| Screen | Study list (`AddStudies` section) and viewer toolbar (**Upload**) |
| Components | [UploadDialog.tsx](../src/components/intake/UploadDialog.tsx) (native `<dialog>`, open state `isUploadDialogOpen` in the store), [StudyListView.tsx](../src/components/studies/StudyListView.tsx), [ViewerToolbar.tsx](../src/components/viewer/ViewerToolbar.tsx) |
| Services / utils | `filesFromFileList` / `filesFromDataTransfer` ([collectFiles.ts](../src/lib/intake/collectFiles.ts)) → `importFiles` → `runIntake`, which first replaces ZIP archives by their files ([expandArchives.ts](../src/lib/intake/expandArchives.ts), [zip.ts](../src/lib/intake/zip.ts)) |
| Notes | The file inputs live inside the dialog, because a modal makes the rest of the page inert. No `accept` filter for files, because DICOM files often have no extension; the ZIP input accepts `.zip`. Cancelling a chooser keeps the dialog open. While the dialog is open it takes drops itself and the window-wide drop target is off |

### 7.3 Drag and drop anywhere

| Aspect | Details |
| --- | --- |
| What | Drop files or folders anywhere in the window. Folders are walked recursively |
| Components | `DicomDeskApp` uses the hook. [DropOverlay.tsx](../src/components/intake/DropOverlay.tsx) is shown while dragging |
| Hook | `useWindowFileDrop(onDrop, enabled)` ([useWindowFileDrop.ts](../src/hooks/useWindowFileDrop.ts)) |
| Utils | `dragHasFiles`, `filesFromDataTransfer` (uses `webkitGetAsEntry()` and `readEntries()` in a loop until empty) in [collectFiles.ts](../src/lib/intake/collectFiles.ts) |
| Data flow | `drop` → `filesFromDataTransfer(dataTransfer)` (read **synchronously** inside the handler, since items become inaccessible later) → `onDropRef.current(files)` → `importFiles(files)` |
| Disabled while importing | `useWindowFileDrop(..., !isImporting)`: `dropEffect` becomes `'none'` and the drop is ignored |
| Subtle detail | `dragenter`/`dragleave` fire for every child element, so a `depth` counter knows when the pointer really left the window |

### 7.4 The intake pipeline (progress, cancel, validation)

```mermaid
flowchart TD
    A["importFiles(files)<br/>intakeService.ts"] --> B{"another import running<br/>or no files?"}
    B -->|yes| Z["return"]
    B -->|no| C["store.beginIntake(total)<br/>progress overlay appears"]
    C --> D["runIntake(files, options)<br/>runIntake.ts"]
    D --> E["drop OS files<br/>.DS_Store, Thumbs.db, ._*"]
    E --> F["6 parallel workers<br/>parseDicomFile(file)"]
    F --> G["readBytes first 128 KiB"]
    G --> H{"DICM at byte 128?"}
    H -->|no| X1["fail not-dicom"]
    H -->|yes| I["parse header until PixelData<br/>full read as fallback"]
    I --> J["extractMetadata + describePixelData"]
    J --> K["assessInstance<br/>DICOMDIR? UIDs? pixels? syntax? frames? truncated?"]
    K --> L["Assessment ok or fail"]
    L --> M["resolve in input order<br/>dedupe by SOP Instance UID"]
    M --> N["accepted: source.add(file, relativePath)<br/>DicomInstance created"]
    M --> O["rejected: IntakeIssue with severity"]
    N --> P{"aborted?"}
    O --> P
    P -->|yes| Q["store.abortIntake()"]
    P -->|no| R["store.completeIntake(result)<br/>groupInstances regroups all"]
    R --> S["StudyListView re-renders"]
```

| Aspect | Details |
| --- | --- |
| Components | [IntakeProgressView.tsx](../src/components/intake/IntakeProgressView.tsx) (inside `ImportingOverlay` in `DicomDeskApp`) |
| Services | `importFiles`, `cancelImport` in [intakeService.ts](../src/services/intakeService.ts) |
| Lib | [runIntake.ts](../src/lib/intake/runIntake.ts), [parseDicomFile.ts](../src/lib/dicom/parseDicomFile.ts), [extractMetadata.ts](../src/lib/dicom/extractMetadata.ts), [dataSetReader.ts](../src/lib/dicom/dataSetReader.ts), [charset.ts](../src/lib/dicom/charset.ts), [assessInstance.ts](../src/lib/dicom/assessInstance.ts), [transferSyntax.ts](../src/lib/dicom/transferSyntax.ts), [sessionSource.ts](../src/lib/sources/sessionSource.ts) |
| Cancel | **Cancel** → `cancelImport()` → `AbortController.abort()` → workers stop (`while (!signal?.aborted)`). An aborted run returns no instances and registers no files |
| Errors | Per-file problems become `IntakeIssue`s (codes like `not-dicom`, `corrupted`, `multi-frame`). An unexpected crash of the whole run → `setError({ title: 'Import failed', ... })` → [ErrorBanner.tsx](../src/components/app/ErrorBanner.tsx) |
| Loading | Overlay with `role="progressbar"` and a counter. The viewer stays mounted underneath (the comment says so: *"An overlay, so the viewer (and its rendering engine) stays mounted while files are read."*) |
| Why an overlay | Because unmounting `StackViewer` would destroy the WebGL engine |

**Why only the header?** Pixel data is huge (a CT can be hundreds of MB). The app reads just enough to sort the files. Pixels are only read later, by Cornerstone, for the images you actually look at.

**Issue severities** ([types/intake.ts](../src/types/intake.ts), mapping in [runIntake.ts](../src/lib/intake/runIntake.ts)):

| Severity | Codes | Shown as |
| --- | --- | --- |
| `error` | empty-file, read-failed, not-dicom, corrupted, missing-identifiers, invalid-image | "Could not be read" |
| `unsupported` | no-pixel-data, multi-frame, unsupported-transfer-syntax | "Not supported in this version" |
| `skipped` | dicomdir, duplicate | "Skipped" |

### 7.5 Grouping into studies and series, and slice ordering

| Aspect | Details |
| --- | --- |
| Where it's triggered | Inside the store action `completeIntake` (only if something was added) |
| Lib | `groupInstances` ([groupInstances.ts](../src/lib/dicom/groupInstances.ts)) and `sortSeriesInstances` ([sortInstances.ts](../src/lib/dicom/sortInstances.ts)) |
| Grouping | `Map<StudyUID, Map<SeriesUID, DicomInstance[]>>`. Study/series attributes come from the **first instance that has them** (`firstValue`) |
| Series order | Series number ascending (missing last), then description, then UID |
| Study order | Newest date+time first (undated last), then patient name, then UID |
| Slice order | If every slice has position + orientation and all normals are parallel (within ~8°): sort by distance along the normal, direction following instance numbers (`method: 'position'`). Otherwise by instance number (`'instance-number'`), then by natural file-name order (`'file-name'`) |

### 7.6 Study list: search, sort, open

```mermaid
flowchart LR
    S["store.studies"] -->|"useViewerStore selector"| V["StudyListView"]
    V -->|"useMemo"| R1["buildStudyRows"]
    R1 --> F["filterStudyRows(rows, query)"]
    F --> SO["sortStudyRows(rows, sort)"]
    SO -->|"rows prop"| T["StudyTable"]
    T -->|"onSort(key)"| V
    T -->|"onOpen(row)"| O["store.openStudy(uid)"]
    O -->|"view = viewer"| APP["DicomDeskApp shows ViewerLayout"]
    Q["search input"] -->|"setQuery"| V
```

| Aspect | Details |
| --- | --- |
| Components | [StudyListView.tsx](../src/components/studies/StudyListView.tsx) (owner of `query` + `sort`), [StudyTable.tsx](../src/components/studies/StudyTable.tsx) (presentational) |
| Utils | [studyList.ts](../src/lib/studyList.ts): `buildStudyRows`, `filterStudyRows` (every word must match, case-insensitive, across patient/ID/description/accession/modality), `sortStudyRows` (empty values always last, numeric-aware compare, stable) |
| Formatting | `formatPersonName` (`Doe^Jane` → `Doe, Jane`), `formatDicomDate`, `formatDicomTime` in [format.ts](../src/lib/dicom/format.ts) |
| Accessibility | Rows have `tabIndex={0}`, an `aria-label`, Enter/Space opens. Headers set `aria-sort` |
| Empty states | `emptyMessage` prop: "No studies yet…" vs `No studies match "${query}".` |
| Re-open behaviour | `openStudy` keeps the currently shown series if it belongs to that study (*"reopening a study returns to the series you were looking at"*) |

### 7.7 Import report dialog

| Aspect | Details |
| --- | --- |
| What | A modal with two tabs: **Images** (every loaded instance) and **Not loaded** (issues grouped by severity) |
| Opened from | Header button with a red/yellow count badge ([AppHeader.tsx](../src/components/app/AppHeader.tsx)), toolbar **Report** button ([ViewerToolbar.tsx](../src/components/viewer/ViewerToolbar.tsx)), "View import report" link in the study list |
| Components | [ImportReportDialog.tsx](../src/components/intake/ImportReportDialog.tsx) → [IntakeReport.tsx](../src/components/intake/IntakeReport.tsx) → [InstanceTable.tsx](../src/components/intake/InstanceTable.tsx) / [IssueList.tsx](../src/components/intake/IssueList.tsx) |
| State | `isImportReportOpen` (store), `tab` (local `useState`) |
| Native `<dialog>` | `useEffect` calls `showModal()`/`close()` when `open` changes. ESC fires `onClose` → `setOpen(false)`. Focus trapping comes from the browser |
| Interaction | Clicking an image row → `showInstance(id)` (jumps to that image in the viewer) + closes the dialog |
| Performance | Rows use `memo` and CSS `content-visibility: auto`, so thousands of rows stay fast. The content only renders while open (`{open && <IntakeReport />}`) |
| Keyboard | Arrow Up/Down move focus between rows (`handleKeyDown` in `InstanceTable`). Viewer shortcuts are paused while a dialog is open (`document.querySelector('dialog[open]')` in `useViewerShortcuts`) |

### 7.8 Viewer layout, panels and responsiveness

| Aspect | Details |
| --- | --- |
| Components | `ViewerLayout` in [DicomDeskApp.tsx](../src/components/app/DicomDeskApp.tsx): `SeriesPanel` (left, optional), `ViewerToolbar`, `ErrorBanner`, `ViewerArea`, `ImportingOverlay`, `MetadataPanel` (right, optional) |
| State | `isSeriesPanelOpen` (default `true`), `isMetadataPanelOpen` (default `false`) |
| Toggle | Toolbar **Series** / **Metadata** buttons (`aria-pressed`), and close buttons in each panel |
| Small screens | Panels use `max-lg:absolute ... max-lg:z-20`, so below 1024px they overlay the image. The series panel starts closed there (effect in `DicomDeskApp`) and closes itself after you pick a series (`onSelect` in `SeriesPanel`) |
| Toolbar fitting | Tailwind **container queries** (`@container` on the toolbar, `@max-[68rem]:` / `@max-[58rem]:` on buttons) shrink, then hide, the text labels based on the toolbar's own width |

### 7.9 Series panel and thumbnails

| Aspect | Details |
| --- | --- |
| Components | [SeriesPanel.tsx](../src/components/series/SeriesPanel.tsx) (`StudySummary`, memoised `SeriesItem`), [SeriesThumbnail.tsx](../src/components/series/SeriesThumbnail.tsx) |
| Store reads | The open study (derived from `selectedSeriesUID`), `selectedSeriesUID`, the number of other studies |
| Action | Click a series → `selectSeries(uid)` → `viewport: loading`, index 0 → `StackViewer` loads the new stack |
| Thumbnails | `getThumbnail(fileId, sizePx)` ([thumbnails.ts](../src/lib/cornerstone/thumbnails.ts)) renders the **middle** slice via Cornerstone's CPU renderer to a canvas, then to a PNG data URL. Renders run **one at a time** in a promise queue, each with a 15 s timeout, and results are cached per `fileId@size` |
| Loading / error | Pulsing placeholder → `<img>` → or an `ImageOff` icon if rendering failed |

### 7.10 Displaying a series in the viewport

```mermaid
sequenceDiagram
    participant ST as viewerStore
    participant SV as StackViewer effect
    participant IM as imageIds.ts
    participant C as StackViewportController
    participant CS as Cornerstone

    ST-->>SV: stackKey changed (series UID + image count)
    SV->>IM: resolveImageIds(fileIds), each File from its source
    IM->>CS: fileManager.add(File) gives dicomfile:N
    SV->>ST: setViewportLoading()
    SV->>C: showStack(stackKey, imageIds, currentImageIndex)
    loop up to 10 images from startIndex
        C->>CS: viewport.setStack(imageIds, index)
        C->>CS: cache.getImage(imageId)?
        alt image in cache
            C-->>SV: index and skipped count
        else failed
            C->>C: try next index
        end
    end
    C->>CS: enable stackContextPrefetch
    SV->>ST: setViewportDisplayed(index, getViewState(), notice)
```

| Aspect | Details |
| --- | --- |
| Components | [ViewerArea.tsx](../src/components/viewer/ViewerArea.tsx) → [StackViewer.tsx](../src/components/viewer/StackViewer.tsx) |
| Lib | [stackViewport.ts](../src/lib/cornerstone/stackViewport.ts) (`StackViewportController`), [imageIds.ts](../src/lib/cornerstone/imageIds.ts) |
| "First valid image" fallback | If image *n* can't be decoded, up to 10 following images are tried. The notice "*N image(s) could not be decoded and were skipped.*" is shown by [ViewportStatus.tsx](../src/components/viewer/ViewportStatus.tsx) |
| Race protection | Every load increments `requestVersion`. A result from an older request resolves to `null` and is ignored, so a slow load never overwrites a newer selection |
| Error | All attempts fail → `ImageDisplayError` → `setViewportError(DECODE_ERROR)` → "Image unavailable" panel |
| Resize | A `ResizeObserver` on the element calls `controller.resize()` once per animation frame |
| Prefetch | After display, `stackContextPrefetch.enable(element)` loads neighbouring slices in the background |

### 7.11 Slice navigation (wheel, keyboard, scrollbar, Stack Scroll tool)

There are **two directions of flow**. This is the subtle part.

```mermaid
flowchart TD
    subgraph A["Path A: UI-driven (keys, scrollbar, report)"]
        K["Arrow / Page / Home / End<br/>useViewerShortcuts"] --> G["goToImage / stepImage<br/>viewerService"]
        SB["SliceScrollbar drag / click"] --> G
        G --> SI["store.setCurrentImageIndex(i)"]
        SI --> E2["StackViewer effect 2<br/>controller.showIndex(i)"]
        E2 --> CSA["Cornerstone shows image"]
        CSA --> D["store.setViewportDisplayed"]
    end
    subgraph B["Path B: Cornerstone-driven (wheel, Stack Scroll drag)"]
        W["mouse wheel / left-drag with Stack Scroll"] --> CSB["Cornerstone StackScrollTool<br/>changes image itself"]
        CSB --> EV["STACK_NEW_IMAGE event"]
        EV --> RAF["onViewChange coalesces<br/>to one per animation frame"]
        RAF --> SY["store.syncDisplayedImage(index, view)"]
        SY --> E2b["StackViewer effect 2 runs,<br/>but controller.currentIndex already matches: no-op"]
    end
```

| Aspect | Details |
| --- | --- |
| Keys | `↑`/`↓` ±1, `PageUp`/`PageDown` ±10 (`PAGE_STEP`), `Home`/`End`, in [shortcuts.ts](../src/lib/shortcuts.ts) |
| Scrollbar | [SliceScrollbar.tsx](../src/components/viewer/SliceScrollbar.tsx): `role="slider"`, pointer capture while dragging, at most one image request per animation frame, minimum thumb 40px, an invert toggle above the track, a hidden `aria-live` counter |
| Bounds | `goToImage` clamps to `[0, length-1]`; `setCurrentImageIndex` ignores out-of-range values |
| Why `ignore defaultPrevented` | Cornerstone calls `preventDefault()` on keydown while its element has focus. The hook deliberately doesn't check `event.defaultPrevented` (comment in [useViewerShortcuts.ts](../src/hooks/useViewerShortcuts.ts)) |

### 7.12 Tools: window/level, zoom, pan, stack scroll, invert, reset

```mermaid
sequenceDiagram
    actor U as User
    participant TB as ViewerToolbar or shortcut
    participant VS as viewerService.selectTool
    participant VT as ViewportTools
    participant CS as Cornerstone ToolGroup
    participant ST as viewerStore

    U->>TB: click Zoom (or press Z)
    TB->>VS: selectTool('Zoom')
    VS->>VS: abandonActiveDrawing (cancel half-drawn annotation)
    VS->>VT: setPrimaryTool('Zoom')
    VT->>CS: setToolPassive(all, removeAllBindings)
    VT->>CS: setToolActive per planToolBindings('Zoom')
    VT->>CS: getActivePrimaryMouseButtonTool()
    CS-->>VT: 'Zoom'
    VT-->>VS: 'Zoom'
    VS->>ST: setActiveTool('Zoom')
    ST-->>TB: Zoom button aria-pressed = true
```

| Aspect | Details |
| --- | --- |
| Binding plan | [toolPlan.ts](../src/lib/cornerstone/toolPlan.ts), a **pure function** `planToolBindings(primary)`: the chosen tool gets the left button. Fixed bindings are right-drag = Zoom, middle-drag = Pan, wheel = Stack Scroll |
| Applying it | [viewportTools.ts](../src/lib/cornerstone/viewportTools.ts): clear all bindings first, because Cornerstone's `setToolActive` **merges** with old bindings |
| Invert / Reset | `toggleInvert()` / `resetView()` in [viewerService.ts](../src/services/viewerService.ts) → controller → then `updateView(controller.getViewState())` |
| Live values | W/L and zoom changes fire `VOI_MODIFIED` / `CAMERA_MODIFIED`. `onViewChange` coalesces them per frame → `updateView(view)` → the overlay shows `W 1500 L -600`, `Zoom 140%`, `INV` |
| Disabled state | Invert and Reset are disabled until `viewport.status === 'ready'` |

### 7.13 Measurements (length, angle, elliptical ROI)

| Aspect | Details |
| --- | --- |
| Draw | Select Length (L), Ellipse (E) or a tool from the Measurement menu ([MeasurementMenu.tsx](../src/components/viewer/MeasurementMenu.tsx): Angle (A), Cobb Angle (C), Bidirectional, Rectangle (U), Circle), then draw on the image. Cornerstone's tools create **annotations** |
| Source of truth | Cornerstone's annotation state. The store holds a **mirror** (`measurements: ImageMeasurement[]`) |
| Sync | `subscribeToMeasurements()` in [viewerService.ts](../src/services/viewerService.ts) listens to `ANNOTATION_ADDED / COMPLETED / MODIFIED / REMOVED / SELECTION_CHANGE`, coalesced per animation frame → `syncMeasurements()` → each annotation through `summarizeAnnotation` ([measurements.ts](../src/lib/cornerstone/measurements.ts)) → `setMeasurements` |
| Display | [MeasurementsSection.tsx](../src/components/metadata/MeasurementsSection.tsx) (top of the metadata panel): items **on this image**, plus "N more on other images in this series" |
| On the image | Every measurement tool alike ([measurementStyle.ts](../src/lib/cornerstone/measurementStyle.ts)): orange lines (lighter under the pointer), filled cyan handles while it is drawn, selected or hovered, and its values (e.g. Area / Mean / Max / Min / Std Dev) in orange on a navy box joined by a dashed orange line. `applyMeasurementStyle()` sets Cornerstone's default tool styles; `showMeasurementHandles()` wraps each tool instance's `renderAnnotation` |
| Actions | Click = `selectMeasurement(uid)` (highlights it in the viewport). ✕ = `deleteMeasurements([uid])`. Trash = `clearMeasurementsOnInstance(id)`. Delete/Backspace key = `deleteSelectedMeasurements()` |
| Undo | Ctrl+Z = `undoMeasurement()`, Ctrl+Y / Ctrl+Shift+Z = `redoMeasurement()`, on Cornerstone's `DefaultHistoryMemo`. The tools record drawing, edits and erasing; `deleteMeasurements` records its deletions as one step. A Cobb angle's two lines are one step (`cobbAngleTool()` in viewportTools.ts), and a half-drawn angle or Cobb angle is removed with its step. `releaseImages` / `releaseAllImages` empty the history |
| Values | `"42.3 mm"`, `"88.4°"`, `"Mean -840.2 HU"` + `"SD … · Range … · Area … mm²"`. `"…"` while computing; `"Incomplete"` for a 2-point angle |
| Edge case | Switching tools mid-angle removes the incomplete angle (`abandonActiveDrawing`) |
| 🟡 Partial | Measurements live only in memory for the session. **Not saved or exported** (README "Known limitations") |

### 7.14 Viewport overlay and orientation letters

[ViewportOverlay.tsx](../src/components/viewer/ViewportOverlay.tsx) renders four text corners plus edge letters, all `pointer-events-none` so mouse input reaches Cornerstone underneath. It reads the selected series, the selected instance's metadata, `currentImageIndex` and `viewport.view` from the store. Orientation letters come from `orientationLabels(imageOrientationPatient)` ([orientation.ts](../src/lib/dicom/orientation.ts)), which converts direction cosines into patient-direction letters (L/R, A/P, H/F), ignoring components below cos 75°.

### 7.15 Metadata panel

[MetadataPanel.tsx](../src/components/metadata/MetadataPanel.tsx) follows `selectedInstanceId`. It's built from tiny composition components: `Section` (a `<dl>` grid), `Field` (label + value, or "—" with screen-reader text), and `UidField` (adds a copy button using `navigator.clipboard.writeText`, then shows a check mark for 1.5 s via `useEffect` + `setTimeout`).

### 7.16 Close all images

`clearDataset()` in [intakeService.ts](../src/services/intakeService.ts):

```ts
export function clearDataset(): void {
  cancelImport();                          // stop a running import
  useViewerStore.getState().resetDataset();// state → empty study list (unmounts the viewer, destroying the engine)
  clearThumbnails();                       // forget cached data URLs
  releaseAllImages();                      // Cornerstone cache, loader file handles, annotations, metadata cache
  fileSources.clear();                    // dispose every file source
}
```

`releaseAllImages` ([imageIds.ts](../src/lib/cornerstone/imageIds.ts)) removes loader entries **one by one** instead of `purge()`, so image ids are never reused (a decode still in flight for a closed file can't be served for a new one).

---

## Chapter 8: Important Files Explained Line by Line

The focus here is logic, not every import or CSS class.

### 8.1 [src/store/viewerStore.ts](../src/store/viewerStore.ts): the application state

**Why it exists:** one place for every piece of shared state, plus the only functions allowed to change it (actions).

**Block 1: state types.**

```ts
export type EngineState =
  | { status: 'idle' } | { status: 'initializing' }
  | { status: 'ready'; backend: 'gpu' | 'cpu'; renderer: string | null; softwareRasterizer: boolean }
  | { status: 'failed'; message: string };

export type ViewportState =
  | { status: 'idle' } | { status: 'loading' }
  | { status: 'ready'; view: ViewState; notice: string | null }
  | { status: 'error'; message: string };
```

These are **discriminated unions**: the `status` field tells TypeScript which other fields exist. You can only read `viewport.view` after checking `viewport.status === 'ready'`. That makes "loading but with an error message" impossible to represent.

**Block 2: `ViewerState` and `ViewerActions`.** The data you saw in Chapter 7 (instances, studies, issues, intake progress, selection, viewport, active tool, measurements, view, panel flags, engine, error) and the actions that change them. `instances` is a `Record<id, DicomInstance>` (fast lookup), and `instanceOrder` keeps load order.

**Block 3: `emptyDataset` and `findSeries`.**

```ts
const emptyDataset = { instances: {}, instanceOrder: [], studies: [], ... view: 'studies' } satisfies Partial<ViewerState>;
export function findSeries(studies, seriesInstanceUID) { /* loop studies → find series */ }
export const selectSelectedSeries = (s: ViewerState) => findSeries(s.studies, s.selectedSeriesUID);
```

`satisfies` checks the object's shape without widening its type. `selectSelectedSeries` is a reusable **selector**, used by many components (`useViewerStore(selectSelectedSeries)`).

**Block 4: `create(...)`.**

```ts
export const useViewerStore = create<ViewerStore>()((set) => ({
  ...emptyDataset,
  intake: idleIntake,
  isSeriesPanelOpen: true,
  isMetadataPanelOpen: false,
  activeTool: DEFAULT_PRIMARY_TOOL,
  engine: { status: 'idle' },
  error: null,
  beginIntake: (total) => set({ intake: { status: 'running', processed: 0, total }, error: null }),
  // ...
}));
```

- `create<ViewerStore>()(...)` (note the extra `()`) is Zustand's TypeScript-friendly form.
- `set({...})` **shallow-merges** the object into the state and notifies subscribers.
- `set((state) => ({...}))` is used when the new state depends on the old one.
- Returning `{}` from `set(state => ...)` means "no change", a pattern used for guards such as unknown study or out-of-range index.

**Block 5: the most important action, `completeIntake`.**

```ts
completeIntake: (result) =>
  set((state) => {
    const instances = { ...state.instances };            // copy, never mutate
    const added: string[] = [];
    for (const instance of result.instances) { instances[instance.id] = instance; added.push(instance.id); }
    const studies = added.length > 0 ? groupInstances(Object.values(instances)) : state.studies;
    const base = { instances, instanceOrder: [...state.instanceOrder, ...added], studies,
                   issues: [...state.issues, ...result.issues],
                   ignoredFileCount: state.ignoredFileCount + result.ignoredCount, intake: idleIntake };
    const current = findSeries(studies, state.selectedSeriesUID);   // a series is open?
    if (!current) return base;                                      // imports land on the study list
    const index = state.selectedInstanceId ? current.instanceIds.indexOf(state.selectedInstanceId) : -1;
    return { ...base, currentImageIndex: Math.max(0, index) };      // keep showing the same image
  }),
```

- **Trigger:** `importFiles` in `intakeService` after `runIntake` succeeds.
- **Input:** `IntakeBatchResult` (instances, issues, ignoredCount, aborted).
- **Calls:** `groupInstances`, `findSeries`.
- **After:** every component subscribed to `studies`, `issues`, `intake` or `instanceOrder` re-renders.
- **Why recompute the index?** Regrouping may insert new slices into the open series, so the same image may now be at a different index.

**Other actions in one line each:**

| Action | Effect |
| --- | --- |
| `openStudy(uid)` | Go to viewer. Keep the current series if it's in this study, otherwise select the first series, image 0, `viewport: loading` |
| `showStudyList()` | `view: 'studies'`, close the report |
| `selectSeries(uid)` | New series → index 0, `loading` (no-op if already selected) |
| `showInstance(id)` | Jump to a specific image (used by the import report) |
| `setCurrentImageIndex(i)` | Request another image (guarded by series bounds) |
| `setViewportDisplayed(i, view, notice)` | Viewport says "this image is on screen" |
| `syncDisplayedImage(i, view)` | Cornerstone changed the image itself (wheel) |
| `updateView(view)` | W/L, zoom, pan, invert changed (only while `ready`) |
| `resetDataset()` | Back to an empty study list (keeps panel prefs and active tool) |

**How it connects:** imported by almost every component, all three services, and [tests/unit/viewerStore.test.ts](../tests/unit/viewerStore.test.ts), which tests the store directly with `useViewerStore.getState()` and no React at all.

### 8.2 [src/components/app/DicomDeskApp.tsx](../src/components/app/DicomDeskApp.tsx): the shell

**Responsibility:** decide *which* layout to show and own app-wide side effects.

```tsx
const selectIsViewing = (s) => s.view === 'viewer' && s.selectedSeriesUID !== null;

export function DicomDeskApp() {
  const isViewing = useViewerStore(selectIsViewing);
  const isImporting = useViewerStore((s) => s.intake.status === 'running');
  const isDragging = useWindowFileDrop((files) => void importFiles(files), !isImporting);

  useEffect(() => { startEngine(); }, []);
  useEffect(() => {
    if (window.matchMedia('(max-width: 1023px)').matches) useViewerStore.getState().setSeriesPanelOpen(false);
  }, []);

  return (
    <div className="flex h-dvh flex-col">
      {isViewing ? <ViewerLayout /> : <StudyListLayout />}
      <ImportReportDialog />
      {isDragging && <DropOverlay />}
    </div>
  );
}
```

- **Selectors return booleans**, so `DicomDeskApp` re-renders only when "viewing" or "importing" actually flips, not on every store change.
- `void importFiles(files)`: `void` marks "I'm intentionally not awaiting this promise" (keeps ESLint happy).
- `useViewerStore.getState()` inside an effect reads the store **without subscribing**. *Angular comparison:* reading `subject.value` instead of subscribing.
- `ImportingOverlay`, `ViewerLayout` and `StudyListLayout` are small private components in the same file. Each subscribes only to what it needs.
- `matchMedia` is in an effect (not in render) to avoid a server/client **hydration mismatch**: the server has no window size.

### 8.3 [src/services/intakeService.ts](../src/services/intakeService.ts): import orchestration

```ts
const PROGRESS_INTERVAL_MS = 80;
let activeImport: AbortController | null = null;   // module-level singleton state

export async function importFiles(files: readonly IntakeFile[]): Promise<void> {
  if (activeImport || files.length === 0) return;   // one import at a time
  const controller = new AbortController();
  activeImport = controller;
  const store = useViewerStore.getState();
  store.beginIntake(files.length);
  let lastProgressAt = 0;
  try {
    const result = await runIntake(files, {
      knownInstanceIds: new Set(store.instanceOrder),     // for cross-import duplicates
      registerFile: (file, relativePath) => source.add(file, relativePath),// dependency passed in (testable!)
      signal: controller.signal,
      onProgress: ({ processed, total }) => { /* throttle to 80 ms, then setIntakeProgress */ },
    });
    if (result.aborted) useViewerStore.getState().abortIntake();
    else useViewerStore.getState().completeIntake(result);
  } catch (error) {
    // log, abortIntake(), setError({ title: 'Import failed', ... })
  } finally {
    if (activeImport === controller) activeImport = null;
  }
}
```

- **Trigger:** a choice or a drop in `UploadDialog`, or a drop anywhere in the window (`DicomDeskApp`).
- **Design point:** `runIntake` doesn't import the registry or the store. They are **passed in as options**. That's manual dependency injection, and it's why [tests/unit/runIntake.test.ts](../tests/unit/runIntake.test.ts) can test it with fakes. *Angular comparison:* like providing a mock service in `TestBed`, but with plain function parameters.
- **Throttling progress:** without it, 5,000 files would cause 5,000 store updates and re-renders.
- `cancelImport()` → `activeImport?.abort()`. `clearDataset()` is explained in 7.16.

### 8.4 [src/lib/intake/runIntake.ts](../src/lib/intake/runIntake.ts): the concurrent pipeline

**The concurrency trick (a "worker pool" without threads):**

```ts
const outcomes = new Array<Assessment>(files.length);
let nextIndex = 0;
const work = async () => {
  while (!signal?.aborted) {
    const index = nextIndex++;          // each worker grabs the next file
    const entry = files[index];
    if (!entry) return;                 // no more files
    try { outcomes[index] = await parse(entry.file); }
    catch (error) { outcomes[index] = fail('corrupted', 'An unexpected error ...', describeParseError(error)); }
    processed++;
    onProgress?.({ processed, total: files.length });
  }
};
await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, work));
```

JavaScript is single-threaded, but file reads are **asynchronous I/O**. Six `work` loops run "at the same time", each awaiting its own read. Results go into `outcomes[index]`, so the final order is the **input order**, whatever order the reads finish in.

**Then a second, synchronous pass:** walk `files` in order. For each result: failure → `IntakeIssue`; a UID already loaded (`knownInstanceIds`) → duplicate; a UID seen earlier in this batch → "Duplicate of …"; otherwise → `registerFile(file)` and push a `DicomInstance`. Because it runs in input order, **the first copy always wins**: deterministic and testable.

*RxJS comparison:* this is what you'd do with `from(files).pipe(mergeMap(parse, 6), toArray())`, but with plain promises, and with an explicit index to keep the order.

### 8.5 [src/lib/dicom/parseDicomFile.ts](../src/lib/dicom/parseDicomFile.ts) and [assessInstance.ts](../src/lib/dicom/assessInstance.ts)

**`parseDicomFile(file)` → `Promise<Assessment>`**, in order:

1. `file.size === 0` → `fail('empty-file')`.
2. Read the first `HEADER_PROBE_BYTES` (128 KiB) with `file.slice(0, end).arrayBuffer()`.
3. No `"DICM"` at byte 128 → `fail('not-dicom')`. (DICOM Part 10 files have a 128-byte preamble followed by `DICM`.)
4. If only part of the file was read, try `parseHeader(bytes, true)`, which uses `dicom-parser` with `untilTag: PixelData`. If the Pixel Data tag was reached, the whole header was inside the probe. Done.
5. Otherwise read the **whole** file and parse again. Errors → `fail('corrupted')`. Elements running past the end → `fail('corrupted', 'truncated')`.
6. `assessInstance(extractMetadata(dataSet), describePixelData(dataSet), dataSetLength)`.

The `inflater` option handles "Deflated Explicit VR Little Endian" files using `pako.inflateRaw`. In a partial read it throws `NeedsFullFileError` to force the full-read path.

**`assessInstance(...)`** runs checks "from *what is this file* to *is it intact*", so the **first** failure is the most useful message: DICOMDIR? → transfer syntax present? → Study/Series/SOP UIDs present? → pixel data present? → transfer syntax supported? → single-frame? → rows/columns/bits valid? → pixel data within file and big enough? → `{ ok: true, metadata }`.

Its return type is a **result object instead of exceptions**:

```ts
export type Assessment = { ok: true; metadata: DicomInstanceMetadata } | AssessmentFailure;
```

That's a great pattern for validation logic: callers *must* check `ok`, and TypeScript narrows the type.

[extractMetadata.ts](../src/lib/dicom/extractMetadata.ts) reads ~50 attributes through [dataSetReader.ts](../src/lib/dicom/dataSetReader.ts), a typed wrapper that returns `null` for missing, empty or out-of-buffer values. Person names and descriptions go through [charset.ts](../src/lib/dicom/charset.ts), which decodes raw bytes with the file's declared character set (UTF-8, Latin-1, Cyrillic, GB18030, ISO 2022 ...) using the browser's `TextDecoder`.

### 8.6 [src/components/viewer/StackViewer.tsx](../src/components/viewer/StackViewer.tsx): React meets a non-React engine

This is the hardest React file. Read it slowly.

**Part 1: state and derived key.**

```tsx
const [controller, setController] = useState<StackViewportController | null>(null);
const series = useViewerStore(selectSelectedSeries);
const currentImageIndex = useViewerStore((s) => s.currentImageIndex);
const stackKey = series ? `${series.seriesInstanceUID}|${series.instanceIds.length}` : null;
```

`stackKey` changes when the **series** changes or its **number of images** changes (after an import adds slices), but not when the store regroups without changes. It's used as an effect dependency.

**Part 2: the ref callback (engine lifecycle).** See Chapter 4.9. It creates `StackViewportController` + `ViewportTools`, calls `attachViewer(...)`, stores the controller in state (which triggers effects), and observes resizes. Its cleanup destroys everything in reverse order. It's wrapped in `useCallback(..., [])` so it runs **once per mounted element**.

> Why store `controller` in **state** and not a ref? Because the effects below must run *after* the controller exists. Setting state triggers a re-render, and effects with `controller` in their deps then run.

**Part 3: effect #1, a new stack.** Runs when `[controller, stackKey]` changes. It reads the **latest** store values with `getState()` (not via subscription, to avoid extra deps), sets `loading`, resolves the instances' files to `dicomfile:` image ids with `resolveImageIds` (asynchronously: each `File` comes from its source), then calls `controller.showStack(...)` and `setViewportDisplayed(...)` or `setViewportError(...)`. A newer series or an unmount meanwhile marks the request stale. If a source can't deliver a file (`FileUnavailableError`), the pane shows the source's message.

**Part 4: effect #2, another image of the same stack.** Runs on `[controller, stackKey, currentImageIndex]`:

```tsx
if (!controller || controller.stackKey !== stackKey) return;     // effect #1 hasn't finished yet
if (controller.currentIndex === currentImageIndex) return;       // already showing it (wheel case)
controller.showIndex(currentImageIndex).then(...)
```

The second guard is what makes **Path B** (Cornerstone-driven scrolling, see 7.11) not loop back into Cornerstone.

**Part 5: JSX.** The `<div ref={attachElement}>` is **owned by Cornerstone**. React renders nothing inside it (the comment says so). Overlays and status are **siblings** layered on top with absolute positioning. `onContextMenu` and middle-button `onMouseDown` prevent browser defaults that would fight the tools.

*Angular comparison:* this is like writing a component that wraps a third-party chart/map library: create it in `ngAfterViewInit` with `@ViewChild` (= the ref callback), feed it inputs in `ngOnChanges` (= the effects), and destroy it in `ngOnDestroy` (= the cleanup).

### 8.7 [src/lib/cornerstone/stackViewport.ts](../src/lib/cornerstone/stackViewport.ts): `StackViewportController`

A plain TypeScript **class** (framework-agnostic). Key members:

| Member | What it does |
| --- | --- |
| `static create(element)` | `new core.RenderingEngine(id)` + `enableElement({ type: STACK, element })` |
| `getViewState()` | Reads W/L (`voiRange` → `toWindowLevel`), zoom and invert **from Cornerstone** |
| `onViewChange(listener)` | Listens to `STACK_NEW_IMAGE`, `VOI_MODIFIED`, `CAMERA_MODIFIED` on the element. Coalesces to one notification per `requestAnimationFrame`. Returns an unsubscribe function |
| `showStack(key, ids, start)` / `showIndex(i)` | Both use the private `load(...)` |
| `load(...)` | Versioned (`requestVersion`). Tries up to `MAX_FALLBACK_ATTEMPTS` (10) images. Success means `cache.getImage(imageId)` exists, because on the GPU path a failed load **resolves** instead of rejecting |
| `toggleInvert()`, `reset()`, `render()`, `resize()`, `cancelActiveDrawing()` | Thin wrappers |
| `destroy()` | Disables prefetch, destroys the engine (frees WebGL) |

Returning an **unsubscribe function** from `onViewChange` is the same contract as `useEffect` cleanup and RxJS `Subscription.unsubscribe`. You'll see it everywhere: `attachViewer` returns `detach`, and `subscribeToMeasurements` returns its own cleanup.

### 8.8 [src/services/viewerService.ts](../src/services/viewerService.ts): commands and sync

**Module-level state:** `let attached: AttachedViewer | null = null;` The service knows the one mounted viewer.

**`attachViewer(controller, tools)`** (called by `StackViewer`'s ref callback):
1. Remembers the viewer.
2. Applies the remembered tool: `store.setActiveTool(tools.setPrimaryTool(store.activeTool))`. The tool survives closing and re-opening the viewer.
3. Subscribes to `controller.onViewChange`: an image change with a different index → `syncDisplayedImage`, anything else → `updateView`.
4. Subscribes to annotation events → `syncMeasurements` (coalesced per frame).
5. Returns a `detach` function that unsubscribes both and clears `attached`.

**Commands** (called by the toolbar, shortcuts, scrollbar and measurements panel): `selectTool`, `toggleInvert`, `resetView`, `goToImage`, `stepImage`, `selectMeasurement`, `deleteMeasurements`, `deleteSelectedMeasurements`, `clearMeasurementsOnInstance`. Each one does nothing if the viewer isn't ready (`isViewerReady()`), and each **reads the result back** into the store.

*Angular comparison:* this is a classic root-provided service acting as a facade over a third-party library. In Angular you might expose `activeTool$` as an Observable. Here, the service writes into the Zustand store, and components select from it.

### 8.9 [src/lib/cornerstone/initCornerstone.ts](../src/lib/cornerstone/initCornerstone.ts): one-time init

```ts
let initPromise: Promise<CornerstoneEnvironment> | null = null;
let modules: CornerstoneModules | null = null;

export function initCornerstone(): Promise<CornerstoneEnvironment> {
  if (typeof window === 'undefined') return Promise.reject(new Error('... only in the browser.'));
  initPromise ??= initialise().catch((error: unknown) => { initPromise = null; throw error; });
  return initPromise;
}
```

- `??=` assigns only if `initPromise` is null. Every caller (Strict Mode double effects, retries) shares **one** promise.
- `.catch` resets `initPromise` on failure so the user can **retry**.
- `initialise()` uses `await Promise.all([import(...), ...])`. Dynamic imports become separate, lazily loaded chunks.
- `imageCacheBytes()` = a quarter of `navigator.deviceMemory` (default 4 GiB), clamped to 512 MiB–3 GiB. `decodeWorkerCount()` = half the CPU cores, 1–4.
- In development only, `window.__dicomDesk` exposes the modules for debugging in the browser console.
- `getCornerstone()` returns the modules (or `null`). `requireCornerstone()` in [imageIds.ts](../src/lib/cornerstone/imageIds.ts) throws if they're not ready.

*Angular comparison:* like an `APP_INITIALIZER` factory, but lazy and retryable.

### 8.10 [src/hooks/useWindowFileDrop.ts](../src/hooks/useWindowFileDrop.ts)

- **Parameters:** `onDrop(files)`, `enabled = true`. **Returns:** `isDragging && enabled`.
- **Effect deps:** `[enabled]`. When importing starts or ends, the listeners are re-attached with the new `enabled` value. The callback is read from `onDropRef`, so a new arrow function on every parent render doesn't cause re-subscription.
- `preventDefault()` on `dragover` is **required** for `drop` to fire, and on `drop` it stops the browser from opening the file as a page.

### 8.11 [src/lib/cornerstone/toolPlan.ts](../src/lib/cornerstone/toolPlan.ts) + [viewportTools.ts](../src/lib/cornerstone/viewportTools.ts)

The split is deliberate: `toolPlan.ts` has **no Cornerstone imports**, so the rules can be unit-tested ([tests/unit/toolPlan.test.ts](../tests/unit/toolPlan.test.ts) checks that every input is bound to exactly one tool). `viewportTools.ts` is the thin, untestable-in-Node part that applies the plan. This "**pure core, thin shell**" pattern appears throughout the project (`measurements.ts` vs `viewerService.ts`, `studyList.ts` vs `StudyListView.tsx`, `shortcuts.ts` vs `useViewerShortcuts.ts`). Copy it in your own code.

---

## Chapter 9: API and Data Flow

### 9.1 The honest answer: there is no external API

| Item | Status in this project |
| --- | --- |
| API configuration / base URLs | **Not found in the current codebase** |
| `fetch`, Axios, any HTTP client | **Not found** (no `fetch(` calls in `src/`) |
| GET / POST / PUT / PATCH / DELETE | **Not found** |
| Headers, auth tokens | **Not found** |
| Server-side data fetching | **Not found** |
| Pagination | **Not found** (all rows render; long lists use `content-visibility: auto`) |
| Filtering & sorting | ✅ **Client-side**, in [src/lib/studyList.ts](../src/lib/studyList.ts) |

And it's not just "not written": in production, the CSP header `connect-src 'self' data: blob:` ([next.config.ts](../next.config.ts)) makes the **browser block** any request to another origin. If you add an external API later, you must update the CSP, or it will work in `npm run dev` and fail in `npm start`. (See Chapter 19.)

### 9.2 The actual data source: local files

| "API concept" | The real equivalent here |
| --- | --- |
| HTTP request | `file.slice(0, n).arrayBuffer()` (File API) in [parseDicomFile.ts](../src/lib/dicom/parseDicomFile.ts) |
| Response parsing | `dicom-parser` → [extractMetadata.ts](../src/lib/dicom/extractMetadata.ts) |
| Response validation | [assessInstance.ts](../src/lib/dicom/assessInstance.ts) |
| Error responses | `IntakeIssue` objects with `code`, `severity`, `message`, `detail` |
| DTO / model | `DicomInstance`, `DicomSeries`, `DicomStudy` in [types/dicom.ts](../src/types/dicom.ts) |
| Data transformation | `groupInstances`, `sortSeriesInstances`, `buildStudyRows`, the `format*` helpers |
| Loading state | `intake: { status, processed, total }`, `viewport.status`, `engine.status`, thumbnail state |
| Cache | Cornerstone image cache (size-limited, LRU), `thumbnails` Map, `imageIdByFileId` Map |
| Request cancellation | `AbortController` in [intakeService.ts](../src/services/intakeService.ts) |
| "Second request" for pixel data | Cornerstone reads the `File` through its own `dicomfile:N` scheme ([imageIds.ts](../src/lib/cornerstone/imageIds.ts)), decoding in **web workers** with WASM codecs |

### 9.3 Data flow diagram

```mermaid
flowchart LR
    subgraph In["Input"]
        F1["file input / drop<br/>UploadDialog.tsx"]
        F2["drag and drop<br/>collectFiles.ts"]
    end
    F1 --> IF["IntakeFile[]<br/>File + relativePath"]
    F2 --> IF
    IF --> RI["runIntake"]
    RI -->|"header bytes"| P["parseDicomFile<br/>extractMetadata<br/>assessInstance"]
    P --> RES["DicomInstance[] + IntakeIssue[]"]
    RI -->|"File handles"| REG["file sources<br/>fileId to File"]
    RES --> STORE["viewerStore<br/>instances, studies, issues"]
    STORE -->|"groupInstances"| STUD["DicomStudy[] with DicomSeries[]"]
    STUD --> UI1["Study list / Series panel"]
    STORE -->|"selectedSeries instanceIds"| SV["StackViewer"]
    SV -->|"fileId"| IMG["resolveImageIds"]
    REG --> IMG
    IMG -->|"dicomfile:N"| CS["Cornerstone loader<br/>web workers + WASM decode"]
    CS --> CACHE["image cache"]
    CACHE --> GPU["WebGL viewport"]
    CS -->|"events"| VS["viewerService"]
    VS --> STORE
```

### 9.4 Server-side vs client-side data

100% client-side. The only server-side "data" is static: the HTML, JS, CSS and fonts that Next.js serves.

---

## Chapter 10: Authentication and Authorization

**Authentication is not implemented. Not found in the current codebase:**

| Item | Status |
| --- | --- |
| Login / registration pages | Not found |
| Tokens, sessions, cookies | Not found |
| Token storage (localStorage, cookies) | Not found. The app uses no `localStorage` at all |
| Protected routes | Not found (there's only one route) |
| Middleware / proxy (`middleware.ts` / `proxy.ts`) | Not found |
| Roles / permissions | Not found |
| Logout, token expiry, 401 handling | Not found |
| Auth libraries (NextAuth/Auth.js, Clerk, ...) | Not in package.json |

**Why that is reasonable here:** there's no server data to protect. Each user only ever sees files from their own computer, inside their own browser tab, and nothing is stored after a reload.

📚 *If you ever add auth (learning only):* in the App Router you'd usually (1) use a library such as Auth.js, (2) check the session in Server Components / Route Handlers (`redirect('/login')` if missing), and (3) optionally do coarse redirects in `proxy.ts`. *Angular comparison:* `CanActivate` guards are client-side only. In Next.js the **real** check must happen on the server, because client code can be bypassed. Exercise ideas in Chapter 17.6.

---

## Chapter 11: State Management

### 11.1 The four homes of data

```mermaid
flowchart TD
    subgraph React["Inside React"]
        L["Local component state<br/>useState: search query, sort, tab,<br/>thumbnail status, copied flag, controller"]
        Z["Zustand store<br/>viewerStore.ts<br/>shared, serialisable app state"]
    end
    subgraph Outside["Outside React, module-level singletons"]
        M["Service and lib modules<br/>activeImport, attached viewer,<br/>file sources, imageIdByFileId, thumbnails"]
        C["Cornerstone internal state<br/>image cache, viewport camera and VOI,<br/>tool bindings, annotations"]
    end
    C -->|"events then read back"| Z
    M --> Z
    Z -->|"selectors"| L
```

| Home | What lives there | Why there |
| --- | --- | --- |
| **Local state** (`useState`) | UI-only details one component cares about | Nobody else needs it |
| **Zustand store** | Everything several components share | One source of truth, no prop drilling |
| **Module singletons** | `File` objects, AbortController, the attached viewer, caches | Not serialisable, or not UI state. The file sources in [src/lib/sources](../src/lib/sources/fileSource.ts) hold `File`s outside React/Zustand state |
| **Cornerstone** | Pixel data, camera, W/L, annotations | Cornerstone *is* the engine. The store mirrors only what the UI shows |

### 11.2 Zustand in 5 minutes

**Create (once):** see 8.1.

**Read in a component (subscribe):**

```tsx
const activeTool = useViewerStore((s) => s.activeTool);   // re-renders only when activeTool changes
```

Zustand compares the selector's result with `Object.is`. **Select the smallest thing you need.** This project consistently selects primitives (booleans, strings, numbers) or existing object references:

```tsx
const isReady = useViewerStore((s) => s.viewport.status === 'ready');       // boolean
const inverted = useViewerStore((s) => s.viewport.status === 'ready' && s.viewport.view.inverted);
```

**Read outside React (no subscription):** `useViewerStore.getState().currentImageIndex`, used in services and effects.

**Write:** call an action: `useViewerStore.getState().setError(null)`, or select the action in a component: `const setOpen = useViewerStore((s) => s.setImportReportOpen)`. Actions are stable references, so selecting them never causes re-renders.

**Angular comparison:**

| Zustand | Angular |
| --- | --- |
| `create(...)` store | `@Injectable({ providedIn: 'root' })` service with a `BehaviorSubject`/signal, or an NgRx store |
| `useViewerStore(selector)` | `store.select(selector)` + `async` pipe, or `toSignal(...)` / `computed()` |
| `getState()` | `subject.value` / `signal()` read without tracking |
| Actions (`set`) | Reducer + action, or a service method that calls `subject.next(...)` |
| No provider needed | `providedIn: 'root'` |

### 11.3 Server state, form state, props drilling

- **Server state:** none (no API, so no React Query / SWR).
- **Form state:** only the controlled search input (local `useState`).
- **Props drilling:** avoided. Deep components (`ViewportOverlay`, `SliceScrollbar`, `MeasurementsSection`) read the store directly. Props are used for genuinely local relationships (`StudyListView` → `StudyTable`, `SeriesPanel` → `SeriesItem`).

### 11.4 How re-rendering works here

1. An action calls `set(...)`, which creates a new state object.
2. Zustand runs **every subscribed selector** and compares old vs new result.
3. Only components whose selected value changed re-render (plus their children, unless memoised).
4. React compares the new JSX to the old and updates only the changed DOM.

This is why `instances` is copied (`{ ...state.instances }`) and never mutated. Mutation would keep the same reference, and the UI would silently not update.

### 11.5 Why this approach, and its trade-offs

| Advantages | Disadvantages |
| --- | --- |
| Tiny (`zustand` is a few KB), no boilerplate, no providers | One big store: every feature's state is in one file (284 lines) |
| Testable without React ([viewerStore.test.ts](../tests/unit/viewerStore.test.ts)) | Module-level singletons (services, registries) are global: hidden coupling, and tests must reset them (`beforeEach(() => state().resetDataset())`) |
| Fine-grained re-renders via selectors | Easy to cause extra renders by returning new objects/arrays from a selector |
| Works from non-React code (`getState()`) | A module-level store would be **shared between requests** if it were ever used during dynamic server rendering. Fine here, because the server only renders the initial empty state |

💡 *Suggested (if the app grows):* split the store into slices (Zustand supports combining slices), or use `useShallow` when you need to select several fields at once.

---

## Chapter 12: Database and Backend Architecture

| Item | Status |
| --- | --- |
| Database (SQL/NoSQL), ORM (Prisma, Drizzle, Mongoose) | **Not found in the current codebase** |
| Models / schemas / relationships | Only TypeScript types in [src/types](../src/types). Relationships are **IDs**: an instance's `metadata.studyInstanceUID` / `seriesInstanceUID`; a series' `instanceIds`; a study's `series` array |
| CRUD | In-memory only: **Create** = import, **Read** = selectors, **Update** = actions, **Delete** = `deleteMeasurements`, `clearDataset` |
| API endpoints | Not found |
| Server-side validation | Not found. Validation runs in the browser ([assessInstance.ts](../src/lib/dicom/assessInstance.ts)) |
| Persistence across reloads | **None.** Reloading the page loses all loaded images and measurements |

**What Next.js does on the server here:** serve the prerendered page and static assets (JS chunks, CSS, self-hosted fonts, WASM and worker files emitted by webpack), and add the production security headers. That's the entire "backend".

So this is **not** a "Next.js as frontend + backend" app. It uses Next.js as a **build tool and static/asset server with good defaults**. *Angular comparison:* close to an Angular app served by `ng build` output behind a web server that adds CSP headers.

---

## Chapter 13: Styling and UI Architecture

| Topic | In this project |
| --- | --- |
| CSS approach | **Tailwind CSS v4** utility classes directly in `className` |
| Global styles | [src/app/globals.css](../src/app/globals.css), imported once in `layout.tsx` |
| CSS Modules (`*.module.css`) | Not found |
| `tailwind.config.js` | Not found. **Tailwind v4 is configured in CSS** with `@theme` |
| PostCSS | [postcss.config.mjs](../postcss.config.mjs) loads `@tailwindcss/postcss` |
| UI component library | None. Own primitives in [components/ui](../src/components/ui) |
| Icons | `lucide-react` (tree-shaken per icon import) |
| Fonts | `next/font/google`: Inter (sans) and JetBrains Mono (mono), self-hosted |
| Theme | **Dark only**, by design (comment: radiology workstations keep surroundings dark) |
| Favicon | [src/app/icon.svg](../src/app/icon.svg) (App Router file convention) |
| Images / assets | No `public/` folder. The logo is inline SVG in [Logo.tsx](../src/components/app/Logo.tsx) |

### 13.1 Design tokens with `@theme`

```css
@import 'tailwindcss';

@theme {
  --color-canvas: #0d0f11;    /* → bg-canvas, text-canvas, border-canvas ... */
  --color-panel: #13161a;     /* → bg-panel */
  --color-fg: #e3e6e9;        /* → text-fg */
  --color-fg-muted: #9aa2aa;  /* → text-fg-muted */
  --color-accent: #5fb0e0;    /* → bg-accent, text-accent, ring-accent ... */
  --color-danger: #e5756c;    /* → text-danger, bg-danger/10 ... */
  /* ... */
}
@theme inline {
  --font-sans: var(--font-inter), ui-sans-serif, ...;   /* hooks next/font into font-sans */
  --font-mono: var(--font-jetbrains-mono), ...;
}
```

In Tailwind v4, every `--color-*` inside `@theme` automatically creates utilities like `bg-*`, `text-*` and `border-*`. That's why you see app-specific classes like `bg-panel`, `text-fg-faint`, `border-line-strong`. Opacity modifiers work too: `bg-danger/10` = danger colour at 10 %.

*Angular comparison:* similar to SCSS variables in `styles.scss` or an Ionic theme (`--ion-color-primary`), but they generate utility classes.

### 13.2 Reading a long class string

```tsx
className="flex w-72 shrink-0 flex-col border-r border-line bg-panel max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-20"
```

Read it left to right: flex column, 18rem wide, doesn't shrink, right border in the `line` colour, panel background. **Below the `lg` breakpoint** (`max-lg:` = under 1024px), it becomes absolutely positioned over the left edge, above the image. That's the whole "panel becomes overlay on small screens" behaviour, with no CSS file and no JS.

| Prefix | Meaning |
| --- | --- |
| `sm:`, `xl:` | At or above that width (mobile-first) |
| `max-sm:`, `max-lg:` | Below that width |
| `hover:`, `focus-visible:`, `disabled:`, `group-hover:` | States |
| `@container` + `@max-[68rem]:` | **Container query**: based on the parent element's width, not the window. Used by the toolbar ([ViewerToolbar.tsx](../src/components/viewer/ViewerToolbar.tsx)) |
| `text-[13px]`, `w-[min(72rem,94vw)]` | Arbitrary values |
| `[content-visibility:auto]` | Arbitrary CSS property (performance for long lists) |
| `open:flex`, `backdrop:bg-black/65` | Styles for `<dialog open>` and its backdrop |

### 13.3 Conditional classes with `cn`

```tsx
className={cn(
  'inline-flex h-7 items-center ...',
  isFailed && 'border-danger/40 text-danger hover:bg-danger/10',
)}
```

`cn` ([src/lib/cn.ts](../src/lib/cn.ts)) just joins truthy strings. 📚 *Extra learning:* many projects use `clsx` + `tailwind-merge` for this. This project keeps its own 3-line version.

### 13.4 Accessibility is part of the UI architecture

You'll see `aria-label`, `aria-pressed`, `aria-sort`, `role="toolbar"`, `role="slider"`, `role="progressbar"`, `role="alert"`, `sr-only` text and `focus-visible:` outlines everywhere. The Playwright tests **find elements by role and accessible name** (e.g. `getByRole('button', { name: 'Select folder' })` in [tests/e2e/helpers.ts](../tests/e2e/helpers.ts)). **Renaming a button label can break e2e tests.**

---

## Chapter 14: Environment Configuration

### 14.1 What exists

| Item | Status |
| --- | --- |
| `.env`, `.env.local`, `.env.production` files | **Not found.** `.gitignore` ignores `.env*` anyway |
| `NEXT_PUBLIC_*` variables | Not found |
| `process.env.NODE_ENV` | ✅ Set automatically by Next.js. Used in [next.config.ts](../next.config.ts) (CSP only in `production`) and [initCornerstone.ts](../src/lib/cornerstone/initCornerstone.ts) (`window.__dicomDesk` only in `development`) |
| `PW_CHANNEL` | ✅ Optional, for tests only: picks Playwright's browser channel (`msedge` by default) in [playwright.config.ts](../playwright.config.ts) |
| API URLs | Not found (no API) |

### 14.2 Development vs production behaviour

| | `npm run dev` | `npm run build` + `npm start` |
| --- | --- | --- |
| `NODE_ENV` | `development` | `production` |
| CSP and security headers | **Off** (hot reload needs `eval` and WebSockets) | **On** |
| `window.__dicomDesk` debug handle | On | Off |
| React Strict Mode double effects | On | Off |
| Code | Unminified, with source maps | Minified, hashed chunks |

### 14.3 How env vars *would* be structured (placeholders only)

📚 *For learning. None of these exist in the project:*

```bash
# .env.local  (never commit; already covered by .gitignore's ".env*")

# Server-only: readable in Server Components, Route Handlers, next.config.ts
SOME_SERVICE_SECRET=<your-secret-here>

# Public: inlined into the browser bundle at BUILD time. Never put secrets here!
NEXT_PUBLIC_SOME_API_BASE_URL=https://example.invalid/api
```

Rules: only variables prefixed with `NEXT_PUBLIC_` reach the browser, and their values are **baked in at build time** (changing them needs a rebuild). *Angular comparison:* `environment.ts` / `environment.prod.ts` files, which are also baked in at build time.

---

## Chapter 15: Error Handling, Performance and Security

### 15.1 Error handling

| Area | ✅ Existing | 💡 Possible improvement |
| --- | --- | --- |
| Render errors | [error.tsx](../src/app/error.tsx) error boundary with Try again / Reload | Add a `global-error.tsx` for errors in the root layout itself |
| Import errors | Per-file `IntakeIssue`s; whole-run failure → `ErrorBanner` | — |
| Image decode errors | Fallback to the next 10 images, a notice, or an "Image unavailable" state | — |
| Engine errors | `failed` state + retry in badge and viewer | — |
| Thumbnails | Error icon, 15 s timeout so the queue never blocks | — |
| Logging | `console.error('[DICOM Desk] ...')` with a consistent prefix | A logging/monitoring service would need a CSP change |
| Unknown URLs | Default Next.js 404 | Add `src/app/not-found.tsx` (Exercise 11) |
| Form validation | n/a (no forms) | — |

### 15.2 Performance

| Technique | Where |
| --- | --- |
| **Header-only parsing** (128 KiB probe, stop at Pixel Data) | [parseDicomFile.ts](../src/lib/dicom/parseDicomFile.ts) |
| Concurrency 6, progress throttled to 80 ms | [runIntake.ts](../src/lib/intake/runIntake.ts), [intakeService.ts](../src/services/intakeService.ts) |
| **Lazy loading**: dynamic `import()` of Cornerstone; `next/dynamic` for `StackViewer` | [initCornerstone.ts](../src/lib/cornerstone/initCornerstone.ts), [ViewerArea.tsx](../src/components/viewer/ViewerArea.tsx) |
| Decoding off the main thread (web workers, WASM) | `dicomImageLoader.init({ maxWebWorkers })` |
| Device-sized image cache (LRU eviction) | `imageCacheBytes()` |
| Background prefetch of neighbouring slices | `stackContextPrefetch.enable` in [stackViewport.ts](../src/lib/cornerstone/stackViewport.ts) |
| Event coalescing with `requestAnimationFrame` | `onViewChange`, `subscribeToMeasurements`, `SliceScrollbar`, resize observer |
| Fine-grained Zustand selectors, `memo`, `useMemo`, `useCallback` | Components |
| `content-visibility: auto` on long lists | [InstanceTable.tsx](../src/components/intake/InstanceTable.tsx), [IssueList.tsx](../src/components/intake/IssueList.tsx) |
| Lazily registering files with the loader (only for the viewed series) | `resolveImageId` in [imageIds.ts](../src/lib/cornerstone/imageIds.ts) |
| Thumbnails: serial queue, cached per file | [thumbnails.ts](../src/lib/cornerstone/thumbnails.ts) |
| `next/image` | Not used (data URLs; nothing to optimise) |
| Server-side caching | Not applicable (static page) |

🟡 *Known limit (README):* Cornerstone's metadata cache has no size limit, so very long sessions use more memory. "Close all" releases it.

### 15.3 Security

| Topic | ✅ Existing |
| --- | --- |
| Data never leaves the device | File API only. No network code. CSP `connect-src 'self' data: blob:` in production |
| Other CSP rules | `default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'` (no clickjacking), `base-uri 'self'`, `form-action 'self'`, `worker-src 'self' blob:`, `'wasm-unsafe-eval'` for codecs |
| Other headers | `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff` |
| XSS | React escapes all text by default. No `dangerouslySetInnerHTML` in `src/` |
| Patient data in git | `/sample-data` is git-ignored. The generator writes synthetic phantoms only |
| Debug handles | `window.__dicomDesk` only in development |
| Input validation | Every file is validated before use ([assessInstance.ts](../src/lib/dicom/assessInstance.ts)). Out-of-range indexes are ignored by store actions |
| Auth security | n/a (no auth) |

💡 *Suggested improvements:* CSP nonces would remove `'unsafe-inline'` for scripts (the comment in `next.config.ts` explains why it's there). Note that headers from `next.config.ts` only apply when served by `next start`. A static export or another host would need the headers configured there.

**Common security mistakes to avoid if you extend it:** putting secrets in `NEXT_PUBLIC_*`; rendering DICOM text with `dangerouslySetInnerHTML`; committing real patient files to `docs/` or tests; loosening `connect-src` to `*` "just to make it work".

---

## Chapter 16: Build, Run and Deployment

### 16.1 Prerequisites

| Requirement | Source |
| --- | --- |
| **Node.js ≥ 22.18.0** | `"engines"` in [package.json](../package.json). Needed because `npm run samples` runs a `.ts` file directly with Node's built-in type stripping |
| **npm** | `package-lock.json` is committed |
| Microsoft Edge (for e2e tests) | [playwright.config.ts](../playwright.config.ts) uses `channel: 'msedge'` by default |

### 16.2 First run

```bash
npm install          # install exact versions from package-lock.json
npm run samples      # create synthetic DICOM files in ./sample-data/synthetic
npm run dev          # http://localhost:3000
```

Then click **Upload**, **Select folder**, and choose `sample-data/synthetic`. There's no env setup step, because no env variables are needed.

### 16.3 Every script explained

| Command | Runs | What it does |
| --- | --- | --- |
| `npm run dev` | `next dev --webpack` | Dev server with hot reload on port 3000, using **webpack** (not Turbopack). No CSP |
| `npm run build` | `next build --webpack` | Production build into `.next/`: compiles, type-checks, prerenders `/`, emits hashed chunks, workers and WASM |
| `npm start` | `next start` | Serves the production build (port 3000) **with** the CSP headers |
| `npm run lint` | `eslint .` | Next.js core-web-vitals + TypeScript rules (includes React hooks rules) |
| `npm run typecheck` | `tsc --noEmit` | Strict type check without output |
| `npm test` | `vitest run` | 11 unit suites, **153 tests** (verified passing on 2026-11-15) |
| `npm run test:watch` | `vitest` | Re-runs tests on save |
| `npm run test:e2e` | build + `playwright test --project=e2e` | Builds, starts `next start` on port **3100**, runs 7 real-browser tests in Edge |
| `npm run screenshots` | build + `playwright test --project=screenshots` | Re-captures `docs/screenshots/*.png` |
| `npm run samples` | `node scripts/generate-sample-data.ts` | Regenerates `sample-data/synthetic` (CT, MR, compressed and edge-case files). Only ever replaces that one folder |

Using Chrome instead of Edge for e2e (PowerShell): `$env:PW_CHANNEL="chrome"; npx playwright test --project=e2e`.

> **Windows gotcha (verified while writing this guide):** running Vitest from a shell whose working directory uses a **lowercase drive letter** (e.g. Git Bash at `/f/MedLens`) made every suite fail with `TypeError: Cannot read properties of undefined (reading 'config')`. Running `npm test` from PowerShell at `F:\MedLens` passed all 153 tests. If you see that error, check the drive-letter case of your terminal path.

### 16.4 Before you push: the safety checklist

```bash
npm run typecheck && npm run lint && npm test
npm run test:e2e        # slower, but tests the real production bundle and CSP
```

### 16.5 Deployment

**No deployment configuration was found:** no `vercel.json`, no `Dockerfile`, no CI workflow (`.github/` doesn't exist), and no `output: 'export'` in `next.config.ts`.

📚 *Options, if you deploy it:*

| Option | Notes |
| --- | --- |
| Node server: `npm run build` then `npm start` on any Node ≥ 22.18 host | Simplest. Headers from `next.config.ts` work |
| Vercel | Supports Next.js natively. Make sure the build command keeps `--webpack` (`npm run build` does) |
| Static export (`output: 'export'`) | Would work because there's no server logic, **but** `headers()` doesn't apply to static exports, so you'd configure the CSP on the static host (Nginx, Netlify, etc.) |
| Docker | Write a Dockerfile that runs `npm ci`, `npm run build`, `npm start` |

*Angular comparison:* `ng build` always produces static files. `next build` produces a Node server app by default, and static output only on request.

---

## Chapter 17: Real Developer Workflow

The conventions below are taken from how the existing code is organised. Follow them and your changes will "look like" the rest of the project.

### 17.0 The project's conventions (cheat sheet)

1. **Imports use the `@/` alias** (`@/store/viewerStore`), mapped to `src/` in [tsconfig.json](../tsconfig.json) and [vitest.config.ts](../vitest.config.ts).
2. **Named exports** for components (`export function StudyTable`). The exceptions are Next.js files (`page.tsx`, `layout.tsx`, `error.tsx`) and `StackViewer` (a `default` export, because `next/dynamic(() => import('./StackViewer'))` needs one).
3. **Interactive component files start with `'use client'`.**
4. **Logic goes in `lib/` as pure functions with a unit test.** Components stay thin.
5. **UI → service → engine → read back → store.** Never let a component call Cornerstone directly (use a `lib/cornerstone` wrapper and a service).
6. **Store actions copy, never mutate.** Guards return `{}`.
7. **Comments explain *why*, not *what*.** Read them. They often answer your question.
8. **Every visible control has an accessible name** (`label`, `aria-label`). The e2e tests depend on it.
9. **Console messages are prefixed** with `[DICOM Desk]`.

### 17.1 How to create a new page

1. Create `src/app/about/page.tsx`:
   ```tsx
   export const metadata = { title: 'About · DICOM Desk' };
   export default function AboutPage() { return <main className="p-6">...</main>; }
   ```
   It's a Server Component by default, which is fine for static content.
2. Link to it with `import Link from 'next/link'` and `<Link href="/about">About</Link>`.
3. **Watch out:** `<body className="overflow-hidden">` in the root layout means a long page won't scroll. Give your page its own scroll container (`h-dvh overflow-y-auto`), like `StudyListView` does.
4. **Watch out:** navigating away from `/` unmounts `DicomDeskApp`, but the **store and file sources are module singletons and survive** client-side navigation. A full reload clears them.

*Angular comparison:* no `RouterModule.forRoot` entry. The folder name *is* the route.

### 17.2 How to create a reusable component

1. Generic UI → `src/components/ui/`. Feature-specific → the feature folder.
2. Type the props with an `interface`. Extend native attributes when wrapping an HTML element (see `ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>`).
3. Accept `className` and merge it with `cn(...)`.
4. Use theme tokens (`bg-panel`, `text-fg-muted`), not raw hex colours.
5. If it's only used by one component, keep it private in the same file first. Extract it when a second user appears.

### 17.3 How to add a new API integration

There's no API layer yet, so you'd be creating the pattern. Recommended shape, following the project's layering:

1. `src/lib/api/<thing>.ts`: pure `async function getThing(): Promise<Thing>` using `fetch`, throwing typed errors on `!res.ok`. *(Angular: your HttpClient service method.)*
2. `src/services/<thing>Service.ts`: calls it, writes `loading / ready / error` into the store (copy the `EngineState` discriminated-union pattern).
3. Component: selects the state, renders spinner / data / error.
4. **Update the CSP** `connect-src` in [next.config.ts](../next.config.ts) if the API is on another origin, and **test with `npm run build && npm start`**, because dev mode has no CSP.
5. If it needs a secret, call it from a **Route Handler** (`src/app/api/<thing>/route.ts`) so the secret stays on the server. The browser then calls your own origin (already allowed by `'self'`).

*Interceptors:* there's no built-in interceptor concept. Write one wrapper (`apiFetch(url, init)`) that adds headers and handles errors, and use it everywhere.

### 17.4 How to create a custom hook

Copy the shape of [useWindowFileDrop.ts](../src/hooks/useWindowFileDrop.ts):

```ts
'use client';
import { useEffect, useState } from 'react';

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);            // false on the server: no window there
  useEffect(() => {
    const mql = window.matchMedia(query);
    const update = () => setMatches(mql.matches);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);  // always clean up
  }, [query]);
  return matches;
}
```

(This hook does **not** exist in the project. It's Exercise 9.)

### 17.5 How to add form validation

No forms exist yet. Pattern for a small one:

```tsx
const [value, setValue] = useState('');
const [error, setError] = useState<string | null>(null);
const onSubmit = (e: FormEvent) => {
  e.preventDefault();
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > total) { setError(`Enter 1 to ${total}`); return; }
  setError(null);
  goToImage(n - 1);
};
```

Put the *rule* in a pure function in `lib/` and unit-test it, like `assessInstance`. 📚 For bigger forms, learn React Hook Form + Zod.

### 17.6 How to add a protected route

Not applicable today (no users). If auth is added: protect on the **server** (check the session in the page's Server Component and `redirect('/login')`), and use `proxy.ts` only for coarse redirects. Client-side checks are just UX.

### 17.7 How to debug an issue

1. **Reproduce** with the synthetic samples (`npm run samples`). `edge-cases/` has a file for every import error path.
2. **Browser console:** look for `[DICOM Desk]` messages. (Cornerstone also logs harmless "Uncaught (in promise)" errors for undecodable files. The README mentions this.)
3. **React DevTools** (browser extension): inspect component props and state, and see what re-renders.
4. **Inspect the store** from the console in dev. Zustand isn't exposed globally, so set a breakpoint inside a component, or temporarily add `(window as any).store = useViewerStore` in dev only, and remove it after.
5. **Inspect Cornerstone** in dev: `window.__dicomDesk.core.cache`, `window.__dicomDesk.tools.annotation.state.getAllAnnotations()`.
6. **Breakpoints:** in Sources → `webpack://` → `src/...`, or a `debugger;` statement.
7. **Dev vs prod difference?** Suspect the CSP (prod only) or Strict Mode (dev only). Run `npm run build && npm start` to compare.
8. **Write a failing unit test** for logic bugs in `lib/` before fixing them.

### 17.8 How to find where a UI element is implemented

- **Search the visible text** (Ctrl+Shift+F): e.g. `Reset View` → [ViewerToolbar.tsx](../src/components/viewer/ViewerToolbar.tsx); `Could not be read` → [IssueList.tsx](../src/components/intake/IssueList.tsx).
- **Search the `aria-label` / `title`** from DevTools → Elements, e.g. `Image in series` → [SliceScrollbar.tsx](../src/components/viewer/SliceScrollbar.tsx).
- **`data-testid`** values: `stack-viewport`, `viewport-overlay`, `slice-counter`.
- React DevTools → select element → shows the component name → search for that name.

### 17.9 How to trace a function across files

Example: "What happens when I press `I`?"

1. Search `'i'` / `invert` in [shortcuts.ts](../src/lib/shortcuts.ts) → `i: { type: 'invert' }`.
2. Who calls `commandForKey`? (F12 / *Find All References*) → [useViewerShortcuts.ts](../src/hooks/useViewerShortcuts.ts) → `case 'invert': toggleInvert();`
3. F12 on `toggleInvert` → [viewerService.ts](../src/services/viewerService.ts) → `attached.controller.toggleInvert()` then `updateView(getViewState())`.
4. F12 on `toggleInvert` in the controller → [stackViewport.ts](../src/lib/cornerstone/stackViewport.ts) → `viewport.setProperties({ invert: ... })`.
5. Who reads `view.inverted`? → [ViewerToolbar.tsx](../src/components/viewer/ViewerToolbar.tsx) (pressed state) and [ViewportOverlay.tsx](../src/components/viewer/ViewportOverlay.tsx) (`· INV`).

Use **Go to Definition (F12)**, **Find All References (Shift+F12)** and **Peek** constantly. TypeScript makes this reliable.

### 17.10 Worked example: adding a new viewer action

Say you want **Flip horizontal**. The path, following the conventions:

1. `StackViewportController`: add `toggleFlipHorizontal()` (Cornerstone's camera has a horizontal-flip setting; look it up in the Cornerstone3D docs).
2. `ViewState`: add `flipped: boolean` and read it in `getViewState()`.
3. `viewerService.ts`: add `toggleFlip()` → controller → `updateView(controller.getViewState())`.
4. `shortcuts.ts`: add `{ type: 'flip' }`, a key, and a label. `useViewerShortcuts.ts`: add a `case`.
5. `ViewerToolbar.tsx`: add a `ToolbarButton` with `pressed={flipped}`, `disabled={!isReady}`.
6. Tests: extend [toolPlan.test.ts](../tests/unit/toolPlan.test.ts) (`commandForKey`). Optionally add an e2e check.
7. Check the toolbar still fits at 1280px (container queries), and run the full checklist (16.4).

### 17.11 How to avoid breaking existing functionality

- Run `typecheck`, `lint` and `test` after every meaningful change. Run `test:e2e` before committing UI changes.
- Changing **button labels, roles or `data-testid`s** can break [tests/e2e](../tests/e2e). Update the tests deliberately.
- Changing the **store shape** → update [viewerStore.test.ts](../tests/unit/viewerStore.test.ts) and [tests/support/instances.ts](../tests/support/instances.ts).
- Changing **parsing/validation** → [parseDicomFile.test.ts](../tests/unit/parseDicomFile.test.ts) has fixture files built by [tests/support/dicomWriter.ts](../tests/support/dicomWriter.ts).
- Never upgrade one Cornerstone package alone. Keep all four on the same version.
- Never switch the scripts to Turbopack (see 5.7).
- Commit small, focused changes.

---

## Chapter 18: Angular vs React vs Next.js Comparison

### 18.1 Components

| | Angular | React (this project) |
| --- | --- | --- |
| Definition | Class + `@Component` + template | Function returning JSX |
| Inputs | `@Input()` / `input()` | Props |
| Outputs | `@Output()` + `EventEmitter` | Callback props (`onOpen`, `onSort`) |
| Content projection | `<ng-content>` | `children` / JSX props (`icon`) |
| Template syntax | `*ngIf`, `@for`, pipes | Plain JS: `&&`, ternary, `.map()`, function calls |
| Styling | Component styles, `[ngClass]` | Tailwind `className`, `cn()` |
| Change detection | Zone.js / signals | Re-run the function when state/props change |
| OnPush | `ChangeDetectionStrategy.OnPush` | `memo(...)` |

### 18.2 Services vs hooks vs modules

| Angular | This project |
| --- | --- |
| `@Injectable({ providedIn: 'root' })` stateful service | **Service module** (`intakeService.ts`), a singleton because ES modules are evaluated once |
| Service holding shared state (`BehaviorSubject`) | **Zustand store** (`viewerStore.ts`) |
| Service with only pure helpers | **`lib/` modules** (`format.ts`, `studyList.ts`) |
| Component-scoped provider | **Custom hook** (`useWindowFileDrop`): state per calling component |

### 18.3 Routing

| Angular | Next.js App Router |
| --- | --- |
| `Routes` array, `RouterModule` | Folders in `src/app` |
| `<router-outlet>` | `{children}` in `layout.tsx` |
| `routerLink` | `<Link href>` (not used here) |
| `Router.navigate` | `useRouter().push` (not used here) |
| Route params `:id` | `[id]` folders (not used here) |
| Lazy route | Automatic per route + `next/dynamic` |
| **In this project** | One route. Screens switch via `state.view` |

### 18.4 Dependency injection vs Context / composition

| Angular DI | React |
| --- | --- |
| Constructor injection | Plain `import` of a module (this project), or Context (`useContext`, not used here) |
| Hierarchical injectors | Nested Context providers |
| Mocking in tests via `TestBed` | Pass dependencies as parameters (`runIntake(files, { registerFile, parse })`), or reset the store in `beforeEach` |

**Doesn't map directly:** React has no DI container. If you want swappable implementations, pass functions as options (as `runIntake` does) or use Context.

### 18.5 RxJS vs promises and callbacks

| RxJS | This project |
| --- | --- |
| `Observable` from an HTTP call | `Promise` (`async/await`) |
| `subscribe` / `unsubscribe` | `addEventListener` + returning an unsubscribe function (`onViewChange`, `attachViewer`) |
| `BehaviorSubject` + `select` | Zustand store + selector |
| `debounceTime` / `auditTime(16)` | `requestAnimationFrame` coalescing / manual 80 ms throttle |
| `mergeMap(fn, 6)` | Six `work()` loops in `runIntake` |
| `takeUntil(destroy$)` | `useEffect` cleanup, `AbortController`, `cancelled` flags |
| `switchMap` (cancel the previous request) | `requestVersion` in `StackViewportController.load` (ignore stale results) |

**Doesn't map directly:** there's no stream composition here. Each async step is an `await` or a callback. RxJS's "cancel previous" comes for free with `switchMap`. Here it's done by hand with versions and flags.

### 18.6 Lifecycle vs hooks

| Angular | React |
| --- | --- |
| `constructor` | Function body (but runs on **every** render!) |
| `ngOnInit` | `useEffect(fn, [])` |
| `ngOnChanges` | `useEffect(fn, [prop])` or derive during render |
| `ngAfterViewInit` + `@ViewChild` | `useRef` / ref callback + `useEffect` |
| `ngOnDestroy` | Cleanup function returned from `useEffect` / ref callback |
| `ngDoCheck` | No equivalent needed |

### 18.7 HttpClient / Interceptors vs fetch / wrappers

| Angular | Next.js / React |
| --- | --- |
| `HttpClient.get<T>()` returning an Observable | `fetch()` returning a Promise (not used in this project) |
| `HttpInterceptor` | Your own `apiFetch` wrapper (Chapter 17.3) |
| `HttpErrorResponse` | Check `res.ok`, then throw your own error |

### 18.8 Guards vs proxy / server checks

| Angular | Next.js |
| --- | --- |
| `CanActivate` (client-only) | Server Component check + `redirect()`, `proxy.ts` (formerly middleware). **Not used here** |
| Resolver | Fetch data in a Server Component (not used here) |

### 18.9 Build

| Angular CLI | Next.js |
| --- | --- |
| `ng serve` | `npm run dev` (`next dev --webpack`) |
| `ng build` → static files | `npm run build` → `.next/` Node server app (static export is optional) |
| `angular.json` | `next.config.ts` |
| `environment.ts` | `.env*` + `NEXT_PUBLIC_*` |
| Karma/Jest + Protractor/Cypress | Vitest + Playwright (this project) |
| esbuild / webpack | webpack (forced here) / Turbopack |

### 18.10 Concepts with no clean mapping

- **Server Components:** Angular has no equivalent of "a component whose code never reaches the browser". Angular SSR still ships all component code.
- **Re-running the whole function:** Angular class fields persist. React locals reset on every render. That's why refs and state exist.
- **No two-way binding:** `[(ngModel)]` → `value` + `onChange`.
- **No zone-based auto change detection:** only `setState` / store updates re-render.

---

## Chapter 19: Common Mistakes and Debugging

Each entry: **symptom → cause → how to spot it → fix → prevention.**

1. **"window is not defined" / "document is not defined" during build**
   - Cause: browser API used at module top level or during render of a component that is pre-rendered on the server.
   - Spot: the stack trace points at the module, and the error comes from `next build` or the server log.
   - Fix: move it into `useEffect`, an event handler, or a `next/dynamic(..., { ssr: false })` component.
   - Prevention: copy the project's approach. `initCornerstone` checks `typeof window`, `matchMedia` runs in effects, `StackViewer` is `ssr: false`.

2. **"You're importing a component that needs useState…" error**
   - Cause: hooks used in a file without `'use client'` that's imported from a Server Component.
   - Fix: add `'use client'` at the top.
   - Prevention: interactive files start with `'use client'`.

3. **Hydration mismatch warning**
   - Cause: server HTML differs from the first client render (e.g. rendering based on `window.innerWidth`, `Date.now()` or `Math.random()`).
   - Fix: render a neutral value first, then update it in an effect (see the `matchMedia` effect in `DicomDeskApp`).

4. **Effect runs twice in development**
   - Cause: Strict Mode (`reactStrictMode: true`). Not a bug.
   - Fix: make the effect idempotent and clean up properly (see `initCornerstone`'s memoised promise, and the `getThumbnail` cache).

5. **Stale value inside a listener or callback**
   - Cause: a closure captured an old prop/state, often because of a missing dependency.
   - Spot: ESLint `react-hooks/exhaustive-deps` warning, or "it uses the old value".
   - Fix: add the dependency, read fresh state with `useViewerStore.getState()`, or use the "latest ref" pattern (`onDropRef`).

6. **Listener / memory leak**
   - Cause: `addEventListener` without a cleanup.
   - Fix: always `return () => removeEventListener(...)`. Every hook in this project does.

7. **Infinite re-render or "Maximum update depth exceeded" with Zustand**
   - Cause: a selector that returns a **new** object or array every time, e.g. `useViewerStore((s) => ({ a: s.a, b: s.b }))` or `useViewerStore((s) => s.issues.filter(...))`.
   - Fix: select primitives separately (as this project does), use `useShallow`, or compute with `useMemo` after selecting the raw array (as `IntakeReport` does with `errorCount`).

8. **UI doesn't update after changing state**
   - Cause: mutation (`state.instances[id] = x`) keeps the same reference.
   - Fix: copy (`{ ...state.instances, [id]: x }`), as `completeIntake` does.

9. **Wrong rows after sorting or filtering**
   - Cause: `key={index}`.
   - Fix: use stable IDs (UIDs), as the project does.

10. **The viewer is recreated constantly, or flickers**
    - Cause: an unstable ref callback (a new function every render), or a conditionally rendered viewer that unmounts.
    - Fix: `useCallback(..., [])` for ref callbacks. Use overlays (like `ImportingOverlay`) instead of unmounting.

11. **A late async result overwrites a newer one**
    - Cause: two requests racing.
    - Fix: request versions (`requestVersion` in `stackViewport.ts`) or `cancelled` flags (`SeriesThumbnail`), or `AbortController`.

12. **Works in `npm run dev`, broken in `npm start`**
    - Likely causes: the **CSP** blocks a new external request, worker, font or inline thing; or minification.
    - Spot: the console shows `Refused to connect / load ... because it violates the Content Security Policy`.
    - Fix: adjust the policy in `next.config.ts` deliberately. Test with the production build. (The e2e tests assert that the CSP blocked nothing.)

13. **Dev server reload loop, or the build hangs**
    - Cause: running with Turbopack (`next dev` without `--webpack`), or removing the shim plugin from `next.config.ts`.
    - Fix: use the npm scripts, which pass `--webpack`. Keep the `NormalModuleReplacementPlugin`.

14. **Keyboard shortcut fires while typing in the search box**
    - The project prevents this with `isTypingTarget` and by ignoring keys while a `<dialog>` is open ([useViewerShortcuts.ts](../src/hooks/useViewerShortcuts.ts)). Copy that guard for any new global shortcut.

15. **`array[i]` type errors everywhere**
    - Cause: `noUncheckedIndexedAccess` in tsconfig, so `array[i]` is `T | undefined`.
    - Fix: handle `undefined` (`if (!entry) return`, `?? null`). Don't silence it with `!` unless you've proven it's safe.

16. **All unit tests fail with "reading 'config'" on Windows**
    - Cause: a lowercase drive letter in the shell path (seen in Git Bash `/f/MedLens`).
    - Fix: run `npm test` from PowerShell / CMD at `F:\MedLens`.

17. **Animations or synced state "stop" while the tab is in the background**
    - Cause: `requestAnimationFrame` is paused in hidden tabs, and many syncs here are rAF-coalesced.
    - Spot: in automated or remote testing, the store doesn't update until the tab is visible.
    - Fix: keep the page visible when testing viewer interactions.

18. **e2e tests fail after a UI text change**
    - Cause: Playwright finds elements by role + name (`getByRole('button', { name: 'Select folder' })`).
    - Fix: update [tests/e2e/helpers.ts](../tests/e2e/helpers.ts) / [viewer.spec.ts](../tests/e2e/viewer.spec.ts) together with the label.

---

## Chapter 20: Learning Roadmap

### Phase 1: React fundamentals (1–2 weeks)

- **Concepts:** components, JSX, props, `useState`, `useEffect` (+ cleanup), lists/keys, conditional rendering, events, controlled inputs, `children`.
- **Files:** [Button.tsx](../src/components/ui/Button.tsx), [ErrorBanner.tsx](../src/components/app/ErrorBanner.tsx), [StudyTable.tsx](../src/components/studies/StudyTable.tsx), [StudyListView.tsx](../src/components/studies/StudyListView.tsx), [IssueList.tsx](../src/components/intake/IssueList.tsx).
- **Exercises:** 1–5 (Chapter 21).
- **Outcome:** you can read any component in `src/components` and explain what it renders and why.
- **Self-check:** explain, without looking, why `setSort` takes a function in `StudyListView`, and why `key={row.key}` matters.

### Phase 2: Next.js fundamentals (1 week)

- **Concepts:** App Router, `layout`/`page`/`error`, Server vs Client Components, `'use client'` boundaries, `next/dynamic`, `next/font`, metadata, `next.config.ts`, dev vs prod.
- **Files:** [src/app/*](../src/app), [ViewerArea.tsx](../src/components/viewer/ViewerArea.tsx), [next.config.ts](../next.config.ts).
- **Exercises:** 10, 11.
- **Outcome:** you can add a page and explain what is server-rendered.
- **Self-check:** run `npm run build`. Explain the route table and why the viewer chunk is separate.

### Phase 3: This project's architecture (1–2 weeks)

- **Concepts:** layering (components → services → store → lib), Zustand, selectors, pure core / thin shell.
- **Files:** [viewerStore.ts](../src/store/viewerStore.ts), [DicomDeskApp.tsx](../src/components/app/DicomDeskApp.tsx), the three services, [studyList.ts](../src/lib/studyList.ts), [toolPlan.ts](../src/lib/cornerstone/toolPlan.ts).
- **Exercises:** 4, 6, 7, 8.
- **Outcome:** you know where any new piece of code should go.
- **Self-check:** draw Chapter 6's sequence diagram from memory.

### Phase 4: Data and "backend" integration (1 week)

- **Concepts:** the File API, async pipelines, `AbortController`, validation as result types. Then real HTTP: `fetch`, Route Handlers, CSP.
- **Files:** [intakeService.ts](../src/services/intakeService.ts), [runIntake.ts](../src/lib/intake/runIntake.ts), [parseDicomFile.ts](../src/lib/dicom/parseDicomFile.ts), [assessInstance.ts](../src/lib/dicom/assessInstance.ts).
- **Exercises:** 17.
- **Outcome:** you can trace a file from drop to study list, and add a same-origin API safely.
- **Self-check:** explain why cancel returns no instances, and why the first duplicate wins.

### Phase 5: Debugging and modifying features (ongoing)

- **Concepts:** React DevTools, breakpoints, `window.__dicomDesk`, reading tests, running e2e.
- **Files:** [StackViewer.tsx](../src/components/viewer/StackViewer.tsx), [viewerService.ts](../src/services/viewerService.ts), [stackViewport.ts](../src/lib/cornerstone/stackViewport.ts), [tests/e2e/viewer.spec.ts](../tests/e2e/viewer.spec.ts).
- **Exercises:** 12, 13.
- **Outcome:** you can fix a bug in the viewer without breaking the wheel/keyboard sync.
- **Self-check:** explain "Path A vs Path B" in 7.11, and why effect #2 doesn't loop.

### Phase 6: Building features independently

- **Concepts:** feature design across all layers, writing tests first, accessibility.
- **Exercises:** 14, 15, 16, 18.
- **Outcome:** you can ship a feature with unit + e2e tests, without help.
- **Self-check:** your feature passes `typecheck`, `lint`, `test` and `test:e2e` on the first try, and follows the 17.0 conventions.

### Phase 7: Advanced Next.js (📚 beyond this project)

- **Concepts:** data fetching in Server Components, caching/revalidation, Server Actions, Route Handlers, `proxy.ts`, streaming with `loading.tsx` + Suspense, auth (Auth.js), deployment (Vercel / Docker), CSP nonces.
- **Practice:** build a small separate app (e.g. a notes app with a DB), or the "About + version API" extension (Exercise 17).
- **Self-check:** explain when a page becomes dynamic instead of static.

---

## Chapter 21: Practical Exercises

Attempt each one before looking anything up. Hints only, no full solutions. After each: `npm run typecheck && npm run lint && npm test`.

### Beginner

**Exercise 1: Change a text.**
- *Objective:* change the study-list subtitle "No studies loaded yet" to "Upload a folder to begin".
- *Files:* [StudyListView.tsx](../src/components/studies/StudyListView.tsx).
- *Hints:* search the text. It's inside a ternary.
- *Expected:* new text on the empty list. Does any e2e test check the old text? Search `tests/e2e`.
- *Practises:* JSX, conditional rendering.

**Exercise 2: Add a design token.**
- *Objective:* add `--color-info` to `@theme` and use `text-info` somewhere (e.g. the "Files are read locally" line).
- *Files:* [globals.css](../src/app/globals.css), [StudyListView.tsx](../src/components/studies/StudyListView.tsx).
- *Hints:* Tailwind v4 creates the utility from the variable name.
- *Practises:* Tailwind v4 theming.

**Exercise 3: A new Button variant.**
- *Objective:* add `variant="danger"` to `Button` and use it for **Reload page** in [error.tsx](../src/app/error.tsx).
- *Files:* [Button.tsx](../src/components/ui/Button.tsx).
- *Hints:* extend the `Variant` type and the `variants` record. TypeScript will tell you if you missed one.
- *Practises:* props, union types, reusable components.

**Exercise 4: Show a total image count in the header.**
- *Objective:* in `AppHeader`, show "N images" when data is loaded.
- *Files:* [AppHeader.tsx](../src/components/app/AppHeader.tsx), [path.ts](../src/lib/path.ts) (`plural`).
- *Hints:* select `s.instanceOrder.length` (a number, not the array). Hide it on small screens with `max-sm:hidden`.
- *Practises:* Zustand selectors.

**Exercise 5: A "clear search" button.**
- *Objective:* show an ✕ inside the search input when `query` isn't empty. Clicking it clears the query.
- *Files:* [StudyListView.tsx](../src/components/studies/StudyListView.tsx).
- *Hints:* conditional rendering, `IconButton`, `lucide-react`'s `X`. Give it an accessible label.
- *Practises:* controlled components, events.

### Intermediate

**Exercise 6: A "Study ID" column.**
- *Objective:* show Study ID (`metadata.studyID`) in the study list, sortable and searchable.
- *Files:* [types/dicom.ts](../src/types/dicom.ts) (`DicomStudy`), [groupInstances.ts](../src/lib/dicom/groupInstances.ts), [studyList.ts](../src/lib/studyList.ts), [StudyTable.tsx](../src/components/studies/StudyTable.tsx), and tests in [studyList.test.ts](../tests/unit/studyList.test.ts) / [groupInstances.test.ts](../tests/unit/groupInstances.test.ts).
- *Hints:* follow the data from instance → study → row → column. `firstValue` already exists. Let TypeScript errors guide you.
- *Expected:* new column, sort arrow works, tests updated and passing.
- *Practises:* end-to-end data flow, types, testing.

**Exercise 7: Keyboard shortcut "M" to toggle the metadata panel.**
- *Files:* [shortcuts.ts](../src/lib/shortcuts.ts), [useViewerShortcuts.ts](../src/hooks/useViewerShortcuts.ts), [toolPlan.test.ts](../tests/unit/toolPlan.test.ts) (the `commandForKey` tests live there).
- *Hints:* add a `ViewerCommand` variant. The `switch` must handle it. The store already has `toggleMetadataPanel`. Show the key in the toolbar tooltip.
- *Practises:* discriminated unions, custom hooks, unit tests.

**Exercise 8: Unit-test `plural` and `parentFolder`.**
- *Objective:* create `tests/unit/path.test.ts`.
- *Hints:* copy the style of [format.test.ts](../tests/unit/format.test.ts) (`describe`, `it`, `it.each`). Think about edge cases: `0`, `1`, `1000`, `null`, `"file"` with no folder.
- *Practises:* Vitest, pure functions.

**Exercise 9: `useMediaQuery` hook.**
- *Objective:* create `src/hooks/useMediaQuery.ts` (sketch in 17.4) and use it to replace the duplicated `'(max-width: 1023px)'` checks.
- *Files:* [DicomDeskApp.tsx](../src/components/app/DicomDeskApp.tsx), [SeriesPanel.tsx](../src/components/series/SeriesPanel.tsx).
- *Hints:* careful! `DicomDeskApp` only wants the **initial** check (it closes the panel once). Don't make it re-close the panel every time the window resizes. Think about what the hook should return during server rendering.
- *Practises:* custom hooks, effects, SSR safety.

**Exercise 10: An About page.**
- *Objective:* add `/about` with its own metadata, and a link from the study-list footer.
- *Files:* new `src/app/about/page.tsx`, [StudyListView.tsx](../src/components/studies/StudyListView.tsx).
- *Hints:* `next/link`. Mind `overflow-hidden` on `<body>` (17.1). Is the About page a Server or Client Component? Why?
- *Practises:* routing, layouts, Server Components.

**Exercise 11: A custom 404.**
- *Objective:* add `src/app/not-found.tsx` matching the app's style, with a link home.
- *Hints:* look at [error.tsx](../src/app/error.tsx) for styling. Does `not-found.tsx` need `'use client'`?
- *Practises:* Next.js file conventions.

**Exercise 12: Remember the study-list sort.**
- *Objective:* persist `sort` in `localStorage` so it survives reloads.
- *Files:* [StudyListView.tsx](../src/components/studies/StudyListView.tsx).
- *Hints:* read it in an effect (not during render, or you'll get a hydration mismatch), write it when it changes, wrap access in `try/catch`, and validate what you read (`isStudySortKey`?).
- *Practises:* effects, hydration, defensive parsing.

### Advanced

**Exercise 13: Flip horizontal.**
- *Objective:* implement 17.10 end to end.
- *Hints:* the overlay's orientation letters should swap left/right when flipped. Where would you handle that, and in a pure function?
- *Practises:* the full UI → service → engine → store loop.

**Exercise 14: "Go to image" form with validation.**
- *Objective:* a small form (in the toolbar or the overlay area) where you type an image number and press Enter to jump there. Show an error for invalid input.
- *Files:* new component in `components/viewer/`, `goToImage` in [viewerService.ts](../src/services/viewerService.ts).
- *Hints:* `<form onSubmit>`, `preventDefault`, a pure `parseImageNumber(text, total)` in `lib/` with unit tests. Make sure typing digits doesn't trigger viewer shortcuts (check `isTypingTarget`).
- *Practises:* forms, controlled inputs, validation, accessibility.

**Exercise 15: Window/level presets.**
- *Objective:* a dropdown with CT presets (e.g. Lung, Soft tissue, Bone) that sets W/L.
- *Files:* [stackViewport.ts](../src/lib/cornerstone/stackViewport.ts), [viewerService.ts](../src/services/viewerService.ts), [ViewerToolbar.tsx](../src/components/viewer/ViewerToolbar.tsx).
- *Hints:* Cornerstone stores W/L as a `voiRange` (lower/upper). The controller already converts one way (`toWindowLevel`). Find the opposite utility. You may not need to update the store yourself: which event fires after `setProperties`?
- *Practises:* working with a third-party engine, event-driven sync.

**Exercise 16: Export measurements to CSV.**
- *Objective:* a button in `MeasurementsSection` that downloads all measurements as CSV.
- *Hints:* build the CSV in a pure function (test it!), create a `Blob`, then `URL.createObjectURL` + a temporary `<a download>`. Does the CSP allow `blob:` downloads? Test in `npm start`.
- *Practises:* pure functions, browser APIs, CSP awareness.

**Exercise 17: A same-origin API with loading and error states.**
- *Objective:* add `src/app/api/version/route.ts` returning `{ version }` from package.json, and show it in the About page or header with loading/error states.
- *Hints:* a Route Handler exports `GET`. In the client, follow the 17.3 layering with an `EngineState`-like union. Why does the CSP allow this request without changes?
- *Practises:* Route Handlers, `fetch`, async UI states, CSP.

**Exercise 18: An e2e test for search.**
- *Objective:* a Playwright test: upload the synthetic folder, type in search, and assert that the row count changes.
- *Files:* [tests/e2e/viewer.spec.ts](../tests/e2e/viewer.spec.ts), [helpers.ts](../tests/e2e/helpers.ts).
- *Hints:* reuse `openApp`, `chooseFiles`, `studyRow`. Use `getByRole('searchbox')` or the label "Search studies".
- *Practises:* e2e testing, accessible selectors.

---

## Chapter 22: Interview Preparation

Answers are based on the actual implementation.

### Architecture

**Q1. Describe the architecture of DICOM Desk.**
A client-side app delivered by Next.js 16 (App Router). One route renders `DicomDeskApp`. Code is layered: React components → service modules (`intakeService`, `viewerService`, `engineService`) → one Zustand store → framework-free `lib/` (DICOM parsing, intake pipeline, Cornerstone wrappers). There's no backend or database. Files are read locally, and Cornerstone3D renders them with WebGL.

**Q2. Why is there no backend?**
Privacy and simplicity. Medical files contain patient data, so they never leave the browser. A production CSP (`connect-src 'self'`) enforces it. Next.js only serves the page, assets and headers.

**Q3. How do you keep the UI and the imaging engine in sync?**
"UI asks, Cornerstone acts, store reflects." Commands go to Cornerstone through `viewerService`, and the result is read back (`tools.setPrimaryTool` returns the actual active tool, and `getViewState()` reads W/L/zoom/invert). Cornerstone events (`STACK_NEW_IMAGE`, `VOI_MODIFIED`, `CAMERA_MODIFIED`, annotation events) are coalesced per animation frame and written to the store.

**Q4. Why keep `File` objects out of the store?**
They aren't serialisable UI state, and pixel data is large. The store holds metadata and a `fileId`. The file source named in the id (`<sourceId>:<n>`) hands over the `File` when it's needed (`resolveImageIds`), and Cornerstone reads pixels on demand via `dicomfile:` image ids.

### React

**Q5. Why is `attachElement` in `StackViewer` wrapped in `useCallback`?**
It's a ref callback that creates a WebGL rendering engine. A new function each render would make React detach and re-attach it, destroying and recreating the engine. `useCallback(…, [])` keeps it stable. With React 19 it returns a cleanup function that destroys the engine on unmount.

**Q6. Give an example of an effect with cleanup and one with a cancellation flag.**
`useWindowFileDrop` adds four window listeners and removes them in cleanup. `SeriesThumbnail` sets `cancelled = true` in cleanup so a late thumbnail result doesn't call `setState` after unmount or after the file changed.

**Q7. Where do you use `memo`, and why?**
`SeriesItem` and `InstanceRow` are list rows. Combined with `useCallback`-stable handlers, rows re-render only when their own props change. That's important for import reports with thousands of rows.

**Q8. How do you avoid calling a hook conditionally?**
`useViewerShortcuts` should only run when the engine is ready, so `ViewerArea` renders a `ReadyViewer` component that calls the hook, rather than calling it inside an `if`.

### Next.js

**Q9. Which parts are Server Components and which are Client Components?**
`layout.tsx` and `page.tsx` are Server Components. `DicomDeskApp` and everything it imports are Client Components (`'use client'` boundary). `error.tsx` is a Client Component, as Next.js requires.

**Q10. How is the heavy imaging code kept out of the initial bundle?**
Cornerstone is loaded with dynamic `import()` in `initCornerstone`, and `StackViewer` with `next/dynamic(…, { ssr: false })`. The viewer chunk is fetched when a study is first opened.

**Q11. Why does the project use webpack instead of Turbopack?**
A self-spawning worker in `@cornerstonejs/tools` deadlocks Turbopack production builds and makes webpack's dev server reload forever. Webpack's `NormalModuleReplacementPlugin` swaps that module for a shim. Turbopack has no equivalent, so the scripts pass `--webpack`.

**Q12. Why are screens not separate routes?**
The data is in-memory `File` handles that vanish on reload, so a deep link like `/viewer/<uid>` couldn't be restored. A `view` field in the store switches layouts and keeps the engine alive. The trade-off is no Back-button navigation.

### Data / "API" integration

**Q13. How does importing stay fast with thousands of files?**
Only the first 128 KiB of each file is read (with a full read as fallback), and parsing stops at the Pixel Data tag. Six files are processed concurrently. Progress updates are throttled to 80 ms.

**Q14. How are duplicates handled deterministically?**
Files are parsed concurrently, but results are stored by input index and resolved in input order. The first copy of a SOP Instance UID wins. UIDs already loaded in earlier imports are also skipped.

**Q15. How is a slow image load prevented from overwriting a newer one?**
`StackViewportController.load` increments `requestVersion`. A finished load checks `isCurrent()` and returns `null` if superseded.

**Q16. How do you detect a failed image load if the promise resolves anyway?**
On Cornerstone's GPU path, a failed load fires `IMAGE_LOAD_ERROR` but still resolves `setStack`. The controller treats an image as displayed only if `cache.getImage(imageId)` exists, and otherwise tries the next one (up to 10).

### State management

**Q17. Why Zustand rather than Context or Redux?**
Small, no providers, fine-grained selector subscriptions, and usable outside React via `getState()` (needed by services and Cornerstone event handlers). It's also testable without rendering. The store is unit-tested directly.

**Q18. How do you avoid unnecessary re-renders with Zustand?**
Select the smallest value: booleans like `s.viewport.status === 'ready'`, numbers like `s.issues.length`. Never return new objects from selectors. Derive lists with `useMemo` in the component.

### Authentication

**Q19. How is authentication handled?**
It isn't implemented, and it isn't needed: there's no server-side data. If added, checks should be on the server (Server Components / Route Handlers / `proxy.ts`), not only in the client.

### Performance & security

**Q20. What performance techniques are used in the viewer?**
Web-worker WASM decoding, background prefetch of neighbouring slices, a device-sized LRU image cache, rAF-coalesced event syncing, a serial thumbnail queue with caching, and lazy registration of files with the loader.

**Q21. What does the Content Security Policy protect against here?**
Exfiltration (`connect-src 'self'` blocks requests to other origins), clickjacking (`frame-ancestors 'none'`), plugin content (`object-src 'none'`), and base/form hijacking. `'wasm-unsafe-eval'` and `worker-src blob:` are allowed for the codecs and workers. It's applied only in production.

### Technical decisions

**Q22. Why parse headers with dicom-parser when Cornerstone can parse too?**
Cornerstone 5's metadata path naturalises the whole instance, pixel data included. That's too heavy for scanning hundreds of files. A header-only parse is cheap, needs no WebGL, and runs in Node for unit tests.

**Q23. Why is `toolPlan.ts` separate from `viewportTools.ts`?**
"Pure core, thin shell." The binding rules have no Cornerstone imports, so they're unit-tested (every input bound to exactly one tool). The shell just applies them, clearing old bindings first because `setToolActive` merges.

**Q24. What are the known limitations?**
Single-frame images only. Deflated Explicit VR Little Endian is reported as unsupported. Measurements aren't persisted or exported. No touch gestures. Cornerstone's metadata cache is unbounded. Turbopack isn't supported. One stack viewport (no MPR/3D).

**Q25. How is it tested?**
153 Vitest unit tests (parsing against generated Part 10 files, charsets, grouping, sorting, orientation, formatting, tool plan, shortcuts, measurements, store, study list) and 7 Playwright tests in Edge against a production build with real mouse, wheel, keyboard and file-chooser input. Every e2e test also asserts that the CSP blocked nothing.

---

## Chapter 23: Glossary

### DICOM and imaging terms

| Term | Meaning |
| --- | --- |
| **DICOM** | Standard format and protocol for medical images and their metadata |
| **DICOM Part 10 (P10) file** | A DICOM file on disk: 128-byte preamble, `DICM`, then data elements. The app requires it |
| **Data element / tag** | One attribute, identified as `(group,element)`, e.g. `(0010,0010)` Patient Name. In code: `'x00100010'` ([tags.ts](../src/lib/dicom/tags.ts)) |
| **VR (Value Representation)** | An attribute's data type: PN (person name), DA (date), TM (time), DS (decimal string), UI (UID), ... |
| **Study** | One imaging exam/visit of a patient. Key: Study Instance UID |
| **Series** | One acquisition within a study (e.g. "Axial 1mm"). Key: Series Instance UID |
| **Instance / SOP Instance** | One image (one file here). Key: SOP Instance UID. Used as `DicomInstance.id` |
| **UID** | A globally unique, dot-separated numeric identifier, like `1.2.840.10008.1.2` |
| **Modality** | Device type: CT, MR, CR, US, ... |
| **Transfer syntax** | How the data is encoded/compressed (Explicit VR Little Endian, JPEG 2000, ...). See [transferSyntax.ts](../src/lib/dicom/transferSyntax.ts) |
| **Multi-frame** | One file with many frames. Not supported here |
| **DICOMDIR** | An index file listing other files. Skipped |
| **Pixel spacing** | Physical size of a pixel in mm. Enables mm measurements |
| **Image Position / Orientation (Patient)** | Where a slice is in 3D space, and its direction cosines. Used for slice sorting and orientation letters |
| **LPS** | DICOM patient coordinates: +x = patient Left, +y = Posterior, +z = Head |
| **Hounsfield Unit (HU)** | CT density scale: air ≈ -1000, water = 0, bone ≈ +1000 |
| **Rescale slope/intercept** | Converts stored pixel values into modality units (e.g. HU) |
| **Window / Level (W/L), VOI** | Contrast (width) and brightness (centre) mapping of pixel values to grey levels. Cornerstone calls it a VOI range |
| **ROI** | Region of interest. Here an ellipse with mean/SD/area statistics |
| **Phantom** | Synthetic test object with known values (generated by `npm run samples`) |
| **Character set (Specific Character Set)** | Text encoding declared in the file. Decoded in [charset.ts](../src/lib/dicom/charset.ts) |

### Cornerstone terms

| Term | Meaning |
| --- | --- |
| **Cornerstone3D** | JavaScript library for medical image rendering and tools |
| **Rendering engine** | Owns the WebGL context. One per mounted viewer here |
| **Viewport / stack viewport** | A drawing area showing one image at a time from a list (stack) |
| **imageId** | A string that tells the loader where an image is. Here `dicomfile:N` |
| **Image cache** | Decoded images kept in memory, LRU-evicted beyond a size limit |
| **Tool / tool group** | Interaction behaviours (zoom, length...) bound to mouse buttons for a set of viewports |
| **Annotation** | A drawn measurement stored in Cornerstone's annotation state |
| **Prefetch** | Loading neighbouring slices in the background |
| **CPU fallback / software rasteriser** | Rendering without a real GPU (slower). Shown in the engine badge |

### Web platform terms

| Term | Meaning |
| --- | --- |
| **File API / Blob** | Browser APIs to read local files (`file.slice().arrayBuffer()`) |
| **FileSystemEntry** | Drag-and-drop API for walking dropped folders (`webkitGetAsEntry`) |
| **AbortController** | Standard way to cancel async work (`controller.abort()` → `signal.aborted`) |
| **Web Worker** | Background thread for JS (used for decoding) |
| **WASM (WebAssembly)** | Compiled code that runs in the browser. Used for image codecs |
| **WebGL** | GPU graphics API in the browser |
| **requestAnimationFrame (rAF)** | Run a callback before the next repaint. Used to coalesce many events into one update per frame |
| **ResizeObserver** | Notifies when an element's size changes |
| **CSP (Content Security Policy)** | Response header that restricts what a page can load or connect to |
| **Data URL** | An image encoded inline as `data:image/png;base64,...` (thumbnails) |
| **Native `<dialog>`** | Built-in modal element with `showModal()`, ESC and focus handling |
| **Pointer capture** | Keeps receiving pointer events while dragging, even outside the element |

### React / Next.js / tooling terms

| Term | Meaning |
| --- | --- |
| **Component** | A function returning UI (JSX) |
| **JSX / TSX** | HTML-like syntax in JS/TS files |
| **Props** | Inputs to a component |
| **State** | Data that triggers a re-render when changed |
| **Hook** | A `use*` function giving components features (state, effects, refs) |
| **Effect** | Side-effect code run after render (`useEffect`), with optional cleanup |
| **Ref / ref callback** | A persistent mutable box or DOM handle, or a function React calls with the element |
| **Memoisation** | Caching a value/function/component render (`useMemo`, `useCallback`, `memo`) |
| **Custom hook** | Your own reusable `use*` function |
| **Context** | React's mechanism for passing values deep without props (not used here) |
| **Hydration** | Attaching React to server-rendered HTML in the browser |
| **Hydration mismatch** | Server HTML differs from the first client render: a warning or bug |
| **Strict Mode** | Dev-only checks, e.g. mounting twice to find missing cleanups |
| **App Router** | Next.js routing based on the `app/` folder |
| **Server / Client Component** | Runs only on the server vs is hydrated and interactive in the browser (`'use client'`) |
| **Prerender / static rendering** | HTML generated at build time |
| **SSR / CSR** | Server-side vs client-side rendering |
| **Route Handler** | `app/**/route.ts` HTTP endpoint (not used here) |
| **Server Action** | `'use server'` function callable from the client (not used here) |
| **Proxy (formerly middleware)** | Code that runs before a request is routed (not used here) |
| **`next/dynamic`** | Lazy-load a component, optionally client-only (`ssr: false`) |
| **Code splitting / chunk** | Splitting the JS bundle into separately loaded files |
| **webpack / Turbopack** | Bundlers. This project forces webpack |
| **Shim** | A replacement module swapped in at build time |
| **Zustand / store / selector / action** | State library / the state container / a function picking part of the state / a function changing it |
| **Discriminated union** | A TS union whose members share a literal field (`status`) for safe narrowing |
| **Type guard** | A function like `isPrimaryTool(x): x is PrimaryTool` that narrows a type |
| **`satisfies`** | TS operator that checks a value against a type without changing its inferred type |
| **Path alias** | `@/…` → `src/…` import shortcut |
| **Tailwind utility class** | A small single-purpose class (`flex`, `p-4`, `text-fg-muted`) |
| **Design token** | A named design value (`--color-accent`) |
| **Container query** | CSS that responds to a parent's size (`@container`, `@max-[68rem]:`) |
| **PostCSS** | CSS processing pipeline (runs Tailwind) |
| **ESLint** | Linter that finds code problems |
| **Vitest / Playwright** | Unit-test runner / real-browser e2e test framework |
| **e2e test** | End-to-end test driving the real app in a browser |

---

## Appendix: What could not be verified

- **Rendering mode of `/`:** the analysis indicates static prerendering (no request-time APIs are used), but a build was not run while writing this guide. Confirm with `npm run build` (look for `○` next to `/`).
- **e2e test results:** the 7 Playwright tests were not run while writing this guide (they need a production build and Microsoft Edge). Unit tests **were** run: 153/153 passed.
- **Cornerstone internals:** statements about Cornerstone's internal behaviour (e.g. failed GPU loads resolving instead of rejecting, `setToolActive` merging bindings, the self-spawning compute worker) come from the code comments and the README. They were not re-verified against Cornerstone's source.
- **Sample-data contents:** the `sample-data/` folder is git-ignored. Its contents are described from [scripts/generate-sample-data.ts](../scripts/generate-sample-data.ts) and the README, not inspected file by file.
- **Uncommitted work in progress (not covered):** while this guide was being written, uncommitted changes appeared in `src/components/series/SeriesPanel.tsx` (substantially rewritten: it now has `seriesCardLabel` and a `LoadingBar`), `SeriesThumbnail.tsx`, `EngineStatusBadge.tsx`, `lib/cornerstone/imageIds.ts`, `lib/cornerstone/stackViewport.ts`, `lib/dicom/format.ts`, `services/intakeService.ts` and the e2e/format tests, plus two new files: `src/lib/cornerstone/loadProgress.ts` and `src/hooks/useSeriesLoadProgress.ts`. The new hook uses **`useSyncExternalStore`**, React's hook for subscribing to a store that lives outside React (here, Cornerstone's image cache). Worth studying once that work is committed. Descriptions of `SeriesPanel` (e.g. `StudySummary`, `SeriesItem`) in Chapters 4 and 7 match the committed version and may be outdated after it.
- **Areas intentionally not explained line by line:** [scripts/generate-sample-data.ts](../scripts/generate-sample-data.ts) (phantom generation) and [tests/support/dicomWriter.ts](../tests/support/dicomWriter.ts) (test DICOM writer). They're developer tooling, not app code. Read them in Phase 5 if you're curious.

---

*Next step:* open [src/store/viewerStore.ts](../src/store/viewerStore.ts) and [src/components/app/DicomDeskApp.tsx](../src/components/app/DicomDeskApp.tsx) side by side, run `npm run dev`, upload `sample-data/synthetic`, and follow Chapter 6 with your own clicks. Then start Exercise 1. 🚀
