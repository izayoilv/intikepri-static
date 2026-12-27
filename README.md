# INTI Kepri — Static Website

Static website for INTI Kepri (Perhimpunan Indonesia Tionghoa Provinsi Kepulauan Riau) built with **Next.js** and **TypeScript**.

Production: `https://www.intikepri.com` / `https://intikepri.com`
Staging baseline: `https://intikepri-static-staging.izayoilv.workers.dev`
Development: `http://localhost:3000`

## Stack

- **Next.js** (App Router, Static Export)
- **TypeScript**
- **Tailwind CSS**
- **Lucide React** (icons)
- **Bun** for scripts and dependency management
- **Workers Static Assets** for the staging deployment baseline

## Prerequisites

- [proto](https://moonrepo.dev/proto) with the repo pins from `.prototools`: Node `26.15.1`, Bun `1.5.0`
- `curl` and `jq` for CMS feed fetching

```bash
proto install
proto activate
```

## Quick Start

```bash
bun install --frozen-lockfile
bun run dev
```

Commands:

```bash
bun run build        # Next static export to dist/
bun run typecheck    # tsc --noEmit
bun run lint         # eslint
bun run format       # prettier --write .
bun run test:fetch   # fetch-script tests
bun run test:e2e     # Playwright tests (requires Chromium)
```

## Data

Content is managed in a separate CMS (`api.intikepri.com`). At build time the CI pipeline downloads it into `src/data/` (git-ignored):

| File                          | Used by                  |
| ----------------------------- | ------------------------ |
| `news.json`                   | Beranda, Berita, sitemap |
| `agenda.json`                 | Beranda, Agenda, sitemap |
| `gallery.json`                | Beranda, Galeri          |
| `business.json`               | Beranda, Direktori       |
| `document.json`, `video.json` | Pustaka                  |
| `redirects.json`              | Build `_redirects`       |

All files are read through `src/lib/content.ts`. A missing or empty file is treated as an empty list, so the site builds without CMS data (pages show their empty states). Static content (visi & misi, branches, committee, history) lives in `src/lib/data.ts`; contact details, including the optional WhatsApp number, live in `src/lib/site.ts`.

CI uses `scripts/fetch-cms-data.sh` to page through every feed at 100 items per page, fetches `/api/redirects` in a single request, and strips `internal_contact` from business items before writing `business.json`. It validates the API total and a per-feed unique key, and fails the build instead of accepting a partial snapshot. Run it locally with:

```bash
sh scripts/fetch-cms-data.sh
```

It needs `curl` and `jq`; set `API_BASE` or `OUT_DIR` to override the defaults.

## Build

```bash
bun run build
```

Output in `dist/`. The Astro build integration reads `src/data/redirects.json` and emits `dist/_redirects` with 301 lines for active `news` (`/berita/...`) and `agenda` redirects; when the file is missing or empty, `dist/_redirects` is written empty.

## Test

```bash
bun run test:fetch
bunx playwright install chromium
bun run test:e2e
```

`bun run test:fetch` exercises the paginated fetch script against a local mock API; it needs no network access or CMS data. The end-to-end suite builds the site, serves `dist/` locally, and exercises the main routes, article rendering, and the custom 404 page. Set `INTIKEPRI_BASE_URL` to run the same tests against an already-running deployment.

## Deploy

### Staging Workers Static Assets baseline

`wrangler.jsonc` deploys `dist/` as the asset-only Worker `intikepri-static-staging` with `auto-trailing-slash` HTML handling and the custom `404.html` page (`404-page`). `public/_headers` is copied into `dist/` by the build and carries the security headers and cache policy from `config.toml`; workers.dev responses also get `X-Robots-Tag: noindex`.

```bash
export CLOUDFLARE_ACCOUNT_ID=a93174668bb58e62c91f12d31620cdfe
bun run build
bun run deploy:staging
bun run smoke:staging
```

`scripts/verify-staging-static.sh` checks the main routes, headers/cache policy, 404 page, trailing-slash redirect, `robots.txt`, `sitemap.xml`, and (when fetch data is present) a news detail page. Override the target with `BASE_URL=...`.

This is a **staging-only** baseline for the current Next static export. Production `intikepri.com` remains on the legacy Woodpecker/Flux pipeline until the Astro migration and production cutover.

### Production legacy pipeline

Woodpecker (`.woodpecker/build.yml`) builds the image on every push to `main` (and on a Woodpecker cron, if configured) and pushes it to `registry.kudofools.dev`. Flux updates the image tag in `deploy/deployment.yaml`; the Kubernetes manifests for the app live in `deploy/`. Response headers and caching are configured in `config.toml` (static-web-server). The Dockerfile uses Node `26.15.1` with Bun `1.5.0` for the build.

## CMS rebuild workflow

`.github/workflows/cms-rebuild.yml` runs on the `repository_dispatch` event `cms-content-updated` (and on manual `workflow_dispatch` with a required numeric `content_version` input). It installs with Bun, fetches the CMS feeds from `${CMS_BASE_URL}/api`, validates them with `bun run test:fetch`, builds the static export with `bun run build`, deploys the staging static Worker, runs the staging smoke checks, and sends the result to the CMS `POST /internal/build-callback` endpoint with run metadata.

Configure the repository for staging:

- Variable `CMS_BASE_URL=https://intikepri-cms-staging.izayoilv.workers.dev` (the workflow falls back to this staging URL when unset).
- Variable `STATIC_BASE_URL=https://intikepri-static-staging.izayoilv.workers.dev` (used by the smoke checks).
- Variable `CLOUDFLARE_ACCOUNT_ID=a93174668bb58e62c91f12d31620cdfe` (or set it as a secret).
- Secret `CLOUDFLARE_API_TOKEN` with Workers Scripts edit permission for the staging account.
- Secret `BUILD_CALLBACK_SECRET` matching the CMS Worker `BUILD_CALLBACK_SECRET` secret.

Production deployment, Astro migration, and custom-domain cutover are separate phases.
