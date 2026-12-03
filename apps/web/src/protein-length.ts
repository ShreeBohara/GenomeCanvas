import type { ProteinRecord } from "@genomecanvas/query";

/** Compare every canonical sequence in the verified index, including the selected row. */
export function compareLengths(records: readonly Pick<ProteinRecord, "length">[], length: number) {
  let shorter = 0;
  let equal = 0;
  let longer = 0;
  for (const record of records) {
    if (record.length < length) shorter++;
    else if (record.length > length) longer++;
    else equal++;
  }
  return { shorter, equal, longer, total: records.length };
}
