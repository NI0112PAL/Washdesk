"use client";

import React from "react";

interface GarmentIconProps {
  name: string;
  iconName?: string;
  className?: string;
}

export function GarmentIcon({
  name,
  iconName,
  className = "w-7 h-7",
}: GarmentIconProps) {
  const key = `${name} ${iconName || ""}`.toLowerCase();

  // 2. T-Shirt (with hanger hook) — check before "shirt"
  if (key.includes("t-shirt") || key.includes("tshirt") || key.includes("tee")) {
    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        className={className}
      >
        <path
          d="M14 7.5a2.5 2.5 0 1 1 3.8 2.1L16 10.7v1.3l6.5 1.8 4 4.2-2.6 2.5-2.4-2.1V26a1.5 1.5 0 0 1-1.5 1.5H12a1.5 1.5 0 0 1-1.5-1.5v-7.6l-2.4 2.1L5.5 18l4-4.2L16 12"
          fill="#E0F2FE"
          stroke="#0284C7"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M13 12.2a3 3 0 0 0 6 0"
          stroke="#0A192F"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // 3. Saree (draped saree with dotted pallu & pleats)
  if (key.includes("saree") || key.includes("sari") || key.includes("lehenga")) {
    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        className={className}
      >
        {/* Draped body */}
        <path
          d="M11 4.5l2 2.5 5-2.5 5 5.5 3.2 15.5-7 2.2-1.2-11.5-2 2.5 1.5 9.5H7.5l2-9.5c-.8-3-.3-5.8 1.5-8.2l1.2-3.5L11 4.5z"
          fill="#FCE7F3"
          stroke="#DB2777"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Pallu border */}
        <path
          d="M12.2 8.2l6.2-3.2M18.8 25.5l6.8-2.1"
          stroke="#9D174D"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Pleat lines */}
        <path
          d="M11.5 16.5l-.8 10M14 17l-.3 9.5M20.5 11l1.8 12.5M23 11.5l1.5 11"
          stroke="#DB2777"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // 4. Blazer / Suit (tailored lapel blazer with pockets)
  if (
    key.includes("blazer") ||
    key.includes("suit") ||
    key.includes("coat") ||
    key.includes("jacket")
  ) {
    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        className={className}
      >
        <path
          d="M12 4.5h8l1.5 2.5 4.2 1.8 2.3 15.7-3.5.8-1.5-10.3V27h-5.2l-1.8-6-1.8 6H9V15L7.5 25.3 4 24.5 6.3 8.8 10.5 7 12 4.5z"
          fill="#E2E8F0"
          stroke="#0A192F"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Lapels */}
        <path
          d="M12 4.5l4 11.5 4-11.5M10.5 7l2 3.2-1.5 1.5 5 4.3M21.5 7l-2 3.2 1.5 1.5-5 4.3"
          stroke="#2563EB"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Pockets */}
        <path
          d="M11 21h2.5M18.5 21H21"
          stroke="#0A192F"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // 5. Pant / Trouser / Jeans (waistband, belt loops, fly, cuffs)
  if (key.includes("trouser") || key.includes("pant") || key.includes("jean")) {
    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        className={className}
      >
        <path
          d="M9.5 4.5h13l1.2 6.5-1.2 16.5h-4.8L16 13.5 14.3 27.5H9.5L8.3 11l1.2-6.5z"
          fill="#DBEAFE"
          stroke="#1D4ED8"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Waistband & belt loops */}
        <path
          d="M9.2 7.5h13.6M12.5 4.5v3M16 4.5v5.5a1.5 1.5 0 0 1-1.5 1.5M19.5 4.5v3"
          stroke="#0A192F"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Cuffs */}
        <path
          d="M9.5 24.8h4.7M17.8 24.8h4.7"
          stroke="#1D4ED8"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // 6. Curtains (curtain rod, tied-back drapes & sparkles)
  if (key.includes("curtain")) {
    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        className={className}
      >
        {/* Curtain rod */}
        <rect
          x="3.5"
          y="4.5"
          width="25"
          height="2.5"
          rx="1"
          fill="#CBD5E1"
          stroke="#0A192F"
          strokeWidth="1.6"
        />
        {/* Left & Right drapes */}
        <path
          d="M5.5 7v11l2.5 1-2.5 8.5h4.5l1.5-8.5-2-1c2-3 2.5-7 2.5-11H5.5z"
          fill="#CCFBF1"
          stroke="#0D9488"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M26.5 7v11l-2.5 1 2.5 8.5H22l-1.5-8.5 2-1c-2-3-2.5-7-2.5-11h6.5z"
          fill="#CCFBF1"
          stroke="#0D9488"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        {/* Sparkles */}
        <path
          d="M16 14v4M14 16h4M12.5 21v2.5M11.2 22.2h2.5"
          stroke="#F59E0B"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // 7. Blanket (3D folded stacked blanket layers)
  if (key.includes("blanket") || key.includes("quilt") || key.includes("bedsheet")) {
    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        className={className}
      >
        {/* Top folded layer */}
        <path
          d="M4.5 13.5l8-6h15l-8 6H4.5z"
          fill="#FEF3C7"
          stroke="#D97706"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Middle & bottom stacked layers */}
        <path
          d="M4.5 13.5c-1.5 0-1.5 3.5 0 3.5h15.5l8-5.5"
          stroke="#D97706"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M4.5 17c-1.5 0-1.5 3.5 0 3.5h15.5l8-5.5"
          stroke="#B45309"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M4.5 20.5c-1.5 0-1.5 3.5 0 3.5h15.5l8-5.5"
          stroke="#92400E"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // 1. Shirt (long-sleeve button-up shirt with collar, cuffs & buttons) — Default
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
    >
      <path
        d="M12 4.5h8l2.5 2 5 2.3L29.5 23l-3.8 1.4-2.4-9.4V27H8.7V15l-2.4 9.4L2.5 23l2-14.2 5-2.3L12 4.5z"
        fill="#E0F2FE"
        stroke="#0284C7"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Collar */}
      <path
        d="M12 4.5l4 4 4-4M12 4.5l-2 4.3 3.2-1.8M20 4.5l2 4.3-3.2-1.8M16 8.5V27"
        stroke="#0A192F"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Cuffs */}
      <path
        d="M3.2 21.2l3.4 1.1M25.4 22.3l3.4-1.1"
        stroke="#0284C7"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Buttons */}
      <circle cx="17.8" cy="12.5" r="0.9" fill="#0A192F" />
      <circle cx="17.8" cy="16.5" r="0.9" fill="#0A192F" />
      <circle cx="17.8" cy="20.5" r="0.9" fill="#0A192F" />
      <circle cx="17.8" cy="24.5" r="0.9" fill="#0A192F" />
    </svg>
  );
}
