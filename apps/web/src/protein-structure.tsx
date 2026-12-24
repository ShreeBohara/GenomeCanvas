import type { initialStructureView, StructureCommand } from "@genomecanvas/protocol";
import {
  type AtlasMap,
  type BackboneModel,
  type BackboneResidue,
  type CuratedRecord,
  loadBackbone,
  type StructureRecord,
} from "@genomecanvas/query";
import { useEffect, useMemo, useState } from "react";
import { BANDS, confidenceStrip } from "./backbone-drawing.js";
import { BackbonePlate } from "./backbone-plate.js";
import { formatCount } from "./format.js";
import { featurePositions, hasBondEndpoints, modelMark } from "./protein-feature.js";
import type { ProteinModelReading } from "./use-protein-model.js";
import "./protein-structure.css";

type ModelRecord = Extract<StructureRecord, { models: readonly BackboneModel[] }>;
type Read<T> = { value: T } | { error: true } | null;

const secondaryLabels = ["Helix", "Strand", "Other"];
const range = (model: BackboneModel) => `${formatCount(model.start)}–${formatCount(model.end)}`;

function Confidence({ model }: { model: BackboneModel }) {
  return (
    <div className="bb-confidence">
      <h3>Local confidence</h3>
      <p className="bb-score">
        <strong>{model.mean.toFixed(1)}</strong>
        <span>mean pLDDT</span>
      </p>
      <p className="pr-caption">
        pLDDT estimates how reliably each residue fits with its neighbours. Confident regions are
        blue. Yellow and orange mark increasing uncertainty.
      </p>
      <dl className="bb-legend" aria-label="Residues by predicted confidence">
        {model.confidence.map((count, index) => (
          <div key={BANDS[index]?.label}>
            <dt>
              <i style={{ backgroundColor: BANDS[index]?.colour }} />
              {BANDS[index]?.label}
            </dt>
            <dd>{formatCount(count)}</dd>
          </div>
        ))}
      </dl>
      <p className="bb-unit">Counts in residues</p>
    </div>
  );
}

function ModelReading({
  model,
  record,
  map,
  view,
  issue,
  annotations,
}: {
  annotations: CuratedRecord | null;
  model: BackboneModel;
  record: ModelRecord;
  map: AtlasMap;
  view: ReturnType<typeof initialStructureView>;
  issue: (command: StructureCommand) => void;
}) {
  const [read, setRead] = useState<Read<readonly BackboneResidue[]>>(null);
  const [featureListOpen, setFeatureListOpen] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void loadBackbone(map.folder, record.pack, model, { signal: controller.signal }).then(
      (value) => {
        if (!controller.signal.aborted) setRead({ value });
      },
      () => {
        if (!controller.signal.aborted) setRead({ error: true });
      },
    );
    return () => controller.abort();
  }, [map.folder, record.pack, model]);
  const strip = useMemo(
    () => (read && "value" in read ? confidenceStrip(read.value) : undefined),
    [read],
  );
  const features = useMemo(
    () => annotations?.features.filter((f) => modelMark(f, model)) ?? [],
    [model, annotations],
  );
  const feature = features.find((f) => f.ordinal === view.feature);
  const highlight = feature ? modelMark(feature, model) : null;
  if (!read)
    return (
      <p role="status" className="bb-message">
        Reading the predicted backbone for residues {range(model)}…
      </p>
    );
  if ("error" in read)
    return (
      <p role="status" className="bb-message">
        The coordinates for residues {range(model)} could not be verified in this edition. A
        connection problem or damaged file can prevent this model from being shown.
      </p>
    );
  return (
    <>
      {!model.sequenceMatch && <p className="bb-mismatch">{model.sequenceNote}</p>}
      {feature && (
        <p role="status" className="bb-feature-status">
          Marked in magenta · {feature.type} ·{" "}
          {feature.begin.value === feature.end.value ? "residue" : "residues"}{" "}
          {featurePositions(feature)}.{" "}
          {hasBondEndpoints(feature)
            ? "Rings identify the annotated residues on the predicted backbone. The bond geometry is unknown here."
            : "The mark follows the predicted backbone, including buried residues."}
        </p>
      )}
      <div className="bb-spread">
        <div>
          <BackbonePlate
            highlight={highlight}
            residues={read.value}
            view={view}
            issue={issue}
            label={`Residues ${range(model)}`}
          />
          <div className="bb-sequence">
            <div>
              <span>Confidence along the sequence</span>
              <span>Residues {range(model)}</span>
            </div>
            <i aria-hidden="true" style={{ background: strip }} />
          </div>
        </div>
        <Confidence model={model} />
      </div>
      {annotations && (
        <details
          className="bb-mapping"
          onToggle={(event) => setFeatureListOpen(event.currentTarget.open)}
        >
          <summary>Locate a curated sequence feature</summary>
          {featureListOpen &&
            (!model.sequenceMatch ? (
              <p>
                The model uses a different sequence. Its residue numbers cannot be matched here to
                these UniProt features.
              </p>
            ) : features.length === 0 ? (
              <p>No canonical feature has exact endpoints wholly within this model.</p>
            ) : (
              <>
                <label htmlFor="bb-feature">Feature within residues {range(model)}</label>
                <select
                  id="bb-feature"
                  value={view.feature ?? ""}
                  onChange={(event) =>
                    issue({
                      type: "mark-feature",
                      ordinal:
                        event.currentTarget.value === "" ? null : Number(event.currentTarget.value),
                    })
                  }
                >
                  <option value="">Choose a feature</option>
                  {features.map((f) => (
                    <option key={f.ordinal} value={f.ordinal}>
                      {featurePositions(f)} · {f.type}
                      {f.description && ` · ${f.description}`}
                      {f.id && ` · ${f.id}`}
                    </option>
                  ))}
                </select>
                <p>
                  Only canonical features with exact positions entirely inside this model are
                  listed.
                </p>
              </>
            ))}
        </details>
      )}
      <div className="bb-notes">
        <div>
          <h3>Reading the backbone</h3>
          <p>
            The trace joins the alpha-carbon atoms in sequence order. Its shape and colours come
            from a computational prediction.
          </p>
          {model.sequenceMatch && <p>{model.sequenceNote}</p>}
        </div>
        <div>
          <h3>Predicted secondary structure</h3>
          <dl className="bb-secondary">
            {model.secondary.map((count, i) => (
              <div key={secondaryLabels[i]}>
                <dt>{secondaryLabels[i]}</dt>
                <dd>{formatCount(count)}</dd>
              </div>
            ))}
          </dl>
          <p>Counts in residues. Other includes turns, bends and unassigned residues.</p>
        </div>
      </div>
    </>
  );
}

