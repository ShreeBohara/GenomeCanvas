// Checks the shared pieces by keyboard and by touch on the development page of
// shared pieces, and prints one line per check. It is a script rather than a
// browser test because the page exists only in development builds, and the
// browser tests run against the production preview, which never serves it.
import { chromium } from "@playwright/test";

const base = process.argv[2];
if (!base) throw new Error("Pass the development server's URL, such as http://localhost:5173.");
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(base).hostname))
  throw new Error("Check a local development server.");
const browser = await chromium.launch();
const results = [];
const check = (name, ok, detail = "") => {
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

// Keyboard and mouse, desktop.
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1060 } });
  await page.goto(new URL("/dev/pieces", base).href);
  await page.getByRole("heading", { name: "Shared pieces" }).waitFor();
  await page.keyboard.press("Tab");
  check(
    "skip link is first",
    await page.evaluate(() => document.activeElement?.textContent === "Skip to the pieces"),
  );

  const light = page.getByRole("region", { name: "light theme" });
  const info = light.getByRole("button", { name: "About positions" });
  await info.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  const tipId = await info.getAttribute("aria-describedby");
  const tip = page.locator(`[id="${tipId}"]`);
  check(
    "tooltip opens on keyboard focus",
    (await tip.getAttribute("data-open")) === "true" &&
      (await tip.getAttribute("role")) === "tooltip",
    `describedby ${tipId}`,
  );
  check(
    "tooltip text is the description",
    (await tip.textContent()) === "Positions are predicted from sequence",
  );
  await page.keyboard.press("Escape");
  check("Escape closes the tooltip", (await tip.getAttribute("data-open")) === "false");

  await info.blur();
  await info.hover();
  await page.waitForTimeout(500);
  check("tooltip opens on hover", (await tip.getAttribute("data-open")) === "true");
  await page.mouse.move(5, 5);
  check(
    "tooltip closes when the pointer leaves",
    (await tip.getAttribute("data-open")) === "false",
  );

  const disclosure = light.getByRole("button", { name: "Method and limits" });
  await disclosure.focus();
  await page.keyboard.press("Enter");
  const body = light.getByText("Nearby points suggest similar sequences.", { exact: false });
  check(
    "disclosure opens with Enter",
    (await disclosure.getAttribute("aria-expanded")) === "true" && (await body.isVisible()),
  );
  await page.keyboard.press("Space");
  check(
    "disclosure closes with Space",
    (await disclosure.getAttribute("aria-expanded")) === "false" && !(await body.isVisible()),
  );

  const panel = light.getByRole("region", { name: "TP53 · Cellular tumor antigen p53" });
  check(
    "floating panel is a named region with a close button",
    (await panel
      .getByRole("button", { name: "Close TP53 · Cellular tumor antigen p53" })
      .count()) === 1,
  );

  const sheet = light.locator(".phone-sheet");
  const handle = sheet.locator(".sheet-handle");
  const height = async () => Math.round((await sheet.boundingBox())?.height ?? -1);
  await handle.focus();
  const labels = [];
  const heights = [];
  for (const key of [
    "ArrowUp",
    "ArrowDown",
    "ArrowDown",
    "End",
    "Home",
    "Enter",
    "Enter",
    "Enter",
  ]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(450);
    labels.push(`${key}: ${await handle.getAttribute("aria-label")}`);
    heights.push(await height());
  }
  check(
    "sheet moves by keyboard: up, down, down, End, Home, Enter x3",
    labels.map((l) => l.split(": ")[1]).join("|") ===
      [
        "Show less of Protein notes",
        "Show all of Protein notes",
        "Show more of Protein notes",
        "Show less of Protein notes",
        "Show more of Protein notes",
        "Show all of Protein notes",
        "Show less of Protein notes",
        "Show more of Protein notes",
      ].join("|"),
    `heights ${heights.join(", ")}`,
  );
  check("sheet body is hidden at peek", await sheet.locator(".sheet-body").isHidden());

  const sizes = await page.locator(".icon-button, .sheet-handle").evaluateAll((elements) =>
    elements.map((element) => {
      const box = element.getBoundingClientRect();
      return [Math.round(box.width), Math.round(box.height)];
    }),
  );
  check(
    "every icon button and sheet handle is at least 44 by 44 px",
    sizes.every(([w, h]) => w >= 44 && h >= 44),
    JSON.stringify(sizes),
  );
  await page.close();
}

