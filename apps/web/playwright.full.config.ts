// The browser tests against the whole proteome, `atlas-full`, run on this
// machine only: `corepack pnpm e2e:full` after `corepack pnpm forge:full`.
// Not part of check:all or CI, which never wait on the full build.
import { defineConfig } from "@playwright/test";
import base from "./playwright.config.js";

export default defineConfig({
  ...base,
  testDir: "e2e-full",
  fullyParallel: false,
  workers: 1,
});
