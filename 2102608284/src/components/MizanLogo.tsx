"use client";

import { useId } from "react";

interface MizanLogoProps {
  /** Pixel width and height of the SVG emblem */
  size?: number;
  className?: string;
  /** Decorative by default when paired with brand text */
  title?: string;
}

/**
 * Mizan AI emblem (post-grade geometric app icon):
 * - Bold architectural "M" formed like the open pages of a Kamus (dictionary)
 * - Horizontal Mizan (balance) beam anchored on an emerald diamond fulcrum
 * - Left cyan data sphere (raw CSV) balanced with a right violet 4-point AI star (Gemini)
 * Crisp and unmistakably legible from 16px favicon up to showcase scale.
 */
export function MizanLogo({ size = 28, className = "", title }: MizanLogoProps) {
  const uid = useId().replace(/:/g, "");
  const gradRibbon = `mizan-ribbon-${uid}`;
  const gradBeam = `mizan-beam-${uid}`;
  const gradFulcrum = `mizan-fulcrum-${uid}`;
  const gradGlow = `mizan-glow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <defs>
        <linearGradient
          id={gradRibbon}
          x1="6"
          y1="38"
          x2="42"
          y2="14"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#06b6d4" />
          <stop offset="50%" stopColor="#4f46e5" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
        <linearGradient
          id={gradBeam}
          x1="10"
          y1="20"
          x2="38"
          y2="20"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="50%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#d8b4fe" />
        </linearGradient>
        <linearGradient
          id={gradFulcrum}
          x1="20"
          y1="15"
          x2="28"
          y2="27"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#6ee7b7" />
          <stop offset="100%" stopColor="#14b8a6" />
        </linearGradient>
        <radialGradient id={gradGlow} cx="50%" cy="46%" r="48%">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.28" />
          <stop offset="65%" stopColor="#6366f1" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft internal ambient aura */}
      <circle cx="24" cy="24" r="20" fill={`url(#${gradGlow})`} />

      {/* Bold geometric "M" / Open Kamus Dictionary Ribbon */}
      <path
        d="M8.5 34.5V19.5C8.5 17.5 10.6 16.4 12.2 17.5L24 26L35.8 17.5C37.4 16.4 39.5 17.5 39.5 19.5V34.5C39.5 36.1 38.2 37.4 36.6 37.4H33.8C32.4 37.4 31.3 36.3 31.3 34.9V26.2L25.4 30.6C24.6 31.2 23.4 31.2 22.6 30.6L16.7 26.2V34.9C16.7 36.3 15.6 37.4 14.2 37.4H11.4C9.8 37.4 8.5 36.1 8.5 34.5Z"
        fill={`url(#${gradRibbon})`}
      />

      {/* Precision subtle inner ridge highlight along open pages */}
      <path
        d="M11.6 19.3L24 28.2L36.4 19.3"
        stroke="#e0f2fe"
        strokeOpacity="0.5"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Mizan horizontal balance beam */}
      <line
        x1="12.5"
        y1="14.5"
        x2="35.5"
        y2="14.5"
        stroke={`url(#${gradBeam})`}
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* Left data orb (CSV dataset) */}
      <circle cx="12.5" cy="10.2" r="3.4" fill="#22d3ee" />
      <circle cx="11.6" cy="9.3" r="1.1" fill="#ecfeff" opacity="0.85" />

      {/* Right 4-point AI star (Gemini / Kamus enrichment) */}
      <path
        d="M35.5 6.1L36.8 9.2L39.9 10.5L36.8 11.8L35.5 14.9L34.2 11.8L31.1 10.5L34.2 9.2Z"
        fill="#d8b4fe"
      />

      {/* Base pedestal pill (balanced foundation) */}
      <rect x="19" y="38.2" width="10" height="2.4" rx="1.2" fill="#34d399" opacity="0.85" />

      {/* Center emerald diamond fulcrum (deterministic truth) */}
      <path
        d="M24 9.8L28.4 14.5L24 19.2L19.6 14.5Z"
        fill={`url(#${gradFulcrum})`}
        stroke="#ecfdf5"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
    </svg>
  );
}
