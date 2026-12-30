import { useRef, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Layers,
  Minimize2,
  Upload,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Trash2,
  Download,
  AlertTriangle,
} from 'lucide-react';
import { createRecord, db, logActivity } from '../db/database';
import {
  buildMergedPdf,
  compressPdfAsImages,
  compressPdfToTargetKbRange,
  imagesToPdf,
  renderPdfThumbnails,
  uint8ArrayToDataUrl,
  type RenderedPdfPage,
} from '../utils/pdf';
import { parsePageRange } from '../utils/pageRange';
import { downloadBlob, formatBytes, readFileAsDataUrl, uid } from '../utils/format';
import { useToast } from '../components/Toast';

interface ImgQueueItem {
  id: string;
  name: string;
  dataUrl: string;
  mimeType: string;
}

export function PdfTools() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'img2pdf' | 'merge' | 'compress'>('img2pdf');
  const [busy, setBusy] = useState(false);

  // Images -> PDF state
  const imgInputRef = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<ImgQueueItem[]>([]);
  const [pageSize, setPageSize] = useState<'a4' | 'a4-land' | '4x6'>('a4');
  const [marginMm, setMarginMm] = useState(8);

  // Merge / Split / Reorder PDF state
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [pages, setPages] = useState<RenderedPdfPage[]>([]);
  const [extractRange, setExtractRange] = useState('');

  // Compress PDF state
  const compInputRef = useRef<HTMLInputElement>(null);
  const [compFile, setCompFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [compMode, setCompMode] = useState<'preset' | 'range'>('range');
  const [compQuality, setCompQuality] = useState<'low' | 'medium' | 'high'>('medium');
  const [compMinKb, setCompMinKb] = useState(100);
  const [compMaxKb, setCompMaxKb] = useState(300);
  const [compResult, setCompResult] = useState<{ size: number; orig: number; withinLimit?: boolean; qualityUsed?: number } | null>(null);

  const handleAddImages = async (files: FileList | null) => {
    if (!files) return;
    const next: ImgQueueItem[] = [];
    for (const file of Array.from(files)) {
      const dataUrl = await readFileAsDataUrl(file);
      next.push({ id: uid('img'), name: file.name, dataUrl, mimeType: file.type || 'image/jpeg' });
    }
    setImages((prev) => [...prev, ...next]);
    showToast(`${next.length} photo jud gayi`);
    if (imgInputRef.current) imgInputRef.current.value = '';
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= images.length) return;
    const copy = [...images];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setImages(copy);
  };

  const createPdfFromImages = async () => {
    if (images.length === 0) return;
    setBusy(true);
    try {
      const dims =
        pageSize === '4x6'
          ? { w: 101.6, h: 152.4 }
          : pageSize === 'a4-land'
            ? { w: 297, h: 210 }
            : { w: 210, h: 297 };
      const bytes = await imagesToPdf(images, {
        pageWidthMm: dims.w,
        pageHeightMm: dims.h,
        marginMm,
      });
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `photos-to-pdf-${Date.now()}.pdf`);
      await createRecord({
        name: 'PDF Tool',
        task: `Photo se PDF (${images.length} pages)`,
        copies: 1,
        source: 'Panel',
        status: 'Taiyaar',
        activityKind: 'pdf',
        activityPage: 'pdf-tools',
      });
      showToast('PDF download ho gayi aur record save hua!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF banane mein error aaya', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddPdfFiles = async (files: FileList | null) => {
    if (!files) return;
    setBusy(true);
    try {
      const added: RenderedPdfPage[] = [];
      for (const file of Array.from(files)) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const rendered = await renderPdfThumbnails(bytes, uid('pdf'), file.name, 0.35);
        added.push(...rendered);
      }
      setPages((prev) => [...prev, ...added]);
      showToast(`${added.length} pages load hue`);
    } catch {
      showToast('PDF load karne mein error aaya (encrypted PDF ho sakti hai).', 'error');
    } finally {
      setBusy(false);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
    }
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    const copy = [...pages];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setPages(copy);
  };

  const rotatePage = (idx: number) => {
    setPages((prev) => prev.map((p, i) => (i === idx ? { ...p, rotation: (p.rotation + 90) % 360 } : p)));
  };

  const downloadMergedPdf = async () => {
    if (pages.length === 0) return;
    setBusy(true);
    try {
      const bytes = await buildMergedPdf(pages);
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `merged-pdf-${Date.now()}.pdf`);
      await createRecord({
        name: 'PDF Tool',
        task: `PDF Merge/Split (${pages.length} pages)`,
        copies: 1,
        source: 'Panel',
        status: 'Taiyaar',
        activityKind: 'pdf',
        activityPage: 'pdf-tools',
      });
      showToast(`Nayi PDF download ho gayi (${pages.length} pages)!`);
    } catch {
      showToast('PDF save karne mein error aaya', 'error');
    } finally {
      setBusy(false);
    }
  };

  const extractRangePdf = async () => {
    const indices = parsePageRange(extractRange, pages.length);
    if (indices.length === 0) {
      showToast('Sahi page range likhein, e.g. 1-2, 4', 'error');
      return;
    }
    setBusy(true);
    try {
      const subset = indices.map((idx) => pages[idx]);
      const bytes = await buildMergedPdf(subset);
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `extracted-pages-${Date.now()}.pdf`);
      await createRecord({
        name: 'PDF Tool',
        task: `PDF Split/Extract (${extractRange})`,
        copies: 1,
        source: 'Panel',
        status: 'Taiyaar',
        activityKind: 'pdf',
        activityPage: 'pdf-tools',
      });
      showToast(`${subset.length} pages extract hokar download ho gaye!`);
    } finally {
      setBusy(false);
    }
  };

  const saveBytesToVault = async (bytes: Uint8Array, name: string) => {
    const now = new Date().toISOString();
    const dataUrl = uint8ArrayToDataUrl(bytes, 'application/pdf');
    await db.documents.put({
      id: uid('doc'),
      name,
      category: 'Other',
      labels: ['Copy'],
      note: 'PDF Tools se banayi gayi file',
      mimeType: 'application/pdf',
      size: bytes.byteLength,
      dataUrl,
      createdAt: now,
      updatedAt: now,
    });
    await logActivity({
      kind: 'vault',
      action: `Vault mein save: ${name}`,
      detail: `PDF · ${formatBytes(bytes.byteLength)}`,
      page: 'vault',
    });
    showToast(`"${name}" Vault mein save ho gayi!`);
  };

  const handleCompressPick = async (file: File | undefined) => {
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    setCompFile({ name: file.name, bytes });
    setCompResult(null);
    if (compInputRef.current) compInputRef.current.value = '';
  };

  const runCompress = async () => {
    if (!compFile) return;
    setBusy(true);
    try {
      let out: Uint8Array;
      let withinLimit = true;
      let qualityUsed: number | undefined;
      if (compMode === 'range') {
        const res = await compressPdfToTargetKbRange(compFile.bytes, {
          minKb: compMinKb > 0 ? compMinKb : undefined,
          maxKb: Math.max(15, compMaxKb),
        });
        out = res.bytes;
        withinLimit = res.withinLimit;
        qualityUsed = res.qualityUsed;
      } else {
        out = await compressPdfAsImages(compFile.bytes, compQuality);
      }

      setCompResult({ orig: compFile.bytes.byteLength, size: out.byteLength, withinLimit, qualityUsed });
      downloadBlob(
        new Blob([out as BlobPart], { type: 'application/pdf' }),
        `compressed-${compFile.name}`,
      );
      await createRecord({
        name: 'PDF Tool',
        task:
          compMode === 'range'
            ? `PDF Target KB (${compMinKb}–${compMaxKb} KB)`
            : `PDF Compress (${compQuality})`,
        copies: 1,
        source: 'Panel',
        status: 'Taiyaar',
        note: `${formatBytes(compFile.bytes.byteLength)} → ${formatBytes(out.byteLength)}`,
        activityKind: 'pdf',
        activityPage: 'pdf-tools',
      });
      await saveBytesToVault(out, `Compressed-${compFile.name.replace(/\.pdf$/i, '')}`);
      showToast(
        withinLimit
          ? `PDF resize ho gayi (${formatBytes(out.byteLength)}) & download ho gayi!`
          : `Download hui (${formatBytes(out.byteLength)}) — max KB thoda badha kar try karein.`,
        withinLimit ? 'success' : 'info',
      );
    } catch {
      showToast('Compress karne mein error aaya', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setTab('img2pdf')} className={tab === 'img2pdf' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}>
          <ImageIcon className="w-4 h-4" /> Photo se PDF
        </button>
        <button onClick={() => setTab('merge')} className={tab === 'merge' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}>
          <Layers className="w-4 h-4" /> Merge / Split / Rotate
        </button>
        <button onClick={() => setTab('compress')} className={tab === 'compress' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}>
          <Minimize2 className="w-4 h-4" /> PDF Chhota Karein
        </button>
      </div>

      {tab === 'img2pdf' && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-white font-display">Photos se PDF Banayein</h3>
              <p className="text-xs text-slate-400">JPG / PNG chunein, kram badlein, aur single PDF download karein.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input ref={imgInputRef} type="file" accept="image/jpeg,image/png" multiple className="hidden" onChange={(e) => handleAddImages(e.target.files)} />
              <button onClick={() => imgInputRef.current?.click()} className="btn-secondary text-sm">
                <Upload className="w-4 h-4" /> Photos Add Karein
              </button>
              <button onClick={createPdfFromImages} disabled={images.length === 0 || busy} className="btn-primary text-sm">
                <Download className="w-4 h-4" /> {busy ? 'Ban rahi hai...' : 'PDF Download'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-slate-300">
            <label className="flex items-center gap-2">
              Page Size:
              <select className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1" value={pageSize} onChange={(e) => setPageSize(e.target.value as typeof pageSize)}>
                <option value="a4">A4 Portrait</option>
                <option value="a4-land">A4 Landscape</option>
                <option value="4x6">4×6 inch</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              Margin (mm):
              <input type="number" min={0} max={25} value={marginMm} onChange={(e) => setMarginMm(Number(e.target.value))} className="w-16 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-center" />
            </label>
          </div>

          {images.length === 0 ? (
            <div className="p-12 border border-dashed border-slate-700 rounded-2xl text-center text-sm text-slate-400">
              Ek ya kai photos upload karein (JPG ya PNG).
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {images.map((img, i) => (
                <div key={img.id} className="glass-card rounded-xl p-2 space-y-2">
                  <div className="aspect-[3/4] bg-white rounded-lg overflow-hidden">
                    <img src={img.dataUrl} alt={img.name} className="w-full h-full object-contain" />
                  </div>
                  <div className="text-[11px] text-slate-300 truncate text-center">Page {i + 1}: {img.name}</div>
                  <div className="flex justify-center gap-1">
                    <button onClick={() => moveImage(i, -1)} disabled={i === 0} className="p-1 rounded bg-slate-800 disabled:opacity-30 cursor-pointer"><ArrowLeft className="w-3.5 h-3.5" /></button>
                    <button onClick={() => moveImage(i, 1)} disabled={i === images.length - 1} className="p-1 rounded bg-slate-800 disabled:opacity-30 cursor-pointer"><ArrowRight className="w-3.5 h-3.5" /></button>
                    <button onClick={() => setImages((prev) => prev.filter((x) => x.id !== img.id))} className="p-1 rounded bg-slate-800 text-rose-400 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'merge' && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-white font-display">PDF Jodna, Alag Karna, Ghumana</h3>
              <p className="text-xs text-slate-400">Kai PDF upload karein, unwanted pages hatayein, rotate karein ya order badlein.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input ref={pdfInputRef} type="file" accept="application/pdf" multiple className="hidden" onChange={(e) => handleAddPdfFiles(e.target.files)} />
              <button onClick={() => pdfInputRef.current?.click()} disabled={busy} className="btn-secondary text-sm">
                <Upload className="w-4 h-4" /> PDF Add Karein
              </button>
              <button onClick={downloadMergedPdf} disabled={pages.length === 0 || busy} className="btn-primary text-sm">
                <Download className="w-4 h-4" /> Save Final PDF ({pages.length})
              </button>
            </div>
          </div>

          {pages.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-xs">
              <span className="text-slate-300 font-medium">Extract Pages:</span>
              <input
                className="input-field !min-h-[34px] !py-1 !w-40 text-xs"
                placeholder="e.g. 1-2, 4"
                value={extractRange}
                onChange={(e) => setExtractRange(e.target.value)}
              />
              <button onClick={extractRangePdf} disabled={busy} className="btn-secondary !min-h-[34px] !py-1 text-xs">
                Split & Download
              </button>
              <button
                onClick={() => setPages([])}
                className="ml-auto text-rose-400 hover:underline cursor-pointer"
              >
                Clear All
              </button>
            </div>
          )}

          {pages.length === 0 ? (
            <div className="p-12 border border-dashed border-slate-700 rounded-2xl text-center text-sm text-slate-400">
              {busy ? 'PDF pages padhe ja rahe hain...' : 'Ek ya zyada PDF files upload karein.'}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {pages.map((p, i) => (
                <div key={`${p.fileId}-${p.pageIndex}-${i}`} className="glass-card rounded-xl p-2 space-y-2">
                  <div className="aspect-[3/4] bg-white rounded-lg overflow-hidden flex items-center justify-center">
                    <img
                      src={p.thumbnailUrl}
                      alt={`Page ${i + 1}`}
                      className="max-w-full max-h-full object-contain transition"
                      style={{ transform: `rotate(${p.rotation}deg)` }}
                    />
                  </div>
                  <div className="text-[10px] text-slate-300 truncate text-center">
                    #{i + 1} · {p.fileName} (p.{p.pageIndex + 1})
                  </div>
                  <div className="flex justify-center gap-1">
                    <button onClick={() => movePage(i, -1)} disabled={i === 0} className="p-1 rounded bg-slate-800 disabled:opacity-30 cursor-pointer"><ArrowLeft className="w-3.5 h-3.5" /></button>
                    <button onClick={() => rotatePage(i)} className="p-1 rounded bg-slate-800 text-cyan-300 cursor-pointer"><RotateCw className="w-3.5 h-3.5" /></button>
                    <button onClick={() => movePage(i, 1)} disabled={i === pages.length - 1} className="p-1 rounded bg-slate-800 disabled:opacity-30 cursor-pointer"><ArrowRight className="w-3.5 h-3.5" /></button>
                    <button onClick={() => setPages((prev) => prev.filter((_, idx) => idx !== i))} className="p-1 rounded bg-slate-800 text-rose-400 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'compress' && (
        <div className="glass-panel rounded-2xl p-5 space-y-4 max-w-2xl">
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-500/12 border border-amber-500/35 text-xs text-amber-100">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
            <span>
              <strong>Dhyan dein:</strong> Quality chhoti karne par har page image ban jata hai, isliye compressed PDF mein
              text select/copy nahi hoga. Yeh WhatsApp/email aur form upload ke liye best hai.
            </span>
          </div>

          <input ref={compInputRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => handleCompressPick(e.target.files?.[0])} />
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={() => compInputRef.current?.click()} className="btn-secondary">
              <FileText className="w-4 h-4 text-rose-300" /> {compFile ? 'Dusri PDF Chunein' : 'PDF Upload Karein'}
            </button>
            {compFile && (
              <span className="text-sm text-slate-300">
                {compFile.name} · <strong className="text-cyan-300">{formatBytes(compFile.bytes.byteLength)}</strong>
              </span>
            )}
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setCompMode('range')}
              className={compMode === 'range' ? 'btn-primary !min-h-[36px] text-xs' : 'btn-secondary !min-h-[36px] text-xs'}
            >
              Exact KB Range (100–300 KB)
            </button>
            <button
              onClick={() => setCompMode('preset')}
              className={compMode === 'preset' ? 'btn-primary !min-h-[36px] text-xs' : 'btn-secondary !min-h-[36px] text-xs'}
            >
              Quick Quality
            </button>
          </div>

          {compMode === 'range' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Min Size (KB)</label>
                  <input
                    type="number"
                    min={0}
                    className="input-field text-sm font-semibold"
                    value={compMinKb}
                    onChange={(e) => setCompMinKb(Math.max(0, Number(e.target.value)))}
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Max Size (KB)</label>
                  <input
                    type="number"
                    min={15}
                    className="input-field text-sm font-semibold"
                    value={compMaxKb}
                    onChange={(e) => setCompMaxKb(Math.max(15, Number(e.target.value)))}
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: '50–100 KB', min: 50, max: 100 },
                  { label: '100–200 KB', min: 100, max: 200 },
                  { label: '100–300 KB', min: 100, max: 300 },
                  { label: '≤ 300 KB', min: 0, max: 300 },
                  { label: '≤ 500 KB', min: 0, max: 500 },
                ].map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    onClick={() => {
                      setCompMinKb(r.min);
                      setCompMaxKb(r.max);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      compMinKb === r.min && compMaxKb === r.max
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <label className="text-xs text-slate-400 block mb-2">Quality chunein</label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'low', label: 'Chhota Size', desc: 'Max compress' },
                  { id: 'medium', label: 'Balanced', desc: 'Recommended' },
                  { id: 'high', label: 'Saaf Quality', desc: 'Light compress' },
                ] as const).map((q) => (
                  <button
                    key={q.id}
                    onClick={() => setCompQuality(q.id)}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                      compQuality === q.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-white'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    <div className="text-sm font-semibold">{q.label}</div>
                    <div className="text-[11px] text-slate-400">{q.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <button onClick={runCompress} disabled={!compFile || busy} className="btn-primary">
            <Minimize2 className="w-4 h-4" /> {busy ? 'Best quality dhoondh raha hai...' : 'Resize & Download PDF'}
          </button>

          {compResult && (
            <div
              className={`p-3 rounded-xl border text-sm ${
                compResult.withinLimit === false
                  ? 'bg-amber-500/12 border-amber-500/35 text-amber-100'
                  : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-100'
              }`}
            >
              Size: <strong>{formatBytes(compResult.orig)}</strong> →{' '}
              <strong>{formatBytes(compResult.size)}</strong> ({compResult.size.toLocaleString('en-IN')} bytes)
              {compResult.qualityUsed ? ` · Quality ${compResult.qualityUsed}%` : ''}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
