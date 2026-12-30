import type { RateItem } from '../types';

export const DEFAULT_RATES: Array<Omit<RateItem, 'id'>> = [
  { task: 'Passport Photo (6 copies, 4×6)', unit: 'sheet', price: 60, category: 'Photo' },
  { task: 'Passport Photo (8 copies, 4×6)', unit: 'sheet', price: 80, category: 'Photo' },
  { task: 'Passport Photo (30 copies, A4)', unit: 'sheet', price: 150, category: 'Photo' },
  { task: '4×6 Glossy Photo Print', unit: 'photo', price: 30, category: 'Photo' },
  { task: 'ID Copy (Aage-Peeche A4 B/W)', unit: 'page', price: 10, category: 'ID Copy' },
  { task: 'ID Copy (Aage-Peeche A4 Color)', unit: 'page', price: 20, category: 'ID Copy' },
  { task: 'A4 Print (B/W)', unit: 'page', price: 5, category: 'Print' },
  { task: 'A4 Print (Color)', unit: 'page', price: 15, category: 'Print' },
  { task: 'Scan to PDF', unit: 'page', price: 10, category: 'PDF' },
  { task: 'PDF Merge / Split / Compress', unit: 'job', price: 20, category: 'PDF' },
  { task: 'Form Photo + Signature Resize', unit: 'set', price: 30, category: 'Form' },
  { task: 'Letter / Application Typing', unit: 'page', price: 40, category: 'Letters' },
  { task: 'Resume / Biodata Design', unit: 'copy', price: 80, category: 'Job' },
  { task: 'Lamination (ID Card)', unit: 'card', price: 20, category: 'Other' },
  { task: 'Lamination (A4)', unit: 'page', price: 40, category: 'Other' },
];

export interface LetterTemplate {
  id: string;
  title: string;
  category: 'Application' | 'Leave Letter' | 'Bank Letter' | 'Complaint' | 'Affidavit';
  lang: 'hi' | 'en';
  fields: Array<{ key: string; label: string; placeholder: string; type?: 'text' | 'textarea' | 'date' }>;
  render: (values: Record<string, string>) => { heading: string; body: string };
}