// Touch, phone.
{
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const touch = (type, x, y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  await page.goto(new URL("/dev/pieces", base).href);
  await page.getByRole("heading", { name: "Shared pieces" }).waitFor();
  const light = page.getByRole("region", { name: "light theme" });

  const info = light.getByRole("button", { name: "About positions" });
  await info.scrollIntoViewIfNeeded();
  await info.evaluate((element) => {
    window.__clicks = 0;
    element.addEventListener("click", () => {
      window.__clicks += 1;
    });
  });
  const tip = page.locator(`[id="${await info.getAttribute("aria-describedby")}"]`);
  const box = await info.boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await touch("touchStart", cx, cy);
  await page.waitForTimeout(700);
  await touch("touchEnd");
  await page.waitForTimeout(200);
  check(
    "a held finger shows the tooltip, which stays after the finger lifts",
    (await tip.getAttribute("data-open")) === "true",
  );
  check(
    "the held press does not operate the control",
    (await page.evaluate(() => window.__clicks)) === 0,
  );
  await touch("touchStart", 20, 760);
  await touch("touchEnd");
  await page.waitForTimeout(200);
  check(
    "the next touch elsewhere closes the tooltip",
    (await tip.getAttribute("data-open")) === "false",
  );
  await page.touchscreen.tap(cx, cy);
  await page.waitForTimeout(600);
  check(
    "a tap operates the control and shows no tooltip",
    (await page.evaluate(() => window.__clicks)) === 1 &&
      (await tip.getAttribute("data-open")) === "false",
  );

  const disclosure = light.getByRole("button", { name: "Method and limits" });
  await disclosure.scrollIntoViewIfNeeded();
  await disclosure.tap();
  check("disclosure opens with a tap", (await disclosure.getAttribute("aria-expanded")) === "true");

  const sheet = light.locator(".phone-sheet");
  const handle = sheet.locator(".sheet-handle");
  await sheet.scrollIntoViewIfNeeded();
  const label = () => handle.getAttribute("aria-label");
  const first = await label();
  await handle.tap();
  await page.waitForTimeout(450);
  const second = await label();
  await handle.tap();
  await page.waitForTimeout(450);
  check(
    "tapping the handle moves the sheet on: half, full, peek",
    first === "Show all of Protein notes" &&
      second === "Show less of Protein notes" &&
      (await label()) === "Show more of Protein notes",
    `${first} -> ${second} -> ${await label()}`,
  );
  const hb = await handle.boundingBox();
  const x = hb.x + hb.width / 2;
  const y = hb.y + hb.height / 2;
  await touch("touchStart", x, y);
  for (let step = 1; step <= 10; step++) {
    await touch("touchMove", x, y - step * 28);
    await page.waitForTimeout(16);
  }
  await touch("touchEnd");
  await page.waitForTimeout(450);
  check(
    "dragging the handle up snaps the sheet open",
    (await label()) !== "Show more of Protein notes",
    await label(),
  );
  const afterDrag = await label();
  await handle.tap();
  await page.waitForTimeout(450);
  check(
    "the first tap after a drag still moves the sheet",
    (await label()) !== afterDrag,
    `${afterDrag} -> ${await label()}`,
  );
  await context.close();
}

await browser.close();
console.log(results.join("\n"));
const passed = results.filter((r) => r.startsWith("PASS")).length;
console.log(`${passed} of ${results.length} passed`);
if (passed !== results.length) process.exitCode = 1;
