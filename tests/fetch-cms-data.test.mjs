import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const SCRIPT = resolve(
  import.meta.dirname,
  "..",
  "scripts",
  "fetch-cms-data.sh",
);

const FEEDS = {
  news: { endpoint: "news", key: "slug" },
  gallery: { endpoint: "gallery", key: "image" },
  business: { endpoint: "business", key: "name" },
  agenda: { endpoint: "agenda", key: "slug" },
  document: { endpoint: "documents", key: "file_url" },
  video: { endpoint: "video", key: "youtube_id" },
};

const OUTPUT_BY_ENDPOINT = Object.fromEntries(
  Object.entries(FEEDS).map(([output, spec]) => [spec.endpoint, output]),
);

const SENTINEL = [{ sentinel: true }];

const REDIRECTS_ITEMS = [
  { resource_type: "news", old_slug: "judul-lama", new_slug: "judul-baru" },
  { resource_type: "agenda", old_slug: "acara-lama", new_slug: "acara-baru" },
];

const REDIRECTS_SENTINEL = [{ sentinel: "redirects" }];

function makeItems(feed, count) {
  return Array.from({ length: count }, (_, index) => ({
    [FEEDS[feed].key]: `${feed}-${index}`,
    title: `${feed} item ${index}`,
  }));
}

function pageBody(items, total, page, limit) {
  return { success: true, data: { items, total, page, limit } };
}

function sendJson(response, status, body) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

function feedHandler(itemsByFeed, override, requestLog = []) {
  const requestCounts = new Map();

  return (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    const endpoint = url.pathname.split("/").filter(Boolean).at(-1);

    if (endpoint === "redirects") {
      const count = (requestCounts.get(endpoint) ?? 0) + 1;
      requestCounts.set(endpoint, count);
      requestLog.push({
        feed: "redirects",
        endpoint,
        count,
        page: null,
        limit: null,
        search: url.search,
      });
      const replacement = override?.({
        feed: "redirects",
        endpoint,
        count,
        page: null,
        limit: null,
        search: url.search,
      });
      if (replacement) {
        sendJson(response, replacement.status, replacement.body);
        return;
      }
      sendJson(response, 200, {
        success: true,
        data: { items: REDIRECTS_ITEMS },
        message: "ok",
      });
      return;
    }

    const feed = OUTPUT_BY_ENDPOINT[endpoint];
    if (!feed) {
      sendJson(response, 404, { success: false });
      return;
    }

    const count = (requestCounts.get(endpoint) ?? 0) + 1;
    requestCounts.set(endpoint, count);

    const page = Number(url.searchParams.get("page"));
    const limit = Number(url.searchParams.get("limit"));
    requestLog.push({ feed, endpoint, count, page, limit });
    const replacement = override?.({ feed, endpoint, count, page, limit });
    if (replacement) {
      sendJson(response, replacement.status, replacement.body);
      return;
    }

    const items = itemsByFeed[feed];
    sendJson(
      response,
      200,
      pageBody(
        items.slice((page - 1) * limit, page * limit),
        items.length,
        page,
        limit,
      ),
    );
  };
}

async function withMockApi(handler, fn) {
  const server = createServer(handler);
  await new Promise((resolveListen) =>
    server.listen(0, "127.0.0.1", resolveListen),
  );
  const { port } = server.address();

  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolveClose, rejectClose) =>
      server.close((error) => (error ? rejectClose(error) : resolveClose())),
    );
  }
}

