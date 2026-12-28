# INTI Kepri — Static Website

Static website for INTI Kepri (Perhimpunan Indonesia Tionghoa Provinsi Kepulauan Riau) built with **Astro** and **TypeScript**, with small vanilla TypeScript browser scripts for interactions.

Production: `https://www.intikepri.com` / `https://intikepri.com`
Staging baseline: `https://intikepri-static-staging.izayoilv.workers.dev`
Development: `http://localhost:4321`

## Stack

- **Astro 7** (static output, directory format, trailing slashes)
- **TypeScript** and vanilla TypeScript browser scripts
- **Tailwind CSS v4** via `@tailwindcss/vite`
- **astro-icon** with Iconify Lucide and Simple Icons sets
- **Fuse.js**, **Tiptap HTML**, and **DOMPurify** for build-time search and article rendering
- **Bun** for package and script commands; Node for the fetch-script tests
- **Workers Static Assets** for the staging deployment
- **static-web-server** in the legacy container for production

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
bun run build          # Astro static export to dist/
bun run typecheck      # astro check
bun run lint           # eslint
bun run format         # prettier --write .
bun run format:check   # prettier --check .
bun run test:unit      # unit tests (bun test tests/unit)
bun run test:fetch     # CMS fetch-script tests
bun run test:e2e       # Playwright tests (requires Chromium)
bun run deploy:staging # deploy dist/ to the staging static Worker
bun run smoke:staging  # verify the staging deployment
```

## Routes

- `/`, `/tentang-kami/`, `/berita/`, `/agenda/`, `/galeri/`, `/direktori/`, `/pustaka/`, `/bergabung/`
- `/berita/halaman/<page>/`, `/berita/<slug>/`, `/agenda/<slug>/`
- `404.html` (served with status 404 for unknown paths)
- `robots.txt`, `sitemap.xml`
- Empty-data sentinels for news and agenda detail routes when no CMS items exist

All routes use trailing slashes. `dist/_redirects` carries 301 entries for active CMS news and agenda slug changes when `src/data/redirects.json` is present.

## Data

Content is managed in a separate CMS (`api.intikepri.com`). At build time the CI pipeline downloads it into `src/data/` (git-ignored):

| File                          | Used by                             |
| ----------------------------- | ----------------------------------- |
| `news.json`                   | Beranda, Berita, sitemap            |
| `agenda.json`                 | Beranda, Agenda, sitemap            |
| `gallery.json`                | Beranda, Galeri                     |
| `business.json`               | Beranda, Direktori                  |
| `document.json`, `video.json` | Pustaka                             |
| `redirects.json`              | Build integration `dist/_redirects` |

Content feeds are read through `src/lib/content.ts`. Redirects are read by `scripts/astro-redirects.mjs` during the Astro build and converted with `src/lib/redirects.ts`. A missing or empty file is treated as an empty list, so the site builds without CMS data (pages show their empty states; redirects output is empty). Static content (visi & misi, branches, committee, history) lives in `src/lib/data.ts`; contact details, including the optional WhatsApp number, live in `src/lib/site.ts`.

CI uses `scripts/fetch-cms-data.sh` to page through every content feed at 100 items per page, fetches `/api/redirects` in a single request, and strips `internal_contact` from business items before writing `business.json`. It validates the API total and a per-feed unique key, fails closed on invalid or incomplete responses, and rejects malformed redirect payloads. Run it locally with:

```bash
sh scripts/fetch-cms-data.sh
```

It needs `curl` and `jq`; set `API_BASE` or `OUT_DIR` to override the defaults. `bun run test:fetch` covers the pagination/validation behavior, `/api/redirects` success and fail-closed paths, and `internal_contact` stripping against a local mock API.

## Build

```bash
bun run build
```

Output is written to `dist/`. `public/_headers` is copied into `dist/` and defines the security headers and cache policy: hashed Astro assets under `/_astro/*` are cached for one year as immutable, while images and other assets use their shorter rules. The `astro-redirects` build integration reads `src/data/redirects.json` and writes `dist/_redirects` with sorted 301 lines for valid active `news` (`/berita/...`) and `agenda` redirects; when the file is missing or empty, `dist/_redirects` is written empty.

R2 media (`https://s3.intikepri.com/assets/...`) is rendered with responsive `srcset` candidates at widths `320, 640, 960, 1280, 1920` (`quality=80`, `format=auto`, `fit=scale-down`). The original URL stays in `src`, OpenGraph tags, and JSON-LD.

## Test

```bash
bun run test:unit
bun run test:fetch
bunx playwright install chromium
bun run test:e2e
```

`bun run test:unit` covers the helper libraries and repository/deployment hygiene. `bun run test:fetch` exercises the paginated fetch script against a local mock API; it needs no network access or CMS data. The end-to-end suite builds the site, serves `dist/` locally, and exercises the main routes, metadata parity, article rendering, responsive images, redirects/headers artifacts, and the custom 404 page. Set `INTIKEPRI_BASE_URL` to run the same tests against an already-running deployment; local build-artifact checks are skipped and staging header/redirect checks run instead.

## Deploy

### Staging Workers Static Assets baseline

`wrangler.jsonc` deploys `dist/` as the asset-only Worker `intikepri-static-staging` with `auto-trailing-slash` HTML handling and the custom `404.html` page (`404-page`). `public/_headers` is copied into `dist/` by the build and carries the security headers and cache policy matching `config.toml`; workers.dev responses also get `X-Robots-Tag: noindex`.

```bash
export CLOUDFLARE_ACCOUNT_ID=a93174668bb58e62c91f12d31620cdfe
bun run build
bun run deploy:staging
bun run smoke:staging
```

`scripts/verify-staging-static.sh` checks the main routes, security/cache headers, an immutable `/_astro/` asset, `images/og-image.jpg`, favicon, `robots.txt`, `sitemap.xml`, the custom 404 page, the trailing-slash redirect, and (when fetch data is present) a news detail page with JSON-LD and canonical. Override the target with `BASE_URL=...`.

This is a **staging-only** baseline for the Astro static export. Production `intikepri.com` remains on the legacy Woodpecker/Flux pipeline until the production cutover.

### Production legacy pipeline

Woodpecker (`.woodpecker/build.yml`) builds the container image on every push to `main` (and on a Woodpecker cron, if configured) and pushes it to `registry.kudofools.dev`. Flux updates the image tag in `deploy/deployment.yaml`; the Kubernetes manifests for the app live in `deploy/`. Response headers and caching are configured in `config.toml` (static-web-server). The Dockerfile builds the Astro export with Bun on `oven/bun:1.5.0-alpine`, compresses `dist/` on `alpine:3.24`, and serves it from a distroless image with static-web-server. Woodpecker path filters include `astro.config.mjs`, and its fetch step validates every content feed plus `redirects.json`.

## CMS rebuild workflow

`.github/workflows/cms-rebuild.yml` runs on the `repository_dispatch` event `cms-content-updated` (and on manual `workflow_dispatch` with a required numeric `content_version` input). It installs with Bun using the frozen lockfile, runs `test:fetch`, `test:unit`, `lint`, and `typecheck`, fetches all CMS feeds (including redirects) from `${CMS_BASE_URL}/api`, validates every snapshot file, builds the Astro static export with `bun run build`, deploys the staging static Worker, runs the staging smoke checks, and sends the result to the CMS `POST /internal/build-callback` endpoint with run metadata on success or failure.

Configure the repository for staging:

- Variable `CMS_BASE_URL=https://intikepri-cms-staging.izayoilv.workers.dev` (the workflow falls back to this staging URL when unset).
- Variable `STATIC_BASE_URL=https://intikepri-static-staging.izayoilv.workers.dev` (used by the smoke checks).
- Variable `CLOUDFLARE_ACCOUNT_ID=a93174668bb58e62c91f12d31620cdfe` (or set it as a secret).
- Secret `CLOUDFLARE_API_TOKEN` with Workers Scripts edit permission for the staging account.
- Secret `BUILD_CALLBACK_SECRET` matching the CMS Worker `BUILD_CALLBACK_SECRET` secret.

Production deployment and custom-domain cutover are separate phases.
