import React from 'react'

export const CascadeLogo: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 512 512" fill="none" className={className} aria-label="Cascade logo">
    <defs>
      <linearGradient id="c-bg" x1="64" y1="32" x2="448" y2="480" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#172038" />
        <stop offset="55%" stopColor="#0d1324" />
        <stop offset="100%" stopColor="#080b16" />
      </linearGradient>
      <linearGradient id="c-rim" x1="80" y1="30" x2="432" y2="482" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
        <stop offset="50%" stopColor="#94a3b8" stopOpacity="0.14" />
        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.24" />
      </linearGradient>
      <linearGradient id="c-left" x1="56" y1="100" x2="275" y2="330" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fb7185" stopOpacity="0.88" />
        <stop offset="35%" stopColor="#3b82f6" stopOpacity="0.92" />
        <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.94" />
      </linearGradient>
      <linearGradient id="c-right" x1="456" y1="100" x2="237" y2="330" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fb7185" stopOpacity="0.88" />
        <stop offset="38%" stopColor="#8b5cf6" stopOpacity="0.92" />
        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.94" />
      </linearGradient>
      <linearGradient id="c-arrow" x1="196" y1="195" x2="316" y2="345" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.92" />
        <stop offset="55%" stopColor="#60a5fa" stopOpacity="0.85" />
        <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.9" />
      </linearGradient>
      <radialGradient id="c-drop" cx="42%" cy="35%" r="65%">
        <stop offset="0%" stopColor="#e0f2fe" />
        <stop offset="45%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#0284c7" />
      </radialGradient>
    </defs>
    <rect
      x="24"
      y="24"
      width="464"
      height="464"
      rx="112"
      fill="url(#c-bg)"
      stroke="url(#c-rim)"
      strokeWidth="3"
    />
    <path
      d="M56 122 C145 122, 206 168, 224 252 L288 252 C268 136, 174 78, 56 78 Z"
      fill="url(#c-left)"
      fillOpacity="0.84"
    />
    <path
      d="M456 122 C367 122, 306 168, 288 252 L224 252 C244 136, 338 78, 456 78 Z"
      fill="url(#c-right)"
      fillOpacity="0.84"
    />
    <path
      d="M222 212 L290 212 L290 264 L326 264 C334 264, 338 273, 332 279 L264 348 C259 353, 253 353, 248 348 L180 279 C174 273, 178 264, 186 264 L222 264 Z"
      fill="url(#c-arrow)"
      stroke="#ffffff"
      strokeOpacity="0.45"
      strokeWidth="2.5"
    />
    <path
      d="M256 324 C256 324, 302 380, 302 414 C302 440, 281.5 460, 256 460 C230.5 460, 210 440, 210 414 C210 380, 256 324, 256 324 Z"
      fill="url(#c-drop)"
      stroke="#bae6fd"
      strokeOpacity="0.7"
      strokeWidth="2"
    />
    <ellipse
      cx="241"
      cy="408"
      rx="8"
      ry="15"
      transform="rotate(-18 241 408)"
      fill="#ffffff"
      fillOpacity="0.52"
    />
  </svg>
)
