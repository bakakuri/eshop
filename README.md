# ShopEasy • Phase 11 — expanded demo catalog (2026-12-01)

## What's new
- Added **50** illustrated demonstration products (catalog total: **62**) in eight categories.
- Added **100** optimized transparent PNG files in `assets/img/catalog/` (two per new product).
- Each new product has an individual Georgian description, sample price, SKU, sample stock, specifications, delivery/warranty placeholders, and two-photo gallery.
- The storefront feed keeps the **60/40 interest/discovery strategy** and renders **20 items at a time**. The gallery supports automatic advance, gestures, and thumbnail selection.
- Category rail appears under “რას ეძებ?”; the redundant search-under-header rail is removed.
- Common compact headings on Categories, Cart, Favorites and Profile remain unchanged.
- Images for some products are concept-art crops or alternate close-up/mirrored compositions rather than independent real-world product photographs.

**IMPORTANT:** Products, brand names, prices, stocks, reviews and technical claims are fictional demo information, not real commercial offers or verified specifications. No secure accounts, payments, stock validation, order fulfilment, supplier integration or backend exist. Do not treat this implementation as a production shop.

## Testing
`node scripts/validate.mjs`, `node --check app.js`, and `node scripts/smoke.mjs` after installing Playwright. Check at 360px and 390px mobile widths, plus actual Android Chrome/Firefox separately.

---

# ShopEasy • Phase 10 — 96 screen mobile reference implementation

## Included

- Phases 1–9 remain available: original customer, seller, and administrator views.
- Phase 10 B2B Buyer Center, screens **91–96** based on the six supplied reference screenshots.
- Six new transparent PNG composites derived from previously generated licensed-in-project art, plus all six original reference screens.
- Dedicated B2B navigation, catalog with MOQ product selection, RFQ demo creation and status updates, purchase order drafting, team approval simulation, invoices and CSV export.
- `localStorage` key `se_p10` persists B2B data in this browser only.
- No SVG graphics, no frontend framework, no real payments, no server backend.

## Run with Termux

Download the `ShopEasy_Phase10_96_Screens.zip` archive into Android Downloads, then run:

```bash
termux-setup-storage
pkg install python unzip -y
mkdir -p ~/shopeasy-v10
unzip -o ~/storage/downloads/ShopEasy_Phase10_96_Screens.zip -d ~/shopeasy-v10
cd ~/shopeasy-v10/ShopEasy_Phase_10
python -m http.server 8080
```

Open `http://localhost:8080/#/b2b-dashboard` or `http://localhost:8080/#/welcome`.

B2B is also linked from the admin demo menu.

## Routes for screens 91–96

| Ref | Route | Meaning |
|-----|-------|---------|
| 91 | `#/b2b-dashboard` | Company dashboard |
| 92 | `#/b2b-catalog` | Wholesale catalog |
| 93 | `#/b2b-rfqs` | Quote requests |
| 94 | `#/b2b-orders` | Purchase orders |
| 95 | `#/b2b-approvals` | Team approvals |
| 96 | `#/b2b-invoices` | Invoices and demo payments |

## Limitations

**Demo only.** No secure authentication, access controls, supplier integration, live price/stock, real RFQ delivery, financial processing, legal/tax-compliant invoice generation, or server/database backup. The "paid" state changes a local demo record and does **not** make a payment. Sample contact emails and company names are fictional. No actual user invitation is sent from Team approvals. Production use requires verified server-side authorization, audit logging, GDPR controls and compliant financial integrations.

Screen visuals are built from HTML/CSS and transparent PNG assets; matching was checked visually, but **pixel-perfect identity is not certified**. Chromium viewport test 390×844 is documented in `PHASE10_QA.md`. Actual Android Chrome/Firefox hardware testing is not completed.

## Documentation for earlier phases

# ShopEasy Phase 9 — 90 Screens

ShopEasy phases 1–9, all 90 reference designs and interactive local-only frontend demos.

### Run

```bash
python -m http.server 8080
```
Open http://localhost:8080/#/seller-dashboard or the main page http://localhost:8080.

