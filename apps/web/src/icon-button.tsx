// A button that shows only an icon. Its name is always given in words, and its
// target is at least 44 px square even when the icon is 16 px.
import type { ReactNode } from "react";

interface IconButtonProps {
  readonly label: string;
  readonly children: ReactNode;
  readonly onClick?: () => void;
  /** For a switch: whether it is on. */
  readonly pressed?: boolean;
  readonly expanded?: boolean;
  readonly controls?: string;
  readonly className?: string;
  readonly describedBy?: string | undefined;
}

export function IconButton({
  label,
  children,
  onClick,
  pressed,
  expanded,
  controls,
  className,
  describedBy,
}: IconButtonProps) {
  return (
    <button
      type="button"
      className={className ? `icon-button ${className}` : "icon-button"}
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-controls={controls}
      aria-describedby={describedBy}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
