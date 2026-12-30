import React from 'react';

export default function BrandMark({ size = 32, showWordmark = true, light = false }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect
          width="40"
          height="40"
          rx="10"
          className={light ? 'fill-white' : 'fill-[#111111] dark:fill-[#F4F4F5]'}
        />
        {/* Diagonal Split — two balanced halves separated cleanly through (20, 20) */}
        <path
          d="M9.5 12C9.5 10.619 10.619 9.5 12 9.5H28.1L9.5 28.1V12Z"
          className={light ? 'fill-[#111111]' : 'fill-white dark:fill-[#111111]'}
        />
        <path
          d="M30.5 28C30.5 29.381 29.381 30.5 28 30.5H11.9L30.5 11.9V28Z"
          className={light ? 'fill-[#111111]' : 'fill-white dark:fill-[#111111]'}
        />
      </svg>
      {showWordmark && (
        <span
          className={`text-[16px] font-semibold leading-none tracking-[-0.025em] ${
            light ? 'text-white' : 'text-[#111111] dark:text-white'
          }`}
        >
          Slate
        </span>
      )}
    </span>
  );
}
