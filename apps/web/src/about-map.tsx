// What the map is and how far to trust it, in one place: the text that used to
// stand beside it, with the proteins that have no place and the map's groups.
import type { AtlasMap, ReleaseDetails } from "@genomecanvas/query";
import { RolesNote, Sources, Trust, WhatThisIs } from "./about.js";
import { GroupsTable } from "./groups-table.js";
import { UnplacedList } from "./unplaced-list.js";

export const ABOUT_TITLE = "About this map";

export function AboutMap({
  map,
  details,
  onFocusAccession,
}: {
  map: AtlasMap;
  details: ReleaseDetails | null;
  onFocusAccession: (accession: string) => void;
}) {
  const { sampleNotice } = map.manifest;
  return (
    <div className="about-map">
      <WhatThisIs map={map} />
      {sampleNotice ? (
        <p data-testid="sample-notice" className="sample-notice">
          {sampleNotice}
        </p>
      ) : null}
      <RolesNote />
      <div className="about-notes">
        <Trust map={map} />
        <UnplacedList map={map} details={details} onFocusAccession={onFocusAccession} />
        {details !== null ? <GroupsTable details={details} /> : null}
        <Sources map={map} />
      </div>
    </div>
  );
}