export const LETTER_TEMPLATES: LetterTemplate[] = [
  {
    id: 'leave-hi',
    title: 'Chhutti ka Aavedan (Leave Application - Hindi)',
    category: 'Leave Letter',
    lang: 'hi',
    fields: [
      { key: 'toTitle', label: 'Kisko (To)', placeholder: 'श्रीमान प्रधानाचार्य महोदय / प्रबंधक महोदय' },
      { key: 'orgName', label: 'School / Office ka naam', placeholder: 'राजकीय वरिष्ठ माध्यमिक विद्यालय' },
      { key: 'city', label: 'Shehar', placeholder: 'जयपुर' },
      { key: 'date', label: 'Tareekh', placeholder: '', type: 'date' },
      { key: 'days', label: 'Kitne din ki chhutti', placeholder: '2 दिन (28/12/2026 से 29/12/2026 तक)' },
      { key: 'reason', label: 'Kaaran', placeholder: 'अस्वस्थ होने के कारण / आवश्यक घरेलू कार्य के कारण', type: 'textarea' },
      { key: 'name', label: 'Aapka Naam', placeholder: 'रमेश कुमार' },
      { key: 'designation', label: 'Kaksha / Pad / Emp ID', placeholder: 'कक्षा 10 / कर्मचारी संख्या 104' },
      { key: 'phone', label: 'Mobile Number', placeholder: '98XXXXXXXX' },
    ],
    render: (v) => ({
      heading: 'अवकाश प्रार्थना पत्र',
      body: `सेवा में,
${v.toTitle || 'श्रीमान महोदय'},
${v.orgName || '________________'},
${v.city || '________________'}

दिनांक: ${v.date || '____/____/2026'}

विषय: ${v.days || '___ दिन'} का अवकाश प्रदान करने हेतु प्रार्थना पत्र।

महोदय,
सविनय निवेदन है कि मैं ${v.name || '________________'} (${v.designation || '________________'}) हूँ। ${v.reason || 'आवश्यक कारणवश'} मैं उपस्थित होने में असमर्थ हूँ।

अतः आपसे विनम्र निवेदन है कि मुझे ${v.days || '___ दिन'} का अवकाश प्रदान करने की कृपा करें। इसके लिए मैं आपका सदैव आभारी रहूँगा/रहूँगी।

सधन्यवाद।

आपका/आपकी आज्ञाकारी,
${v.name || '________________'}
${v.designation || ''}
मोबाइल: ${v.phone || '________________'}`,
    }),
  },
  {
    id: 'bank-hi',
    title: 'Bank Patra (KYC / Passbook / ATM - Hindi)',
    category: 'Bank Letter',
    lang: 'hi',
    fields: [
      { key: 'bankName', label: 'Bank ka Naam', placeholder: 'स्टेट बैंक ऑफ इंडिया' },
      { key: 'branch', label: 'Branch / Shehar', placeholder: 'मुख्य शाखा, लुधियाना' },
      { key: 'date', label: 'Tareekh', placeholder: '', type: 'date' },
      { key: 'subject', label: 'Vishay', placeholder: 'केवाईसी (KYC) अपडेट / नया एटीएम कार्ड / मोबाइल नंबर लिंक करने हेतु' },
      { key: 'accountNo', label: 'Account Number', placeholder: 'XXXX XXXX XXXX' },
      { key: 'detail', label: 'Poora Vivran', placeholder: 'मेरा खाता आपकी शाखा में संचालित है। कृपया मेरे खाते में ... अपडेट करने की कृपा करें।', type: 'textarea' },
      { key: 'name', label: 'Khata Dharak ka Naam', placeholder: 'रमेश कुमार' },
      { key: 'phone', label: 'Mobile Number', placeholder: '98XXXXXXXX' },
    ],
    render: (v) => ({
      heading: 'बैंक प्रार्थना पत्र',
      body: `सेवा में,
श्रीमान शाखा प्रबंधक महोदय,
${v.bankName || '________________'},
${v.branch || '________________'}

दिनांक: ${v.date || '____/____/2026'}

विषय: ${v.subject || 'खाता संबंधी कार्य हेतु आवेदन।'}

महोदय,
सविनय निवेदन है कि मैं ${v.name || '________________'} आपकी शाखा का नियमित खाताधारक हूँ। मेरी खाता संख्या ${v.accountNo || '________________'} है।

${v.detail || 'निवेदन है कि आवश्यक कार्यवाही करते हुए मेरे आवेदन को पूर्ण करने की कृपा करें।'}

संलग्न दस्तावेज: आधार कार्ड / पैन कार्ड की स्व-प्रमाणित प्रति।

सधन्यवाद।

भवदीय,
${v.name || '________________'}
खाता संख्या: ${v.accountNo || '________________'}
मोबाइल: ${v.phone || '________________'}`,
    }),
  },
  {
    id: 'complaint-hi',
    title: 'Shikayat Patra (Complaint Letter - Hindi)',
    category: 'Complaint',
    lang: 'hi',
    fields: [
      { key: 'toTitle', label: 'Adhikari / Vibhag', placeholder: 'श्रीमान थानाध्यक्ष / नगर निगम आयुक्त' },
      { key: 'office', label: 'Karyalaya / Kshetra', placeholder: 'वार्ड संख्या 12, नगर निगम' },
      { key: 'date', label: 'Tareekh', placeholder: '', type: 'date' },
      { key: 'subject', label: 'Shikayat ka Vishay', placeholder: 'बिजली / पानी / सफाई / सड़क समस्या के संबंध में' },
      { key: 'detail', label: 'Samasya ka Vivran', placeholder: 'हमारे क्षेत्र में पिछले ... दिनों से यह समस्या बनी हुई है...', type: 'textarea' },
      { key: 'name', label: 'Naam', placeholder: 'रमेश कुमार' },
      { key: 'address', label: 'Pata', placeholder: 'मकान नं. __, मोहल्ला __' },
      { key: 'phone', label: 'Mobile Number', placeholder: '98XXXXXXXX' },
    ],
    render: (v) => ({
      heading: 'शिकायत पत्र',
      body: `सेवा में,
${v.toTitle || 'श्रीमान अधिकारी महोदय'},
${v.office || '________________'}

दिनांक: ${v.date || '____/____/2026'}

विषय: ${v.subject || '________________'} के संबंध में शिकायत।

महोदय,
मैं ${v.name || '________________'}, निवासी ${v.address || '________________'}, आपका ध्यान एक गंभीर समस्या की ओर आकर्षित करना चाहता/चाहती हूँ।

${v.detail || '________________'}

अतः आपसे विनम्र अनुरोध है कि इस विषय में शीघ्र आवश्यक कार्यवाही करके हमें राहत प्रदान करने की कृपा करें।

सधन्यवाद।

प्रार्थी,
${v.name || '________________'}
पता: ${v.address || '________________'}
मोबाइल: ${v.phone || '________________'}`,
    }),
  },
  {
    id: 'affidavit-hi',
    title: 'Shapath Patra (Affidavit Draft - Hindi)',
    category: 'Affidavit',
    lang: 'hi',
    fields: [
      { key: 'name', label: 'Naam', placeholder: 'रमेश कुमार' },
      { key: 'fatherName', label: 'Pita / Pati ka Naam', placeholder: 'श्री सुरेश कुमार' },
      { key: 'age', label: 'Aayu (Age)', placeholder: '32' },
      { key: 'address', label: 'Pata', placeholder: 'मकान नं. __, गाँव/शहर __' },
      { key: 'statement', label: 'Shapath ke Bindu', placeholder: '1. यह कि मैं भारत का नागरिक हूँ।\n2. यह कि ...', type: 'textarea' },
      { key: 'place', label: 'Sthan', placeholder: 'लुधियाना' },
      { key: 'date', label: 'Tareekh', placeholder: '', type: 'date' },
    ],
    render: (v) => ({
      heading: 'शपथ पत्र (AFFIDAVIT)',
      body: `मैं, ${v.name || '________________'}, पुत्र/पुत्री/पत्नी श्री ${v.fatherName || '________________'}, आयु लगभग ${v.age || '__'} वर्ष, निवासी ${v.address || '________________'}, सत्यनिष्ठा से निम्नलिखित शपथ पूर्वक बयान करता/करती हूँ:

${v.statement || '1. यह कि उपरोक्त नाम व पता मेरा सही व वास्तविक है।\n2. यह कि इस शपथ पत्र में दिए गए सभी तथ्य मेरी जानकारी के अनुसार सत्य हैं।'}

सत्यापन:
मैं सत्यापित करता/करती हूँ कि उपरोक्त कथन की विषय-वस्तु मेरे निजी ज्ञान एवं विश्वास के अनुसार पूर्णतः सत्य है और इसमें कुछ भी असत्य नहीं कहा गया है और न ही कुछ छुपाया गया है।

स्थान: ${v.place || '________________'}
दिनांक: ${v.date || '____/____/2026'}


हस्ताक्षर शपथकर्ता
(${v.name || '________________'})`,
    }),
  },
  {
    id: 'app-en',
    title: 'General Application (English)',
    category: 'Application',
    lang: 'en',
    fields: [
      { key: 'toTitle', label: 'To (Designation)', placeholder: 'The Manager / Principal / Officer' },
      { key: 'orgName', label: 'Organization / Office', placeholder: 'ABC Public School / Office' },
      { key: 'date', label: 'Date', placeholder: '', type: 'date' },
      { key: 'subject', label: 'Subject', placeholder: 'Request for issuance of certificate / document' },
      { key: 'body', label: 'Request Details', placeholder: 'With due respect, I would like to request...', type: 'textarea' },
      { key: 'name', label: 'Full Name', placeholder: 'Ramesh Kumar' },
      { key: 'phone', label: 'Mobile Number', placeholder: '98XXXXXXXX' },
    ],
    render: (v) => ({
      heading: 'APPLICATION',
      body: `To,
${v.toTitle || 'The Authority'},
${v.orgName || '________________'}

Date: ${v.date || '____/____/2026'}

Subject: ${v.subject || '________________'}

Respected Sir/Madam,

${v.body || 'I respectfully submit this application for your kind consideration and necessary action.'}

I shall be grateful to you for your prompt support.

Thanking you.

Yours faithfully,
${v.name || '________________'}
Phone: ${v.phone || '________________'}`,
    }),
  },
  {
    id: 'bank-en',
    title: 'Bank Request Letter (English)',
    category: 'Bank Letter',
    lang: 'en',
    fields: [
      { key: 'bankName', label: 'Bank Name', placeholder: 'State Bank of India' },
      { key: 'branch', label: 'Branch Name & City', placeholder: 'Main Branch' },
      { key: 'date', label: 'Date', placeholder: '', type: 'date' },
      { key: 'subject', label: 'Subject', placeholder: 'Request to update KYC / Mobile Number / Issue ATM Card' },
      { key: 'accountNo', label: 'Account Number', placeholder: 'XXXX XXXX XXXX' },
      { key: 'detail', label: 'Details', placeholder: 'I hold a savings account with your branch. Please update...', type: 'textarea' },
      { key: 'name', label: 'Account Holder Name', placeholder: 'Ramesh Kumar' },
      { key: 'phone', label: 'Mobile Number', placeholder: '98XXXXXXXX' },
    ],
    render: (v) => ({
      heading: 'BANK REQUEST LETTER',
      body: `To,
The Branch Manager,
${v.bankName || '________________'},
${v.branch || '________________'}

Date: ${v.date || '____/____/2026'}

Subject: ${v.subject || 'Account Update Request'}

Respected Sir/Madam,

I, ${v.name || '________________'}, hold account number ${v.accountNo || '________________'} at your branch.

${v.detail || 'I kindly request you to process the above request at the earliest.'}

Copies of my KYC documents (Aadhaar / PAN) are attached for verification.

Thanking you.

Sincerely,
${v.name || '________________'}
Account No: ${v.accountNo || '________________'}
Mobile: ${v.phone || '________________'}`,
    }),
  },
];

