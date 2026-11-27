import type { EvenAppBridge } from '@evenrealities/even_hub_sdk'

/**
 * Small key/value store. Uses the Even App bridge storage when the page runs
 * inside the Even App (it survives WebView resets) and mirrors to
 * localStorage so the page also works in a normal browser.
 */
export class Store {
  private timers = new Map<string, number>()

  constructor(private bridge: EvenAppBridge | null) {}

  async get<T>(key: string, fallback: T): Promise<T> {
    let raw: string | null = null
    if (this.bridge) {
      try {
        raw = (await Promise.race([this.bridge.getLocalStorage(key), new Promise<string>(r => setTimeout(() => r(''), 1500))])) || null
      } catch {
        raw = null
      }
    }
    if (!raw) {
      try {
        raw = window.localStorage.getItem(`overheard:${key}`)
      } catch {
        raw = null
      }
    }
    if (!raw) return fallback
    try {
      return JSON.parse(raw) as T
    } catch {
      return fallback
    }
  }

  /** Debounced write; bridge storage shares the link with the display. */
  set(key: string, value: unknown, opts: { bridge?: boolean } = {}): void {
    const raw = JSON.stringify(value)
    try {
      window.localStorage.setItem(`overheard:${key}`, raw)
    } catch {
      // Quota or private mode: bridge storage still has it.
    }
    if (!this.bridge || opts.bridge === false) return
    window.clearTimeout(this.timers.get(key))
    this.timers.set(
      key,
      window.setTimeout(() => {
        this.bridge?.setLocalStorage(key, raw).catch(() => undefined)
      }, 800),
    )
  }
}
