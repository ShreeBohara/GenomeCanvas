import { ReleaseError, UNREACHABLE_CODES } from "@genomecanvas/query";
import type { Rejection } from "@genomecanvas/protocol";

/** What went wrong, in the ways a reader needs to tell apart. */
export type Problem =
  | "graphics_unavailable"
  | "edition_mismatch"
  | "unreachable"
  | "damaged"
  | "cannot_draw"
  | "unknown_classes";

export interface ProblemText {
  readonly title: string;
  readonly body: string;
}

const TEXT: Record<Problem, ProblemText> = {
  graphics_unavailable: {
    title: "The interactive protein map is unavailable",
    body: "The graphics needed to draw the map did not load.",
  },
  edition_mismatch: {
    title: "This atlas edition could not be verified",
    body: "The atlas could not supply the exact release record cited by this step.",
  },
  unreachable: {
    title: "The protein map could not be loaded",
    body: "The map's data did not arrive. Check your connection and try again.",
  },
  damaged: {
    title: "The protein map could not be loaded",
    body: "The map's data arrived incomplete or damaged, or its files disagree with each other, so nothing is drawn rather than something wrong.",
  },
  cannot_draw: {
    title: "This browser cannot draw the protein map",
    body: "Drawing the map needs WebGL 2, which this browser or device does not provide. Finding a protein, the groups and the proteins not on the map are still available.",
  },
  unknown_classes: {
    title: "This map cannot be coloured",
    body: "The data uses colour classes this version of GenomeCanvas has no colours for, so the map is not drawn rather than drawn in borrowed colours.",
  },
};

export function problemText(problem: Problem): ProblemText {
  return TEXT[problem];
}

/** Sort an error from loading a release into what a reader is told. */
export function problemFor(error: unknown): Problem {
  if (error instanceof ReleaseError) {
    if (error.code === "manifest_mismatch" || error.code === "edition_not_retained")
      return "edition_mismatch";
    return UNREACHABLE_CODES.has(error.code) ? "unreachable" : "damaged";
  }
  // Anything else that fails while loading is treated as damage: it must not
  // be mistaken for a connection problem the reader could fix by retrying.
  return "damaged";
}

/** Shown beside the map when the names, groups and unplaced list did not arrive. */
export const DETAILS_UNAVAILABLE =
  "Protein names, the groups and the list of proteins not on the map did not arrive. The map data is available.";

/** Why a protein could not be focused, in words about the data. */
export function rejectionText(rejection: Rejection): string {
  switch (rejection.code) {
    case "no_map_position":
      return `Protein ${rejection.entity} has no position in this map.`;
    case "not_in_release":
      return `No protein with the identifier ${rejection.entity} is in this release, so nothing is focused.`;
    case "malformed_identifier":
      return rejection.input === ""
        ? "No protein was named, so nothing is focused."
        : `“${rejection.input}” is not a UniProt accession, such as P04637, so nothing is focused.`;
    case "several_entities":
      return `${rejection.count} proteins were named, and a focus takes one, so nothing is focused.`;
    case "unknown_role":
      return rejection.input === ""
        ? "No protein role was named, so every role is shown."
        : `“${rejection.input}” is not a protein role in this release, so every role is shown.`;
    case "no_role_named":
      return "No protein role was named, so every role is shown.";
    case "not_a_region":
      return "This link does not name a part of this map, so the whole map is shown.";
    case "another_layout":
      return "This link shows part of another edition's map, where proteins stand elsewhere.";
    case "unknown_group":
      return "That group of proteins is not in this release.";
    case "not_a_command":
    case "unknown_type":
      return "That request does not name a protein, so nothing is focused.";
  }
}
