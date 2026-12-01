// Screenshots für die README (npm run screenshots). Nutzt denselben Testserver wie die
// Browser-Tests, aber mit Beispieldaten, siehe test/screenshots/screenshots.spec.ts.
import { defineConfig } from "@playwright/test";
import base from "./playwright.config.ts";

export default defineConfig({
  ...base,
  testDir: "test/screenshots",
  retries: 0,
  reporter: "list",
  projects: [
    {
      name: "chromium",
      use: {
        browserName: "chromium",
        // Vollwertiges Chromium statt Headless-Shell: nur dann zeigen Datumsfelder deutsches Format
        channel: "chromium",
        launchOptions: {
          args: ["--lang=de-DE"],
          env: { ...process.env, LANGUAGE: "de" },
        },
      },
    },
  ],
});
