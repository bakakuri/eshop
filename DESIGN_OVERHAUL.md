# ShopEasy frontend design overhaul
- Shared design-system.css owns the current token and responsive component contracts; legacy phase selectors remain as compatibility styles. Legacy container sizes in styles.css are capped at desktop widths.
- Existing JSON, PNG files, routes and GBP prices are preserved. New PNG uploads larger than 1600 pixels are resized only when the encoded PNG is smaller; transparency retained. Existing original binaries have not been recompressed.
- The homepage registers batches of 50 every 1.5 seconds and mounts card DOM near the viewport. Offscreen batches reserve grid height. Other catalog routes remain unchanged.
- Keyboard focus styling, active navigation announcements, product alt text, selection states, and manual carousel pause controls.
- Responsive browser checks at 320, 390, 768, 1024, 1440 pixels; screenshots uploaded by GitHub Actions. Screenshot capture is not pixel-diff baseline certification. Actual Android, Firefox and Safari device testing still required.
- Variants remain demo selections, not independently verified inventory/price/photography. No backend changes.

- Browser QA after commit a9599b5 passed the complete existing smoke suite and new five-width responsive suite. Screenshots revealed a clipped mobile banner CTA; v3 separates controls and adds geometric checks on all four default banners. Desktop product details use two columns.
