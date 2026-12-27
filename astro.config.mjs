import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import icon from "astro-icon";

import astroRedirects from "./scripts/astro-redirects.mjs";

export default defineConfig({
  site: "https://intikepri.com",
  output: "static",
  trailingSlash: "always",
  build: {
    format: "directory",
  },
  integrations: [
    icon({
      include: {
        "simple-icons": ["*"],
        lucide: ["*"],
      },
    }),
    astroRedirects(),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
