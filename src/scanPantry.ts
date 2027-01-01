import { createWorker, OEM, PSM, type Worker } from 'tesseract.js'
import workerPath from 'tesseract.js/dist/worker.min.js?url'
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'

// Images et texte restent sur le téléphone. Les trois ressources sont servies par la PWA.
export async function scanPantry(file: File, signal: AbortSignal, progress: (value: string) => void) {
  const image = new Image()
  image.src = URL.createObjectURL(file)
  let worker: Worker | undefined
  let stop: () => void = () => {}
  try {
    await image.decode()
    signal.throwIfAborted()
    const canvas = document.createElement('canvas')
    const ratio = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight))
    canvas.width = Math.round(image.naturalWidth * ratio)
    canvas.height = Math.round(image.naturalHeight * ratio)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.filter = 'grayscale(1) contrast(125%)'
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    signal.throwIfAborted()
    const interrupted = new Promise<never>((_, reject) => {
      stop = () => reject(new Error('Lecture interrompue'))
      signal.addEventListener('abort', stop, {once:true})
    })
    const start = createWorker('fra', OEM.LSTM_ONLY, {
      langPath: import.meta.env.BASE_URL + (import.meta.env.DEV ? 'node_modules/@tesseract.js-data/fra/4.0.0_best_int' : 'ocr'),
      corePath, workerPath, workerBlobURL: false, cacheMethod: 'none',
      errorHandler: () => stop(),
      logger: m => {
        if (!signal.aborted && m.status === 'recognizing text') progress('Lecture… '+Math.round(m.progress*100)+' %')
      },
    })
    worker = await Promise.race([start.then(w => {
      if (signal.aborted) void w.terminate()
      return w
    }), interrupted])
    await Promise.race([worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK }),interrupted])
    const result = await Promise.race([worker.recognize(canvas), interrupted])
    return result.data.text
  } finally {
    URL.revokeObjectURL(image.src)
    signal.removeEventListener('abort', stop)
    await worker?.terminate()
  }
}
