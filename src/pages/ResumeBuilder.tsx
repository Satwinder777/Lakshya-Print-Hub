import { useRef, useState } from 'react';
import { Printer, Briefcase, BookOpen, Mail, Upload } from 'lucide-react';
import { createRecord } from '../db/database';
import { readFileAsDataUrl } from '../utils/format';
import { useToast } from '../components/Toast';

export function ResumeBuilder() {
  const { showToast } = useToast();
  const photoRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'resume' | 'cover' | 'project'>('resume');
  const [accent, setAccent] = useState('#0f766e');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  // Resume state
  const [fullName, setFullName] = useState('Ramesh Kumar');
  const [role, setRole] = useState('Office Assistant / Computer Operator');
  const [phone, setPhone] = useState('+91 98765 43210');
  const [email, setEmail] = useState('ramesh@example.com');
  const [address, setAddress] = useState('Ludhiana, Punjab');
  const [summary, setSummary] = useState('Mehanti aur zimmedar candidate jise MS Office, Hindi/English typing, aur customer service ka anubhav hai.');
  const [education, setEducation] = useState('B.A. — Panjab University (2022)\n12th (CBSE) — 2019\n10th (CBSE) — 2017');
  const [experience, setExperience] = useState('Computer Operator, ABC Enterprises (2022–2025)\n- Daily billing, document typing aur data entry.');
  const [skills, setSkills] = useState('MS Word, Excel, Hindi & English Typing, Tally Prime, Internet & Email');
  const [languages, setLanguages] = useState('Hindi, Punjabi, English');

  // Cover letter state
  const [company, setCompany] = useState('ABC Company Pvt. Ltd.');
  const [coverBody, setCoverBody] = useState(
    'I am writing to apply for the position advertised by your organization. With my background in computer operations, documentation, and customer handling, I am confident I can contribute effectively to your team.\n\nPlease find my resume attached for your consideration. I look forward to hearing from you.',
  );

  // Project Cover Page state
  const [schoolName, setSchoolName] = useState('GOVT. SR. SEC. SCHOOL');
  const [projectTitle, setProjectTitle] = useState('ENVIRONMENT & RENEWABLE ENERGY');
  const [subject, setSubject] = useState('Science / Social Studies');
  const [className, setClassName] = useState('Class XII — Section A');
  const [rollNo, setRollNo] = useState('24');
  const [teacherName, setTeacherName] = useState('Mrs. Sharma');
  const [session, setSession] = useState('2026–2027');

  const handlePrint = async () => {
    const label = mode === 'resume' ? 'Resume' : mode === 'cover' ? 'Cover Letter' : 'Project Cover Page';
    await createRecord({
      name: fullName || 'Student',
      task: label,
      copies: 1,
      source: 'Panel',
      status: 'Printed',
      activityKind: 'resume',
      activityPage: 'resume',
    });
    showToast(`${label} Print window khul rahi hai!`);
    setTimeout(() => window.print(), 150);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 no-print">
        <button onClick={() => setMode('resume')} className={mode === 'resume' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}>
          <Briefcase className="w-4 h-4" /> Resume / Biodata
        </button>
        <button onClick={() => setMode('cover')} className={mode === 'cover' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}>
          <Mail className="w-4 h-4" /> Cover Letter
        </button>
        <button onClick={() => setMode('project')} className={mode === 'project' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}>
          <BookOpen className="w-4 h-4" /> Project / Assignment Cover
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Form Controls */}
        <div className="xl:col-span-5 glass-panel rounded-2xl p-4 space-y-3 no-print">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-white font-display">Details Bharein</h3>
            <div className="flex gap-1.5">
              {['#0f766e', '#1d4ed8', '#7c3aed', '#1e293b', '#be123c'].map((col) => (
                <button
                  key={col}
                  onClick={() => setAccent(col)}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer ${accent === col ? 'border-white scale-110' : 'border-transparent'}`}
                  style={{ background: col }}
                />
              ))}
            </div>
          </div>

          {mode !== 'project' ? (
            <>
              <input className="input-field" placeholder="Poora Naam" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              <input className="input-field" placeholder="Role / Job Title" value={role} onChange={(e) => setRole(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <input className="input-field" placeholder="Mobile" value={phone} onChange={(e) => setPhone(e.target.value)} />
                <input className="input-field" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <input className="input-field" placeholder="City / Address" value={address} onChange={(e) => setAddress(e.target.value)} />
              {mode === 'resume' ? (
                <>
                  <textarea rows={2} className="input-field text-sm" placeholder="Career Objective / Summary" value={summary} onChange={(e) => setSummary(e.target.value)} />
                  <textarea rows={3} className="input-field text-sm" placeholder="Education (ek line per degree)" value={education} onChange={(e) => setEducation(e.target.value)} />
                  <textarea rows={3} className="input-field text-sm" placeholder="Work Experience" value={experience} onChange={(e) => setExperience(e.target.value)} />
                  <input className="input-field text-sm" placeholder="Skills" value={skills} onChange={(e) => setSkills(e.target.value)} />
                  <input className="input-field text-sm" placeholder="Languages" value={languages} onChange={(e) => setLanguages(e.target.value)} />
                </>
              ) : (
                <>
                  <input className="input-field" placeholder="Company Name" value={company} onChange={(e) => setCompany(e.target.value)} />
                  <textarea rows={7} className="input-field text-sm" value={coverBody} onChange={(e) => setCoverBody(e.target.value)} />
                </>
              )}
            </>
          ) : (
            <>
              <input className="input-field" placeholder="School / College Name" value={schoolName} onChange={(e) => setSchoolName(e.target.value)} />
              <input className="input-field" placeholder="Project / Assignment Title" value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} />
              <input className="input-field" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
              <input className="input-field" placeholder="Student Name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <input className="input-field" placeholder="Class" value={className} onChange={(e) => setClassName(e.target.value)} />
                <input className="input-field" placeholder="Roll No." value={rollNo} onChange={(e) => setRollNo(e.target.value)} />
              </div>
              <input className="input-field" placeholder="Submitted To (Teacher)" value={teacherName} onChange={(e) => setTeacherName(e.target.value)} />
              <input className="input-field" placeholder="Session" value={session} onChange={(e) => setSession(e.target.value)} />
            </>
          )}

          <input
            ref={photoRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setPhotoUrl(await readFileAsDataUrl(f));
              if (photoRef.current) photoRef.current.value = '';
            }}
          />
          {mode === 'resume' && (
            <div className="flex gap-2">
              <button onClick={() => photoRef.current?.click()} className="btn-secondary flex-1 text-xs">
                <Upload className="w-3.5 h-3.5" /> {photoUrl ? 'Photo Badlein' : 'Resume Photo (Optional)'}
              </button>
              {photoUrl && (
                <button onClick={() => setPhotoUrl(null)} className="btn-secondary text-xs text-rose-300">Hatayein</button>
              )}
            </div>
          )}

          <button onClick={handlePrint} className="btn-primary w-full">
            <Printer className="w-4 h-4" /> Print / Save as PDF
          </button>
        </div>

        {/* Printable Preview */}
        <div className="xl:col-span-7">
          <div className="print-surface paper-preview rounded-xl overflow-hidden text-slate-900" style={{ minHeight: '640px' }}>
            {mode === 'resume' && (
              <div>
                <div className="p-7 text-white flex items-center justify-between gap-4" style={{ background: accent }}>
                  <div>
                    <h1 className="text-3xl font-bold">{fullName}</h1>
                    <p className="text-sm opacity-90 mt-0.5">{role}</p>
                    <p className="text-xs opacity-85 mt-3">
                      {phone} · {email} · {address}
                    </p>
                  </div>
                  {photoUrl && (
                    <img
                      src={photoUrl}
                      alt={fullName}
                      className="w-20 h-24 object-cover rounded-lg border-2 border-white/80 shrink-0"
                    />
                  )}
                </div>
                <div className="p-7 space-y-5 text-sm">
                  <section>
                    <h2 className="text-xs font-bold uppercase tracking-widest mb-1.5" style={{ color: accent }}>Objective</h2>
                    <p className="text-slate-700 leading-relaxed">{summary}</p>
                  </section>
                  <section>
                    <h2 className="text-xs font-bold uppercase tracking-widest mb-1.5" style={{ color: accent }}>Education</h2>
                    <div className="whitespace-pre-line text-slate-800 leading-relaxed">{education}</div>
                  </section>
                  <section>
                    <h2 className="text-xs font-bold uppercase tracking-widest mb-1.5" style={{ color: accent }}>Experience</h2>
                    <div className="whitespace-pre-line text-slate-800 leading-relaxed">{experience}</div>
                  </section>
                  <section>
                    <h2 className="text-xs font-bold uppercase tracking-widest mb-1.5" style={{ color: accent }}>Skills</h2>
                    <div className="flex flex-wrap gap-1.5">
                      {skills.split(',').map((s) => s.trim()).filter(Boolean).map((s) => (
                        <span key={s} className="px-2.5 py-1 rounded text-xs font-medium bg-slate-100 border border-slate-300">
                          {s}
                        </span>
                      ))}
                    </div>
                  </section>
                  <section>
                    <h2 className="text-xs font-bold uppercase tracking-widest mb-1.5" style={{ color: accent }}>Languages</h2>
                    <p className="text-slate-800">{languages}</p>
                  </section>
                </div>
              </div>
            )}

            {mode === 'cover' && (
              <div className="p-10 space-y-6 text-sm leading-relaxed">
                <div className="border-b-2 pb-4" style={{ borderColor: accent }}>
                  <h1 className="text-2xl font-bold" style={{ color: accent }}>{fullName}</h1>
                  <p className="text-slate-600 text-xs mt-1">{phone} · {email} · {address}</p>
                </div>
                <div className="text-slate-700">
                  <div>To,</div>
                  <div className="font-semibold">The Hiring Manager</div>
                  <div>{company}</div>
                </div>
                <div className="font-bold">Subject: Application for {role}</div>
                <div className="whitespace-pre-line text-slate-800">{coverBody}</div>
                <div className="pt-6">
                  <div>Sincerely,</div>
                  <div className="font-bold mt-4">{fullName}</div>
                </div>
              </div>
            )}

            {mode === 'project' && (
              <div className="p-10 h-full min-h-[640px] flex flex-col justify-between text-center border-[10px]" style={{ borderColor: accent }}>
                <div>
                  <div className="text-xs font-bold uppercase tracking-[0.25em] text-slate-500">Academic Session {session}</div>
                  <h1 className="text-2xl font-extrabold mt-2" style={{ color: accent }}>{schoolName}</h1>
                  <div className="w-24 h-1 mx-auto mt-3" style={{ background: accent }} />
                </div>

                <div className="space-y-4 my-12">
                  <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">{subject} Project</div>
                  <h2 className="text-3xl font-black text-slate-900 leading-tight px-4">{projectTitle}</h2>
                </div>

                <div className="grid grid-cols-2 gap-6 text-left border-t-2 pt-6 text-sm" style={{ borderColor: accent }}>
                  <div>
                    <div className="text-xs uppercase text-slate-500 font-semibold">Submitted By</div>
                    <div className="font-bold text-lg text-slate-900 mt-1">{fullName}</div>
                    <div>{className}</div>
                    <div>Roll No: {rollNo}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs uppercase text-slate-500 font-semibold">Submitted To</div>
                    <div className="font-bold text-lg text-slate-900 mt-1">{teacherName}</div>
                    <div>{subject} Department</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
