/**
 * Fixed-capacity object pool for zero-allocation hot loops on mobile.
 * `items[0 .. count - 1]` are active; `release(i)` swaps with the last active slot in O(1).
 */
export class Pool<T> {
  readonly items: T[]
  count = 0

  constructor(capacity: number, factory: () => T) {
    this.items = Array.from({ length: capacity }, factory)
  }

  acquire(): T | null {
    if (this.count >= this.items.length) return null
    const item = this.items[this.count]!
    this.count += 1
    return item
  }

  release(index: number): void {
    const last = this.count - 1
    if (index < 0 || index > last) return
    if (index !== last) {
      const tmp = this.items[index]!
      this.items[index] = this.items[last]!
      this.items[last] = tmp
    }
    this.count = last
  }

  clear(): void {
    this.count = 0
  }
}
