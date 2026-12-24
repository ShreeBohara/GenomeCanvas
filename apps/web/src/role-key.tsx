// The key to the map's colours. Pointing at a role brings its proteins out;
// choosing it keeps them out until the reader clears it. Each count is of the
// proteins on screen. On a desktop it is a panel, on a phone a strip. A filter
// is always named, and can be cleared, where the reader is looking.
import type { AtlasMap, Category } from "@genomecanvas/query";
import { useId, useLayoutEffect, useRef } from "react";
import { formatCount } from "./format.js";
import { IconButton } from "./icon-button.js";
import { ChevronIcon, CloseIcon } from "./icons.js";
import { KindMark } from "./kind-mark.js";
import { roleColour } from "./role-colours.js";
import { type Signal, useSignal } from "./signal.js";

interface KeyProps {
  readonly map: AtlasMap;
  readonly counts: Signal<readonly number[]>;
}

interface Filter {
  /** The ids of the roles brought out. */
  readonly roles: readonly string[];
  readonly onRoles: (roles: readonly string[]) => void;
  readonly onPoint: (role: string | null) => void;
}

const TITLE = "Protein roles";
const SHOW_EVERY = "Show every role";

/** The button that clears the filter goes with it, so the keys move to a control that stays. */
function clearAndStay(key: HTMLElement | null, onRoles: Filter["onRoles"]) {
  const stays = key?.querySelectorAll<HTMLElement>("[aria-pressed], h2 button") ?? [];
  const shown = [...stays].filter((button) => button.offsetWidth > 0);
  // The first role where the roles show; a folded key has only its own button.
  (shown.find((button) => button.hasAttribute("aria-pressed")) ?? shown[0])?.focus();
  onRoles([]);
}

/** The roles brought out, in a few words, with their colours. */
function Chosen({ map, roles }: { map: AtlasMap; roles: readonly string[] }) {
  const { categories } = map.manifest;
  const only = categories.find((role) => role.id === roles[0])?.label ?? "";
  return (
    <>
      <span className="role-dots" aria-hidden="true">
        {roles.map((id) => (
          <span key={id} className="role-dot" style={{ background: roleColour(id, roles) }} />
        ))}
      </span>
      <span className="chosen-roles">
        {roles.length === 1 ? `${only} only` : `${roles.length} of ${categories.length} roles`}
      </span>
    </>
  );
}

function RoleEntry({
  role,
  roles,
  count,
}: {
  role: Category;
  roles: readonly string[];
  count: number | undefined;
}) {
  return (
    <>
      <span
        aria-hidden="true"
        className="role-dot"
        style={{ background: roleColour(role.id, roles) }}
      />
      <span className="role-name">{role.label}</span>
      <span className="role-count">{formatCount(count ?? 0)}</span>
    </>
  );
}

/** The key to read and not to filter with, beside a walkthrough that sets its own view. */
export function RoleList({ map, counts }: KeyProps) {
  const seen = useSignal(counts);
  return (
    <ul className="role-list" data-testid="legend">
      {map.manifest.categories.map((role, i) => (
        <li key={role.id} className="role-entry">
          <RoleEntry role={role} roles={[]} count={seen[i]} />
        </li>
      ))}
    </ul>
  );
}

function RoleButtons({ map, counts, roles, onRoles, onPoint }: KeyProps & Filter) {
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
          <RoleEntry role={role} roles={roles} count={seen[i]} />
        </button>
      </li>
    );
  });
}

/** How many proteins are on screen: of the roles brought out, or of every role. */
function InView({
  map,
  counts,
  roles,
  brief,
}: KeyProps & Pick<Filter, "roles"> & { brief: boolean }) {
  const { categories, placedCount } = map.manifest;
  const asked = (i: number) => roles.length === 0 || roles.includes(categories[i]?.id ?? "");
  const seen = useSignal(counts).reduce((sum, count, i) => (asked(i) ? sum + count : sum), 0);
  return (
    <span className="key-total" data-testid="in-view">
      {seen === placedCount ? `${formatCount(placedCount)} proteins` : formatCount(seen)}
      {seen === placedCount ? null : <span className={brief ? "sr-only" : ""}> in view</span>}
    </span>
  );
}

export function RoleKey({
  open,
  onOpen,
  fixed,
  ...props
}: KeyProps &
  Filter & {
    open: boolean;
    onOpen: (open: boolean) => void;
    /** Whether the key is only to be read. */
    fixed: boolean;
  }) {
  const id = useId();
  const panel = useRef<HTMLElement>(null);
  const { map, counts, roles, onRoles } = props;
  const named = !open && roles.length > 0;
  const clear = () => clearAndStay(panel.current, onRoles);
  return (
    <section
      ref={panel}
      className="floating-panel map-key"
      data-cover="key"
      data-filtered={roles.length > 0}
      aria-labelledby={`${id}-title`}
    >
      <div className="key-head">
        <h2 id={`${id}-title`}>
          <button
            type="button"
            className="key-toggle"
            aria-expanded={open}
            aria-controls={`${id}-roles`}
            onClick={() => onOpen(!open)}
          >
            <span className="key-title">
              {named ? (
                <>
                  <span className="sr-only">{TITLE}: </span>
                  <Chosen map={map} roles={roles} />
                </>
              ) : (
                TITLE
              )}
            </span>
            <InView map={map} counts={counts} roles={roles} brief={named} />
            <ChevronIcon />
          </button>
        </h2>
        {named ? (
          <IconButton label={SHOW_EVERY} onClick={clear}>
            <CloseIcon />
          </IconButton>
        ) : null}
      </div>
      <div id={`${id}-roles`} className="key-body" hidden={!open}>
        {fixed ? (
          <RoleList map={map} counts={counts} />
        ) : (
          <ul data-testid="legend">
            <RoleButtons {...props} />
          </ul>
        )}
        {roles.length > 0 ? (
          <button type="button" className="key-clear" onClick={clear}>
            {SHOW_EVERY}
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

export function RoleStrip(props: KeyProps & Filter) {
  const strip = useRef<HTMLElement>(null);
  const { roles, onRoles } = props;
  // A link may bring out a role that stands beyond the edge of the screen.
  useLayoutEffect(() => {
    const chosen = strip.current?.querySelector('[aria-pressed="true"]');
    chosen?.scrollIntoView({ block: "nearest", inline: "center" });
  }, []);
  return (
    <section ref={strip} className="role-strip" data-cover="strip" aria-label={TITLE}>
      <ul data-testid="legend">
        {roles.length > 0 ? (
          <li className="strip-clear">
            <button
              type="button"
              className="role-button"
              onClick={() => clearAndStay(strip.current, onRoles)}
            >
              {SHOW_EVERY}
            </button>
          </li>
        ) : null}
        <RoleButtons {...props} />
      </ul>
    </section>
  );
}

/** The filter in words on the map itself, where a phone's sheet has taken the strip's place. */
export function FilterNote({
  map,
  roles,
  onClear,
}: {
  map: AtlasMap;
  roles: readonly string[];
  onClear: () => void;
}) {
  return (
    <p className="filter-note" data-testid="filter-note">
      <Chosen map={map} roles={roles} />
      <button type="button" onClick={onClear}>
        {SHOW_EVERY}
      </button>
    </p>
  );
}
