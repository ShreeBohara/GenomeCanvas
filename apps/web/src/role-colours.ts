// The roles' colours on the map and in the key. Two classes name no kind of
// protein. They hold a third of the proteome, so they are drawn closer to the
// field than the roles are, unless a reader asks for them.
import { classToken, type MapColours, NEUTRAL_CLASS_IDS } from "@genomecanvas/ui";

/** How much of a grey class's own colour is left; the rest is the field's. */
const RECEDED = 0.5;

const recedes = (id: string, asked: readonly string[]) =>
  NEUTRAL_CLASS_IDS.includes(id) && !asked.includes(id);

function mix(colour: string, field: string, share: number): string {
  const channel = (from: string, at: number) => Number.parseInt(from.slice(at, at + 2), 16);
  return `#${[1, 3, 5]
    .map((at) => Math.round(channel(colour, at) * share + channel(field, at) * (1 - share)))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

/** The map's colours with the grey classes drawn back, except those in `asked`. */
export function recedeGreys(
  colours: MapColours,
  classIds: readonly string[],
  asked: readonly string[],
  field: string,
): MapColours {
  return {
    ...colours,
    palette: colours.palette.map((colour, i) =>
      recedes(classIds[i] ?? "", asked) ? mix(colour, field, RECEDED) : colour,
    ),
  };
}

/** The same colour as a style, for a role's dot in the key and in the lists. */
export function roleColour(id: string, asked: readonly string[] = []): string {
  const own = `var(${classToken(id)})`;
  return recedes(id, asked) ? `color-mix(in srgb, ${own} ${RECEDED * 100}%, var(--gc-bg))` : own;
}
