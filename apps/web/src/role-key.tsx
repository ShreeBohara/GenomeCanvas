// The key to the map's colours. Pointing at a role brings its proteins out;
// choosing it keeps them out until the reader clears it. Each count is of the
// proteins on screen. On a desktop it is a panel, on a phone a strip.
import type { AtlasMap } from "@genomecanvas/query";
import { useId } from "react";
import { formatCount } from "./format.js";
import { ChevronIcon } from "./icons.js";
import { KindMark } from "./kind-mark.js";
import { roleColour } from "./role-colours.js";
import { type Signal, useSignal } from "./signal.js";

interface RoleKeyProps {
  readonly map: AtlasMap;
  readonly counts: Signal<readonly number[]>;
  /** The ids of the roles brought out. */
  readonly roles: readonly string[];
  readonly onRoles: (roles: readonly string[]) => void;
  readonly onPoint: (role: string | null) => void;
}

const TITLE = "Protein roles";

/** The button that clears the filter goes with it, so the keys move to the first role. */
function clearAndStay(button: HTMLElement, onRoles: RoleKeyProps["onRoles"]) {
  button.closest("section")?.querySelector<HTMLElement>("[aria-pressed]")?.focus();
  onRoles([]);
}

function RoleButtons({ map, counts, roles, onRoles, onPoint }: RoleKeyProps) {
  const seen = useSignal(counts);
  return map.manifest.categories.map((role, i) => {
    const chosen = roles.includes(role.id);
    return (
      <li key={role.id}>
        <button
          type="button"
          className="role-button"
          aria-pressed={chosen}
          onClick={() =>
            onRoles(chosen ? roles.filter((id) => id !== role.id) : [...roles, role.id])
          }
          onPointerEnter={(event) => {
            if (event.pointerType !== "touch") onPoint(role.id);
          }}
          onPointerLeave={() => onPoint(null)}
          onFocus={(event) => {
            if (event.currentTarget.matches(":focus-visible")) onPoint(role.id);
          }}
          onBlur={() => onPoint(null)}
        >
          <span
            aria-hidden="true"
            className="role-dot"
            style={{ background: roleColour(role.id, roles) }}
          />
          <span className="role-name">{role.label}</span>
          <span className="role-count">{formatCount(seen[i] ?? 0)}</span>
        </button>
      </li>
    );
  });
}

/** How many proteins are on screen, of every one placed on the map. */
function InView({ map, counts }: Pick<RoleKeyProps, "map" | "counts">) {
  const seen = useSignal(counts).reduce((sum, count) => sum + count, 0);
  const { placedCount } = map.manifest;
  return (
    <span className="key-total" data-testid="in-view">
      {seen === placedCount
        ? `${formatCount(placedCount)} proteins`
        : `${formatCount(seen)} in view`}
    </span>
  );
}

export function RoleKey({
  open,
  onOpen,
  ...props
}: RoleKeyProps & { open: boolean; onOpen: (open: boolean) => void }) {
  const id = useId();
  const { map, counts, roles, onRoles } = props;
  return (
    <section className="floating-panel map-key" data-cover="key" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>
        <button
          type="button"
          className="key-toggle"
          aria-expanded={open}
          aria-controls={`${id}-roles`}
          onClick={() => onOpen(!open)}
        >
          <span className="key-title">{TITLE}</span>
          <InView map={map} counts={counts} />
          <ChevronIcon />
        </button>
      </h2>
      <div id={`${id}-roles`} hidden={!open}>
        <ul className="key-roles" data-testid="legend">
          <RoleButtons {...props} />
        </ul>
        {roles.length > 0 ? (
          <button
            type="button"
            className="key-clear"
            onClick={(event) => clearAndStay(event.currentTarget, onRoles)}
          >
            Show every role
          </button>
        ) : (
          <p className="key-kind">
            <KindMark kind="curated" by="UniProt keywords, grouped by GenomeCanvas" />
          </p>
        )}
      </div>
    </section>
  );
}

export function RoleStrip(props: RoleKeyProps) {
  const { roles, onRoles } = props;
  return (
    <section className="role-strip" data-cover="strip" aria-label={TITLE}>
      <ul data-testid="legend">
        {roles.length > 0 ? (
          <li>
            <button
              type="button"
              className="role-button"
              onClick={(event) => clearAndStay(event.currentTarget, onRoles)}
            >
              Show every role
            </button>
          </li>
        ) : null}
        <RoleButtons {...props} />
      </ul>
    </section>
  );
}
