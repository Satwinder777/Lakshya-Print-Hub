import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Upload,
  Search,
  Eye,
  Trash2,
  Download,
  Tag,
  FolderPlus,
  FileText,
  Image as ImageIcon,
  Printer,
  Edit3,
  Plus,
} from 'lucide-react';
import { addToPrintQueue, db, logActivity } from '../db/database';
import type { DocumentItem } from '../types';
import { downloadDataUrl, formatBytes, formatDate, readFileAsDataUrl, uid } from '../utils/format';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';

const COLOR_SWATCHES = ['#22d3ee', '#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#f43f5e', '#fb923c', '#94a3b8'];

export function Vault() {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const categories = useLiveQuery(() => db.categories.orderBy('createdAt').toArray(), []) ?? [];
  const labels = useLiveQuery(() => db.labels.orderBy('createdAt').toArray(), []) ?? [];
  const docs = useLiveQuery(() => db.documents.orderBy('createdAt').reverse().toArray(), []) ?? [];

  const [query, setQuery] = useState('');
  const [filterCat, setFilterCat] = useState('ALL');
  const [filterLabel, setFilterLabel] = useState('ALL');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'name_asc' | 'cat_asc'>('date_desc');

  // Upload / Edit modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentItem | null>(null);
  const [docName, setDocName] = useState('');
  const [docCategory, setDocCategory] = useState('ID Proof');
  const [docLabels, setDocLabels] = useState<string[]>([]);
  const [docNote, setDocNote] = useState('');
  const [pendingFile, setPendingFile] = useState<{ dataUrl: string; mimeType: string; size: number } | null>(null);

  // Preview modal
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);

  // Category / Label manager modal
  const [manageOpen, setManageOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(COLOR_SWATCHES[0]);
  const [newLblName, setNewLblName] = useState('');
  const [newLblColor, setNewLblColor] = useState(COLOR_SWATCHES[4]);

  const handleFilePicked = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (file.size > 20 * 1024 * 1024) {
      showToast('File 20 MB se badi hai. Chhoti file upload karein ya PDF compress karein.', 'error');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setEditingDoc(null);
      setDocName(file.name.replace(/\.[^/.]+$/, ''));
      setDocCategory(categories[0]?.name ?? 'ID Proof');
      setDocLabels([]);
      setDocNote('');
      setPendingFile({ dataUrl, mimeType: file.type || 'application/octet-stream', size: file.size });
      setUploadOpen(true);
    } catch {
      showToast('File read karne mein error aaya.', 'error');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const openEdit = (doc: DocumentItem) => {
    setEditingDoc(doc);
    setDocName(doc.name);
    setDocCategory(doc.category);
    setDocLabels(doc.labels);
    setDocNote(doc.note);
    setPendingFile(null);
    setUploadOpen(true);
  };

  const saveDocument = async (e: FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    if (editingDoc) {
      await db.documents.update(editingDoc.id, {
        name: docName.trim() || editingDoc.name,
        category: docCategory,
        labels: docLabels,
        note: docNote.trim(),
        updatedAt: now,
      });
      await logActivity({
        kind: 'vault',
        action: `Vault doc update: ${docName.trim() || editingDoc.name}`,
        detail: `${docCategory}${docLabels.length ? ` · ${docLabels.join(', ')}` : ''}`,
        page: 'vault',
      });
      showToast('Document details update ho gayi');
    } else if (pendingFile) {
      const item: DocumentItem = {
        id: uid('doc'),
        name: docName.trim() || 'Untitled Document',
        category: docCategory,
        labels: docLabels,
        note: docNote.trim(),
        mimeType: pendingFile.mimeType,
        size: pendingFile.size,
        dataUrl: pendingFile.dataUrl,
        createdAt: now,
        updatedAt: now,
      };
      await db.documents.put(item);
      await logActivity({
        kind: 'vault',
        action: `Vault mein upload: ${item.name}`,
        detail: `${item.category} · ${formatBytes(item.size)}`,
        page: 'vault',
      });
      showToast(`"${item.name}" Vault mein save ho gaya`);
    }
    setUploadOpen(false);
    setPendingFile(null);
    setEditingDoc(null);
  };

  const toggleDocLabel = (name: string) => {
    setDocLabels((prev) => (prev.includes(name) ? prev.filter((l) => l !== name) : [...prev, name]));
  };

  const handleDelete = async (doc: DocumentItem) => {
    if (!confirm(`"${doc.name}" ko Vault se delete karein?`)) return;
    await db.documents.delete(doc.id);
    await logActivity({
      kind: 'vault',
      action: `Vault doc delete: ${doc.name}`,
      detail: doc.category,
      page: 'vault',
    });
    if (previewDoc?.id === doc.id) setPreviewDoc(null);
    showToast('Document delete ho gaya', 'info');
  };

  const handleQueue = async (doc: DocumentItem) => {
    await addToPrintQueue({
      title: doc.name,
      paperSize: 'A4',
      copies: 1,
      dataUrl: doc.dataUrl,
      mimeType: doc.mimeType,
    });
    showToast(`"${doc.name}" Print Queue mein add ho gaya`);
  };

  const addCategory = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      showToast('Yeh category pehle se hai', 'error');
      return;
    }
    await db.categories.put({
      id: uid('cat'),
      name: trimmed,
      color: newCatColor,
      isDefault: false,
      createdAt: new Date().toISOString(),
    });
    setNewCatName('');
    showToast(`Category "${trimmed}" jud gayi`);
  };

  const addLabel = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newLblName.trim();
    if (!trimmed) return;
    if (labels.some((l) => l.name.toLowerCase() === trimmed.toLowerCase())) {
      showToast('Yeh label pehle se hai', 'error');
      return;
    }
    await db.labels.put({
      id: uid('lbl'),
      name: trimmed,
      color: newLblColor,
      isDefault: false,
      createdAt: new Date().toISOString(),
    });
    setNewLblName('');
    showToast(`Label "${trimmed}" jud gaya`);
  };

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = docs.filter((d) => {
      if (filterCat !== 'ALL' && d.category !== filterCat) return false;
      if (filterLabel !== 'ALL' && !d.labels.includes(filterLabel)) return false;
      if (q) {
        const hay = `${d.name} ${d.category} ${d.labels.join(' ')} ${d.note} ${formatDate(d.createdAt)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'date_asc') return a.createdAt.localeCompare(b.createdAt);
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
      if (sortBy === 'cat_asc') return a.category.localeCompare(b.category);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [docs, query, filterCat, filterLabel, sortBy]);

  const totalBytes = docs.reduce((s, d) => s + (d.size || 0), 0);

  return (
    <div className="space-y-5">
      {/* Action & Filter Bar */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleFilePicked(e.dataTransfer.files);
        }}
        className={`glass-panel rounded-2xl p-4 space-y-4 transition ${dragActive ? 'dropzone-active' : ''}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-slate-300">
              <strong className="text-white">{docs.length}</strong> documents saved ·{' '}
              <span className="text-cyan-300">{formatBytes(totalBytes)}</span> local storage
            </p>
            <p className="text-[11px] text-slate-500">Files local save hoti hain aur Cloud Sync ON ho to encrypt hokar sync hoti hain.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setManageOpen(true)} className="btn-secondary text-sm">
              <FolderPlus className="w-4 h-4 text-violet-300" />
              Categories & Labels
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => handleFilePicked(e.target.files)}
            />
            <button onClick={() => fileInputRef.current?.click()} className="btn-primary text-sm">
              <Upload className="w-4 h-4" />
              Upload PDF / Photo
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              className="input-field !pl-10"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Naam, category, label ya tareekh dhoondhein..."
            />
          </div>
          <select className="input-field md:col-span-3" value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
            <option value="ALL">Sab Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
          <select className="input-field md:col-span-2" value={filterLabel} onChange={(e) => setFilterLabel(e.target.value)}>
            <option value="ALL">Sab Labels</option>
            {labels.map((l) => (
              <option key={l.id} value={l.name}>{l.name}</option>
            ))}
          </select>
          <select
            className="input-field md:col-span-2"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          >
            <option value="date_desc">Naya pehle</option>
            <option value="date_asc">Purana pehle</option>
            <option value="name_asc">Naam (A-Z)</option>
            <option value="cat_asc">Category</option>
          </select>
        </div>

        {/* Quick Label Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button
            onClick={() => setFilterLabel('ALL')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition ${
              filterLabel === 'ALL'
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-slate-900/70 border-slate-700 text-slate-400 hover:text-white'
            }`}
          >
            All Labels
          </button>
          {labels.map((l) => {
            const active = filterLabel === l.name;
            return (
              <button
                key={l.id}
                onClick={() => setFilterLabel(active ? 'ALL' : l.name)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition ${
                  active ? 'bg-slate-800 text-white' : 'bg-slate-900/70 text-slate-400 hover:text-white'
                }`}
                style={{ borderColor: active ? l.color : 'rgba(148,163,184,0.22)', color: active ? l.color : undefined }}
              >
                {l.name}
              </button>
            );
          })}
          <span className="ml-auto text-[11px] text-slate-500 hidden sm:inline">Drag & drop file yahan chhod sakte hain</span>
        </div>
      </div>

      {/* Document Grid */}
      {filteredDocs.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center">
          <FileText className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-300 font-medium">Koi document nahi mila</p>
          <p className="text-xs text-slate-500 mt-1 mb-4">PDF ya photo upload karein aur category / label lagayein.</p>
          <button onClick={() => fileInputRef.current?.click()} className="btn-primary text-sm">
            <Upload className="w-4 h-4" /> Pehla Document Upload Karein
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredDocs.map((doc) => {
            const isPdf = doc.mimeType.includes('pdf');
            const catObj = categories.find((c) => c.name === doc.category);
            return (
              <article key={doc.id} className="glass-card rounded-2xl overflow-hidden flex flex-col">
                <button
                  onClick={() => setPreviewDoc(doc)}
                  className="h-40 bg-slate-950/80 relative flex items-center justify-center overflow-hidden cursor-pointer group"
                >
                  {isPdf ? (
                    <div className="flex flex-col items-center gap-2 text-rose-300">
                      <FileText className="w-12 h-12" />
                      <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/35">
                        PDF Document
                      </span>
                    </div>
                  ) : (
                    <img
                      src={doc.dataUrl}
                      alt={doc.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                  )}
                  <span
                    className="absolute top-2.5 left-2.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-950/80 border"
                    style={{ borderColor: catObj?.color ?? '#22d3ee', color: catObj?.color ?? '#22d3ee' }}
                  >
                    {doc.category}
                  </span>
                </button>

                <div className="p-3.5 flex-1 flex flex-col gap-2">
                  <div>
                    <h4 className="font-semibold text-white text-sm truncate" title={doc.name}>
                      {doc.name}
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      {formatDate(doc.createdAt)} · {formatBytes(doc.size)}
                    </p>
                  </div>

                  {doc.labels.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {doc.labels.map((lbl) => {
                        const lObj = labels.find((l) => l.name === lbl);
                        return (
                          <span
                            key={lbl}
                            className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-200"
                            style={lObj ? { borderColor: `${lObj.color}66`, color: lObj.color } : undefined}
                          >
                            <Tag className="w-2.5 h-2.5" /> {lbl}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {doc.note && <p className="text-xs text-slate-400 line-clamp-2">{doc.note}</p>}

                  <div className="mt-auto pt-2 flex items-center gap-1.5 border-t border-slate-800/70">
                    <button
                      onClick={() => setPreviewDoc(doc)}
                      className="flex-1 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-xs text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
                      title="Preview"
                    >
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>
                    <button
                      onClick={() => handleQueue(doc)}
                      className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-cyan-500/20 text-cyan-300 cursor-pointer"
                      title="Print Queue mein bhejein"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => openEdit(doc)}
                      className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 cursor-pointer"
                      title="Edit"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => downloadDataUrl(doc.dataUrl, `${doc.name}.${isPdf ? 'pdf' : 'jpg'}`)}
                      className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-emerald-500/20 text-emerald-300 cursor-pointer"
                      title="Download"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(doc)}
                      className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Upload / Edit Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title={editingDoc ? 'Document Edit Karein' : 'Document Save Karein'}
        subtitle="Naam, category, label aur note jodein"
      >
        <form onSubmit={saveDocument} className="space-y-4">
          {pendingFile && (
            <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-900/80 border border-slate-700/70">
              {pendingFile.mimeType.includes('pdf') ? (
                <FileText className="w-8 h-8 text-rose-300 shrink-0" />
              ) : (
                <ImageIcon className="w-8 h-8 text-cyan-300 shrink-0" />
              )}
              <div className="text-xs text-slate-300">
                <div>Type: <strong>{pendingFile.mimeType}</strong></div>
                <div>Size: <strong>{formatBytes(pendingFile.size)}</strong></div>
              </div>
            </div>
          )}

          <div>
            <label className="text-xs text-slate-400 block mb-1">Document Naam *</label>
            <input className="input-field" value={docName} onChange={(e) => setDocName(e.target.value)} required />
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Category</label>
            <select className="input-field" value={docCategory} onChange={(e) => setDocCategory(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-2">Labels (ek ya zyada chunein)</label>
            <div className="flex flex-wrap gap-2">
              {labels.map((l) => {
                const active = docLabels.includes(l.name);
                return (
                  <button
                    type="button"
                    key={l.id}
                    onClick={() => toggleDocLabel(l.name)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                      active
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-500'
                    }`}
                  >
                    {active ? '✓ ' : ''}{l.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Note</label>
            <textarea
              rows={2}
              className="input-field"
              value={docNote}
              onChange={(e) => setDocNote(e.target.value)}
              placeholder="Kiski copy hai, expiry date, ya koi jaroori baat..."
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setUploadOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save in Vault</button>
          </div>
        </form>
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.name ?? 'Preview'}
        subtitle={previewDoc ? `${previewDoc.category} · ${formatDate(previewDoc.createdAt)} · ${formatBytes(previewDoc.size)}` : ''}
        size="xl"
      >
        {previewDoc && (
          <div className="space-y-4">
            <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center min-h-[360px]">
              {previewDoc.mimeType.includes('pdf') ? (
                <iframe src={previewDoc.dataUrl} title={previewDoc.name} className="w-full h-[65vh] bg-white" />
              ) : (
                <img src={previewDoc.dataUrl} alt={previewDoc.name} className="max-h-[68vh] w-auto object-contain" />
              )}
            </div>
            {previewDoc.note && <p className="text-sm text-slate-300 bg-slate-900/70 p-3 rounded-xl">{previewDoc.note}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button onClick={() => handleQueue(previewDoc)} className="btn-secondary text-sm">
                <Printer className="w-4 h-4 text-cyan-300" /> Add to Print Queue
              </button>
              <button
                onClick={() => downloadDataUrl(previewDoc.dataUrl, `${previewDoc.name}.${previewDoc.mimeType.includes('pdf') ? 'pdf' : 'jpg'}`)}
                className="btn-primary text-sm"
              >
                <Download className="w-4 h-4" /> Download File
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Categories & Labels Manager */}
      <Modal
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        title="Categories & Labels Manage Karein"
        subtitle="Shuruaati list ke alawa nayi category aur label banayein"
        size="lg"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h4 className="font-semibold text-white text-sm">Categories</h4>
            <form onSubmit={addCategory} className="flex gap-2">
              <input
                className="input-field"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Nayi category..."
              />
              <button type="submit" className="btn-primary !px-3"><Plus className="w-4 h-4" /></button>
            </form>
            <div className="flex gap-1.5 flex-wrap">
              {COLOR_SWATCHES.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setNewCatColor(c)}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer ${newCatColor === c ? 'border-white scale-110' : 'border-transparent'}`}
                  style={{ background: c }}
                />
              ))}
            </div>
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {categories.map((c) => (
                <div key={c.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-800 text-sm">
                  <span className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full" style={{ background: c.color }} />
                    {c.name}
                  </span>
                  {!c.isDefault && (
                    <button onClick={() => db.categories.delete(c.id)} className="text-rose-400 hover:text-rose-300 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="font-semibold text-white text-sm">Labels</h4>
            <form onSubmit={addLabel} className="flex gap-2">
              <input
                className="input-field"
                value={newLblName}
                onChange={(e) => setNewLblName(e.target.value)}
                placeholder="Naya label..."
              />
              <button type="submit" className="btn-primary !px-3"><Plus className="w-4 h-4" /></button>
            </form>
            <div className="flex gap-1.5 flex-wrap">
              {COLOR_SWATCHES.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setNewLblColor(c)}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer ${newLblColor === c ? 'border-white scale-110' : 'border-transparent'}`}
                  style={{ background: c }}
                />
              ))}
            </div>
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {labels.map((l) => (
                <div key={l.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-800 text-sm">
                  <span className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full" style={{ background: l.color }} />
                    {l.name}
                  </span>
                  {!l.isDefault && (
                    <button onClick={() => db.labels.delete(l.id)} className="text-rose-400 hover:text-rose-300 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
