import { Printer, ShieldCheck, Camera, ExternalLink, HardDrive, Smartphone } from 'lucide-react';

export function Guide() {
  return (
    <div className="space-y-5 max-w-4xl">
      <section className="glass-panel rounded-2xl p-6 space-y-3 border border-cyan-500/25">
        <h2 className="text-2xl font-bold text-white font-display">Lakshya Print Hub — Hinglish User Guide</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Yeh website poori tarah aapke computer/phone ke browser mein chalti hai. Koi document internet ya server par upload nahi hota.
          Install karne ke baad yeh bina internet (offline) bhi chalegi.
        </p>
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-100">
          ⚠️ Koi bhi AI chat aapke printer ko seedha nahi chala sakti. File taiyaar hogi, <strong>Print button aap dabayenge</strong>.
        </div>
      </section>

      <section className="glass-panel rounded-2xl p-6 space-y-4">
        <h3 className="font-bold text-white font-display text-lg flex items-center gap-2">
          <Printer className="w-5 h-5 text-cyan-300" /> HP Smart Tank 670 — Pehli Baar Setup
        </h3>
        <ol className="list-decimal list-inside space-y-2 text-sm text-slate-300 leading-relaxed">
          <li>Box ki setup guide ke hisaab se printhead aur ink daalein. Har rang sahi tank mein bharein.</li>
          <li>A4 paper tray mein rakhein aur printer ON karein.</li>
          <li>Computer ya phone par HP ka app (HP Smart / ab HP app) install karein.</li>
          <li>App mein printer jodein. Computer aur printer ek hi Wi-Fi par hone chahiye.</li>
          <li>Ek test page print karke check karein.</li>
        </ol>
        <a
          href="https://hp.com/in-en/shop/hp-smart-tank-670-all-in-one-6uu48a.html"
          target="_blank"
          rel="noreferrer"
          className="text-xs text-cyan-300 hover:underline inline-flex items-center gap-1"
        >
          HP Smart Tank 670 official details <ExternalLink className="w-3 h-3" />
        </a>
      </section>

      <section className="glass-panel rounded-2xl p-6 space-y-4">
        <h3 className="font-bold text-white font-display text-lg flex items-center gap-2">
          <Camera className="w-5 h-5 text-violet-300" /> Passport Photo Print Karne ka Sahi Tarika
        </h3>
        <ol className="list-decimal list-inside space-y-2 text-sm text-slate-300 leading-relaxed">
          <li>Glossy photo paper (4×6 inch) tray mein rakhein — chamakdaar side par print aana chahiye (tray ke nishaan dekhein).</li>
          <li><strong>Photo Studio</strong> mein photo upload karein, crop/zoom set karein, aur copies (3–30) chunein.</li>
          <li><strong>Print Now</strong> dabayein.</li>
          <li>Print window mein: Paper size <strong>4×6</strong>, Paper type <strong>Photo</strong>, Quality <strong>Best</strong> chunein.</li>
          <li><strong>Scale 100% ya &quot;Actual size&quot;</strong> rakhein. &quot;Fit to page&quot; se size bigad jata hai.</li>
          <li>Pehli baar ek photo scale se naapein: <strong>35 × 45 mm</strong>. Agar thoda farq aaye to <em>Print Calibration</em> tab use karein.</li>
        </ol>
        <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-700 text-xs text-slate-300 space-y-1">
          <div className="font-semibold text-white">Indian Passport Photo Rules:</div>
          <div>Safed background, rangeen photo, chehra 80–85%, aankhein khuli. Online upload ke liye 630×810 px. Photo ko software se badalna mana hai.</div>
          <a
            href="https://eoiyerevan.gov.in/pdf/Guidelines%20for%20ICAO%20Compliant%20Photographs%20for%20Passport%20Applications.pdf"
            target="_blank"
            rel="noreferrer"
            className="text-cyan-300 hover:underline inline-flex items-center gap-1 pt-1"
          >
            Indian Embassy Guideline PDF <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="glass-panel rounded-2xl p-5 space-y-2.5">
          <h3 className="font-bold text-white font-display flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" /> Privacy aur Suraksha
          </h3>
          <ul className="text-xs text-slate-300 space-y-1.5 leading-relaxed list-disc list-inside">
            <li>Aadhaar, PAN, medical files aapke browser mein hi rahengi.</li>
            <li>Computer par login password zaroor rakhein.</li>
            <li><strong>PIN lock</strong> sirf screen chhupata hai; encryption ke liye <strong>Encrypted Backup</strong> use karein.</li>
            <li><strong>Har hafte</strong> ek backup file download karein (7 din par banner yaad dilayega).</li>
          </ul>
        </section>

        <section className="glass-panel rounded-2xl p-5 space-y-2.5">
          <h3 className="font-bold text-white font-display flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-sky-400" /> Install (App jaisa Icon)
          </h3>
          <ul className="text-xs text-slate-300 space-y-1.5 leading-relaxed list-disc list-inside">
            <li>Chrome ya Edge mein website kholein.</li>
            <li>Address bar mein <strong>Install</strong> icon (ya Menu → Install app) par click karein.</li>
            <li>Desktop/phone home screen par icon ban jayega aur bina internet bhi chalega.</li>
          </ul>
        </section>
      </div>

      <section className="glass-panel rounded-2xl p-5 space-y-2">
        <h3 className="font-bold text-white font-display flex items-center gap-2">
          <HardDrive className="w-5 h-5 text-amber-300" /> Record Register, Recent History & Quick Search
        </h3>
        <p className="text-xs text-slate-300 leading-relaxed">
          Photo Studio, ID Copy, PDF Tools, Letters, Resume, aur Bills ke kaam apne aap Record Register (JOB-0001...) aur{' '}
          <strong>Recent History</strong> timeline mein save ho jate hain. Jo kaam Claude chat mein bana ho, use upar{' '}
          <strong>Add Entry</strong> button se &quot;Claude&quot; source ke saath jod dein. Kisi bhi screen, document ya job ko turant dhoondhne ke liye{' '}
          <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700">Ctrl+K</kbd> /{' '}
          <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700">⌘K</kbd> dabayein.
        </p>
      </section>
    </div>
  );
}
