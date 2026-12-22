import type { AtlasMap } from "@genomecanvas/query";
import { type DevSearch, parseDevSearch } from "./dev-switches.js";
import type { TrailSearch } from "./trail.js";

export interface AtlasSearch extends DevSearch, TrailSearch {
  /** The ids of the roles the map brings out. */
  readonly role?: readonly string[];
  /** The part of the map in view, once a reader has moved it: see map-region.ts. */
  readonly region?: string;
}

// Accessions and pins are literal identifiers. JSON coercion could accept a quoted
// identifier, or turn a numeric-looking digest into a different value.
export function readSearch(query: string): Record<string, string | string[]> {
  const params = new URLSearchParams(query);
  const result: Record<string, string | string[]> = Object.create(null);
  for (const [key, value] of params) {
    const previous = result[key];
    if (previous === undefined) result[key] = value;
    else if (typeof previous === "string") result[key] = [previous, value];
    else previous.push(value);
  }
  return result;
}

export function writeSearch(search: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (typeof item === "string" || typeof item === "number") params.append(key, String(item));
    }
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function parseAtlasSearch(search: Record<string, unknown>): AtlasSearch {
  const result: { trail?: string; step?: string; release?: string } = {};
  for (const key of ["trail", "step", "release"] as const) {
    const value = search[key];
    if (value !== undefined) result[key] = typeof value === "string" ? value : "";
  }
  const { focus, role, region } = search;
  const roles = (Array.isArray(role) ? role : [role]).filter((r) => typeof r === "string");
  return {
    ...parseDevSearch(search),
    ...result,
    ...(typeof focus === "string" ? { focus: focus.slice(0, 128) } : {}),
    ...(Array.isArray(focus)
      ? { focus: focus.slice(0, 16).map((v) => String(v).slice(0, 128)) }
      : {}),
    ...(roles.length > 0 ? { role: roles.slice(0, 16).map((r) => r.slice(0, 64)) } : {}),
    ...(typeof region === "string" ? { region: region.slice(0, 128) } : {}),
    // Two regions name no one part of the map, so the link is refused rather than halved.
    ...(Array.isArray(region) ? { region: "" } : {}),
  };
}

export function proteinPageHref(
  accession: string,
  manifest: Pick<AtlasMap["manifest"], "sample" | "sha256">,
): string {
  const query = writeSearch({
    edition: manifest.sample ? "atlas-sample" : "atlas-full",
    release: manifest.sha256,
  });
  return `/p/${encodeURIComponent(accession)}${query}`;
}
