# Core-look entry review

The existing library and workbench expose six source-specific starting looks. The full historical collection remains linked separately, and the male landing study is labeled as an independent candidate.

The final static production build at `http://127.0.0.1:5181` passed all six entry checks in separate clean browser contexts. Each exact clothing selection loaded successfully, with **no HTTP error responses or uncaught page errors**. All six gallery images decoded; the 390 px mobile page had no horizontal overflow.

- [Library, desktop](library-core-looks-desktop.png)
- [Library, 390 px mobile](library-core-looks-mobile.png)
- [Workbench collection](workbench-core-looks-desktop.png)
- [Actual selections, URLs and browser results](browser-check.json)

| Entry                   | Actual clothing / collection                                           | Production screenshot                                                                             |
| ----------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Male original daily     | `teal-camp-shirt-v5`, `ochre-chinos-v1`                                | [Workbench](male-original-day-workbench.png) · [Canvas](male-original-day-canvas.png)             |
| Male original wedding   | `navy-core-cuff-v1`, `navy-suit-trousers-v1`, `brown-shoes`            | [Workbench](male-original-wedding-workbench.png) · [Canvas](male-original-wedding-canvas.png)     |
| Female original daily   | `coral-daydress-v9`                                                    | [Workbench](female-original-day-workbench.png) · [Canvas](female-original-day-canvas.png)         |
| Female original wedding | `ivory-wedding-dress-v10`                                              | [Workbench](female-original-wedding-workbench.png) · [Canvas](female-original-wedding-canvas.png) |
| Male side daily         | `core-daily`: `core-side-male-shirt-v1`, `side-male-stone-trousers-v1` | [Workbench](male-side-day-workbench.png) · [Canvas](male-side-day-canvas.png)                     |
| Female side daily       | `tailored`: `side-female-cream-blouse-v1`, `side-female-rose-skirt-v1` | [Workbench](female-side-day-workbench.png) · [Canvas](female-side-day-canvas.png)                 |

Gallery thumbnails reuse the six published frame-0 standing previews. The artwork change guards show that these standing frames are unchanged by the selected sleeve and waist revisions; the female side entry uses the same earlier tailored bank. These standing previews do not imply approval of every animation frame.

An entry link selects its exact preset during initial loading. Workbench links open another tab so unsaved edits and imported projects remain in the current tab. The consumed `look` parameter is removed rather than being shown as the identity of subsequent edits.

The male side revision has a separate `core-daily` session; earlier `tailored` clothing remains accessible and retains its edits. The female candidate sleeve revision is not an available clothing group. Regression coverage checks the male revision and safe fallback to the retained female tailored project.

Automated coverage includes 13 route-validation cases, exact initial selection, retained edits after tool changes and new-tab navigation, cancellation followed by project import, unavailable presets, and existing recommendation behavior. The actual wardrobe CharacterPack download now includes its source-bound single-jump and recovery routes when a reviewed profile exists; imported sources without a reviewed profile keep their original clips. A real download test checks every composited native frame as well as the motion metadata. These are technical checks; visual acceptance of clothing and motion is tracked separately.

To repeat this static UI review, build the project, run its preview server on port 5181, then run `node scripts/core-look-ui-review.mjs`. `CORE_UI_ORIGIN` and `CHROMIUM_PATH` may override the server origin and browser executable. The script captures pages and validates selections; it does not regenerate art or repeat full pack exports.
