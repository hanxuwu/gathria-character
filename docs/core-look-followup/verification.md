# Follow-up verification

This record separates successful technical checks from the scoped visual review. It extends the previous six-look release; it does not mark every historical garment as art-final.

## Code and preservation

- `npm test -- --maxWorkers=2`: **82 files, 878 tests passed**, 144.87 seconds, including the new bounded-inflate and explicit collar-coverage tests.
- `tests/e2e/core-look-entry.spec.ts`: **3 passed** with Playwright Chromium 156.0.8078.4. Exact entry selection, retained edits, cancel/import race and conflicting/missing routes remain checked.
- `tests/e2e/core-look-side-entry.spec.ts`: **3 passed** with the same matched browser. The female core bank opens correctly, old tailored edits and male/female sessions stay independent, and unknown collections retain their fallback behavior.
- Final `npm run build` passed TypeScript project checks and the production Vite build. The final frozen garment banks were present before building.
- All 19 preservation-guard positive/negative tests passed during implementation. The old 113-item baseline and old three-addition registry remain pinned separately from this batch.
- The complete [preservation guard](preservation.json) passed: 119 selectable assets (113 frozen baseline + three previous additions + three new additions), all native identities/bindings/frame orders retained; five source files, ten registrations and old permission files remain byte-exact. The report's 45 changed legacy garments are cumulative historical refits relative to the old frozen baseline, not 45 changes in this round.
- Five original/dual wardrobe catalogs passed archive SHA/size checks: 103 unique archives, no stale fields. Old source-cloth profile generation also passed `--check`.
- Current inventory `--check` passed. The paired-polish catalog check also passed its 22 existing garment / 2,234 native-frame coverage checks without modifying those archives or historical audits.
- Existing wardrobe defaults and 52 old outfit preview records/images remain intact. Two additional previews bring the catalog to 54; their actual native idle artwork equals the respective old standing poses because this repair changes jump poses only.

The preview index test initially exceeded its existing five-second timeout under simultaneous authoring/export work; its isolated rerun passed without changing the timeout. The subsequent complete 878-test run above also passed. No old timing or correctness assertion was relaxed.

## Original female garments

Both 96-frame garments passed the real importer/compositor, all-frame project save/reopen and independent CharacterPack atlas checks. Exactly nine poses change per bank. [Runtime evidence](neckline/runtime-report.json) and [source integrity](neckline/source-integrity.json) retain the original head outside explicit old-cloth/new-collar coverage, original hand regions and source alpha.

The actual soft-bob + joyful-v2 combination also passed project round trip and independent export. Adding an unselected collar bank to an old selected outfit produced the exact same complete export ZIP bytes. New metadata describes authored collar coverage; old export metadata remains unchanged.

The final production browser check also passed for both new core entries on Chromium156.0.8078.4: original head and soft-bob + joyful-v2 at native90; actual project/PNG downloads; fresh-context reopen; actual UI CharacterPack downloads with all96 atlas frames checked per outfit; unchanged gameplay/anchors; independent player import at native90. There were no page or HTTP errors. [Browser report and screenshots](ui/original-browser-readme.md).

[Production exporter acceptance](acceptance/summary.json) additionally checks source-bound gameplay actions, anchors, one-shot jump/run-jump-run, every decoded GIF frame and exact left/right reflection. The 24 original-view GIFs cover idle, walk, run, jump, celebrate and run-jump-run in both directions. They use actual production exporters; the Node audit does not claim to be browser interaction.

## Side garment and production page

The final `bbd3f4ef…` side bank passed all 102 native frames, 50 changed / 52 exact, project round trip, independent atlas parsing and the unchanged femaleV6 gameplay profile. Added to the two original-view looks, the final acceptance contains **294 native frames and 34 actual GIFs**. All before/after fitting previews also match actual runtime pixels; 29 lowered-arm poses have an extra far-arm, head/hand, lower-garment and shoe protection report.

The [actual production side UI check](ui/side-browser-check.json) opened the new core entry, inspected native60, downloaded the project and native PNG, then reopened the download in a fresh browser context. Selection, recognized collection, canvas and downloaded PNG remained exact. The actual UI-downloaded embedded garment SHA matches the final bank. [Workbench screenshot](ui/female-side-day-native60-workbench.png).

The initial side evidence helper incorrectly assumed jump position5 was native60; the actual reviewed profile maps it to63. The helper now resolves the position from the source-bound profile and asserts native60 explicitly. No application or motion data changed to satisfy the helper.

## Loading

The isolated ZIP-decoder change is commit `d2aa95a62ddbbf3b02280ebb3db0e623d3780c55`. Its [loading report](loading/README.md) contains six cold-page comparisons, 17 actual archives/75 independently decoded entries, source hashes and code fingerprints. The first ready canvas is exact for each before/after pair. The local 21–48% reduction is a single paired sample per look, not a universal latency guarantee.

## Visual limits

The new neckline covers the previous broad gray rim with intentionally authored clothing. Remaining shoulder-strap gray edges and thin native109/111 edges are documented in the [art review](neckline/README.md). The side garment improves jump sleeves but retains the wider old running sleeve at the native84→41 return and the old native53 waist/arm patch. Source-frame pose differences and blur remain. Technical pixel equality proves faithful persistence/export, not natural movement or perfect seams.
