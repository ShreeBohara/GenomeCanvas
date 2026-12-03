import { type AtlasMap, loadCuratedRecord, type ProteinRecord } from "@genomecanvas/query";
import { lazy, Suspense, useEffect, useState } from "react";
import { afterRecordPaint } from "./after-record-paint.js";
import { type AnnotationRead, ProteinAnnotations } from "./protein-annotations.js";
import { useProteinModel } from "./use-protein-model.js";

const Structure = lazy(async () => {
  try {
    const module = await import("./protein-structure.js");
    return { default: module.ProteinStructure };
  } catch {
    return {
      default: () => <p className="pr-caption">The predicted structure could not be loaded.</p>,
    };
  }
});

export function ProteinBiology({
  map,
  protein,
  row,
  release,
}: {
  map: AtlasMap;
  protein: ProteinRecord;
  row: number;
  release: string | undefined;
}) {
  const model = useProteinModel(map, protein, row);
  const [annotations, setAnnotations] = useState<AnnotationRead>(null);
  useEffect(() => {
    const controller = new AbortController();
    const cancel = afterRecordPaint(() => {
      void loadCuratedRecord(map.folder, map.manifest, row, protein.accession, {
        signal: controller.signal,
      }).then(
        (value) => {
          if (!controller.signal.aborted) setAnnotations(value ?? "historic");
        },
        () => {
          if (!controller.signal.aborted) setAnnotations("failed");
        },
      );
    });
    return () => {
      cancel();
      controller.abort();
    };
  }, [map, row, protein]);
  return (
    <>
      <ProteinAnnotations locator={model.locator} read={annotations} release={release} />
      <Suspense
        fallback={
          <p className="pr-caption" role="status">
            Reading the structure evidence…
          </p>
        }
      >
        <Structure
          map={map}
          reading={model}
          accession={protein.accession}
          annotations={typeof annotations === "object" ? annotations : null}
        />
      </Suspense>
    </>
  );
}
