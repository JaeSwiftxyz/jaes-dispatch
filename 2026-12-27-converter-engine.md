# Converter Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Jae's Dispatch into a full-screen detailed pixel-art conversion engine with floating working controls and delivery area.

**Architecture:** Replace only scene assets, scene drawing and presentation CSS/HTML. Preserve converter, queue and `CapsuleJourney` interfaces. Generate a wide engine plate in code and animate its machinery and capsule on Canvas; HTML supplies all controls and text.

**Tech Stack:** Existing vanilla JavaScript, Canvas 2D, CSS, Node standard-library PNG generator, Vite and Vitest.

**Spec:** `docs/superpowers/specs/2026-12-27-converter-engine-design.md`

## Global Constraints

- Keep conversion/queue/timing APIs and all existing 30 tests passing.
- Full-screen first viewport; controls float over intake and delivery areas.
- Detailed pixel art, coherent metal/brass/teal materials, no generic neon rectangles.
- Native accessible controls, reduced motion and no 390px overflow.
- No new runtime dependency or framework.
- Work in place, preserve unrelated user changes, and finish with GitHub push and live deployment as explicitly authorised.

## Review Focus

- Controls must remain readable and clickable over moving machinery; desktop and phone screenshots cover Task 3.
- The complete intake-to-output route must remain visible in both compositions; scene/layout tests cover Task 1.
- Existing conversion and queue behaviour must not regress; full suite and production conversion cover Task 3.
- Missing/failed assets must not stop capsule delivery; existing scene fallback plus Task 1 assertions cover it.
- Live deployment must retain the dedicated Dispatch asset route; server and live-browser checks cover Task 4.

---

### Task 1: Engine composition and generated pixel assets

**Files:**
- Modify: `tools/dispatch/art/palette.js`, `tools/dispatch/art/build-art.js`, `tools/dispatch/tests/art.test.js`
- Create: `tools/dispatch/assets/engine.png`, `tools/dispatch/assets/engine-operative.png`

**Interfaces:**
- `ART_LAYOUTS.desktop` and `.portrait` expose width, height, route, intake, receiver and machine geometry.
- `node tools/dispatch/art/build-art.js` exports valid low-resolution engine PNGs and existing sprites.

- [ ] **Step 1: Extend the failing art test**

Assert a landscape engine plate at least 960px wide, a coherent palette, transparent sprite areas, route endpoints in intake/receiver and desktop/portrait layouts with distinct geometry.

- [ ] **Step 2: Run the test and confirm failure**

Run: `npx vitest run --config tools/dispatch/vitest.config.js tools/dispatch/tests/art.test.js`
Expected: FAIL because engine geometry/assets do not exist.

- [ ] **Step 3: Generate detailed engine art**

Use the existing pixel primitives and palette. Build workshop depth, structural frame, intake hopper/belt, large processor, inspection windows, gears, flywheels, pistons, pressure tubing, gauges, fasteners, cable looms, worn metal, warning plates and output tray. Keep quieter contrast behind the left controls and right result area. Export the engine plate and a small operator/operative sprite if useful. No runtime dependencies.

- [ ] **Step 4: Verify the assets**

Run the art test and open the generated PNG. Expected: valid PNGs with all intended mechanical regions legible at actual scale.

- [ ] **Step 5: Commit**

```bash
git add tools/dispatch/art tools/dispatch/assets tools/dispatch/tests/art.test.js
git commit -m "feat: paint the Dispatch converter engine"
```

### Task 2: Animate the machine and preserve delivery timing

**Files:**
- Modify: `tools/dispatch/scene.js`, `tools/dispatch/tests/route.test.js`

**Interfaces:**
- Keep `createScene` and launch/ready/fail/onArrive API unchanged.
- The engine scene animates gears, belt, processor glow, capsule and delivery light independently of conversion.

- [ ] **Step 1: Add failing scene-specific tests**

