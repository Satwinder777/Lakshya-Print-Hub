import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Crop, RotateCw, RotateCcw, Check, X } from 'lucide-react';
import { loadImage } from '../utils/image';

interface CropRect {
  x: number; // 0..1 normalized
  y: number;
  w: number;
  h: number;
}

const RATIOS: Array<{ id: string; label: string; value: number | null }> = [
  { id: 'free', label: 'Free', value: null },
  { id: '1:1', label: '1:1', value: 1 },
  { id: 'passport', label: 'Passport 35:45', value: 35 / 45 },
  { id: 'sign', label: 'Sign 3:1', value: 3 },
  { id: '4:3', label: '4:3', value: 4 / 3 },
  { id: '16:9', label: '16:9', value: 16 / 9 },
];

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se' | null;

interface ImageCropperProps {
  src: string;
  defaultRatio?: 'free' | '1:1' | 'passport' | 'sign' | '4:3' | '16:9';
  onApply: (croppedDataUrl: string, width: number, height: number) => void;
  onCancel: () => void;
}

export function ImageCropper({
  src,
  defaultRatio = 'free',
  onApply,
  onCancel,
}: ImageCropperProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const [rotation, setRotation] = useState(0);
  const [rotatedSrc, setRotatedSrc] = useState(src);
  const [natSize, setNatSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [ratioId, setRatioId] = useState<string>(defaultRatio);
  const [crop, setCrop] = useState<CropRect>({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
  const [busy, setBusy] = useState(false);

  const dragRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    startCrop: CropRect;
    boxW: number;
    boxH: number;
  }>({
    mode: null,
    startX: 0,
    startY: 0,
    startCrop: crop,
    boxW: 1,
    boxH: 1,
  });

  // Render rotated source whenever rotation changes
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const img = await loadImage(src);
      if (rotation % 360 === 0) {
        if (!cancelled) {
          setRotatedSrc(src);
          setNatSize({ w: img.naturalWidth, h: img.naturalHeight });
        }
        return;
      }
      const cnv = document.createElement('canvas');
      const turned = rotation % 180 !== 0;
      cnv.width = turned ? img.naturalHeight : img.naturalWidth;
      cnv.height = turned ? img.naturalWidth : img.naturalHeight;
      const ctx = cnv.getContext('2d');
      if (!ctx) return;
      ctx.translate(cnv.width / 2, cnv.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      const url = cnv.toDataURL('image/png');
      if (!cancelled) {
        setRotatedSrc(url);
        setNatSize({ w: cnv.width, h: cnv.height });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src, rotation]);

  const applyAspectRatio = (nextRatioId: string, wNat = natSize.w, hNat = natSize.h) => {
    setRatioId(nextRatioId);
    const ratio = RATIOS.find((r) => r.id === nextRatioId)?.value ?? null;
    if (!ratio) return;

    const imgAspect = wNat / Math.max(1, hNat);
    let w = 0.8;
    let h = (w * imgAspect) / ratio;
    if (h > 0.85) {
      h = 0.85;
      w = (h * ratio) / imgAspect;
    }
    w = Math.min(0.95, Math.max(0.1, w));
    h = Math.min(0.95, Math.max(0.1, h));
    setCrop({
      x: (1 - w) / 2,
      y: (1 - h) / 2,
      w,
      h,
    });
  };

  useEffect(() => {
    if (defaultRatio !== 'free' && natSize.w > 1) {
      applyAspectRatio(defaultRatio, natSize.w, natSize.h);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [natSize.w, natSize.h]);

  const startDrag = (mode: DragMode, e: ReactPointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const el = imgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
      boxW: Math.max(1, rect.width),
      boxH: Math.max(1, rect.height),
    };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const d = dragRef.current;
    if (!d.mode) return;
    const dx = (e.clientX - d.startX) / d.boxW;
    const dy = (e.clientY - d.startY) / d.boxH;
    const minSize = 0.08;
    const c = d.startCrop;
    const ratio = RATIOS.find((r) => r.id === ratioId)?.value ?? null;
    const imgAspect = natSize.w / Math.max(1, natSize.h);

    if (d.mode === 'move') {
      const nx = Math.max(0, Math.min(1 - c.w, c.x + dx));
      const ny = Math.max(0, Math.min(1 - c.h, c.y + dy));
      setCrop({ ...c, x: nx, y: ny });
      return;
    }

    let x = c.x;
    let y = c.y;
    let w = c.w;
    let h = c.h;

    if (d.mode === 'se') {
      w = Math.max(minSize, Math.min(1 - c.x, c.w + dx));
      h = Math.max(minSize, Math.min(1 - c.y, c.h + dy));
      if (ratio) {
        h = (w * imgAspect) / ratio;
        if (y + h > 1) {
          h = 1 - y;
          w = (h * ratio) / imgAspect;
        }
      }
    } else if (d.mode === 'sw') {
      const right = c.x + c.w;
      x = Math.max(0, Math.min(right - minSize, c.x + dx));
      w = right - x;
      h = Math.max(minSize, Math.min(1 - c.y, c.h + dy));
      if (ratio) {
        h = (w * imgAspect) / ratio;
        if (y + h > 1) {
          h = 1 - y;
          w = (h * ratio) / imgAspect;
          x = right - w;
        }
      }
    } else if (d.mode === 'ne') {
      const bottom = c.y + c.h;
      w = Math.max(minSize, Math.min(1 - c.x, c.w + dx));
      y = Math.max(0, Math.min(bottom - minSize, c.y + dy));
      h = bottom - y;
      if (ratio) {
        h = (w * imgAspect) / ratio;
        if (bottom - h < 0) {
          h = bottom;
          w = (h * ratio) / imgAspect;
        }
        y = bottom - h;
      }
    } else if (d.mode === 'nw') {
      const right = c.x + c.w;
      const bottom = c.y + c.h;
      x = Math.max(0, Math.min(right - minSize, c.x + dx));
      w = right - x;
      y = Math.max(0, Math.min(bottom - minSize, c.y + dy));
      h = bottom - y;
      if (ratio) {
        h = (w * imgAspect) / ratio;
        if (bottom - h < 0) {
          h = bottom;
          w = (h * ratio) / imgAspect;
          x = right - w;
        }
        y = bottom - h;
      }
    }

    setCrop({
      x: Math.max(0, Math.min(0.95, x)),
      y: Math.max(0, Math.min(0.95, y)),
      w: Math.max(minSize, Math.min(1 - x, w)),
      h: Math.max(minSize, Math.min(1 - y, h)),
    });
  };

  const endDrag = () => {
    dragRef.current.mode = null;
  };

  const handleApply = async () => {
    setBusy(true);
    try {
      const img = await loadImage(rotatedSrc);
      const sx = Math.round(crop.x * img.naturalWidth);
      const sy = Math.round(crop.y * img.naturalHeight);
      const sw = Math.max(16, Math.round(crop.w * img.naturalWidth));
      const sh = Math.max(16, Math.round(crop.h * img.naturalHeight));

      const out = document.createElement('canvas');
      out.width = sw;
      out.height = sh;
      const ctx = out.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      onApply(out.toDataURL('image/png'), sw, sh);
    } finally {
      setBusy(false);
    }
  };

  const pxW = Math.round(crop.w * natSize.w);
  const pxH = Math.round(crop.h * natSize.h);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Crop className="w-4 h-4 text-cyan-300" />
          Crop Area Set Karein
          <span className="text-xs font-mono text-cyan-300 ml-1">
            ({pxW} × {pxH} px)
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {RATIOS.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => applyAspectRatio(r.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition ${
                ratioId === r.id
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Crop Stage */}
      <div
        ref={stageRef}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="relative bg-slate-950 rounded-2xl border border-slate-800 p-4 flex items-center justify-center min-h-[340px] select-none touch-none overflow-hidden"
      >
        <div className="relative inline-block max-w-full">
          <img
            ref={imgRef}
            src={rotatedSrc}
            alt="Crop Source"
            draggable={false}
            className="block max-h-[52vh] max-w-full w-auto h-auto rounded pointer-events-none"
          />

          {/* Interactive crop box with dim outer mask */}
          <div
            onPointerDown={(e) => startDrag('move', e)}
            className="absolute border-2 border-cyan-400 cursor-move"
            style={{
              left: `${crop.x * 100}%`,
              top: `${crop.y * 100}%`,
              width: `${crop.w * 100}%`,
              height: `${crop.h * 100}%`,
              boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.68)',
            }}
          >
            {/* Rule of thirds gridlines */}
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="border border-white/25" />
              ))}
            </div>

            {/* 4 Corner Handles */}
            <div
              onPointerDown={(e) => startDrag('nw', e)}
              className="absolute -left-2 -top-2 w-4 h-4 rounded-sm bg-cyan-400 border-2 border-slate-950 cursor-nwse-resize"
            />
            <div
              onPointerDown={(e) => startDrag('ne', e)}
              className="absolute -right-2 -top-2 w-4 h-4 rounded-sm bg-cyan-400 border-2 border-slate-950 cursor-nesw-resize"
            />
            <div
              onPointerDown={(e) => startDrag('sw', e)}
              className="absolute -left-2 -bottom-2 w-4 h-4 rounded-sm bg-cyan-400 border-2 border-slate-950 cursor-nesw-resize"
            />
            <div
              onPointerDown={(e) => startDrag('se', e)}
              className="absolute -right-2 -bottom-2 w-4 h-4 rounded-sm bg-cyan-400 border-2 border-slate-950 cursor-nwse-resize"
            />
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="btn-secondary !min-h-[38px] text-xs"
          >
            <RotateCw className="w-3.5 h-3.5" /> Rotate 90°
          </button>
          <button
            type="button"
            onClick={() => {
              setRotation(0);
              setRatioId('free');
              setCrop({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 });
            }}
            className="btn-secondary !min-h-[38px] text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>

        <div className="flex gap-2">
          <button type="button" onClick={onCancel} className="btn-secondary !min-h-[38px] text-xs">
            <X className="w-3.5 h-3.5" /> Cancel
          </button>
          <button type="button" onClick={handleApply} disabled={busy} className="btn-primary !min-h-[38px] text-xs">
            <Check className="w-4 h-4" /> Apply Crop
          </button>
        </div>
      </div>
    </div>
  );
}
