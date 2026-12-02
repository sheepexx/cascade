import { useEffect, useId, useRef, type ReactNode } from "react";
import { reduceMotion } from "../../lib/performanceMode";

type IconProps = { className?: string };

const SLASH = "M4 4L20 20";

/**
 * An outline icon that a slash can cross out, the way a phone's silent switch
 * crosses out its bell: the line sweeps in from the top left, carving a gap
 * through the shape beneath it, and sweeps back out when uncrossed, while the
 * icon gives a little knock each time it changes.
 */
function SlashedIcon({
  crossed,
  className = "",
  children,
}: IconProps & { crossed: boolean; children: ReactNode }) {
  const maskId = `icon-slash-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const ref = useRef<SVGSVGElement>(null);
  const shown = useRef(crossed);
  useEffect(() => {
    if (shown.current === crossed) return;
    shown.current = crossed;
    if (reduceMotion()) return;
    ref.current?.animate(
      [
        { transform: "rotate(0deg) scale(1)" },
        { transform: "rotate(-16deg) scale(0.84)", offset: 0.28 },
        { transform: "rotate(9deg) scale(1.08)", offset: 0.6 },
        { transform: "rotate(0deg) scale(1)" },
      ],
      { duration: 480, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    );
  }, [crossed]);
  return (
    <svg
      ref={ref}
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-crossed={crossed}
      className={`icon-slashed ${className}`}
    >
      <mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={24} height={24}>
        <rect width={24} height={24} fill="white" />
        <path
          className="icon-slash"
          d={SLASH}
          pathLength={1}
          stroke="black"
          strokeWidth={5.5}
          strokeLinecap="round"
          fill="none"
        />
      </mask>
      <g
        mask={`url(#${maskId})`}
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        {children}
      </g>
      <path
        className="icon-slash"
        d={SLASH}
        pathLength={1}
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

/** A ring when something is on, crossed out when it is off. */
export function ToggleCircleIcon({ on, className }: IconProps & { on: boolean }) {
  return (
    <SlashedIcon crossed={!on} className={className}>
      <circle cx={12} cy={12} r={8} />
    </SlashedIcon>
  );
}

/** A cloud, crossed out when it cannot be reached. */
export function CloudIcon({ crossed = false, className }: IconProps & { crossed?: boolean }) {
  return (
    <SlashedIcon crossed={crossed} className={className}>
      <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
    </SlashedIcon>
  );
}

/** A disk for saving, crossed out when the save failed. */
export function SaveIcon({ crossed = false, className }: IconProps & { crossed?: boolean }) {
  return (
    <SlashedIcon crossed={crossed} className={className}>
      <path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7M7 3v4a1 1 0 0 0 1 1h7" />
    </SlashedIcon>
  );
}

/** A broadcast for a live session, crossed out when it dropped. */
export function LiveIcon({ crossed = false, className }: IconProps & { crossed?: boolean }) {
  return (
    <SlashedIcon crossed={crossed} className={className}>
      <circle cx={12} cy={12} r={2} />
      <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5M19.1 4.9C23 8.8 23 15.1 19.1 19" />
    </SlashedIcon>
  );
}

/** Tools on the bench: someone working on a map. */
export function WrenchIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

const STAR =
  "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z";

/**
 * Bars for the skillset graph, a star for the star rating graph. Swapping one
 * for the other works like a symbol replace: the old shape shrinks away
 * blurred while the new one springs in, the bars growing up one after another
 * and the star turning into place. The star takes the rating's colour and
 * the bars can take the skillsets'.
 */
export function GraphModeIcon({
  mode,
  starColour,
  barColours,
  className = "",
}: IconProps & {
  mode: "msd" | "stars";
  starColour?: string;
  barColours?: readonly [string, string, string];
}) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" data-mode={mode} className={`graph-mode-icon ${className}`}>
      <g className="graph-mode-bars" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" fill="none">
        <path className="graph-mode-bar" d="M6 20v-6" stroke={barColours?.[0]} />
        <path className="graph-mode-bar" d="M12 20V4" stroke={barColours?.[1]} />
        <path className="graph-mode-bar" d="M18 20V10" stroke={barColours?.[2]} />
      </g>
      <path
        className="graph-mode-star"
        d={STAR}
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        fill={starColour ?? "none"}
      />
    </svg>
  );
}

export function CloseIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M6 6L18 18M18 6L6 18"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export function PlayIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function PauseIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" />
      <rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" />
    </svg>
  );
}

