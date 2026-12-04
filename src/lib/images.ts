export interface PreparedImage {
  blob: Blob;
  name: string;
  width: number;
  height: number;
}

const MAX_EDGE = 2200;

/**
 * Shrinks big camera/phone photos before upload so the site stays fast.
 * GIFs are sent as they are, so animation is kept.
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`"${file.name}" isn't an image this browser can read. Try a JPG or PNG.`);
  }
  const { width, height } = bitmap;

  if (file.type === "image/gif" || Math.max(width, height) <= MAX_EDGE && file.size < 1.5 * 1024 * 1024) {
    bitmap.close();
    return { blob: file, name: file.name, width, height };
  }

  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return { blob: file, name: file.name, width, height };
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
  if (!blob) return { blob: file, name: file.name, width, height };
  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  return { blob, name, width: w, height: h };
}
