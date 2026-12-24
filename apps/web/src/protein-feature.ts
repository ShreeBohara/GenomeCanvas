import type { BackboneModel, CuratedRecord } from "@genomecanvas/query";

export type SequenceFeature = CuratedRecord["features"][number];
export type FeatureMark = { begin: number; end: number; endpointsOnly: boolean };

export function hasBondEndpoints(feature: SequenceFeature) {
  return feature.type === "disulfide bond" || feature.type === "cross-link";
}
function positionText(p: SequenceFeature["begin"]): string {
  if (p.value === null)
    return p.qualifier === "unknown" ? "unknown" : `position unspecified (${p.qualifier})`;
  if (p.qualifier === "certain") return String(p.value);
  return p.qualifier === "uncertain" ? `${p.value} (uncertain)` : `${p.qualifier} ${p.value}`;
}
export function featurePositions(feature: SequenceFeature): string {
  const begin = positionText(feature.begin),
    end = positionText(feature.end);
  if (begin === end) return begin;
  return hasBondEndpoints(feature) ? `${begin} and ${end}` : `${begin}–${end}`;
}
export function modelMark(feature: SequenceFeature, model: BackboneModel): FeatureMark | null {
  const { begin, end } = feature;
  if (
    !model.sequenceMatch ||
    feature.sequence !== null ||
    begin.qualifier !== "certain" ||
    end.qualifier !== "certain" ||
    begin.value === null ||
    end.value === null ||
    begin.value > end.value ||
    begin.value < model.start ||
    end.value > model.end
  )
    return null;
  return {
    begin: begin.value - model.start,
    end: end.value - model.start,
    endpointsOnly: hasBondEndpoints(feature),
  };
}
