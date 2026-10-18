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
- **Product catalog and UI strings are data**: edit `scripts/data/products.json` and `translations.json`, not the JS.
- **Language / theme / currency.** `settings/a3m-settings.js` is the cross-page settings manager (localStorage) and is meant to be included on every page. `applyLang()` in `core/config.js` sets `dir`/`lang`, applies `data-i18n` attributes, then calls optional hooks (`window._applyFullLang`, `translateDesignerUI`, …).
- **Duplication to watch for.** `scripts/core/config.js` and `scripts/store/config.js` both set the same globals. Currency rates exist in both `utils/constants.js` and `a3m-settings.js`. Keep them in sync or merge them, and check both before changing a value.
- **Firebase** (CDN SDK v10.12.0, Auth + Firestore). `scripts/services/firebase.js`, `pages/admin.html`, `chat.html` and `checkout.html` all import `firebaseConfig` from `scripts/services/firebase-config.js`. **That file is not in the repo**, so you have to create it locally for login and orders to work. Orders go to the Firestore `orders` collection. The admin page checks the `admin` custom claim on the ID token, so admin access has to be granted server-side. Hiding UI isn't enough, and Firestore rules must enforce it too.
- **Checkout email** uses EmailJS (`pages/checkout.html`, template body in `pages/emailjs-template.html`). The EmailJS public key is a public, browser-side value.
- **AI assistant** (`scripts/ai/ai.js`) has three modes from localStorage / `window.A3M_AI_*`: `local` (default, no network), `proxy` (POSTs to a backend URL) and `direct` (calls the Anthropic API from the browser with the user's key). `direct` is only allowed on localhost (`IS_DEV_HOST`). Production must use `proxy`, so never put a real API key in the code.
- **3D preview** uses three.js r128 from cdnjs and the `.obj` models in `Assets/3d/`.

## Known broken paths

- The folder is `Assets/`, but the code references `assets/` (lowercase). This works on Windows but breaks on case-sensitive hosting (Linux, GitHub Pages, Firebase Hosting). Fix this before deploying.
- `pages/print-types.html` and `pages/profile.html` load `../js/a3m-settings.js`, and `pages/preview3d_snippet.html` loads `./js/preview3d.js`. There is no `js/` folder. The real files are in `scripts/settings/` and `scripts/designer/`.

## Conventions

- Source comments and much of the UI text are Arabic. Files are UTF-8. Don't re-save them in another encoding, because Windows PowerShell 5.1 can mangle Arabic text or add a BOM.
- The owner writes in Arabic. Reply in Arabic and explain changes simply.
