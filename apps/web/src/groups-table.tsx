import { formatProbability, type Group, type ReleaseDetails } from "@genomecanvas/query";
import { useState } from "react";
import { formatCount } from "./format.js";

function Evidence({
  group,
  term,
  why = "",
}: {
  group: Group;
  term: { term: string; count: number; qValue: number };
  why?: string;
}) {
  return (
    <li>
      {term.term}{" "}
      <span className="group-odds">
        ({term.count} of {group.size}, q {formatProbability(term.qValue)})
      </span>
      {why}
    </li>
  );
}

/**
 * The name's own annotation first, then the others. A more significant
 * annotation than the name says why it does not name the group.
 */
function BehindTheName({ group: g }: { group: Group }) {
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
      return <Evidence key={t.termId} group={g} term={t} why={why} />;
    });
  if (name === null && others.length === 0) return <p>No annotation passes the test.</p>;
  return (
    <ul aria-label="Annotations behind the name">
      {name === null ? null : <Evidence group={g} term={name} />}
      {others}
    </ul>
  );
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
        <table className="groups-table">
          <caption className="text-left text-muted">
            Groups are predicted from the same model as the positions. A name is the most
            significant curated annotation unusually common in the group, passing over annotations
            common across unrelated proteins and names that fit another group better; it does not
            describe every member. q estimates the share of findings this strong that would be
            flukes, among every annotation tested (Benjamini–Hochberg).
          </caption>
          <thead>
            <tr>
              <th scope="col">Name, and the annotations behind it</th>
              <th scope="col">Proteins</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.group}>
                <th scope="row">
                  <strong>{g.label ?? "No name"}</strong>
                  {g.name?.wording === "reworded" ? <p>Shortened from {g.name.term}</p> : null}
                  <BehindTheName group={g} />
                </th>
                <td>{formatCount(g.size)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </details>
  );
}
