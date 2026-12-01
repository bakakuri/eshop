# CSS consolidation and QA

- Merged nine stylesheet files into styles.css in exactly the previous cascade order.
- Removed 242 unreachable selector/rule entries for retired premium/atelier views and simulated status bar. Retained mixed live selectors, responsive rules, and fallback declarations. Removed four unused legacy view functions.
- Before: 325605 source characters; after: 302055 characters (including source-section comments).
- Visual regression baseline: b4085fc51496026bd48d8eda208ae04be4bd7781. All registered routes discovered from the runtime, at 390 and 1440 CSS pixels. Exact pixel counts and perceptual pixel differences are reported separately.
- Automated accessibility: axe-core WCAG 2.0, 2.1, 2.2 A/AA tags on all registered route default states; violations and manual-review items included in per-route JSON. This is not a full WCAG certification. Keyboard-only, screen-reader, zoom and interactive states require manual verification.
- Chromium and WebKit mobile emulation; Firefox touch-enabled narrow viewport. Physical Android Chrome/Firefox and real iOS Safari are not accessible in CI. Safari does not run on Android.
- The image workflow compresses PNG and JPEG only when smaller and verifies decoded RGBA pixels, dimensions, frames, ICC profile, EXIF, gamma and sRGB before replacing each file. Original JSON and image paths are preserved.
