// A heading-like button that shows or hides what follows it.
import { type ReactNode, useId, useState } from "react";
import { ChevronIcon } from "./icons.js";

interface DisclosureProps {
  readonly summary: string;
  readonly children: ReactNode;
  readonly initiallyOpen?: boolean;
}

export function Disclosure({ summary, children, initiallyOpen = false }: DisclosureProps) {
  const [open, setOpen] = useState(initiallyOpen);
  const bodyId = useId();
  return (
    <div className="disclosure" data-open={open}>
      <button
        type="button"
        className="disclosure-toggle"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{summary}</span>
        <ChevronIcon />
      </button>
      <div id={bodyId} className="disclosure-body" hidden={!open}>
        {children}
      </div>
    </div>
  );
}
