import type { ObjectStorage, StorageScope } from '../../server/media/object-storage'
import { MediaNotFoundError } from '../../server/media/object-storage'

export class MemoryObjectStorage implements ObjectStorage {
  readonly objects = new Map<string, Buffer>()
  writes = 0
  failWriteAt = Infinity
  failDelete = false
  async put(scope: StorageScope, key: string, body: Buffer) {
    if (++this.writes === this.failWriteAt) throw new Error('simulated network outage')
    this.objects.set(`${scope}:${key}`, Buffer.from(body))
  }
  async get(scope: StorageScope, key: string) {
    const body = this.objects.get(`${scope}:${key}`)
    if (!body) throw new MediaNotFoundError()
    return Buffer.from(body)
  }
  async delete(scope: StorageScope, key: string) {
    if (this.failDelete) throw new Error('simulated delete outage')
    this.objects.delete(`${scope}:${key}`)
  }
}
