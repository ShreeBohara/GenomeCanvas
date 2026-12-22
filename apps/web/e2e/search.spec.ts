import { expect, test } from "@playwright/test";
import { openAtlas } from "./helpers.js";
import { type BuiltOtherName, readBuiltRelease, readOtherNames } from "./release.js";

const release = readBuiltRelease();
const otherNames = readOtherNames(release);
const otherNamesPath = release.manifest.files["other-names"]?.path as string;

/** A short name of one protein of the sample only, in no symbol or full name of the sample. */
function nameOnlyOthersKnow(): BuiltOtherName {
  const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
  const shown = release.proteins.map((p) => letters(`${p.gene_symbol} ${p.name} ${p.accession}`));
  const found = otherNames.find(
    ({ row, name, of }) =>
      of === "protein" &&
      /^[A-Z][A-Z0-9]{3,7}$/.test(name) &&
      !shown.some((text) => text.includes(letters(name))) &&
      !otherNames.some((other) => other.row !== row && letters(other.name).includes(letters(name))),
  );
  if (found === undefined) throw new Error("the sample has no name for this test");
  return found;
}

test("finds a protein by another name, says so, and reads those names only for a search", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  const fetched = () => asked.filter((path) => path.endsWith(`/${otherNamesPath}`)).length;
  await openAtlas(page);
  const search = page.getByRole("combobox", { name: "Find a protein" });
  await expect(search).toBeEnabled();
  await page.waitForLoadState("networkidle");
  expect(fetched()).toBe(0);

  const { row, name, sources } = nameOnlyOthersKnow();
  const protein = release.proteins[row];
  if (protein === undefined) throw new Error("no such row");
  await search.fill(name.toLowerCase());
  const option = page.getByRole("option", { selected: true });
  await expect(option).toContainText(protein.accession);
  await expect(option).toContainText(`also called ${name}`);
  await expect(option).toContainText(`Curated · ${sources.join(", ")}`);
  expect(fetched()).toBe(1);

  // A protein found by its own symbol says nothing of other names.
  await search.fill(protein.gene_symbol ?? protein.accession);
  await expect(option).toContainText(protein.accession);
  await expect(option).not.toContainText("also called");
  await search.blur();
  await search.focus();
  expect(fetched()).toBe(1);

  await search.fill(name);
  await search.press("Enter");
  await expect(page).toHaveURL(new RegExp(`[?&]focus=${protein.accession}`));
});

test("says that a protein contains a part, and does not call it by the part's name", async ({
  page,
}) => {
  const shown = new Set(release.proteins.flatMap((p) => [p.gene_symbol, p.name]));
  const part = otherNames.find(
    ({ row, name, of }) =>
      of === "part" &&
      name.length > 8 &&
      !shown.has(name) &&
      !otherNames.some((other) => other.row !== row && other.name === name),
  );
  if (part === undefined) throw new Error("the sample has no part for this test");
  await openAtlas(page);
  const search = page.getByRole("combobox", { name: "Find a protein" });
  await expect(search).toBeEnabled();
  await search.fill(part.name);
  const option = page.getByRole("option", { selected: true });
  await expect(option).toContainText(release.proteins[part.row]?.accession as string);
  await expect(option).toContainText(`contains ${part.name}`);
  await expect(option).toContainText(`Curated · ${part.sources.join(", ")}`);
  await expect(option).not.toContainText("also called");
});

