// A sheet that rises from the bottom of a phone screen over the map. It rests
// at a peek, at half height or at full height. A reader drags its handle,
// taps it to go up a place, or moves it with the arrow keys, Home and End.
import { type CSSProperties, type ReactNode, useEffect, useId, useRef, useState } from "react";
import {
  cycledPosition,
  nearestPosition,
  type SheetPosition,
  sheetHeight,
  steppedPosition,
} from "./phone-sheet-position.js";

// The handle's name says what a tap on it does next.
const ACTION: Record<SheetPosition, string> = {
  peek: "Show more of",
  half: "Show all of",
  full: "Show less of",
};

interface Drag {
  readonly startY: number;
  readonly startHeight: number;
  readonly height: number;
  readonly moved: boolean;
}

interface PhoneSheetProps {
  readonly title: string;
  readonly position: SheetPosition;
  readonly onPositionChange: (position: SheetPosition) => void;
  readonly children: ReactNode;
}

export function PhoneSheet({ title, position, onPositionChange, children }: PhoneSheetProps) {
  const sheet = useRef<HTMLElement>(null);
  const draggedLast = useRef(false);
  const [container, setContainer] = useState(0);
  const [drag, setDrag] = useState<Drag | null>(null);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    const parent = sheet.current?.parentElement;
    if (!parent) return;
    const measure = () => setContainer(parent.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);

  const height = drag ? drag.height : sheetHeight(position, container);
  const move = (next: SheetPosition) => {
    if (next !== position) onPositionChange(next);
  };

  return (
    <section
      ref={sheet}
      className="phone-sheet"
      aria-labelledby={titleId}
      data-position={position}
      data-dragging={drag !== null}
      style={{ "--sheet-height": `${height}px` } as CSSProperties}
    >
      <button
        type="button"
        className="sheet-handle"
        aria-label={`${ACTION[position]} ${title}`}
        aria-expanded={position !== "peek"}
        aria-controls={bodyId}
        aria-keyshortcuts="ArrowUp ArrowDown Home End"
        onClick={() => {
          if (draggedLast.current) {
            draggedLast.current = false;
            return;
          }
          move(cycledPosition(position));
        }}
        onKeyDown={(event) => {
          draggedLast.current = false;
          const next =
            event.key === "ArrowUp"
              ? steppedPosition(position, 1)
              : event.key === "ArrowDown"
                ? steppedPosition(position, -1)
                : event.key === "Home"
                  ? "peek"
                  : event.key === "End"
                    ? "full"
                    : null;
          if (next === null) return;
          event.preventDefault();
          move(next);
        }}
        onPointerDown={(event) => {
          // A finger that dragged gets no click afterwards, so the mark is cleared here.
          draggedLast.current = false;
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const start = sheetHeight(position, container);
          setDrag({ startY: event.clientY, startHeight: start, height: start, moved: false });
        }}
        onPointerMove={(event) => {
          if (drag === null) return;
          const travel = drag.startY - event.clientY;
          const lowest = sheetHeight("peek", container);
          const highest = sheetHeight("full", container);
          setDrag({
            ...drag,
            height: Math.min(highest, Math.max(lowest, drag.startHeight + travel)),
            moved: drag.moved || Math.abs(travel) > 4,
          });
        }}
        onPointerUp={() => {
          if (drag === null) return;
          if (drag.moved) {
            draggedLast.current = true;
            move(nearestPosition(drag.height, container));
          }
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
      />
      <h2 id={titleId} className="sheet-title">
        {title}
      </h2>
      <div id={bodyId} className="sheet-body" hidden={position === "peek" && drag === null}>
        {children}
      </div>
    </section>
  );
}
