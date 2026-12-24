import {
  initialStructureView,
  reduceStructure,
  type StructureCommand,
} from "@genomecanvas/protocol";
import {
  type AtlasMap,
  type BackboneModel,
  loadStructureRecord,
  type ProteinRecord,
  type StructureRecord,
} from "@genomecanvas/query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { afterRecordPaint } from "./after-record-paint.js";
import { modelMark, type SequenceFeature } from "./protein-feature.js";

const NO_MODELS: readonly BackboneModel[] = [];

export function useProteinModel(map: AtlasMap, protein: ProteinRecord, row: number) {
  const [read, setRead] = useState<{ value: StructureRecord } | { error: true } | null>(null);
  // The checked structure index numbers the first deposited piece 1.
  const [view, setView] = useState(() => initialStructureView(1));
  useEffect(() => {
    const controller = new AbortController();
    const cancel = afterRecordPaint(() => {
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
    });
    return () => {
      cancel();
      controller.abort();
    };
  }, [map, protein, row]);
  const record = read && "value" in read ? read.value : null;
  const models = record && "models" in record ? record.models : NO_MODELS;
  const fragments = useMemo(() => models.map((m) => m.fragment), [models]);
  const issue = useCallback(
    (command: StructureCommand) =>
      setView((current) => reduceStructure(current, command, fragments)),
    [fragments],
  );
  const locator = useMemo(() => {
    const featureFragment = (feature: SequenceFeature) => {
      const active = models.find((m) => m.fragment === view.fragment);
      if (active && modelMark(feature, active)) return active.fragment;
      return models.find((m) => modelMark(feature, m))?.fragment;
    };
    const locateFeature = (feature: SequenceFeature) => {
      const fragment = featureFragment(feature);
      if (fragment === undefined) return;
      issue({ type: "select-fragment", fragment });
      issue({ type: "mark-feature", ordinal: feature.ordinal });
      document.getElementById("bb-title")?.focus();
    };
    return { featureFragment, locateFeature };
  }, [models, view.fragment, issue]);
  return { read, record, view, issue, locator };
}
export type ProteinModelReading = ReturnType<typeof useProteinModel>;
