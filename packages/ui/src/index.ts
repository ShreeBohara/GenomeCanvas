// The names of the tokens code needs to read at run time. The values live only in tokens.css.

export {
  type ClosestPair,
  chroma,
  closestPairs,
  deltaE2000,
  perceivedLab,
  VISIONS,
  type Vision,
} from "./colour-vision.js";

/**
 * The colour classes this version of the interface has a colour for, by the id
 * a release's `categories` gives them. A release with any other id is refused
 * a map rather than drawn in a borrowed colour.
 */
export const CLASS_IDS = [
  "signalling_molecule",
  "channel_transporter",
  "receptor",
  "immune",
  "gene_regulation",
  "enzyme",
  "rna_translation",
  "structural",
  "other",
  "not_classified",
] as const;

/** The two classes that name no kind of protein, and so are grey. */
export const NEUTRAL_CLASS_IDS: readonly string[] = ["other", "not_classified"];

export const POINT_OUTLINE_TOKEN = "--gc-point-outline";
export const POINT_HIGHLIGHT_TOKEN = "--gc-point-highlight";

export interface MapColours {
  readonly palette: readonly string[];
  readonly outline: string;
  readonly highlight: string;
}

export function classToken(id: string): string {
  return `--gc-class-${id}`;
}

/** The class ids in `ids` that have no colour here. Empty when every one has. */
export function classesWithoutColour(ids: readonly string[]): string[] {
  const known: ReadonlySet<string> = new Set(CLASS_IDS);
  return ids.filter((id) => !known.has(id));
}

/** Read the map's colours, one per class id in the release's order, from the tokens in force. */
export function readMapColours(element: Element, classIds: readonly string[]): MapColours {
  const style = getComputedStyle(element);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return {
    palette: classIds.map((id) => read(classToken(id))),
    outline: read(POINT_OUTLINE_TOKEN),
    highlight: read(POINT_HIGHLIGHT_TOKEN),
  };
}
