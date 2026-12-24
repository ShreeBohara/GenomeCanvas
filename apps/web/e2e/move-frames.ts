// A move lasts a fraction of a second, and a slow computer draws one in a frame or
// two. These drive the page's own clock instead, so every frame of a move is drawn
// however long drawing it takes. Call `page.clock.install()` before the page loads.
import { expect, type Locator, type Page } from "@playwright/test";
import { startedState } from "./map-state.js";

/** A frame at 60 Hz, which is when the page's clock runs its animation frames. */
const FRAME_MS = 16;
/** Time for whatever follows a move, such as the address being written, to show itself. */
const AFTER_MS = 1_000;
/** A move ends within this long unless the test asked for longer (plan section 3.6, rule 6). */
const MOVE_LIMIT_MS = 400;

/** What a test watches during a move: numbers, and whether anything is still changing. */
export interface Moment {
  readonly values: readonly number[];
  readonly moving: boolean;
}

/** The camera of the app's map. */
export const cameraMoment = (canvas: Locator) => async (): Promise<Moment> => {
  const state = await startedState(canvas);
  return { values: state.camera, moving: state.moving };
};

/** Stops the page's clock: from here no frame passes and no move goes on. */
async function stopClock(page: Page): Promise<void> {
  // The clock takes a time yet to come, and still runs while this is asked.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 60_000);
}

/**
 * Stops the page's clock, does `act`, then draws one frame at a time until what
 * was asked has happened and nothing moves. Returns every state `read` saw, from
 * before `act` to rest, without repeats: two states are a jump. `arrived` says
 * what else has to be true, where a command takes hold only after a while.
 */
export async function momentsDuring(
  page: Page,
  read: () => Promise<Moment>,
  act: () => Promise<unknown>,
  arrived: () => Promise<boolean> = async () => true,
): Promise<number[][]> {
  await stopClock(page);
  const seen = [[...(await read()).values]];
  const note = ({ values }: Moment) => {
    if (values.some((value, i) => value !== seen.at(-1)?.[i])) seen.push([...values]);
  };
  await act();
  await expect
    .poll(
      async () => {
        const moment = await read();
        note(moment);
        if (!moment.moving && seen.length > 1 && (await arrived())) return true;
        await page.clock.runFor(FRAME_MS);
        return false;
      },
      { intervals: [0], message: "nothing moved, or the move never came to rest" },
    )
    .toBe(true);
  await page.clock.runFor(AFTER_MS);
  note(await read());
  await page.clock.resume();
  return seen;
}

/**
 * Expects a move to go steadily from where it was to where it came to rest, through
 * at least `states` of them: each value nearer its end than in the state before,
 * never back and never past. A jump and a move that sets off the wrong way fail here,
 * as does one that lasts longer than `withinMs` of the page's clock; where it comes
 * to rest is for the caller to check.
 */
export function expectSteady(
  seen: readonly (readonly number[])[],
  states = 10,
  withinMs = MOVE_LIMIT_MS,
): void {
  expect(seen.length, "states seen").toBeGreaterThanOrEqual(states);
  // Each frame of a move changes something, so the changes count the frames it took.
  expect(seen.length - 1, "frames the move took").toBeLessThanOrEqual(
    Math.ceil(withinMs / FRAME_MS),
  );
  const last = seen.at(-1) ?? [];
  for (const [i, start] of (seen[0] ?? []).entries()) {
    const way = (last[i] ?? Number.NaN) - start;
    const values = seen.map((state) => state[i] ?? Number.NaN);
    // A value that ends where it began must never have left it.
    if (Math.abs(way) <= 1e-9 * Math.max(1, Math.abs(start))) {
      for (const value of values) expect(value).toBeCloseTo(start, 6);
      continue;
    }
    let before = 0;
    for (const [k, value] of values.slice(1).entries()) {
      const done = (value - start) / way;
      expect(done, `value ${i} at state ${k + 1}`).toBeGreaterThan(before);
      expect(done, `value ${i} at state ${k + 1}`).toBeLessThanOrEqual(1);
      before = done;
    }
  }
}
