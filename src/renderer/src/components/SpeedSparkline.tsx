import React from 'react'
import { formatSpeed } from '../../../shared/format'

interface SpeedSparklineProps {
  history: number[]
  currentSpeed: number
}

export const SpeedSparkline: React.FC<SpeedSparklineProps> = ({ history, currentSpeed }) => {
  const width = 280
  const height = 64
  const padY = 6
  const values = history.length > 1 ? history : [0, 0]
  const peak = Math.max(1024, ...values)

  const points = values.map((val, idx) => {
    const x = (idx / (values.length - 1)) * width
    const ratio = Math.min(1, Math.max(0, val / peak))
    const y = height - padY - ratio * (height - padY * 2)
    return { x, y }
  })

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ')

  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Live Throughput</span>
        <span className="font-mono text-[11px] text-sky-600 dark:text-sky-400">
          Peak {formatSpeed(Math.max(...values, currentSpeed))}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-16 overflow-visible rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03]"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id="sparkStroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#3b82f6" />
            <stop offset="55%" stopColor="#0ea5e9" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#sparkFill)" />
        <path
          d={linePath}
          fill="none"
          stroke="url(#sparkStroke)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}
