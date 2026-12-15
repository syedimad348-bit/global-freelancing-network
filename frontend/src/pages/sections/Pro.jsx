import React, { useRef, useState } from 'react';
import { apiFetchFormData } from '../../lib/api';

const OWNER_PHONE = '+923356810009';
const OWNER_PHONE_DISPLAY = '+92 335 6810009';
const PRICE_PKR = 1500;

const PLANS = [
  {
    id: 'free',
    name: 'Free',
    pricePkr: 0,
    blurb: 'Get started — see what DailyRadar can do.',
    features: [
      '1,000+ live jobs (1h refresh)',
      'Basic resume score',
      '3 mock interview questions / day',
      'Limited AI tools directory',
    ],
    cta: 'Current plan',
    accent: 'border-line',
  },
  {
    id: 'pro',
    name: 'Pro',
    pricePkr: PRICE_PKR,
    blurb: 'For active job seekers who want every edge.',
    features: [
      'Everything in Free',
      'Unlimited AI usage (resume, cover letters, rewrites)',
      'Priority job alerts (instant email)',
      'AI Cover Letter generator',
      'Save unlimited jobs & searches',
      'No ads',
    ],
    cta: 'Pay PKR 1,500 with Easypaisa / JazzCash',
    accent: 'ring-2 ring-brand-500 border-transparent shadow-glow',
    highlight: true,
  },
  {
    id: 'premium',
    name: 'Premium',
    pricePkr: PRICE_PKR * 2,
    blurb: 'Land your next role 2× faster, with a full coaching stack.',
    features: [
      'Everything in Pro',
      'AI Interview Coach (voice + text)',
      'Career Roadmap planner',
      'LinkedIn profile optimizer',
      'Salary Negotiation Coach',
      '1:1 monthly review (human)',
    ],
    cta: 'Pay PKR 3,000 with Easypaisa / JazzCash',
    accent: 'border-line',
  },
];

const COMPARE = [
  { label: 'Live jobs/day',          free: '50',          pro: 'Unlimited',     premium: 'Unlimited' },
  { label: 'Apply tracking/day',     free: '10',          pro: 'Unlimited',     premium: 'Unlimited' },
  { label: 'Resume analyses',        free: '2 / month',   pro: 'Unlimited',     premium: 'Unlimited' },
  { label: 'Mock interviews',        free: '3 / month',   pro: 'Unlimited',     premium: 'Unlimited' },
  { label: 'AI-text detection',      free: '—',           pro: '✓',             premium: '✓' },
  { label: 'Best-fit job match',     free: '3 jobs',      pro: '50+',           premium: '50+' },
  { label: 'AI Tools Reels',         free: '—',           pro: '✓',             premium: '✓' },
  { label: 'Send messages',          free: '—',           pro: '✓',             premium: '✓' },
  { label: 'Export CSV',             free: '—',           pro: '✓',             premium: '✓' },
  { label: '1:1 human review',       free: '—',           pro: '—',             premium: '✓ monthly' },
];

const FAQ = [
  { q: 'How do I pay?', a: `Send PKR 1,500 (≈ $5) to ${OWNER_PHONE_DISPLAY} on Easypaisa or JazzCash, then enter your transaction ID and upload a screenshot below. The owner verifies it and activates Pro.` },
  { q: 'Can I cancel anytime?', a: 'Yes — one click in Settings. Your access stays until the end of the billing period.' },
  { q: 'Do you offer student discounts?', a: 'Yes, 50% off Pro with a verified .edu / student ID.' },
  { q: 'Is my data private?', a: 'Always. Your resume is processed in memory and never sold or shared.' },
];

function formatPkr(n) {
  return `PKR ${Number(n || 0).toLocaleString('en-PK')}`;
}

