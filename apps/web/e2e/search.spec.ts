import { expect, test } from "@playwright/test";
import { openAtlas } from "./helpers.js";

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
    const results = page.getByRole("listbox", { name: "Matching proteins" });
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
      await search.fill("p53");
      const results = page.getByRole("listbox", { name: "Matching proteins" });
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
      await expect(search).toHaveValue("p53");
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
        const results = page.getByRole("listbox", { name: "Matching proteins" });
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
        await expect(page.getByTestId("focused").getByRole("heading")).toHaveText("TTN");
        await expect(results).toBeHidden();
      });
    });
  });
}