Assert desktop and portrait route geometry, intake/output anchors and no dependency on rooftop-specific paths. Keep existing timing tests unchanged.

- [ ] **Step 2: Run route tests and confirm failure**

Run: `npx vitest run --config tools/dispatch/vitest.config.js tools/dispatch/tests/route.test.js`
Expected: FAIL for engine-specific geometry or imports.

- [ ] **Step 3: Implement engine scene drawing**

Draw engine plate below dynamic pipe/belt and moving machinery. Precompute gear/flywheel sprites or draw them efficiently at pixel resolution. Animate moving parts only when useful, idle lights subtly, route the capsule through processor and pressure chamber, light the receiver on arrival, and preserve missing-asset fallback and hidden-tab/reduced-motion behaviour.

- [ ] **Step 4: Verify timing and scene tests**

Run route and art tests. Expected: all pass and no duplicate arrival or early download.

- [ ] **Step 5: Commit**

```bash
git add tools/dispatch/scene.js tools/dispatch/tests/route.test.js
git commit -m "feat: animate the converter engine"
```

### Task 3: Full-screen controls and responsive presentation

**Files:**
- Modify: `tools/dispatch/index.html`, `tools/dispatch/dispatch.css`, `tools/dispatch/app.js`, `tools/dispatch/tests/build.test.js`

**Interfaces:**
- Existing DOM IDs and app queue remain compatible.
- Intake panel floats over the engine; delivered panel sits over receiver/tray; notes/footer follow below.

- [ ] **Step 1: Add failing layout assertions**

Assert full-viewport scene shell, overlay operations/delivered regions, engine-labelled intake copy, no rooftop-specific wording and below-scene notes. Keep native file/select/button IDs.

- [ ] **Step 2: Run build test and confirm failure**

Run: `npx vitest run --config tools/dispatch/vitest.config.js tools/dispatch/tests/build.test.js`
Expected: FAIL for new scene/overlay requirements.

- [ ] **Step 3: Implement full-screen layout**

Replace the tall header/boxed scene with a full-viewport composition. Float readable operations over left intake and results over right receiver. Move privacy/FAQ/footer below the fold. Stack engine and controls on portrait with the complete route visible, accessible focus states, touch-sized controls and no horizontal overflow. Update intake/status text for machine language without changing queue logic.

- [ ] **Step 4: Inspect desktop and phone**

Run the full test suite and production build. Capture desktop and 390px idle, active and delivered states. Check actual readability, route visibility, overlap and accessibility; fix the largest visual problems rather than adding features.

- [ ] **Step 5: Commit**

```bash
git add tools/dispatch/index.html tools/dispatch/dispatch.css tools/dispatch/app.js tools/dispatch/tests/build.test.js
git commit -m "feat: make Dispatch a full-screen converter engine"
```

### Task 4: Standalone repo, deployment and live verification

**Files:**
- Modify: `web` Dispatch files as above and mirrored files under `jaes-dispatch/tools/dispatch/`
- Modify: deployment config only where needed to preserve `/tools/dispatch/` and `/dispatch-assets/`.

- [ ] **Step 1: Mirror and verify the standalone repo**

Copy the changed Dispatch files and design documents into `jaes-dispatch`, keeping its standalone paths. Run its tests/build and confirm lazy engine assets remain separate.

- [ ] **Step 2: Review the visual result and run all tests**

Run both test suites where practical and the production builds. Inspect final desktop/phone screenshots and test one real conversion through the production UI.

- [ ] **Step 3: Commit and push authorised repositories**

Commit main-site changes locally and standalone changes to its `main` branch. Push the standalone public GitHub repo only; do not create an unnecessary main-site remote or PR.

- [ ] **Step 4: Deploy and verify live**

Run the existing deployment script, restore/include the dedicated Dispatch nginx route without duplicates, confirm `/dispatch-assets/` resolves with correct MIME types, and test the public URL and a live conversion. Record any remaining device/format limits honestly.
