import React, { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { Bell, Mail, Phone, MessageCircle, Headphones } from 'lucide-react';

const FORM_TYPES = [
  { id: 'contact', icon: Bell, label: 'Contact Us', placeholder: 'Tell us how we can help you…' },
  { id: 'feedback', icon: MessageCircle, label: 'Feedback', placeholder: 'Share your feedback or a suggestion…' },
  { id: 'callback', icon: Phone, label: 'Request Callback', placeholder: 'What would you like to discuss on the call?…' },
  { id: 'newsletter', icon: Mail, label: 'Newsletter Signup', placeholder: 'What topics interest you? (optional)' },
  { id: 'support', icon: Headphones, label: 'Support / Application', placeholder: 'Describe your issue or application details…' },
];

export default function ContactUs() {
  const [mode, setMode] = useState('contact');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '' });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (!form.name.trim()) return setError('Name is required.');
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return setError('Valid email required.');
    if (!form.message.trim()) return setError('Message required.');

    setBusy(true);
    try {
      const data = await apiFetch('/api/notifications/submit', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          message: form.message.trim(),
          formType: mode,
          sourcePage: 'ContactUs',
        }),
      });
      if (!data?.ok && !data?.success) throw new Error(data?.error?.message || data?.message || 'Submission failed.');
      setSuccess(true);
    } catch (err) {
      setError(err.message || 'Unable to submit. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const current = FORM_TYPES.find((f) => f.id === mode) || FORM_TYPES[0];
  const ModeIcon = current.icon;

  return (
    <div className="max-w-2xl mx-auto space-y-4 px-4">
      <div className="card">
        <div className="p-4 border-b border-line bg-surface-subtle flex flex-wrap gap-2 items-center">
          {FORM_TYPES.map((t) => {
            const TabIcon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setMode(t.id)}
                className={['px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5', mode === t.id ? 'bg-emerald-500 text-white shadow-sm' : 'text-ink-muted hover:text-ink hover:bg-white/[0.04]'].join(' ')}
              >
                <TabIcon className="w-3 h-3" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-4">
          {!success ? (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle block mb-1">Full Name</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input h-10" placeholder="Your full name" />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle block mb-1">Email</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input h-10" placeholder="you@example.com" />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle block mb-1">Phone (optional, with country code)</label>
                <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input h-10" placeholder="+923001234567" />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle block mb-1 flex items-center gap-1.5"><ModeIcon className="w-3 h-3" /> {current.label}</label>
                <textarea rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="input h-24 resize-none" placeholder={current.placeholder} />
              </div>
              {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>}
              <button type="submit" disabled={busy} className="btn-primary h-10 w-full flex items-center justify-center gap-2">
                {busy ? 'Submitting…' : `Send ${current.label}`}
              </button>
            </form>
          ) : (
            <div className="text-center py-6 space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center mx-auto text-emerald-600">
                <Bell className="w-5 h-5" />
              </div>
              <h4 className="text-lg font-black text-ink">Message received</h4>
              <p className="text-sm text-ink-muted">The owner has been notified. We'll review your submission and respond as soon as possible.</p>
              <button onClick={() => { setSuccess(false); setForm({ name: '', email: '', phone: '', message: '' }); }} className="text-xs font-bold text-ink underline">Send another</button>
            </div>
          )}
        </div>
      </div>

      {/* Direct contact: phone + WhatsApp */}
      <div className="card p-4 flex flex-col sm:flex-row items-center gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-11 h-11 rounded-full bg-emerald-500/15 text-emerald-600 grid place-items-center shrink-0">
            <Phone className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">Call / WhatsApp</p>
            <p className="text-sm font-black text-ink">+92 335 6810009</p>
            <p className="text-xs text-ink-muted">Mon–Sat, 9am–9pm (PKT)</p>
          </div>
        </div>
        <a
          href="https://wa.me/923356810009?text=Hello!%20I%20need%20help%20with%20Global%20Freelancing%20Network."
          target="_blank"
          rel="noopener noreferrer"
          className="sm:ml-auto inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[#25D366] text-white font-bold text-sm shadow-sm hover:brightness-105 transition-all"
        >
          <MessageCircle className="w-4 h-4" />
          Chat on WhatsApp
        </a>
      </div>
    </div>
  );
}
