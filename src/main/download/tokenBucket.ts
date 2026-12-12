/**
 * Live-adjustable asynchronous Token Bucket rate limiter.
 * Supports changing bytesPerSecond in real time without dropping active streams,
 * and AbortSignal cancellation for clean pause/abort handling.
 */
export class TokenBucket {
  private rateBps: number | null
  private capacity: number
  private tokens: number
  private lastRefillMs: number
  private queue: Array<{
    bytes: number
    resolve: () => void
    reject: (err: Error) => void
    signal?: AbortSignal
    cleanup?: () => void
  }> = []
  private timer: NodeJS.Timeout | null = null

  constructor(rateBps: number | null = null) {
    this.rateBps = this.normalizeRate(rateBps)
    this.capacity = this.computeCapacity(this.rateBps)
    this.tokens = this.capacity
    this.lastRefillMs = Date.now()
  }

  private normalizeRate(rate: number | null): number | null {
    if (rate === null || !Number.isFinite(rate) || rate <= 0) return null
    return Math.max(1024, Math.floor(rate))
  }

  private computeCapacity(rate: number | null): number {
    if (rate === null) return Number.POSITIVE_INFINITY
    // Allow small ~250ms burst (min 16 KB) for smooth TCP chunk processing without overshoot
    return Math.max(16 * 1024, Math.floor(rate * 0.25))
  }

  getRate(): number | null {
    return this.rateBps
  }

  /**
   * Adjust rate live. Immediately wakes/re-schedules queued consumers.
   */
  setRate(newRateBps: number | null): void {
    this.refill()
    this.rateBps = this.normalizeRate(newRateBps)
    this.capacity = this.computeCapacity(this.rateBps)

    if (this.rateBps === null) {
      this.tokens = Number.POSITIVE_INFINITY
    } else {
      this.tokens = Math.min(this.tokens, this.capacity)
    }

    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    this.drainQueue()
  }

  private refill(): void {
    const now = Date.now()
    if (this.rateBps === null) {
      this.tokens = Number.POSITIVE_INFINITY
      this.lastRefillMs = now
      return
    }
    const elapsedSec = Math.max(0, (now - this.lastRefillMs) / 1000)
    this.lastRefillMs = now
    if (elapsedSec > 0) {
      this.tokens = Math.min(this.capacity, this.tokens + elapsedSec * this.rateBps)
    }
  }

  /**
   * Consume `bytes` tokens, waiting asynchronously if throttled.
   * For large chunks > capacity, consumes in sub-slices so throttling stays smooth.
   */
  async consume(bytes: number, signal?: AbortSignal): Promise<void> {
    if (bytes <= 0) return
    if (signal?.aborted) {
      throw new Error('Aborted')
    }

    if (this.rateBps === null) {
      return
    }

    let remaining = bytes
    while (remaining > 0) {
      if (signal?.aborted) {
        throw new Error('Aborted')
      }
      if (this.rateBps === null) return

      const slice = Math.min(remaining, Math.max(8 * 1024, Math.floor(this.capacity)))
      await this.consumeSlice(slice, signal)
      remaining -= slice
    }
  }

  private consumeSlice(bytes: number, signal?: AbortSignal): Promise<void> {
    this.refill()
    if (this.rateBps === null || (this.queue.length === 0 && this.tokens >= bytes)) {
      if (this.rateBps !== null) {
        this.tokens -= bytes
      }
      return Promise.resolve()
    }

    return new Promise<void>((resolve, reject) => {
      const entry: (typeof this.queue)[number] = {
        bytes,
        resolve,
        reject,
        signal
      }

      if (signal) {
        const onAbort = (): void => {
          const idx = this.queue.indexOf(entry)
          if (idx !== -1) {
            this.queue.splice(idx, 1)
          }
          entry.cleanup?.()
          reject(new Error('Aborted'))
          this.scheduleNext()
        }
        signal.addEventListener('abort', onAbort, { once: true })
        entry.cleanup = () => signal.removeEventListener('abort', onAbort)
      }

      this.queue.push(entry)
      this.scheduleNext()
    })
  }

  private drainQueue(): void {
    this.refill()
    while (this.queue.length > 0) {
      const head = this.queue[0]
      if (head.signal?.aborted) {
        this.queue.shift()
        head.cleanup?.()
        head.reject(new Error('Aborted'))
        continue
      }
      if (this.rateBps === null || this.tokens >= head.bytes) {
        this.queue.shift()
        if (this.rateBps !== null) {
          this.tokens -= head.bytes
        }
        head.cleanup?.()
        head.resolve()
      } else {
        break
      }
    }
    this.scheduleNext()
  }

  private scheduleNext(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (this.queue.length === 0 || this.rateBps === null) return

    const head = this.queue[0]
    const deficit = Math.max(0, head.bytes - this.tokens)
    const waitMs = Math.max(5, Math.ceil((deficit / this.rateBps) * 1000))
    this.timer = setTimeout(() => {
      this.timer = null
      this.drainQueue()
    }, waitMs)
  }

  dispose(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    while (this.queue.length > 0) {
      const entry = this.queue.shift()!
      entry.cleanup?.()
      entry.reject(new Error('Disposed'))
    }
  }
}
