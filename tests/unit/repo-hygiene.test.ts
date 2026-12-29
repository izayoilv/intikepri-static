import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "bun:test";

const ROOT = path.resolve(import.meta.dir, "../..");

function read(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

function sourceFiles(dir: string): string[] {
  const full = path.join(ROOT, dir);
  if (!existsSync(full)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(full)) {
    const child = path.join(full, entry);
    if (statSync(child).isDirectory()) {
      files.push(...sourceFiles(path.relative(ROOT, child)));
    } else if (/\.(?:astro|css|tsx|ts|mjs|js|json)$/.test(entry)) {
      files.push(child);
    }
  }
  return files;
}

describe("repository hygiene", () => {
  it("removes old Next/React source and configuration files", () => {
    const removed = [
      "src/app",
      "src/lib/use-dialog-focus.ts",
      "src/lib/use-now.ts",
      "src/lib/use-reveal.ts",
      "next.config.ts",
      "next-env.d.ts",
      "postcss.config.mjs",
      "SECURITY-CHANGES.md",
      "components.json",
    ];
    for (const relative of removed) {
      expect(existsSync(path.join(ROOT, relative)), relative).toBe(false);
    }
    const remainingTsx = sourceFiles("src").filter((file) =>
      file.endsWith(".tsx"),
    );
    expect(remainingTsx).toEqual([]);
  });

  it("package.json uses ESM and drops unused React/Next/builder deps", () => {
    const pkg = JSON.parse(read("package.json")) as {
      type?: string;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(pkg.type).toBe("module");
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const removed of [
      "@base-ui/react",
      "@icons-pack/react-simple-icons",
      "@tailwindcss/postcss",
      "@tiptap/extension-text-style",
      "@types/react",
      "@types/react-dom",
      "class-variance-authority",
      "clsx",
      "eslint-config-next",
      "gsap",
      "html-react-parser",
      "lucide-react",
      "next",
      "react",
      "react-dom",
      "shadcn",
      "tailwind-merge",
      "tw-animate-css",
    ]) {
      expect(all[removed], removed).toBeUndefined();
    }
    for (const kept of [
      "astro",
      "astro-icon",
      "@tailwindcss/vite",
      "tailwindcss",
      "fuse.js",
      "isomorphic-dompurify",
      "@tiptap/html",
      "@tiptap/core",
      "@fontsource-variable/inter",
      "@fontsource-variable/playfair-display",
      "@iconify-json/lucide",
      "@iconify-json/simple-icons",
      "wrangler",
    ]) {
      expect(all[kept], kept).toBeTruthy();
    }
  });

  it("source has no old framework imports or TSX references", () => {
    for (const file of sourceFiles("src")) {
      const content = readFileSync(file, "utf8");
      const relative = path.relative(ROOT, file);
      expect(content, relative).not.toMatch(
        /from\s+["'](?:next\/|react(?:\/|["'])|lucide-react|@icons-pack|@base-ui|@\/lib\/use-)/,
      );
      expect(content, relative).not.toMatch(/\.tsx\b/);
    }
  });

  it("deployment config and docs are Astro-only", () => {
    const headers = read("public/_headers");
    expect(headers).toContain("/_astro/*");
    expect(headers).not.toContain("/_next");
    const dockerfile = read("Dockerfile");
    expect(dockerfile).toContain("FROM oven/bun:1.5.0-alpine AS builder");
    expect(dockerfile).toContain("bun install --frozen-lockfile");
    expect(dockerfile).toContain("bun run build");
    expect(dockerfile).not.toMatch(/\bnext\b|pnpm/i);
    const configToml = read("config.toml");
    expect(configToml).toContain("/_astro/**");
    expect(configToml).not.toContain("/_next");
    const woodpecker = read(".woodpecker/build.yml");
    expect(woodpecker).toContain("astro.config.mjs");
    expect(woodpecker).not.toContain("next.config.ts");
    expect(woodpecker).not.toContain("postcss.config.mjs");
    const workflow = read(".github/workflows/cms-rebuild.yml");
    for (const command of [
      "bun install --frozen-lockfile",
      "bun run test:fetch",
      "bun run test:unit",
      "bun run lint",
      "bun run typecheck",
      "bun run build",
      "bun run deploy:production",
      "bun run smoke:production",
    ]) {
      expect(workflow, command).toContain(command);
    }
    const readme = read("README.md");
    expect(readme).toContain("Astro");
    expect(readme).toContain("Bun");
    expect(readme).not.toMatch(/\bnext\b/i);
    for (const relative of [
      "eslint.config.mjs",
      "tsconfig.json",
      ".gitignore",
      ".dockerignore",
      "scripts/verify-staging-static.sh",
    ]) {
      expect(read(relative), relative).not.toMatch(/\bnext\b/i);
    }
  });
});
