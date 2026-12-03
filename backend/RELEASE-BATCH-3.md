# Storefront improvements (batch 3)

Deploy after hosted migrations 037 and 038. They add founder operational history and private saved search data, without modifying existing listings, inventory, customer accounts or orders. The existing managed shopper carousel is reused on the storefront home and categories pages.

- Seller-authored return and warranty terms are optional, not templates or legal assurances. The listing preview is private; only a saved, valid draft can be published. Bulk saves cover up to 25 simple listings, verify expected values and reserved stock, and are atomic. Per-variant entries remain in their normal editor.
- Explicit variant gallery assignments override the base gallery only when applicable. Shared product links preserve valid selections but never create a cart entry.
- Today queues flag operational orders with no progress for 72 hours. History covers newly recorded founder/catalog manager edits; only banner text with a still-current revision can be restored.
- Saved search alerts are opt-in, in-site, based on newly published matches for the supported catalog criteria. The analytics report aggregates signed-in storefront usage based on controlled product topics, not raw queries or identities.
- SEO documents are publicly crawlable only on the canonical production hostname. Source storefront routes, protected data and preview domains retain their existing restrictions; indexing is determined by the search engine.
