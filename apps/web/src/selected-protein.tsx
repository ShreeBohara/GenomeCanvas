// The panel about the protein a reader chose: what it is, what it does, its
// shape, the proteins most like it, and the way to its page. Where each of
// those comes from is one press away.
import {
  type AtlasMap,
  type BackboneResidue,
  type CuratedRecord,
  loadBackbone,
  loadCuratedRecord,
  loadStructureRecord,
  type ProteinRecord,
  type ReleaseDetails,
} from "@genomecanvas/query";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { proteinPageHref } from "./atlas-search.js";
import { Disclosure } from "./disclosure.js";
import { SameGene } from "./focused.js";
import { formatCount, shortName } from "./format.js";
import { functionSentence } from "./function-sentence.js";
import { KindMark } from "./kind-mark.js";
import { nearnessNote } from "./map-neighbours.js";
import { roleColour } from "./role-colours.js";
import { SmallBackbone } from "./small-backbone.js";
import type { ClosestReading } from "./use-closest.js";

interface SelectedProteinProps {
  readonly map: AtlasMap;
  readonly details: ReleaseDetails;
  readonly row: number;
  readonly closest: ClosestReading;
  readonly onChoose: (row: number) => void;
  readonly onFocusAccession: (accession: string) => void;
  /** Offered while the map can draw proteins' shapes and this one is on it. */
  readonly onCompare?: (() => void) | undefined;
  /** What the panel holds changed, so the room it takes may have. */
  readonly onContent: () => void;
}

/** Longer names than this need three columns in place of four. */
const SHORT_NAME = 8;

type FunctionReading = "loading" | "absent" | "failed" | CuratedRecord;

interface BackboneReading {
  readonly residues: readonly BackboneResidue[];
  readonly source: string;
  /** Set when the release holds the protein's model in pieces: which residues this one shows. */
  readonly piece: { readonly start: number; readonly end: number } | null;
}

function useFunction(map: AtlasMap, row: number, protein: ProteinRecord): FunctionReading {
  const [read, setRead] = useState<FunctionReading>("loading");
  useEffect(() => {
    const controller = new AbortController();
    setRead("loading");
    loadCuratedRecord(map.folder, map.manifest, row, protein.accession, {
      signal: controller.signal,
    }).then(
      (record) => {
        if (!controller.signal.aborted) setRead(record ?? "absent");
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("The function statement could not be loaded:", error);
        setRead("failed");
      },
    );
    return () => controller.abort();
  }, [map, row, protein]);
  return read;
}

function useBackbone(map: AtlasMap, row: number, protein: ProteinRecord): BackboneReading | null {
  const [read, setRead] = useState<BackboneReading | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setRead(null);
    const load = async () => {
      const record = await loadStructureRecord(map.folder, map.manifest, row, protein, { signal });
      if (!("models" in record)) return;
      const model = record.models[0];
      if (model === undefined) return;
      const residues = await loadBackbone(map.folder, record.pack, model, { signal });
      if (signal.aborted) return;
      const piece = record.status === "fragments" ? { start: model.start, end: model.end } : null;
      setRead({ residues, source: record.source.name, piece });
    };
    load().catch((error: unknown) => {
      // The drawing is left out rather than replaced; the protein's page says what failed.
      if (!signal.aborted) console.error("The backbone could not be loaded:", error);
    });
    return () => controller.abort();
  }, [map, row, protein]);
  return read;
}

/** The panel's heading: the protein's symbol, its name and its role. */
export function ProteinHeading({
  map,
  protein,
  titleId,
  headingRef,
}: {
  map: AtlasMap;
  protein: ProteinRecord;
  titleId: string;
  headingRef: (element: HTMLHeadingElement | null) => void;
}) {
  const role = map.manifest.categories[protein.category];
  return (
    <div className="protein-heading">
      <h2 id={titleId} ref={headingRef} tabIndex={-1}>
        {shortName(protein)}
      </h2>
      <p className="protein-name">{protein.name ?? "No recommended name recorded"}</p>
      {role ? (
        <p className="protein-role">
          <span
            aria-hidden="true"
            className="role-dot"
            style={{ background: roleColour(role.id, [role.id]) }}
          />
          {role.label}
        </p>
      ) : null}
    </div>
  );
}

