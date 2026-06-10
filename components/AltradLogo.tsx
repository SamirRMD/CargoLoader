
import React from 'react';

export const AltradLogo = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 540 180"
    className={className}
    aria-label="Altrad Logo"
  >
    {/* Left Logo Red Square */}
    <rect
      x="0"
      y="10"
      width="160"
      height="160"
      rx="6"
      fill="#E21B23"
    />

    {/* Symmetrical Altrad Seagull Bird Wing Path */}
    <path
      fill="#FFFFFF"
      d="M 18,72 C 45,40 75,90 80,90 C 85,90 115,40 142,72 C 118,60 92,106 80,106 C 68,106 42,60 18,72 Z"
    />

    {/* ALTRAD Wordmark in Square */}
    <text
      x="80"
      y="146"
      fill="#FFFFFF"
      fontFamily="system-ui, -apple-system, sans-serif"
      fontWeight="900"
      fontSize="24"
      letterSpacing="0.1em"
      textAnchor="middle"
    >
      ALTRAD
    </text>

    {/* RMD AUSTRALIA Section */}
    <text
      x="180"
      y="44"
      fill="#E21B23"
      fontFamily="system-ui, -apple-system, sans-serif"
      fontWeight="300"
      fontSize="34"
      letterSpacing="0.04em"
    >
      RMD
    </text>
    <text
      x="180"
      y="76"
      fill="#E21B23"
      fontFamily="system-ui, -apple-system, sans-serif"
      fontWeight="700"
      fontSize="24"
      letterSpacing="0.08em"
    >
      AUSTRALIA
    </text>

    {/* Business Domains */}
    <text
      x="180"
      y="106"
      fill="currentColor"
      opacity="0.9"
      fontFamily="system-ui, -apple-system, sans-serif"
      fontWeight="400"
      fontSize="22"
      letterSpacing="0.05em"
    >
      FORMWORK
    </text>
    <text
      x="180"
      y="134"
      fill="currentColor"
      opacity="0.9"
      fontFamily="system-ui, -apple-system, sans-serif"
      fontWeight="400"
      fontSize="22"
      letterSpacing="0.05em"
    >
      FALSEWORK
    </text>
    <text
      x="180"
      y="162"
      fill="currentColor"
      opacity="0.9"
      fontFamily="system-ui, -apple-system, sans-serif"
      fontWeight="400"
      fontSize="22"
      letterSpacing="0.05em"
    >
      GROUND SHORING
    </text>
  </svg>
);

