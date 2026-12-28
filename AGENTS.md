# AGENTS.md: Orbid Help Center

This repo is the source of the public Orbid Help Center at docs.orbidlegal.com, built with Mintlify. Readers are clients (founders, in-house counsel) and partner law firms. None of them are engineers. This file is the brief for any coding agent or person editing it; `CLAUDE.md` imports it.

## Commands

```bash
npm run dev                               # local preview at localhost:3000
npm run test:docs                         # all content gates; must pass before a PR
npm run check:translations                # English pages changed after their translations
npm run validate:docs                     # Mintlify build check
npm run check:links -- --check-anchors    # broken links and anchors
```

CI runs all four on every pull request (`.github/workflows/docs.yml`).

## Branches

- `main` is the only baseline, as in orbid-app. Branch from the latest `main`, open a pull request back to `main`, and do not keep a separate preview or QA line.
- Merging to `main` publishes to docs.orbidlegal.com. A merge is a release: check the preview first.
- Commit messages follow orbid-app: `docs(<area>): <what changed>`, with the Linear key (for example `STA-371`) when there is one.

## Layout

- English pages live at the root (`clients/`, `law-firms/`, `admin/`, `help/`, `getting-started/`, `index.mdx`).
- Translations mirror the same paths under `de/`, `zh-TW/` and `zh-CN/`. In `docs.json`, Mintlify's `zh-Hant` and `zh-Hans` point to `zh-TW` and `zh-CN`.
- `docs.json` holds navigation for all four languages, redirects, SEO and integrations.
- Anything listed in `.mintignore` is not published, but this repository is public on GitHub, so ignored files are still readable by anyone. Do not commit internal plans, audits, code paths, commit hashes, local paths, customer data or known-bug lists here.

## Writing rules

- English first. Change the English page, then the three translations in the same PR, then the navigation in all four languages if a page is added, moved or renamed. Add a redirect for every moved or removed URL.
- Write for a non-technical reader doing one task. Lead with what the page lets them do. Use numbered steps for procedures, one action per step, with the UI label in **bold** exactly as the app shows it.
- No engineering words. `scripts/verify-docs.mjs` blocks terms such as server, backend, endpoint, API, token, pipeline, fallback, cache, deploy and feature flag in every language. Describe what the reader sees instead.
- zh-TW uses Taiwan terms (登入, 帳戶, 設定, 資料夾, 連結), never mainland terms. zh-CN uses simplified characters only. The gate checks both.
- Front matter on every page: `title` and `description` within the gate's length limits, an `icon`, and `sidebarTitle` and `keywords` where useful.
- One H1 per page (the title). Use `<Steps>` only for real procedures.
- Prices live on orbidlegal.com/pricing. Link there; do not copy prices into pages.
- Describe Orbid as coordinating matters with independent licensed law firms, which keep all legal judgment. Never call Orbid a law firm or describe a share of legal fees.

## Images and screenshots

- Screenshots go in `images/`, wrapped in `<Frame>` with an `alt` and a `caption`, and an explicit `width`.
- Animated walkthroughs are WebP, 1.5 MB at most, with a PNG fallback. The gate checks size and frames.
- Use `npm run screenshots:guide` and `npm run screenshots:apply` to capture and place screenshots. Use demo accounts and fictional companies only.
- Brand, marketing, video and sales material do not belong in this repo.

## Before you open a PR

- [ ] `npm run test:docs` passes
- [ ] All four languages updated, or the PR says which translation follows and when
- [ ] Redirects added for moved pages
- [ ] Nothing internal added (see Layout)
