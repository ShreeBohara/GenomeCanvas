import {
  initialStructureView,
  reduceStructure,
  type StructureCommand,
} from "@genomecanvas/protocol";
import {
  type AtlasMap,
  type BackboneModel,
  type BackboneResidue,
  loadBackbone,
  loadStructureRecord,
  type ProteinRecord,
  type StructureRecord,
} from "@genomecanvas/query";
import { useEffect, useMemo, useState } from "react";
import { BANDS, confidenceStrip } from "./backbone-drawing.js";
import { BackbonePlate } from "./backbone-plate.js";
import { formatCount } from "./format.js";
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
}: {
  model: BackboneModel;
  record: ModelRecord;
  map: AtlasMap;
  view: ReturnType<typeof initialStructureView>;
  issue: (command: StructureCommand) => void;
}) {
  const [read, setRead] = useState<Read<readonly BackboneResidue[]>>(null);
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
      <div className="bb-spread">
        <div>
          <BackbonePlate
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

function Models({ record, map }: { record: ModelRecord; map: AtlasMap }) {
  const initial = record.models[0];
  const [view, setView] = useState(() => initialStructureView(initial?.fragment ?? 0));
  const fragments = useMemo(() => record.models.map((model) => model.fragment), [record.models]);
  const issue = (command: StructureCommand) =>
    setView((current) => reduceStructure(current, command, fragments));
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
  protein,
  row,
}: {
  map: AtlasMap;
  protein: ProteinRecord;
  row: number;
}) {
  const [read, setRead] = useState<Read<StructureRecord>>(null);
  useEffect(() => {
    const controller = new AbortController();
    void loadStructureRecord(map.folder, map.manifest, row, protein, {
      signal: controller.signal,
    }).then(
      (value) => {
        if (!controller.signal.aborted) setRead({ value });
      },
      () => {
        if (!controller.signal.aborted) setRead({ error: true });
      },
    );
    return () => controller.abort();
  }, [map, protein, row]);
  const record = read && "value" in read ? read.value : null;
  const source = record && "source" in record ? record.source : null;
  return (
    <section className="bb-section" aria-labelledby="bb-title">
      <header className="bb-header">
        <h2 id="bb-title">Predicted structure</h2>
        {source && (
          <p>
            <a
              href={
                record?.status === "single"
                  ? `https://alphafold.ebi.ac.uk/entry/${protein.accession}`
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
      {record && "models" in record && <Models record={record} map={map} />}
    </section>
  );
}
