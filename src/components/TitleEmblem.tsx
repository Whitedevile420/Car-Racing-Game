import { BRAND_NAME } from '../game/catalog';

interface TitleEmblemProps {
  accentHex?: string;
}

export function TitleEmblem({ accentHex = '#f59e0b' }: TitleEmblemProps) {
  return (
    <div className="select-none pointer-events-none max-w-full">
      <svg
        viewBox="0 0 540 156"
        className="w-full max-w-[290px] sm:max-w-[420px] md:max-w-[500px] h-auto landscape-compact-emblem drop-shadow-[0_12px_28px_rgba(0,0,0,0.75)]"
        role="img"
        aria-label={`${BRAND_NAME} — Apex Vortex`}
      >
        {/* Top brand eyebrow */}
        <text
          x="68"
          y="22"
          fill={accentHex}
          fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
          fontWeight="800"
          fontSize="13"
          letterSpacing="3.8"
        >
          {BRAND_NAME}
        </text>

        {/* Motorsport crest chevron */}
        <polygon points="8,44 38,44 22,122 0,122" fill={accentHex} />
        <polygon points="44,44 58,44 42,122 28,122" fill="#ef4444" />
        {/* Sharp speed rule */}
        <rect x="66" y="122" width="440" height="4" fill={accentHex} opacity="0.92" />
        <rect x="66" y="130" width="210" height="2" fill="#f8fafc" opacity="0.55" />

        {/* Wordmark */}
        <text
          x="66"
          y="84"
          fill="#f8fafc"
          fontFamily="Oxanium, system-ui, sans-serif"
          fontWeight="800"
          fontSize="60"
          letterSpacing="6"
        >
          APEX
        </text>
        <text
          x="252"
          y="84"
          fill={accentHex}
          fontFamily="Oxanium, system-ui, sans-serif"
          fontWeight="800"
          fontSize="60"
          letterSpacing="4"
        >
          VORTEX
        </text>
        <text
          x="68"
          y="112"
          fill="#cbd5e1"
          fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
          fontWeight="600"
          fontSize="14"
          letterSpacing="5.5"
        >
          WORLD GT CHAMPIONSHIP
        </text>
      </svg>
    </div>
  );
}
