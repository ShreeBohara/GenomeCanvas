import { formatProbability, type Group, type ReleaseDetails } from "@genomecanvas/query";
import { useState } from "react";
import { formatCount } from "./format.js";

function evidence(g: Group, t: { term: string; count: number; qValue: number }): string {
  return `${t.term} (${t.count} of ${g.size}, q ${formatProbability(t.qValue)})`;
}

/**
 * The name's own annotation first, then the others. A more significant
 * annotation than the name says why it does not name the group.
 */
function behindTheName(g: Group): string {
  const { name } = g;
  const others = g.terms
    .filter((t) => name === null || t.termId !== name.termId)
    .map((t) => {
      const passedOver = name === null || t.rank < name.rank;
      const why = !passedOver
        ? ""
        : t.broad === true
          ? ", too broad to name a group"
          : t.namesGroup !== null && t.namesGroup !== g.group
            ? ", already the name of a group it fits better"
            : "";
      return evidence(g, t) + why;
    });
  if (name === null) return others.length === 0 ? "None passes the test." : others.join("; ");
  return [evidence(g, name), ...others].join("; ");
}

/**
 * The map as text: its groups, with each group's size and the annotations
 * behind its name. Rendered when opened; the search and the unplaced list are
 * the other two halves of the text alternative.
 */
export function GroupsTable({ details }: { details: ReleaseDetails }) {
  const [open, setOpen] = useState(false);
  const groups = [...details.groups].sort((a, b) => b.size - a.size || a.group - b.group);
  return (
    <details
      className="note"
      data-testid="groups"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{formatCount(groups.length)} protein groups</summary>
      {open ? (
        <table className="mt-1 w-full text-left text-xs">
          <caption className="text-left text-muted">
            Groups are predicted from the same model as the positions. A name is the most
            significant curated annotation unusually common in the group, passing over annotations
            common across unrelated proteins and names that fit another group better; it does not
            describe every member. q estimates the share of findings this strong that would be
            flukes, among every annotation tested (Benjamini–Hochberg).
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
                  {g.name?.wording === "reworded" ? (
                    <span className="block text-muted">Shortened from {g.name.term}</span>
                  ) : null}
                </th>
                <td className="py-1 pr-2 text-right font-mono tabular-nums">
                  {formatCount(g.size)}
                </td>
                <td className="py-1">{behindTheName(g)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </details>
  );
}
