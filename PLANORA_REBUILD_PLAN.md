# Planora professional 2D planner rebuild

Audit date **14 December 2026**. Implementation update **15 December 2026**. The target is a dependable editor for drawing measured residential and small commercial floor plans, placing furniture, estimating item costs, and exporting plans that other people can read and measure.

![Concept screenshot of the Planora desktop editor in its existing blue and slate palette, with a measured apartment plan, furniture library, and properties inspector](docs/planora-editor-concept-blue.png)

[Open the full-resolution concept screenshot](docs/planora-editor-concept-blue.png). The image illustrates the visual hierarchy and the selected-object state. The dimensions printed in the image are illustrative. The geometry and export checks in this plan define measurement accuracy.

[View the implemented editor screenshot](docs/planora-editor-expected.png), captured by the desktop browser check after creating a measured 4 m × 3 m room and placing an item. The screenshot shows the actual application after the UI changes, not a mockup.

[View the phone workspace screenshot](docs/planora-mobile-expected.png), captured from the mobile Chromium viewport.

## Scope and order of work

A complete first release lets someone create a project, draw a connected floor, insert openings, furnish and measure it, switch floors, reopen the project without losing anything, and export it at a known scale. Keep the first release usable offline and make saved projects portable across browsers through a project file. Add hosted accounts and permissioned links as a separate milestone. Retain isometric viewing as a labeled presentation preview and update it to use the 2D geometry once core editing is stable.

1. **Protect projects and fix editing integrity.** Resolve the data-loss and wrong-target defects, capture legacy fixtures, document where projects are saved, and add regression coverage.
2. **Build the floor editor on one geometry model.** Implement walls, rooms, openings, dimensions, navigation, and object transforms through the same command system.
3. **Ship the redesigned workflow.** Deliver the project library, editing workspace, responsive layouts, accessible controls, costs, and export.
4. **Qualify the release.** Run the complete project scenario and compatibility matrix, verify a clean deployment, and publish accurate documentation.
5. **Extend after the 2D release.** Consider secure hosted sharing, connected-floor isometric viewing, calibrated underlays, DXF exchange, and curved walls based on the workflows users need.

### Planned feature count

The count uses user-facing capability groups. Individual tools, commands and output formats within a group share its count. Optional follow-on work has a separate milestone. These are the changes delivered in this rebuild.

| Disposition | Count |
| --- | ---: |
| Working capabilities removed | 0 |
| Existing capabilities updated | 18 |
| New capabilities added | 10 |
| Placeholder feature removed from local mode | 1 |

#### 18 existing capabilities to update

1. Saved designs and project library.
2. Manual saving, save status, and reopening previously saved designs.
3. Floor creation, naming, and switching.
4. Room creation, room presets, and furnished templates.
5. Catalog browsing, search, and favorites.
6. Furniture placement and single-item selection.
7. Single-item properties and transforms, including resize, rotate, duplicate, flip, style, and delete.
8. Undo, redo, and Clear Room.
9. Grid, snap, rulers, and measurement units.
10. Zoom, Fit, recenter, and minimap.
11. Tape measure and temporary alignment or clearance guides.
12. Bill of materials and cost estimation.
13. PNG and PDF export.
14. Layout sharing and opening existing share links as editable copies when their payload validates.
15. Project settings and workspace preferences.
16. 2D view and isometric presentation preview.
17. Keyboard shortcuts and accessible editor controls.
18. Desktop and mobile workspace layout and feedback.

#### 10 new capabilities

1. Connected wall drawing with shared junctions, thickness, and exact lengths.
2. Wall-hosted door and window openings with sizing, positioning, and swing controls.
3. Closed and irregular room geometry with computed interior area and perimeter.
4. Persistent dimension annotations tied to measured geometry.
5. An object and layer list with visibility, locking, and stacking order.
6. Multi-select and group transforms.
7. Cross-floor alignment with a reference-floor overlay and stair, column, and shaft symbols.
8. A portable project file with import, export, and legacy migration.
9. Autosave and interrupted-edit recovery.
10. SVG plan export and CSV cost export.

The one placeholder feature group retired from local mode is the seeded account/profile and mock sign-out. Real account controls belong to hosted mode. The timed intro, redundant controls, and routine success toasts are cleanup of the interface around existing features.

## Implementation status

The project now has a validated, versioned plan model in millimetres, connected wall and room geometry, openings, dimensions, furniture transforms, floor management, a shared SVG drawing scene, a responsive React editor, and a project library backed by IndexedDB. Save conflicts, recovery drafts, old-format imports, portable project JSON, vector PDF, SVG, PNG, and item-cost CSV are implemented. The API remains a loopback legacy importer and is not the current save path. The original blue and slate palette is retained.

The delivered capability count is **18 existing capability groups updated, 10 new capability groups added, and 0 working capability groups removed**. One seeded account/profile placeholder was removed because it did not provide a working account feature.

