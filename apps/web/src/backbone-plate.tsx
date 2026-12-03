import type { StructureCommand, StructureView } from "@genomecanvas/protocol";
import type { BackboneResidue } from "@genomecanvas/query";
import { useEffect, useMemo, useRef, useState } from "react";
import { drawTrace, frameTrace } from "./backbone-drawing.js";
import type { FeatureMark } from "./protein-feature.js";

const keys: Readonly<Record<string, StructureCommand>> = {
  ArrowLeft: { type: "rotate", horizontal: -0.23, vertical: 0 },
  ArrowRight: { type: "rotate", horizontal: 0.23, vertical: 0 },
  ArrowUp: { type: "rotate", horizontal: 0, vertical: 0.23 },
  ArrowDown: { type: "rotate", horizontal: 0, vertical: -0.23 },
  "+": { type: "zoom", factor: 1.25 },
  "=": { type: "zoom", factor: 1.25 },
  "-": { type: "zoom", factor: 0.8 },
  Home: { type: "reset-orientation" },
};

export function BackbonePlate({
  residues,
  view,
  issue,
  label,
  highlight,
}: {
  residues: readonly BackboneResidue[];
  view: StructureView;
  issue: (command: StructureCommand) => void;
  label: string;
  highlight: FeatureMark | null;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const trace = useMemo(() => frameTrace(residues), [residues]);
  useEffect(() => {
    const element = surface.current;
    if (!element || unavailable) return;
    // Chromium can suppress the next button click after a fast touch drag.
    // The model already consumes this movement through its pointer handler.
    const consumeDrag = (event: TouchEvent) => {
      if (drag.current && event.cancelable) event.preventDefault();
    };
    element.addEventListener("touchmove", consumeDrag, { passive: false });
    return () => element.removeEventListener("touchmove", consumeDrag);
  }, [unavailable]);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) {
      setUnavailable(true);
      return;
    }
    let paintedWidth = -1,
      paintedHeight = -1;
    const paint = () => {
      const { width, height } = element.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(width * ratio),
        h = Math.round(height * ratio);
      if (w === paintedWidth && h === paintedHeight) return;
      paintedWidth = w;
      paintedHeight = h;
      if (element.width !== w || element.height !== h) {
        element.width = w;
        element.height = h;
      }
      drawTrace(context, trace, view, width, height, highlight);
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(element);
    return () => observer.disconnect();
  }, [trace, view, highlight]);

  return (
    <div className="bb-plate">
      <div className="bb-plate-head">
        <span>Cα backbone</span>
        <span>{label}</span>
      </div>
      {unavailable ? (
        <p className="bb-plate-fallback">
          The drawing is unavailable. The confidence and secondary structure summaries describe this
          model below.
        </p>
      ) : (
        <div
          ref={surface}
          className="bb-orbit"
          role="application"
          aria-roledescription="molecular model"
          aria-label="Rotate predicted backbone"
          aria-describedby="bb-help"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: the molecular model accepts arrow keys, zoom and Home.
          tabIndex={0}
          onKeyDown={(event) => {
            const command = keys[event.key];
            if (command) {
              event.preventDefault();
              issue(command);
            }
          }}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          }}
          onPointerMove={(event) => {
            const p = drag.current;
            if (!p || event.pointerId !== p.id) return;
            issue({
              type: "rotate",
              horizontal: (event.clientX - p.x) * 0.012,
              vertical: (event.clientY - p.y) * 0.012,
            });
            drag.current = { id: p.id, x: event.clientX, y: event.clientY };
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        >
          <canvas
            ref={canvas}
            role="img"
            aria-label={`Predicted alpha-carbon trace, ${label}. Coloured by local confidence.${highlight ? " The selected sequence feature is marked in magenta." : ""}`}
          />
        </div>
      )}
      <div className="bb-controls">
        <span id="bb-help">
          {unavailable ? "Text summary below" : "Drag or use arrow keys to rotate"}
        </span>
        {!unavailable && (
          <div className="bb-buttons">
            <button
              type="button"
              aria-label="Zoom out"
              title="Zoom out"
              onClick={() => issue({ type: "zoom", factor: 0.8 })}
            >
              −
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              title="Zoom in"
              onClick={() => issue({ type: "zoom", factor: 1.25 })}
            >
              +
            </button>
            <button type="button" onClick={() => issue({ type: "reset-orientation" })}>
              Reset
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