### Phase 9

Screens 81–90: product editor, seller orders, order details, inventory, finances, commissions, returns, customer messages, analytics and seller store settings. PNG assets in `assets/img/phase9-81.png` through `phase9-90.png`. Original reference pictures in `references_phase9/`.

All financial metrics, order events, invoices, refunds, customer messages and settlement records are simulated. The frontend is not production-ready or authenticated. State is local browser storage only.

# ShopEasy — 10 მობილური ეკრანის ინტერაქტიული რეპლიკა

წარმოებულია მომხმარებლის მიერ მოწოდებული **10 რეფერენს-სქრინის** მიხედვით. მთავარი ეკრანების სტრუქტურა, ღია იასამნისფერი/ყვითელი ფერები, ბარათები, ველები, ქვედა ნავიგაცია, პროდუქტის ვიზუალები და ნაბიჯობრივი კალათა/მიწოდება იმიტირებულია. ყველა პროდუქტისთვის გამოყენებულია ცალკე **გამჭვირვალე PNG**.

## გაშვება

1. ZIP-ის შიგთავსი ამოარქივეთ ერთ საქაღალდეში.
2. Android Termux: `pkg install python -y && cd ShopEasy_Mobile_Replica && python -m http.server 8080`
3. ტელეფონში გახსენით: `http://localhost:8080`
4. Desktop: ამავე საქაღალდეში `python3 -m http.server 8080` და გახსენით `http://localhost:8080`.
5. პირველი ეკრანი არის `#/welcome`; ნებისმიერ ეტაპზე მუშაობს ღილაკები და ნავიგაცია.

## ფაილები

- `index.html` — აპის კონტეინერი
- `styles.css` — სრული ადაპტიური მობილური დიზაინი და ანიმაციები
- `app.js` — 10 ძირითადი გვერდი + ფავორიტები, პროფილი, შეკვეთის დადასტურების დემო, კალათა და ძებნის ლოგიკა
- `assets/img/*.png` — გამჭვირვალე პროდუქტის 3D PNG გამოსახულებები
- `assets/icons/*.png` — გამჭვირვალე PNG ინტერფეისის იკონები (საიტი არ იყენებს SVG-ს)
- `references/` — 10 თავდაპირველი სქრინი ვიზუალური შედარებისთვის; გვერდებზე არ გამოიყენება
- `manifest.webmanifest`, `sw.js` — დამატება საწყის ეკრანზე და ოფლაინ ქეშირების საფუძველი

## რა მუშაობს

ნავიგაცია, კატეგორიების არჩევა, ძებნა, ფილტრები/სორტირება, პროდუქტის დეტალები, ფერის არჩევა, სურათების თვალიერება, ფავორიტები, კალათის დამატება/გამოკლება/წაშლა, რეაქტიული თანხები, მისამართის შეცვლა, მიწოდების არჩევა, შეკვეთის დემო-დადასტურება და ფორმების ვალიდაცია. კალათა და ფავორიტები ინახება ბრაუზერის `localStorage`-ში.

## რა არის დემო / შეზღუდვები

**არ არის რეალური ონლაინ მაღაზიის ბექენდი.** პროდუქტის ასორტიმენტი და ფასები არის დემო მონაცემები; რეგისტრაცია და ავტორიზაცია არ უკავშირდება სერვერს; ბარათით გადახდა არ ხდება; შეკვეთები არ იგზავნება. სოციალური ავტორიზაციის ღილაკები საინფორმაციო დემო ღილაკებია. გამოსახულებები დამზადებულია რეფერენსების სტილში, ამიტომ **სქრინის 100%-ით პიქსელური იდენტურობა არ არის გარანტირებული**, თუმცა განლაგება და სტილისტიკა მაქსიმალურად მიბაძულია. რეალური მაღაზიისთვის საჭიროა API, ავტორიზაცია, გადახდის პროვაიდერი, უსაფრთხოების, ხარისხისა და ხელმისაწვდომობის დამატებითი ტესტირება.
