// The mark every value carries to say what kind of value it is (plan section
// 4.10): measured (someone observed it), curated (an expert database asserts
// it), predicted (a model computed it) or generated (a language model wrote
// it). Curated and predicted keep the shapes the map's
// caption and the walkthrough already use: a square on a heavy base, and a
// dashed ring. The shape says it at a glance and the words say it in full, so
// the mark never depends on colour.

export type ValueKind = "measured" | "curated" | "predicted" | "generated";

export const VALUE_KINDS: readonly ValueKind[] = ["measured", "curated", "predicted", "generated"];

const WORDS: Record<ValueKind, string> = {
  measured: "Measured",
  curated: "Curated",
  predicted: "Predicted",
  generated: "Written by AI",
};

function Shape({ kind }: { kind: ValueKind }) {
  switch (kind) {
    case "measured":
      return <rect width="10" height="10" rx="1" fill="currentColor" />;
    case "curated":
      return (
        <>
          <rect
            x="0.75"
            y="0.75"
            width="8.5"
            height="8.5"
            rx="1"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <rect y="7" width="10" height="3" rx="1" fill="currentColor" />
        </>
      );
    case "predicted":
      return (
        <circle
          cx="5"
          cy="5"
          r="4.25"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="2 1.6"
        />
      );
    case "generated":
      return (
        <>
          <circle cx="5" cy="5" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M5 0.75a4.25 4.25 0 0 0 0 8.5z" fill="currentColor" />
        </>
      );
  }
}

interface KindMarkProps {
  readonly kind: ValueKind;
  /** Who or what made the value: the curator, the model or the AI. */
  readonly by?: string;
  /** Hide the words from sight but keep them for screen readers. */
  readonly compact?: boolean;
}

export function KindMark({ kind, by, compact = false }: KindMarkProps) {
  const words = by ? `${WORDS[kind]} · ${by}` : WORDS[kind];
  return (
    <span className="kind-mark" data-kind={kind}>
      <svg aria-hidden="true" focusable="false" width="10" height="10" viewBox="0 0 10 10">
        <Shape kind={kind} />
      </svg>
      <span className={compact ? "sr-only" : undefined}>{words}</span>
    </span>
  );
}
