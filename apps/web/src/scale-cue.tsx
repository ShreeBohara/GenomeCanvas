import { KindMark } from "./kind-mark.js";

/** What a dot is, and the map's scale: what nearness means here, and that distance does not. */
export function ScaleCue() {
  return (
    <div className="scale-cue" data-testid="scale-cue">
      <svg aria-hidden="true" focusable="false" viewBox="0 0 128 8" width="128" height="8">
        <path d="M1 4h22M1 1v6M23 1v6" />
        <path d="M29 4h98" strokeDasharray="1.5 4" />
      </svg>
      <p>
        Each dot is a human protein. <strong>Close together</strong> means similar sequences.{" "}
        <strong>Far apart</strong> means nothing.
      </p>
      <KindMark kind="predicted" />
    </div>
  );
}
