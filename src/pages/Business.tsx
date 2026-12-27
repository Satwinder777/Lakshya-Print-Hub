import { useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Users,
  Tag,
  ReceiptIndianRupee,
  TrendingUp,
  Plus,
  Trash2,
  Printer,
  Download,
} from 'lucide-react';
import { createRecord, db, logActivity, nextBillNumber } from '../db/database';
import type { BillItem, BillLineItem, BillType, CustomerItem } from '../types';
import { billsToCsv } from '../utils/csv';
import { downloadBlob, formatDate, formatINR, isToday, monthKey, todayInputDate, uid } from '../utils/format';
import { useToast } from '../components/Toast';

export function Business() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'bill' | 'rates' | 'customers' | 'report'>('bill');

  const customers = useLiveQuery(() => db.customers.orderBy('name').toArray(), []) ?? [];
  const rates = useLiveQuery(() => db.rates.orderBy('category').toArray(), []) ?? [];
  const bills = useLiveQuery(() => db.bills.orderBy('createdAt').reverse().toArray(), []) ?? [];
  const records = useLiveQuery(() => db.records.toArray(), []) ?? [];

  // Bill builder state
  const [billType, setBillType] = useState<BillType>('Bill');
  const [billDate, setBillDate] = useState(todayInputDate());
  const [selectedCustId, setSelectedCustId] = useState('');
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [lines, setLines] = useState<BillLineItem[]>([{ description: '', qty: 1, rate: 0, amount: 0 }]);
  const [discount, setDiscount] = useState(0);
  const [paid, setPaid] = useState('');
  const [billNote, setBillNote] = useState('Dhanyavaad! Dobara zaroor aayein.');
  const [shopName, setShopName] = useState('Lakshya Print Hub');
  const [printBill, setPrintBill] = useState<BillItem | null>(null);

  // Rate list form
  const [rTask, setRTask] = useState('');
  const [rUnit, setRUnit] = useState('page');
  const [rPrice, setRPrice] = useState('');
  const [rCat, setRCat] = useState('Photo');

  // Customer form
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cNote, setCNote] = useState('');
  const [activeCust, setActiveCust] = useState<CustomerItem | null>(null);

  const subtotal = lines.reduce((s, l) => s + l.qty * l.rate, 0);
  const total = Math.max(0, subtotal - (Number(discount) || 0));

  const updateLine = (idx: number, patch: Partial<BillLineItem>) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, ...patch };
        next.amount = Math.max(0, Number(next.qty) || 0) * Math.max(0, Number(next.rate) || 0);
        return next;
      }),
    );
  };

  const pickRateForLine = (idx: number, rateId: string) => {
    const r = rates.find((x) => x.id === rateId);
    if (!r) return;
    updateLine(idx, { description: r.task, rate: r.price });
  };

  const selectCustomer = (id: string) => {
    setSelectedCustId(id);
    const c = customers.find((x) => x.id === id);
    if (c) {
      setCustName(c.name);
      setCustPhone(c.phone);
    }
  };

  const saveAndOptionallyPrintBill = async (shouldPrint: boolean) => {
    const validLines = lines.filter((l) => l.description.trim() && l.amount >= 0);
    if (validLines.length === 0) {
      showToast('Kam se kam 1 item add karein', 'error');
      return;
    }
    const billNumber = await nextBillNumber(billType);
    const finalName = custName.trim() || 'Walk-in Customer';
    const paidNum = paid.trim() !== '' ? Number(paid) : billType === 'Quotation' ? 0 : total;
    const isoDate = new Date(`${billDate}T12:00:00`).toISOString();

    const rec = await createRecord({
      name: finalName,
      task: `${billType} ${billNumber} (${validLines.length} items)`,
      copies: validLines.reduce((s, l) => s + l.qty, 0),
      source: 'Panel',
      status: billType === 'Quotation' ? 'Pending' : 'De diya',
      amount: billType === 'Quotation' ? undefined : total,
      customerId: selectedCustId || undefined,
      date: isoDate,
      activityKind: 'business',
      activityPage: 'business',
    });

    const bill: BillItem = {
      id: uid('bill'),
      billNumber,
      type: billType,
      date: isoDate,
      customerId: selectedCustId || undefined,
      customerName: finalName,
      customerPhone: custPhone.trim() || undefined,
      items: validLines,
      subtotal,
      discount: Number(discount) || 0,
      total,
      paid: paidNum,
      note: billNote.trim() || undefined,
      recordId: rec.id,
      createdAt: new Date().toISOString(),
    };
    await db.bills.put(bill);
    setPrintBill(bill);
    showToast(`${billType} ${billNumber} save ho gaya aur Record Register mein jud gaya!`);
    if (shouldPrint) {
      setTimeout(() => window.print(), 180);
    }
  };

  const addRate = async (e: FormEvent) => {
    e.preventDefault();
    if (!rTask.trim() || !rPrice) return;
    await db.rates.put({
      id: uid('rate'),
      task: rTask.trim(),
      unit: rUnit.trim() || 'pcs',
      price: Number(rPrice),
      category: rCat,
    });
    setRTask('');
    setRPrice('');
    showToast('Rate list mein item jud gaya');
  };

  const addCustomer = async (e: FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    await db.customers.put({
      id: uid('cust'),
      name: cName.trim(),
      phone: cPhone.trim(),
      note: cNote.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    setCName('');
    setCPhone('');
    setCNote('');
    showToast('Customer save ho gaya');
  };

  const markBillPaid = async (bill: BillItem) => {
    await db.bills.update(bill.id, { paid: bill.total });
    await logActivity({
      kind: 'business',
      action: `${bill.billNumber} Paid mark hua`,
      detail: `${bill.customerName} · ${formatINR(bill.total)}`,
      page: 'business',
    });
    showToast(`${bill.billNumber} full paid mark ho gaya!`);
  };

  const earnings = useMemo(() => {
    const curMonth = monthKey(new Date().toISOString());
    const nonQuotes = bills.filter((b) => b.type !== 'Quotation');
    const todayBills = nonQuotes.filter((b) => isToday(b.date));
    const monthBills = nonQuotes.filter((b) => monthKey(b.date) === curMonth);
    const allBillsTotal = nonQuotes.reduce((s, b) => s + b.total, 0);

    // Build last 7 days bar data
    const last7: Array<{ label: string; amount: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const sum = nonQuotes
        .filter((b) => b.date.slice(0, 10) === key)
        .reduce((s, b) => s + b.total, 0);
      last7.push({
        label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        amount: sum,
      });
    }
    const max7 = Math.max(100, ...last7.map((x) => x.amount));

    return {
      today: todayBills.reduce((s, b) => s + b.total, 0),
      month: monthBills.reduce((s, b) => s + b.total, 0),
      allTime: allBillsTotal,
      due: nonQuotes.reduce((s, b) => s + Math.max(0, b.total - b.paid), 0),
      dueBills: nonQuotes.filter((b) => b.total > b.paid),
      last7,
      max7,
    };
  }, [bills]);

  const activeCustomerHistory = useMemo(() => {
    if (!activeCust) return [];
    return records.filter(
      (r) =>
        r.customerId === activeCust.id ||
        r.name.toLowerCase() === activeCust.name.toLowerCase(),
    );
  }, [activeCust, records]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 no-print">
        <button onClick={() => setTab('bill')} className={tab === 'bill' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}>
          <ReceiptIndianRupee className="w-4 h-4" /> Bill / Receipt / Quote
        </button>
        <button onClick={() => setTab('rates')} className={tab === 'rates' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}>
          <Tag className="w-4 h-4" /> Rate List ({rates.length})
        </button>
        <button onClick={() => setTab('customers')} className={tab === 'customers' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}>
          <Users className="w-4 h-4" /> Customers ({customers.length})
        </button>
        <button onClick={() => setTab('report')} className={tab === 'report' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}>
          <TrendingUp className="w-4 h-4" /> Kamai Report
        </button>
      </div>

      {tab === 'bill' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 no-print">
          <div className="xl:col-span-8 glass-panel rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Dukan / Shop Naam</label>
                <input className="input-field" value={shopName} onChange={(e) => setShopName(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Document Type</label>
                <select className="input-field" value={billType} onChange={(e) => setBillType(e.target.value as BillType)}>
                  <option value="Bill">Bill (Invoice)</option>
                  <option value="Receipt">Receipt (Raseed)</option>
                  <option value="Quotation">Quotation (Estimate)</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Tareekh</label>
                <input type="date" className="input-field" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Saved Customer</label>
                <select className="input-field" value={selectedCustId} onChange={(e) => selectCustomer(e.target.value)}>
                  <option value="">-- Naya / Walk-in --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Customer Naam</label>
                <input className="input-field" value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="Naam" />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Phone</label>
                <input className="input-field" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="98XXXXXXXX" />
              </div>
            </div>

            {/* Line Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">Items</label>
                <button
                  type="button"
                  onClick={() => setLines((p) => [...p, { description: '', qty: 1, rate: 0, amount: 0 }])}
                  className="text-xs text-cyan-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Item Jodein
                </button>
              </div>

              {lines.map((line, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center bg-slate-900/60 p-2 rounded-xl border border-slate-800">
                  <div className="col-span-12 sm:col-span-5 space-y-1">
                    <select
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-cyan-200"
                      value=""
                      onChange={(e) => pickRateForLine(i, e.target.value)}
                    >
                      <option value="">Rate list se bharein...</option>
                      {rates.map((r) => (
                        <option key={r.id} value={r.id}>{r.task} — ₹{r.price}</option>
                      ))}
                    </select>
                    <input
                      className="input-field !min-h-[36px] text-xs"
                      placeholder="Item vivran..."
                      value={line.description}
                      onChange={(e) => updateLine(i, { description: e.target.value })}
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <input
                      type="number"
                      min={1}
                      className="input-field !min-h-[36px] text-xs text-center"
                      value={line.qty}
                      onChange={(e) => updateLine(i, { qty: Number(e.target.value) })}
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <input
                      type="number"
                      min={0}
                      className="input-field !min-h-[36px] text-xs text-right"
                      value={line.rate}
                      onChange={(e) => updateLine(i, { rate: Number(e.target.value) })}
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2 text-right font-semibold text-sm text-emerald-300">
                    {formatINR(line.qty * line.rate)}
                  </div>
                  <div className="col-span-1 text-right">
                    <button
                      onClick={() => setLines((p) => (p.length > 1 ? p.filter((_, idx) => idx !== i) : p))}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Discount (₹)</label>
                <input type="number" min={0} className="input-field" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Paid Amount (₹)</label>
                <input type="number" min={0} className="input-field" placeholder={String(total)} value={paid} onChange={(e) => setPaid(e.target.value)} />
              </div>
              <div className="flex flex-col justify-end text-right">
                <div className="text-xs text-slate-400">Subtotal: {formatINR(subtotal)}</div>
                <div className="text-2xl font-bold text-emerald-300 font-display">Total: {formatINR(total)}</div>
              </div>
            </div>

            <input className="input-field text-xs" value={billNote} onChange={(e) => setBillNote(e.target.value)} placeholder="Footer note" />

            <div className="flex flex-wrap justify-end gap-2">
              <button onClick={() => saveAndOptionallyPrintBill(false)} className="btn-secondary">
                Save Only
              </button>
              <button onClick={() => saveAndOptionallyPrintBill(true)} className="btn-primary">
                <Printer className="w-4 h-4" /> Save & Print {billType}
              </button>
            </div>
          </div>

          <div className="xl:col-span-4 glass-panel rounded-2xl p-4 space-y-3">
            <h4 className="font-bold text-white font-display text-sm">Haal ke Bills</h4>
            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
              {bills.length === 0 ? (
                <p className="text-xs text-slate-500">Abhi koi bill nahi bana hai.</p>
              ) : (
                bills.slice(0, 15).map((b) => (
                  <div key={b.id} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-cyan-300">{b.billNumber} · {b.type}</div>
                      <div className="text-sm font-medium text-white truncate">{b.customerName}</div>
                      <div className="text-[11px] text-slate-500">{formatDate(b.date)}</div>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <div className="text-sm font-bold text-emerald-300">{formatINR(b.total)}</div>
                      <button
                        onClick={() => {
                          setPrintBill(b);
                          setTimeout(() => window.print(), 150);
                        }}
                        className="text-[11px] text-cyan-300 hover:underline cursor-pointer"
                      >
                        Reprint
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'rates' && (
        <div className="glass-panel rounded-2xl p-5 space-y-4 no-print">
          <form onSubmit={addRate} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input className="input-field sm:col-span-5" placeholder="Task naam (e.g. Spiral Binding)" value={rTask} onChange={(e) => setRTask(e.target.value)} required />
            <input className="input-field sm:col-span-2" placeholder="Unit (page/copy)" value={rUnit} onChange={(e) => setRUnit(e.target.value)} />
            <input type="number" className="input-field sm:col-span-2" placeholder="Rate ₹" value={rPrice} onChange={(e) => setRPrice(e.target.value)} required />
            <select className="input-field sm:col-span-2" value={rCat} onChange={(e) => setRCat(e.target.value)}>
              {['Photo', 'ID Copy', 'Print', 'PDF', 'Form', 'Letters', 'Job', 'Other'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <button type="submit" className="btn-primary sm:col-span-1 !px-2"><Plus className="w-4 h-4" /></button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {rates.map((r) => (
              <div key={r.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white truncate">{r.task}</div>
                  <div className="text-[11px] text-slate-400">{r.category} · per {r.unit}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-emerald-300">{formatINR(r.price)}</span>
                  <button onClick={() => db.rates.delete(r.id)} className="text-rose-400 hover:text-rose-300 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 no-print">
          <div className="lg:col-span-6 glass-panel rounded-2xl p-5 space-y-4">
            <form onSubmit={addCustomer} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input className="input-field" placeholder="Customer Naam *" value={cName} onChange={(e) => setCName(e.target.value)} required />
              <input className="input-field" placeholder="Phone Number" value={cPhone} onChange={(e) => setCPhone(e.target.value)} />
              <input className="input-field sm:col-span-2" placeholder="Note (Optional)" value={cNote} onChange={(e) => setCNote(e.target.value)} />
              <button type="submit" className="btn-primary sm:col-span-2"><Plus className="w-4 h-4" /> Add Customer</button>
            </form>

            <div className="space-y-2 max-h-96 overflow-y-auto">
              {customers.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setActiveCust(c)}
                  className={`w-full text-left p-3 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                    activeCust?.id === c.id
                      ? 'bg-cyan-500/15 border-cyan-400'
                      : 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div>
                    <div className="font-semibold text-white text-sm">{c.name}</div>
                    <div className="text-xs text-slate-400">{c.phone || 'No phone'}</div>
                  </div>
                  <Trash2
                    className="w-4 h-4 text-rose-400"
                    onClick={(e) => {
                      e.stopPropagation();
                      db.customers.delete(c.id);
                      if (activeCust?.id === c.id) setActiveCust(null);
                    }}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 glass-panel rounded-2xl p-5">
            <h4 className="font-bold text-white font-display mb-3">
              {activeCust ? `${activeCust.name} — Purane Kaam` : 'Customer chunein history dekhne ke liye'}
            </h4>
            {activeCust && activeCustomerHistory.length === 0 && (
              <p className="text-sm text-slate-400">Is customer ka abhi koi record nahi mila.</p>
            )}
            <div className="space-y-2">
              {activeCustomerHistory.map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-mono text-cyan-300">{r.jobNumber} · {formatDate(r.date)}</div>
                    <div className="text-sm text-white">{r.task}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-400">{r.status}</div>
                    <div className="text-sm font-bold text-emerald-300">{formatINR(r.amount)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'report' && (
        <div className="space-y-4 no-print">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-slate-400">Aaj ki Kamai</div>
              <div className="text-2xl font-bold text-cyan-300 font-display mt-1">{formatINR(earnings.today)}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-slate-400">Is Mahine ki Kamai</div>
              <div className="text-2xl font-bold text-emerald-300 font-display mt-1">{formatINR(earnings.month)}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-slate-400">Total Bills</div>
              <div className="text-2xl font-bold text-white font-display mt-1">{formatINR(earnings.allTime)}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-slate-400">Baaki (Due)</div>
              <div className="text-2xl font-bold text-amber-300 font-display mt-1">{formatINR(earnings.due)}</div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h4 className="font-bold text-white font-display text-sm">Pichhle 7 Din ki Kamai</h4>
            <div className="grid grid-cols-7 gap-2 items-end h-40 pt-4">
              {earnings.last7.map((d, i) => {
                const pct = Math.max(4, Math.round((d.amount / earnings.max7) * 100));
                return (
                  <div key={i} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[10px] text-cyan-300 font-medium">
                      {d.amount > 0 ? `₹${Math.round(d.amount)}` : ''}
                    </span>
                    <div
                      className="w-full max-w-[44px] rounded-t-lg bg-gradient-to-t from-cyan-600/80 to-cyan-300/90 transition-all"
                      style={{ height: `${pct}%` }}
                      title={`${d.label}: ${formatINR(d.amount)}`}
                    />
                    <span className="text-[11px] text-slate-400">{d.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {earnings.dueBills.length > 0 && (
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <h4 className="font-bold text-amber-300 font-display text-sm">Baaki (Due) Bills</h4>
              <div className="space-y-2">
                {earnings.dueBills.map((b) => (
                  <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-900/70 border border-amber-500/25">
                    <div>
                      <div className="text-xs font-mono text-cyan-300">{b.billNumber} · {formatDate(b.date)}</div>
                      <div className="text-sm text-white font-medium">{b.customerName}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-amber-300">Due: {formatINR(b.total - b.paid)}</span>
                      <button onClick={() => markBillPaid(b)} className="btn-primary !min-h-[34px] !py-1 text-xs">
                        Mark Paid
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="glass-panel rounded-2xl p-4 flex items-center justify-between">
            <div className="text-sm text-slate-300">Sab bills aur receipts CSV mein download karein.</div>
            <button
              onClick={() => {
                downloadBlob(new Blob([billsToCsv(bills)], { type: 'text/csv;charset=utf-8;' }), `lakshya-bills-${todayInputDate()}.csv`);
                showToast('Bills CSV download ho gaya!');
              }}
              className="btn-primary text-sm"
              disabled={bills.length === 0}
            >
              <Download className="w-4 h-4" /> Export Bills CSV
            </button>
          </div>
        </div>
      )}

      {/* Printable Bill */}
      {printBill && (
        <div className="hidden print:block print-surface">
          <div style={{ width: '210mm', padding: '18mm', background: '#fff', color: '#000', fontFamily: 'Inter, sans-serif' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #000', paddingBottom: '12px' }}>
              <div>
                <h1 style={{ fontSize: '24px', fontWeight: 800, margin: 0 }}>{shopName}</h1>
                <div style={{ fontSize: '12px', color: '#444' }}>{printBill.type.toUpperCase()}</div>
              </div>
              <div style={{ textAlign: 'right', fontSize: '12px' }}>
                <div><strong>No:</strong> {printBill.billNumber}</div>
                <div><strong>Date:</strong> {formatDate(printBill.date)}</div>
              </div>
            </div>

            <div style={{ margin: '14px 0', fontSize: '13px' }}>
              <strong>Customer:</strong> {printBill.customerName} {printBill.customerPhone ? `(${printBill.customerPhone})` : ''}
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #000', background: '#f1f5f9' }}>
                  <th style={{ textAlign: 'left', padding: '8px' }}>#</th>
                  <th style={{ textAlign: 'left', padding: '8px' }}>Item / Kaam</th>
                  <th style={{ textAlign: 'center', padding: '8px' }}>Qty</th>
                  <th style={{ textAlign: 'right', padding: '8px' }}>Rate</th>
                  <th style={{ textAlign: 'right', padding: '8px' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {printBill.items.map((it, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #cbd5e1' }}>
                    <td style={{ padding: '8px' }}>{idx + 1}</td>
                    <td style={{ padding: '8px' }}>{it.description}</td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>{it.qty}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>₹{it.rate}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>₹{it.amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={{ marginTop: '14px', textAlign: 'right', fontSize: '14px', lineHeight: 1.8 }}>
              <div>Subtotal: ₹{printBill.subtotal}</div>
              {printBill.discount > 0 && <div>Discount: −₹{printBill.discount}</div>}
              <div style={{ fontSize: '18px', fontWeight: 800 }}>Total: ₹{printBill.total}</div>
              <div>Paid: ₹{printBill.paid} · Due: ₹{Math.max(0, printBill.total - printBill.paid)}</div>
            </div>

            {printBill.note && (
              <div style={{ marginTop: '28px', paddingTop: '10px', borderTop: '1px dashed #999', fontSize: '12px', textAlign: 'center' }}>
                {printBill.note}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