export const FORM_PRESETS = [
  { name: 'Govt Portal Photo (150×200 px)', width: 150, height: 200, maxKb: 50, minKb: 10, kind: 'photo' },
  { name: 'Govt Portal Signature (140×60 px)', width: 140, height: 60, maxKb: 20, minKb: 5, kind: 'signature' },
  { name: 'Indian Passport Upload (630×810 px)', width: 630, height: 810, maxKb: 250, minKb: 20, kind: 'photo' },
  { name: 'SSC / Railway Photo (3.5×4.5 cm)', width: 413, height: 531, maxKb: 50, minKb: 20, kind: 'photo' },
  { name: 'SSC / Railway Signature', width: 280, height: 120, maxKb: 20, minKb: 10, kind: 'signature' },
  { name: 'PAN Card Photo (NSDL/UTIITSL)', width: 213, height: 213, maxKb: 30, minKb: 10, kind: 'photo' },
  { name: 'PAN Card Signature', width: 400, height: 200, maxKb: 30, minKb: 10, kind: 'signature' },
  { name: 'UPSC Photo (350×350 px)', width: 350, height: 350, maxKb: 300, minKb: 20, kind: 'photo' },
  { name: 'UPSC Signature (350×150 px)', width: 350, height: 150, maxKb: 300, minKb: 20, kind: 'signature' },
];

