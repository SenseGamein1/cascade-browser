import React from 'react'
import {
  Archive,
  File,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  Package
} from 'lucide-react'
import type { DownloadStatus, FileCategory } from '../../../shared/types'

export const CategoryIconBadge: React.FC<{ category: FileCategory; size?: 'sm' | 'md' }> = ({
  category,
  size = 'md'
}) => {
  const box = size === 'sm' ? 'w-8 h-8 rounded-xl' : 'w-11 h-11 rounded-2xl'
  const iconCls = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'

  switch (category) {
    case 'videos':
      return (
        <div
          className={`${box} flex items-center justify-center bg-gradient-to-br from-rose-500/20 to-orange-400/20 text-rose-500 dark:text-rose-400 ring-1 ring-rose-500/25`}
        >
          <Film className={iconCls} />
        </div>
      )
    case 'archives':
      return (
        <div
          className={`${box} flex items-center justify-center bg-gradient-to-br from-violet-500/20 to-indigo-500/20 text-violet-600 dark:text-violet-400 ring-1 ring-violet-500/25`}
        >
          <Archive className={iconCls} />
        </div>
      )
    case 'installers':
      return (
        <div
          className={`${box} flex items-center justify-center bg-gradient-to-br from-purple-500/20 to-fuchsia-500/20 text-purple-600 dark:text-purple-400 ring-1 ring-purple-500/25`}
        >
          <Package className={iconCls} />
        </div>
      )
    case 'documents':
      return (
        <div
          className={`${box} flex items-center justify-center bg-gradient-to-br from-sky-500/20 to-cyan-500/20 text-sky-600 dark:text-sky-400 ring-1 ring-sky-500/25`}
        >
          <FileText className={iconCls} />
        </div>
      )
    case 'images':
      return (
        <div
          className={`${box} flex items-center justify-center bg-gradient-to-br from-emerald-500/20 to-teal-500/20 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/25`}
        >
          <ImageIcon className={iconCls} />
        </div>
      )
    case 'audio':
      return (
        <div
          className={`${box} flex items-center justify-center bg-gradient-to-br from-amber-500/20 to-yellow-500/20 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/25`}
        >
          <Music className={iconCls} />
        </div>
      )
    default:
      return (
        <div
          className={`${box} flex items-center justify-center bg-slate-500/15 text-slate-600 dark:text-slate-300 ring-1 ring-slate-500/20`}
        >
          <File className={iconCls} />
        </div>
      )
  }
}

export function getStatusAccent(status: DownloadStatus, isThrottled: boolean): {
  badgeCls: string
  barCls: string
  label: string
} {
  if (status === 'downloading' && isThrottled) {
    return {
      badgeCls: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 ring-1 ring-amber-500/25',
      barCls: 'from-amber-400 to-orange-500',
      label: 'Throttled'
    }
  }
  switch (status) {
    case 'downloading':
      return {
        badgeCls: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 ring-1 ring-sky-500/25',
        barCls: 'from-blue-500 via-sky-500 to-cyan-400',
        label: 'Downloading'
      }
    case 'completed':
      return {
        badgeCls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 ring-1 ring-emerald-500/25',
        barCls: 'from-emerald-400 to-teal-500',
        label: 'Completed'
      }
    case 'paused':
      return {
        badgeCls: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 ring-1 ring-amber-500/25',
        barCls: 'from-amber-400 to-amber-500',
        label: 'Paused'
      }
    case 'scheduled':
      return {
        badgeCls: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 ring-1 ring-violet-500/25',
        barCls: 'from-violet-400 to-indigo-500',
        label: 'Scheduled'
      }
    case 'queued':
      return {
        badgeCls: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 ring-1 ring-slate-500/20',
        barCls: 'from-slate-400 to-slate-500',
        label: 'Queued'
      }
    case 'error':
      return {
        badgeCls: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 ring-1 ring-rose-500/25',
        barCls: 'from-rose-500 to-red-500',
        label: 'Error'
      }
    case 'cancelled':
      return {
        badgeCls: 'bg-slate-500/15 text-slate-500 dark:text-slate-400 ring-1 ring-slate-500/20',
        barCls: 'from-slate-400 to-slate-500',
        label: 'Cancelled'
      }
  }
}
