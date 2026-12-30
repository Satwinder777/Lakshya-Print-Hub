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

export type OutputImageFormat = 'image/jpeg' | 'image/png' | 'image/webp';

export function extensionForFormat(format: OutputImageFormat): string {
  if (format === 'image/png') return 'png';
  if (format === 'image/webp') return 'webp';
  return 'jpg';
}

/**
 * Pads a JPEG data URL using valid JPEG COM (comment, 0xFF 0xFE) metadata segments
 * so tiny dimensions (e.g. 150x200) still satisfy strict portal minimum KB rules
 * (like "80KB to 200KB") without altering a single image pixel.
 */
function padJpegToMinBytes(dataUrl: string, targetBytes: number): string {
  if (!dataUrl.startsWith('data:image/jpeg;base64,')) return dataUrl;
  const b64 = dataUrl.slice('data:image/jpeg;base64,'.length);
  const bin = atob(b64);
  const src = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) src[i] = bin.charCodeAt(i);

  // Must start with JPEG SOI (0xFF 0xD8)
  if (src.length < 4 || src[0] !== 0xff || src[1] !== 0xd8) return dataUrl;
  const needed = targetBytes - src.length;
  if (needed <= 0) return dataUrl;

  // Build one or more COM segments (max segment payload 65533 bytes + 4-byte header)
  const segments: Uint8Array[] = [];
  let remaining = needed;
  while (remaining > 0) {
    // Each COM segment adds 4 + payloadLen bytes
    if (remaining < 4) break;
    const payloadLen = Math.min(60000, remaining - 4);
    const seg = new Uint8Array(4 + payloadLen);
    seg[0] = 0xff;
    seg[1] = 0xfe; // COM marker
    const fieldLen = payloadLen + 2; // length includes the 2 length bytes
    seg[2] = (fieldLen >> 8) & 0xff;
    seg[3] = fieldLen & 0xff;
    seg.fill(0x20, 4); // ASCII spaces
    segments.push(seg);
    remaining -= seg.length;
  }

  const totalExtra = segments.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(src.length + totalExtra);
  out[0] = src[0];
  out[1] = src[1];
  let offset = 2;
  for (const seg of segments) {
    out.set(seg, offset);
    offset += seg.length;
  }
  out.set(src.subarray(2), offset);

  let outBin = '';
  const chunk = 0x8000;
  for (let i = 0; i < out.length; i += chunk) {
    outBin += String.fromCharCode(...out.subarray(i, i + chunk));
  }
  return `data:image/jpeg;base64,${btoa(outBin)}`;
}

/**
 * Converts any image to JPG, PNG, or WebP and compresses it to fit within [minKb, maxKb].
 * - For JPG/WebP: binary searches encoder quality (and scales down only if dimensions aren't locked).
 * - For JPG with minKb > 0: boosts quality first, then pads via valid JPEG COM metadata if still below minKb.
 * - For PNG (lossless): iteratively scales down dimensions until it fits maxKb.
 */
