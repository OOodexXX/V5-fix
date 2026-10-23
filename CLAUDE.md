# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**A3M Print**: an Arabic-first (RTL, with English and French) online print shop for Algeria. Customers pick products (t-shirts, hoodies, caps, mugs, stamps…), design them in a canvas designer with a 3D preview, then check out. Prices are in DZD by default. It's a static site: plain HTML/CSS/JS, no bundler, no `package.json`, no tests, no linter.

## Running it

Pages use ES modules and `fetch()` JSON, so they won't work from `file://`. Serve the folder root over HTTP, for example:

```bash
npx serve .
```

or `python -m http.server 8000`, then open `index.html`. There is no build step. Edit the files and reload.

## Architecture

- **Two kinds of script on `index.html`.** `scripts/main.js` is the only module entry point. It imports services → utils → core → auth → pricing → store → data loader, **in that order** (see its comments), then fires `a3m-ready`. Everything else (`ai/`, `ui/`, `designer/`, `settings/a3m-settings.js`) is loaded as classic `<script src>` tags at the bottom of `index.html`. Their order matters too: `designer-publish-patch.js`, `designer-patch.js` and `designer-extras-inline.js` monkey-patch `designer.js`, and `index-guard.js` / `index-fixes.js` patch the page UI after `index-ui.js`. Classic scripts and modules talk through `window` globals and events, not imports.
- **Shared state lives on `window`.** `core/config.js` copies the constants from `utils/constants.js` onto `window`. `data/data-loader.js` fetches `scripts/data/*.json` and fills `window.PD` (products), `T` (translations), `BL` (badges), `PAPERS`, `PRINTS`, `PROD_IMGS` and `PRODUCTS` (a legacy shape for `cart.js`), then fires `a3m-data-ready`. Code that needs product data must wait for that event. The loader picks `scripts/data/` or `../scripts/data/` depending on whether the page is under `/pages/`.
- **Preloader** (`#a3m-preloader`, inline CSS in `<head>` plus markup and script right after `<body>` in `index.html`). It covers the page while it assembles. It hides on `a3m-data-ready` plus fonts (font wait capped at 1.5s, minimum 0.6s on screen), or after 4s no matter what. Its colors are keyed off the theme class on `<html>`, so add a line there when you add a theme. While it's up, `html[data-loading]` locks scrolling.
- **Theme names** must be one of the 8 in `styles/base/variables.css` (`blue|beige|purple|white` × `dark|light`). `A3MSettings.normalizeTheme()` (in `a3m-settings.js`, mirrored in the `index.html` head script) repairs anything else. An invalid name leaves the page without colors.
- **Product catalog and UI strings are data**: edit `scripts/data/products.json` and `translations.json`, not the JS.
- **Language / theme / currency.** `settings/a3m-settings.js` is the cross-page settings manager (localStorage) and is meant to be included on every page. `applyLang()` in `core/config.js` sets `dir`/`lang`, applies `data-i18n` attributes, then calls optional hooks (`window._applyFullLang`, `translateDesignerUI`, …).
- **Duplication to watch for.** `scripts/core/config.js` and `scripts/store/config.js` both set the same globals. Currency rates exist in both `utils/constants.js` and `a3m-settings.js`. Keep them in sync or merge them, and check both before changing a value.
- **Firebase** (project `a3mmedia-b4abb`, CDN SDK v10.12.0, Auth + Firestore). `scripts/services/firebase.js`, `pages/admin.html`, `chat.html` and `checkout.html` all import from `scripts/services/firebase-config.js`, which is the single source for the web config. It also holds `FUNCTIONS_REGION` and the `SERVER_ORDERS` switch (browser-side order writes vs. the `placeOrder` Cloud Function). Orders go to the Firestore `orders` collection. The admin page requires the `admin` custom claim on the ID token. You grant it with `tools/set-admin-claim.js`, and `firestore.rules` / `storage.rules` enforce the same check.
- **Backend** lives in `functions/` (Cloud Functions: `placeOrder` with server-side pricing from `functions/catalog.js`, discount codes from the Firestore `discountCodes` collection, the Chargily payment + webhook, and the `aiChat` proxy). `firebase.json` wires up the rules, functions and hosting. Hosting serves the repo root and ignores the backend files. **`CHANGES.md` gives the deploy order**: set the admin claim *before* deploying the rules, or you lock yourself out of the admin panel.
  ```bash
  firebase deploy --only firestore:rules,storage
  firebase deploy --only functions
  ```
- **Checkout email** uses EmailJS (`pages/checkout.html`, template body in `pages/emailjs-template.html`). The EmailJS public key is a public, browser-side value.
- **AI assistant** (`scripts/ai/ai.js`) has three modes from localStorage / `window.A3M_AI_*`: `local` (default, no network), `proxy` (POSTs to a backend URL) and `direct` (calls the Anthropic API from the browser with the user's key). `direct` is only allowed on localhost (`IS_DEV_HOST`). Production must use `proxy`, so never put a real API key in the code.
- **Static text translation**: put the Arabic, English and French text on the element as `data-ar` / `data-en` / `data-fr` attributes (and `data-ph-*` for placeholders). `applyLang` in `a3m-settings.js` swaps them on every page. For content you build later in JS, call `A3MSettings.translate(root)`. The element's text gets replaced, so put these attributes on leaf elements only. Inside `.ps-title`, use `<bdi>` for the uncolored part, because `.ps-title span` is colored.
- **3D preview** uses three.js r128 from cdnjs and the `.obj` models in `assets/3d/`. It is **lazy-loaded**: a stub script near the end of `index.html` defines `open3DViewer`, `loadProduct3D` and the other 3D functions as stubs. On the first call they load `three.min.js`, then `scripts/ui/showcase.js` (the OBJ/STL loaders, despite its name), then `scripts/designer/preview3d.js`, which overwrites the stubs. Don't add these back as `<script>` tags, and don't call `THREE` outside them.
- **Ratings** show only when a product in `products.json` has `rating` (1–5) and `reviews`. **The community section** stays hidden until `renderCommunity` receives real designs. Its loader uses the old `window.firebase` API, which isn't loaded, so it can't show anything until it's rewritten for the modular SDK.
- **The designer** is a modal inside `index.html` (`window.openDesigner`). There is no designer page.

## Paths

Hosting is case-sensitive, but Windows isn't, so a wrong-case path works locally and then breaks once deployed. Asset folders and file names are lowercase with no spaces (`assets/`, not `Assets/`). To rename only the case of a file or folder, go through a temporary name: `git mv Assets tmp && git mv tmp assets`.

## Conventions

- Source comments and much of the UI text are Arabic. Files are UTF-8. Don't re-save them in another encoding, because Windows PowerShell 5.1 can mangle Arabic text or add a BOM.
- The owner writes in Arabic. Reply in Arabic and explain changes simply.
