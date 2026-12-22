import {
  type Catalogue,
  dispatch,
  INITIAL_VIEW,
  proteinCatalogue,
  type Rejection,
  type Validation,
  type ViewState,
} from "@genomecanvas/protocol";
import { type AtlasMap, type ReleaseDetails, rowOfAccession } from "@genomecanvas/query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";
import { parseDevSearch } from "./dev-switches.js";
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
  /** Issue a command. Validated first; only a valid one reaches the address and the view. */
  readonly issue: (command: unknown) => Validation | null;
}

export function catalogueOf(details: ReleaseDetails | null, map: AtlasMap | null): Catalogue {
  const rowOf = (accession: string) =>
    details === null ? undefined : rowOfAccession(details, accession);
  return {
    ...proteinCatalogue({ has: (accession) => rowOf(accession) !== undefined }),
    roles: map?.manifest.categories.map((c) => c.id) ?? [],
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

/** Commands about proteins wait for the names; the roles come with the map itself. */
function needsNames(command: unknown): boolean {
  const type = typeof command === "object" && command !== null && "type" in command && command.type;
  return type === "focus" || type === "compare-shapes";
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
  // The address's command as one comparable string, repeated keys included.
  const address = JSON.stringify(search);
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
    return { state, rejection, pending };
  }, [focusFromAddress, rolesFromAddress, catalogue, details, map]);

  const current = fromAddress.state;
  const issue = useCallback(
    (command: unknown): Validation | null => {
      if (map === null || (details === null && needsNames(command))) return null;
      const result = dispatch(current, command, catalogue);
      const { validation, state } = result;
      if (!validation.ok) {
        setIssued({ rejection: validation.rejection, at: address });
        return validation;
      }
      setIssued(null);
      // Neither of these changes what the address says.
      if (validation.command.type === "compare-shapes") return validation;
      if (validation.command.type === "highlight-role") {
        setHighlightedRole(validation.command.role);
        return validation;
      }
      // A walkthrough step chooses its own protein: only choosing another leaves it.
      if (inTrail && validation.command.type !== "focus") return validation;
      if (inTrail || state !== current) {
        void navigate({
          search: (prev) => ({
            ...parseDevSearch({ ...prev }),
            ...(state.focus === null ? {} : { focus: state.focus }),
            ...(state.roles.length === 0 ? {} : { role: state.roles }),
          }),
        });
      }
      return validation;
    },
    [catalogue, navigate, current, address, inTrail, map, details],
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
      fromAddress.rejection ?? (issued !== null && issued.at === address ? issued.rejection : null),
    pending: fromAddress.pending,
    issue,
  };
}
