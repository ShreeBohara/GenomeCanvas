// Development only: every shared piece of the frame in both themes side by
// side, to look at while building screens. The route exists only when
// import.meta.env.DEV is true, so production builds never contain this page.
import "./dev-pieces.css";
import { useState } from "react";
import { Disclosure } from "./disclosure.js";
import { FloatingPanel } from "./floating-panel.js";
import { Frame } from "./frame.js";
import { IconButton } from "./icon-button.js";
import { CloseIcon, InfoIcon, ThemeIcon } from "./icons.js";
import { KindMark, VALUE_KINDS } from "./kind-mark.js";
import { PhoneSheet } from "./phone-sheet.js";
import type { SheetPosition } from "./phone-sheet-position.js";
import { Tooltip } from "./tooltip.js";

function Pieces({ theme }: { theme: "light" | "dark" }) {
  const [sheet, setSheet] = useState<SheetPosition>("half");
  return (
    <section data-theme={theme} className="dev-theme" aria-label={`${theme} theme`}>
      <h2 className="dev-heading">{theme === "light" ? "Light" : "Dark"}</h2>
      <div className="dev-row dev-controls">
        <IconButton label="Dark theme" pressed={theme === "dark"}>
          <ThemeIcon />
        </IconButton>
        <IconButton label="Close">
          <CloseIcon />
        </IconButton>
        <Tooltip content="Positions are predicted from sequence" reads="description">
          {(describedBy) => (
            <IconButton label="About positions" describedBy={describedBy}>
              <InfoIcon />
            </IconButton>
          )}
        </Tooltip>
      </div>
      <div className="dev-row">
        {VALUE_KINDS.map((kind) => (
          <KindMark key={kind} kind={kind} />
        ))}
      </div>
      <KindMark kind="curated" by="UniProt reviewers" />
      <FloatingPanel title="TP53 · Cellular tumor antigen p53" onClose={() => {}}>
        <p>Acts as a tumour suppressor in many tumour types.</p>
        <p className="dev-type-mono">P04637 · 393 amino acids</p>
      </FloatingPanel>
      <Disclosure summary="Method and limits">
        Nearby points suggest similar sequences. Ignore long-range distances.
      </Disclosure>
      <div className="dev-type">
        <p className="dev-type-sans">IBM Plex Sans: Human proteome</p>
        <p className="dev-type-condensed">IBM Plex Sans Condensed: Transcription factors</p>
        <p className="dev-type-mono">IBM Plex Mono: P04637 TP53 20,429</p>
        <p className="dev-type-serif">Newsreader: Cellular tumor antigen p53</p>
      </div>
      <div className="dev-phone">
        <PhoneSheet title="Protein notes" position={sheet} onPositionChange={setSheet}>
          <p>Drag the handle, tap it, or use the arrow keys.</p>
        </PhoneSheet>
      </div>
    </section>
  );
}

export function DevPiecesPage() {
  return (
    <Frame variant="page" skipLabel="Skip to the pieces" mainClassName="dev-page">
      <h1 className="dev-title">Shared pieces</h1>
      <div className="dev-grid">
        <Pieces theme="light" />
        <Pieces theme="dark" />
      </div>
    </Frame>
  );
}
