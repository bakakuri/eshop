# V39 frontend repair
- Existing 39 V38 category PNGs and data.json remain unchanged.
- Selected checkout lines only are removed; combination availability checked against current cart; detail quantity no longer limited to 20.
- Original color swatches are refreshed, gallery controls occupy a separate strip, wish toggles update only the button outside the favorites page.
- Admin combination editor supports explicit option combinations, price, old price, stock and existing gallery image. Option definitions still use the existing advanced JSON field. Local demo only.
- Subcategory art prioritizes admin art, exact/descendant product images, semantic fallback, then parent/root avatar. No invented unique art for empty subcategories.
- Offline shell pre-caches all 39 category PNGs and exact script versions; visited image cache capped at 350. Unavailable offline images use a placeholder. Not a complete offline product image pack.
- CSS targeted final contracts; historical stylesheet refactoring is partial. Visual baseline candidate mode is review-only; compare screenshots before promoting a new baseline. Physical devices not tested.

- V39.1: visual group definition editing and synchronization with option JSON, retaining valid metadata and combinations. Removed 0 exact duplicate CSS rules at identical cascade scope. Smoke gallery test now uses the new first-photo reset contract.

- V39.2: removed 3 obsolete zoom rules, pre-cached 240 PNG icons (296648 bytes), added full catalog price geometry tests, visual variant editor save test and true offline category reload test. Revisit gallery test explicitly selects first thumbnail instead of assuming stored photo state.
