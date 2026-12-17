let worker;
let sequence = 0;
let queue = Promise.resolve();

function infer(image, onPreliminary) {
  worker ??= new Worker(new URL('./nutrilens/inference-worker.js', import.meta.url));
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const finish = (error, result) => {
      clearTimeout(timeout);
      worker.onmessage = null;
      worker.onerror = null;
      if (error) {
        worker.terminate();
        worker = undefined;
        reject(error);
      } else resolve(result);
    };
    const timeout = setTimeout(() => finish(new Error('On-device analysis timed out')), 240000);
    worker.onmessage = ({ data }) => {
      if (data.id !== id) return;
      if (data.preliminary) onPreliminary?.(data.preliminary);
      else finish(data.error ? new Error(data.error) : null, data.result);
    };
    worker.onerror = (event) => finish(new Error(event.message || 'On-device analysis failed'));
    const base = new URL(process.env.PUBLIC_URL || '/', window.location.href).href.replace(/\/$/, '');
    worker.postMessage({ id, image, base }, [image.data.buffer]);
  });
}

export async function analyzeLocalFood(file, onPreliminary) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
    const next = queue.then(() => infer({ data, width, height }, onPreliminary));
    queue = next.catch(() => {});
    return await next;
  } finally {
    bitmap.close();
  }
}
