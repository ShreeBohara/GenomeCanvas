/** Relative gestures leave the source coordinates and independently predicted pieces untouched. */
export type StructureCommand =
  | { type: "rotate"; horizontal: number; vertical: number }
  | { type: "zoom"; factor: number }
  | { type: "mark-feature"; ordinal: number | null }
  | { type: "reset-orientation" }
  | { type: "select-fragment"; fragment: number };

export interface StructureView {
  fragment: number;
  feature?: number | null;
  yaw: number;
  pitch: number;
  zoom: number;
}

export function initialStructureView(fragment: number): StructureView {
  return { fragment, yaw: 0, pitch: 0, zoom: 1 };
}

/** Every entry point, including touch, shares the same bounds and valid fragment numbers. */
export function reduceStructure(
  view: StructureView,
  command: StructureCommand,
  fragments: readonly number[],
): StructureView {
  switch (command.type) {
    case "select-fragment":
      return fragments.includes(command.fragment) && view.fragment !== command.fragment
        ? initialStructureView(command.fragment)
        : view;
    case "mark-feature":
      return command.ordinal === null ||
        (Number.isSafeInteger(command.ordinal) && command.ordinal >= 0)
        ? { ...view, feature: command.ordinal }
        : view;
    case "reset-orientation":
      return initialStructureView(view.fragment);
    case "rotate":
      if (!Number.isFinite(command.horizontal) || !Number.isFinite(command.vertical)) return view;
      return {
        ...view,
        yaw: (view.yaw + command.horizontal) % (2 * Math.PI),
        pitch: (view.pitch + command.vertical) % (2 * Math.PI),
      };
    case "zoom":
      if (!Number.isFinite(command.factor) || command.factor <= 0) return view;
      return { ...view, zoom: Math.max(0.45, Math.min(4, view.zoom * command.factor)) };
  }
}
