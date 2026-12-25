// The applicant's photo for a resume: cut to 26 × 34 mm and drawn again small, which also leaves out where and when it was
// taken. In a page with a canvas only.
import type { ResumePhoto } from './renderHtml';

const WIDTH = 390;
const HEIGHT = 510;

export async function preparePhoto(bytes: Uint8Array, type: string): Promise<ResumePhoto | null> {
  if (!/^image\/(?:jpeg|png|webp)$/.test(type)) return null;
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: w, naturalHeight: h } = image;
    if (!w || !h) return null;
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    const scale = Math.max(WIDTH / w, HEIGHT / h);
    // Cut from the bottom rather than the top: a face is in the upper part.
    context.drawImage(image, (WIDTH - w * scale) / 2, (HEIGHT - h * scale) * 0.2, w * scale, h * scale);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const raw = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
    return { dataUrl, bytes: Uint8Array.from(raw, (c) => c.charCodeAt(0)), width: WIDTH, height: HEIGHT };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
