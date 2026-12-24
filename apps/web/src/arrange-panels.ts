// Fits the controls and panels over the map to the window, by the rule in
// map-layout.ts, and tells the map what they cover. It works on the page as laid
// out, because a panel is as tall as what the release says about its protein.
import type { Arrangement } from "./atlas-view.js";
import {
  type Box,
  type Extent,
  keyFits,
  SHORT_WINDOW,
  tallestPanel,
  wholeRows,
} from "./map-layout.js";
import { peekHeight, type SheetPosition, sheetHeight } from "./phone-sheet-position.js";

/** What a panel gives up when it is short of room, first to last. After that it scrolls. */
const DETAILS = ["locator", "backbone", "sentence"] as const;
const TARGET = 44;
/** The open key's width. A closed one is narrower, and whether it may open must not depend on that. */
const KEY_WIDTH = 272;
/** The key opened by hand always leaves a selected protein's panel at least this tall. */
const LEAST_PANEL = 168;

export interface Arranged extends Arrangement {
  /** Whether the open key fits beside everything else on screen. */
  readonly keyFits: boolean;
}

/** Where each block and each row of a panel ends, from its top, as if it were not scrolled. */
function rowEnds(panel: HTMLElement): { ends: number[]; foot: number } {
  const body = panel.querySelector<HTMLElement>(".floating-panel-body");
  const from = panel.getBoundingClientRect().top - (body?.scrollTop ?? 0);
  const end = (element: Element) => element.getBoundingClientRect().bottom - from;
  const rows = panel.querySelectorAll(".protein-body > :not(.protein-actions), .closest-list > li");
  const actions = panel.querySelector<HTMLElement>(".protein-actions");
  return { ends: [...rows].map(end), foot: actions?.offsetHeight ?? 0 };
}

export function arrangePanels(
  stage: HTMLElement,
  phone: boolean,
  sheet: SheetPosition | null,
): Arranged {
  const frame = stage.closest(".frame") ?? stage;
  const origin = stage.getBoundingClientRect();
  const window: Extent = { width: stage.clientWidth, height: stage.clientHeight };
  const find = (cover: string) => frame.querySelector<HTMLElement>(`[data-cover="${cover}"]`);
  const extent = (element: HTMLElement | null): Extent[] =>
    element === null || element.offsetWidth === 0
      ? []
      : [{ width: element.offsetWidth, height: element.offsetHeight }];
  const bar = find("bar");
  const tools = find("tools");
  const key = find("key");
  const panel = find("panel");
  // The key stands a gutter in from the corner; on a phone, which has none, the tools do.
  const gutter =
    key?.offsetLeft ??
    (tools === null ? 16 : Math.max(8, window.width - tools.offsetLeft - TARGET));
  let fits = false;

  if (!phone) {
    const short = window.height <= SHORT_WINDOW;
    stage.dataset.short = String(short);
    const fixed = [...extent(bar), ...extent(tools)];
    const room =
      panel === null
        ? 0
        : // In a short window the tools stand beside the panel and not under it.
          window.height -
          panel.offsetTop -
          gutter -
          (short ? 0 : gutter + (tools?.offsetHeight ?? 0));
    const drop = (count: number) => {
      stage.dataset.dropped = DETAILS.slice(0, count).join(" ");
    };
    drop(0);
    if (panel !== null) panel.style.maxHeight = "none";
    if (key !== null) {
      const rows = key.querySelectorAll("[data-testid=legend] > li").length;
      const whole = { width: KEY_WIDTH, height: TARGET * (rows + 2) };
      const others = panel === null ? [] : [...extent(panel), ...extent(find("locator"))];
      fits = keyFits(window, whole, [...fixed, ...others]);
      const beside = panel === null ? [] : [{ width: panel.offsetWidth, height: LEAST_PANEL }];
      const top = (bar?.getBoundingClientRect().bottom ?? 0) - origin.top + gutter;
      const tallest = tallestPanel(window, KEY_WIDTH, window.height - top - gutter, [
        ...fixed,
        ...beside,
      ]);
      key.style.maxHeight = `${Math.max(TARGET, short && panel !== null ? 0 : tallest)}px`;
    }
    if (panel !== null) {
      let tallest = 0;
      // A short window has no corner for the locator, and scrolls the rest rather than drop it.
      for (let dropped = short ? 1 : 0; dropped <= (short ? 1 : DETAILS.length); dropped++) {
        drop(dropped);
        const others = [...fixed, ...extent(key), ...extent(find("locator"))];
        tallest = tallestPanel(window, panel.offsetWidth, room, others);
        if (panel.offsetHeight <= tallest) break;
      }
      if (panel.offsetHeight > tallest) {
        const { ends, foot } = rowEnds(panel);
        tallest = wholeRows(tallest, foot, ends);
      }
      panel.style.maxHeight = `${tallest}px`;
    }
  }

  const covered: Box[] = [];
  const boxOf = (element: HTMLElement): Box => {
    const box = element.getBoundingClientRect();
    return {
      left: box.left - origin.left,
      right: box.right - origin.left,
      top: box.top - origin.top,
      bottom: box.bottom - origin.top,
    };
  };
  for (const element of frame.querySelectorAll<HTMLElement>("[data-cover]")) {
    if (element.offsetWidth === 0 || element.dataset.cover === "sheet") continue;
    covered.push(boxOf(element));
  }
  let bottom = 0;
  if (sheet !== null) {
    // The sheet is still on its way to where it will rest.
    const peek = peekHeight(find("sheet"), window.height);
    stage.style.setProperty("--sheet-peek", `${peek}px`);
    const height = sheetHeight(sheet, window.height, peek);
    covered.push({
      left: 0,
      right: window.width,
      top: window.height - height,
      bottom: window.height,
    });
    // At full height nothing of the map is left to aim at, so it keeps the half's.
    bottom = Math.min(height, sheetHeight("half", window.height, peek));
  } else if (phone) {
    const foot = find("strip") ?? find("trail");
    if (foot !== null) bottom = window.height - boxOf(foot).top;
  }
  const keyBox = key === null ? null : boxOf(key);
  const keyOpen = key !== null && key.offsetHeight > TARGET + 8;
  const side = phone ? null : (panel ?? find("trail"));
  return {
    keyFits: fits,
    covered,
    words: [...stage.querySelectorAll<HTMLElement>(".map-foot > *, .filter-note")].map(boxOf),
    insets: {
      left: keyOpen && keyBox !== null ? keyBox.right : 0,
      // On a wide window the bar stands over a corner the map does not reach.
      top: bar === null || (!phone && window.width > 950) ? 0 : boxOf(bar).bottom,
      right: side === null ? 0 : window.width - boxOf(side).left,
      bottom,
    },
  };
}
