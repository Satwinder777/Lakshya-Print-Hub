import { useEffect, useState } from 'react';
import { Printer, Copy, FileText, Download } from 'lucide-react';
import { LETTER_TEMPLATES } from '../data/templates';
import { createRecord, logActivity } from '../db/database';
import { downloadBlob, todayInputDate } from '../utils/format';
import { useToast } from '../components/Toast';

export function Letters() {
  const { showToast } = useToast();
  const [templateId, setTemplateId] = useState(LETTER_TEMPLATES[0].id);
  const [values, setValues] = useState<Record<string, string>>({ date: todayInputDate() });
  const [customEdit, setCustomEdit] = useState('');
  const [heading, setHeading] = useState('');
  const [fontSize, setFontSize] = useState(15);

  const template = LETTER_TEMPLATES.find((t) => t.id === templateId) ?? LETTER_TEMPLATES[0];

  useEffect(() => {
    const rendered = template.render(values);
    setHeading(rendered.heading);
    setCustomEdit(rendered.body);
  }, [template, values]);

  const handlePrint = async () => {
    await createRecord({
      name: values.name || 'Customer',
      task: `Letter: ${template.category} (${template.lang.toUpperCase()})`,
      copies: 1,
      source: 'Panel',
      status: 'Printed',
      activityKind: 'letter',
      activityPage: 'letters',
    });
    showToast('Record save ho gaya! Hindi/English crisp print window khul rahi hai.');
    setTimeout(() => window.print(), 150);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(`${heading}\n\n${customEdit}`);
    await logActivity({
      kind: 'letter',
      action: `Letter text copy: ${template.category}`,
      detail: values.name || 'Draft',
      page: 'letters',
    });
    showToast('Letter clipboard mein copy ho gaya');
  };

  const handleDownloadTxt = () => {
    downloadBlob(
      new Blob([`${heading}\n\n${customEdit}`], { type: 'text/plain;charset=utf-8' }),
      `${template.id}-${todayInputDate()}.txt`,
    );
    showToast('Letter .txt file download ho gayi');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <div className="xl:col-span-5 space-y-4 no-print">
        <div className="glass-panel rounded-2xl p-4 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-sky-300" />
            <h3 className="font-bold text-white font-display">Template Chunein</h3>
          </div>

          <select
            className="input-field"
            value={templateId}
            onChange={(e) => {
              setTemplateId(e.target.value);
              setValues({ date: todayInputDate() });
            }}
          >
            {LETTER_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                [{t.lang.toUpperCase()}] {t.title}
              </option>
            ))}
          </select>

          <div className="space-y-3 max-h-[58vh] overflow-y-auto pr-1">
            {template.fields.map((f) => (
              <div key={f.key}>
                <label className="text-xs text-slate-400 block mb-1">{f.label}</label>
                {f.type === 'textarea' ? (
                  <textarea
                    rows={3}
                    className="input-field text-sm"
                    placeholder={f.placeholder}
                    value={values[f.key] ?? ''}
                    onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
                  />
                ) : (
                  <input
                    type={f.type ?? 'text'}
                    className="input-field text-sm"
                    placeholder={f.placeholder}
                    value={values[f.key] ?? ''}
                    onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
                  />
                )}
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
            <span>Font Size ({fontSize}px)</span>
            <input type="range" min={12} max={20} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-40 accent-cyan-400" />
          </div>
        </div>
      </div>

      <div className="xl:col-span-7 space-y-4">
        <div className="glass-panel rounded-2xl p-4 space-y-4 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-white font-display">Live Preview (Editable)</h3>
              <p className="text-xs text-slate-400">Browser print se Hindi (Devanagari) bilkul sahi chhapti hai.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={handleDownloadTxt} className="btn-secondary !min-h-[38px] text-xs">
                <Download className="w-3.5 h-3.5" /> .TXT
              </button>
              <button onClick={handleCopy} className="btn-secondary !min-h-[38px] text-xs">
                <Copy className="w-3.5 h-3.5" /> Copy Text
              </button>
              <button onClick={handlePrint} className="btn-primary !min-h-[38px] text-xs">
                <Printer className="w-4 h-4" /> Print / Save PDF
              </button>
            </div>
          </div>

          <div className="paper-preview rounded-xl p-6 sm:p-10 space-y-4">
            <input
              value={heading}
              onChange={(e) => setHeading(e.target.value)}
              className="w-full text-center font-bold text-xl text-black border-b-2 border-slate-900 pb-2 outline-none bg-transparent"
            />
            <textarea
              value={customEdit}
              onChange={(e) => setCustomEdit(e.target.value)}
              rows={20}
              style={{ fontSize: `${fontSize}px`, lineHeight: 1.75 }}
              className="w-full text-slate-900 bg-transparent outline-none resize-y font-sans"
            />
          </div>
        </div>
      </div>

      {/* Print Surface */}
      <div className="hidden print:block print-surface">
        <div
          style={{
            width: '210mm',
            minHeight: '297mm',
            padding: '22mm 20mm',
            background: '#ffffff',
            color: '#000000',
            fontFamily: "'Noto Sans Devanagari', 'Inter', sans-serif",
          }}
        >
          <h1 style={{ textAlign: 'center', fontSize: '20px', fontWeight: 700, borderBottom: '2px solid #111', paddingBottom: '8px', marginBottom: '18px' }}>
            {heading}
          </h1>
          <div style={{ whiteSpace: 'pre-wrap', fontSize: `${fontSize}px`, lineHeight: 1.75 }}>
            {customEdit}
          </div>
        </div>
      </div>
    </div>
  );
}