function FunctionStatement({ read, by }: { read: FunctionReading; by: string }) {
  if (read === "absent") return null;
  if (read === "loading")
    return (
      <div className="protein-function" aria-busy="true">
        <p className="protein-waiting">Reading what UniProt says it does…</p>
      </div>
    );
  if (read === "failed")
    return <p className="protein-gap">UniProt's function statement could not be loaded.</p>;
  const first = read.comments.find((comment) => comment.type === "function");
  if (first === undefined)
    return (
      <p className="protein-gap">
        UniProt recorded no function statement for this protein in this edition.
      </p>
    );
  return (
    <div className="protein-function" data-testid="function">
      <p className="protein-prose">
        {first.molecule ? <strong>{first.molecule}. </strong> : null}
        {functionSentence(first.text)}
      </p>
      <KindMark kind="curated" by={by} />
    </div>
  );
}

/** How many rows of a list the panel around it has below its edge, where it scrolls. */
function useOutOfSight(list: RefObject<HTMLElement | null>, rowCount: number): number {
  const [below, setBelow] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a list that arrives may take the room it was kept.
  useEffect(() => {
    const rows = list.current;
    const body = rows?.closest<HTMLElement>(".floating-panel-body");
    if (!rows || !body) return;
    const count = () => {
      const foot = body.querySelector(".protein-actions")?.getBoundingClientRect().top;
      const edge = Math.min(body.getBoundingClientRect().bottom, foot ?? Infinity) + 1;
      setBelow([...rows.children].filter((r) => r.getBoundingClientRect().bottom > edge).length);
    };
    count();
    const observer = new ResizeObserver(count);
    observer.observe(rows);
    observer.observe(body);
    // What stands above the list arrives after it and moves it down.
    if (body.firstElementChild) observer.observe(body.firstElementChild);
    body.addEventListener("scroll", count, { passive: true });
    return () => {
      observer.disconnect();
      body.removeEventListener("scroll", count);
    };
  }, [list, rowCount]);
  return below;
}

function Closest(
  props: Pick<SelectedProteinProps, "map" | "details" | "row" | "closest" | "onChoose">,
) {
  const { closest } = props;
  if (closest.status === "none") return null;
  if (closest.status === "failed")
    return <p className="protein-gap">The list of its closest proteins could not be loaded.</p>;
  return <ClosestList {...props} />;
}

function ClosestList({
  map,
  details,
  row: chosen,
  closest,
  onChoose,
}: Pick<SelectedProteinProps, "map" | "details" | "row" | "closest" | "onChoose">) {
  const list = useRef<HTMLUListElement>(null);
  const below = useOutOfSight(list, closest.status === "ready" ? closest.rows.length : 0);
  const { manifest } = map;
  const nearness =
    closest.status === "ready"
      ? nearnessNote(map.points, chosen, closest.rows, (other) => {
          const protein = details.proteins[other];
          return protein ? shortName(protein) : "";
        })
      : null;
  return (
    <section className="protein-closest" aria-labelledby="closest-title" data-testid="closest">
      <div className="closest-head">
        <h3 id="closest-title">Closest by sequence</h3>
        {below > 0 ? (
          // Assistive technology is given the whole list as it is.
          <span aria-hidden="true" className="closest-below" data-testid="closest-below">
            {below} more ↓
          </span>
        ) : null}
        <KindMark kind="predicted" />
      </div>
      <ul
        ref={list}
        className="closest-list"
        aria-busy={closest.status === "loading"}
        data-long={
          closest.status === "ready" &&
          closest.rows.some((other) => {
            const protein = details.proteins[other];
            return protein !== undefined && shortName(protein).length > SHORT_NAME;
          })
        }
      >
        {closest.status === "ready"
          ? closest.proteins.map(({ row, similarity }) => {
              const protein = details.proteins[row];
              const role = protein ? manifest.categories[protein.category]?.id : undefined;
              if (protein === undefined) return null;
              return (
                <li key={row}>
                  <button type="button" onClick={() => onChoose(row)}>
                    <span
                      aria-hidden="true"
                      className="role-dot"
                      style={role ? { background: roleColour(role, [role]) } : undefined}
                    />
                    <span className="closest-name">{shortName(protein)}</span>
                    <span className="closest-score">
                      <span className="sr-only">similarity </span>
                      {similarity.toFixed(2)}
                    </span>
                  </button>
                </li>
              );
            })
          : null}
      </ul>
      <p className="closest-note">
        {manifest.sample
          ? `Compared only with this sample's own ${formatCount(manifest.rowCount)} proteins. `
          : null}
        {nearness}
      </p>
    </section>
  );
}

