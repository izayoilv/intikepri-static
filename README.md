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
- **Workers Static Assets** for production (`intikepri-static`) and staging (`intikepri-static-staging`)
- Small production Worker entrypoint (`worker/index.ts`) for `www` → apex 301 redirects before serving static assets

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
bun run test:e2e         # Playwright tests (requires Chromium)
bun run deploy:production # deploy dist/ to the production static Worker
bun run smoke:production  # verify production static Worker + www redirect
bun run deploy:staging    # deploy dist/ to the staging static Worker
bun run smoke:staging     # verify the staging deployment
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

### Production Workers Static Assets

`wrangler.production.jsonc` deploys `dist/` as Worker `intikepri-static` with custom domains `intikepri.com` and `www.intikepri.com`, `workers_dev: false`, `cache.enabled: true`, and `assets.run_worker_first: true`. `worker/index.ts` redirects `www.intikepri.com` (including trailing-dot hostnames) with HTTP `301` to `https://intikepri.com`, preserving path and query; all apex requests are served from static assets via the `ASSETS` binding with `auto-trailing-slash` HTML handling and the custom `404.html` page. Production observability (Workers Logs, Traces, Issues with query-string redaction and sampling `1`) is enabled in Wrangler config so deploys preserve the dashboard settings.

```bash
export CLOUDFLARE_ACCOUNT_ID=a93174668bb58e62c91f12d31620cdfe
API_BASE=https://api.intikepri.com/api sh scripts/fetch-cms-data.sh
bun run build
bun run deploy:production
bun run smoke:production
```

`bun run smoke:production` verifies the production routes, headers/caching, `www → apex` 301 redirect, `/_astro/` immutable assets, sitemap/robots, custom 404, and a news detail page when data is present.

### Staging Workers Static Assets baseline

`wrangler.jsonc` deploys `dist/` as the asset-only Worker `intikepri-static-staging` with `auto-trailing-slash` HTML handling and the custom `404.html` page (`404-page`). `public/_headers` is copied into `dist/` by the build and carries the security headers and cache policy matching `config.toml`; workers.dev responses also get `X-Robots-Tag: noindex`. Staging Workers are protected by Cloudflare Access; automated staging checks need an Access service token.

```bash
export CLOUDFLARE_ACCOUNT_ID=a93174668bb58e62c91f12d31620cdfe
bun run build
bun run deploy:staging
bun run smoke:staging
```

`scripts/verify-staging-static.sh` checks the main routes, security/cache headers, an immutable `/_astro/` asset, `images/og-image.jpg`, favicon, `robots.txt`, `sitemap.xml`, the custom 404 page, the trailing-slash redirect, the optional `www → apex` redirect when `WWW_URL` is set, and (when fetch data is present) a news detail page with JSON-LD and canonical. Override the target with `BASE_URL=...`.

### Legacy container pipeline (retired)

The legacy Woodpecker/Flux/k3s static-web-server deployment files (`Dockerfile`, `config.toml`, `deploy/`, `.woodpecker/`) are retained in the repository for historical reference/rollback artifacts only. Production traffic is served by the Workers Static Assets Worker above.

## CMS rebuild workflow

`.github/workflows/cms-rebuild.yml` runs on the `repository_dispatch` event `cms-content-updated` (and on manual `workflow_dispatch` with a required numeric `content_version` input). It installs with Bun using the frozen lockfile, runs `test:fetch`, `test:unit`, `lint`, and `typecheck`, fetches all CMS feeds (including redirects) from `${CMS_BASE_URL}/api`, validates every snapshot file, builds the Astro static export with `bun run build`, deploys the production static Worker with `bun run deploy:production`, runs `bun run smoke:production`, and sends the result to the production CMS `POST /internal/build-callback` endpoint with run metadata on success or failure.

Configure the repository for production:

- Variable `CMS_BASE_URL=https://api.intikepri.com` (workflow falls back to this URL when unset).
- Secret `CMS_ADMIN_URL` — private admin CMS origin used only for the build callback; value is not committed to the repository.
- Variable `STATIC_BASE_URL=https://intikepri.com` (used by the smoke checks).
- Optional variable `WWW_BASE_URL=https://www.intikepri.com` (smoke redirect target).
- Variable `CLOUDFLARE_ACCOUNT_ID=a93174668bb58e62c91f12d31620cdfe` (or set it as a secret).
- Secret `CLOUDFLARE_API_TOKEN` with Workers Scripts edit permission for the account.
- Secret `BUILD_CALLBACK_SECRET` matching the production CMS Worker `BUILD_CALLBACK_SECRET` secret.

Do not enable production content edits until the production workflow variables/secret match the production CMS Worker; the production CMS rebuild dispatch triggers this workflow on the default branch.
