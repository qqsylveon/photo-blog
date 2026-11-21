import type { JournalStore } from '../db/journal-store'
import type { NotebookStore } from '../db/notebook-store'
import type { ObjectStorage } from './object-storage'
import { MediaNotFoundError } from './object-storage'
import { readDerivative } from './cloud-media'
import { publicDerivativeKey } from './media-keys'
import { readMediaConfig } from './oss-config'
import type { DisplayWidth } from '../../shared/media'

type MediaRequest = { id: string; variant: string; admin: boolean; store: JournalStore; notebook: NotebookStore; storage?: ObjectStorage; root?: string }
type MediaResult = { kind: 'redirect'; url: string; cacheControl: string } | { kind: 'body'; body: Buffer; cacheControl: string }

export async function resolveMediaRequest(input: MediaRequest): Promise<MediaResult> {
  const { id, variant, admin, store, notebook } = input
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id) || !/^(640|1280|1920)\.webp$/.test(variant)) throw new MediaNotFoundError()
  const postAsset = notebook.getAsset(id), photo = postAsset ? null : store.getPhoto(id)
  const asset = postAsset || photo
  if (!asset || asset.processingStatus !== 'ready' || !asset.image || photo?.status === 'deleted') throw new MediaNotFoundError()
  const isPublic = postAsset ? notebook.isPublicAsset(id) : photo?.status === 'published'
  if (!isPublic && !admin) throw new MediaNotFoundError()
  const width = Number(variant.slice(0, -5)) as DisplayWidth
  if (!admin && !postAsset && isPublic && asset.cloud?.publication) {
    const config = readMediaConfig()
    if (config.provider === 'oss') return { kind: 'redirect', url: `${config.cdnBaseUrl}/${publicDerivativeKey(id, asset.cloud.publication, width)}`, cacheControl: 'private, no-store' }
  }
  try {
    const body = await readDerivative(asset, width, input.storage, input.root)
    return { kind: 'body', body, cacheControl: isPublic && !postAsset && !admin ? 'public, max-age=60' : 'private, no-store' }
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') throw new MediaNotFoundError()
    throw error
  }
}