function Origin({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt>{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Origins({
  details,
  protein,
  closest,
  read,
  source,
}: {
  details: ReleaseDetails;
  protein: ProteinRecord;
  closest: ClosestReading;
  read: FunctionReading;
  source: string | undefined;
}) {
  const group = protein.group === null ? undefined : details.groupByNumber.get(protein.group);
  return (
    <dl className="origins">
      <Origin term="Name, gene and length">
        Curated by UniProt, entry{" "}
        <a
          className="font-mono underline"
          href={`https://www.uniprot.org/uniprotkb/${protein.accession}/entry`}
          rel="noreferrer"
          target="_blank"
        >
          {protein.accession}
        </a>
        : {formatCount(protein.length)} amino acids in its canonical sequence.
      </Origin>
      <Origin term="How much is known">
        UniProt's annotation score:{" "}
        {protein.annotationScore === null ? "not recorded" : `${protein.annotationScore} of 5`}. It
        says how much is recorded about the protein, not how reliable it is.
      </Origin>
      <Origin term="Role">
        GenomeCanvas's own grouping of UniProt's curated keywords; not yet reviewed by a biologist.
      </Origin>
      {typeof read === "object" ? (
        <Origin term="Function">
          Curated by UniProt,{" "}
          <a
            className="underline"
            href={`https://rest.uniprot.org/unisave/${read.accession}?format=txt&versions=${read.version}`}
            rel="noreferrer"
            target="_blank"
          >
            entry version {read.version}
          </a>
          . It may cite experiments, similar sequences or computed predictions.
        </Origin>
      ) : null}
      {source ? (
        <Origin term="Backbone">
          Predicted by {source}, not measured. A flat view of the model, scaled to fit.
        </Origin>
      ) : null}
      {closest.status === "ready" ? (
        <Origin term="Closest by sequence">Predicted. {closest.method}</Origin>
      ) : null}
      {protein.group === null ? null : (
        <Origin term="Place on the map">
          Predicted from a language model's summary of the sequence.{" "}
          {group?.name
            ? `Its group's name: ${group.label}. The name is a curated annotation unusually common in the group${group.name.wording === "reworded" ? `, in GenomeCanvas's shorter wording of “${group.name.term}”` : ""}; it does not describe every member.`
            : "It is in a group without a name, because no annotation passes the naming rule for it."}
        </Origin>
      )}
    </dl>
  );
}

export function SelectedProtein({
  map,
  details,
  row,
  closest,
  onChoose,
  onFocusAccession,
  onCompare,
  onContent,
}: SelectedProteinProps) {
  const protein = details.proteins[row];
  if (protein === undefined) return null;
  return (
    <Contents
      {...{ map, details, row, protein, closest, onChoose, onFocusAccession, onCompare, onContent }}
    />
  );
}

function Contents({
  map,
  details,
  row,
  protein,
  closest,
  onChoose,
  onFocusAccession,
  onCompare,
  onContent,
}: SelectedProteinProps & { readonly protein: ProteinRecord }) {
  const read = useFunction(map, row, protein);
  const backbone = useBackbone(map, row, protein);
  const unplaced = details.unplacedByRow.get(row);
  const uniprot = map.manifest.sources.find((source) => source.id === "uniprot");
  // biome-ignore lint/correctness/useExhaustiveDependencies: each of these arriving changes the panel's height.
  useLayoutEffect(onContent, [read, backbone, closest.status, onContent]);
  return (
    <div className="protein-body">
      {unplaced === undefined ? null : (
        <div className="protein-unplaced" data-testid="not-on-map">
          <p>
            <strong>Not on the map.</strong> {unplaced.reason}
          </p>
          <SameGene
            details={details}
            accessions={unplaced.sameGenePlaced}
            onFocusAccession={onFocusAccession}
          />
        </div>
      )}
      <FunctionStatement read={read} by={uniprot ? `UniProt ${uniprot.version}` : "UniProt"} />
      {backbone === null ? null : (
        <figure className="protein-backbone">
          <SmallBackbone
            residues={backbone.residues}
            label={`Predicted backbone of ${shortName(protein)}`}
          />
          <figcaption>
            <KindMark kind="predicted" />
            {backbone.piece ? (
              <span>
                Amino acids {formatCount(backbone.piece.start)} to {formatCount(backbone.piece.end)}
              </span>
            ) : null}
          </figcaption>
        </figure>
      )}
      <Closest {...{ map, details, row, closest, onChoose }} />
      <div className="protein-actions">
        <a className="protein-open" href={proteinPageHref(protein.accession, map.manifest)}>
          Open protein page
        </a>
        {onCompare ? (
          <button type="button" onClick={onCompare}>
            Compare shapes
          </button>
        ) : null}
      </div>
      <Disclosure summary="Where this comes from">
        <Origins
          details={details}
          protein={protein}
          closest={closest}
          read={read}
          source={backbone?.source}
        />
      </Disclosure>
    </div>
  );
}
