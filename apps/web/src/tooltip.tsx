// A short label that appears beside a control on hover, on keyboard focus, or
// when a finger rests on the control for half a second. It stays while the
// pointer is over it, goes on Escape, and never holds anything that can be
// clicked (WCAG 1.4.13). On a touch screen it stays after the finger lifts, until
// the next touch, and the press that showed it does not also operate the control.
import { type ReactNode, useEffect, useId, useRef, useState } from "react";

interface TooltipProps {
  readonly content: string;
  /**
   * "label" when the control's own name already says the same words: the tip
   * is then only drawn, not read twice. "description" adds it to what is read.
   */
  readonly reads: "label" | "description";
  readonly children: (describedBy: string | undefined) => ReactNode;
  readonly placement?: "below" | "above";
  /** "end" lines the tip up with the control's right edge, for controls at the window's edge. */
  readonly align?: "center" | "end";
}

const SHOW_AFTER_MS = 350;
// As long as the platforms' own long press, so a tap never shows the tip.
const HOLD_MS = 500;

export function Tooltip({
  content,
  reads,
  children,
  placement = "below",
  align = "center",
}: TooltipProps) {
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const touching = useRef(false);
  const held = useRef(false);
  const clear = () => window.clearTimeout(timer.current);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && anchor.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the wrapper only listens for hover, presses and focus within it; the control inside is what a reader operates.
    <span
      ref={anchor}
      className="tooltip-anchor"
      onPointerEnter={(event) => {
        if (event.pointerType === "touch") return;
        clear();
        timer.current = window.setTimeout(() => setOpen(true), SHOW_AFTER_MS);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "touch") return;
        clear();
        setOpen(false);
      }}
      onPointerDown={(event) => {
        held.current = false;
        if (event.pointerType !== "touch") return;
        touching.current = true;
        setOpen(false);
        clear();
        timer.current = window.setTimeout(() => {
          held.current = true;
          setOpen(true);
        }, HOLD_MS);
      }}
      onPointerUp={() => {
        touching.current = false;
        clear();
      }}
      onPointerCancel={() => {
        touching.current = false;
        clear();
      }}
      onContextMenu={(event) => {
        // A finger resting on the control asks for its label, not the browser's menu.
        if (touching.current) event.preventDefault();
      }}
      onClickCapture={(event) => {
        if (!held.current) return;
        held.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
      onKeyDownCapture={() => {
        held.current = false;
      }}
      onFocus={(event) => {
        if (event.target instanceof HTMLElement && event.target.matches(":focus-visible"))
          setOpen(true);
      }}
      onBlur={() => setOpen(false)}
    >
      {children(reads === "description" ? id : undefined)}
      <span
        id={id}
        role={reads === "description" ? "tooltip" : undefined}
        aria-hidden={reads === "label" ? true : undefined}
        className={`tooltip tooltip-${placement}${align === "end" ? " tooltip-end" : ""}`}
        data-open={open}
      >
        {content}
      </span>
    </span>
  );
}
