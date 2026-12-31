# Planora

Planora is a browser based 2D room planner for drawing measured floor plans, editing connected walls and openings, placing furniture, managing multiple floors, and exporting plan documents.

## Start locally

Requires Node.js 20.19 or newer.

```sh
npm run install:all
npm start
```

Open [http://localhost:3000](http://localhost:3000). The editor works without an account or a network connection after the app loads. Projects are saved in the browser's IndexedDB on that device. Clearing browser data removes local projects, so export a `.planora.json` copy for backup or transfer.

The root start command also starts the loopback legacy layout API on port 5050. Planora does not use that API for current project saves; the project library offers an explicit import action for designs stored by the older application. Keep the API on loopback unless you configure its authorization and allowed origins for a trusted environment.

You can run either package on its own:

```sh
npm ci --prefix frontend
npm run dev --prefix frontend
```

```sh
npm ci --prefix backend
npm start --prefix backend
```

## Planner features

- Create blank plans or start from apartment, studio, and room templates.
- Draw connected walls and rooms, host doors and windows on walls, and add persistent dimensions or temporary measurements.
- Search and filter the furniture catalog, place items by clicking or dragging, then edit position, size, rotation, elevation, room assignment, lock, visibility, grouping, and draw order.
- Work across named floors with duplicate, reorder, reference floor, and floor-specific undo and redo.
- Set metric or imperial display, snapping, grid spacing, north angle, precision, and project currency.
- Estimate costs by floor or room and export a CSV schedule.
- Export the 2D plan, illustrated furnished view, and optional isometric view as PDF sheets or combined SVG/PNG files; also export CSV schedules and portable project JSON.
- Continue editing offline after the app has been cached. Save conflicts and recoverable edits are surfaced in the project library.

The blue, slate, and white interface keeps the original palette. User projects, favorites, and view preferences remain local to the browser. Account login, hosted collaboration, and live shared editing are not currently provided; use the portable project file to share editable plans.

## Checks

```sh
npm test
npm run build
npm run audit
```

Run the Chromium desktop and mobile browser checks with:

```sh
npx playwright install chromium
npm run test:e2e
```

The browser checks include desktop/mobile workflows, automated WCAG 2.1 AA scans, and a production-build offline reopen smoke test. Run the production smoke test after building:

```sh
npm run build --prefix frontend
npm run test:e2e:production --prefix frontend
```

Playwright screenshots, traces, and reports are written under the ignored `frontend/test-results/` directory. The GitHub Actions workflow runs backend and planner tests, production build, dependency audits, and both browser suites before publishing the static app to GitHub Pages.

## Project layout

- `frontend/src/planner/model.ts` and related modules: versioned plan model, geometry, validation, templates, local storage, recovery, and export.
- `frontend/src/PlanCanvas.jsx` and `DrawingScene.jsx`: interactive canvas and shared SVG drawing scene used by exports.
- `frontend/src/Editor.jsx`, `PlannerPanels.jsx`, and `ProjectHome.jsx`: editing workspace, inspectors, project library, and dialogs.
- `backend/server.js`: loopback legacy layout API for importing older saved layouts.
- `PLANORA_PROJECT_GUIDE.md`: product overview, implemented features, architecture, data flow, storage, API, and development commands.
