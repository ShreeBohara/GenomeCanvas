import {
  type Catalogue,
  dispatch,
  INITIAL_VIEW,
  proteinCatalogue,
  type Rejection,
  type Validation,
  type ViewState,
  validateCommand,
} from "@genomecanvas/protocol";
import { type AtlasMap, type ReleaseDetails, rowOfAccession } from "@genomecanvas/query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";

import { resolveTrail, trailAddress, type TrailState } from "./trail.js";
import { parseDevSearch } from "./dev-switches.js";

export interface View {
  readonly trail: TrailState;
  readonly state: ViewState;
  /** The focused protein's row, or -1. */
  readonly focusedRow: number;
  /** Why the address's command was refused, or why the last one issued here was. */
  readonly rejection: Rejection | null;
  /** The address names a protein, and the names it is checked against have not arrived. */
  readonly pending: boolean;
  /** Issue a command. Validated first; only a valid one reaches the address and the view. */
  readonly issue: (command: unknown) => Validation | null;
}

export function catalogueOf(details: ReleaseDetails, map: AtlasMap | null): Catalogue {
  return {
    ...proteinCatalogue({ has: (accession) => rowOfAccession(details, accession) !== undefined }),
    placedRow(id) {
      const row = rowOfAccession(details, id);
      return row !== undefined &&
        map !== null &&
        Number.isFinite(map.points.x[row]) &&
        Number.isFinite(map.points.y[row])
        ? row
        : undefined;
    },
  };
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
  const focusFromAddress =
    trail.kind === "ready"
      ? trail.evidence.protein.accession
      : trail.kind === "none"
        ? search.focus
        : undefined;
  const navigate = useNavigate({ from: "/" });
  // A refusal of a command issued here belongs to the address it was issued at,
  // so moving on (Back, a link) clears it.
  const [issued, setIssued] = useState<{ rejection: Rejection; at: string } | null>(null);
  // The address's command as one comparable string, repeated keys included.
  const address = JSON.stringify(search);
  const catalogue = useMemo(
    () => (details === null ? null : catalogueOf(details, map)),
    [details, map],
  );

  const fromAddress = useMemo(() => {
    if (focusFromAddress === undefined)
      return { state: INITIAL_VIEW, rejection: null, pending: false };
    // Nothing is applied until the release can say whether the identifier exists.
    if (catalogue === null) return { state: INITIAL_VIEW, rejection: null, pending: true };
    const result = dispatch(INITIAL_VIEW, { type: "focus", entity: focusFromAddress }, catalogue);
    return {
      state: result.state,
      rejection: result.validation.ok ? null : result.validation.rejection,
      pending: false,
    };
  }, [focusFromAddress, catalogue]);

  const issue = useCallback(
    (command: unknown): Validation | null => {
      if (catalogue === null) return null;
      const validation = validateCommand(command, catalogue);
      if (validation.ok) {
        setIssued(null);
        // Comparing the local neighbourhood keeps the current record or walkthrough open.
        if (validation.command.type === "compare-shapes") return validation;
        if (trail.kind !== "none" || validation.command.entity !== search.focus) {
          void navigate({
            search: (prev) => ({
              ...parseDevSearch({ ...prev }),
              focus: validation.command.entity,
            }),
          });
        }
      } else {
        setIssued({ rejection: validation.rejection, at: address });
      }
      return validation;
    },
    [catalogue, navigate, search.focus, address, trail.kind],
  );

  const focus = fromAddress.state.focus;
  const focusedRow =
    focus === null || details === null ? -1 : (rowOfAccession(details, focus) ?? -1);
  return {
    trail,
    state: fromAddress.state,
    focusedRow,
    rejection:
      fromAddress.rejection ?? (issued !== null && issued.at === address ? issued.rejection : null),
    pending: fromAddress.pending,
    issue,
  };
}