function Models({
  record,
  map,
  annotations,
  view,
  issue,
}: {
  record: ModelRecord;
  map: AtlasMap;
  annotations: CuratedRecord | null;
  view: ProteinModelReading["view"];
  issue: ProteinModelReading["issue"];
}) {
  const model = record.models.find((candidate) => candidate.fragment === view.fragment);
  if (!model) return null;
  return (
    <>
      {record.status === "fragments" && (
        <div className="bb-pieces">
          <div>
            <label htmlFor="bb-fragment">Model fragment</label>
            <select
              id="bb-fragment"
              value={view.fragment}
              onChange={(event) =>
                issue({ type: "select-fragment", fragment: Number(event.currentTarget.value) })
              }
            >
              {record.models.map((item) => (
                <option key={item.fragment} value={item.fragment}>
                  Fragment {item.fragment} · residues {range(item)}
                </option>
              ))}
            </select>
          </div>
          <p>
            AlphaFold predicted {formatCount(record.models.length)} pieces separately. Each has its
            own orientation. Their relative positions are unknown.
          </p>
        </div>
      )}
      <ModelReading
        annotations={annotations}
        key={model.fragment}
        record={record}
        map={map}
        model={model}
        view={view}
        issue={issue}
      />
    </>
  );
}

export function ProteinStructure({
  map,
  reading,
  annotations,
  accession,
}: {
  map: AtlasMap;
  reading: ProteinModelReading;
  annotations: CuratedRecord | null;
  accession: string;
}) {
  const { read, record, view, issue } = reading;
  const source = record && "source" in record ? record.source : null;
  return (
    <section className="bb-section" aria-labelledby="bb-title">
      <header className="bb-header">
        <h2 tabIndex={-1} id="bb-title">
          Predicted structure
        </h2>
        {source && (
          <p>
            <a
              href={
                record?.status === "single"
                  ? `https://alphafold.ebi.ac.uk/entry/${accession}`
                  : "https://alphafold.ebi.ac.uk/download"
              }
              target="_blank"
              rel="noreferrer"
            >
              {source.name}
            </a>{" "}
            <span>·</span> {source.version}
          </p>
        )}
      </header>
      {!read && (
        <p className="bb-message" role="status">
          Reading the model evidence…
        </p>
      )}
      {read && "error" in read && (
        <p className="bb-message" role="status">
          The structure evidence for this protein could not be verified. Its coordinates are
          unavailable.
        </p>
      )}
      {record?.status === "historic" && (
        <p className="bb-message">
          This atlas edition predates the structure data. It has no model evidence to show.
        </p>
      )}
      {record?.status === "missing" && (
        <div className="bb-message">
          <strong>No predicted model in this edition</strong>
          <p>{record.reason}</p>
        </div>
      )}
      {record && "models" in record && (
        <Models record={record} map={map} annotations={annotations} view={view} issue={issue} />
      )}
    </section>
  );
}
