import { useEffect, useRef, useState } from 'react';
import { Upload, Download, CheckCircle2, AlertCircle, Maximize2 } from 'lucide-react';
import { FORM_PRESETS } from '../data/templates';
import { createRecord, db, logActivity } from '../db/database';
import { resizeToTargetKb } from '../utils/image';
import { downloadDataUrl, formatBytes, readFileAsDataUrl, uid } from '../utils/format';
import { useToast } from '../components/Toast';

export function FormTools() {
  const { showToast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [presetIdx, setPresetIdx] = useState(0);
  const [width, setWidth] = useState(FORM_PRESETS[0].width);
  const [height, setHeight] = useState(FORM_PRESETS[0].height);
  const [minKb, setMinKb] = useState(FORM_PRESETS[0].minKb ?? 0);
  const [maxKb, setMaxKb] = useState(FORM_PRESETS[0].maxKb);
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [customerName, setCustomerName] = useState('');

  const [output, setOutput] = useState<{
    dataUrl: string;
    sizeBytes: number;
    quality: number;
    withinLimit: boolean;
  } | null>(null);

  const applyPreset = (idx: number) => {
    setPresetIdx(idx);
    const p = FORM_PRESETS[idx];
    setWidth(p.width);
    setHeight(p.height);
    setMinKb(p.minKb ?? 0);
    setMaxKb(p.maxKb);
    setFitMode(p.kind === 'signature' ? 'contain' : 'cover');
    if (p.kind === 'signature') {
      setContrast(125);
      setBrightness(108);
    } else {
      setContrast(100);
      setBrightness(100);
    }
  };

  useEffect(() => {
    if (!sourceUrl || width < 20 || height < 20 || maxKb < 5) {
      setOutput(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const res = await resizeToTargetKb(sourceUrl, {
        width,
        height,
        maxKb,
        bgColor: '#ffffff',
        fitMode,
        brightness,
        contrast,
      });
      if (!cancelled) setOutput(res);
    })();
    return () => {
      cancelled = true;
    };
  }, [sourceUrl, width, height, maxKb, fitMode, brightness, contrast]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const url = await readFileAsDataUrl(file);
    setSourceUrl(url);
    showToast('File load ho gayi! Size auto-adjust ho raha hai.');
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleDownload = async () => {
    if (!output) return;
    downloadDataUrl(output.dataUrl, `form-${width}x${height}-${Math.ceil(output.sizeBytes / 1024)}kb.jpg`);
    await createRecord({
      name: customerName.trim() || 'Form Upload',
      task: `Form Resize (${width}×${height} px, ${formatBytes(output.sizeBytes)})`,
      copies: 1,
      source: 'Panel',
      status: 'Taiyaar',
      activityKind: 'form',
      activityPage: 'form-tools',
    });
    showToast('Image download ho gayi aur record save hua!');
  };

  const handleSaveVault = async () => {
    if (!output) return;
    const now = new Date().toISOString();
    const docName = `${customerName.trim() || 'Form'}-${width}x${height}`;
    await db.documents.put({
      id: uid('doc'),
      name: docName,
      category: 'Job',
      labels: ['Copy'],
      note: `Resized for form upload (${formatBytes(output.sizeBytes)})`,
      mimeType: 'image/jpeg',
      size: output.sizeBytes,
      dataUrl: output.dataUrl,
      createdAt: now,
      updatedAt: now,
    });
    await logActivity({
      kind: 'form',
      action: `Form image Vault mein save: ${docName}`,
      detail: `${width}×${height} px · ${formatBytes(output.sizeBytes)}`,
      page: 'vault',
    });
    showToast('Vault mein save ho gaya!');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <div className="xl:col-span-5 space-y-4">
        <div className="glass-panel rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-white font-display flex items-center gap-2">
              <Maximize2 className="w-5 h-5 text-amber-300" />
              Form Photo / Signature Resize
            </h3>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
            <button onClick={() => fileRef.current?.click()} className="btn-primary !min-h-[38px] text-xs">
              <Upload className="w-4 h-4" /> Upload Image
            </button>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Preset Chunein</label>
            <select className="input-field" value={presetIdx} onChange={(e) => applyPreset(Number(e.target.value))}>
              {FORM_PRESETS.map((p, idx) => (
                <option key={p.name} value={idx}>
                  {p.name} (max {p.maxKb} KB)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Customer Naam (Optional)</label>
            <input className="input-field" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="e.g. Amit" />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Width (px)</label>
              <input type="number" className="input-field" value={width} onChange={(e) => setWidth(Math.max(20, Number(e.target.value)))} />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Height (px)</label>
              <input type="number" className="input-field" value={height} onChange={(e) => setHeight(Math.max(20, Number(e.target.value)))} />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Max KB</label>
              <input type="number" className="input-field" value={maxKb} onChange={(e) => setMaxKb(Math.max(5, Number(e.target.value)))} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <button
              onClick={() => setFitMode('cover')}
              className={`py-2 rounded-xl border cursor-pointer ${fitMode === 'cover' ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-700 text-slate-300'}`}
            >
              Fill / Crop (Photo)
            </button>
            <button
              onClick={() => setFitMode('contain')}
              className={`py-2 rounded-xl border cursor-pointer ${fitMode === 'contain' ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-700 text-slate-300'}`}
            >
              Fit White Bg (Signature)
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <label className="block">
              <div className="flex justify-between text-slate-400 mb-0.5">
                <span>Brightness</span><span>{brightness}%</span>
              </div>
              <input type="range" min={70} max={150} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full accent-cyan-400" />
            </label>
            <label className="block">
              <div className="flex justify-between text-slate-400 mb-0.5">
                <span>Contrast (Signature saaf karne ke liye)</span><span>{contrast}%</span>
              </div>
              <input type="range" min={70} max={180} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full accent-cyan-400" />
            </label>
          </div>
        </div>
      </div>

      <div className="xl:col-span-7">
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-white font-display">Result Preview</h3>
              <p className="text-xs text-slate-400">
                Target: <strong>{width}×{height} px</strong> · Max <strong>{maxKb} KB</strong>
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={handleSaveVault} disabled={!output} className="btn-secondary text-sm">
                Save Vault
              </button>
              <button onClick={handleDownload} disabled={!output} className="btn-primary text-sm">
                <Download className="w-4 h-4" /> Download JPG
              </button>
            </div>
          </div>

          {output && (
            <div
              className={`flex items-center gap-2 px-4 py-3 rounded-xl border text-sm ${
                output.withinLimit && output.sizeBytes >= minKb * 1024
                  ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-100'
                  : 'bg-amber-500/12 border-amber-500/35 text-amber-100'
              }`}
            >
              {output.withinLimit && output.sizeBytes >= minKb * 1024 ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
              )}
              <span>
                Final Size: <strong>{formatBytes(output.sizeBytes)}</strong> · Quality: <strong>{output.quality}%</strong> ·{' '}
                {!output.withinLimit
                  ? 'Max KB se bada hai — max KB badhayein ya pixel kam karein.'
                  : output.sizeBytes < minKb * 1024
                    ? `Warning: Portal ki min limit ${minKb} KB hai (image thodi chhoti hai).`
                    : `Perfect! ${minKb > 0 ? `${minKb}–${maxKb}` : `≤${maxKb}`} KB limit ke andar hai.`}
              </span>
            </div>
          )}

          <div className="bg-slate-950/75 rounded-2xl p-8 flex items-center justify-center min-h-[340px] border border-slate-800/80">
            {output ? (
              <div className="text-center space-y-2">
                <img
                  src={output.dataUrl}
                  alt="Resized Output"
                  className="paper-preview mx-auto rounded border border-slate-500 max-h-[320px] max-w-full"
                />
                <p className="text-xs text-slate-400">{width} × {height} px (actual output)</p>
              </div>
            ) : (
              <div className="text-center space-y-3">
                <p className="text-sm text-slate-400">
                  Sarkari form, SSC, Railway, PAN ya Passport upload ke liye photo/signature yahan resize karein.
                </p>
                <button onClick={() => fileRef.current?.click()} className="btn-primary text-sm">
                  <Upload className="w-4 h-4" /> Image Chunein
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
