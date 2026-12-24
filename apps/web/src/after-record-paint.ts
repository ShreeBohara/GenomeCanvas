// A passive effect can run before the browser paints. Schedule optional records
// in the following frame so identity and sequence length get a paint opportunity.
export function afterRecordPaint(read: () => void): () => void {
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(read);
  });
  return () => cancelAnimationFrame(frame);
}
