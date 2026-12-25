# Continuity verification

This iteration adds two independently selectable garment revisions. It does not regenerate the Kling character, alter the gameplay controller or broaden clothing permissions. Technical persistence checks and visual judgments are recorded separately.

## Frozen artwork and compatibility

| Garment | Archive SHA-256 | Scope |
| --- | --- | --- |
| Female side continuous sleeve V3 | `b9ea8b9729a6e9266558ef516b068566b69b8bc836cc646dfba1abdbe20ea0d4` | All 18 native run poses; other 84 poses unchanged |
| Female ivory finished collar V2 | `8ee989dc3289733593756e141f080d50a608936873962ac6cdba29d95c7dc3b0` | Localized finish in 96 poses; all ownership masks unchanged |

[Preservation](preservation.json) covers 121 selectable assets: the pinned 113-item baseline plus the earlier two batches of three and this batch of two. Old registries and permissions retain their original pins. Its 45 changed legacy garments are cumulative historical edits relative to the frozen baseline, not edits made this round. [Direct comparison against the previous branch head](previous-assets-exact.json) additionally proves that all 119 previous archives, five sources and ten registrations are byte-exact.

The 20 positive/negative preservation tests, 20 side catalog tests, real clothing/appearance cache-budget test, inventory check and five-catalog metadata check passed. Catalog metadata covers 104 unique archives with matching SHA and byte counts. The old Coral preset is retained without adding a nominal new revision.

## Complete exports

[Production acceptance](acceptance/summary.json) passed both cases: **198 native frames and 22 actual action GIFs**. Every native frame remains pixel-exact after editable save/reopen and after independent CharacterPack atlas parsing. Source identity, registration, anchors and reviewed gameplay metadata remain exact. Decoded production GIFs preserve frame order, cumulative-centisecond timing, one-shot jumps and exact left/right reflection.

The [side runtime report](side/runtime-report.json) independently checks 102 poses and the 18 changed / 84 unchanged split. The additional phase-6 and phase-12 sequences use the actual gameplay controller, covering all three female takeoff routes, rather than inventing a smoother review-only frame list. [Container/GIF inspection](side/export-container-check.json) checks the exported anchor, native identities and encoded GIF timing. [Source integrity](side/source-integrity.json) distinguishes restoration of original far-arm pixels from newly painted cloth; a coarse far-arm label is not treated as automatic proof of damage or as permission to cover anatomy.

The [ivory runtime report](neckline/runtime-report.json) checks all 96 poses against authored RGBA, baseline ownership masks and the standalone export. [Source integrity](neckline/source-integrity.json) checks protected head and hand pixels and baseline alpha. The proposed 54 additional edge pixels were rejected after source inspection; zero ownership expansion ships. The existing authored-collar V1 permission profile remains unchanged.

The separate before/after ivory review GIFs use independent clip palettes. They have matching timing and source-mirrored input, but may differ slightly in quantized RGB between directions; pixel-exact GIF reflection is asserted only for the production acceptance exports, which actually pass that check.

## Entry points and browser checks

The six core cards retain their existing routes. Only the original female wedding preset and side female daily default advance. A new runtime-rendered wedding idle thumbnail and matching card image replace the stale card presentation; the previous 54 preview records/images remain intact, with one new record bringing the index to 55. Card cropping/resizing is display-only; native output is unchanged.

The six targeted entry/session browser regressions passed on matched Playwright Chromium 156. The initial parallel run passed five; the first fixture-based entry test exceeded its unchanged five-second preparation wait during cold compilation and concurrent exports. That failed case passed in an isolated rerun without changing a timeout, assertion or app behavior. Final TypeScript and production build passed; final entry wording was confirmed in the built bundle.

[Old V2-only project proof](ui/old-v2/README.md) demonstrates that Original → Daily uses the garment already embedded in the save, keeps native60 and embedded files exact, and makes no V3 request. This was a real dev-page check on port 5196 with matching final application code; it is not presented as a production-build capture.

`npm test -- --maxWorkers=2` passed **82 files / 879 tests** in 149.08 seconds on the final application code and frozen banks. No existing timeout or correctness assertion was relaxed.

The final production side page passed actual V2 selection and V3 restoration at native41. Each downloaded PNG matches its selected compositor, and the two editions demonstrably differ. The downloaded project reopens in a fresh browser context with exact canvas/PNG and embedded artwork. The actual UI-exported CharacterPack matches all 102 native frames and opens at run41 in the independent player, with no page/HTTP errors. [Browser report](ui/side-browser-check.json).

The final original-view production page also passed: native109 with original head, then the actual soft-bob + joyful-v2 mix, downloaded PNG/project, exact fresh-context restore, all 96 frames of the UI-downloaded CharacterPack and independent player import at jump109. No page or HTTP errors occurred. [Production UI guide, scope and capture bindings](ui/README.md) records the tested combinations; it does not claim all possible hair/expression mixtures were visually accepted.

Fresh female side core projects embed both selectable sleeve editions, adding one approximately 2.3 MB archive compared with the previous one-edition entry. This iteration does not claim another loading-speed improvement or reuse the preceding performance percentages for the new asset set.

## Visual review

The [independent final review](audit/README.md) accepts the two frozen revisions for this scope. It decodes actual exported GIFs, including all side run positions, all three takeoff routes and landing84→run41, plus all 96 ivory native action poses and difficult neighboring frames.

The most visible improvement is the compact sleeve continuity at landing84→run41. The run48→49 fold-direction switch, old walk sleeve flare, native53 waist/arm patch and original head/torso pose changes remain. Ivory shoulder shading is more consistent, but dark shadows under the jaw and some original mixed neckline edges remain. Technical checks do not establish universal seam-free movement.

The preceding `d39abe3` head passed both complete GitHub CI runs ([push](https://github.com/hanxuwu/gathria-character/actions/runs/46751090633), [pull request](https://github.com/hanxuwu/gathria-character/actions/runs/46751113565)). CI for this new commit runs separately; those previous results are not attributed to this change.
