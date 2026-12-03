import { useLocation, useParams, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { shortName } from "./format.js";
import { proteinPageTitle } from "./protein-page-title.js";
import { proteinPageHref } from "./atlas-search.js";
import { ProteinPageReading } from "./protein-page-reading.js";
import { type ProteinRecordResult, readProteinRecord } from "./protein-record.js";
import { releaseBaseUrl } from "./use-release.js";

export function ProteinPage() {
  const { accession } = useParams({ from: "/p/$accession" });
  const query = useLocation({ select: (location) => location.searchStr });
  // A new address must never paint the previous accession or edition while its files arrive.
  return (
    <RecordAtAddress key={JSON.stringify([accession, query])} accession={accession} query={query} />
  );
}

function RecordAtAddress({ accession, query }: { accession: string; query: string }) {
  const router = useRouter();
  const [result, setResult] = useState<ProteinRecordResult | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    void readProteinRecord(accession, query, releaseBaseUrl(), { signal: controller.signal }).then(
      (record) => {
        if (!controller.signal.aborted) setResult(record);
      },
      () => {
        if (!controller.signal.aborted)
          setResult({ status: "refused", message: "This protein record could not be read." });
      },
    );
    return () => controller.abort();
  }, [accession, query]);

  useEffect(() => {
    const previous = document.title;
    const protein = result?.status === "ready" ? result.details.proteins[result.row] : undefined;
    document.title =
      protein && result?.status === "ready"
        ? proteinPageTitle(
            protein.name ?? shortName(protein),
            accession,
            result.map.manifest.sample,
          )
        : `${result === null ? "Protein record" : "Protein record unavailable"} · GenomeCanvas`;
    if (result?.status === "refused") heading.current?.focus();
    return () => {
      document.title = previous;
    };
  }, [accession, result]);

  if (result?.status === "ready") {
    const mapHref = router.buildLocation({ to: "/", search: { focus: accession } }).href;
    return (
      <ProteinPageReading
        map={result.map}
        details={result.details}
        row={result.row}
        mapHref={mapHref}
        editionHref={proteinPageHref(accession, result.map.manifest)}
      />
    );
  }
  return (
    <main className="atlas-status">
      {result === null ? (
        <p role="status">Reading the protein record…</p>
      ) : (
        <>
          <h1 ref={heading} tabIndex={-1} className="text-xl font-semibold">
            Protein record unavailable
          </h1>
          <p role="alert">{result.message}</p>
        </>
      )}
      <a className="underline" href="/">
        Return to current atlas
      </a>
    </main>
  );
}
