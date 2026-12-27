import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Printer,
  Download,
  Plus,
  Trash2,
  Ruler,
  Info,
  ListPlus,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { PAPER_SIZES, PHOTO_PRESETS } from '../data/templates';
import { addToPrintQueue, createRecord } from '../db/database';
import {
  buildPhotoSheetDataUrl,
  loadImage,
  renderCroppedPhotoDataUrl,
  type SheetPhotoItem,
} from '../utils/image';
import { singleSheetToPdf } from '../utils/pdf';
import { computeScaleCorrection, DEFAULT_CALIBRATION, loadCalibration, saveCalibration } from '../utils/calibration';
import { downloadBlob, downloadDataUrl, mmToPx, readFileAsDataUrl, uid } from '../utils/format';
import { useToast } from '../components/Toast';
import type { PrintCalibration } from '../types';

interface MixedEntry {
  id: string;
  label: string;
  dataUrl: string;
  widthMm: number;
  heightMm: number;
  copies: number;
}

const QUICK_COPIES = [3, 4, 5, 6, 7, 8, 12, 16, 20, 30];

export function PhotoStudio() {
  const { showToast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<'single' | 'mixed' | 'calibration'>('single');
  const [customerName, setCustomerName] = useState('');
  const [presetId, setPresetId] = useState('passport-in');
  const [customW, setCustomW] = useState(35);
  const [customH, setCustomH] = useState(45);
  const [paperSize, setPaperSize] = useState<'4x6' | 'A4'>('4x6');
  const [copies, setCopies] = useState(6);
  const [gapMm, setGapMm] = useState(3);
  const [cutMarks, setCutMarks] = useState(true);
  const [bgColor, setBgColor] = useState('#ffffff');

  // Source photo & crop
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);

  // Generated outputs
  const [croppedPreview, setCroppedPreview] = useState<string | null>(null);
  const [sheetPreview, setSheetPreview] = useState<string | null>(null);
  const [placedInfo, setPlacedInfo] = useState<{ placed: number; requested: number }>({ placed: 0, requested: 0 });
  const [busy, setBusy] = useState(false);

  // Mixed sheet items
  const [mixedItems, setMixedItems] = useState<MixedEntry[]>([]);

  // Print calibration
  const [calibration, setCalibration] = useState<PrintCalibration>(() => loadCalibration());
  const [measuredW, setMeasuredW] = useState('100');
  const [measuredH, setMeasuredH] = useState('50');
  const [printMode, setPrintMode] = useState<'sheet' | 'calibration'>('sheet');

  const activePreset = PHOTO_PRESETS.find((p) => p.id === presetId) ?? PHOTO_PRESETS[0];
  const photoW = presetId === 'custom' ? Math.max(10, Math.min(200, customW)) : activePreset.widthMm;
  const photoH = presetId === 'custom' ? Math.max(10, Math.min(250, customH)) : activePreset.heightMm;
  const paper = PAPER_SIZES[paperSize];

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const url = await readFileAsDataUrl(file);
      const img = await loadImage(url);
      setSourceUrl(url);
      setSourceImg(img);
      setZoom(1);
      setPanX(0);
      setPanY(0);
      showToast('Photo load ho gayi! Zoom/position adjust karein.');
    } catch {
      showToast('Photo load nahi hui', 'error');
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  // Re-render single cropped photo when crop controls change
  useEffect(() => {
    if (!sourceImg) {
      setCroppedPreview(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const outW = Math.min(1200, mmToPx(photoW, 300));
      const outH = Math.min(1600, mmToPx(photoH, 300));
      const url = await renderCroppedPhotoDataUrl(sourceImg, {
        outputWidth: outW,
        outputHeight: outH,
        zoom,
        panX,
        panY,
        bgColor,
        borderWidth: 2,
      });
      if (!cancelled) setCroppedPreview(url);
    })();
    return () => {
      cancelled = true;
    };
  }, [sourceImg, photoW, photoH, zoom, panX, panY, bgColor]);

  // Re-render full print sheet
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      let items: SheetPhotoItem[] = [];
      if (tab === 'single' && croppedPreview) {
        items = [{ dataUrl: croppedPreview, widthMm: photoW, heightMm: photoH, copies }];
      } else if (tab === 'mixed' && mixedItems.length > 0) {
        items = mixedItems.map((m) => ({
          dataUrl: m.dataUrl,
          widthMm: m.widthMm,
          heightMm: m.heightMm,
          copies: m.copies,
        }));
      }
      if (items.length === 0) {
        setSheetPreview(null);
        setPlacedInfo({ placed: 0, requested: 0 });
        return;
      }
      const res = await buildPhotoSheetDataUrl({
        paperWidthMm: paper.widthMm,
        paperHeightMm: paper.heightMm,
        items,
        gapMm,
        marginMm: paperSize === '4x6' ? 3 : 6,
        cutMarks,
        dpi: 240,
        scaleX: calibration.scaleX,
        scaleY: calibration.scaleY,
        offsetXMm: calibration.offsetXMm,
        offsetYMm: calibration.offsetYMm,
      });
      if (!cancelled) {
        setSheetPreview(res.dataUrl);
        setPlacedInfo({ placed: res.placedCount, requested: res.totalRequested });
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [tab, croppedPreview, mixedItems, photoW, photoH, copies, paper.widthMm, paper.heightMm, paperSize, gapMm, cutMarks, calibration]);

  const addCurrentToMixed = () => {
    if (!croppedPreview) {
      showToast('Pehle photo upload karein', 'error');
      return;
    }
    setMixedItems((prev) => [
      ...prev,
      {
        id: uid('mix'),
        label: customerName.trim() || `Person ${prev.length + 1}`,
        dataUrl: croppedPreview,
        widthMm: photoW,
        heightMm: photoH,
        copies: Math.min(20, copies),
      },
    ]);
    showToast('Photo mixed sheet mein jud gayi! Ab doosri photo chunein.');
  };

  const logRecord = async (status: 'Taiyaar' | 'Printed') => {
    const taskLabel =
      tab === 'mixed'
        ? `Mixed Photo Sheet (${placedInfo.placed} photos, ${paperSize})`
        : `${activePreset.name} (${placedInfo.placed} copies, ${paperSize})`;
    const rec = await createRecord({
      name: customerName.trim() || 'Walk-in',
      task: taskLabel,
      copies: placedInfo.placed || copies,
      source: 'Panel',
      status,
      note: `${photoW}×${photoH} mm`,
      activityKind: 'photo',
      activityPage: 'photo-studio',
    });
    return rec;
  };

  const handleDownloadPassportUpload = async () => {
    if (!sourceImg) return;
    const url = await renderCroppedPhotoDataUrl(sourceImg, {
      outputWidth: 630,
      outputHeight: 810,
      zoom,
      panX,
      panY,
      bgColor,
      borderWidth: 0,
      mimeType: 'image/jpeg',
      quality: 0.92,
    });
    downloadDataUrl(url, `${customerName.trim() || 'passport'}-630x810.jpg`);
    await createRecord({
      name: customerName.trim() || 'Walk-in',
      task: 'Indian Passport Upload (630×810 px)',
      copies: 1,
      source: 'Panel',
      status: 'Taiyaar',
      activityKind: 'photo',
      activityPage: 'photo-studio',
    });
    showToast('630×810 px Indian Passport upload file download ho gayi!');
  };

  const handlePrint = async () => {
    if (!sheetPreview) return;
    setBusy(true);
    try {
      setPrintMode('sheet');
      await logRecord('Printed');
      showToast('Record Register mein entry save ho gayi. Print window khul rahi hai...');
      setTimeout(() => window.print(), 180);
    } finally {
      setBusy(false);
    }
  };

  const handleQueue = async () => {
    if (!sheetPreview) return;
    const rec = await logRecord('Taiyaar');
    await addToPrintQueue({
      title: `${customerName.trim() || 'Photo'} Sheet (${paperSize})`,
      paperSize,
      copies: 1,
      dataUrl: sheetPreview,
      mimeType: 'image/jpeg',
      recordId: rec.id,
    });
    showToast(`Print Queue mein add ho gaya (${rec.jobNumber})`);
  };

  const handleDownloadPdf = async () => {
    if (!sheetPreview) return;
    setBusy(true);
    try {
      const pdfBytes = await singleSheetToPdf(sheetPreview, paper.widthMm, paper.heightMm, 'image/jpeg');
      downloadBlob(
        new Blob([pdfBytes as BlobPart], { type: 'application/pdf' }),
        `photo-sheet-${paperSize}-${Date.now()}.pdf`,
      );
      await logRecord('Taiyaar');
      showToast('Print-ready PDF download ho gayi aur record save hua!');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadJpg = async () => {
    if (!sheetPreview) return;
    downloadDataUrl(sheetPreview, `photo-sheet-${paperSize}-${Date.now()}.jpg`);
    await logRecord('Taiyaar');
    showToast('Sheet JPG download ho gayi!');
  };

  const handleApplyCalibration = () => {
    const sx = computeScaleCorrection(100, Number(measuredW));
    const sy = computeScaleCorrection(50, Number(measuredH));
    const next: PrintCalibration = {
      ...calibration,
      scaleX: sx,
      scaleY: sy,
      updatedAt: new Date().toISOString(),
    };
    setCalibration(next);
    saveCalibration(next);
    showToast(`Calibration saved! Scale X: ${sx}, Y: ${sy}`);
  };

  const resetCalibration = () => {
    setCalibration(DEFAULT_CALIBRATION);
    saveCalibration(DEFAULT_CALIBRATION);
    setMeasuredW('100');
    setMeasuredH('50');
    showToast('Calibration reset ho gaya (1.00×)', 'info');
  };

  const aspectRatioStyle = useMemo(() => ({ aspectRatio: `${photoW} / ${photoH}` }), [photoW, photoH]);

  return (
    <div className="space-y-5">
      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 no-print">
        <button
          onClick={() => setTab('single')}
          className={tab === 'single' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}
        >
          <Camera className="w-4 h-4" /> Passport & Photo Sheet
        </button>
        <button
          onClick={() => setTab('mixed')}
          className={tab === 'mixed' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}
        >
          <ListPlus className="w-4 h-4" /> Mixed Sheet ({mixedItems.length})
        </button>
        <button
          onClick={() => setTab('calibration')}
          className={tab === 'calibration' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}
        >
          <Ruler className="w-4 h-4" /> Print Calibration
        </button>
      </div>

      {/* Indian Passport Rules Note */}
      {tab !== 'calibration' && (
        <div className="glass-panel rounded-2xl p-3.5 border border-cyan-500/25 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 no-print">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
            <span>
              <strong className="text-white">Indian Passport Niyam:</strong> Safed background, rangeen photo, chehra 80–85%, aankhein khuli,
              upload size <strong>630×810 px</strong>. Photo ko software se badalna mana hai.
            </span>
          </div>
          <a
            href="https://eoiyerevan.gov.in/pdf/Guidelines%20for%20ICAO%20Compliant%20Photographs%20for%20Passport%20Applications.pdf"
            target="_blank"
            rel="noreferrer"
            className="text-cyan-300 hover:underline inline-flex items-center gap-1 font-medium"
          >
            Official Guideline <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}

      {tab === 'calibration' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 no-print">
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <h3 className="font-bold text-white font-display text-lg">Print Calibration (Scale Check)</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Kabhi-kabhi printer 35×45 mm ki photo ko 33 ya 36 mm print kar deta hai. Neeche diya test box{' '}
              <strong>100% / Actual size</strong> par print karein, scale se asli mm naapein, aur yahan likh dein.
            </p>
            <button
              onClick={() => {
                setPrintMode('calibration');
                setTimeout(() => window.print(), 150);
              }}
              className="btn-primary"
            >
              <Printer className="w-4 h-4" /> Print Test Page (100×50 mm Box)
            </button>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Naapi hui Chaudai (Width mm, ideal 100)</label>
                <input type="number" step="0.5" className="input-field" value={measuredW} onChange={(e) => setMeasuredW(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Naapi hui Unchai (Height mm, ideal 50)</label>
                <input type="number" step="0.5" className="input-field" value={measuredH} onChange={(e) => setMeasuredH(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Left/Right Offset (mm)</label>
                <input
                  type="number"
                  step="0.5"
                  className="input-field"
                  value={calibration.offsetXMm}
                  onChange={(e) => setCalibration((c) => ({ ...c, offsetXMm: Number(e.target.value) || 0 }))}
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Top/Bottom Offset (mm)</label>
                <input
                  type="number"
                  step="0.5"
                  className="input-field"
                  value={calibration.offsetYMm}
                  onChange={(e) => setCalibration((c) => ({ ...c, offsetYMm: Number(e.target.value) || 0 }))}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button onClick={handleApplyCalibration} className="btn-primary text-sm">
                Save Correction
              </button>
              <button onClick={resetCalibration} className="btn-secondary text-sm">
                <RefreshCw className="w-4 h-4" /> Reset (1.00×)
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-xs text-slate-300">
              Current Correction → Scale X: <strong className="text-cyan-300">{calibration.scaleX}×</strong> · Scale Y:{' '}
              <strong className="text-cyan-300">{calibration.scaleY}×</strong>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 flex items-center justify-center">
            <div className="paper-preview p-6 rounded-lg text-center space-y-3 w-full max-w-md">
              <div className="text-xs font-bold text-slate-700 uppercase">Test Print Preview</div>
              <div className="mx-auto border-2 border-black bg-cyan-50 flex flex-col items-center justify-center" style={{ width: '220px', height: '110px' }}>
                <div className="text-sm font-bold text-black">100 mm × 50 mm</div>
                <div className="text-[10px] text-slate-600">Scale se bahar-se-bahar naapein</div>
              </div>
              <p className="text-[11px] text-slate-600">Print dialog mein &quot;Fit to page&quot; band rakhein.</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 no-print">
          {/* Controls Column */}
          <div className="xl:col-span-5 space-y-4">
            <div className="glass-panel rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-white font-display">1. Photo & Settings</h3>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                />
                <button onClick={() => fileRef.current?.click()} className="btn-primary !min-h-[38px] text-xs">
                  <Upload className="w-4 h-4" /> {sourceUrl ? 'Change Photo' : 'Upload Photo'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Customer Naam (Record ke liye)</label>
                  <input
                    className="input-field"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Ramesh"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Photo Size Preset</label>
                  <select className="input-field" value={presetId} onChange={(e) => setPresetId(e.target.value)}>
                    {PHOTO_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {presetId === 'custom' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Chaudai (Width mm)</label>
                    <input type="number" className="input-field" value={customW} onChange={(e) => setCustomW(Number(e.target.value))} />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Unchai (Height mm)</label>
                    <input type="number" className="input-field" value={customH} onChange={(e) => setCustomH(Number(e.target.value))} />
                  </div>
                </div>
              )}

              {/* Cropper preview */}
              {sourceUrl && (
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-center">
                    <div
                      className="w-44 max-h-56 overflow-hidden rounded-lg border-2 border-cyan-400/70 bg-white relative"
                      style={aspectRatioStyle}
                    >
                      {croppedPreview && (
                        <img src={croppedPreview} alt="Cropped" className="w-full h-full object-cover" />
                      )}
                      {/* Face guide overlay */}
                      {presetId === 'passport-in' && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <div className="w-[62%] h-[72%] border border-dashed border-cyan-500/70 rounded-full -mt-2" />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="space-y-2 text-xs">
                    <label className="block">
                      <div className="flex justify-between text-slate-400 mb-0.5">
                        <span>Zoom</span><span>{zoom.toFixed(2)}×</span>
                      </div>
                      <input type="range" min={0.8} max={3} step={0.02} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-cyan-400" />
                    </label>
                    <label className="block">
                      <div className="flex justify-between text-slate-400 mb-0.5">
                        <span>Left / Right</span><span>{panX}</span>
                      </div>
                      <input type="range" min={-100} max={100} step={1} value={panX} onChange={(e) => setPanX(Number(e.target.value))} className="w-full accent-cyan-400" />
                    </label>
                    <label className="block">
                      <div className="flex justify-between text-slate-400 mb-0.5">
                        <span>Up / Down</span><span>{panY}</span>
                      </div>
                      <input type="range" min={-100} max={100} step={1} value={panY} onChange={(e) => setPanY(Number(e.target.value))} className="w-full accent-cyan-400" />
                    </label>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-slate-400">Canvas Bg</span>
                      <div className="flex gap-1.5">
                        {['#ffffff', '#e0f2fe', '#f1f5f9'].map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() => setBgColor(col)}
                            className={`w-6 h-6 rounded-full border-2 cursor-pointer ${bgColor === col ? 'border-cyan-400' : 'border-slate-600'}`}
                            style={{ background: col }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Copies & Sheet Options */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Paper Size</label>
                    <select className="input-field" value={paperSize} onChange={(e) => setPaperSize(e.target.value as '4x6' | 'A4')}>
                      <option value="4x6">4×6 Glossy Photo</option>
                      <option value="A4">A4 Sheet</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Copies (3–30)</label>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      className="input-field"
                      value={copies}
                      onChange={(e) => setCopies(Math.max(1, Math.min(40, Number(e.target.value))))}
                    />
                  </div>
                </div>

                <div>
                  <span className="text-[11px] text-slate-400 block mb-1.5">Quick Copies:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_COPIES.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setCopies(n)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                          copies === n
                            ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 text-xs text-slate-300">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={cutMarks} onChange={(e) => setCutMarks(e.target.checked)} className="accent-cyan-400 w-4 h-4" />
                    Cut border line dikhayein
                  </label>
                  <label className="flex items-center gap-2">
                    Gap (mm)
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={gapMm}
                      onChange={(e) => setGapMm(Math.max(0, Number(e.target.value)))}
                      className="w-16 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-center"
                    />
                  </label>
                </div>

                {tab === 'mixed' && (
                  <button onClick={addCurrentToMixed} className="btn-secondary w-full text-sm">
                    <Plus className="w-4 h-4 text-cyan-300" /> Is Photo ko Mixed Sheet mein Jodein
                  </button>
                )}
              </div>
            </div>

            {tab === 'mixed' && mixedItems.length > 0 && (
              <div className="glass-panel rounded-2xl p-4 space-y-2">
                <h4 className="font-semibold text-white text-sm">Mixed Sheet List</h4>
                {mixedItems.map((m) => (
                  <div key={m.id} className="flex items-center gap-3 p-2 rounded-xl bg-slate-900/70 border border-slate-800">
                    <img src={m.dataUrl} alt={m.label} className="w-10 h-12 object-cover rounded border border-slate-700" />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-white truncate">{m.label}</div>
                      <div className="text-[10px] text-slate-400">{m.widthMm}×{m.heightMm} mm</div>
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={m.copies}
                      onChange={(e) =>
                        setMixedItems((prev) =>
                          prev.map((it) => (it.id === m.id ? { ...it, copies: Math.max(1, Number(e.target.value)) } : it)),
                        )
                      }
                      className="w-14 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-center"
                    />
                    <button
                      onClick={() => setMixedItems((prev) => prev.filter((it) => it.id !== m.id))}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sheet Preview & Actions */}
          <div className="xl:col-span-7 space-y-4">
            <div className="glass-panel rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-white font-display">2. Print Sheet Preview</h3>
                  <p className="text-xs text-slate-400">
                    {paper.name} ·{' '}
                    {placedInfo.requested > 0 ? (
                      <>
                        Placed <strong className="text-cyan-300">{placedInfo.placed}</strong> / {placedInfo.requested} photos
                        {placedInfo.placed < placedInfo.requested && (
                          <span className="text-amber-300 ml-1">(A4 chunein ya copies kam karein)</span>
                        )}
                      </>
                    ) : (
                      'Photo upload karein'
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {sourceImg && tab === 'single' && (
                    <button onClick={handleDownloadPassportUpload} className="btn-secondary !min-h-[38px] text-xs text-cyan-200" title="Indian Passport Online Upload 630×810 px">
                      630×810
                    </button>
                  )}
                  <button onClick={handleQueue} disabled={!sheetPreview || busy} className="btn-secondary !min-h-[38px] text-xs">
                    Queue
                  </button>
                  <button onClick={handleDownloadJpg} disabled={!sheetPreview || busy} className="btn-secondary !min-h-[38px] text-xs">
                    <Download className="w-3.5 h-3.5" /> JPG
                  </button>
                  <button onClick={handleDownloadPdf} disabled={!sheetPreview || busy} className="btn-secondary !min-h-[38px] text-xs">
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                  <button onClick={handlePrint} disabled={!sheetPreview || busy} className="btn-primary !min-h-[38px] text-xs">
                    <Printer className="w-4 h-4" /> Print Now
                  </button>
                </div>
              </div>

              <div className="bg-slate-950/75 rounded-2xl p-4 sm:p-6 flex items-center justify-center min-h-[420px] border border-slate-800/80">
                {sheetPreview ? (
                  <img
                    src={sheetPreview}
                    alt="Print Sheet Preview"
                    className="paper-preview max-h-[60vh] w-auto object-contain rounded"
                  />
                ) : (
                  <div className="text-center space-y-3">
                    <Camera className="w-12 h-12 text-slate-600 mx-auto" />
                    <p className="text-sm text-slate-400">
                      {tab === 'mixed'
                        ? 'Left side se photo upload karke "Mixed Sheet mein Jodein" dabayein.'
                        : 'Passport ya 4×6 photo banane ke liye upar se photo upload karein.'}
                    </p>
                    <button onClick={() => fileRef.current?.click()} className="btn-primary text-sm">
                      <Upload className="w-4 h-4" /> Photo Chunein
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Print Surface */}
      <div className="hidden print:block print-surface">
        {printMode === 'calibration' ? (
          <div style={{ width: '210mm', height: '297mm', padding: '20mm', background: '#fff', color: '#000' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '8mm' }}>
              Lakshya Print Hub — Print Calibration Sheet
            </h2>
            <p style={{ fontSize: '12px', marginBottom: '10mm' }}>
              Scale 100% / Actual size par print karein. Neeche ke box ko ruler se naapein (ideal: 100 mm × 50 mm).
            </p>
            <div
              style={{
                width: '100mm',
                height: '50mm',
                border: '1px solid #000',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '14px',
                fontWeight: 700,
              }}
            >
              100 mm × 50 mm
              <span style={{ fontSize: '10px', fontWeight: 400, marginTop: '4px' }}>Exact scale test box</span>
            </div>
          </div>
        ) : (
          sheetPreview && (
            <img
              src={sheetPreview}
              alt="Sheet"
              style={{
                width: `${paper.widthMm}mm`,
                height: `${paper.heightMm}mm`,
                display: 'block',
              }}
            />
          )
        )}
      </div>
    </div>
  );
}
