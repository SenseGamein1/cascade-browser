/// <reference types="vite/client" />
import type { CascadeApi } from '../../shared/ipc'

declare global {
  interface Window {
    cascade: CascadeApi
  }
}
