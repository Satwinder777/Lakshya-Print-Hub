import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { mmToPt } from './format';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function uint8ArrayToDataUrl(bytes: Uint8Array, mimeType = 'application/pdf'): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

export async function imagesToPdf(
  images: Array<{ dataUrl: string; mimeType: string }>,
  options: {
    pageWidthMm?: number;
    pageHeightMm?: number;
    marginMm?: number;
    fitMode?: 'contain' | 'full';
  } = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const pageW = mmToPt(options.pageWidthMm ?? 210);
  const pageH = mmToPt(options.pageHeightMm ?? 297);
  const margin = mmToPt(options.marginMm ?? 8);

  for (const item of images) {
    const bytes = dataUrlToUint8Array(item.dataUrl);
    const embedded = item.mimeType.includes('png')
      ? await doc.embedPng(bytes)
      : await doc.embedJpg(bytes);

    const page = doc.addPage([pageW, pageH]);
    const availW = pageW - margin * 2;
    const availH = pageH - margin * 2;
    const scale = options.fitMode === 'full'
      ? Math.max(availW / embedded.width, availH / embedded.height)
      : Math.min(availW / embedded.width, availH / embedded.height);

    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;
    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return doc.save();
}

export async function singleSheetToPdf(
  dataUrl: string,
  widthMm: number,
  heightMm: number,
  mimeType = 'image/jpeg',
): Promise<Uint8Array> {
  return imagesToPdf([{ dataUrl, mimeType }], {
    pageWidthMm: widthMm,
    pageHeightMm: heightMm,
    marginMm: 0,
    fitMode: 'contain',
  });
}

export interface RenderedPdfPage {
  fileId: string;
  fileName: string;
  pageIndex: number; // 0-based
  rotation: number; // 0, 90, 180, 270
  thumbnailUrl: string;
  bytes: Uint8Array;
}

export async function renderPdfThumbnails(
  fileBytes: Uint8Array,
  fileId: string,
  fileName: string,
  thumbScale = 0.4,
): Promise<RenderedPdfPage[]> {
  const copy = new Uint8Array(fileBytes);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdf = await loadingTask.promise;
  const pages: RenderedPdfPage[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: thumbScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await page.render({ canvasContext: ctx, viewport }).promise;
    }
    pages.push({
      fileId,
      fileName,
      pageIndex: i - 1,
      rotation: 0,
      thumbnailUrl: canvas.toDataURL('image/jpeg', 0.7),
      bytes: fileBytes,
    });
  }

  return pages;
}

export async function buildMergedPdf(pages: RenderedPdfPage[]): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  const docCache = new Map<string, PDFDocument>();

  for (const p of pages) {
    let src = docCache.get(p.fileId);
    if (!src) {
      src = await PDFDocument.load(p.bytes, { ignoreEncryption: true });
      docCache.set(p.fileId, src);
    }
    const [copied] = await outDoc.copyPages(src, [p.pageIndex]);
    if (p.rotation) {
      const current = copied.getRotation().angle;
      copied.setRotation(degrees((current + p.rotation) % 360));
    }
    outDoc.addPage(copied);
  }

  return outDoc.save();
}

/**
 * Compresses a PDF by rasterizing pages to JPEG images.
 * Note: text becomes non-selectable (clearly warned in UI per PRD).
 */
export async function compressPdfAsImages(
  fileBytes: Uint8Array,
  quality: 'low' | 'medium' | 'high',
): Promise<Uint8Array> {
  const scale = quality === 'low' ? 1.0 : quality === 'medium' ? 1.35 : 1.75;
  const jpegQuality = quality === 'low' ? 0.45 : quality === 'medium' ? 0.65 : 0.8;

  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(fileBytes) });
  const pdf = await loadingTask.promise;
  const outDoc = await PDFDocument.create();

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const origViewport = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;

    const jpgDataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
    const jpgBytes = dataUrlToUint8Array(jpgDataUrl);
    const embedded = await outDoc.embedJpg(jpgBytes);
    const outPage = outDoc.addPage([origViewport.width, origViewport.height]);
    outPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: origViewport.width,
      height: origViewport.height,
    });
  }

  return outDoc.save();
}
