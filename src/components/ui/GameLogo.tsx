import { siteAsset } from "../../lib/siteAssets";

const LOGOS = {
  osu: "osu-logo.png",
  etterna: "etterna-logo.png",
  quaver: "quaver-logo.png",
  malody: "malody-logo.png",
} as const;

export type Game = keyof typeof LOGOS;

/** A game's own logo, marking a format as the one that game plays. */
export function GameLogo({ game, className = "h-4 w-4" }: { game: Game; className?: string }) {
  return (
    <img
      src={siteAsset(LOGOS[game])}
      alt=""
      aria-hidden
      draggable={false}
      width={16}
      height={16}
      className={`${className} shrink-0 object-contain`}
    />
  );
}

/** A picture, for exporting the background image. */
export function PictureIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`${className} shrink-0`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x={3.5} y={4.5} width={17} height={15} rx={2.5} />
      <circle cx={9} cy={10} r={1.6} />
      <path d="M4.5 17.5l5-5 3.5 3.5 2.5-2.5 4 4" />
    </svg>
  );
}
