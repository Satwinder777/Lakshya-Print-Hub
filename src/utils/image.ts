import { dataUrlByteSize, mmToPx } from './format';

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load nahi hui.'));
    img.src = src;
  });
}

export async function renderCroppedPhotoDataUrl(
  img: HTMLImageElement,
  params: {
    outputWidth: number;
    outputHeight: number;
    zoom: number;
    panX: number; // -100 to 100
    panY: number; // -100 to 100
    bgColor?: string;
    borderWidth?: number;
    mimeType?: 'image/jpeg' | 'image/png';
    quality?: number;
  },
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = params.outputWidth;
  canvas.height = params.outputHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');

  ctx.fillStyle = params.bgColor ?? '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Compute cover scale
  const coverScale = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
  const drawScale = coverScale * Math.max(0.5, params.zoom);
  const drawW = img.naturalWidth * drawScale;
  const drawH = img.naturalHeight * drawScale;

  const extraX = (drawW - canvas.width) / 2;
  const extraY = (drawH - canvas.height) / 2;

  const dx = (canvas.width - drawW) / 2 + (params.panX / 100) * Math.max(extraX, canvas.width * 0.25);
  const dy = (canvas.height - drawH) / 2 + (params.panY / 100) * Math.max(extraY, canvas.height * 0.25);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, drawW, drawH);

  if (params.borderWidth && params.borderWidth > 0) {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = params.borderWidth;
    ctx.strokeRect(
      params.borderWidth / 2,
      params.borderWidth / 2,
      canvas.width - params.borderWidth,
      canvas.height - params.borderWidth,
    );
  }

  return canvas.toDataURL(params.mimeType ?? 'image/jpeg', params.quality ?? 0.94);
}

export interface SheetPhotoItem {
  dataUrl: string;
  widthMm: number;
  heightMm: number;
  copies: number;
  label?: string;
}

export async function buildPhotoSheetDataUrl(options: {
  paperWidthMm: number;
  paperHeightMm: number;
  items: SheetPhotoItem[];
  gapMm?: number;
  marginMm?: number;
  cutMarks?: boolean;
  dpi?: number;
  scaleX?: number;
  scaleY?: number;
  offsetXMm?: number;
  offsetYMm?: number;
}): Promise<{ dataUrl: string; placedCount: number; totalRequested: number }> {
  const dpi = options.dpi ?? 300;
  const sheetW = mmToPx(options.paperWidthMm, dpi);
  const sheetH = mmToPx(options.paperHeightMm, dpi);
  const margin = options.marginMm ?? 4;
  const gap = options.gapMm ?? 3;
  const scaleX = options.scaleX ?? 1;
  const scaleY = options.scaleY ?? 1;
  const offsetX = options.offsetXMm ?? 0;
  const offsetY = options.offsetYMm ?? 0;

  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheetW, sheetH);

  // Flatten items into individual tile descriptors
  const tiles: Array<{ dataUrl: string; wMm: number; hMm: number }> = [];
  for (const item of options.items) {
    const count = Math.max(0, Math.min(60, Math.round(item.copies)));
    for (let i = 0; i < count; i++) {
      tiles.push({
        dataUrl: item.dataUrl,
        wMm: item.widthMm * scaleX,
        hMm: item.heightMm * scaleY,
      });
    }
  }

  // Preload unique images
  const imageCache = new Map<string, HTMLImageElement>();
  for (const tile of tiles) {
    if (!imageCache.has(tile.dataUrl)) {
      imageCache.set(tile.dataUrl, await loadImage(tile.dataUrl));
    }
  }

  let cursorX = margin + offsetX;
  let cursorY = margin + offsetY;
  let rowHeight = 0;
  let placed = 0;

  for (const tile of tiles) {
    if (cursorX + tile.wMm > options.paperWidthMm - margin + 0.01) {
      cursorX = margin + offsetX;
      cursorY += rowHeight + gap;
      rowHeight = 0;
    }
    if (cursorY + tile.hMm > options.paperHeightMm - margin + 0.01) {
      break;
    }

    const xPx = mmToPx(cursorX, dpi);
    const yPx = mmToPx(cursorY, dpi);
    const wPx = mmToPx(tile.wMm, dpi);
    const hPx = mmToPx(tile.hMm, dpi);
    const img = imageCache.get(tile.dataUrl)!;

    ctx.drawImage(img, xPx, yPx, wPx, hPx);

    if (options.cutMarks) {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = Math.max(1, Math.round(dpi / 200));
      ctx.strokeRect(xPx, yPx, wPx, hPx);
    }

    cursorX += tile.wMm + gap;
    rowHeight = Math.max(rowHeight, tile.hMm);
    placed++;
  }

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.95),
    placedCount: placed,
    totalRequested: tiles.length,
  };
}

/**
 * Resizes an image to exact pixel dimensions and compresses JPEG to fit within maxKb.
 */
export async function resizeToTargetKb(
  src: string,
  options: {
    width: number;
    height: number;
    maxKb: number;
    bgColor?: string;
    fitMode?: 'cover' | 'contain';
    brightness?: number; // 100 default
    contrast?: number; // 100 default
  },
): Promise<{ dataUrl: string; sizeBytes: number; quality: number; withinLimit: boolean }> {
  const img = await loadImage(src);
  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.fillStyle = options.bgColor ?? '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const b = options.brightness ?? 100;
  const c = options.contrast ?? 100;
  ctx.filter = `brightness(${b}%) contrast(${c}%)`;

  const mode = options.fitMode ?? 'cover';
  const scale = mode === 'cover'
    ? Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight)
    : Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
  ctx.filter = 'none';

  const maxBytes = options.maxKb * 1024;
  // Binary search JPEG quality
  let low = 0.08;
  let high = 0.96;
  let bestUrl = canvas.toDataURL('image/jpeg', 0.85);
  let bestSize = dataUrlByteSize(bestUrl);
  let bestQ = 0.85;

  if (bestSize <= maxBytes) {
    // Try pushing quality higher while still under limit
    low = 0.85;
  } else {
    high = 0.85;
    bestUrl = canvas.toDataURL('image/jpeg', low);
    bestSize = dataUrlByteSize(bestUrl);
    bestQ = low;
  }

  for (let i = 0; i < 10; i++) {
    const mid = (low + high) / 2;
    const url = canvas.toDataURL('image/jpeg', mid);
    const sz = dataUrlByteSize(url);
    if (sz <= maxBytes) {
      bestUrl = url;
      bestSize = sz;
      bestQ = mid;
      low = mid;
    } else {
      high = mid;
    }
  }

  return {
    dataUrl: bestUrl,
    sizeBytes: bestSize,
    quality: Math.round(bestQ * 100),
    withinLimit: bestSize <= maxBytes,
  };
}