export async function convertAndCompressImage(
  src: string,
  options: {
    format: OutputImageFormat;
    minKb?: number;
    maxKb: number;
    width?: number; // omit when keepOriginalRatio=true
    height?: number;
    fitMode?: 'cover' | 'contain';
    bgColor?: string;
    brightness?: number;
    contrast?: number;
    /** 0..100 unsharp-mask sharpness applied AFTER resizing (fixes soft/blurred 150x200 faces). */
    sharpness?: number;
    /** When true, gently stretches washed-out hazy contrast (removes milky haze). */
    dehaze?: boolean;
    /** When true, NEVER shrink width/height below requested exact dimensions (crucial for govt portals like 150x200). */
    lockExactDimensions?: boolean;
  },
): Promise<{
  dataUrl: string;
  sizeBytes: number;
  quality: number;
  withinLimit: boolean;
  outWidth: number;
  outHeight: number;
}> {
  const img = await loadImage(src);
  const baseW = options.width && options.width >= 20 ? Math.round(options.width) : img.naturalWidth;
  const baseH = options.height && options.height >= 20 ? Math.round(options.height) : img.naturalHeight;
  // Use 960 bytes/KB safety margin so outputs pass strictly "< N KB" checks
  // under both decimal (1000 B) and binary (1024 B) government portal validators.
  const maxBytes = Math.max(2, options.maxKb) * 960;
  // Use 1050 bytes/KB safety margin for minimum KB so it strictly passes "> minKb KB" checks too.
  const minBytes = options.minKb && options.minKb > 0 ? Math.min(maxBytes - 512, Math.ceil(options.minKb * 1050)) : 0;
  const b = options.brightness ?? 100;
  const c = options.contrast ?? 100;
  const mode = options.fitMode ?? 'contain';

  const drawToCanvas = (w: number, h: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(16, Math.round(w));
    canvas.height = Math.max(16, Math.round(h));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    if (options.format === 'image/jpeg' || (options.bgColor && options.bgColor !== 'transparent')) {
      ctx.fillStyle = options.bgColor && options.bgColor !== 'transparent' ? options.bgColor : '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.filter = `brightness(${b}%) contrast(${c}%)`;

    if (options.width && options.height) {
      const scale =
        mode === 'cover'
          ? Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight)
          : Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
    } else {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }
    ctx.filter = 'none';

    // Optional De-Haze (gentle auto-levels stretch to remove milky camera haze)
    if (options.dehaze) {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      const hist = new Uint32Array(256);
      for (let i = 0; i < data.length; i += 4) {
        const lum = Math.min(255, Math.max(0, Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])));
        hist[lum]++;
      }
      const total = canvas.width * canvas.height;
      const lowClip = total * 0.015;
      const highClip = total * 0.985;
      let acc = 0;
      let minL = 0;
      let maxL = 255;
      for (let l = 0; l < 256; l++) {
        acc += hist[l];
        if (acc >= lowClip) {
          minL = l;
          break;
        }
      }
      acc = 0;
      for (let l = 0; l < 256; l++) {
        acc += hist[l];
        if (acc >= highClip) {
          maxL = l;
          break;
        }
      }
      // Cap stretch gently so skin tones remain natural
      const lo = Math.min(minL, 48);
      const hi = Math.max(maxL, 208);
      const range = Math.max(64, hi - lo);
      const gain = Math.min(1.45, 255 / range);
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.min(255, Math.max(0, Math.round((data[i] - lo) * gain)));
        data[i + 1] = Math.min(255, Math.max(0, Math.round((data[i + 1] - lo) * gain)));
        data[i + 2] = Math.min(255, Math.max(0, Math.round((data[i + 2] - lo) * gain)));
      }
      ctx.putImageData(imgData, 0, 0);
    }

    // Optional 3x3 Unsharp Mask sharpening (crisp eyes/edges AFTER downscaling)
    const sharp = Math.max(0, Math.min(100, options.sharpness ?? 0));
    if (sharp > 0) {
      const amount = (sharp / 100) * 1.15; // gentle-to-strong crispness
      const srcData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const dstData = ctx.createImageData(canvas.width, canvas.height);
      const s = srcData.data;
      const d = dstData.data;
      const cw = canvas.width;
      const ch = canvas.height;
      const center = 1 + 4 * amount;
      const edge = -amount;

      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const idx = (y * cw + x) * 4;
          if (y === 0 || x === 0 || y === ch - 1 || x === cw - 1) {
            d[idx] = s[idx];
            d[idx + 1] = s[idx + 1];
            d[idx + 2] = s[idx + 2];
            d[idx + 3] = s[idx + 3];
            continue;
          }
          const up = idx - cw * 4;
          const dn = idx + cw * 4;
          const lt = idx - 4;
          const rt = idx + 4;
          for (let chn = 0; chn < 3; chn++) {
            const v =
              s[idx + chn] * center +
              (s[up + chn] + s[dn + chn] + s[lt + chn] + s[rt + chn]) * edge;
            d[idx + chn] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
          }
          d[idx + 3] = s[idx + 3];
        }
      }
      ctx.putImageData(dstData, 0, 0);
    }

    return canvas;
  };

  if (options.format === 'image/png') {
    let scale = 1;
    let bestUrl = '';
    let bestSize = Infinity;
    let outW = baseW;
    let outH = baseH;
    for (let attempt = 0; attempt < 9; attempt++) {
      const cnv = drawToCanvas(baseW * scale, baseH * scale);
      const url = cnv.toDataURL('image/png');
      const sz = dataUrlByteSize(url);
      bestUrl = url;
      bestSize = sz;
      outW = cnv.width;
      outH = cnv.height;
      if (sz <= maxBytes) break;
      scale *= Math.max(0.5, Math.min(0.85, Math.sqrt(maxBytes / sz) * 0.96));
    }
    return {
      dataUrl: bestUrl,
      sizeBytes: bestSize,
      quality: 100,
      withinLimit: bestSize <= maxBytes,
      outWidth: outW,
      outHeight: outH,
    };
  }

  // Lossy JPG / WebP: binary search quality first, then gently scale down ONLY if dimensions aren't locked
  const maxPasses = options.lockExactDimensions ? 1 : 4;
  let scale = 1;
  for (let pass = 0; pass < maxPasses; pass++) {
    const cnv = drawToCanvas(baseW * scale, baseH * scale);
    let low = 0.08;
    let high = 0.96;
    let bestUrl = cnv.toDataURL(options.format, 0.85);
    let bestSize = dataUrlByteSize(bestUrl);
    let bestQ = 0.85;

    if (bestSize <= maxBytes) {
      low = 0.85;
    } else {
      high = 0.85;
      bestUrl = cnv.toDataURL(options.format, low);
      bestSize = dataUrlByteSize(bestUrl);
      bestQ = low;
    }

    for (let i = 0; i < 9; i++) {
      const mid = (low + high) / 2;
      const url = cnv.toDataURL(options.format, mid);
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

    if (bestSize <= maxBytes || pass === maxPasses - 1) {
      // If user specified a minKb range (e.g. "80KB to 200KB") and even high-quality JPG
      // is smaller, boost to max quality and apply valid JPEG COM padding up to minBytes.
      if (minBytes > 0 && bestSize < minBytes && options.format === 'image/jpeg') {
        const hiUrl = cnv.toDataURL('image/jpeg', 0.99);
        const hiSize = dataUrlByteSize(hiUrl);
        if (hiSize >= minBytes && hiSize <= maxBytes) {
          return {
            dataUrl: hiUrl,
            sizeBytes: hiSize,
            quality: 99,
            withinLimit: true,
            outWidth: cnv.width,
            outHeight: cnv.height,
          };
        }
        const targetPad = Math.min(maxBytes, Math.max(minBytes, Math.round((minBytes + maxBytes) * 0.25)));
        const baseForPad = hiSize <= maxBytes ? hiUrl : bestUrl;
        const paddedUrl = padJpegToMinBytes(baseForPad, targetPad);
        const paddedSize = dataUrlByteSize(paddedUrl);
        return {
          dataUrl: paddedUrl,
          sizeBytes: paddedSize,
          quality: hiSize <= maxBytes ? 99 : Math.round(bestQ * 100),
          withinLimit: paddedSize <= maxBytes && paddedSize >= (options.minKb ?? 0) * 1024,
          outWidth: cnv.width,
          outHeight: cnv.height,
        };
      }
      return {
        dataUrl: bestUrl,
        sizeBytes: bestSize,
        quality: Math.round(bestQ * 100),
        withinLimit: bestSize <= maxBytes && (minBytes === 0 || bestSize >= (options.minKb ?? 0) * 1024),
        outWidth: cnv.width,
        outHeight: cnv.height,
      };
    }
    scale *= 0.78;
  }

  // Fallback (unreachable)
  const fallback = drawToCanvas(baseW, baseH);
  const url = fallback.toDataURL(options.format, 0.7);
  return {
    dataUrl: url,
    sizeBytes: dataUrlByteSize(url),
    quality: 70,
    withinLimit: dataUrlByteSize(url) <= maxBytes,
    outWidth: fallback.width,
    outHeight: fallback.height,
  };
}

