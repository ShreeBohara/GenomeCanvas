import type { AtlasMap } from "@genomecanvas/query";
import { classToken } from "@genomecanvas/ui";
import { useMemo } from "react";
import { formatCount, formatShare } from "./format.js";

/** What the map is, in one line that never leaves the screen. Every number is the release's. */
export function WhatThisIs({ map }: { map: AtlasMap }) {
  const { placedCount, rowCount } = map.manifest;
  return (
    <p className="map-overview" data-testid="what-this-is">
      {formatCount(placedCount)} of the {formatCount(rowCount)} reviewed human proteins are mapped.
      Nearby points suggest similar sequences. Ignore long-range distances.
    </p>
  );
}

/** How far to trust the map, shown where the map is: the release's own limits and measurements. */
export function Trust({ map }: { map: AtlasMap }) {
  const { limits, map: description } = map.manifest;
  return (
    <details className="note" data-testid="trust">
      <summary>Method and limits</summary>
      <div className="mt-2 space-y-2 text-xs">
        <p>
          <span className="font-semibold">Positions are predicted, not measured.</span> They were
          laid out by {description.method}, from a language model's summary of each protein's
          sequence.
        </p>
        <p>
          Measured on the whole map: of each protein's ten closest neighbours by that summary,{" "}
          <span className="font-semibold">{formatShare(description.neighboursKeptAt10)}</span> are
          among its ten closest dots here.
        </p>
        {Object.keys(map.manifest.shapeFiles ?? {}).length > 0 ? (
          <p>
            Zoom in to compare predicted backbones where there is room. Each outline is a flat view
            of one model, scaled to fit. Its size and orientation cannot be compared between
            proteins. Colour identifies protein role. Crowded proteins and those with missing or
            separate models keep their dots.
          </p>
        ) : null}
        <ul className="list-disc space-y-1 pl-4 text-muted">
          {limits.map((sentence) => (
            <li key={sentence}>{sentence}</li>
          ))}
        </ul>
      </div>
    </details>
  );
}

/** The colour classes with the number of placed proteins in each, counted from the points. */
export function Legend({ map }: { map: AtlasMap }) {
  const { categories } = map.manifest;
  const counts = useMemo(() => {
    const out = new Array<number>(categories.length).fill(0);
    const { x, category } = map.points;
    for (let i = 0; i < category.length; i++) {
      if (!Number.isNaN(x[i])) out[category[i] as number] = (out[category[i] as number] ?? 0) + 1;
    }
    return out;
  }, [map, categories.length]);
  return (
    <section aria-labelledby="legend-title" className="roles-section">
      <h2 id="legend-title" className="rail-title">
        Protein roles
      </h2>
      <p className="rail-description">
        Colour groups mapped proteins by broad role. GenomeCanvas assigns roles from UniProt’s
        curated keywords. These groupings await biological review.
      </p>
      <ul className="roles-list" data-testid="legend">
        {categories.map((c, i) => (
          <li key={c.id} className="role-row">
            <span
              aria-hidden="true"
              className="role-dot"
              style={{ background: `var(${classToken(c.id)})` }}
            />
            <span className="grow">{c.label}</span>
            <span className="font-mono tabular-nums text-muted">{formatCount(counts[i] ?? 0)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Each source's name, version and licence, as the licences ask. */
export function Sources({ map }: { map: AtlasMap }) {
  return (
    <details className="note" data-testid="sources">
      <summary>Sources and licences</summary>
      <ul className="source-list">
        {map.manifest.sources.map((s) => (
          <li key={s.id}>
            {s.name}, version {s.version}.{" "}
            <a className="underline" href={s.licenceUrl} rel="noreferrer" target="_blank">
              Licence: {s.licence}
            </a>
            . <span>{s.attribution}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
