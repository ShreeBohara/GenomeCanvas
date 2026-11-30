import { formatProbability, type ReleaseDetails } from "@genomecanvas/query";
import { useState } from "react";
import { formatCount } from "./format.js";

/**
 * The map as text: its groups, with each group's size and the annotations
 * behind its name. Rendered when opened; the search and the unplaced list are
 * the other two halves of the text alternative.
 */
export function GroupsTable({ details }: { details: ReleaseDetails }) {
  const [open, setOpen] = useState(false);
  const groups = [...details.groups].sort((a, b) => b.size - a.size || a.group - b.group);
  return (
    <details data-testid="groups" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer font-semibold text-sm">
        The map's {formatCount(groups.length)} groups, as a table
      </summary>
      {open ? (
        <table className="mt-1 w-full text-left text-xs">
          <caption className="text-left text-muted">
            Groups are predicted from the same model as the positions. A name is an annotation from
            UniProt unusually common in the group, not a description of every member. q estimates
            the share of findings this strong that would be flukes, among every annotation tested
            (Benjamini–Hochberg).
          </caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col" className="text-right">
                Proteins
              </th>
              <th scope="col">Annotations behind the name</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.group} className="border-line border-t align-top">
                <th scope="row" className="py-1 pr-2 font-normal">
                  {g.label ?? <span className="text-muted">No name</span>}
                </th>
                <td className="py-1 pr-2 text-right font-mono tabular-nums">
                  {formatCount(g.size)}
                </td>
                <td className="py-1">
                  {g.terms.length === 0
                    ? "None passes the test."
                    : g.terms
                        .map(
                          (t) =>
                            `${t.term} (${t.count} of ${g.size}, q ${formatProbability(t.qValue)})`,
                        )
                        .join("; ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </details>
  );
}
