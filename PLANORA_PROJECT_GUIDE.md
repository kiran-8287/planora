# Planora — Project Guide

> A practical guide to the product, repository, architecture, data model, and development workflow. This describes the implementation in this repository; it is not a promise of hosted or cloud functionality.

## 1. What Planora is

Planora is a browser based 2D room and floor-plan planner. People can create measured room layouts, connect walls, add doors and windows, furnish rooms, annotate plans, organize designs by floor, and export drawings or project data.

The application has two main areas:

- **Projects home** — create or import a project, browse/search saved projects, open, duplicate, or delete one, recover unsaved work, and import designs from older Planora versions.
- **Plan editor** — draw and edit a plan on a zoomable canvas, inspect selected elements, manage floors and layers, place catalog furniture, set project options, estimate item costs, and export or download the design.

The interface uses Planora's blue, slate, and white palette. Projects are local to the browser profile and device. There are no user accounts, cloud project storage, or live multi-user editing in the current application. A project file can be downloaded and sent to another person.

Planora is a 2D planning and visualization tool. Its isometric view is a visual preview, not a 3D building model. It does not provide structural engineering, construction documentation validation, building-code checks, or exchange-rate conversion for cost estimates.

## 2. What users can do

### Create and manage projects

- Start a blank project or choose an apartment, studio, or room starter.
- Insert room presets, optionally with starter furniture. Available presets include living, kitchen, bedroom, kids, bathroom, dining, office, hallway, and other room/public-space styles defined in the planner templates.
- Search and browse projects on the home page. Cards show the project name, floor count, updated date, and a plan preview generated from saved drawing data.
- Open, duplicate, and delete saved projects. Deletion and recovery removal require confirmation.
- Import a Planora project JSON file or bring forward designs from the old browser library or local legacy layout API.
- Recover edits saved as a recovery copy after an interrupted or failed save.

### Draw and edit plans

The editor provides these canvas tools:

| Tool | Purpose | Shortcut |
| --- | --- | --- |
| Select | Select one or more objects, inspect them, or drag them | `V` |
| Pan | Move around the drawing | `H` |
| Wall | Draw a wall between points or enter precise dimensions | `W` |
| Room | Create a room outline or enter its size | `B` |
| Door | Place a door opening on a wall | `D` |
| Window | Place a window opening on a wall | `N` |
| Measure | Temporarily measure between two points | `M` |
| Dimension | Add a persistent dimension annotation | `T` |
| Text | Place an editable text note | `X` |

The editor also supports:

- Connected wall segments, wall junctions, and shared room boundaries. Room creation reuses coincident wall segments and updates the room graph; moving rooms or selected walls updates connected geometry where permitted.
- Doors, windows, and passages hosted on a wall. Door settings include hinge side and inward/outward swing. Opening height and window sill height are editable in the inspector; omitted values retain legacy defaults. Openings must fit on their host wall and cannot overlap another opening on that wall.
- Room outlines, names, movable room labels, and derived area/perimeter values.
- Furniture search, category filtering, favorites, and placement from the built-in catalog.
- Furniture selection and editing: position, size, rotation, flip, elevation/height, room assignment, cost, visibility, lock state, grouping, duplication, and stacking order.
- Placement validation checks furniture footprints and mounted-item support. The layout review reports rooms disconnected from an exterior entrance through door/passage connections and flags openings narrower than 500 mm as practical-width advisories. These checks do not trace clear paths around furniture or determine code compliance; 500 mm is not a legal minimum.
- Movable text notes, dimensions, and other selectable objects. The inspector exposes properties for the current selection.
- Multiple named floors, with add, rename, duplicate, reorder, delete, and switch actions. The active floor can be shown as a reference while editing another floor.
- Grid display, grid/object snapping, alignment guides, rulers, minimap, zoom, pan, fit-to-plan, undo/redo, and an isometric preview.
- Project units (metric or feet/inches), grid spacing, measurement precision, north angle, and currency.
- A floor- or room-filterable cost estimate and CSV schedule. Prices are stored per catalog item; changing currency changes the displayed currency code but does not convert amounts.

### Export and share

The editor can download:

- **PDF** — A4, A3, or US Letter sheets in portrait or landscape, with fit-to-page or fixed scale for plan views. Select 2D plan, furnished view, and/or isometric cutaway; each selected view gets a page for every selected floor. 2D plan pages remain vector; furnished and isometric pages are embedded image renders.
- **SVG** — one combined drawing sheet containing every selected floor and view. Plan views are vector; isometric views are embedded images.
- **PNG** — one combined raster sheet containing every selected floor and view, at 96, 144, or 300 dpi.
- **CSV** — item cost schedule with floor, room, item, quantity, currency, unit cost, subtotal, and pricing status.
- **Planora JSON** — portable editable project data (`.planora.json`).

