import React, { useState } from 'react'
import { Gauge, Infinity as InfinityIcon, X } from 'lucide-react'
import { formatSpeed, SPEED_PRESETS_BPS } from '../../../shared/format'

interface SpeedLimitPopoverProps {
  currentBps: number | null
  onChange: (bps: number | null) => void
  onClose?: () => void
  title?: string
}

export const SpeedLimitPopover: React.FC<SpeedLimitPopoverProps> = ({
  currentBps,
  onChange,
  onClose,
  title = 'Speed Cap'
}) => {
  const initialKb = currentBps ? Math.round(currentBps / 1024) : 1024
  const [customKb, setCustomKb] = useState<number>(initialKb)

  const handleSlider = (kb: number): void => {
    setCustomKb(kb)
    onChange(kb * 1024)
  }

  return (
    <div
      className="glass-elevated rounded-2xl p-3.5 shadow-glass dark:shadow-glass-dark w-64 z-30"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <Gauge className="w-3.5 h-3.5 text-amber-500" />
          <span>{title}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {currentBps ? formatSpeed(currentBps) : 'Unlimited'}
          </span>
          {onClose && (
            <button
              onClick={onClose}
              className="p-0.5 rounded-lg hover:bg-slate-500/15 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
              aria-label="Close speed limiter"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5 mb-3">
        {SPEED_PRESETS_BPS.map((preset) => {
          const active =
            (preset.bps === null && currentBps === null) ||
            (preset.bps !== null && currentBps === preset.bps)
          return (
            <button
              key={preset.label}
              onClick={() => {
                if (preset.bps) setCustomKb(Math.round(preset.bps / 1024))
                onChange(preset.bps)
              }}
              className={`px-2 py-1.5 rounded-xl text-[11px] font-medium transition flex items-center justify-center gap-1 ${
                active
                  ? preset.bps === null
                    ? 'bg-sky-500 text-white shadow-sm'
                    : 'bg-amber-500 text-white shadow-sm'
                  : 'bg-slate-900/5 dark:bg-white/5 hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200'
              }`}
            >
              {preset.bps === null && <InfinityIcon className="w-3 h-3" />}
              <span>{preset.label}</span>
            </button>
          )
        })}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>Custom cap (KB/s)</span>
          <input
            type="number"
            min={32}
            max={102400}
            value={currentBps ? Math.round(currentBps / 1024) : customKb}
            onChange={(e) => {
              const val = Math.max(32, Number(e.target.value) || 32)
              handleSlider(val)
            }}
            className="w-20 px-2 py-0.5 text-right rounded-lg bg-slate-900/5 dark:bg-white/10 text-slate-800 dark:text-slate-100 font-mono text-[11px] outline-none focus:ring-1 focus:ring-sky-500"
          />
        </div>
        <input
          type="range"
          min={64}
          max={20480}
          step={64}
          value={Math.min(20480, currentBps ? Math.round(currentBps / 1024) : customKb)}
          onChange={(e) => handleSlider(Number(e.target.value))}
          className="w-full accent-amber-500 cursor-pointer h-1.5"
        />
      </div>
    </div>
  )
}
