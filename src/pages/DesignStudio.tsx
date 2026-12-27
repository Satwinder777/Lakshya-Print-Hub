import { useRef, useState } from 'react';
import { Printer, Upload, Palette, Download } from 'lucide-react';
import { createRecord } from '../db/database';
import { loadImage } from '../utils/image';
import { downloadDataUrl, readFileAsDataUrl } from '../utils/format';
import { useToast } from '../components/Toast';

type DesignKind = 'poster' | 'notice' | 'invitation' | 'id-card' | 'certificate';

const THEMES = [
  { name: 'Royal Blue', bg: '#0f172a', accent: '#38bdf8', text: '#ffffff' },
  { name: 'Festival Gold', bg: '#450a0a', accent: '#fbbf24', text: '#fef3c7' },
  { name: 'Emerald Classic', bg: '#064e3b', accent: '#34d399', text: '#ecfdf5' },
  { name: 'Clean White', bg: '#ffffff', accent: '#1d4ed8', text: '#0f172a' },
];

export function DesignStudio() {
  const { showToast } = useToast();
  const photoRef = useRef<HTMLInputElement>(null);

  const [kind, setKind] = useState<DesignKind>('certificate');
  const [themeIdx, setThemeIdx] = useState(3);
  const [title, setTitle] = useState('CERTIFICATE OF APPRECIATION');
  const [subtitle, setSubtitle] = useState('Yeh praman patra diya jata hai');
  const [mainName, setMainName] = useState('Ramesh Kumar');
  const [body, setBody] = useState('for outstanding performance and dedication during the Annual Event 2026.');
  const [footerLeft, setFooterLeft] = useState('Date: 27 Dec 2026');
  const [footerRight, setFooterRight] = useState('Authorized Signatory');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  const theme = THEMES[themeIdx];

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoUrl(await readFileAsDataUrl(file));
    if (photoRef.current) photoRef.current.value = '';
  };

  const applyKindDefaults = (next: DesignKind) => {
    setKind(next);
    if (next === 'poster') {
      setTitle('MEGA SALE — 50% OFF');
      setSubtitle('Sirf 3 Din Ke Liye!');
      setMainName('Aapki Dukan ka Naam');
      setBody('Sabhi items par shandar chhoot. Aaj hi padharein. Contact: 98XXXXXXXX');
      setThemeIdx(0);
    } else if (next === 'notice') {
      setTitle('SOOCHNA / NOTICE');
      setSubtitle('Mahatvapurna Jaankari');
      setMainName('Sabhi Sadasyon ko Soochna');
      setBody('Is ravivar ko office/dukan band rahegi. Somwar se samay par khulegi.');
      setThemeIdx(3);
    } else if (next === 'invitation') {
      setTitle('HARDIK NIMANTRAN');
      setSubtitle('Aap saparivar aamantrit hain');
      setMainName('Shubh Karyakram 2026');
      setBody('Kripya padharkar hamein anugrihit karein. Sthan: Main Community Hall, Samay: Shaam 7 baje.');
      setThemeIdx(1);
    } else if (next === 'id-card') {
      setTitle('IDENTITY CARD');
      setSubtitle('Lakshya Print Hub');
      setMainName('Ramesh Kumar');
      setBody('ID: LPH-001\nRole: Staff\nPhone: 98XXXXXXXX\nBlood Group: O+');
      setThemeIdx(0);
    } else {
      setTitle('CERTIFICATE OF APPRECIATION');
      setSubtitle('Yeh praman patra diya jata hai');
      setMainName('Ramesh Kumar');
      setBody('for outstanding performance and dedication during the Annual Event 2026.');
      setThemeIdx(3);
    }
  };

  const handlePrint = async () => {
    await createRecord({
      name: mainName || 'Design',
      task: `Design: ${kind.toUpperCase()}`,
      copies: 1,
      source: 'Panel',
      status: 'Printed',
      activityKind: 'design',
      activityPage: 'design',
    });
    showToast('Design print window khul rahi hai!');
    setTimeout(() => window.print(), 150);
  };

  const handleDownloadPng = async () => {
    const isCard = kind === 'id-card';
    const w = isCard ? 640 : 1414;
    const h = isCard ? 1014 : 1000;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = isCard ? 22 : 26;
    ctx.strokeRect(13, 13, w - 26, h - 26);

    ctx.textAlign = 'center';
    ctx.fillStyle = theme.accent;
    ctx.font = `bold ${isCard ? 22 : 26}px Inter, sans-serif`;
    ctx.fillText(subtitle.toUpperCase(), w / 2, isCard ? 110 : 130);

    ctx.fillStyle = theme.text;
    ctx.font = `800 ${isCard ? 36 : 58}px Inter, sans-serif`;
    ctx.fillText(title, w / 2, isCard ? 175 : 220, w - 120);

    if (photoUrl) {
      const img = await loadImage(photoUrl);
      const sz = isCard ? 220 : 180;
      const py = isCard ? 230 : 280;
      ctx.save();
      ctx.beginPath();
      if (isCard) {
        ctx.roundRect(w / 2 - sz / 2, py, sz, sz * 1.15, 16);
      } else {
        ctx.arc(w / 2, py + sz / 2, sz / 2, 0, Math.PI * 2);
      }
      ctx.clip();
      ctx.drawImage(img, w / 2 - sz / 2, py, sz, isCard ? sz * 1.15 : sz);
      ctx.restore();
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 6;
      ctx.stroke();
    }

    ctx.fillStyle = theme.accent;
    ctx.font = `800 ${isCard ? 44 : 68}px Inter, sans-serif`;
    ctx.fillText(mainName, w / 2, photoUrl ? (isCard ? 570 : 570) : h * 0.48, w - 140);

    ctx.fillStyle = theme.text;
    ctx.font = `${isCard ? 26 : 30}px Inter, sans-serif`;
    const bodyLines = body.split('\n');
    let ly = photoUrl ? 640 : h * 0.57;
    for (const ln of bodyLines) {
      ctx.fillText(ln, w / 2, ly, w - 160);
      ly += isCard ? 38 : 44;
    }

    ctx.fillStyle = theme.text;
    ctx.font = `600 ${isCard ? 20 : 24}px Inter, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(footerLeft, 70, h - 75);
    ctx.textAlign = 'right';
    ctx.fillText(footerRight, w - 70, h - 75);

    downloadDataUrl(canvas.toDataURL('image/png'), `${kind}-${Date.now()}.png`);
    await createRecord({
      name: mainName || 'Design',
      task: `Design PNG: ${kind.toUpperCase()}`,
      copies: 1,
      source: 'Panel',
      status: 'Taiyaar',
      activityKind: 'design',
      activityPage: 'design',
    });
    showToast('Design PNG download ho gaya (WhatsApp share ke liye ready)!');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <div className="xl:col-span-4 glass-panel rounded-2xl p-4 space-y-3 no-print">
        <div className="flex items-center gap-2">
          <Palette className="w-5 h-5 text-fuchsia-300" />
          <h3 className="font-bold text-white font-display">Design Template</h3>
        </div>

        <select className="input-field" value={kind} onChange={(e) => applyKindDefaults(e.target.value as DesignKind)}>
          <option value="certificate">Certificate (Praman Patra)</option>
          <option value="poster">Poster / Banner</option>
          <option value="notice">Notice / Soochna</option>
          <option value="invitation">Invitation Card (Nimantran)</option>
          <option value="id-card">ID Card</option>
        </select>

        <div className="grid grid-cols-2 gap-2">
          {THEMES.map((t, idx) => (
            <button
              key={t.name}
              onClick={() => setThemeIdx(idx)}
              className={`px-3 py-2 rounded-xl text-xs font-medium border cursor-pointer ${
                themeIdx === idx ? 'border-cyan-400 bg-cyan-500/15 text-white' : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>

        <input className="input-field text-sm" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Heading" />
        <input className="input-field text-sm" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="Subtitle" />
        <input className="input-field text-sm" value={mainName} onChange={(e) => setMainName(e.target.value)} placeholder="Main Name / Highlight" />
        <textarea rows={4} className="input-field text-sm" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Details" />
        <div className="grid grid-cols-2 gap-2">
          <input className="input-field text-xs" value={footerLeft} onChange={(e) => setFooterLeft(e.target.value)} placeholder="Left footer" />
          <input className="input-field text-xs" value={footerRight} onChange={(e) => setFooterRight(e.target.value)} placeholder="Right footer" />
        </div>

        <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={(e) => handlePhoto(e.target.files?.[0])} />
        <div className="flex gap-2">
          <button onClick={() => photoRef.current?.click()} className="btn-secondary flex-1 text-xs">
            <Upload className="w-4 h-4" /> Photo / Logo
          </button>
          {photoUrl && (
            <button onClick={() => setPhotoUrl(null)} className="btn-secondary text-xs text-rose-400">Remove</button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button onClick={handleDownloadPng} className="btn-secondary text-xs">
            <Download className="w-4 h-4" /> PNG
          </button>
          <button onClick={handlePrint} className="btn-primary text-xs">
            <Printer className="w-4 h-4" /> Print / PDF
          </button>
        </div>
      </div>

      <div className="xl:col-span-8 flex items-center justify-center">
        <div
          className={`print-surface rounded-xl shadow-2xl w-full flex flex-col justify-between text-center p-10 ${
            kind === 'id-card' ? 'max-w-sm aspect-[54/85.6]' : 'aspect-[1.414/1]'
          }`}
          style={{
            background: theme.bg,
            color: theme.text,
            border: `8px solid ${theme.accent}`,
          }}
        >
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-[0.22em]" style={{ color: theme.accent }}>
              {subtitle}
            </div>
            <h1 className={kind === 'id-card' ? 'text-xl font-black' : 'text-3xl sm:text-4xl font-black tracking-tight'}>
              {title}
            </h1>
            <div className="w-20 h-1 mx-auto rounded" style={{ background: theme.accent }} />
          </div>

          <div className="my-6 space-y-4">
            {photoUrl && (
              <img
                src={photoUrl}
                alt="Design Visual"
                className={`mx-auto object-cover border-4 ${kind === 'id-card' ? 'w-28 h-32 rounded-lg' : 'w-24 h-24 rounded-full'}`}
                style={{ borderColor: theme.accent }}
              />
            )}
            <div className={kind === 'id-card' ? 'text-2xl font-extrabold' : 'text-3xl sm:text-5xl font-extrabold'} style={{ color: theme.accent }}>
              {mainName}
            </div>
            <p className="text-sm sm:text-base whitespace-pre-line max-w-xl mx-auto leading-relaxed opacity-90">
              {body}
            </p>
          </div>

          <div className="flex items-end justify-between gap-4 pt-4 border-t text-xs font-semibold" style={{ borderColor: `${theme.accent}66` }}>
            <span>{footerLeft}</span>
            <span>{footerRight}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