export const PHOTO_PRESETS = [
  { id: 'passport-in', name: 'Indian Passport (35×45 mm)', widthMm: 35, heightMm: 45, note: 'Safed background, chehra 80–85%, upload 630×810 px' },
  { id: 'stamp', name: 'Stamp Size (25×30 mm)', widthMm: 25, heightMm: 30, note: 'Chhote forms aur ID cards ke liye' },
  { id: 'visa-us', name: 'US Visa (51×51 mm)', widthMm: 51, heightMm: 51, note: '2×2 inch square visa photo' },
  { id: 'visa-eu', name: 'Schengen / UK Visa (35×45 mm)', widthMm: 35, heightMm: 45, note: 'Apne visa niyam ek baar zaroor check karein' },
  { id: 'print-4x6', name: '4×6 Full Photo (102×152 mm)', widthMm: 101.6, heightMm: 152.4, note: 'Poori glossy photo print' },
  { id: 'custom', name: 'Custom Size (mm)', widthMm: 35, heightMm: 45, note: 'Apni chaudai aur unchai mm mein likhein' },
];

export const PAPER_SIZES = {
  '4x6': { name: '4×6 inch Glossy (101.6×152.4 mm)', widthMm: 101.6, heightMm: 152.4 },
  A4: { name: 'A4 Sheet (210×297 mm)', widthMm: 210, heightMm: 297 },
};
