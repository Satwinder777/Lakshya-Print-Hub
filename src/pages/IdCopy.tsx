import { useEffect, useRef, useState } from 'react';
import { CreditCard, Upload, RotateCw, Printer, Download } from 'lucide-react';
import { addToPrintQueue, createRecord } from '../db/database';
import { loadImage } from '../utils/image';
import { singleSheetToPdf } from '../utils/pdf';
import { downloadBlob, mmToPx, readFileAsDataUrl } from '../utils/format';
import { useToast } from '../components/Toast';

const CARD_TYPES = [
  { id: 'aadhaar', name: 'Aadhaar Card (85.6×54 mm)', wMm: 85.6, hMm: 54 },
  { id: 'pan', name: 'PAN Card (85.6×54 mm)', wMm: 85.6, hMm: 54 },
  { id: 'voter', name: 'Voter ID (85.6×54 mm)', wMm: 85.6, hMm: 54 },
  { id: 'dl', name: 'Driving Licence (85.6×54 mm)', wMm: 85.6, hMm: 54 },
  { id: 'large', name: 'Badi Copy (110×70 mm)', wMm: 110, hMm: 70 },
];

export function IdCopy() {
  const { showToast } = useToast();
  const frontRef = useRef<HTMLInputElement>(null);
  const backRef = useRef<HTMLInputElement>(null);

  const [customerName, setCustomerName] = useState('');
  const [cardType, setCardType] = useState('aadhaar');
  const [frontUrl, setFrontUrl] = useState<string | null>(null);
  const [backUrl, setBackUrl] = useState<string | null>(null);
  const [frontRot, setFrontRot] = useState(0);
  const [backRot, setBackRot] = useState(0);
  const [layout, setLayout] = useState<'stack' | 'side'>('stack');
  const [grayscale, setGrayscale] = useState(false);
  const [showBorder, setShowBorder] = useState(true);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(105);
  const [showLabels, setShowLabels] = useState(false);
  const [scalePercent, setScalePercent] = useState(100);
  const [sheetUrl, setSheetUrl] = useState<string | null>(null);

  const selectedCard = CARD_TYPES.find((c) => c.id === cardType) ?? CARD_TYPES[0];

  const pickFile = async (file: File | undefined, side: 'front' | 'back') => {
    if (!file) return;
    const url = await readFileAsDataUrl(file);
    if (side === 'front') setFrontUrl(url);
    else setBackUrl(url);
  };

  useEffect(() => {
    if (!frontUrl && !backUrl) {
      setSheetUrl(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const dpi = 200;
      const a4W = mmToPx(210, dpi);
      const a4H = mmToPx(297, dpi);
      const canvas = document.createElement('canvas');
      canvas.width = a4W;
      canvas.height = a4H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, a4W, a4H);

      const cardW = mmToPx(selectedCard.wMm * (scalePercent / 100), dpi);
      const cardH = mmToPx(selectedCard.hMm * (scalePercent / 100), dpi);
      const gap = mmToPx(12, dpi);

      const drawCard = async (url: string | null, rot: number, cx: number, cy: number, sideLabel: string) => {
        if (!url) return;
        const img = await loadImage(url);
        ctx.save();
        ctx.translate(cx, cy);
        const filters = [`brightness(${brightness}%)`, `contrast(${contrast}%)`];
        if (grayscale) filters.unshift('grayscale(100%)');
        ctx.filter = filters.join(' ');
        if (rot) ctx.rotate((rot * Math.PI) / 180);
        const isTurned = rot % 180 !== 0;
        const boxW = isTurned ? cardH : cardW;
        const boxH = isTurned ? cardW : cardH;
        const scale = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();

        if (showBorder) {
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 2;
          ctx.strokeRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH);
        }
        if (showLabels) {
          ctx.fillStyle = '#334155';
          ctx.font = `bold ${Math.round(dpi * 0.12)}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(sideLabel, cx, cy - cardH / 2 - 10);
        }
      };

      if (layout === 'stack') {
        await drawCard(frontUrl, frontRot, a4W / 2, mmToPx(58, dpi), `${customerName ? `${customerName} — ` : ''}FRONT`);
        await drawCard(backUrl, backRot, a4W / 2, mmToPx(58, dpi) + cardH + gap, 'BACK');
      } else {
        await drawCard(frontUrl, frontRot, a4W / 2 - cardW / 2 - gap / 2, mmToPx(70, dpi), 'FRONT');
        await drawCard(backUrl, backRot, a4W / 2 + cardW / 2 + gap / 2, mmToPx(70, dpi), 'BACK');
      }

      if (!cancelled) setSheetUrl(canvas.toDataURL('image/jpeg', 0.94));
    })();
    return () => {
      cancelled = true;
    };
  }, [frontUrl, backUrl, frontRot, backRot, selectedCard, layout, grayscale, showBorder, brightness, contrast, showLabels, customerName, scalePercent]);

  const logEntry = async (status: 'Taiyaar' | 'Printed') => {
    return createRecord({
      name: customerName.trim() || 'Walk-in',
      task: `ID Copy - ${selectedCard.name.split(' (')[0]} (${grayscale ? 'B/W' : 'Color'})`,
      copies: 1,
      source: 'Panel',
      status,
      activityKind: 'id-copy',
      activityPage: 'id-copy',
    });
  };

  const handlePrint = async () => {
    if (!sheetUrl) return;
    await logEntry('Printed');
    showToast('Record save ho gaya! Print window khul rahi hai.');
    setTimeout(() => window.print(), 150);
  };

  const handlePdf = async () => {
    if (!sheetUrl) return;
    const bytes = await singleSheetToPdf(sheetUrl, 210, 297, 'image/jpeg');
    downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `id-copy-${cardType}-${Date.now()}.pdf`);
    await logEntry('Taiyaar');
    showToast('A4 ID Copy PDF download ho gayi!');
  };

  const handleQueue = async () => {
    if (!sheetUrl) return;
    const rec = await logEntry('Taiyaar');
    await addToPrintQueue({
      title: `ID Copy (${selectedCard.name.split(' (')[0]})`,
      paperSize: 'A4',
      copies: 1,
      dataUrl: sheetUrl,
      mimeType: 'image/jpeg',
      recordId: rec.id,
    });
    showToast(`Print Queue mein jud gaya (${rec.jobNumber})`);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <div className="xl:col-span-5 space-y-4 no-print">
        <div className="glass-panel rounded-2xl p-4 space-y-4">
          <h3 className="font-bold text-white font-display flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-violet-300" />
            Aage aur Peeche ki Photo Dalein
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-dashed border-cyan-500/35 bg-slate-950/60 p-3 text-center space-y-2">
              <input ref={frontRef} type="file" accept="image/*" className="hidden" onChange={(e) => pickFile(e.target.files?.[0], 'front')} />
              {frontUrl ? (
                <img src={frontUrl} alt="Front" className="h-24 mx-auto object-contain rounded" style={{ transform: `rotate(${frontRot}deg)` }} />
              ) : (
                <div className="h-24 flex items-center justify-center text-xs text-slate-500">Front Side</div>
              )}
              <div className="flex gap-1.5 justify-center">
                <button onClick={() => frontRef.current?.click()} className="btn-secondary !min-h-[34px] !py-1 !px-2.5 text-xs">
                  <Upload className="w-3.5 h-3.5" /> Front
                </button>
                {frontUrl && (
                  <button onClick={() => setFrontRot((r) => (r + 90) % 360)} className="btn-secondary !min-h-[34px] !py-1 !px-2 text-xs" title="Rotate">
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-dashed border-violet-500/35 bg-slate-950/60 p-3 text-center space-y-2">
              <input ref={backRef} type="file" accept="image/*" className="hidden" onChange={(e) => pickFile(e.target.files?.[0], 'back')} />
              {backUrl ? (
                <img src={backUrl} alt="Back" className="h-24 mx-auto object-contain rounded" style={{ transform: `rotate(${backRot}deg)` }} />
              ) : (
                <div className="h-24 flex items-center justify-center text-xs text-slate-500">Back Side</div>
              )}
              <div className="flex gap-1.5 justify-center">
                <button onClick={() => backRef.current?.click()} className="btn-secondary !min-h-[34px] !py-1 !px-2.5 text-xs">
                  <Upload className="w-3.5 h-3.5" /> Back
                </button>
                {backUrl && (
                  <button onClick={() => setBackRot((r) => (r + 90) % 360)} className="btn-secondary !min-h-[34px] !py-1 !px-2 text-xs" title="Rotate">
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Customer Naam</label>
              <input className="input-field" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="e.g. Suresh" />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Card Type</label>
              <select className="input-field" value={cardType} onChange={(e) => setCardType(e.target.value)}>
                {CARD_TYPES.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Layout</label>
              <select className="input-field" value={layout} onChange={(e) => setLayout(e.target.value as 'stack' | 'side')}>
                <option value="stack">Upar-Neeche (Stack)</option>
                <option value="side">Saath-Saath (Side-by-Side)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Size ({scalePercent}%)</label>
              <input type="range" min={80} max={140} value={scalePercent} onChange={(e) => setScalePercent(Number(e.target.value))} className="w-full accent-cyan-400 mt-3" />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={grayscale} onChange={(e) => setGrayscale(e.target.checked)} className="accent-cyan-400 w-4 h-4" />
              Black & White (ink bachat)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={showBorder} onChange={(e) => setShowBorder(e.target.checked)} className="accent-cyan-400 w-4 h-4" />
              Border line
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} className="accent-cyan-400 w-4 h-4" />
              Front/Back label
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs pt-1 border-t border-slate-800/80">
            <label className="block">
              <div className="flex justify-between text-slate-400 mb-0.5">
                <span>Brightness</span><span>{brightness}%</span>
              </div>
              <input type="range" min={80} max={150} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full accent-cyan-400" />
            </label>
            <label className="block">
              <div className="flex justify-between text-slate-400 mb-0.5">
                <span>Contrast</span><span>{contrast}%</span>
              </div>
              <input type="range" min={80} max={160} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full accent-cyan-400" />
            </label>
          </div>
        </div>
      </div>

      <div className="xl:col-span-7 no-print">
        <div className="glass-panel rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-white font-display">A4 Preview</h3>
              <p className="text-xs text-slate-400">Print dialog mein Scale 100% rakhein.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={handleQueue} disabled={!sheetUrl} className="btn-secondary !min-h-[38px] text-xs">Queue</button>
              <button onClick={handlePdf} disabled={!sheetUrl} className="btn-secondary !min-h-[38px] text-xs">
                <Download className="w-3.5 h-3.5" /> PDF
              </button>
              <button onClick={handlePrint} disabled={!sheetUrl} className="btn-primary !min-h-[38px] text-xs">
                <Printer className="w-4 h-4" /> Print A4
              </button>
            </div>
          </div>

          <div className="bg-slate-950/75 rounded-2xl p-5 flex items-center justify-center min-h-[420px] border border-slate-800/80">
            {sheetUrl ? (
              <img src={sheetUrl} alt="ID Copy Sheet" className="paper-preview max-h-[64vh] w-auto object-contain rounded" />
            ) : (
              <p className="text-sm text-slate-400 text-center">
                Aadhaar, PAN, Voter ID ya Licence ki front aur back photo upload karein — ek A4 page par taiyaar ho jayegi.
              </p>
            )}
          </div>
        </div>
      </div>

      {sheetUrl && (
        <div className="hidden print:block print-surface">
          <img src={sheetUrl} alt="ID Copy" style={{ width: '210mm', height: '297mm', display: 'block' }} />
        </div>
      )}
    </div>
  );
}
