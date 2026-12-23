// The focus command: one path for a search result, a click, a key and a link.
import { expect, type Page, test } from "@playwright/test";
import { cameraOf, openAtlas, settled } from "./helpers.js";
import { cameraMoment, expectSteady, momentsDuring } from "./move-frames.js";
import { isPlacedRow, loneliestRow, readBuiltRelease, rowOf } from "./release.js";

const release = readBuiltRelease();
const TP53 = "P04637";
const TITIN = "Q8WZ42";

test("finds TP53 from the keyboard: focused, in the address, restored on reload, undone by Back", async ({
  page,
}) => {
  const canvas = await openAtlas(page);
  const before = await cameraOf(canvas);
  const find = page.getByLabel("Find a protein");
  await expect(find).toBeEnabled();
  await find.focus();
  await page.keyboard.type("TP53");
  await expect(page.getByTestId("find-announcement")).toContainText(/match/);
  await expect(page.getByRole("option").first()).toContainText("TP53");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(new RegExp(`[?&]focus=${TP53}`));
  const focused = page.getByTestId("focused");
  await expect(focused.getByRole("heading", { level: 2 })).toHaveText("TP53");
  await expect(focused.getByRole("heading", { level: 2 })).toBeFocused();
  await expect(page.getByTestId("focus-pin")).toBeVisible();
  await expect(page.getByTestId("focus-pin")).toHaveText("TP53");
  await focused.getByText("Where this comes from").click();
  await expect(focused.getByRole("link", { name: TP53, exact: true })).toHaveAttribute(
    "href",
    `https://www.uniprot.org/uniprotkb/${TP53}/entry`,
  );
  await expect(focused).toContainText("Predicted");
  await expect(focused).toContainText("not how reliable it is");
  await expect(focused).toContainText("not yet reviewed by a biologist");
  // The camera went to it: centred on TP53's position, beside the panel.
  await expect.poll(async () => (await cameraOf(canvas))[2]).toBeGreaterThan(before[2]);

  await page.reload();
  await expect(page.getByTestId("focused").getByRole("heading", { level: 2 })).toHaveText("TP53");

  await page.goBack();
  await expect(page).not.toHaveURL(/focus=/);
  await expect(page.getByTestId("focused")).toHaveCount(0);
});

test("finds titin: it is not on the map, the release says why, and the camera stays", async ({
  page,
}) => {
  const canvas = await openAtlas(page);
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
  // Somewhere on the map, as a reader looking around would be.
  const whole = await cameraOf(canvas);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(() => cameraOf(canvas)).not.toEqual(whole);
  await settled(canvas);
  const before = await cameraOf(canvas);
  await page.getByLabel("Find a protein").fill(TITIN);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`focus=${TITIN}`));
  const reason = release.unplaced.find((u) => u.accession === TITIN)?.reason ?? "";
  const note = page.getByTestId("not-on-map");
  await expect(note).toContainText("Not on the map.");
  await expect(note).toContainText(reason);
  await expect(page.getByTestId("focus-pin")).toBeHidden();
  await page.waitForTimeout(500);
  expect(await cameraOf(canvas)).toEqual(before);
});

test("refuses, in plain words, an address that focuses an identifier not in the release", async ({
  page,
}) => {
  // P00698 is chicken lysozyme C (LYSC_CHICK): a well-formed accession that no
  // release of human proteins can hold, whichever profile is loaded.
  await openAtlas(page, "/?focus=P00698");
  await expect(page.getByTestId("refused")).toHaveText(
    "No protein with the identifier P00698 is in this release, so nothing is focused.",
  );
  await expect(page.getByTestId("focused")).toHaveCount(0);
});

test("refuses an address that names more than one protein, and says so", async ({ page }) => {
  await openAtlas(page, "/?focus=P04637&focus=Q8WZ42");
  await expect(page.getByTestId("refused")).toHaveText(
    "2 proteins were named, and a focus takes one, so nothing is focused.",
  );
  await expect(page.getByTestId("focused")).toHaveCount(0);
});

test("refuses an address whose identifier is not an accession at all", async ({ page }) => {
  await openAtlas(page, "/?focus=describe");
  await expect(page.getByTestId("refused")).toContainText("“describe” is not a UniProt accession");
  await expect(page.getByTestId("focused")).toHaveCount(0);
});

test("a click on a point focuses that protein, through the address", async ({ page }) => {
  const canvas = await openAtlas(page);
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
  const row = loneliestRow(release);
  const [cx, cy, zoom] = await cameraOf(canvas);
  const box = await canvas.boundingBox();
  if (box === null) throw new Error("the canvas has no box");
  await page.mouse.click(
    box.x + ((release.x[row] as number) - cx) * zoom + box.width / 2,
    box.y + box.height / 2 - ((release.y[row] as number) - cy) * zoom,
  );
  const protein = release.proteins[row];
  await expect(page).toHaveURL(new RegExp(`focus=${protein?.accession}`));
  await expect(page.getByTestId("focused")).toContainText(protein?.accession ?? "");
});

test("Enter on the map focuses the protein nearest the centre", async ({ page }) => {
  await openAtlas(page);
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
  await page.getByRole("application").focus();
  await page.keyboard.press("ArrowLeft");
  // Wait, as a screen reader user would, until the protein at the centre is read out.
  await expect(page.getByTestId("centre-announcement")).not.toBeEmpty();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/focus=[A-Z0-9]+/);
  const accession = new URL(page.url()).searchParams.get("focus") ?? "";
  expect(isPlacedRow(release, rowOf(release, accession))).toBe(true);
  await expect(page.getByTestId("focused")).toContainText(accession);
});

/** Every camera from the whole map to TP53, chosen by name in the search. */
async function camerasToTp53(page: Page) {
  const canvas = await openAtlas(page);
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
  await page.getByLabel("Find a protein").fill("TP53");
  return momentsDuring(
    page,
    cameraMoment(canvas),
    () => page.keyboard.press("Enter"),
    async () => new URL(page.url()).searchParams.get("focus") === TP53,
  );
}

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the camera jumps to a focused protein instead of moving", async ({ page }) => {
    await page.clock.install();
    const cameras = await camerasToTp53(page);
    await expect(page).toHaveURL(/focus=P04637/);
    // Where it was and where it ends, and nothing in between.
    expect(cameras).toHaveLength(2);
  });
});

test.describe("without reduced motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("the camera moves to a focused protein through the frames in between", async ({ page }) => {
    await page.clock.install();
    await page.emulateMedia({ reducedMotion: "reduce" });
    const jumped = await camerasToTp53(page);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const animated = await camerasToTp53(page);
    await expect(page).toHaveURL(/focus=P04637/);
    expectSteady(animated);
    expect(animated.at(-1)).toEqual(jumped.at(-1));
  });
});

test("scrolls the active keyboard search result into the list's visible area", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openAtlas(page);
  const search = page.getByRole("combobox");
  await expect(search).toBeEnabled();
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
  await search.fill("a");
  const last = page.getByRole("option").last();
  const results = page.getByRole("listbox");
  const box = await results.boundingBox();
  if (!box) throw new Error("No search results");
  const bottom = box.y + box.height;
  expect((await last.boundingBox())?.y).toBeGreaterThanOrEqual(bottom);
  for (let i = 1; i < (await page.getByRole("option").count()); i++)
    await search.press("ArrowDown");
  await expect(last).toHaveAttribute("aria-selected", "true");
  await expect
    .poll(async () => {
      const option = await last.boundingBox();
      return option ? Math.round(option.y + option.height) : Infinity;
    })
    .toBeLessThanOrEqual(Math.ceil(bottom));
});