async function withTempDir(fn) {
  const directory = mkdtempSync(join(tmpdir(), "intikepri-fetch-"));
  try {
    return await fn(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function runFetch(baseUrl, outDir, env = {}) {
  return new Promise((resolveFetch) => {
    const child = spawn("sh", [SCRIPT], {
      env: {
        ...process.env,
        API_BASE: `${baseUrl}/api`,
        OUT_DIR: outDir,
        PAGE_LIMIT: "2",
        MAX_PAGES: "10",
        RETRY_DELAY: "0",
        ...env,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });

    const timeout = setTimeout(() => child.kill("SIGKILL"), 15_000);
    child.on("close", (status, signal) => {
      clearTimeout(timeout);
      resolveFetch({ status, signal, stdout, stderr });
    });
  });
}

function fixtures() {
  return Object.fromEntries(
    Object.keys(FEEDS).map((feed) => [feed, makeItems(feed, 5)]),
  );
}

function readFeed(outDir, feed) {
  return JSON.parse(readFileSync(join(outDir, `${feed}.json`), "utf8"));
}

function writeSentinel(outDir) {
  writeFileSync(join(outDir, "news.json"), JSON.stringify(SENTINEL));
}

function writeSentinels(outDir) {
  for (const feed of Object.keys(FEEDS)) {
    writeFileSync(join(outDir, `${feed}.json`), JSON.stringify(SENTINEL));
  }
  writeFileSync(
    join(outDir, "redirects.json"),
    JSON.stringify(REDIRECTS_SENTINEL),
  );
}

test("fetches every page of every feed in order and retries a failed request", async () => {
  const itemsByFeed = fixtures();

  await withMockApi(
    feedHandler(itemsByFeed, ({ feed, count }) =>
      feed === "news" && count === 1
        ? { status: 500, body: { success: false } }
        : null,
    ),
    (baseUrl) =>
      withTempDir(async (outDir) => {
        const result = await runFetch(baseUrl, outDir, {
          REQUEST_ATTEMPTS: "2",
          FEED_ATTEMPTS: "1",
        });

        assert.equal(result.status, 0, result.stderr);
        for (const feed of Object.keys(FEEDS)) {
          assert.deepEqual(readFeed(outDir, feed), itemsByFeed[feed]);
        }
        assert.deepEqual(readFeed(outDir, "redirects"), REDIRECTS_ITEMS);
      }),
  );
});

test("fetches redirects once without pagination and writes redirects.json", async () => {
  const itemsByFeed = fixtures();
  const requests = [];

  await withMockApi(feedHandler(itemsByFeed, null, requests), (baseUrl) =>
    withTempDir(async (outDir) => {
      const result = await runFetch(baseUrl, outDir, {
        REQUEST_ATTEMPTS: "1",
        FEED_ATTEMPTS: "1",
      });

      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(readFeed(outDir, "redirects"), REDIRECTS_ITEMS);
      const redirectRequests = requests.filter(
        (request) => request.feed === "redirects",
      );
      assert.equal(redirectRequests.length, 1);
      assert.equal(redirectRequests[0].search, "");
    }),
  );
});

test("accepts an empty redirects list", async () => {
  const itemsByFeed = fixtures();

  await withMockApi(
    feedHandler(itemsByFeed, ({ feed }) =>
      feed === "redirects"
        ? {
            status: 200,
            body: { success: true, data: { items: [] }, message: "ok" },
          }
        : null,
    ),
    (baseUrl) =>
      withTempDir(async (outDir) => {
        const result = await runFetch(baseUrl, outDir, {
          REQUEST_ATTEMPTS: "1",
          FEED_ATTEMPTS: "1",
        });

        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(readFeed(outDir, "redirects"), []);
      }),
  );
});

test("retries a failed redirects request", async () => {
  const itemsByFeed = fixtures();

  await withMockApi(
    feedHandler(itemsByFeed, ({ feed, count }) =>
      feed === "redirects" && count === 1
        ? { status: 500, body: { success: false } }
        : null,
    ),
    (baseUrl) =>
      withTempDir(async (outDir) => {
        const result = await runFetch(baseUrl, outDir, {
          REQUEST_ATTEMPTS: "2",
          FEED_ATTEMPTS: "1",
        });

        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(readFeed(outDir, "redirects"), REDIRECTS_ITEMS);
      }),
  );
});

test("retries redirects fetch after an invalid response", async () => {
  const itemsByFeed = fixtures();

  await withMockApi(
    feedHandler(itemsByFeed, ({ feed, count }) =>
      feed === "redirects" && count === 1
        ? {
            status: 200,
            body: {
              success: true,
              data: {
                items: [{ resource_type: "news", old_slug: "tanpa-tujuan" }],
              },
              message: "ok",
            },
          }
        : null,
    ),
    (baseUrl) =>
      withTempDir(async (outDir) => {
        const result = await runFetch(baseUrl, outDir, {
          REQUEST_ATTEMPTS: "1",
          FEED_ATTEMPTS: "2",
        });

        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(readFeed(outDir, "redirects"), REDIRECTS_ITEMS);
      }),
  );
});

test("fails closed on invalid redirects responses and preserves prior files", async () => {
  const itemsByFeed = fixtures();
  const invalidBodies = [
    { success: false, data: { items: [] }, message: "no" },
    { success: true, data: { items: "not-an-array" }, message: "ok" },
    { success: true, data: null, message: "ok" },
    { success: true, data: { items: ["not-an-object"] }, message: "ok" },
    {
      success: true,
      data: {
        items: [{ resource_type: "news", old_slug: "tanpa-tujuan" }],
      },
      message: "ok",
    },
    {
      success: true,
      data: {
        items: [{ resource_type: "news", old_slug: "lama", new_slug: 123 }],
      },
      message: "ok",
    },
  ];

  for (const body of invalidBodies) {
    let attempts = 0;
    await withMockApi(
      feedHandler(itemsByFeed, ({ feed }) => {
        if (feed !== "redirects") return null;
        attempts += 1;
        return { status: 200, body };
      }),
      (baseUrl) =>
        withTempDir(async (outDir) => {
          writeSentinels(outDir);
          const result = await runFetch(baseUrl, outDir, {
            REQUEST_ATTEMPTS: "1",
            FEED_ATTEMPTS: "1",
          });

          assert.notEqual(result.status, 0);
          assert.match(result.stderr, /could not fetch a redirects snapshot/);
          assert.equal(attempts, 1);
          for (const feed of Object.keys(FEEDS)) {
            assert.deepEqual(readFeed(outDir, feed), SENTINEL);
          }
          assert.deepEqual(readFeed(outDir, "redirects"), REDIRECTS_SENTINEL);
        }),
    );
  }
});

test("fails closed without partial output when redirects fetch fails", async () => {
  const itemsByFeed = fixtures();

  await withMockApi(
    feedHandler(itemsByFeed, ({ feed }) =>
      feed === "redirects" ? { status: 500, body: { success: false } } : null,
    ),
    (baseUrl) =>
      withTempDir(async (outDir) => {
        const result = await runFetch(baseUrl, outDir, {
          REQUEST_ATTEMPTS: "1",
          FEED_ATTEMPTS: "1",
        });

        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /could not fetch a redirects snapshot/);
        assert.equal(existsSync(join(outDir, "redirects.json")), false);
        assert.equal(existsSync(join(outDir, "news.json")), false);
      }),
  );
});

test("strips internal_contact from business items before writing", async () => {
  const itemsByFeed = fixtures();
  const withPrivateFields = (items) =>
    items.map((item) => ({
      ...item,
      products_services: `Produk ${item.name}`,
      internal_contact: "SECRET-INTERNAL",
    }));

  await withMockApi(
    feedHandler(itemsByFeed, ({ feed, page, limit }) =>
      feed === "business"
        ? {
            status: 200,
            body: pageBody(
              withPrivateFields(
                itemsByFeed.business.slice((page - 1) * limit, page * limit),
              ),
              itemsByFeed.business.length,
              page,
              limit,
            ),
          }
        : null,
    ),
    (baseUrl) =>
      withTempDir(async (outDir) => {
        const result = await runFetch(baseUrl, outDir, {
          REQUEST_ATTEMPTS: "1",
          FEED_ATTEMPTS: "1",
        });

        assert.equal(result.status, 0, result.stderr);
        const businesses = readFeed(outDir, "business");
        assert.deepEqual(
          businesses,
          itemsByFeed.business.map((item) => ({
            ...item,
            products_services: `Produk ${item.name}`,
          })),
        );
        for (const business of businesses) {
          assert.equal("internal_contact" in business, false);
          assert.ok(business.products_services.startsWith("Produk business-"));
        }
        const raw = readFileSync(join(outDir, "business.json"), "utf8");
        assert.doesNotMatch(raw, /internal_contact|SECRET-INTERNAL/);
      }),
  );
});

test("retries when total changes between pages", async () => {
  const itemsByFeed = fixtures();

  await withMockApi(
    feedHandler(itemsByFeed, ({ feed, count, page, limit }) => {
      if (feed !== "news" || count !== 2) return null;
      const items = itemsByFeed.news.slice((page - 1) * limit, page * limit);
      return { status: 200, body: pageBody(items, 4, page, limit) };
    }),
    (baseUrl) =>
      withTempDir(async (outDir) => {
        const result = await runFetch(baseUrl, outDir, {
          REQUEST_ATTEMPTS: "1",
          FEED_ATTEMPTS: "2",
        });

        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(readFeed(outDir, "news"), itemsByFeed.news);
      }),
  );
});

test("retries when offset drift duplicates an item with an unchanged total", async () => {
  const itemsByFeed = fixtures();

  await withMockApi(
    feedHandler(itemsByFeed, ({ feed, count, page, limit }) => {
      if (feed !== "news" || count !== 2) return null;
      return {
        status: 200,
        body: pageBody(
          [itemsByFeed.news[1], itemsByFeed.news[2]],
          5,
          page,
          limit,
        ),
      };
    }),
    (baseUrl) =>
      withTempDir(async (outDir) => {
        const result = await runFetch(baseUrl, outDir, {
          REQUEST_ATTEMPTS: "1",
          FEED_ATTEMPTS: "2",
        });

        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(readFeed(outDir, "news"), itemsByFeed.news);
      }),
  );
});

test("fails closed when an item has no unique key", async () => {
  const itemsByFeed = fixtures();
  const requests = [];

  await withMockApi(
    feedHandler(
      itemsByFeed,
      ({ feed, count, page, limit }) => {
        if (feed !== "business" || count !== 2) return null;
        const items = itemsByFeed.business
          .slice((page - 1) * limit, page * limit)
          .map((item, index) => (index === 1 ? { ...item, name: "" } : item));
        return { status: 200, body: pageBody(items, 5, page, limit) };
      },
      requests,
    ),
    (baseUrl) =>
      withTempDir(async (outDir) => {
        writeSentinels(outDir);
        const result = await runFetch(baseUrl, outDir, {
          REQUEST_ATTEMPTS: "1",
          FEED_ATTEMPTS: "1",
        });

        assert.notEqual(result.status, 0);
        assert.match(
          result.stderr,
          /could not fetch a complete business snapshot/,
        );
        assert.ok(requests.some((request) => request.feed === "business"));
        for (const feed of Object.keys(FEEDS)) {
          assert.deepEqual(readFeed(outDir, feed), SENTINEL);
        }
      }),
  );
});

test("fails closed when an item is not an object", async () => {
  const itemsByFeed = fixtures();
  const requests = [];

  await withMockApi(
    feedHandler(
      itemsByFeed,
      ({ feed, count, page, limit }) => {
        if (feed !== "news" || count !== 2) return null;
        const items = itemsByFeed.news.slice((page - 1) * limit, page * limit);
        items[1] = "not-an-object";
        return { status: 200, body: pageBody(items, 5, page, limit) };
      },
      requests,
    ),
    (baseUrl) =>
      withTempDir(async (outDir) => {
        writeSentinel(outDir);
        const result = await runFetch(baseUrl, outDir, {
          REQUEST_ATTEMPTS: "1",
          FEED_ATTEMPTS: "1",
        });

        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /could not fetch a complete news snapshot/);
        assert.ok(requests.some((request) => request.feed === "news"));
        assert.deepEqual(readFeed(outDir, "news"), SENTINEL);
        assert.equal(existsSync(join(outDir, "gallery.json")), false);
      }),
  );
});

test("fails closed when MAX_PAGES is not a positive integer", async () => {
  const itemsByFeed = fixtures();

  await withMockApi(feedHandler(itemsByFeed), (baseUrl) =>
    withTempDir(async (outDir) => {
      writeSentinel(outDir);
      const result = await runFetch(baseUrl, outDir, {
        MAX_PAGES: "0",
        REQUEST_ATTEMPTS: "1",
        FEED_ATTEMPTS: "1",
      });

      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /MAX_PAGES must be a positive integer/);
      assert.deepEqual(readFeed(outDir, "news"), SENTINEL);
    }),
  );
});

test("fails closed when requests keep failing", async () => {
  const itemsByFeed = fixtures();
  const requests = [];

  await withMockApi(
    feedHandler(
      itemsByFeed,
      ({ feed }) =>
        feed === "news" ? { status: 500, body: { success: false } } : null,
      requests,
    ),
    (baseUrl) =>
      withTempDir(async (outDir) => {
        writeSentinel(outDir);
        const result = await runFetch(baseUrl, outDir, {
          REQUEST_ATTEMPTS: "2",
          FEED_ATTEMPTS: "1",
        });

        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /could not fetch a complete news snapshot/);
        assert.ok(requests.some((request) => request.feed === "news"));
        assert.deepEqual(readFeed(outDir, "news"), SENTINEL);
      }),
  );
});