For visual exports, the 2D plan is selected by default and matches the editor's flat canvas view, including technical furniture symbols. The furnished view matches the editor's illustrated mode, including furniture and room finishes. Room labels and dimensions can be included in both plan views. Isometric output uses the standard cutaway view and is not to scale. CSV and Planora JSON are data formats and do not contain drawing views. The Share dialog opens the export options for visual exports or downloads the editable project file; it does not publish a hosted link or synchronize edits between people.

## 3. Languages and technology

| Area | Technology | Use |
| --- | --- | --- |
| Frontend | JavaScript, JSX, React 18 | Browser application, home page, editor, dialogs, and interactive canvas |
| Planner model | TypeScript | Typed project entities, geometry, validation, and templates; Vite transpiles this code for the browser |
| Styling | CSS | Responsive layout, editor panels, controls, and visual system |
| Backend | JavaScript, Node.js, Express 5 | Local/legacy layouts API used to import older server-stored designs |
| Build and development server | Vite 8 | Frontend development, module bundling, production build, and `/api` development proxy |
| Icons | `lucide-react` | Interface icons |
| Automated checks | Node test runner, TypeScript compiler, Playwright, axe-core | Planner/export unit checks, type checking, desktop/mobile workflows, WCAG 2.1 AA scans, and a production offline smoke test |
| Project/config data | JSON | `package.json`, Vite/TypeScript/Playwright settings, and portable project files |

The repository also uses HTML for the Vite document shell and `.mjs` files for Node-based frontend tests. The frontend package is an ES module package; the backend uses CommonJS.

## 4. How the application works

### High-level architecture

```text
Browser
├── React application
│   ├── App.jsx                 Routes between projects home and the open project
│   ├── ProjectHome.jsx         Project list and home actions
│   ├── Editor.jsx              Editor shell, tools, commands, and dialogs
│   ├── PlanCanvas.jsx          Pointer and keyboard interaction on the SVG canvas
│   ├── DrawingScene.jsx        Shared plan symbols and render primitives
│   └── planner/                Model, geometry, templates, persistence, and exports
├── IndexedDB                   Current projects and recoverable drafts
├── localStorage                A few preferences, favorites, and legacy project data
└── Service worker              Production app-shell/assets cache for offline reopening

Optional local development/legacy service
└── Express API at 127.0.0.1:5050   Legacy layouts and explicit import support
```

`App.jsx` loads the local project library and recovery records, chooses between home and editor, handles project import/export routes, and presents app-level notifications. `Editor.jsx` coordinates project edits, tool selection, inspector/panels, undo/redo, settings, and export dialogs. `PlanCanvas.jsx` converts pointer positions into model coordinates and dispatches canvas edits. `DrawingScene.jsx` renders geometry and symbols for both interactive plans and generated drawings.

### Project data model

Projects have `schemaVersion: 1` and contain an ordered list of floors plus the active floor id, display units, currency, timestamps/revision, and settings. Every floor contains arrays of:

- `walls` — endpoints and thickness.
- `rooms` — polygon boundary points, name, optional color, and optional label position.
- `openings` — door, window, or passage attached to a wall by id and offset, with optional height and window sill height.
- `items` — furniture/catalog objects with position, width/depth, rotation, color, optional room association, elevation/height, cost, lock/visibility, grouping, and draw order.
- `dimensions` — endpoints and optional links to wall/item/opening geometry.
- `texts` — free text notes with position, font size, and color.

Coordinates, lengths, wall thickness, furniture sizes, and dimension geometry are stored in **millimetres**. Metric or imperial is a presentation/entry choice; it does not change stored geometry. The geometry module formats lengths and areas for display and parses dimension input.

The model validates identifiers, names, coordinate/length ranges, polygons, wall intersections, openings, and item/dimension/text fields. Room boundaries are checked for invalid/crossed geometry and overlap. Geometry utilities find wall and segment intersections, connected faces, room containment/area/perimeter, snapping points, bounds, and dimension references. The model reconciles wall networks after drawing/edit operations and assigns furniture to rooms automatically unless its room assignment was made manually.

### Editing, history, and saving

Edits flow through the planner model rather than being kept only as canvas pixels. `useWorkspace.js` stores the current project, queues updates, and maintains up to 100 undo operations. Undo and redo restore project snapshots, then the normal save flow persists them.