test("shows how many proteins match when the list is cut short", async ({ page }) => {
  await openAtlas(page);
  const search = page.getByRole("combobox", { name: "Find a protein" });
  await expect(search).toBeEnabled();
  await search.fill("protein");
  const spoken = page.getByTestId("find-announcement");
  await expect(spoken).toContainText("the first 8 are listed");
  await expect(page.getByTestId("find-count")).toBeInViewport();
  // Read together: both grow when the other names arrive.
  const totals = () =>
    page.evaluate(() => {
      const text = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.textContent;
      return {
        spoken: /^([\d,]+) proteins match/.exec(text("find-announcement") ?? "")?.[1],
        shown: /^First 8 of ([\d,]+) matching proteins$/.exec(text("find-count") ?? "")?.[1],
      };
    });
  const { spoken: total, shown } = await totals();
  expect(shown).toBeDefined();
  expect(shown).toBe(total);

  await search.fill("titin");
  await expect(page.getByRole("option", { selected: true })).toContainText("Q8WZ42");
  await expect(page.getByTestId("find-count")).toHaveCount(0);
});

test("searches by symbol and full name when the other names do not arrive", async ({ page }) => {
  let fail = true;
  await page.route(`**/${otherNamesPath}*`, (route) =>
    fail ? route.abort("failed") : route.continue(),
  );
  await openAtlas(page);
  const search = page.getByRole("combobox", { name: "Find a protein" });
  await expect(search).toBeEnabled();
  const { row, name } = nameOnlyOthersKnow();
  await search.fill(name);
  await expect(page.getByText("The other names proteins go by did not arrive.")).toHaveCount(2);
  await search.fill("titin");
  await expect(page.getByRole("option", { selected: true })).toContainText("Q8WZ42");

  // Coming back to the field asks again.
  fail = false;
  await search.blur();
  await search.focus();
  await search.fill(name);
  await expect(page.getByRole("option", { selected: true })).toContainText(
    release.proteins[row]?.accession as string,
  );
});

test("keeps the reader's place in the list when the other names arrive", async ({ page }) => {
  let arrive: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  await page.route(`**/${otherNamesPath}*`, async (route) => {
    await held;
    await route.continue();
  });
  await openAtlas(page);
  const search = page.getByRole("combobox", { name: "Find a protein" });
  await expect(search).toBeEnabled();
  await search.fill("p53");
  const selected = page.getByRole("option", { selected: true });
  await search.press("ArrowDown");
  await expect(selected).toContainText("Q12888");
  arrive();
  await expect(page.getByRole("option").first()).toContainText("also called P53");
  await expect(selected).toContainText("Q12888");
});

test("composition Enter leaves the query and selected protein alone", async ({ page }) => {
  await openAtlas(page);
  const search = page.getByRole("combobox", { name: "Find a protein" });
  await expect(search).toBeEnabled();
  await search.fill("titin");
  await search.press("Enter");
  await expect(page).toHaveURL(/[?&]focus=Q8WZ42/);

  await search.fill("p53");
  const active = page.getByRole("option", { selected: true });
  await expect(active).toContainText("P04637");
  await search.dispatchEvent("keydown", { key: "Enter", code: "Enter", isComposing: true });
  await expect(page).toHaveURL(/[?&]focus=Q8WZ42/);
  await expect(search).toHaveValue("p53");
  await expect(active).toContainText("P04637");

  await search.press("Enter");
  await expect(page).toHaveURL(/[?&]focus=P04637/);
});

