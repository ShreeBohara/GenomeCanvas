import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { instancesDrawn } from "./helpers.js";
import { readBuiltFile, readBuiltRelease } from "./release.js";

// A disposable local bucket can exercise this same test after two actual uploads.
const publishedProfile = process.env.GC_RETAINED_PROFILE;
if (publishedProfile !== undefined && !["atlas-sample", "atlas-full"].includes(publishedProfile)) {
  throw new Error("GC_RETAINED_PROFILE must be atlas-sample or atlas-full");
}
const profile = publishedProfile ?? "atlas-sample";
const bytes = readBuiltFile("manifest.json", profile);
const digest = createHash("sha256").update(bytes).digest("hex");
const folder = `/release/${profile}/`;
const current = "/release/atlas-sample/manifest.json";
const archived = `${folder}manifest.${digest}.json`;
const step = `/?trail=p53-titin&step=titin&release=${digest}`;

test("the retained manifest serves the exact edition with immutable range and revalidation headers", async ({
  request,
}) => {
  const first = await request.get(archived);
  expect(first.status()).toBe(200);
  expect(await first.body()).toEqual(bytes);
  expect(first.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
  expect(first.headers()["content-type"]).toContain("application/json");
  const etag = first.headers().etag;
  expect(etag).toMatch(/^".+"$/);
  const unchanged = await request.head(archived, { headers: { "If-None-Match": etag as string } });
  expect(unchanged.status()).toBe(304);
  const range = await request.get(archived, { headers: { Range: "bytes=3-11" } });
  expect(range.status()).toBe(206);
  expect(range.headers()["content-range"]).toBe(`bytes 3-11/${bytes.byteLength}`);
  expect(await range.body()).toEqual(bytes.subarray(3, 12));
});

test("a fresh reader follows archived evidence then returns to the changed current edition", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  if (publishedProfile === undefined) {
    await page.route(`**${current}`, (route) =>
      route.fulfill({
        contentType: "application/json",
        body: Buffer.concat([bytes, Buffer.from("\n")]),
      }),
    );
  } else {
    const alias = await page.request.get(`${folder}manifest.json`);
    expect(alias.ok()).toBe(true);
    const changed = await alias.json();
    expect(changed.files.unplaced.path).not.toBe(
      JSON.parse(bytes.toString("utf8")).files.unplaced.path,
    );
    const nextPin = createHash("sha256")
      .update(await alias.body())
      .digest("hex");
    const nextArchive = await page.request.get(`${folder}manifest.${nextPin}.json`);
    expect(await nextArchive.body()).toEqual(await alias.body());
  }
  await page.goto(step);
  await expect(page.getByRole("heading", { name: "Why titin has no position" })).toBeVisible();
  expect(requests).toContain(archived);
  expect(requests).not.toContain(`${folder}manifest.json`);
  expect(requests).not.toContain(current);
  expect(requests).toContain(`${folder}${JSON.parse(bytes.toString("utf8")).files.unplaced.path}`);
  await page.getByText("Evidence and sources", { exact: true }).click();
  await expect(page.getByRole("link", { name: "Release manifest" })).toHaveAttribute(
    "href",
    new URL(archived, page.url()).href,
  );
  if (profile === "atlas-full") {
    await expect(page.getByRole("combobox")).toHaveCount(0);
    const surface = page.getByRole("application");
    await expect.poll(() => instancesDrawn(surface.locator("canvas"))).toBeGreaterThan(0);
    await page.keyboard.press("Tab");
    await surface.focus();
    await surface.press("ArrowRight");
    const announcement = page.getByTestId("centre-announcement");
    await expect(announcement).not.toHaveText("");
    const symbol = (await announcement.textContent())?.split(",")[0];
    const selected = readBuiltRelease("atlas-full").proteins.find(
      (p) => (p.gene_symbol ?? p.accession) === symbol,
    );
    expect(selected).toBeDefined();
    expect(
      readBuiltRelease("atlas-sample").proteins.some((p) => p.accession === selected?.accession),
    ).toBe(false);
    await surface.press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: "linked edition" })).toBeVisible();
    expect(new URL(page.url()).searchParams.get("focus")).toBeNull();
    await page.getByRole("button", { name: "Search the current atlas" }).click();
    await expect(page.getByRole("combobox")).toBeFocused();
  } else {
    const search = page.getByRole("combobox");
    await search.fill("P04637");
    await search.press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: "linked edition" })).toBeVisible();
    expect(new URL(page.url()).searchParams.get("focus")).toBeNull();
    await page.getByRole("button", { name: /Return to atlas/ }).click();
  }
  await expect(page.getByRole("combobox")).toBeEnabled();
  await expect(page.getByRole("link", { name: /Follow p53 and titin/ })).toHaveCount(0);
  expect(requests).toContain(current);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Why titin has no position" })).toBeVisible();
});

test("matching warm entry keeps its canvas and reads only the retained citation", async ({
  page,
}) => {
  // This case deliberately opens the ordinary sample on edition A.
  const sample = readBuiltFile("manifest.json");
  await page.route(`**${current}`, (route) =>
    route.fulfill({ contentType: "application/json", body: sample }),
  );
  await page.goto("/");
  await expect(page.getByRole("combobox")).toBeEnabled();
  const canvas = await page.locator("canvas").first().elementHandle();
  const paths: string[] = [];
  page.on("request", (request) => paths.push(new URL(request.url()).pathname));
  await page.getByRole("link", { name: /Follow p53 and titin/ }).click();
  await expect(page.getByRole("heading", { name: "Why p53 has a position" })).toBeVisible();
  expect(await canvas?.evaluate((el) => el.isConnected)).toBe(true);
  const citation = createHash("sha256").update(sample).digest("hex");
  expect(paths.filter((path) => path.startsWith("/release/"))).toEqual([
    `/release/atlas-sample/manifest.${citation}.json`,
  ]);
  await page.getByRole("combobox").fill("P04637");
  await page.getByRole("combobox").press("Enter");
  await expect(page).toHaveURL(/\?focus=P04637$/);
});

test("a pre-retention source link still opens the verified bytes after its alias changes", async ({
  page,
}) => {
  let later = false;
  await page.route(`**${archived}`, (route) => route.fulfill({ status: 404, body: "" }));
  await page.route(`**${folder}manifest.json`, (route) =>
    route.fulfill({
      contentType: "application/json",
      body: later ? Buffer.concat([bytes, Buffer.from("\n")]) : bytes,
    }),
  );
  await page.goto(step);
  await expect(page.getByRole("heading", { name: "Why titin has no position" })).toBeVisible();
  later = true;
  await page.getByText("Evidence and sources", { exact: true }).click();
  const snapshot = await page.getByRole("link", { name: "Release manifest" }).getAttribute("href");
  expect(snapshot).toMatch(/^blob:/);
  const opened = await page.evaluate(
    async (href) => Array.from(new Uint8Array(await (await fetch(href)).arrayBuffer())),
    snapshot as string,
  );
  expect(Buffer.from(opened)).toEqual(bytes);
});
