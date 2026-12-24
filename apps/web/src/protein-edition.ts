import { readSearch } from "./atlas-search.js";

type Profile = "atlas-sample" | "atlas-full";
type Pin = { edition: Profile; release: string };
export function parseProteinPin(query: string): Pin | "invalid" | undefined {
  const search = readSearch(query);
  const keys = Object.keys(search);
  if (keys.length === 0) return undefined;
  const { edition, release } = search;
  if (
    keys.length !== 2 ||
    (edition !== "atlas-sample" && edition !== "atlas-full") ||
    typeof release !== "string" ||
    !/^[0-9a-f]{64}$/.test(release)
  )
    return "invalid";
  return { edition, release };
}

export function configuredProfile(folder: URL): Profile | undefined {
  if (/\/(?:atlas-sample|pr-[0-9]+)\/$/.test(folder.pathname)) return "atlas-sample";
  if (folder.pathname.endsWith("/atlas-full/")) return "atlas-full";
  return undefined;
}