test.describe("with a short visual viewport", () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test("keeps the active protein identity visible when its full row cannot fit", async ({
    page,
  }) => {
    await openAtlas(page);
    const search = page.getByRole("combobox", { name: "Find a protein" });
    await expect(search).toBeEnabled();
    await search.fill("a");
    const results = page.getByRole("listbox", { name: "Search results" });
    await expect(results.getByRole("option").nth(2)).toBeVisible();

    await page.evaluate(() => {
      const viewport = window.visualViewport;
      if (viewport === null) throw new Error("No visual viewport");
      // The frame's bar puts the search 30 px higher than the old masthead did, so
      // the window is 30 px shorter to leave the list the same room: less than a row.
      Object.defineProperty(viewport, "height", { configurable: true, value: 130 });
      viewport.dispatchEvent(new Event("resize"));
    });
    await search.press("ArrowDown");
    await search.press("ArrowDown");
    await expect(results.getByRole("option").nth(2)).toHaveAttribute("aria-selected", "true");
    const { listHeight, rowHeight, identityVisible } = await results.evaluate((list) => {
      const row = list.querySelector('[aria-selected="true"]');
      const identity = row?.querySelector(".search-identity")?.getBoundingClientRect();
      if (!row || !identity) throw new Error("No active protein identity");
      const top = list.getBoundingClientRect().top + list.clientTop;
      const bottom = top + list.clientHeight;
      return {
        listHeight: list.clientHeight,
        rowHeight: row.getBoundingClientRect().height,
        identityVisible: identity.top >= top - 1 && identity.bottom <= bottom + 1,
      };
    });
    expect(rowHeight).toBeGreaterThan(listHeight);
    expect(identityVisible).toBe(true);
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`search in ${colorScheme}`, () => {
    test.use({ colorScheme });

    test("keeps the keyboard choice distinct from the mouse hover", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await openAtlas(page);
      const search = page.getByRole("combobox", { name: "Find a protein" });
      await expect(search).toBeEnabled();
      await search.fill("tp53");
      const results = page.getByRole("listbox", { name: "Search results" });
      const p53 = results.getByRole("option", { name: /TP53.*P04637.*Cellular tumor antigen p53/ });
      const neighbour = results.getByRole("option", { name: /TP53BP1.*Q12888/ });
      await expect(p53).toHaveAttribute("aria-selected", "true");
      await expect(p53.getByText("Enter", { exact: true })).toBeVisible();
      await neighbour.hover();
      await expect(p53).toHaveAttribute("aria-selected", "true");
      await search.press("ArrowDown");
      await expect(neighbour).toHaveAttribute("aria-selected", "true");
      await expect(neighbour.getByText("Enter", { exact: true })).toBeVisible();
      await search.press("Escape");
      await expect(results).toBeHidden();
      await expect(search).toBeFocused();
      await expect(search).toHaveValue("tp53");
    });

    test.describe("on a phone", () => {
      test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

      test("keeps the keyboard choice inside the popup and accepts a touch selection", async ({
        page,
      }) => {
        await openAtlas(page);
        const search = page.getByRole("combobox", { name: "Find a protein" });
        await expect(search).toBeEnabled();
        await search.fill("a");
        const results = page.getByRole("listbox", { name: "Search results" });
        await expect(results).toBeVisible();
        const options = results.getByRole("option");
        const count = await options.count();
        expect(count).toBeGreaterThan(1);

        // Simulate a keyboard shrinking the visible viewport while leaving the layout alone.
        await page.evaluate(() => {
          const viewport = window.visualViewport;
          if (viewport === null) throw new Error("No visual viewport");
          Object.defineProperty(viewport, "height", { configurable: true, value: 225 });
          viewport.dispatchEvent(new Event("resize"));
        });
        for (let i = 1; i < count; i++) await search.press("ArrowDown");
        const selected = results.getByRole("option", { selected: true });
        await expect(selected).toHaveCSS("border-inline-start-width", "3px");
        await expect
          .poll(async () =>
            results.evaluate((list) => {
              const bounds = list.getBoundingClientRect();
              const active = list.querySelector('[aria-selected="true"]')?.getBoundingClientRect();
              const viewport = window.visualViewport;
              const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
              return (
                bounds.left >= 12 &&
                bounds.right <= window.innerWidth - 12 &&
                bounds.bottom <= bottom - 10 &&
                active !== undefined &&
                active.top >= bounds.top &&
                active.bottom <= bounds.bottom + 1
              );
            }),
          )
          .toBe(true);

        await search.fill("titin");
        await results.getByRole("option", { name: /TTN.*Q8WZ42.*Titin/ }).tap();
        await expect(page).toHaveURL(/[?&]focus=Q8WZ42/);
        await expect(page.getByTestId("focused").getByRole("heading", { level: 2 })).toHaveText(
          "TTN",
        );
        await expect(results).toBeHidden();
      });
    });
  });
}
