# Planora

**Plan your room before you move the furniture.**

Planora is a browser-based room planner for drawing measured floor plans, trying furniture layouts, and comparing a flat plan with furnished and isometric views. Build a room from scratch or start from a template; dimensions and room areas update as the plan changes.

**[Open the live demo](https://planora2d.vercel.app/)** · **[Watch the launch video](./marketing/assets/launch-video.mp4)**

![Planora's landing page with an interactive furnished apartment preview](./marketing/screenshots/01-home-hero.png)

## Product tour

### Choose a starting point

Start with a blank canvas, a complete apartment, or a single-room template. Apartment layouts include alternate styles, room sizes, and a preview before you create the project.

![Template browser showing apartment and room layouts](./marketing/screenshots/02-templates.png)

### Keep projects on hand

Saved plans appear in the project library with a floor-plan thumbnail, floor count, and total area. Open a plan to continue editing or duplicate it to explore another layout.

![Project library with saved floor plans](./marketing/screenshots/08-project-library.png)

### Draw and furnish in one workspace

The editor brings the plan, furniture library, floor list, drawing tools, and room properties together. The sample apartment below is in **Furnished** mode, with room finishes and illustrated furniture.

![Furnished room-planning workspace with its furniture library and properties panel](./marketing/screenshots/04-editor-furnished.png)

Switch views without changing the plan:

- **2D plan** shows measured walls, openings, labels, and technical furniture symbols.
- **Furnished** shows room finishes and illustrated furniture.
- **Isometric** gives a three-dimensional cutaway for reviewing the layout.

![2D plan with measurements and technical furniture symbols](./marketing/screenshots/05-editor-2d-plan.png)

![Isometric room view with cutaway and camera controls](./marketing/screenshots/06-editor-isometric.png)

### Estimate and export

Add item prices to see a project total, filter costs by floor or room, and export a schedule. Visual exports can include the 2D plan, Furnished view, and Isometric view. PDF creates a sheet for each selected view; SVG and PNG combine them.

![Room-filtered cost estimate with example item prices](./marketing/screenshots/09-cost-estimate.png)

![Export options with all three drawing views selected](./marketing/screenshots/07-export-options.png)

CSV exports the cost schedule. Planora JSON keeps an editable project copy.

### See how the plan comes together

The landing page's interactive walkthrough demonstrates measured drawing, openings, furniture placement, and sharing.

![Interactive how-it-works walkthrough](./marketing/screenshots/03-how-it-works.png)

## Run Planora locally

### Requirements

- Node.js 20.19 or newer
- npm

### Clone and install

```sh
git clone https://github.com/kiran-8287/planora.git
cd planora
npm ci --prefix backend
npm ci --prefix frontend
npm start
```

Open [http://localhost:3000](http://localhost:3000). The root start command runs the Vite development server and a loopback legacy layout API on port 5050. To start only the frontend, run:

```sh
npm run dev --prefix frontend
```

Current projects are stored in the browser's IndexedDB on that device; the backend is not used for normal project saves. The service worker caches the app after its first online load so it can be reopened offline. Export a `.planora.json` file to back up or move a project. Planora does not currently provide accounts, hosted storage, or live collaboration.

The API on port 5050 supports importing layouts from the older application. Keep it on loopback unless you configure authorization and allowed origins for a trusted environment.

## Deploy to Vercel

The repository includes a root-level `vercel.json` for Vercel Services. It deploys the Vite frontend as the public `frontend` service at `/`. The Express legacy API stays local and is not exposed on Vercel. No service binding is needed because the deployed frontend does not call another deployed service. Current projects continue to save in the browser's IndexedDB on each device.

### Deploy from the Vercel dashboard

1. Push this repository to GitHub, GitLab, or Bitbucket.
2. In Vercel, choose **Add New → Project**, import the repository, and keep **Root Directory** set to `./`.
3. Choose **Import multi-service project**. Vercel reads the root `vercel.json`; it defines one service named `frontend`, built from `frontend/` and routed publicly at `/`.
4. Choose **Deploy**. No environment variables are required. Later pushes to the connected production branch deploy automatically; other branches get preview deployments.

### Deploy with the Vercel CLI

From the repository root, run:

```sh
npx vercel
npx vercel --prod
```

The first command links the project and creates a preview deployment. The second publishes the production deployment.

### Project data and the legacy API

Saved projects remain local to the browser and device. Use **Planora JSON** export/import to move a project between devices. The old `/api/layouts` server import endpoint is intentionally not routed on Vercel. Its current implementation writes JSON files to local disk, so it needs persistent storage and an authentication design before it can be deployed as a public API.

## Checks

Run backend and frontend tests, including the frontend typecheck:

```sh
npm test
```

Build the production frontend and audit dependencies:

```sh
npm run build
npm run audit
```

Run the desktop and mobile browser tests with Chromium installed:

```sh
npx playwright install chromium
npm run test:e2e
```

Run the production offline smoke test after building:

```sh
npm run build --prefix frontend
npm run test:e2e:production --prefix frontend
```

GitHub Actions runs the checks and deploys `frontend/dist` to GitHub Pages.

## Project layout

- `frontend/src/` — React interface, drawing canvas, furniture illustrations, and isometric view.
- `frontend/src/planner/` — plan model, geometry, validation, templates, local storage, and exports.
- `frontend/e2e/` — desktop/mobile browser tests and offline smoke tests.
- `backend/server.js` — loopback legacy layout API.
- `scripts/start-dev.js` — starts the local frontend and legacy API.
- `marketing/screenshots/` — README product-tour screenshots.
- [PLANORA_PROJECT_GUIDE.md](./PLANORA_PROJECT_GUIDE.md) — architecture, data flow, storage, API, and feature details.