Validation on 15 December 2026: production build passed; 19 frontend model, geometry and PDF tests passed; 2 backend tests passed; strict TypeScript checking passed; dependency audits reported zero vulnerabilities; and 4 Playwright desktop/mobile browser checks passed. The browser scenario verifies a 4 m × 3 m room displays 12 m², furniture placement, save/reopen, and phone-width overflow. These automated results do not replace testing with Firefox, Safari, assistive technology, or physical devices; those checks remain on the release matrix below.

### Audit coverage

I inspected the React editor, CSS, Express routes, package locks, Vite proxy, GitHub Pages workflow, and README. I exercised the current editor in Chromium at 1512 × 960 and at a 390 × 844 touch viewport. I inspected eleven temporary screenshots spanning first load, room browsing, selection, settings, costs, sharing, isometric view, and mobile. I also exercised PNG download and browser PDF generation, normal API CRUD and stale-write rejection, and both API-backed and browser-local save/reopen using disposable projects. The clean frontend install and build passed. Print scale, Safari, real-device touch, and assistive technologies still need verification.

### Problems reproduced in the original prototype

This table records the audit findings that motivated the rebuild. The new implementation addresses these items; use the implementation status and acceptance matrix below for the current verification state. **Browser-reproduced** describes behavior observed in the original editor. **Code finding** describes a source review finding. **Missing** describes a capability that the original implementation lacked.

