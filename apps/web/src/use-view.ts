import {
  type Catalogue,
  dispatch,
  INITIAL_VIEW,
  type MapRegion,
  proteinCatalogue,
  type Rejection,
  type Validation,
  type ViewState,
} from "@genomecanvas/protocol";
import { type AtlasMap, type ReleaseDetails, rowOfAccession } from "@genomecanvas/query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { type AtlasSearch, writeSearch } from "./atlas-search.js";
import { parseDevSearch } from "./dev-switches.js";
import { mapExtent, readRegion, regionOfRows, regionText } from "./map-region.js";
import { resolveTrail, type TrailState, trailAddress } from "./trail.js";

export interface View {
  readonly trail: TrailState;
  readonly state: ViewState;
  /** The focused protein's row, or -1. */
  readonly focusedRow: number;
  /** The role a reader is pointing at in the key, or null. */
  readonly highlightedRole: string | null;
  /** Why the address's command was refused, or why the last one issued here was. */
  readonly rejection: Rejection | null;
  /** The address names a protein, and the names it is checked against have not arrived. */
  readonly pending: boolean;
  /** The address in one line, to tell one view from the next. */
  readonly address: string;
  /** Whether this address was reached from outside: a link, Back or Forward, and not a command here. */
  readonly arrived: (address: string) => boolean;
  /** Write the part of the map in view into the address, or take it out, without a step in the history. */
  readonly keepRegion: (region: MapRegion | null) => void;
  /** Issue a command. Validated first; only a valid one reaches the address and the view. */
  readonly issue: (command: unknown) => Validation | null;
}

const LAYOUT_MARK = 8;

/** Marks this release's positions, so a region in a link is not read on a map laid out again. */
const layoutOf = (map: AtlasMap) => map.manifest.files.points.sha256.slice(0, LAYOUT_MARK);

export function catalogueOf(details: ReleaseDetails | null, map: AtlasMap | null): Catalogue {
  const rowOf = (accession: string) =>
    details === null ? undefined : rowOfAccession(details, accession);
  const extent = map === null ? undefined : mapExtent(map.points);
  return {
    ...proteinCatalogue({ has: (accession) => rowOf(accession) !== undefined }),
    roles: map?.manifest.categories.map((c) => c.id) ?? [],
    extent,
    layout: map === null ? undefined : layoutOf(map),
    regionOfGroup(group) {
      if (map === null || details === null) return undefined;
      const members = details.proteins.flatMap((p, row) => (p.group === group ? [row] : []));
      return regionOfRows(map.points, members, extent);
    },
    placedRow(id) {
      const row = rowOf(id);
      return row !== undefined &&
        map !== null &&
        Number.isFinite(map.points.x[row]) &&
        Number.isFinite(map.points.y[row])
        ? row
        : undefined;
    },
  };
}

/** What an address asks for, its keys in one order, so that two can be compared. */
function addressOf({ trail, step, release, focus, role, region }: AtlasSearch): string {
  return writeSearch({ trail, step, release, focus, role, region });
}

/** Commands about proteins wait for the names; the roles come with the map itself. */
function needsNames(command: unknown): boolean {
  const type = typeof command === "object" && command !== null && "type" in command && command.type;
  return type === "focus" || type === "compare-shapes" || type === "show-group";
}

/**
 * The one path every command takes (decision record 13). A click, a search
 * result, a key or a link all end as a command in the address; the view is the
 * pure reducer applied to that command after it is validated against the
 * release. So any state is a link, and Back undoes a focus.
 */
