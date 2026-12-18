import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { Worker } from 'node:worker_threads'
import { MAX_PHOTO_PIXELS } from '../../shared/media'

type DecodedPhoto = { width: number; height: number; data: Uint8Array }
const require = createRequire(import.meta.url)

export function decodeHeic(input: Buffer): Promise<DecodedPhoto> {
  return new Promise((resolve, reject) => {
    // HEVC decoding is synchronous inside the library, so run it off the request thread.
    const worker = new Worker(`
      const { parentPort, workerData } = require('node:worker_threads')
      ;(async () => {
        const { default: decode } = await import(workerData.decoder)
        const images = await decode.all({ buffer: workerData.input })
        try {
          if (images.length !== 1) throw new Error('Expected one HEIC image')
          const [image] = images
          if (image.width * image.height > workerData.maxPixels) throw new Error('HEIC image is too large')
          const photo = await image.decode()
          parentPort.postMessage(photo, [photo.data.buffer])
        } finally {
          images.dispose()
        }
      })().catch(error => { throw error })
    `, {
      eval: true,
      execArgv: [],
      workerData: { input, maxPixels: MAX_PHOTO_PIXELS, decoder: pathToFileURL(require.resolve('heic-decode')).href }
    })
    const failed = (cause: unknown) => reject(new Error('无法读取这张 HEIC / HEIF 照片，请选择静态原图或保留拍摄信息后导出 JPEG', { cause }))
    worker.once('message', resolve)
    worker.once('error', failed)
    worker.once('exit', failed)
  })
}