After an edit, the workspace waits about 450 ms before saving. It attempts a recovery snapshot first, then saves the project to IndexedDB and increments its revision. Recovery-write failure does not block the primary save; primary-save failures are surfaced through the editor status/notifications. The app attempts to save when the document becomes hidden and warns when closing with unsaved work. Revision checks detect edits from another tab and show a conflict instead of silently overwriting the newer saved project.

### Browser storage and portability

- IndexedDB database: `planora-projects`.
- Object stores: `projects` and `recoveries`.
- Project list sorting: most recently updated first.
- localStorage legacy key: `roomplanner_layouts`.
- localStorage preferences: catalog favorites (`planora.catalog.favorites`) and workspace view preferences (`planora.workspace.preferences`).
- Import size limit: 10 MB for a project file/share payload.

Projects are device/browser-local. Clearing browser data can remove them; download a `.planora.json` copy to back up or transfer work. Importing a project file creates a new local copy with a new project id, so it does not overwrite the source design. The app can normalize supported older project shapes during import.

The production service worker caches the app shell and built assets after a successful online load. It does not sync project content to a server; project data remains in IndexedDB. The app can reopen offline after its shell has been cached in a supporting browser.

## 5. Repository map

```text
.
├── backend/
│   ├── server.js                 Express legacy layout API
│   ├── server.test.js            API tests
│   └── package.json
├── frontend/
│   ├── public/sw.js              Production offline shell cache
│   ├── src/
│   │   ├── App.jsx               Application entry and project routing
│   │   ├── ProjectHome.jsx       Project browser and project dialogs
│   │   ├── Editor.jsx            Editor workspace and actions
│   │   ├── PlannerPanels.jsx     Library, layers, inspector, settings, export/share/cost dialogs
│   │   ├── PlanCanvas.jsx        Interactive drawing surface
│   │   ├── DrawingScene.jsx      Shared SVG scene and symbols
│   │   ├── PlanOverlays.jsx      Canvas-only rulers, selection, and overlays
│   │   ├── CanvasGeometry.js     Screen/model transforms and canvas math
│   │   └── planner/
│   │       ├── model.ts          Versioned types, validation, entity edits, wall/room topology
│   │       ├── geometry.ts       Geometry, measurements, room faces, snapping, formatting
│   │       ├── migration.ts      Legacy/current data normalization
│   │       ├── templates.ts      Project/room starter layouts
│   │       ├── room-furnishings.ts Room starter furniture definitions
│   │       ├── catalog.js        Furniture catalog
│   │       ├── controls.js       Tool names, shortcuts, currency helpers
│   │       ├── storage.js        IndexedDB, recovery, project/legacy import
│   │       ├── useWorkspace.js   Autosave, revision checks, recovery, undo/redo
│   │       ├── export.js         PDF/SVG/PNG/CSV/JSON creation
│   │       ├── pdf.js            PDF byte generation
│   │       ├── offline.js        Service worker registration
│   │       └── *.test.mjs        Planner and export tests
│   ├── e2e/                      Browser workflow and production offline tests
│   ├── vite.config.js            Dev server and local API proxy
│   ├── playwright.config.js      Desktop/mobile browser test configuration
│   ├── playwright.production.config.js Production preview/offline test configuration
│   ├── tsconfig.json             TypeScript checking configuration
│   └── package.json
├── scripts/start-dev.js          Detect/reuse or start local Planora services
├── .github/workflows/deploy.yml  CI checks and static frontend deployment
├── PLANORA_PROJECT_GUIDE.md      This guide
└── package.json                 Root developer commands
```

## 6. Development setup

### Requirements

- Node.js 20.19 or newer (the CI deployment workflow uses Node 24).
- npm.
- A modern browser for using the planner. Playwright's Chromium browser is needed for the browser test suite.

### Install and start

From the repository root:

```sh
npm run install:all
npm start
```

Open `http://localhost:3000`. The root start script checks for an existing Planora Vite server on port 3000 and legacy API on port 5050, reuses recognized Planora processes, and starts only missing services. It launches Vite with the force and bypass-lock flags so a prior Vite lock does not block a legitimate second start. If a port responds as an unknown service, the script stops with a port-specific error instead of killing that process.

The frontend development server proxies `/api` requests to `http://127.0.0.1:5050`. To work on the current planner without the optional legacy API, start only the frontend:

```sh
npm ci --prefix frontend
npm run dev --prefix frontend
```

The backend can also be run alone:

```sh
npm ci --prefix backend
npm start --prefix backend
```

### Commands

