// Reads Indian bank / card / UPI / wallet SMS and turns them into a draft entry.
// Pure function, no app state: parseSMS(text, { now }) -> { type, amount, merchant, method, kind, account, date, balance } | null
(function (root) {
  const AMT = String.raw`(?:rs\.?|inr|₹|rupees)\s*:?\s*([\d,]+(?:\.\d{1,2})?)`;
  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };

  const NOT_TXN = /\b(otp|one[\s-]?time\s*password|verification\s*code|do\s*not\s*share\s*(this|the)?\s*code)\b|\b(will be|to be|is due|due on|due date|payment due|min(imum)?\s*(amt|amount)\s*due|total\s*(amt|amount)\s*due|requested|request(ed)? money|collect request|is requesting|has requested|e-?mandate.*(registered|created)|pre-?approved|eligible|offer|cashback upto|win|apply now|get up to|loan of up to|upgrade)\b/i;
  const DEBIT = /\b(debited|debit(ed)?\s*(by|for|with)?|spent|paid|sent|withdrawn|withdrawal|purchase[d]?|txn of|transaction of|deducted|charged|used at|used for|transferred to|trf to|payment of .* (made|done|successful)|auto-?pay(ment)?|autodebit|si executed|mandate executed|emi .* (debited|deducted|paid))\b|\bdr\b|\bdebit\b/i;
  const CREDIT = /\b(credited|received|deposited|refund(ed)?|reversed|reversal|cashback (of|credited)|added to (your )?(wallet|a\/c|account)|cr\b)/i;

  function parseAmount(text) {
    const re = new RegExp(AMT, 'gi');
    let m;
    while ((m = re.exec(text))) {
      const before = text.slice(Math.max(0, m.index - 28), m.index).toLowerCase();
      if (/(avl|avail|available|a\/c|acct)?\s*(bal|balance|limit|lmt)[\s.:-]*(is|of|:)?\s*$/.test(before)) continue; // balances and limits
      if (/(due|outstanding)[\s.:-]*(amt|amount)?[\s.:-]*(is|of|:)?\s*$/.test(before)) continue;
      const v = parseFloat(m[1].replace(/,/g, ''));
      if (v > 0) return { value: Math.round(v * 100) / 100, index: m.index };
    }
    // "debited by 640.00" without a currency word
    const bare = text.match(/\b(?:debited|credited|spent|paid|sent|received)\s+(?:by|for|with|of)?\s*([\d,]+\.\d{1,2})\b/i);
    if (bare) return { value: parseFloat(bare[1].replace(/,/g, '')), index: bare.index };
    return null;
  }

  function balance(text) {
    const m = text.match(new RegExp(String.raw`(?:avl|avail(?:able)?|a\/c|acct)?\.?\s*(?:bal|balance)[\s.:-]*(?:is|of|:)?\s*` + AMT, 'i'));
    return m ? parseFloat(m[1].replace(/,/g, '')) : null;
  }

  function firstIndex(re, text) { const m = text.match(re); return m ? m.index : -1; }

  function parseDate(text, now) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const pick = (y, mo, d) => {
      if (y < 100) y += 2000;
      const dt = new Date(y, mo, d);
      if (dt.getMonth() !== mo || dt > today || today - dt > 400 * 86400000) return null;
      return dt;
    };
    let m, dt = null;
    // 30-11-2026, 30/11/26, 30.11.2026
    if ((m = text.match(/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})\b/))) dt = pick(+m[3], +m[2] - 1, +m[1]);
    // 2026-11-30
    if (!dt && (m = text.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/))) dt = pick(+m[1], +m[2] - 1, +m[3]);
    // 30-Nov-26, 30 Nov 2026, 30Nov26
    if (!dt && (m = text.match(/\b(\d{1,2})[-\s]?([A-Za-z]{3,4})[-\s,]*'?(\d{2,4})\b/)) && MONTHS[m[2].toLowerCase()] !== undefined) dt = pick(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
    // Nov 30, 2026
    if (!dt && (m = text.match(/\b([A-Za-z]{3,4})\s+(\d{1,2}),?\s+(\d{4})\b/)) && MONTHS[m[1].toLowerCase()] !== undefined) dt = pick(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
    dt = dt || today;
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  const STOP = String.raw`(?=\s+(?:on|via|ref|reference|upi|txn|transaction|avl|avail|available|bal|is|was|from|using|thru|through|dt|date|at\s+\d|for\s+(?:rs|inr|upi)|if|not|call|sms|info|has|have|been|successfully|-\s|\(|ending)\b|\s*[,;:(]|\.(?=\s|$)|\s*$|\s+\d{2}[-\/])`;
  const CLEAN = s => s
    .replace(/\b(vpa|upi|a\/c|ac|acct|account|mr|mrs|ms|m\/s|merchant|pos|ecom|imps|neft|rtgs|ref|no)\b\.?/gi, ' ')
    .replace(/[*xX]{2,}\d*/g, ' ').replace(/\b\d{6,}\b/g, ' ')
    .replace(/[^A-Za-z0-9&@.'\- ]/g, ' ').replace(/\s{2,}/g, ' ').trim()
    .replace(/^[-.\s]+|[-.\s]+$/g, '');

  const titleCase = n => n.split(' ').slice(0, 4).map(w => /\d/.test(w) ? w : w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ');

  function merchantOf(text, type) {
    const card = /\bcard\b/i.test(text);
    let tries = type === 'income'
      ? [/\b(?:from|by)\s+(?:vpa\s+)?([A-Za-z0-9&@.'\- ]{2,40}?)/i, /\binfo:?\s*([A-Za-z0-9&@.'\-\/ ]{2,40}?)/i]
      : [/\b(?:paid to|sent to|transferred to|trf to|payment to|to vpa|to)\s+(?:vpa\s+|m\/s\.?\s+)?([A-Za-z0-9&@.'\- ]{2,40}?)/i,
         /\b(?:at|@)\s+([A-Za-z0-9&.'\- ]{2,40}?)/i,
         /\b(?:towards|for)\s+([A-Za-z0-9&@.'\- ]{2,40}?)/i,
         /\binfo:?\s*([A-Za-z0-9&@.'\-\/ ]{2,40}?)/i];
    if (card && type !== 'income') tries = [tries[1], ...tries.filter((_, i) => i !== 1)]; // card SMS: "at MERCHANT" is the merchant
    for (const re of tries) {
      const m = text.match(new RegExp(re.source + STOP, 'i'));
      if (!m) continue;
      let name = m[1];
      const vpa = name.match(/([A-Za-z0-9.\-_]+)@[A-Za-z]+/);
      if (vpa) name = vpa[1].replace(/[._\-]?\d{3,}$/, '').replace(/[._\-]/g, ' ');
      name = CLEAN(name);
      if (/^(your|rs|inr|a c linked|dispute|block|call|report)\b|\b(dispute|unauthori[sz]ed|not you|linked to mobile)\b/i.test(name)) continue;
      if (name.length < 2 || /^(your|the|a|an|you|self|me|my|bank|card|wallet|account)$/i.test(name) || /^\d+$/.test(name)) continue;
      return titleCase(name);
    }
    // bare VPA anywhere
    const v = text.match(/\b([A-Za-z0-9.\-_]{3,})@(?:ok\w+|ybl|ibl|axl|paytm|upi|apl|icici|hdfcbank|sbi|kotak|axisbank|yesbank|fbl|idfcbank|ptyes|ptsbi|pthdfc|ptaxis|jio|waicici|waaxis|wahdfcbank|wasbi|\w+)\b/);
    if (v) return titleCase(CLEAN(v[1].replace(/[._\-]?\d{3,}$/, '').replace(/[._\-]/g, ' ')));
    return '';
  }

  function parseSMS(raw, opts = {}) {
    if (!raw) return null;
    const now = opts.now || new Date();
    const text = String(raw).replace(/\s+/g, ' ').trim();
    if (NOT_TXN.test(text) && !/\b(debited|credited|spent|withdrawn)\b/i.test(text)) return null;
    const amt = parseAmount(text);
    if (!amt) return null;
    const di = firstIndex(DEBIT, text), ci = firstIndex(CREDIT, text);
    if (di < 0 && ci < 0) return null;
    let type = di >= 0 && (ci < 0 || di < ci) ? 'expense' : 'income';
    const low = text.toLowerCase();

    let kind = 'other';
    let method = '';
    if (/\bupi\b|\bvpa\b|@(ok|ybl|ibl|axl|paytm|apl|upi)\w*/i.test(text)) { kind = 'upi'; method = 'UPI'; }
    else if (/\b(credit|debit)\s*card\b|\bcard\s*(no|ending|xx|\*)|\bcard\b.*\b(used|spent|ending)|\bcc\b|\bpos\b/i.test(text)) { kind = 'card'; method = 'Card'; }
    else if (/\b(neft|imps|rtgs|net\s*banking|netbanking|ift)\b/i.test(text)) kind = 'bank';
    else if (/\bwallet\b|paytm wallet|amazon pay balance|mobikwik|phonepe wallet/i.test(text)) kind = 'wallet';

    let category = '';
    if (type === 'expense' && /\batm\b|cash\s*withdraw|withdrawn\s+(at|from)\s+atm|\bcash\b.*\bwithdrawal\b/i.test(text)) { type = 'transfer'; kind = 'atm'; category = 'Cash withdrawal'; method = ''; }
    else if (type === 'income' && /(payment|amount).*(received|credited).*(credit\s*card|card\s*(account|a\/c|ending|xx))|towards your (credit\s*)?card|credit card.*payment.*(received|credited)/i.test(text)) { type = 'transfer'; kind = 'cardbill'; category = 'Credit card bill'; method = ''; }
    else if (type === 'expense' && /credit\s*card\s*(bill|payment|dues)|card\s*bill/i.test(text)) { type = 'transfer'; kind = 'cardbill'; category = 'Credit card bill'; }
    else if (type === 'income' && /\b(salary|sal\b|payroll)/i.test(text)) { kind = 'salary'; category = 'Salary'; }
    else if (type === 'income' && /refund|reversed|reversal|cashback/i.test(text)) { kind = 'refund'; category = 'Other income'; }
    else if (type === 'expense' && /\b(emi|loan)\b/i.test(text)) kind = 'emi';
    else if (type === 'expense' && /auto-?pay|autodebit|mandate|\bsi\b|standing instruction|nach|ecs/i.test(text)) kind = 'autopay';
    else if (type === 'expense' && /\b(sip|mutual fund|mf)\b/i.test(text)) { type = 'saving'; kind = 'sip'; category = 'SIP / Mutual fund'; }

    const acct = text.match(/\b(?:a\/c|ac|acct|account|card|card no\.?)\s*(?:no\.?|number|ending(?:\s*with)?|ending in)?\s*[:.]?\s*[xX*]*\s*(\d{3,6})\b/i)
      || text.match(/[xX*]{2,}(\d{3,6})\b/);
    let merchant = kind === 'atm' ? '' : merchantOf(text, type === 'income' ? 'income' : 'expense');
    if (type === 'income' && /^(your|a c|bank)$/i.test(merchant)) merchant = '';
    const noVpa = text.replace(/\S+@\S+/g, ' ');
    const bank = (noVpa.match(/[-–]\s*([A-Za-z ]{2,20}?)\s*(?:bank)?\s*$/i) && noVpa.match(/[-–]\s*([A-Za-z ]{2,20}?)\s*(?:bank)?\s*$/i)[1].match(/\b(sbi|hdfc|icici|axis|kotak|pnb|bob|canara|idfc|indusind|federal|rbl|iob|boi|uco|idbi|citi|hsbc|amex)\b/i) || noVpa.match(/\b(sbi|hdfc|icici|axis|kotak|pnb|bob|bank of baroda|canara|union bank|idfc|indusind|yes bank|federal|au bank|rbl|iob|indian bank|central bank|boi|bank of india|uco|idbi|paytm payments bank|airtel payments bank|fi|jupiter|slice|onecard|amex|citi|hsbc|sc bank|standard chartered)\b/i) || [])[1] || '';
    return {
      type, amount: amt.value, merchant, method, kind, category,
      account: acct ? acct[1].slice(-4) : '', bank: bank ? bank.toUpperCase() : '',
      date: parseDate(text, now), balance: balance(text),
    };
  }

  // Guess an expense category from the merchant / message.
  const CAT_HINTS = [
    [/swiggy|zomato|restaurant|resto|cafe|coffee|starbucks|domino|pizza|mcdonald|kfc|burger|bakery|hotel|food|eat|dine|biryani|chai|tea|juice|dunzo|blinkit|zepto|instamart|bigbasket|grocer|supermarket|dmart|reliance fresh|more retail|kirana|milk|vegetable/i, ['Food', 'Groceries']],
    [/uber|ola|rapido|metro|irctc|railway|redbus|makemytrip|goibibo|indigo|air ?india|vistara|akasa|spicejet|fuel|petrol|diesel|hpcl|iocl|bpcl|indian oil|bharat petroleum|shell|fastag|toll|parking|cab|auto|bus/i, ['Transport']],
    [/airtel|jio|vodafone|\bvi\b|bsnl|recharge|electricity|bescom|tneb|tangedco|msedcl|bses|tata power|adani|broadband|act fibernet|gas|indane|hp gas|bharat gas|water|dth|tata play|bill ?pay|bbps|postpaid|netflix|hotstar|prime|spotify|youtube|subscription/i, ['Bills']],
    [/amazon|flipkart|myntra|ajio|meesho|nykaa|tata ?cliq|croma|reliance digital|decathlon|ikea|lifestyle|westside|pantaloons|zara|h&m|mall|store|mart|shop/i, ['Shopping']],
    [/pharm|apollo|medplus|netmeds|1mg|pharmeasy|hospital|clinic|diagnostic|lab|doctor|health|medical/i, ['Health', 'Medical']],
    [/school|college|tuition|course|udemy|byju|unacademy|fees/i, ['Education']],
    [/rent|nobroker|housing|society|maintenance/i, ['Rent']],
    [/insurance|lic|policy|premium/i, ['Insurance']],
    [/emi|loan/i, ['EMI', 'EMI / Loan']],
  ];
  function guessCategory(p, names) {
    const hay = `${p.merchant} ${p.raw || ''}`;
    for (const [re, cats] of CAT_HINTS) if (re.test(hay)) { const c = cats.find(c => names.includes(c)); if (c) return c; }
    return '';
  }

  root.SMS = { parseSMS, guessCategory };
  if (typeof module !== 'undefined') module.exports = root.SMS;
})(typeof window !== 'undefined' ? window : globalThis);
