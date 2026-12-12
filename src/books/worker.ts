import { generate, locate } from './mapping.ts'

const worker = self as unknown as Worker
worker.onmessage = ({ data }) => {
  try {
    const result = data.action === 'generate' ? generate(data.bytes) : locate(data.bytes)
    worker.postMessage({ id: data.id, result }, [result.buffer])
  } catch (error) {
    worker.postMessage({ id: data.id, error: (error as Error).message })
  }
}