export function ChevronDownIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M6 9L12 15L18 9"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function UndoIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M9 8H14.5A4.5 4.5 0 0119 12.5V13a4.5 4.5 0 01-4.5 4.5H10M9 8L12 5M9 8L12 11"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function RedoIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M15 8H9.5A4.5 4.5 0 005 12.5V13a4.5 4.5 0 004.5 4.5H14M15 8L12 5M15 8L12 11"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function DesktopIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M4 5.5h16a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1v-9a1 1 0 011-1zM8.5 20.5h7M12 16.5v4"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function MusicNoteIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M9 18V6.4a1 1 0 01.76-.97l7-1.75A1 1 0 0118 4.65V15"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx={6.5} cy={18} r={2.5} stroke="currentColor" strokeWidth={2} fill="none" />
      <circle cx={15.5} cy={15} r={2.5} stroke="currentColor" strokeWidth={2} fill="none" />
    </svg>
  );
}

export function BookmarkIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M7 4h10a1 1 0 011 1v15l-6-4-6 4V5a1 1 0 011-1z"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function UserIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <circle cx={12} cy={8.5} r={3.5} stroke="currentColor" strokeWidth={2} fill="none" />
      <path
        d="M5 20a7 7 0 0114 0"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export function MailIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M4 6h16a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V7a1 1 0 011-1zM3.5 7.5L12 13l8.5-5.5"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function WarningIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M10.3 4.9a2 2 0 013.4 0l7.3 12.6A2 2 0 0119.3 20H4.7a2 2 0 01-1.7-2.5l7.3-12.6zM12 9.5v4M12 16.8v.01"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function ErrorIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <circle cx={12} cy={12} r={9} stroke="currentColor" strokeWidth={2} fill="none" />
      <path
        d="M9 9l6 6M15 9l-6 6"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

/** An exclamation mark in a ring: something here needs attention. */
export function AlertIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <circle cx={12} cy={12} r={9} stroke="currentColor" strokeWidth={2} fill="none" />
      <path
        d="M12 7.5v5.5M12 16.5v.01"
        stroke="currentColor"
        strokeWidth={2.4}
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export function DiscordIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M18.59 5.88997C17.36 5.31997 16.05 4.89997 14.67 4.65997C14.5 4.95997 14.3 5.36997 14.17 5.69997C12.71 5.47997 11.26 5.47997 9.83001 5.69997C9.69001 5.36997 9.49001 4.95997 9.32001 4.65997C7.94001 4.89997 6.63001 5.31997 5.40001 5.88997C2.92001 9.62997 2.25001 13.28 2.58001 16.87C4.23001 18.1 5.82001 18.84 7.39001 19.33C7.78001 18.8 8.12001 18.23 8.42001 17.64C7.85001 17.43 7.31001 17.16 6.80001 16.85C6.94001 16.75 7.07001 16.64 7.20001 16.54C10.33 18 13.72 18 16.81 16.54C16.94 16.65 17.07 16.75 17.21 16.85C16.7 17.16 16.15 17.42 15.59 17.64C15.89 18.23 16.23 18.8 16.62 19.33C18.19 18.84 19.79 18.1 21.43 16.87C21.82 12.7 20.76 9.08997 18.61 5.88997H18.59ZM8.84001 14.67C7.90001 14.67 7.13001 13.8 7.13001 12.73C7.13001 11.66 7.88001 10.79 8.84001 10.79C9.80001 10.79 10.56 11.66 10.55 12.73C10.55 13.79 9.80001 14.67 8.84001 14.67ZM15.15 14.67C14.21 14.67 13.44 13.8 13.44 12.73C13.44 11.66 14.19 10.79 15.15 10.79C16.11 10.79 16.87 11.66 16.86 12.73C16.86 13.79 16.11 14.67 15.15 14.67Z" />
    </svg>
  );
}

export function CheckIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M5 12.5L10 17.5L19 7"
        stroke="currentColor"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function CopyIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect x={8} y={8} width={12} height={12} rx={2.5} stroke="currentColor" strokeWidth={2} fill="none" />
      <path
        d="M16 5.5A2.5 2.5 0 0 0 13.5 3H6.5A2.5 2.5 0 0 0 4 5.5V13.5A2.5 2.5 0 0 0 6.5 16"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export function DownloadIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M12 4V15M7 10.5L12 15.5L17 10.5M5 19.5H19"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function LinkIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}
