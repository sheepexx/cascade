import { defineConfig } from "@playwright/test";
import config from "./playwright.config";

/** Canvas-only fixtures do not need to boot or shut down a Postgres backend. */
export default defineConfig({
  ...config,
  globalSetup: undefined,
  testMatch: "editorComments.spec.ts",
});
