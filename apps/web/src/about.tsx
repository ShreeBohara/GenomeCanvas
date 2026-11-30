import type { AtlasMap } from "@genomecanvas/query";
import { classToken } from "@genomecanvas/ui";
import { useMemo } from "react";
import { formatCount, formatShare } from "./format.js";

/** What the map is, in one line that never leaves the screen. Every number is the release's. */
export function WhatThisIs({ map }: { map: AtlasMap }) {
  const { placedCount, rowCount } = map.manifest;
  return (
    <p className="text-muted text-xs" data-testid="what-this-is">
      {formatCount(placedCount)} of the {formatCount(rowCount)} reviewed human proteins in this
      release, placed so that proteins with similar sequences sit close together.
    </p>
  );
}

/** How far to trust the map, shown where the map is: the release's own limits and measurements. */
export function Trust({ map }: { map: AtlasMap }) {
  const { limits, map: description } = map.manifest;
  return (
    <details open className="group" data-testid="trust">
      <summary className="cursor-pointer font-semibold text-sm">How far to trust this map</summary>
      <div className="mt-2 space-y-2 text-xs">
        <p>
          <span className="font-semibold">Positions are predicted, not measured.</span> They were
          laid out by {description.method}, from a language model's summary of each protein's
          sequence.
        </p>
        <p>
          Measured on the whole map: of each protein's ten closest neighbours by that summary,{" "}
          <span className="font-semibold">{formatShare(description.neighboursKeptAt10)}</span> are
          among its ten closest dots here. The rest are nearby, not the very closest.
        </p>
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
    <section aria-labelledby="legend-title">
      <h2 id="legend-title" className="font-semibold text-sm">
        Colour: broad role
      </h2>
      <p className="text-muted text-xs">
        GenomeCanvas's own grouping of the keywords UniProt's curators assign; not yet reviewed by a
        biologist. Counts are proteins on the map.
      </p>
      <ul className="mt-1 grid grid-cols-1 gap-x-3 text-xs" data-testid="legend">
        {categories.map((c, i) => (
          <li key={c.id} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-line"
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
    <section aria-labelledby="sources-title" className="text-muted text-xs" data-testid="sources">
      <h2 id="sources-title" className="font-semibold text-ink text-sm">
        Data sources
      </h2>
      <ul className="mt-1 space-y-1">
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
    </section>
  );
}