export default function Pro() {
  const [selectedPlan, setSelectedPlan] = useState('pro');
  const [method, setMethod] = useState('easypaisa');
  const [transactionId, setTransactionId] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [screenshot, setScreenshot] = useState(null);
  const [screenshotPreview, setScreenshotPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const fileRef = useRef(null);

  const plan = PLANS.find((p) => p.id === selectedPlan) || PLANS[1];

  const onFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) {
      setError('Please upload a JPG, PNG or WEBP screenshot.');
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      setError('Screenshot is too large. Max 5 MB.');
      return;
    }
    setError(null);
    setScreenshot(f);
    setScreenshotPreview(URL.createObjectURL(f));
  };

  const submitPayment = async () => {
    setError(null);
    const txn = transactionId.trim();
    if (txn.length < 6) {
      setError('Please enter the Transaction ID from your Easypaisa/JazzCash receipt (at least 6 characters).');
      return;
    }
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('method', method);
      formData.append('plan', selectedPlan);
      formData.append('transactionId', txn);
      formData.append('senderPhone', senderPhone.trim());
      if (screenshot) formData.append('screenshot', screenshot);
      await apiFetchFormData('/api/payments/submit', formData);
      setSuccess(true);
    } catch (err) {
      setError(err.message || 'Payment submission failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="text-center max-w-2xl mx-auto">
        <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/15 text-amber-300 px-3 py-1 text-xs font-bold uppercase tracking-wider">
          ⚡ Limited launch pricing — 1,200+ users upgraded this month
        </span>
        <h1 className="mt-4 text-3xl sm:text-5xl font-black tracking-tight text-ink">
          Land your next role <span className="text-gradient">2× faster</span>.
        </h1>
        <p className="mt-3 text-ink-muted text-base">
          On Free you get a taste. On Pro you get the unfair advantage — unlimited resume scoring, unlimited mock interviews, AI-text detection, 50+ best-fit jobs after every upload, Reels, and DMs to recruiters.
        </p>
        <p className="mt-2 text-ink-muted text-sm">Cancel anytime · 14-day money-back · Easypaisa &amp; JazzCash supported.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 max-w-5xl mx-auto">
        {PLANS.map((p) => (
          <div key={p.id} className={['card relative flex flex-col', p.accent, selectedPlan === p.id && p.id !== 'free' ? 'ring-2 ring-emerald-500' : ''].join(' ')}>
            {p.highlight && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-[10px] uppercase tracking-wider font-bold bg-brand-gradient text-white shadow-glow">
                Most popular
              </div>
            )}
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">{p.name}</p>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-4xl font-black text-ink">{p.pricePkr === 0 ? 'PKR 0' : formatPkr(p.pricePkr)}</span>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              {p.id === 'pro' ? '≈ $5 USD · one-time activation' : p.id === 'premium' ? '≈ $10 USD · one-time activation' : 'Free forever'}
            </p>
            <p className="mt-2 text-sm text-ink-muted">{p.blurb}</p>

            <ul className="mt-5 space-y-2.5 text-sm text-ink flex-1">
              {p.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <span className="mt-0.5 w-4 h-4 rounded-full bg-emerald-500/15 text-emerald-300 grid place-items-center text-[10px] font-black shrink-0">✓</span>
                  {f}
                </li>
              ))}
            </ul>

            <button
              onClick={() => p.id !== 'free' && setSelectedPlan(p.id)}
              className={[
                'mt-6 h-11 rounded-xl font-bold text-sm transition-all',
                p.highlight
                  ? 'bg-brand-gradient text-white shadow-glow hover:brightness-110'
                  : p.id === 'free'
                    ? 'bg-canvas text-ink-muted border border-line cursor-not-allowed'
                    : selectedPlan === p.id
                      ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                      : 'border border-ink/10 bg-surface text-ink hover:bg-canvas',
              ].join(' ')}
              disabled={p.id === 'free'}
            >
              {p.id === 'free' ? p.cta : selectedPlan === p.id ? `Selected: ${p.name} — ${formatPkr(p.pricePkr)}` : p.cta}
            </button>
          </div>
        ))}
      </div>

      {/* ── Payment flow: Easypaisa / JazzCash to owner number ── */}
      <div className="card max-w-3xl mx-auto space-y-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">Step 1 — Send the payment</p>
          <h3 className="text-lg font-black text-ink mt-1">Pay {formatPkr(plan.pricePkr)} ({plan.name}) via Easypaisa or JazzCash</h3>
          <div className="mt-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Send to this number</p>
              <p className="text-xl font-black text-ink font-mono">{OWNER_PHONE_DISPLAY}</p>
              <p className="text-xs text-ink-muted">Easypaisa &amp; JazzCash — amount: <span className="font-bold text-ink">{formatPkr(plan.pricePkr)}</span></p>
            </div>
            <a
              href={`https://wa.me/${OWNER_PHONE.replace('+', '')}?text=${encodeURIComponent(`Hello! I want to pay ${formatPkr(plan.pricePkr)} for the ${plan.name} plan. Please confirm.`)}`}
              target="_blank" rel="noopener noreferrer"
              className="sm:ml-auto shrink-0 inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#25D366] text-white text-sm font-bold hover:brightness-105 transition-all"
            >
              Confirm on WhatsApp
            </a>
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">Step 2 — Choose your payment method</p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <button onClick={() => setMethod('easypaisa')} className={['h-14 rounded-xl border font-bold text-sm flex flex-col items-center justify-center gap-1', method === 'easypaisa' ? 'border-emerald-500 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500' : 'border-line text-ink-muted hover:text-ink'].join(' ')}>
              <span className="text-lg">💚</span> Easypaisa
            </button>
            <button onClick={() => setMethod('jazzcash')} className={['h-14 rounded-xl border font-bold text-sm flex flex-col items-center justify-center gap-1', method === 'jazzcash' ? 'border-rose-500 bg-rose-50 text-rose-700 ring-1 ring-rose-500' : 'border-line text-ink-muted hover:text-ink'].join(' ')}>
              <span className="text-lg">📱</span> JazzCash
            </button>
          </div>
        </div>

        {!success ? (
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">Step 3 — Submit your transaction proof</p>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle block mb-1">Transaction ID (from your receipt) *</label>
              <input value={transactionId} onChange={(e) => setTransactionId(e.target.value)} className="input h-11 font-mono" placeholder="e.g. 1234567890123" />
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle block mb-1">Your sending number (optional)</label>
              <input value={senderPhone} onChange={(e) => setSenderPhone(e.target.value)} className="input h-11" placeholder="+92 3xx xxxxxxx" />
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle block mb-1">Payment screenshot (optional)</label>
              <button type="button" onClick={() => fileRef.current?.click()} className="w-full h-11 rounded-xl border border-dashed border-line text-sm font-bold text-ink-muted hover:text-ink hover:border-emerald-400 transition-colors">
                {screenshot ? screenshot.name : 'Upload receipt screenshot (JPG/PNG)'}
              </button>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onFile} />
              {screenshotPreview && (
                <img src={screenshotPreview} alt="Payment receipt preview" className="mt-3 max-h-48 w-auto rounded-xl border border-line" />
              )}
            </div>
            {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>}
            <button onClick={submitPayment} disabled={busy} className="w-full h-12 rounded-xl bg-emerald-600 text-white font-black text-sm shadow-sm hover:bg-emerald-500 disabled:opacity-50 transition-all">
              {busy ? 'Submitting…' : `Submit ${formatPkr(plan.pricePkr)} ${method === 'easypaisa' ? 'Easypaisa' : 'JazzCash'} payment`}
            </button>
            <p className="text-[11px] text-ink-muted text-center">After you submit, the owner verifies your Transaction ID in the Admin → Payments tab and activates your plan.</p>
          </div>
        ) : (
          <div className="text-center py-4 space-y-2">
            <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center mx-auto text-emerald-600 text-xl font-black">✓</div>
            <h4 className="text-lg font-black text-ink">Payment submitted!</h4>
            <p className="text-sm text-ink-muted max-w-md mx-auto">
              Transaction ID <span className="font-mono font-bold text-ink">{transactionId}</span> ({method === 'easypaisa' ? 'Easypaisa' : 'JazzCash'}, {formatPkr(plan.pricePkr)}) was sent to the owner for verification. Your {plan.name} plan will be activated once approved.
            </p>
            <button onClick={() => { setSuccess(false); setTransactionId(''); setSenderPhone(''); setScreenshot(null); setScreenshotPreview(''); }} className="text-xs font-bold text-ink underline">Submit another payment</button>
          </div>
        )}
      </div>

      <div className="card max-w-5xl mx-auto overflow-x-auto">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">Side-by-side</p>
        <h3 className="text-lg font-black text-ink">Free vs Pro vs Premium</h3>
        <table className="mt-5 w-full text-sm">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-ink-subtle font-semibold border-b border-line">
              <th className="text-left py-2">Feature</th>
              <th className="text-center py-2">Free</th>
              <th className="text-center py-2 text-brand-300">Pro</th>
              <th className="text-center py-2 text-emerald-300">Premium</th>
            </tr>
          </thead>
          <tbody>
            {COMPARE.map((r) => (
              <tr key={r.label} className="border-b border-line/60 last:border-0">
                <td className="py-2.5 text-ink font-semibold">{r.label}</td>
                <td className="py-2.5 text-center text-ink-muted">{r.free}</td>
                <td className="py-2.5 text-center text-ink font-bold">{r.pro}</td>
                <td className="py-2.5 text-center text-ink font-bold">{r.premium}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card max-w-3xl mx-auto">
        <h3 className="text-lg font-black text-ink">Frequently asked</h3>
        <div className="mt-4 divide-y divide-line">
          {FAQ.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className="cursor-pointer flex items-center justify-between text-sm font-bold text-ink list-none">
                {f.q}
                <span className="text-ink-subtle group-open:rotate-180 transition-transform">⌄</span>
              </summary>
              <p className="mt-2 text-sm text-ink-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </div>
  );
}
