# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**A3M Print**: an Arabic-first (RTL, with English and French) online print shop for Algeria. Customers pick products (t-shirts, hoodies, caps, mugs, stamps…), design them in a canvas designer with a 3D preview, then check out. Prices are in DZD by default. It's a static site: plain HTML/CSS/JS, no bundler, no `package.json`, no tests, no linter.

## Running it

Pages use ES modules and `fetch()` JSON, so they won't work from `file://`. Serve the folder root with the dependency-free dev server (Python isn't installed on the owner's machine):

```bash
node tools/dev-server.js        # http://localhost:8000 (also .claude/launch.json "a3m")
```

It applies the `hosting.headers` from `firebase.json` (CSP etc., minus HSTS and `upgrade-insecure-requests`), so a CSP break shows up locally. It also refuses the same paths hosting ignores (dotfiles, `functions/`, `tools/`, `docs/`, `*.md`, `*.rules`, `*.glb`, service-account keys). There is no build step. Edit the files and reload.

## Architecture

- **Two kinds of script on `index.html`.** `scripts/main.js` is the only module entry point. It imports services → utils → core → auth → pricing → store → data loader, **in that order** (see its comments), then fires `a3m-ready`. The rest are classic `<script src>` tags at the bottom of `index.html`, in this order: `settings/a3m-settings.js` (not deferred, runs first), then deferred `ai/bot-math.js`, `ai/bot-designer.js`, `ai/ai.js`, `designer/designer.js`, `home/home.js`. Classic scripts and modules talk through `window` globals and events, not imports. `pages/checkout.html` has its own module entry, `scripts/checkout-main.js`.
- **Page styles.** `index.html` loads only `styles/home/home.css` (its own light `:root` variables plus `html[class$="-dark"]` overrides) and `styles/pages/designer.css`. `checkout.html` and `success.html` load `styles/index.css`, which `@import`s `base/`, `components/` and the older `pages/home.css` + `home-overrides.css`.
- **Shared state lives on `window`.** `core/config.js` copies the constants from `utils/constants.js` onto `window`. `data/data-loader.js` fetches `scripts/data/*.json` and fills `window.PD` (products), `T` (translations), `BL` (badges), `PAPERS`, `PRINTS`, `PROD_IMGS` and `PRODUCTS` (a legacy shape for `cart.js`), sets `window._a3mDataReady = true`, then fires `a3m-data-ready`. Code that needs product data must wait for that event (check the flag first if it may load late). The loader picks `scripts/data/` or `../scripts/data/` depending on whether the page is under `/pages/`.
- **Preloader** (`#a3m-preloader`: CSS in `styles/home/home.css`, markup and script right after `<body>` in `index.html`). It covers the page while it assembles. It hides on `a3m-data-ready` plus fonts (font wait capped at 1.5s, minimum 0.6s on screen), or after 4s no matter what. While it's up, `html[data-loading]` locks scrolling.
- **Theme names** must be one of the 8 in `styles/base/variables.css` (`blue|beige|purple|white` × `dark|light`). `A3MSettings.normalizeTheme()` (in `a3m-settings.js`, mirrored in the `index.html` head script) repairs anything else. An invalid name leaves the older pages without colors. The home page only cares about the `-dark` / `-light` suffix.
- **Product catalog and UI strings are data**: edit `scripts/data/products.json` and `translations.json`, not the JS.
- **Language / theme / currency.** `settings/a3m-settings.js` is the cross-page settings manager (localStorage) and is meant to be included on every page. `applyLang()` in `core/config.js` sets `dir`/`lang`, applies `data-i18n` attributes, then calls optional hooks (`window._applyFullLang`, `translateDesignerUI`, …).
- **Currency rates** have one source: `DZD_PER` in `settings/a3m-settings.js`. `utils/constants.js` reads them from `window.A3MSettings` (its own numbers are only a fallback if a module runs without the settings script). Product prices exist twice on purpose: `scripts/data/products.json` (display) and `functions/catalog.js` (server-side pricing). Keep them in sync.
- **Firebase** (project `a3mmedia-b4abb`, CDN SDK v10.12.0, Auth + Firestore). `scripts/services/firebase.js`, `pages/admin.html`, `chat.html` and `checkout.html` all import from `scripts/services/firebase-config.js`, which is the single source for the web config. It also holds `FUNCTIONS_REGION` and the `SERVER_ORDERS` switch (browser-side order writes vs. the `placeOrder` Cloud Function). Orders go to the Firestore `orders` collection. The admin page requires the `admin` custom claim on the ID token. You grant it with `tools/set-admin-claim.js`, and `firestore.rules` / `storage.rules` enforce the same check.
- **Backend** lives in `functions/` (Cloud Functions: `placeOrder` with server-side pricing from `functions/catalog.js`, discount codes from the Firestore `discountCodes` collection, the Chargily payment + webhook, and the `aiChat` proxy). `firebase.json` wires up the rules, functions and hosting. Hosting serves the repo root and ignores the backend files, `tools/`, `docs/`, `*.md`, `*.rules` and `*.glb`. **`docs/DEPLOY.md` gives the deploy order**: set the admin claim *before* deploying the rules, or you lock yourself out of the admin panel.
  ```bash
  firebase deploy --only firestore:rules,storage
  firebase deploy --only functions
  ```
