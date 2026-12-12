import React from 'react'

export const CascadeLogo: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 512 512" fill="none" className={className} aria-label="Cascade logo">
    <defs>
      <linearGradient id="c-bg" x1="64" y1="24" x2="448" y2="488" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#172038" />
        <stop offset="55%" stopColor="#0d1323" />
        <stop offset="100%" stopColor="#070a14" />
      </linearGradient>
      <radialGradient id="c-glow" cx="50%" cy="22%" r="55%">
        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.16" />
        <stop offset="65%" stopColor="#6366f1" stopOpacity="0.05" />
        <stop offset="100%" stopColor="#0d1323" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="c-rim" x1="64" y1="24" x2="448" y2="488" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
        <stop offset="50%" stopColor="#94a3b8" stopOpacity="0.08" />
        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.16" />
      </linearGradient>
      <linearGradient id="c-wave" x1="140" y1="145" x2="372" y2="255" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#60a5fa" />
        <stop offset="50%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#a78bfa" />
      </linearGradient>
      <linearGradient id="c-chev" x1="184" y1="220" x2="328" y2="305" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#f0f9ff" />
        <stop offset="50%" stopColor="#7dd3fc" />
        <stop offset="100%" stopColor="#bae6fd" />
      </linearGradient>
      <linearGradient id="c-drop" x1="256" y1="312" x2="256" y2="372" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#e0f2fe" />
        <stop offset="45%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#0284c7" />
      </linearGradient>
    </defs>

    <rect
      x="24"
      y="24"
      width="464"
      height="464"
      rx="110"
      fill="url(#c-bg)"
      stroke="url(#c-rim)"
      strokeWidth="3"
    />
    <rect x="24" y="24" width="464" height="464" rx="110" fill="url(#c-glow)" />
    <path
      d="M148 156 C202 156, 224 236, 256 236 C288 236, 310 156, 364 156"
      stroke="url(#c-wave)"
      strokeWidth="26"
      strokeLinecap="round"
    />
    <path
      d="M192 234 L256 298 L320 234"
      stroke="url(#c-chev)"
      strokeWidth="26"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M256 318 C256 318, 275 341, 275 354 C275 364.5, 266.5 373, 256 373 C245.5 373, 237 364.5, 237 354 C237 341, 256 318, 256 318 Z"
      fill="url(#c-drop)"
    />
  </svg>
)
