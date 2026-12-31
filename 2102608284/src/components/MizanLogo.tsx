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
 * Mizan AI emblem:
 * Combines the classic Arabic/Turkish 8-pointed star (Rub el Hizb / Seljuk star)
 * with a precision balance scale (Mizan — ميزان) weighing data and metadata nodes.
 */
export function MizanLogo({ size = 28, className = "", title }: MizanLogoProps) {
  const uid = useId().replace(/:/g, "");
  const gradStar = `mizan-star-${uid}`;
  const gradScale = `mizan-scale-${uid}`;
  const gradFill = `mizan-fill-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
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
          id={gradStar}
          x1="4"
          y1="4"
          x2="36"
          y2="36"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="50%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#a78bfa" />
        </linearGradient>
        <linearGradient
          id={gradScale}
          x1="10"
          y1="14"
          x2="30"
          y2="27"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="50%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#c4b5fd" />
        </linearGradient>
        <radialGradient id={gradFill} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0.03" />
        </radialGradient>
      </defs>

      {/* Rub el Hizb — two overlapping rotated squares (Arabic / Seljuk / Ottoman 8-point star) */}
      <rect
        x="9.5"
        y="9.5"
        width="21"
        height="21"
        rx="2.6"
        fill={`url(#${gradFill})`}
        stroke={`url(#${gradStar})`}
        strokeWidth="1.5"
      />
      <rect
        x="9.5"
        y="9.5"
        width="21"
        height="21"
        rx="2.6"
        transform="rotate(45 20 20)"
        fill={`url(#${gradFill})`}
        stroke={`url(#${gradStar})`}
        strokeWidth="1.5"
      />

      {/* Central vertical axis & base pedestal */}
      <line
        x1="20"
        y1="11.8"
        x2="20"
        y2="27.2"
        stroke={`url(#${gradScale})`}
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.9"
      />
      <line
        x1="16.5"
        y1="27.6"
        x2="23.5"
        y2="27.6"
        stroke="#94a3b8"
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Precision balance beam (Mizan) */}
      <line
        x1="12"
        y1="17.2"
        x2="28"
        y2="17.2"
        stroke={`url(#${gradScale})`}
        strokeWidth="1.85"
        strokeLinecap="round"
      />

      {/* Left pan (CSV Dataset) */}
      <path
        d="M12.6 17.5L10.3 22.1M12.6 17.5L14.9 22.1"
        stroke="#67e8f9"
        strokeWidth="1.05"
        strokeLinecap="round"
      />
      <path
        d="M9.8 22.1C10.5 23.9 14.7 23.9 15.4 22.1"
        stroke="#22d3ee"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="12.6" cy="21.1" r="1.35" fill="#22d3ee" />

      {/* Right pan (Structured Dictionary / AI) */}
      <path
        d="M27.4 17.5L25.1 22.1M27.4 17.5L29.7 22.1"
        stroke="#c4b5fd"
        strokeWidth="1.05"
        strokeLinecap="round"
      />
      <path
        d="M24.6 22.1C25.3 23.9 29.5 23.9 30.2 22.1"
        stroke="#a78bfa"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="27.4" cy="21.1" r="1.35" fill="#c4b5fd" />

      {/* Central diamond fulcrum (Deterministic Truth) */}
      <path
        d="M20 14.8L22.3 17.2L20 19.6L17.7 17.2Z"
        fill="#f8fafc"
        stroke="#22d3ee"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