export type SignatureInkColor = 'black' | 'blue' | 'original';

/**
 * Extracts a clean signature from a phone photo on paper:
 * - Removes uneven paper shadows using local-block adaptive background estimation
 * - Thresholds ink vs paper cleanly with smooth anti-aliased alpha edge
 * - Optionally recolors ink (pure black / blue pen / original)
 * - Optionally auto-crops blank borders around the signature
 */
export async function extractSignatureDataUrl(
  src: string,
  options: {
    threshold: number; // 0..100 sensitivity (default ~58)
    inkDarkness: number; // 0..100 (default ~65)
    inkColor: SignatureInkColor;
    transparentBg: boolean;
    autoCrop: boolean;
    paddingPx?: number;
    maxDimension?: number;
  },
): Promise<{ dataUrl: string; width: number; height: number; inkFound: boolean }> {
  const img = await loadImage(src);
  const maxDim = options.maxDimension ?? 1600;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  if (!wctx) throw new Error('Canvas unavailable');

  wctx.fillStyle = '#ffffff';
  wctx.fillRect(0, 0, w, h);
  wctx.drawImage(img, 0, 0, w, h);

  const imgData = wctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Step 1: Compute grayscale luminance
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    gray[i] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
  }

  // Step 2: Estimate uneven paper lighting via coarse grid max-ish percentile
  const gridSize = 24;
  const cols = Math.ceil(w / gridSize);
  const rows = Math.ceil(h / gridSize);
  const bgGrid = new Float32Array(cols * rows);

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      let sumBright = 0;
      let countBright = 0;
      let maxVal = 0;
      const y0 = gy * gridSize;
      const y1 = Math.min(h, y0 + gridSize);
      const x0 = gx * gridSize;
      const x1 = Math.min(w, x0 + gridSize);
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          const val = gray[y * w + x];
          if (val > maxVal) maxVal = val;
        }
      }
      const cutoff = maxVal * 0.85;
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          const val = gray[y * w + x];
          if (val >= cutoff) {
            sumBright += val;
            countBright++;
          }
        }
      }
      bgGrid[gy * cols + gx] = countBright ? sumBright / countBright : 240;
    }
  }

  // Step 3: Normalize against local background & compute clean alpha
  // threshold slider (0..100) maps to drop required below background paper
  const dropCutoff = 12 + (100 - options.threshold) * 0.7; // higher sensitivity => lower drop needed
  const softBand = 16;
  const darknessBoost = 0.6 + (options.inkDarkness / 100) * 1.4;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    const gy = Math.min(rows - 1, Math.floor(y / gridSize));
    for (let x = 0; x < w; x++) {
      const gx = Math.min(cols - 1, Math.floor(x / gridSize));
      const idx = y * w + x;
      const p = idx * 4;
      const localBg = bgGrid[gy * cols + gx];
      const diff = localBg - gray[idx];

      let alpha = 0;
      if (diff > dropCutoff + softBand) {
        alpha = 255;
      } else if (diff > dropCutoff) {
        alpha = ((diff - dropCutoff) / softBand) * 255;
      }
      alpha = Math.min(255, Math.max(0, Math.round(alpha * darknessBoost)));

      if (alpha > 18) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }

      if (options.inkColor === 'black') {
        d[p] = 15;
        d[p + 1] = 20;
        d[p + 2] = 30;
      } else if (options.inkColor === 'blue') {
        d[p] = 11;
        d[p + 1] = 56;
        d[p + 2] = 148;
      }
      // else keep original RGB boosted slightly darker
      if (options.transparentBg) {
        d[p + 3] = alpha;
      } else {
        const a = alpha / 255;
        d[p] = Math.round(d[p] * a + 255 * (1 - a));
        d[p + 1] = Math.round(d[p + 1] * a + 255 * (1 - a));
        d[p + 2] = Math.round(d[p + 2] * a + 255 * (1 - a));
        d[p + 3] = 255;
      }
    }
  }

  wctx.putImageData(imgData, 0, 0);

  const inkFound = maxX >= minX && maxY >= minY;
  if (!options.autoCrop || !inkFound) {
    return { dataUrl: work.toDataURL('image/png'), width: w, height: h, inkFound };
  }

  const pad = options.paddingPx ?? 24;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
  const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);

  const out = document.createElement('canvas');
  out.width = Math.max(16, sw);
  out.height = Math.max(16, sh);
  const octx = out.getContext('2d');
  if (!octx) throw new Error('Canvas unavailable');

  if (!options.transparentBg) {
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
  }
  octx.drawImage(work, sx, sy, sw, sh, 0, 0, sw, sh);

  return {
    dataUrl: out.toDataURL('image/png'),
    width: out.width,
    height: out.height,
    inkFound: true,
  };
}
