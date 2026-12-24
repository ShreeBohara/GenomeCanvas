import { defineConfig, devices } from "@playwright/test";

// A worktree running beside another sets GC_PREVIEW_PORT, so its tests can never
// reuse a server that is serving a different checkout's build.
const PORT = Number(process.env.GC_PREVIEW_PORT ?? 4173);

// The longest any one wait may take: an assertion, a click, a page load, the
// server's start. No test sets a limit of its own. The map is drawn in software
// here, often on a busy computer, and a wait ends as soon as its condition holds,
// so a long limit costs a good run nothing. A map that never draws fails within it.
const WAIT_MS = 90_000;

export default defineConfig({
  testDir: "e2e",
  // Concurrent software-rendered maps compete for the same CPU on a shared development machine.
  workers: process.env.CI ? "50%" : 1,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // A broken app fails test after test, each only once a wait has run out. On CI
  // the run stops after a handful, so that the job ends, and says what failed,
  // well inside its own time limit.
  maxFailures: process.env.CI ? 5 : 0,
  // Room for several such waits in one test.
  timeout: 4 * WAIT_MS,
  expect: { timeout: WAIT_MS },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    actionTimeout: WAIT_MS,
    navigationTimeout: WAIT_MS,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          // Software WebGL, so the suite runs where there is no GPU: headless
          // Chromium on macOS and CI runners. SwiftShader through ANGLE; Chromium
          // 120 and later refuse that fallback unless it is asked for by name.
          // The same flags version 1 needed (commit beb2aab on main).
          args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        },
      },
    },
  ],
  // The built app and its Worker, served together by the local Workers runtime,
  // as they will be deployed. `vite build` must have run first.
  webServer: {
    command: `vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: WAIT_MS,
  },
});
