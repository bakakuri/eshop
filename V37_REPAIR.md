# V37 frontend repair
- Variant engine: shared total/value/exact-combination stock limits, per-value price deltas, exact variant price/image overrides. Existing seed JSON untouched. Unspecified stock and imagery are not fabricated; demo-only client-side enforcement.
- Visual editor supports existing option values, stock, price differences, existing image selection, HEX. Advanced JSON remains for group editing; exact combinations can be supplied as product variants in data.
- Partial DOM updates on add-to-cart and detail option changes; existing route transitions and animation preference retained.
- V37 baseline capture: old baseline comparisons retained as review artifacts, candidate screenshots generated; must be reviewed before pinning new baseline. No visual PASS inferred from capture.
- Full browser and axe audits run on all registered routes. Physical device and manual WCAG checks remain separate.

- Follow-up: darkened remaining contrast colors from the stable-state axe report, enlarged the B2B open control, and reserved separate space for heart and banner controls. Visual candidate capture is explicit and does not permanently disable regression checks.

- Actual existing purple, black and pink headphone PNG paths are mapped for known legacy headphone product IDs. Other products use admin-provided PNG mappings, not guessed recoloring. The detail add button reflects remaining stock.
