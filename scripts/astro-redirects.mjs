import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { toRedirectLines } from "../src/lib/redirects.ts";

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

export default function astroRedirects() {
  let root = process.cwd();

  return {
    name: "astro-redirects",
    hooks: {
      "astro:config:setup": ({ config }) => {
        root = fileURLToPath(config.root);
      },
      "astro:build:done": ({ dir, logger }) => {
        const source = path.join(root, "src", "data", "redirects.json");
        let raw = null;

        try {
          raw = fs.readFileSync(source, "utf-8");
        } catch (error) {
          if (error?.code !== "ENOENT") {
            logger.warn(
              `Could not read redirects data: ${errorMessage(error)}; emitting empty _redirects`,
            );
          }
        }

        let items = [];
        if (raw !== null) {
          try {
            items = JSON.parse(raw);
          } catch (error) {
            logger.warn(
              `Invalid redirects JSON: ${errorMessage(error)}; emitting empty _redirects`,
            );
          }
        }

        const lines = toRedirectLines(items);
        const output = path.join(fileURLToPath(dir), "_redirects");
        fs.writeFileSync(
          output,
          lines.length > 0 ? `${lines.join("\n")}\n` : "",
        );
      },
    },
  };
}
