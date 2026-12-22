// A panel that floats over the map with the instrument's lift: a titled
// region, closed by its own button when the screen lets it close.
import { type ReactNode, useId } from "react";
import { IconButton } from "./icon-button.js";
import { CloseIcon } from "./icons.js";

interface FloatingPanelProps {
  readonly title: string;
  readonly children: ReactNode;
  readonly onClose?: (() => void) | undefined;
  readonly className?: string;
  /** What stands at the top in place of the title's words; its heading takes this id. */
  readonly heading?: ((titleId: string) => ReactNode) | undefined;
}

export function FloatingPanel({
  title,
  children,
  onClose,
  className,
  heading,
}: FloatingPanelProps) {
  const titleId = useId();
  return (
    <section
      className={className ? `floating-panel ${className}` : "floating-panel"}
      data-cover="panel"
      aria-labelledby={titleId}
    >
      <div className="floating-panel-head">
        {heading ? (
          heading(titleId)
        ) : (
          <h2 id={titleId} className="floating-panel-title">
            {title}
          </h2>
        )}
        {onClose ? (
          <IconButton label={`Close ${title}`} onClick={onClose}>
            <CloseIcon />
          </IconButton>
        ) : null}
      </div>
      <div className="floating-panel-body">{children}</div>
    </section>
  );
}
