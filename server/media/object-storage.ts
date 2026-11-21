export type StorageScope = 'private' | 'public'
export interface ObjectStorage {
  put(scope: StorageScope, key: string, body: Buffer, contentType: string, cacheControl: string): Promise<void>
  get(scope: StorageScope, key: string): Promise<Buffer>
  delete(scope: StorageScope, key: string): Promise<void>
}
export class MediaNotFoundError extends Error {
  constructor() { super('图片不存在') }
}
export class MediaStorageError extends Error {
  constructor() { super('图片存储暂不可用，请稍后重试') }
}
