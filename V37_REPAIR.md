# V37 frontend repair
- Variant engine: shared total/value/exact-combination stock limits, per-value price deltas, exact variant price/image overrides. Existing seed JSON untouched. Unspecified stock and imagery are not fabricated; demo-only client-side enforcement.
- Visual editor supports existing option values, stock, price differences, existing image selection, HEX. Advanced JSON remains for group editing; exact combinations can be supplied as product variants in data.
- Partial DOM updates on add-to-cart and detail option changes; existing route transitions and animation preference retained.
- V37 baseline capture: old baseline comparisons retained as review artifacts, candidate screenshots generated; must be reviewed before pinning new baseline. No visual PASS inferred from capture.
- Full browser and axe audits run on all registered routes. Physical device and manual WCAG checks remain separate.

- Follow-up: darkened remaining contrast colors from the stable-state axe report, enlarged the B2B open control, and reserved separate space for heart and banner controls. Visual candidate capture is explicit and does not permanently disable regression checks.

- Actual existing purple, black and pink headphone PNG paths are mapped for known legacy headphone product IDs. Other products use admin-provided PNG mappings, not guessed recoloring. The detail add button reflects remaining stock.

## New visual baseline
V37.2 production snapshot: `9889cb4cbdafc14e97590d80ff90d2e47b8cbead`. The old baseline reports are retained in the earlier Actions runs. The new comparison is strict by default, using fixed time and test-only carousel stabilization on both versions. Candidate mode is explicit and not a regression pass. Main storefront and management screen screenshots were reviewed; all individual visual states still require manual coverage.
