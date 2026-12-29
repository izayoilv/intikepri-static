import { describe, expect, it } from "bun:test";

import worker from "../../worker/index";

function createEnv(
  onFetch: (request: Request) => Response | Promise<Response>,
) {
  return {
    ASSETS: {
      fetch: async (request: Request) => onFetch(request),
    },
  };
}

describe("production static Worker", () => {
  it("redirects www requests to the apex host preserving path and query", async () => {
    const assetsCalls: string[] = [];
    const response = await worker.fetch(
      new Request("https://www.intikepri.com/berita/?q=1"),
      createEnv((request) => {
        assetsCalls.push(request.url);
        return new Response("asset");
      }),
    );

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(
      "https://intikepri.com/berita/?q=1",
    );
    expect(assetsCalls).toEqual([]);
  });

  it("redirects trailing-dot www hostnames", async () => {
    const response = await worker.fetch(
      new Request("https://www.intikepri.com./tentang-kami/"),
      createEnv(() => new Response("asset")),
    );

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(
      "https://intikepri.com/tentang-kami/",
    );
  });

  it("serves apex requests from static assets", async () => {
    const assetsCalls: string[] = [];
    const response = await worker.fetch(
      new Request("https://intikepri.com/berita/", {
        headers: { Accept: "text/html" },
      }),
      createEnv((request) => {
        assetsCalls.push(request.url);
        return new Response("<html>ok</html>", {
          headers: { "Content-Type": "text/html" },
        });
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("<html>ok</html>");
    expect(assetsCalls).toEqual(["https://intikepri.com/berita/"]);
  });
});