| Priority | Area | Current behavior and required outcome |
| --- | --- | --- |
| P0 | Wrong-target deletion | **Browser-reproduced.** Clear Room deleted furniture in other rooms on the same floor. Preview the target room and affected count, clear only the named room, and make the operation reversible. [Clear Room handler](frontend/src/App.jsx#L1219) |
| P0 | Cross-floor undo | **Browser-reproduced.** Undo after switching floors could move another floor's furniture into the active floor's data. Undo and redo must replay the original command against its original entities and floor. [History and floor switching](frontend/src/App.jsx#L1228) |
| P0 | Measurement changes the drawing | **Browser-reproduced.** Starting the tape measure on a sofa moved it 1 m while showing a 1 m reading. A pointer gesture must have exactly one owner. Measure must leave the document and undo history intact. [Measure handler](frontend/src/App.jsx#L1172) · [Furniture drag](frontend/src/App.jsx#L1353) |
| P0 | Local saves disappear from the list | **Browser-reproduced.** A failed server write saved successfully in the browser, then a successful API listing hid that draft. Make local persistence explicit and surface every saved or recovered project with its status. [Save and list](frontend/src/App.jsx#L1926) |
| P0 | File and project access | **Code finding.** Express accepts client-controlled layout IDs in filesystem paths and exposes layout operations without authentication. Restrict storage to validated project identifiers and authorize every project operation before offering a hosted mode or public tunnel. Use a revision check and a transactional commit together. [Express routes](backend/server.js#L74) · [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) · [CWE-22](https://cwe.mitre.org/data/definitions/22.html) |
| P0 | Dependency review | **Audit finding.** The backend lockfile resolves body-parser 1.20.5, within the affected range of a high-severity advisory. Review runtime and build dependencies separately, patch the affected lockfiles, and run the persistence and build suites against the resolved versions. [Backend lockfile](backend/package-lock.json#L34) · [Body-parser advisory](https://github.com/advisories/GHSA-27r3-jxmh-p828) |
| P0 | Room sizes, costs, and settings | **Browser-reproduced.** A room width reverted after switching rooms, an edited unit price reset after saving and reopening, and Cancel left a new width applied. Persist project edits at their owning entity and implement a real Apply/Cancel transaction. [Project save model](frontend/src/App.jsx#L1931) · [Settings](frontend/src/App.jsx#L3612) · [Cost inputs](frontend/src/App.jsx#L3982) |
| P1 | Walls and real floor topology | **Missing.** The 2D canvas displays separate rectangular room views. Implement a connected plan where rooms share walls, openings belong to walls, and adjacent spaces are visible together. [Room creation](frontend/src/App.jsx#L1685) · [Canvas rendering](frontend/src/App.jsx#L2933) |
| P1 | Placement and transforms | **Browser-reproduced.** Adding furniture before creating a room produced a success message while the item was hidden. Flip rotated the sofa 180°, and releasing the mouse after a resize cleared the selection. **Code finding.** Drag collision uses axis-aligned bounds while resize and numeric edits follow different rules. Unify placement, bounds, layer order, rotation, mirror, and collision policies, and keep the edited object selected after a successful transform. [Placement and transform handlers](frontend/src/App.jsx#L1254) |
| P1 | Share is incomplete | **Browser-reproduced.** A shared plan opened with no active room and hidden furniture until a room was selected. **Code finding.** The URL carries current-floor data and the dialog claims recipients can live-edit the exact design. Give users a complete project-file exchange and label hosted snapshots according to actual access. [Share handler](frontend/src/App.jsx#L1031) · [Share dialog](frontend/src/App.jsx#L4048) |
| P1 | Viewport and control layout | **Browser-reproduced.** The 390px mobile view initially opened behind the catalog drawer. After dismissing it, the Bedroom canvas extended 15px beyond the left edge and the minimap was clipped. Desktop measurement pills, the radial menu, floating room controls, minimap, property bar, and stacked toasts compete for the drawing area. [Viewport code](frontend/src/App.jsx#L1141) · [Mobile CSS](frontend/src/App.css#L3056) |
| P1 | Keyboard and control semantics | **Browser-reproduced.** Room tiles were non-focusable divs, and the documented R and arrow shortcuts did nothing in the editor. Add real controls, a keyboard-operable object list and inspector, one shortcut map, and appropriate modal focus behavior. [Room tiles](frontend/src/App.jsx#L2601) · [Shortcut handler](frontend/src/App.jsx#L1064) · [README shortcuts](README.md#L76) |
| P1 | Units and grid | **Browser-reproduced.** Changing snap to 50 cm left a 20 cm drawing grid, and switching to imperial left dimensions in metres. Derive snap, grid, rulers and all displayed dimensions from explicit unit and grid settings. [Preferences](frontend/src/App.jsx#L3761) · [Grid CSS](frontend/src/App.css#L753) |
| P1 | Costs are mislabeled | **Browser-reproduced.** An item initially appeared as $120 before a price was entered. **Code finding.** Total Project Budget sums the active floor's items. Use Unpriced for missing costs, distinguish project and floor totals, and include each item exactly once. [Cost estimator](frontend/src/App.jsx#L3840) |
| P1 | Export fidelity | **Code finding.** PNG redraws furniture with simplified cards and emojis and hard-codes a 1:50 caption. PDF relies on printing the editor. Use one drawing scene to produce faithful exports and give scale, paper, included floors, margins, and annotations explicit controls. [PNG](frontend/src/App.jsx#L1759) · [PDF print action](frontend/src/App.jsx#L1130) · [Print CSS](frontend/src/App.css#L2845) |
| P1 | Deployment behavior | **Code finding.** The hostname selects persistence, so a LAN address or tunnel uses that browser's local storage even when Express is reachable. Use explicit deployment capabilities, surface storage mode, and verify direct and subpath entry. [Storage detection](frontend/src/App.jsx#L76) · [Vite configuration](frontend/vite.config.js) |
| P2 | Prototype polish and identity | **Browser observation.** The staged startup kept the editor hidden for several seconds. The tab used the RoomSketcher name, room images appeared blank while loading, Save looked like a browser-default button, and repeated success messages covered controls. **Code finding.** The profile presents a seeded name, role, and logout action without an account flow. Show the workspace as soon as it is ready, use Planora identity throughout, provide bundled catalog previews, and show account controls only when they work. [HTML entry](frontend/index.html) · [Startup](frontend/src/App.jsx#L1012) · [Profile](frontend/src/App.jsx#L2485) |
| P2 | Maintainability and release checks | **Code finding.** The 4,276-line editor mixes document state, rendering, inputs, API calls, export and catalog data. Furniture markup is duplicated, and the deployment workflow only installs, builds, and deploys. Extract by responsibility and run domain, migration, browser, and accessibility checks before publishing. [Editor](frontend/src/App.jsx) · [Workflow](.github/workflows/deploy.yml) |

## UI specification

### Desktop workspace

| Surface | Target | Behavior |
| --- | --- | --- |
| Project bar | Planora wordmark, editable project name, save state, Share, Export | Planora returns to Projects. Rename by button or keyboard. Show Saving, Saved on this device, Offline, Recovery available, or Save failed as applicable. Keep the latest successful save recoverable after an error. |
| Drawing toolbar | Select, Wall, Room, Door, Window, Measure, and undo/redo | One active mode at a time with a visible label and keyboard shortcut. Use a tool hint for the next action and disabled reasons for actions with prerequisites. Escape cancels the current gesture or draft. |
| Left panel | Floors and rooms, then searchable Library | Give floors persistent names and clear add, duplicate, reorder, and delete actions. Room selection focuses the room inside the connected plan. Use keyboard-operable tiles with a recognizable top-down symbol, name, and size. Preserve the user's filter when switching between plan and inspector. |
| Drawing area | Large neutral field, subtle grid, crisp wall hierarchy and dimension lines | Draw exterior and interior wall thickness, cutouts, room names, and optional labels using the same layer ordering as export. Use one accent for selection, small handles, a compact snap preview, and width/distance overlays only where useful. Anchor zoom, Fit, active floor, and snap status to the viewport. |
| Right inspector | Contextual sections for project, floor, room, wall, opening, object, or multi-selection | Show editable position, dimensions, angle, layer, and style only when applicable. Use labeled numeric fields with units and attach validation to the field. Show computed area and perimeter as read-only. Multiple selected entities expose only shared editable fields. |
| Projects | Open, create blank, start from template, import file, duplicate, rename, delete, and recover | Give cards a local preview, modified time, floor count and storage status. Show useful empty, search-no-result, and failed-import states. Open a real draft or project directly after the app loads. |
| Costs | Dedicated resizable panel or workspace view | Use Project / Floor / Room filters, an Unassigned grouping where needed, a sortable table, clear Unpriced states, and a visibly scoped total. Keep labels, currency, item pricing and inline validation consistent at narrow widths. |
| Share and Export | Styled dialogs with short descriptions and explicit results | Offer Download project and Import project for local exchange. Export starts with scope, format, page preview, scale, and download. Show errors near the action and restore focus on close. |
| Feedback and help | Inline status, one compact notification for exceptional outcomes, a searchable shortcut list | Replace the toast on each click with local affordances and remove staged loading. Provide cancel and retry in the actual workflow. Real dialogs have titles, focus handling, and appropriate actions. |

### Visual and responsive rules

- Keep Planora's existing palette. Use primary blue #2563EB, hover blue #1D4ED8, blue selection #3B82F6, tinted active states #EFF6FF, cool workspace #F8FAFC, white panels #FFFFFF, divider #E2E8F0, and slate text #0F172A and #64748B. Keep the current green, amber, and red status roles. Use accessible token pairings on each surface, with permitted lightness adjustments when contrast requires them. [Current palette tokens](frontend/src/App.css#L1)
- Use #64748B for small helper labels on the #F8FAFC workspace and reserve #94A3B8 for decorative uses on that surface. Their calculated contrast ratios are 4.55:1 and 2.45:1, respectively. White text on the existing primary blue is 5.17:1. [WCAG 2.2 contrast minimum](https://www.w3.org/TR/WCAG22/#contrast-minimum)
- Use a UI sans serif such as Inter with tabular numerals for dimensions. Start with 13–14px controls and 12–13px secondary text. Start with 16px panel headings, a 4/8px spacing rhythm and restrained 6–8px radii. Validate the final sizes and color pairs with zoom and contrast tests.
- Start desktop layout with a 48–56px project bar, roughly 48px tool row, 232–256px library and 260–288px inspector. Keep both panels collapsible and allow the floor plan to reclaim the space. Use breakpoint behavior based on the actual remaining canvas width.
- At tablet widths, make the library and inspector dockable drawers and keep common drawing actions directly reachable. At phone widths, open to the canvas with a compact tool rail and one labeled bottom sheet at a time. Keep floor switching, undo/redo, Fit, and Save state reachable without digging through a generic menu.
- Fit to the usable canvas rectangle after bars, drawers and safe-area insets. Maintain a user-controlled camera when panels open, center on demand, and keep essential controls inside the viewport at 320, 390, 768, 1024 and 1440 CSS pixels.
- Use semantic buttons for tiles, named icon buttons, labeled inputs, accessible lists and dialogs, clear focus rings, and status announcements for editor outcomes. Make every drag workflow available through a click or keyboard alternative such as Select then place or through numeric editing. Target WCAG 2.2 AA, with 44px target areas for primary touch controls where practical and explicit checks for focus visibility, reflow, contrast and target spacing. [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [Dragging Movements](https://www.w3.org/TR/WCAG22/#dragging-movements) · [Target Size (Minimum)](https://www.w3.org/TR/WCAG22/#target-size-minimum)

## Feature specification

### Projects, floors, rooms and layers

- Start a blank project on one editable floor with an immediately usable drawing canvas. Offer a small starter gallery for a single room, studio and one-bedroom plan. Every template is a validated real project and can be edited, duplicated, saved, and exported.
- Give projects, floors, walls, rooms, openings, objects, labels, and dimensions stable IDs. Persist the floor name, order, geometry, and chosen defaults. Support create, rename, reorder, duplicate, delete and restore for floors. Duplicate a floor with remapped IDs and internal references. Confirm floor deletion by name and show affected counts.
- Keep an aligned coordinate origin across floors. Offer a light, locked view of the floor above or below while placing walls, stairs, or shafts. Provide measured plan symbols for stairs, columns, and fixed fixtures. Stairs show width, direction and the opening where applicable.
- Treat rooms as named floor regions derived from closed wall boundaries where possible. A rectangle room tool produces connected walls and reuses a shared edge. Manually placed room labels and clear boundaries distinguish adjacent zones. Document display rules for unlabeled or open areas and edits that split or merge a known room.
- Provide a keyboard-accessible object and layer list with select, hide, lock, reorder, and find-on-plan. Allow fixtures without a room assignment to remain visible on the floor and count them once in totals. Use one explicit room assignment for costs, with a clear Unassigned state and a manual override when an object spans rooms.

### Walls, openings and measurements

- Build straight wall segments with shared junctions, explicit endpoints and physical thickness. Support connected drawing, exact numeric lengths and angles, wall splitting, dragging junctions, orthogonal guidance, and deletion as reversible operations. Render clean L, T and crossing joins. Define reference faces for measurement at joints.
- Add rectangular rooms by drag or typed dimensions and non-rectangular rooms by connected wall segments. Validate degenerate, duplicate, disconnected or self-intersecting geometry. Compute usable interior area from inside wall faces, label gross measurements separately, and update calculations after editing geometry.
- Attach doors and windows to a host wall by offset and size. Support common door swing and hinge variants, fixed or sliding openings where supported, and typed offsets. Show actual wall gaps and door swing arcs. Prevent an opening from extending beyond a wall or overlapping another opening. For wall splits, movement and deletion, reassign dependent openings where valid or show a clear repair choice before applying the command.
- Store physical lengths as integer millimetres with documented bounds and input precision. Convert at input and display boundaries. Support mm, cm and m, plus feet and inches with a documented rounding and fraction policy. Switching the display unit repeatedly must leave world coordinates and areas invariant.
- Expose independent display-grid and snap controls. Include grid step, wall endpoints and midpoints, opening edges, guides, and angle constraints. Snap priority and threshold use screen distance consistently at each zoom. Preview the chosen snap point, allow a temporary modifier bypass, and keep grid, rulers, scale bar, overlays and exports consistent with the same model.
- Provide a non-destructive tape tool and persistent dimension annotations. The tape supports click-click and drag with an explicit readout. Persistent dimensions can follow an edge or endpoint, report when a reference is removed, and print with stable label layout. Add room area and perimeter labels and allow visibility toggles.
- Use existing floor-plan workflows as a functional reference for walls, dimensioned drawing, furniture and opening placement. [Sweet Home 3D user guide](https://www.sweethome3d.com/users-guide/)

### Furniture, editing and device input

- Make the catalog data-driven. Give every entry a stable ID, category, default footprint, size range, type and matching top-down drawing. Audit every template and item for correct footprint, symbol, units, variation, thumbnail, contrast and asset licensing. Bundle symbols and meaningful fallbacks so editing works offline.
- Support Click to place, drag from the library, and placement from the keyboard. Preview the footprint before commit. Allow floor-level placement in open areas and auto-suggest an owning room when possible. Use a coherent z-order model with fixtures above rugs and controlled bring-forward/send-back actions.
- Provide click and box selection, multi-select, group/ungroup, duplicate, delete, position nudge, rotate and mirror. Group gestures create one undo entry. Use a local coordinate transform for rotated resize handles, an explicit rotation pivot, optional aspect lock, and typed width/depth/position values that agree with pointer editing. Distinguish footprint depth from optional vertical height and elevation.
- Use one geometry validation path for adding, resizing, dragging, duplicating, rotating and typing. Use rotated outlines for representative overlap and clearance checks. Distinguish an invalid opening from an intentional furniture overlap such as a table over a rug. Block invalid structural edits and use inspectable warnings for optional furniture clearances. Keep any claimed clearance advisory tied to measured geometry.
- Use one camera transform for zoom-to-pointer, pan, pinch, in-view minimap, reset, and Fit. Keep snapping and measurement coherent after zoom, pan, viewport resize, high-DPI scaling, and choosing another floor. Use Pointer Events and pointer capture for unified mouse, pen, and touch handling. Handle gesture cancellation and leave no dangling listeners when switching tools or closing the project. [W3C Pointer Events](https://www.w3.org/TR/pointerevents3/)
- Implement a single shortcut registry with labels sourced from actual bindings. Cover Select, Wall, Room, Measure, pan, multi-select, fine/coarse nudge, duplicate, undo/redo, delete and Fit. Respect focus in fields and dialogs, provide toolbar equivalents, and use platform-appropriate modifiers.

### Undo, save, recovery and sharing

- Record successful document mutations as typed commands or transactions with their target entity and floor. Merge drag previews into one commit. Include renames, size edits, room changes, openings, materials, line items, clear, and floor actions. Selection, camera and measurement previews stay in session state. Define redo after a new edit and restore correct selection when its target is gone.
- Use IndexedDB for the local project library and recoverable autosave. Show Saving, Saved and failed states in the project bar and use the same durable index for Projects. Make export of the last valid project file available when storage fails. Detect competing edits across tabs and give users a choice to reload the latest revision or save a copy.
- Track the active project and floor in navigation, with a route that supports back/forward, reload, and a clear missing-project state. Keep export, import, and rename available from the project library, and make the last durable revision easy to identify.
- Persist a versioned, portable project document, including all floors and entity relationships, units, dimensions, prices, and document-level settings. Keep the current camera, open panes and transient tool state separate from authored content. Editing a loaded design and saving it again must preserve all supported fields.
- Migrate legacy localStorage records and Express JSON with fixtures for flat layouts, mixed room records, and multi-floor records. Reconcile legacy active-floor duplicates with a documented precedence rule. Map orphaned or unassigned objects visibly, preserve raw originals for recovery and surface skipped or ambiguous records without replacing the original. Validate before importing or writing the new version.
- For local sharing, export or import a named project file with all floors and an explicit copy/open flow. Open valid legacy share links as editable copies containing the data originally included in the link. Offer a read-only PDF for sharing drawings. For hosted sharing, use permissioned, revocable links and explicit read-only or edit rights with owner-scoped access. Enforce access in the API, derive trusted paths from validated identifiers, cap and validate inputs, and implement revision-based conditional updates with atomic storage. [RFC 9110 If-Match](https://www.rfc-editor.org/rfc/rfc9110.html#name-if-match) · [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)

### Costs, export, settings and preview

- Store unit cost and currency for each priced line. Use currency-aware minor units or exact decimals and explicit rounding. Treat an omitted price and a legitimate zero price as distinct. Calculate quantity, line subtotal, room, floor and project totals over a single inventory source. Include unpriced counts and preserve custom prices through duplicate, undo, save, import and reopen.
- Let the user pick current floor, selected floors, or the full project. Provide vector PDF with page preview, A4/Letter and a larger sheet option, landscape/portrait, title, scale, legend, and toggleable dimensions. Provide vector SVG and resolution-controlled PNG from the same drawing scene. Support fit-to-page separately from a selected drawing scale and flag when the selected sheet will crop the plan. Add CSV for costs and a versioned project JSON file.
- Render PDFs with explicit physical units, page bounds, line weights, embedded or reproducible text and predictable pagination. Use shared geometry and symbol rendering for canvas and exports. Omit editor controls and transient overlays. Verify a 2 m reference in a 1:50 document renders as 40 mm at 100% print scale.
- Add printable room labels, a scale bar, a north arrow when the user sets plan orientation, and an optional title block with project name, floor, date and sheet number. Verify these annotations remain legible at the chosen scale and never obscure an opening or dimension.
- Separate document settings such as units, dimension precision and project currency from workspace preferences such as grid visibility and interface density. Provide Save & Apply and Cancel when editing a draft. Support labels, clear limits and validation. Remove placeholder account features from local mode and tie profile and sign-out to a real authenticated session if hosting ships.
- Use a separate preview mode for isometric output. Base it on the same walls, openings, floors, and optional vertical item dimensions. Make its controls read-only until spatial input can be transformed correctly. Keep 2D immediately accessible and restore its camera on exit.

## Code and delivery plan

### Phase 0 — Capture behavior and protect data

- [x] Create fixtures for legacy flat and multi-floor plans and regression checks for room clearing, movement, costs, geometry, migration, and invalid imports.
- [x] Make room clearing target-specific and undoable, keep measurement gestures out of furniture editing, and bind edits to their owning project and floor.
- [x] Use IndexedDB for current local saves, secure the loopback legacy API, remove public-tunnel setup claims, patch audited dependencies, and verify builds and migration tests.
- [x] Add a versioned reader, validation, migration, recovery drafts, and portable project downloads. The release subpath still needs a deployed URL smoke check.

**Exit check** — The regression fixtures all pass, a recovered draft is visible, and any hosted API exposed beyond development has authorization and confined file access.

### Phase 1 — Establish the document and geometry core

- [x] Extract the typed document and geometry layer for units, joined walls, rooms, openings, dimensions, transforms, calculations, and validation.
- [x] Introduce project command history and IndexedDB persistence with revision conflict handling, while keeping camera and UI mode outside the saved document.
- [x] Use the shared SVG scene for editor rendering and vector/PDF/PNG output.
- [x] Cover connected rooms, shared walls, openings, dimensions, furniture, undo, save/reopen, and scaled PDF output with domain and browser checks.

**Exit check** — The same plan and numbers round-trip through editor state, saved data and a generated sheet. Unit tests cover joins, transforms and invalid input.

### Phase 2 — Implement the workspace and complete the design loop

- [x] Split the application into the project library, toolbar, floors/rooms, canvas, catalog, inspector, dialogs, costs, settings, and export modules.
- [x] Implement desktop and phone layouts with labeled controls, keyboard actions, and a browser-captured expected editor screenshot. Manual assistive-technology checks remain open.
- [x] Implement the catalog, validated templates, multi-selection, layer controls, snapping, persistent dimensions, costs, and project-file sharing.
- [x] Implement scaled PDF preview/output and SVG, PNG, CSV, and JSON exports; clarify that project files are portable and shared links are not hosted collaboration.

**Exit check** — A new user can complete the scripted project scenario on desktop and phone and can complete the editing essentials with a keyboard.

### Phase 3 — Verify and release

- [x] Add CI for clean lockfile installs, TypeScript checks, unit/migration and browser tests, dependency audits, and a clean production build. Gate Pages deployment on those checks.
- [ ] Run the browser/device and accessibility matrix below. Capture named evidence and open regressions with expected vs actual behavior. Treat data loss, wrong-target changes, inaccessible essential actions and untrustworthy scale as release blockers.
- [x] Update the README to match commands, local storage, supported file exchange, and deployment. Projects carry a schema version and legacy migration checks.

**Exit check** — All critical acceptance cases pass with no open data-loss, geometry, export-scale or essential-accessibility defects, and the production URL passes the first-run and reopen checks.

### Optional follow-on

- [ ] Hosted project accounts with scoped access, revision history, backups, deletion and recovery, and revocable sharing. Test production authorization and conflict handling before enabling editing by link.
- [ ] Isometric preview driven by the 2D document, reference-image importing with calibration, and DXF or other CAD interchange if the user workflow calls for it.

## Acceptance checks

Use fresh, migrated, and deliberately malformed **project fixtures**. Keep an “Oak Street Apartment” acceptance fixture with two floors, connected rooms, a shared wall, a window and door, both priced and unpriced items, and persistent dimensions. Save it at each milestone and compare the authored document and exports, including entity IDs and calculations.

| Area | Pass condition |
| --- | --- |
| First run and Projects | Get from first load to a drawable canvas without the staged loader. Create blank, open template, search, duplicate, rename, delete/restore, import valid JSON, and get an actionable error for invalid or unsupported JSON. |
| Connected geometry | Draw a 4 m × 3 m interior and verify 12 m². Add an adjacent room with one shared wall. Verify L, T and crossing joins, irregular closed rooms, wall length and thickness edits, area recalculation, and visible handling for open or invalid geometry. |
| Openings | Add, move, resize, flip a door hinge and change swing. Change or split its host wall and verify the opening remains on a valid host or asks for repair. Openings preview and print at the correct position and size. |
| Floor alignment | Compare two floors at a shared origin, position a stair opening against the reference floor, and verify reference geometry stays non-interactive and prints only when requested. |
| Furniture and layers | Add by pointer and by keyboard, drag, precisely resize a rotated object, mirror an asymmetric object, duplicate, group, reorder and lock. Verify a rug can sit below a table and saved appearance matches the editor. |
| Measurement and snapping | Draw a known 3–4–5 triangle and measure 5 m. Measure from an item without mutating it. Confirm snap, rulers and typed lengths agree at several zoom levels and after changing units. Test disabled snap and temporary override. |
| Undo, redo and data isolation | Make edits on two floors and undo/redo across floor switches. Clear one room, remove a wall with a hosted opening, and undo a floor deletion. Compare per-floor data and document references after each step. |
| Save and recovery | Edit dimensions, prices and names. Reload before and after autosave, close and open a new window, reopen migrated designs, test quota/write failure, and open the same project in two tabs. Every UI status reflects the stored revision. |
| Share and import | Export the acceptance project and open it on another origin or browser. Verify all authored data and prices make the round trip. Where hosted links exist, test recipient rights, expiry, revocation and conflict recovery. |
| Costs | Verify $0 and Unpriced behave distinctly, room subtotals reconcile, project total includes both floors once, and deletion/duplication affect costs correctly. Check a currency with a different decimal format and compare CSV and screen totals. |
| Output | Compare the same walls, openings, dimensions, styling and symbols in editor, SVG, PNG and PDF. Verify a reference length in the PDF, no unintended page clipping, title/scale labels, multiple floors, print at intended size, and useful handling when a sheet is too small. |
| View and input | Test mouse, trackpad, touch and keyboard. Include pan/zoom extremes, pointer up outside the canvas, multi-touch cancellation, portrait/landscape rotation, drawer opening, browser zoom, safe areas and high DPI. Verify Fit never clips a normal plan. |
| Accessibility | Complete core flows using keyboard alone and a screen reader. Check focus order and return, shortcuts with editable fields focused, valid control names/states, non-drag alternatives, feedback announcements, reduced motion, contrast, and responsive panel content at 200% browser zoom. |
| Performance | On a documented mid-range device, test first editable view, a representative 500-object plan, multi-floor switching, save/reopen, and large exports. Start with targets of first editable view within 2 s on a warm local load and a committed drag response within 100 ms at the 95th percentile. Measure on the actual target devices and record any exceptions against their causes. |
| Deployment | Verify Chromium, Firefox and Safari desktop; iOS Safari and Android Chrome on physical devices; 320/390px phones, tablet portrait and landscape, and desktop. Check the production GitHub Pages subpath, direct reloads, offline reopen, bundled asset fallbacks, and an upgrade over existing data. |

## Concept generation brief

Generated with the built-in ImageGen tool. The initial composition brief, passage correction, and final palette edit are recorded below. The blue and slate palette in the final edit is the design direction.

    Use case: ui-mockup
    Asset type: One high-fidelity landscape desktop screenshot concept for a professional web-based 2D floor-plan editor called Planora. Render the application edge to edge in a wide 16:10 view with screenshot-sharp UI typography, no browser frame, laptop, perspective, or surroundings.
    Design: Calm architectural drawing workspace. Warm off-white canvas and white panels, graphite text, fine warm-gray dividers, restrained deep evergreen #205A46 selection and primary button, occasional muted sage fills. Modern compact sans-serif typography with tabular numeric fields. Use a flat professional interface, 8px corner radii, fine simple line icons, softly ruled canvas, and ample usable drawing area.
    Layout: A slim full-width project bar reads "Planora", "Oak Street Apartment", and "Saved" on the left, with "Share" and a dark green "Export" button on the right. Below, a slim drawing toolbar contains "Select", "Wall", "Room", "Door", "Window", "Measure", evenly spaced, followed by subtle undo and redo icons. Select is active. Under the bars, three columns: a 235px sidebar, large central canvas, and a 260px right properties panel. The sidebar contains a "Floors" section with "Ground floor", then a "Library" section, a "Search furniture" input, and six compact two-column tiles with consistent top-down line drawings of furniture. Use the labels "Sofa", "Armchair", "Dining table", "Bed", "Cabinet", and "Plant". Use furniture plan symbols as the tile graphics.
    Canvas: A clear, large, accurate-looking top-down apartment plan fills most of the central drawing space. Rectangular footprint 8.40 m wide by 6.20 m deep, coherent interior partitions, living and dining area with compact kitchen on the left, bedroom in the upper right and bath in the lower right reached from a short entry hall. Show real door openings with swing arcs, window breaks in exterior walls, clean perpendicular wall intersections, thin grayscale joinery and fixture outlines, and readable room names "Living / Dining", "Bedroom", and "Bath". Show one exterior width dimension "8.40 m" and one vertical depth dimension "6.20 m" with extension lines. Interior furniture is restrained: one straight sofa, coffee table, rectangular dining table with chairs, kitchen cabinetry, one bed and two nightstands, shower and vanity. Select only the living room sofa with one thin green rectangular selection outline and small square handles. A few subdued top and left ruler marks frame the plan. At the canvas bottom right include a small compact zoom control with minus, "100%", plus, and "Fit".
    Inspector: A quiet right panel titled "Properties" with selected item heading "Sofa", a "Transform" group with clearly aligned editable fields "X", "Y", "Width", "Depth", "Rotation", and a "Style" group with gray-green color swatch. Use "2.20 m" for Width, "0.90 m" for Depth, and "0°" for Rotation. A slim status strip below the canvas shows "Ground floor" and "Snap on".
    Constraints: Show a believable shippable product screen with legible labels, aligned form controls, a small sidebar relative to drawing area, and a real 2D plan. Use only functional labels from the brief. Avoid marketing copy, badges, photographic tiles, branding beyond Planora, gradients, glowing effects, floating emoji, exaggerated rounded cards, extra panels, and any isometric or 3D scene.

The final pass refined the opening between the hall and the living area.

    Edit this Planora concept screenshot with one small architectural correction. The target is the short vertical wall separating the lower entry hall from the Living / Dining area. Create a single clear cased opening in that wall so someone entering the front door can walk left into Living / Dining. Center the opening in the lower portion of that short vertical wall, just above the bottom exterior wall and below the jog where the wall steps right. Remove only that short segment, cap the two wall ends with clean jambs, and show open neutral floor through the gap. A cased opening has no leaf or swing arc. Keep the entire surrounding screenshot intact, including the exact original UI copy, layout, colors, rulers, dimensions, positions of every existing door, furniture placement, selection handles, inspector, cropping and wide aspect ratio. Keep the charcoal wall weight and precise pen linework so the new opening fits naturally.

The palette pass applied the current Planora colors to the same layout.

    Recolor the supplied Planora desktop UI screenshot only, matching the existing Planora user interface identity. Preserve the exact wide crop, every element position and size, every label and number, the connected floor plan including the open passage from the hall to Living / Dining, drawings, rulers, selected sofa outline geometry, furniture library, and inspector. Replace the evergreen branding and action accents with Planora's existing blue #2563EB: the Planora wordmark, Export button, selected Select icon and text, and Snap on text. Use #3B82F6 for the sofa selection outline and its handles. Replace the pale sage active Select and Ground floor row fills with #EFF6FF and their text/icons with blue #2563EB or dark slate as appropriate. Keep white #FFFFFF panels and toolbar, use cool slate-white #F8FAFC on the lightly gridded workspace in place of warm ivory, #E2E8F0 for subtle dividers, #0F172A for strong text and #64748B for secondary text. Change the inspector's example swatch to pale blue #BFDBFE with the exact field text "#BFDBFE". Preserve dark slate architectural linework and strong contrast. This is a precise palette edit, with no changes to interface layout, no added elements, and no extra text.