- **Checkout email** uses EmailJS (`pages/checkout.html`, template body in `docs/emailjs-template.html`). The EmailJS public key is a public, browser-side value.
- **Security headers** live in `firebase.json` (`hosting.headers`): a site-wide CSP (scripts only from self, gstatic, cdnjs, jsdelivr; still `'unsafe-inline'` because of inline scripts and `onclick=`), HSTS, Permissions-Policy, COOP. `pages/admin.html` adds a stricter CSP `<meta>` with no inline code. **Adding a new external script, font, API or iframe host means adding it to the CSP**, or the browser blocks it. CDN scripts carry SRI hashes (three.js in `designer.js` `THREE_SRI`, EmailJS 4.4.1 in `checkout.html`); changing the version means recomputing the hash.
- **Order IDs are secrets.** `chat.html?ref=<id>` reads an order (name, phone, address), its messages and their files by ID alone, so IDs must stay random: `A3M-XXXX-XXXX-XXXX` from `crypto.getRandomValues` (checkout and admin `neworder.js`), 72-bit hex from the `placeOrder` function. Never build them from the time or `Math.random`.
- **AI assistant** (`scripts/ai/ai.js`) has three modes from localStorage / `window.A3M_AI_*`: `local` (default, no network), `proxy` (POSTs to a backend URL) and `direct` (calls the Anthropic API from the browser with the user's key). `direct` is only allowed on localhost (`IS_DEV_HOST`). Production must use `proxy`, so never put a real API key in the code. Two helpers load before it: `bot-math.js` (`window.A3MMath`, an offline calculator) and `bot-designer.js` (`window.A3MBotDesigner`, turns Arabic, Darija and French commands into designer actions). The bot runs those actions through `A3MDesigner.bot.run()` in `designer.js`, so it stays visible while the designer is open.
- **Static text translation**: put the Arabic, English and French text on the element as `data-ar` / `data-en` / `data-fr` attributes (and `data-ph-*` for placeholders). `applyLang` in `a3m-settings.js` swaps them on every page. For content you build later in JS, call `A3MSettings.translate(root)`. The element's text gets replaced, so put these attributes on leaf elements only. Inside `.ps-title`, use `<bdi>` for the uncolored part, because `.ps-title span` is colored.
- **3D preview** uses three.js r128 from cdnjs and the `.obj` models in `assets/3d/`. It is **lazy-loaded** by `load3D()` in `designer.js` (`three.min.js` with SRI, then `scripts/designer/designer-3d.js`, which sets `window.A3M3D`). Don't add these as `<script>` tags, and don't call `THREE` outside them. The `.glb` files in `assets/3d/` are not used by the code yet and are kept out of hosting (one is 151 MB).
- **Ratings** show only when a product in `products.json` has `rating` (1–5) and `reviews`. There is no community section on the home page any more.
- **The designer** is a modal inside `index.html` (`window.openDesigner`, all logic in `designer.js`). There is no designer page: other pages link to `index.html#design`, which `home.js` turns into `launchDesigner()`.
- **`docs/`** holds `DEPLOY.md`, the EmailJS template and the original brand logos (`docs/brand/`). None of it is deployed.

## Paths

Hosting is case-sensitive, but Windows isn't, so a wrong-case path works locally and then breaks once deployed. Asset folders and file names are lowercase with no spaces (`assets/`, not `Assets/`). To rename only the case of a file or folder, go through a temporary name: `git mv Assets tmp && git mv tmp assets`.

## Conventions

- Source comments and much of the UI text are Arabic. Files are UTF-8. Don't re-save them in another encoding, because Windows PowerShell 5.1 can mangle Arabic text or add a BOM.
- The owner writes in Arabic. Reply in Arabic and explain changes simply.
