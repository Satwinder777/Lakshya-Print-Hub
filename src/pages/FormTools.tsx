import { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  Maximize2,
  PenTool,
  Image as ImageIcon,
  Sparkles,
  Crop,
  RotateCcw,
} from 'lucide-react';
import { FORM_PRESETS } from '../data/templates';
import { createRecord, db, logActivity } from '../db/database';
import { Modal } from '../components/Modal';
import { ImageCropper } from '../components/ImageCropper';
import {
  convertAndCompressImage,
  extensionForFormat,
  extractSignatureDataUrl,
  loadImage,
  type OutputImageFormat,
  type SignatureInkColor,
} from '../utils/image';
import { downloadDataUrl, formatBytes, readFileAsDataUrl, uid } from '../utils/format';
import { useToast } from '../components/Toast';

const FORMAT_OPTIONS: Array<{ value: OutputImageFormat; label: string; ext: string }> = [
  { value: 'image/jpeg', label: 'JPG', ext: 'jpg' },
  { value: 'image/png', label: 'PNG', ext: 'png' },
  { value: 'image/webp', label: 'WEBP', ext: 'webp' },
];

export function FormTools() {
  const { showToast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const sigFileRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<'convert' | 'signature'>('convert');

  // ---------- Tab 1: Image Converter & KB Resize ----------
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceMeta, setSourceMeta] = useState<{ name: string; width: number; height: number; size: number; type: string } | null>(null);
  const [cropOpenFor, setCropOpenFor] = useState<'convert' | 'signature' | null>(null);
  const [sizeMode, setSizeMode] = useState<'original' | 'preset' | 'custom'>('original');
  const [presetIdx, setPresetIdx] = useState(0);
  const [width, setWidth] = useState(FORM_PRESETS[0].width);
  const [height, setHeight] = useState(FORM_PRESETS[0].height);
  const [minKb, setMinKb] = useState(0);
  const [maxKb, setMaxKb] = useState(100);
  const [format, setFormat] = useState<OutputImageFormat>('image/jpeg');
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [sharpness, setSharpness] = useState(0);
  const [dehaze, setDehaze] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const [output, setOutput] = useState<{
    dataUrl: string;
    sizeBytes: number;
    quality: number;
    withinLimit: boolean;
    outWidth: number;
    outHeight: number;
  } | null>(null);

  // ---------- Tab 2: Signature Extractor ----------
  const [sigOriginalUrl, setSigOriginalUrl] = useState<string | null>(null);
  const [sigSourceUrl, setSigSourceUrl] = useState<string | null>(null);
  const [sigSourceName, setSigSourceName] = useState('signature');
  const [sigThreshold, setSigThreshold] = useState(60);
  const [sigDarkness, setSigDarkness] = useState(72);
  const [sigInkColor, setSigInkColor] = useState<SignatureInkColor>('black');
  const [sigTransparent, setSigTransparent] = useState(true);
  const [sigAutoCrop, setSigAutoCrop] = useState(true);
  const [sigOutFormat, setSigOutFormat] = useState<OutputImageFormat>('image/jpeg');
  const [sigMaxKb, setSigMaxKb] = useState(20);
  const [sigSizeMode, setSigSizeMode] = useState<'auto' | 'exact'>('exact');
  const [sigWidth, setSigWidth] = useState(140);
  const [sigHeight, setSigHeight] = useState(60);
  const [sigDragActive, setSigDragActive] = useState(false);
  const [sigBusy, setSigBusy] = useState(false);

  const [sigOutput, setSigOutput] = useState<{
    dataUrl: string;
    sizeBytes: number;
    width: number;
    height: number;
    inkFound: boolean;
    withinLimit: boolean;
  } | null>(null);

  const applyPreset = (idx: number) => {
    setSizeMode('preset');
    setPresetIdx(idx);
    const p = FORM_PRESETS[idx];
    setWidth(p.width);
    setHeight(p.height);
    setMinKb(p.minKb ?? 0);
    setMaxKb(p.maxKb);
    setFormat('image/jpeg');
    setFitMode(p.kind === 'signature' ? 'contain' : 'cover');
    if (p.kind === 'signature') {
      setContrast(125);
      setBrightness(108);
    } else {
      setContrast(100);
      setBrightness(100);
    }
  };

  // Run converter & KB compressor reactively
  useEffect(() => {
    if (!sourceUrl || maxKb < 2) {
      setOutput(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await convertAndCompressImage(sourceUrl, {
          format,
          minKb: minKb > 0 ? minKb : undefined,
          maxKb,
          width: sizeMode === 'original' ? undefined : Math.max(20, width),
          height: sizeMode === 'original' ? undefined : Math.max(20, height),
          fitMode,
          bgColor: '#ffffff',
          brightness,
          contrast,
          sharpness,
          dehaze,
          lockExactDimensions: sizeMode !== 'original',
        });
        if (!cancelled) setOutput(res);
      } catch {
        // ignore transient errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sourceUrl, sizeMode, width, height, minKb, maxKb, format, fitMode, brightness, contrast, sharpness, dehaze]);

  // Run signature extractor reactively
  useEffect(() => {
    if (!sigSourceUrl) {
      setSigOutput(null);
      return;
    }
    let cancelled = false;
    setSigBusy(true);
    const timer = setTimeout(async () => {
      try {
        // JPG doesn't support transparency, force white background automatically
        const useTransparent = sigTransparent && sigOutFormat !== 'image/jpeg';
        const extracted = await extractSignatureDataUrl(sigSourceUrl, {
          threshold: sigThreshold,
          inkDarkness: sigDarkness,
          inkColor: sigInkColor,
          transparentBg: useTransparent,
          autoCrop: sigAutoCrop,
          paddingPx: 20,
        });

        const compressed = await convertAndCompressImage(extracted.dataUrl, {
          format: sigOutFormat,
          maxKb: Math.max(5, sigMaxKb),
          width: sigSizeMode === 'exact' ? Math.max(20, sigWidth) : undefined,
          height: sigSizeMode === 'exact' ? Math.max(20, sigHeight) : undefined,
          fitMode: 'contain',
          bgColor: useTransparent ? 'transparent' : '#ffffff',
          lockExactDimensions: sigSizeMode === 'exact',
        });

        if (!cancelled) {
          setSigOutput({
            dataUrl: compressed.dataUrl,
            sizeBytes: compressed.sizeBytes,
            width: compressed.outWidth,
            height: compressed.outHeight,
            inkFound: extracted.inkFound,
            withinLimit: compressed.withinLimit,
          });
        }
      } finally {
        if (!cancelled) setSigBusy(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sigSourceUrl, sigThreshold, sigDarkness, sigInkColor, sigTransparent, sigAutoCrop, sigOutFormat, sigMaxKb, sigSizeMode, sigWidth, sigHeight]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const url = await readFileAsDataUrl(file);
      const img = await loadImage(url);
      setOriginalUrl(url);
      setSourceUrl(url);
      setSourceMeta({
        name: file.name.replace(/\.[^/.]+$/, ''),
        width: img.naturalWidth,
        height: img.naturalHeight,
        size: file.size,
        type: file.type.replace('image/', '').toUpperCase() || 'IMG',
      });
      showToast('Image load ho gayi! Format aur KB adjust karein.');
    } catch {
      showToast('Image read karne mein error aaya', 'error');
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleSigFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const url = await readFileAsDataUrl(file);
      setSigOriginalUrl(url);
      setSigSourceUrl(url);
      setSigSourceName(file.name.replace(/\.[^/.]+$/, '') || 'signature');
      showToast('Signature photo load ho gayi! Clean preview ban raha hai...');
    } catch {
      showToast('Signature image load nahi hui', 'error');
    }
    if (sigFileRef.current) sigFileRef.current.value = '';
  };

  const handleDownload = async () => {
    if (!output) return;
    const ext = extensionForFormat(format);
    const base = customerName.trim() || sourceMeta?.name || 'image';
    downloadDataUrl(output.dataUrl, `${base}-${output.outWidth}x${output.outHeight}-${Math.ceil(output.sizeBytes / 1024)}kb.${ext}`);
    await createRecord({
      name: customerName.trim() || 'Image Convert',
      task: `Convert → ${ext.toUpperCase()} (${output.outWidth}×${output.outHeight}, ${formatBytes(output.sizeBytes)})`,
      copies: 1,
      source: 'Panel',
      status: 'Taiyaar',
      activityKind: 'form',
      activityPage: 'form-tools',
    });
    showToast(`${ext.toUpperCase()} download ho gayi (${formatBytes(output.sizeBytes)})!`);
  };

  const handleSaveVault = async () => {
    if (!output) return;
    const now = new Date().toISOString();
    const ext = extensionForFormat(format);
    const docName = `${customerName.trim() || sourceMeta?.name || 'Converted'}-${Math.ceil(output.sizeBytes / 1024)}kb`;
    await db.documents.put({
      id: uid('doc'),
      name: docName,
      category: 'Job',
      labels: ['Copy'],
      note: `${ext.toUpperCase()} · ${output.outWidth}×${output.outHeight} px · ${formatBytes(output.sizeBytes)}`,
      mimeType: format,
      size: output.sizeBytes,
      dataUrl: output.dataUrl,
      createdAt: now,
      updatedAt: now,
    });
    await logActivity({
      kind: 'form',
      action: `Converted ${ext.toUpperCase()} Vault mein save: ${docName}`,
      detail: `${output.outWidth}×${output.outHeight} px · ${formatBytes(output.sizeBytes)}`,
      page: 'vault',
    });
    showToast('Vault mein save ho gaya!');
  };

  const handleSigDownload = async () => {
    if (!sigOutput) return;
    const ext = extensionForFormat(sigOutFormat);
    downloadDataUrl(sigOutput.dataUrl, `${sigSourceName}-clean-${Math.ceil(sigOutput.sizeBytes / 1024)}kb.${ext}`);
    await createRecord({
      name: customerName.trim() || 'Signature',
      task: `Signature Extract → ${ext.toUpperCase()} (${formatBytes(sigOutput.sizeBytes)})`,
      copies: 1,
      source: 'Panel',
      status: 'Taiyaar',
      activityKind: 'form',
      activityPage: 'form-tools',
    });
    showToast(`Clean signature ${ext.toUpperCase()} download ho gaya!`);
  };

  const handleSigSaveVault = async () => {
    if (!sigOutput) return;
    const now = new Date().toISOString();
    const ext = extensionForFormat(sigOutFormat);
    const docName = `${sigSourceName}-signature`;
    await db.documents.put({
      id: uid('doc'),
      name: docName,
      category: 'ID Proof',
      labels: ['Original'],
      note: `Extracted clean signature (${ext.toUpperCase()} · ${formatBytes(sigOutput.sizeBytes)})`,
      mimeType: sigOutFormat,
      size: sigOutput.sizeBytes,
      dataUrl: sigOutput.dataUrl,
      createdAt: now,
      updatedAt: now,
    });
    await logActivity({
      kind: 'form',
      action: `Clean signature Vault mein save: ${docName}`,
      detail: `${sigOutput.width}×${sigOutput.height} px · ${formatBytes(sigOutput.sizeBytes)}`,
      page: 'vault',
    });
    showToast('Clean signature Vault mein save ho gaya!');
  };

  const withinRange = output && output.withinLimit && output.sizeBytes >= minKb * 1024;
  const checkerboardStyle = {
    backgroundImage:
      'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)',
    backgroundSize: '16px 16px',
    backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
    backgroundColor: '#f8fafc',
  };

  return (
    <div className="space-y-5">
      {/* Tool Switcher */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setTab('convert')}
          className={tab === 'convert' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}
        >
          <ImageIcon className="w-4 h-4" /> Image Converter & KB Resize
        </button>
        <button
          onClick={() => setTab('signature')}
          className={tab === 'signature' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}
        >
          <PenTool className="w-4 h-4" /> Signature Extractor (Saaf Sign)
        </button>
      </div>

      {tab === 'convert' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-5 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                void handleFile(e.dataTransfer.files?.[0]);
              }}
              className={`glass-panel rounded-2xl p-4 space-y-4 transition ${dragActive ? 'dropzone-active' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-white font-display flex items-center gap-2">
                  <Maximize2 className="w-5 h-5 text-amber-300" />
                  Format & KB Settings
                </h3>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void handleFile(e.target.files?.[0])} />
                <button onClick={() => fileRef.current?.click()} className="btn-primary !min-h-[38px] text-xs">
                  <Upload className="w-4 h-4" /> {sourceUrl ? 'Change' : 'Upload Image'}
                </button>
              </div>

              {sourceMeta && (
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2">
                  <span className="truncate font-medium text-white">{sourceMeta.name}</span>
                  <span className="text-cyan-300 shrink-0">
                    {sourceMeta.type} · {sourceMeta.width}×{sourceMeta.height} · {formatBytes(sourceMeta.size)}
                  </span>
                </div>
              )}

              {/* Output Format */}
              <div>
                <label className="text-xs text-slate-400 block mb-1.5">Output Format</label>
                <div className="grid grid-cols-3 gap-2">
                  {FORMAT_OPTIONS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setFormat(f.value)}
                      className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        format === f.value
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Target KB Range (Min – Max) */}
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Min Size (KB, optional)</label>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(0, maxKb - 1)}
                      className="input-field !min-h-[38px] text-xs font-semibold"
                      value={minKb}
                      onChange={(e) => setMinKb(Math.max(0, Number(e.target.value)))}
                      placeholder="0"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Max Size (KB)</label>
                    <input
                      type="number"
                      min={5}
                      max={5000}
                      className="input-field !min-h-[38px] text-xs font-semibold"
                      value={maxKb}
                      onChange={(e) => setMaxKb(Math.max(5, Number(e.target.value)))}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: '≤ 20 KB', min: 0, max: 20 },
                    { label: '20–50 KB', min: 20, max: 50 },
                    { label: '50–100 KB', min: 50, max: 100 },
                    { label: '80–200 KB', min: 80, max: 200 },
                    { label: '≤ 500 KB', min: 0, max: 500 },
                  ].map((r) => (
                    <button
                      key={r.label}
                      type="button"
                      onClick={() => {
                        setMinKb(r.min);
                        setMaxKb(r.max);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition ${
                        minKb === r.min && maxKb === r.max
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Size Mode */}
              <div className="space-y-2">
                <label className="text-xs text-slate-400 block">Dimensions (Pixel Size)</label>
                <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                  {([
                    { id: 'original', label: 'Original Ratio' },
                    { id: 'preset', label: 'Form Preset' },
                    { id: 'custom', label: 'Custom px' },
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSizeMode(m.id)}
                      className={`py-2 rounded-xl border font-medium cursor-pointer ${
                        sizeMode === m.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {sizeMode === 'preset' && (
                <select className="input-field text-xs" value={presetIdx} onChange={(e) => applyPreset(Number(e.target.value))}>
                  {FORM_PRESETS.map((p, idx) => (
                    <option key={p.name} value={idx}>
                      {p.name} (max {p.maxKb} KB)
                    </option>
                  ))}
                </select>
              )}

              {sizeMode !== 'original' && (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: '150×200', w: 150, h: 200 },
                      { label: '200×230', w: 200, h: 230 },
                      { label: '350×350', w: 350, h: 350 },
                      { label: '630×810', w: 630, h: 810 },
                      { label: '140×60 (Sign)', w: 140, h: 60 },
                    ].map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => {
                          setSizeMode('custom');
                          setWidth(q.w);
                          setHeight(q.h);
                        }}
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                          width === q.w && height === q.h
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
                        }`}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Width (px)</label>
                      <input type="number" className="input-field" value={width} onChange={(e) => setWidth(Math.max(20, Number(e.target.value)))} />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Height (px)</label>
                      <input type="number" className="input-field" value={height} onChange={(e) => setHeight(Math.max(20, Number(e.target.value)))} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      onClick={() => setFitMode('cover')}
                      className={`py-2 rounded-xl border cursor-pointer ${fitMode === 'cover' ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-700 text-slate-300'}`}
                    >
                      Fill / Crop
                    </button>
                    <button
                      onClick={() => setFitMode('contain')}
                      className={`py-2 rounded-xl border cursor-pointer ${fitMode === 'contain' ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-700 text-slate-300'}`}
                    >
                      Fit White Bg
                    </button>
                  </div>
                </>
              )}

              <div>
                <label className="text-xs text-slate-400 block mb-1">File Naam / Customer (Optional)</label>
                <input className="input-field text-sm" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="e.g. Amit-Photo" />
              </div>

              <div className="space-y-2 text-xs pt-1 border-t border-slate-800/80">
                <label className="block">
                  <div className="flex justify-between text-slate-400 mb-0.5">
                    <span>Brightness</span><span>{brightness}%</span>
                  </div>
                  <input type="range" min={70} max={150} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full accent-cyan-400" />
                </label>
                <label className="block">
                  <div className="flex justify-between text-slate-400 mb-0.5">
                    <span>Contrast</span><span>{contrast}%</span>
                  </div>
                  <input type="range" min={70} max={180} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full accent-cyan-400" />
                </label>

                <div className="pt-2 border-t border-slate-800/70 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-slate-200 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={dehaze}
                        onChange={(e) => setDehaze(e.target.checked)}
                        className="accent-cyan-400 w-4 h-4"
                      />
                      De-Haze (Dhundhlapan Hatayein)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setDehaze(true);
                        setSharpness(45);
                        setContrast(112);
                        setBrightness(103);
                        showToast('Anti-Blur & De-Haze preset apply ho gaya!');
                      }}
                      className="text-[11px] font-semibold text-cyan-300 hover:underline cursor-pointer"
                    >
                      Auto Face Crisp
                    </button>
                  </div>
                  <label className="block">
                    <div className="flex justify-between text-slate-400 mb-0.5">
                      <span>Anti-Blur / Sharpness</span>
                      <span className="text-cyan-300">{sharpness}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={sharpness}
                      onChange={(e) => setSharpness(Number(e.target.value))}
                      className="w-full accent-cyan-400"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="xl:col-span-7">
            <div className="glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-white font-display">Result Preview</h3>
                  <p className="text-xs text-slate-400">
                    Format: <strong className="text-cyan-300">{extensionForFormat(format).toUpperCase()}</strong> · Target:{' '}
                    <strong>≤ {maxKb} KB</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {sourceUrl && (
                    <button
                      onClick={() => setCropOpenFor('convert')}
                      className="btn-secondary text-sm"
                    >
                      <Crop className="w-4 h-4 text-cyan-300" /> Crop / Rotate
                    </button>
                  )}
                  {sourceUrl && originalUrl && sourceUrl !== originalUrl && (
                    <button
                      onClick={async () => {
                        setSourceUrl(originalUrl);
                        const img = await loadImage(originalUrl);
                        setSourceMeta((m) => (m ? { ...m, width: img.naturalWidth, height: img.naturalHeight } : m));
                        showToast('Original image wapas aa gayi', 'info');
                      }}
                      className="btn-secondary !px-3 text-xs text-slate-300"
                      title="Reset Crop"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button onClick={handleSaveVault} disabled={!output} className="btn-secondary text-sm">
                    Save Vault
                  </button>
                  <button onClick={handleDownload} disabled={!output} className="btn-primary text-sm">
                    <Download className="w-4 h-4" /> Download {extensionForFormat(format).toUpperCase()}
                  </button>
                </div>
              </div>

              {output && (
                <div
                  className={`flex items-center gap-2 px-4 py-3 rounded-xl border text-sm ${
                    withinRange
                      ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-100'
                      : 'bg-amber-500/12 border-amber-500/35 text-amber-100'
                  }`}
                >
                  {withinRange ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
                  )}
                  <span>
                    {sourceMeta && <span className="opacity-75">{formatBytes(sourceMeta.size)} → </span>}
                    <strong>{formatBytes(output.sizeBytes)}</strong> · {output.outWidth}×{output.outHeight} px ·{' '}
                    {format === 'image/png' ? 'Lossless PNG' : `Quality ${output.quality}%`} ·{' '}
                    {!output.withinLimit
                      ? 'Max KB se bada hai — JPG/WEBP chunein ya max KB badhayein.'
                      : output.sizeBytes < minKb * 1024
                        ? `Min limit ${minKb} KB hai.`
                        : 'Ready! Bilkul sahi size hai.'}
                  </span>
                </div>
              )}

              <div className="bg-slate-950/75 rounded-2xl p-8 flex items-center justify-center min-h-[360px] border border-slate-800/80">
                {output ? (
                  <img
                    src={output.dataUrl}
                    alt="Converted Output"
                    className="paper-preview mx-auto rounded border border-slate-500 max-h-[380px] max-w-full object-contain"
                  />
                ) : (
                  <div className="text-center space-y-3">
                    <ImageIcon className="w-12 h-12 text-slate-600 mx-auto" />
                    <p className="text-sm text-slate-400">
                      Koi bhi image (PNG, JPG, WebP) upload ya drag & drop karein — manchahe <strong>KB</strong> aur <strong>format</strong> mein download karein.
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
      ) : (
        /* ---------- TAB 2: SIGNATURE EXTRACTOR ---------- */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-5 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setSigDragActive(true);
              }}
              onDragLeave={() => setSigDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setSigDragActive(false);
                void handleSigFile(e.dataTransfer.files?.[0]);
              }}
              className={`glass-panel rounded-2xl p-4 space-y-4 transition ${sigDragActive ? 'dropzone-active' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-white font-display flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-cyan-300" />
                  Signature Extractor
                </h3>
                <input ref={sigFileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void handleSigFile(e.target.files?.[0])} />
                <button onClick={() => sigFileRef.current?.click()} className="btn-primary !min-h-[38px] text-xs">
                  <Upload className="w-4 h-4" /> {sigSourceUrl ? 'Change' : 'Upload Photo'}
                </button>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                Safed/peele/shadow wale kagaz par kiye signature ki photo upload karein — panel background hata kar bilkul saaf digital signature bana dega.
              </p>

              {/* Ink Color */}
              <div>
                <label className="text-xs text-slate-400 block mb-1.5">Pen / Ink Rang</label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {([
                    { id: 'black', label: 'Pure Black' },
                    { id: 'blue', label: 'Blue Pen' },
                    { id: 'original', label: 'Original' },
                  ] as const).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSigInkColor(c.id)}
                      className={`py-2 rounded-xl border font-semibold cursor-pointer ${
                        sigInkColor === c.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Threshold & Darkness */}
              <div className="space-y-2.5 text-xs">
                <label className="block">
                  <div className="flex justify-between text-slate-400 mb-0.5">
                    <span>Paper Shadow Hatana (Sensitivity)</span>
                    <span className="text-cyan-300">{sigThreshold}%</span>
                  </div>
                  <input type="range" min={10} max={95} value={sigThreshold} onChange={(e) => setSigThreshold(Number(e.target.value))} className="w-full accent-cyan-400" />
                </label>
                <label className="block">
                  <div className="flex justify-between text-slate-400 mb-0.5">
                    <span>Signature Darkness</span>
                    <span className="text-cyan-300">{sigDarkness}%</span>
                  </div>
                  <input type="range" min={20} max={100} value={sigDarkness} onChange={(e) => setSigDarkness(Number(e.target.value))} className="w-full accent-cyan-400" />
                </label>
              </div>

              {/* Checkboxes */}
              <div className="flex flex-wrap gap-4 text-xs text-slate-200">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sigTransparent && sigOutFormat !== 'image/jpeg'}
                    disabled={sigOutFormat === 'image/jpeg'}
                    onChange={(e) => setSigTransparent(e.target.checked)}
                    className="accent-cyan-400 w-4 h-4"
                  />
                  Transparent Bg (PDF overlay)
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sigAutoCrop}
                    onChange={(e) => setSigAutoCrop(e.target.checked)}
                    className="accent-cyan-400 w-4 h-4"
                  />
                  Auto-Crop extra paper
                </label>
              </div>

              {/* Output Format + Max KB */}
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Format</label>
                  <select
                    className="input-field !min-h-[38px] text-xs"
                    value={sigOutFormat}
                    onChange={(e) => {
                      const next = e.target.value as OutputImageFormat;
                      setSigOutFormat(next);
                      if (next === 'image/jpeg') setSigTransparent(false);
                    }}
                  >
                    <option value="image/jpeg">JPG (White Bg / Forms)</option>
                    <option value="image/png">PNG (Transparent/Crisp)</option>
                    <option value="image/webp">WEBP</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Max Size (KB)</label>
                  <input
                    type="number"
                    min={5}
                    max={1000}
                    className="input-field !min-h-[38px] text-xs"
                    value={sigMaxKb}
                    onChange={(e) => setSigMaxKb(Math.max(5, Number(e.target.value)))}
                  />
                </div>
              </div>

              {/* Exact Signature Dimensions (for govt portals like 140×60) */}
              <div className="space-y-2 pt-2 border-t border-slate-800/80">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-slate-400">Output Dimensions</label>
                  <div className="flex gap-1 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setSigSizeMode('auto')}
                      className={`px-2 py-0.5 rounded border cursor-pointer ${sigSizeMode === 'auto' ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-700 text-slate-400'}`}
                    >
                      Auto
                    </button>
                    <button
                      type="button"
                      onClick={() => setSigSizeMode('exact')}
                      className={`px-2 py-0.5 rounded border cursor-pointer ${sigSizeMode === 'exact' ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-700 text-slate-400'}`}
                    >
                      Exact px
                    </button>
                  </div>
                </div>

                {sigSizeMode === 'exact' && (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: '140×60 (Govt)', w: 140, h: 60 },
                        { label: '280×120 (SSC)', w: 280, h: 120 },
                        { label: '350×150 (UPSC)', w: 350, h: 150 },
                        { label: '400×200 (PAN)', w: 400, h: 200 },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => {
                            setSigWidth(p.w);
                            setSigHeight(p.h);
                          }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                            sigWidth === p.w && sigHeight === p.h
                              ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                              : 'bg-slate-900 border-slate-700 text-slate-300'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">Width (px)</label>
                        <input
                          type="number"
                          min={20}
                          className="input-field !min-h-[36px] text-xs"
                          value={sigWidth}
                          onChange={(e) => setSigWidth(Math.max(20, Number(e.target.value)))}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">Height (px)</label>
                        <input
                          type="number"
                          min={20}
                          className="input-field !min-h-[36px] text-xs"
                          value={sigHeight}
                          onChange={(e) => setSigHeight(Math.max(20, Number(e.target.value)))}
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="xl:col-span-7">
            <div className="glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-white font-display">Clean Signature Preview</h3>
                  <p className="text-xs text-slate-400">
                    {sigBusy
                      ? 'Signature saaf ho raha hai...'
                      : sigOutput
                        ? `${sigOutput.width}×${sigOutput.height} px · ${formatBytes(sigOutput.sizeBytes)} · ${extensionForFormat(sigOutFormat).toUpperCase()}`
                        : 'Signature wali photo upload karein'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {sigSourceUrl && (
                    <button
                      onClick={() => setCropOpenFor('signature')}
                      className="btn-secondary text-sm"
                    >
                      <Crop className="w-4 h-4 text-cyan-300" /> Crop Sign
                    </button>
                  )}
                  {sigSourceUrl && sigOriginalUrl && sigSourceUrl !== sigOriginalUrl && (
                    <button
                      onClick={() => {
                        setSigSourceUrl(sigOriginalUrl);
                        showToast('Original photo wapas aa gayi', 'info');
                      }}
                      className="btn-secondary !px-3 text-xs text-slate-300"
                      title="Reset Crop"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button onClick={handleSigSaveVault} disabled={!sigOutput} className="btn-secondary text-sm">
                    Save Vault
                  </button>
                  <button onClick={handleSigDownload} disabled={!sigOutput} className="btn-primary text-sm">
                    <Download className="w-4 h-4" /> Download {extensionForFormat(sigOutFormat).toUpperCase()}
                  </button>
                </div>
              </div>

              {sigOutput && sigOutput.inkFound && (
                <div
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs ${
                    sigOutput.withinLimit
                      ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-100'
                      : 'bg-amber-500/12 border-amber-500/35 text-amber-100'
                  }`}
                >
                  {sigOutput.withinLimit ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>
                    Exact <strong>{sigOutput.width}×{sigOutput.height} px</strong> ·{' '}
                    <strong>{formatBytes(sigOutput.sizeBytes)}</strong> ({sigOutput.sizeBytes.toLocaleString('en-IN')} bytes) ·{' '}
                    {sigOutput.withinLimit
                      ? `Strictly < ${sigMaxKb} KB — Govt portal ready!`
                      : `${sigMaxKb} KB se zyada hai — JPG format chunein ya max KB badhayein.`}
                  </span>
                </div>
              )}

              {sigOutput && !sigOutput.inkFound && (
                <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/35 text-xs text-amber-100">
                  Signature halka lag raha hai — <strong>Paper Shadow Hatana (Sensitivity)</strong> slider thoda badhayein.
                </div>
              )}

              {sigSourceUrl && sigOutput ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Original Photo</div>
                    <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800 h-56 flex items-center justify-center p-2">
                      <img src={sigSourceUrl} alt="Original Signature" className="max-h-full max-w-full object-contain rounded" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[11px] uppercase tracking-wider text-cyan-300 font-semibold">
                      Extracted Signature {sigTransparent && sigOutFormat !== 'image/jpeg' ? '(Transparent)' : '(White Bg)'}
                    </div>
                    <div
                      className="rounded-xl overflow-hidden border border-cyan-500/40 h-56 flex items-center justify-center p-3"
                      style={sigTransparent && sigOutFormat !== 'image/jpeg' ? checkerboardStyle : { backgroundColor: '#ffffff' }}
                    >
                      <img src={sigOutput.dataUrl} alt="Extracted Signature" className="max-h-full max-w-full object-contain" />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-950/75 rounded-2xl p-10 flex flex-col items-center justify-center min-h-[320px] border border-slate-800/80 text-center space-y-3">
                  <PenTool className="w-12 h-12 text-slate-600" />
                  <p className="text-sm text-slate-400 max-w-md">
                    Kagaz par kiye signature ki photo upload ya drag & drop karein — background hatakar <strong>Pure Black / Blue Pen</strong> clean signature turant taiyaar!
                  </p>
                  <button onClick={() => sigFileRef.current?.click()} className="btn-primary text-sm">
                    <Upload className="w-4 h-4" /> Signature Photo Chunein
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Crop Modal (Works for both Image Converter & Signature Extractor) */}
      <Modal
        open={Boolean(cropOpenFor)}
        onClose={() => setCropOpenFor(null)}
        title={cropOpenFor === 'signature' ? 'Signature Crop Karein' : 'Image Crop & Rotate Karein'}
        subtitle="Box drag karein ya corners khinch kar exact area chunein"
        size="lg"
      >
        {cropOpenFor === 'convert' && originalUrl && (
          <ImageCropper
            src={originalUrl}
            defaultRatio="free"
            onCancel={() => setCropOpenFor(null)}
            onApply={(croppedUrl, w, h) => {
              setSourceUrl(croppedUrl);
              setSourceMeta((m) => (m ? { ...m, width: w, height: h } : m));
              setCropOpenFor(null);
              showToast(`Crop ho gaya (${w}×${h} px)!`);
            }}
          />
        )}
        {cropOpenFor === 'signature' && sigOriginalUrl && (
          <ImageCropper
            src={sigOriginalUrl}
            defaultRatio="sign"
            onCancel={() => setCropOpenFor(null)}
            onApply={(croppedUrl, w, h) => {
              setSigSourceUrl(croppedUrl);
              setCropOpenFor(null);
              showToast(`Signature crop ho gaya (${w}×${h} px)!`);
            }}
          />
        )}
      </Modal>
    </div>
  );
}