| Command (from repository root) | Result |
| --- | --- |
| `npm start` | Start/reuse local Vite and legacy API services |
| `npm run build` | Build the frontend for production |
| `npm test` | Run backend and frontend unit checks; frontend check includes TypeScript type checking |
| `npm run test:e2e` | Run Playwright desktop and mobile browser workflows |
| `npm run build --prefix frontend` then `npm run test:e2e:production --prefix frontend` | Run the production offline browser check |
| `npm run audit` | Run npm dependency audits for backend and frontend |
| `npm run install:all` | Install both package workspaces |

Frontend-only equivalents include `npm run dev --prefix frontend`, `npm run build --prefix frontend`, `npm test --prefix frontend`, `npm run test:e2e --prefix frontend`, and `npm run test:e2e:production --prefix frontend` (after building). Backend tests can run with `npm test --prefix backend`.

## 7. Legacy API reference

The Express service is a compatibility/import service for older server-stored layouts. Current projects are saved in browser IndexedDB, not through this API. Default bind address and port are `127.0.0.1:5050`.

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/health` | GET | Health check used by the development launcher |
| `/api/layouts` | GET | List legacy layouts from the local data directory |
| `/api/layouts` | POST | Create/update a legacy layout, with revision conflict handling |
| `/api/layouts/:id` | GET | Fetch one legacy layout |
| `/api/layouts/:id` | DELETE | Delete one legacy layout |

Layout JSON files are written under `backend/data/layouts` by default. The server validates IDs and supported project data, enforces a 10 MB body/file limit, writes atomically, serializes writes/deletes per ID, and supports conditional revisions. It restricts access to loopback by default. Configuration is available through:

- `PORT` — service port (default `5050`).
- `PLANORA_HOST` — bind host (default `127.0.0.1`). A non-loopback host requires a bearer token.
- `PLANORA_API_TOKEN` — optional bearer token for API calls; required for non-loopback binding.
- `PLANORA_ORIGINS` — comma-separated allowed origins when configuring trusted cross-origin access.

Do not expose this legacy service on a network without deliberately configuring access controls. A static GitHub Pages deployment does not run the Node API.

## 8. Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `V`, `H`, `W`, `B`, `D`, `N`, `M`, `T`, `X` | Select, pan, wall, room, door, window, measure, dimension, text tools |
| `F` | Fit drawing in view |
| `R` | Rotate selected furniture/object by 90 degrees |
| Arrow keys | Nudge selected movable objects |
| `Shift` + Arrow | Nudge by the configured grid step |
| `Ctrl`/`⌘` + `S` | Save now |
| `Ctrl`/`⌘` + `Z` | Undo |
| `Ctrl`/`⌘` + `Shift` + `Z`, or `Ctrl`/`⌘` + `Y` | Redo |
| `Ctrl`/`⌘` + `D` | Duplicate selection |
| `Escape` | Cancel current interaction or deselect |
| `?` | Open the shortcuts dialog |

Shortcuts are ignored while the user is typing in a form field or content-editable control. Some pointer interactions are also supported directly on the canvas, such as drag-to-pan with the Pan tool/spacebar and box selection in Select mode.

## 9. Checks, CI, and deployment

The repository includes:

- Node test-runner tests for the backend API, plan model/topology, canvas geometry, and PDF generation.
- TypeScript checking for the frontend model.
- Playwright browser workflows targeting desktop Chromium and a Pixel 7 viewport profile, with axe-core WCAG 2.1 AA scans.
- A production-preview smoke test that checks service-worker control and reopening a saved project offline.
- A GitHub Actions workflow that installs packages, runs tests, builds the frontend, audits dependencies, runs both browser suites, and deploys the static frontend to GitHub Pages.

Static deployment serves the compiled frontend. It does not provide account services or hosted project persistence. Browser IndexedDB remains the project's save location in a deployed site, just as it is locally.

## 10. Known operational limits

- A browser profile/device is the source of truth for its projects. Use project-file exports for backup and transfer.
- Share actions download files; they do not create a collaborative cloud document or a live share URL.
- The legacy Express API is not the current project's primary save mechanism and is not part of static hosting.
- Offline reopening depends on the browser successfully caching the production app shell/assets. It does not make remote APIs available offline.
- Imported projects are normalized into a new local copy. Very large project data above the supported 10 MB import size is rejected.
- Fixed-scale PDF output can be rejected when a floor cannot fit the selected sheet; use fit-to-page or a larger sheet.
- Furniture costs are entered by the user/catalog item and summed as estimates. Currency changes do not use exchange rates.

## 11. Further project documentation

- [README.md](README.md) — short install, feature, and check summary.
- Playwright screenshots, traces, and reports are generated under the ignored `frontend/test-results/` directory.