export function useView(map: AtlasMap | null, details: ReleaseDetails | null): View {
  const search = useSearch({ from: "/" });
  const trail = useMemo(
    () => resolveTrail(trailAddress(search), map, details),
    [search, map, details],
  );
  const inTrail = trail.kind !== "none";
  const focusFromAddress =
    trail.kind === "ready" ? trail.evidence.protein.accession : inTrail ? undefined : search.focus;
  const rolesFromAddress = inTrail ? undefined : search.role;
  const navigate = useNavigate({ from: "/" });
  // A refusal of a command issued here belongs to the address it was issued at,
  // so moving on (Back, a link) clears it.
  const [issued, setIssued] = useState<{ rejection: Rejection; at: string } | null>(null);
  const [highlightedRole, setHighlightedRole] = useState<string | null>(null);
  const address = addressOf(search);
  // The region is where the reader has got to; what was refused here is still refused there.
  const { region: _, ...elsewhere } = search;
  const issuedAt = addressOf(elsewhere);
  const written = useRef<string | null>(null);
  const regionFromAddress = inTrail ? undefined : search.region;
  const catalogue = useMemo(() => catalogueOf(details, map), [details, map]);

  const fromAddress = useMemo(() => {
    let state = INITIAL_VIEW;
    let rejection: Rejection | null = null;
    const apply = (command: unknown) => {
      const result = dispatch(state, command, catalogue);
      state = result.state;
      if (!result.validation.ok) rejection ??= result.validation.rejection;
    };
    // Nothing is applied until the release can say whether the identifier exists.
    const pending = focusFromAddress !== undefined && details === null;
    if (focusFromAddress !== undefined && !pending)
      apply({ type: "focus", entity: focusFromAddress });
    if (rolesFromAddress !== undefined && map !== null)
      apply({ type: "filter-roles", roles: rolesFromAddress });
    if (regionFromAddress !== undefined && map !== null)
      apply({ type: "show-region", ...readRegion(regionFromAddress) });
    return { state, rejection, pending };
  }, [focusFromAddress, rolesFromAddress, regionFromAddress, catalogue, details, map]);

  const current = fromAddress.state;
  const write = useCallback(
    (state: ViewState) => {
      const next = (prev: AtlasSearch): AtlasSearch => ({
        ...parseDevSearch({ ...prev }),
        ...(state.focus === null ? {} : { focus: state.focus }),
        ...(state.roles.length === 0 ? {} : { role: state.roles }),
        ...(state.region === null || map === null
          ? {}
          : { region: regionText(state.region, layoutOf(map)) }),
      });
      written.current = addressOf(next({}));
      void navigate({ search: next });
    },
    [navigate, map],
  );
  const keepRegion = useCallback(
    (region: MapRegion | null) => {
      if (inTrail || fromAddress.pending || map === null) return;
      const text = region === null ? undefined : regionText(region, layoutOf(map));
      if (text === regionFromAddress) return;
      // The rest of the address stays as it was written, what was refused in it included.
      const { region: _, ...rest } = search;
      const next: AtlasSearch = text === undefined ? rest : { ...rest, region: text };
      written.current = addressOf(next);
      void navigate({ search: next, replace: true });
    },
    [navigate, search, regionFromAddress, map, inTrail, fromAddress.pending],
  );
  const arrived = useCallback((at: string) => {
    if (at === written.current) return false;
    // Coming back to what was written here is an arrival too.
    written.current = null;
    return true;
  }, []);
  const issue = useCallback(
    (command: unknown): Validation | null => {
      if (map === null || (details === null && needsNames(command))) return null;
      const result = dispatch(current, command, catalogue);
      const { validation, state } = result;
      if (!validation.ok) {
        setIssued({ rejection: validation.rejection, at: issuedAt });
        return validation;
      }
      setIssued(null);
      switch (validation.command.type) {
        case "highlight-role":
          setHighlightedRole(validation.command.role);
          return validation;
        // The map goes there, and the address follows once it has arrived.
        case "compare-shapes":
        case "show-region":
        case "show-all":
          return validation;
      }
      // A walkthrough step chooses its own protein: only choosing another leaves it.
      if (inTrail && validation.command.type !== "focus") return validation;
      if (inTrail || state !== current) write(state);
      return validation;
    },
    [catalogue, write, current, issuedAt, inTrail, map, details],
  );

  const { focus } = current;
  const focusedRow =
    focus === null || details === null ? -1 : (rowOfAccession(details, focus) ?? -1);
  return {
    trail,
    state: current,
    focusedRow,
    highlightedRole,
    rejection:
      fromAddress.rejection ??
      (issued !== null && issued.at === issuedAt ? issued.rejection : null),
    pending: fromAddress.pending,
    address,
    arrived,
    keepRegion,
    issue,
  };
}
