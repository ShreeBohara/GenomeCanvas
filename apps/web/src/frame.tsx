// The frame every screen sits in: a skip link that is the first thing Tab
// reaches, a header with the GenomeCanvas mark, the way back to the map, the
// search and the theme, then the screen's main content.
import { Link } from "@tanstack/react-router";
import { type ReactNode, useRef } from "react";
import { IconButton } from "./icon-button.js";
import { BackIcon, MarkIcon, ThemeIcon } from "./icons.js";
import { toggleTheme, useTheme } from "./theme.js";

interface FrameProps {
  /** On the map the bar is the floating command bar; elsewhere a slim bar. */
  readonly variant: "map" | "page";
  /** Names where the skip link goes, such as "Skip to the map". */
  readonly skipLabel: string;
  /** The search, or what stands in its place while it cannot search. */
  readonly search?: ReactNode;
  /** Controls beside the theme's, such as the one that says what the map is. */
  readonly tools?: ReactNode;
  /** On pages other than the map, the way back to it. */
  readonly back?: ReactNode;
  readonly mainClassName?: string;
  readonly children: ReactNode;
}

export function Frame({
  variant,
  skipLabel,
  search,
  tools,
  back,
  mainClassName,
  children,
}: FrameProps) {
  const main = useRef<HTMLElement>(null);
  return (
    <div className={`frame frame-${variant}`}>
      {/* biome-ignore lint/a11y/useValidAnchor: a skip link is a link to the main content; the handler only keeps the fragment out of the address, which holds the view's state. */}
      <a
        className="skip-link"
        href="#main"
        onClick={(event) => {
          // Focus the content without writing a fragment into the address,
          // which holds the view's state.
          event.preventDefault();
          main.current?.focus();
        }}
      >
        {skipLabel}
      </a>
      <header className="frame-bar">
        <div className="frame-bar-inner" data-cover={variant === "map" ? "bar" : undefined}>
          <nav className="frame-nav" aria-label="GenomeCanvas">
            <Link to="/" className="frame-mark" aria-label="GenomeCanvas, the human proteome map">
              <MarkIcon />
              <span className="frame-wordmark" aria-hidden="true">
                GenomeCanvas
              </span>
            </Link>
            {back}
          </nav>
          {search ? <div className="frame-search">{search}</div> : null}
          {tools}
          <ThemeButton />
        </div>
      </header>
      <main id="main" ref={main} tabIndex={-1} className={mainClassName}>
        {children}
      </main>
    </div>
  );
}

/** A link back to the map, shown in the slim bar of pages other than the map. */
export function BackToMap({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="frame-back" href={href}>
      <BackIcon />
      <span>{children}</span>
    </a>
  );
}

function ThemeButton() {
  const { theme } = useTheme();
  return (
    <IconButton
      label="Dark theme"
      pressed={theme === "dark"}
      onClick={toggleTheme}
      className="frame-theme"
    >
      <ThemeIcon />
    </IconButton>
  );
}
