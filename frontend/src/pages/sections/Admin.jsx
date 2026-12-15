import React, { useEffect, useState, useRef } from 'react';
import { isOwner, OWNER_EMAIL } from '../../lib/tiers';
import { apiFetch, apiFetchBlob } from '../../lib/api';

export default function Admin({ user }) {
  const [m, setM] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [tab, setTab] = useState('users');
  const [leads, setLeads] = useState([]);
  const [cvFiles, setCvFiles] = useState([]);
  const [payments, setPayments] = useState([]);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [modalOpen, setModalOpen] = useState(false);
  const [modalAction, setModalAction] = useState(null);
  const [modalTitle, setModalTitle] = useState('');
  const [modalDesc, setModalDesc] = useState('');
  const [modalBusy, setModalBusy] = useState(false);
  const [modalTargetIds, setModalTargetIds] = useState(null);

  const isOwnerEmail = (email) => email?.toLowerCase() === OWNER_EMAIL;
  const users = m?.users || [];

  const loadAll = async () => {
    setLoadError(null);
    try {
      const d = await apiFetch('/api/admin/users');
      setM({ users: d.users || [], totalUsers: d.totalUsers || (d.users || []).length });
    } catch (err) {
      setLoadError(err.message || 'Failed to load users');
      setM({ users: [], totalUsers: 0 });
    }
    try {
      const data = await apiFetch('/api/features/leads');
      setLeads(data?.leads || []);
    } catch { setLeads([]); }
    try {
      const data = await apiFetch('/api/jobs/cv-files');
      setCvFiles(data?.files || []);
    } catch { setCvFiles([]); }
    try {
      const data = await apiFetch('/api/payments');
      setPayments(data?.payments || []);
    } catch { setPayments([]); }
  };

  useEffect(() => {
    if (!isOwner(user)) return;
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // --- bulk action helpers ---
  const blockUsers = (userIds) => apiFetch('/api/admin/users/block', { method: 'POST', body: JSON.stringify({ userIds }) });
  const unblockUsers = (userIds) => apiFetch('/api/admin/users/unblock', { method: 'POST', body: JSON.stringify({ userIds }) });
  const deleteUsers = (userIds) => apiFetch('/api/admin/users/delete', { method: 'POST', body: JSON.stringify({ userIds }) });
  const removeAllUsers = () => apiFetch('/api/admin/users/remove-all', { method: 'POST', body: JSON.stringify({ confirm: 'REMOVE_ALL' }) });

  function openModal(action, singleUser) {
    if (action === 'removeAll') {
      setModalTitle('Remove all users');
      setModalDesc('This will permanently delete ALL users except the owner account. This cannot be undone.');
      setModalAction('removeAll');
      setModalTargetIds(null);
    } else if (singleUser) {
      const verb = action === 'block' ? 'block' : (action === 'unblock' ? 'unblock' : 'delete');
      setModalTitle(`${verb.charAt(0).toUpperCase() + verb.slice(1)} user`);
      setModalDesc(`Are you sure you want to ${verb} "${singleUser.name} (${singleUser.email})"? This action cannot be undone.`);
      setModalAction(action);
      setModalTargetIds([singleUser.id]);
    } else {
      const ownerFiltered = Array.from(selectedIds).filter((id) => {
        const u = users.find((x) => x.id === id);
        return u && !isOwnerEmail(u.email);
      });
      if (!ownerFiltered.length) return;
      const verb = action === 'block' ? 'block' : (action === 'unblock' ? 'unblock' : 'delete');
      setModalTitle(`${verb.charAt(0).toUpperCase() + verb.slice(1)} ${ownerFiltered.length} user(s)`);
      setModalDesc(`Are you sure you want to ${verb} ${ownerFiltered.length} selected user(s)? This action cannot be undone.`);
      setModalAction(action);
      setModalTargetIds(ownerFiltered);
    }
    setModalOpen(true);
  }

  async function executeModalAction() {
    setModalBusy(true);
    try {
      if (modalAction === 'removeAll') {
        await removeAllUsers();
        setM((prev) => ({ ...(prev || {}), users: [], totalUsers: 0 }));
        setSelectedIds(new Set());
        setModalOpen(false);
      } else if (modalAction === 'block') {
        const targetIds = modalTargetIds || [];
        await blockUsers(targetIds);
        setM((prev) => ({ ...(prev || { users: [], totalUsers: 0 }), users: (prev?.users || []).map((u) => (targetIds.includes(u.id) ? { ...u, blocked: true } : u)) }));
        setSelectedIds(new Set(targetIds));
        setModalOpen(false);
      } else if (modalAction === 'unblock') {
        const targetIds = modalTargetIds || [];
        await unblockUsers(targetIds);
        setM((prev) => ({ ...(prev || { users: [], totalUsers: 0 }), users: (prev?.users || []).map((u) => (targetIds.includes(u.id) ? { ...u, blocked: false } : u)) }));
        setSelectedIds(new Set(targetIds));
        setModalOpen(false);
      } else if (modalAction === 'delete') {
        const targetIds = modalTargetIds || [];
        await deleteUsers(targetIds);
        setM((prev) => ({ ...(prev || { users: [], totalUsers: 0 }), users: (prev?.users || []).filter((u) => !targetIds.includes(u.id)) }));
        setSelectedIds(new Set());
        setModalOpen(false);
      }
    } catch (err) {
      alert(`Action failed: ${err.message}`);
    } finally {
      setModalBusy(false);
    }
  }

  const reviewPayment = async (id, status) => {
    try {
      await apiFetch(`/api/payments/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setPayments((prev) => prev.map((p) => (String(p._id) === String(id) ? { ...p, status } : p)));
      // Refresh user list so newly-upgraded plans show immediately
      try {
        const d = await apiFetch('/api/admin/users');
        setM({ users: d.users || [], totalUsers: d.totalUsers || (d.users || []).length });
      } catch (_e) {}
    } catch (err) {
      alert(`Failed to update payment: ${err.message}`);
    }
  };

  if (!isOwner(user)) {
    return (
      <div className="card max-w-xl mx-auto text-center py-12">
        <span className="text-4xl">🔒</span>
        <h2 className="mt-3 text-xl font-black text-ink">Owner only</h2>
        <p className="mt-2 text-sm text-ink-muted">
          This control panel is restricted to the platform owner ({OWNER_EMAIL}).
        </p>
      </div>
    );
  }

  if (!m) {
    return (
      <div className="card py-16 text-center text-ink-muted">
        <p>Loading admin metrics…</p>
        {loadError && <p className="mt-2 text-sm text-rose-500">{loadError}</p>}
      </div>
    );
  }

  const selectedCount = selectedIds.size;
  const hasSelection = selectedCount > 0;
  const canBlock = hasSelection;
  const canUnblock = hasSelection;
  const canDelete = hasSelection && !Array.from(selectedIds).some((id) => {
    const u = users.find((x) => x.id === id);
    return u && isOwnerEmail(u.email);
  });

  return (
    <div className="space-y-6">
      <div className="card relative overflow-hidden">
        <div aria-hidden className="absolute -top-20 -right-20 w-72 h-72 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 px-3 py-1 text-xs font-bold uppercase tracking-wider">
            🛡 Owner Console
          </span>
          <h1 className="mt-3 text-2xl sm:text-3xl font-black text-ink">Welcome back, owner.</h1>
          <p className="mt-2 text-sm text-ink-muted">Live metrics, payments, trending sections, and user controls.</p>
          {loadError && (
            <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700 flex items-center justify-between gap-3">
              <span>{loadError}</span>
              <button onClick={loadAll} className="font-bold underline shrink-0">Retry</button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label="Total users" value={m.totalUsers || users.length} delta={`${users.filter((u) => !u.blocked).length} active`} tone="brand" />
        <Kpi label="Pro / Premium" value={users.filter((u) => u.plan === 'pro' || u.plan === 'premium').length} tone="emerald" />
        <Kpi label="Blocked" value={users.filter((u) => u.blocked).length} tone="rose" />
        <Kpi label="Applications" value={m.totalApplies || users.reduce((s, u) => s + (u.savedJobsCount || 0), 0).toLocaleString()} delta="lifetime" tone="amber" />
      </div>

      <div className="flex gap-2 flex-wrap items-center">
        <Tab active={tab === 'users'} onClick={() => { setTab('users'); setSelectedIds(new Set()); }}>Users ({users.length})</Tab>
        <Tab active={tab === 'cvs'} onClick={() => { setTab('cvs'); setSelectedIds(new Set()); }}>CVs ({cvFiles.length})</Tab>
        <Tab active={tab === 'payments'} onClick={() => { setTab('payments'); setSelectedIds(new Set()); }}>Payments ({payments.filter((p) => p.status === 'pending').length} new)</Tab>
        <Tab active={tab === 'requests'} onClick={() => { setTab('requests'); setSelectedIds(new Set()); }}>Requests ({leads.length})</Tab>
      </div>

      {/* Users tab: bulk management */}
      {tab === 'users' && (
        <div className="card overflow-x-auto">
          <div className="p-4 border-b border-line bg-white/5 flex flex-wrap items-center gap-2 mb-4">
            <span className="text-[10px] uppercase font-bold text-ink-subtle">Selected: {selectedCount}</span>
            {hasSelection && (
              <>
                <button onClick={() => openModal('block')} disabled={!canBlock || modalBusy} className="px-2 py-1 rounded bg-rose-500/10 border border-rose-400/30 text-xs text-rose-400 font-bold hover:bg-rose-500/20">Block</button>
                <button onClick={() => openModal('unblock')} disabled={!canUnblock || modalBusy} className="px-2 py-1 rounded bg-emerald-500/10 border border-emerald-400/30 text-xs text-emerald-400 font-bold hover:bg-emerald-500/20">Unblock</button>
                <button onClick={() => openModal('delete')} disabled={!canDelete || modalBusy} className="px-2 py-1 rounded bg-rose-600/20 border border-rose-500/40 text-xs text-rose-400 font-bold hover:bg-rose-600/30">Delete</button>
                <button onClick={() => openModal('removeAll')} className="px-2 py-1 rounded bg-rose-800/10 border border-rose-600/30 text-xs text-rose-400 font-bold hover:bg-rose-800/20">Remove all users</button>
              </>
            )}
            <button onClick={() => setSelectedIds(new Set())} className="text-[10px] text-ink-muted hover:text-ink underline">Clear selection</button>
          </div>

          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-ink-subtle font-semibold border-b border-line">
                <th className="text-left py-2 px-2 w-6"><input type="checkbox" checked={hasSelection && selectedCount === users.length} onChange={(e) => {
                  if (e.target.checked) setSelectedIds(new Set(users.map((u) => u.id)));
                  else setSelectedIds(new Set());
                }} /></th>
                <th className="text-left py-2 px-2">Uploaded By</th>
                <th className="text-left py-2 px-2">Email</th>
                <th className="text-left py-2 px-2">Provider</th>
                <th className="text-left py-2 px-2">Registered</th>
                <th className="text-left py-2 px-2">Last login</th>
                <th className="text-left py-2 px-2">CV</th>
                <th className="text-left py-2 px-2">Saved jobs</th>
                <th className="text-left py-2 px-2">Plan</th>
                <th className="text-left py-2 px-2">Status</th>
                <th className="text-right py-2 px-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const sel = selectedIds.has(u.id);
                const owner = isOwnerEmail(u.email);
                return (
                  <tr key={u.id} className={`border-b border-line/60 last:border-0 hover:bg-white/[0.02] ${sel ? 'bg-brand-500/10' : ''}`}>
                    <td className="py-2 px-2">
                      <input type="checkbox" checked={sel || owner} disabled={owner} onChange={(e) => {
                        if (owner) return;
                        const next = new Set(selectedIds);
                        if (e.target.checked) next.add(u.id); else next.delete(u.id);
                        setSelectedIds(next);
                      }} />
                    </td>
                    <td className="py-2 px-2 text-ink font-medium">{u.name}</td>
                    <td className="py-2 px-2 text-ink-muted">{u.email}</td>
                    <td className="py-2 px-2 text-xs text-ink-muted">{u.provider || 'local'}</td>
                    <td className="py-2 px-2 text-xs text-ink-muted">{u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}</td>
                    <td className="py-2 px-2 text-xs text-ink-muted">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : '—'}</td>
                    <td className="py-2 px-2 text-xs font-bold">{u.cvUploaded ? 'Yes' : 'No'}</td>
                    <td className="py-2 px-2 text-xs text-ink-muted">{u.savedJobsCount || 0}</td>
                    <td className="py-2 px-2 text-xs"><Badge tone={u.plan === 'premium' ? 'emerald' : u.plan === 'pro' ? 'brand' : 'slate'}>{u.plan}</Badge></td>
                    <td className="py-2 px-2 text-xs">
                      <Badge tone={owner ? 'slate' : (u.blocked ? 'rose' : 'emerald')}>{owner ? 'Owner' : (u.blocked ? 'Blocked' : 'Active')}</Badge>
                    </td>
                    <td className="py-2 px-2 text-right">
                      <div className="flex gap-1 justify-end">
                        {!owner && (
                          <button
                            onClick={() => openModal(u.blocked ? 'unblock' : 'block', u)}
                            disabled={modalBusy}
                            className={['text-xs font-bold px-2 py-1 rounded border transition-colors', u.blocked ? 'border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/15' : 'border-rose-400/40 text-rose-300 hover:bg-rose-500/15'].join(' ')}
                          >
                            {u.blocked ? 'Unblock' : 'Block'}
                          </button>
                        )}
                        {!owner && (
                          <button
                            onClick={() => openModal('delete', u)}
                            disabled={modalBusy}
                            className="text-xs font-bold text-rose-400 hover:text-rose-200 underline px-2 py-1"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {users.length === 0 && (
                <tr><td colSpan="11" className="py-6 text-center text-ink-muted text-sm">No users found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* CVs tab */}
      {tab === 'cvs' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-ink-subtle font-semibold border-b border-line">
                <th className="text-left py-2 px-2">Uploaded By</th>
                <th className="text-left py-2 px-2">Email</th>
                <th className="text-left py-2 px-2">File Name</th>
                <th className="text-left py-2 px-2">Size</th>
                <th className="text-left py-2 px-2">Uploaded At</th>
                <th className="text-left py-2 px-2">Download</th>
                <th className="text-right py-2 px-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {cvFiles.map((f) => (
                <tr key={f._id} className="border-b border-line/60 last:border-0">
                  <td className="py-2 px-2 text-ink font-medium">{f.uploaderName || 'Unknown'}</td>
                  <td className="py-2 px-2 text-ink-muted">{f.uploaderEmail || '—'}</td>
                  <td className="py-2 px-2 text-ink">{f.originalName || f.filename}</td>
                  <td className="py-2 px-2 text-ink-muted">{(f.size / 1024).toFixed(1)} KB</td>
                  <td className="py-2 px-2 text-ink-muted">{f.uploadedAt || f.createdAt ? new Date(f.uploadedAt || f.createdAt).toLocaleDateString() : '—'}</td>
                  <td className="py-2 px-2">
                    <a
                      href={`/api/jobs/cv-files/${f._id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-brand-300 hover:text-brand-200 underline"
                    >
                      Download
                    </a>
                  </td>
                  <td className="py-2 px-2 text-right">
                    <button
                      onClick={async () => {
                        if (!window.confirm('Delete this CV file?')) return;
                        try {
                          await apiFetch(`/api/jobs/cv-files/${f._id}`, { method: 'DELETE' });
                          setCvFiles(cvFiles.filter((x) => x._id !== f._id));
                        } catch (err) { alert(`Delete failed: ${err.message}`); }
                      }}
                      className="text-xs font-bold text-rose-400 hover:text-rose-200 underline px-2 py-1"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {cvFiles.length === 0 && (
                <tr><td colSpan="7" className="py-6 text-center text-ink-muted text-sm">No CV files uploaded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Payments tab */}
      {tab === 'payments' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-ink-subtle font-semibold border-b border-line">
                <th className="text-left py-2 px-2">User</th>
                <th className="text-left py-2 px-2">Email</th>
                <th className="text-left py-2 px-2">Method</th>
                <th className="text-left py-2 px-2">Transaction ID</th>
                <th className="text-left py-2 px-2">Amount</th>
                <th className="text-left py-2 px-2">Plan</th>
                <th className="text-left py-2 px-2">Screenshot</th>
                <th className="text-left py-2 px-2">Status</th>
                <th className="text-left py-2 px-2">Submitted</th>
                <th className="text-right py-2 px-2">Review</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p._id} className="border-b border-line/60 last:border-0">
                  <td className="py-2 px-2 text-ink font-medium">{p.userName || 'Unknown'}</td>
                  <td className="py-2 px-2 text-ink-muted">{p.userEmail || '—'}</td>
                  <td className="py-2 px-2 text-ink capitalize">{p.method}</td>
                  <td className="py-2 px-2 font-mono text-xs text-ink">{p.transactionId}</td>
                  <td className="py-2 px-2 text-ink-muted">PKR {p.amountPkr?.toLocaleString() || '—'}</td>
                  <td className="py-2 px-2 text-xs capitalize">{p.plan}</td>
                    <td className="py-2 px-2">
                      {p.screenshotName ? <ScreenshotThumb paymentId={String(p._id)} screenshotName={p.screenshotName} /> : <span className="text-ink-subtle text-xs">—</span>}
                    </td>
                  <td className="py-2 px-2"><Badge tone={p.status === 'approved' ? 'emerald' : p.status === 'rejected' ? 'rose' : 'amber'}>{p.status}</Badge></td>
                  <td className="py-2 px-2 text-xs text-ink-muted">{p.createdAt ? new Date(p.createdAt).toLocaleDateString() : '—'}</td>
                  <td className="py-2 px-2 text-right">
                    {p.status === 'pending' && (
                      <div className="flex gap-1 justify-end">
                        <button onClick={() => reviewPayment(p._id, 'approved')} className="text-xs font-bold px-2 py-1 rounded bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 hover:bg-emerald-500/25">Approve</button>
                        <button onClick={() => reviewPayment(p._id, 'rejected')} className="text-xs font-bold px-2 py-1 rounded bg-rose-500/15 border border-rose-400/30 text-rose-300 hover:bg-rose-500/25">Reject</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {payments.length === 0 && (
                <tr><td colSpan="10" className="py-6 text-center text-ink-muted text-sm">No payment submissions yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Requests (leads) tab */}
      {tab === 'requests' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-ink-subtle font-semibold border-b border-line">
                <th className="text-left py-2 px-2">Type</th>
                <th className="text-left py-2 px-2">Name</th>
                <th className="text-left py-2 px-2">Email</th>
                <th className="text-left py-2 px-2">Phone</th>
                <th className="text-left py-2 px-2">Submitted At</th>
                <th className="text-left py-2 px-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id || l._id} className="border-b border-line/60 last:border-0">
                  <td className="py-2 px-2"><Badge tone={l.type === 'facebook' ? 'indigo' : l.type === 'tricks' ? 'emerald' : 'brand'}>{(l.type || 'other').charAt(0).toUpperCase() + (l.type || 'other').slice(1)}</Badge></td>
                  <td className="py-2 px-2 text-ink">{l.name || 'Anonymous'}</td>
                  <td className="py-2 px-2 text-ink-muted">{l.email || '—'}</td>
                  <td className="py-2 px-2 text-ink">{l.phoneNumber || l.normalizedNumber || l.phone || '—'}</td>
                  <td className="py-2 px-2 text-[10px] text-ink-muted">{new Date(l.createdAt || l.submittedAt).toLocaleDateString()}</td>
                  <td className="py-2 px-2"><Badge tone={l.status === 'processed' ? 'emerald' : 'brand'}>{l.status}</Badge></td>
                </tr>
              ))}
              {leads.length === 0 && (
                <tr><td colSpan="6" className="py-6 text-center text-ink-muted text-sm">No submissions yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Confirmation Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={(e) => { if (e.target === e.currentTarget) setModalOpen(false); }}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={(e) => e.stopPropagation()} />
          <div className="card max-w-md mx-auto p-6 relative z-10 shadow-2xl border border-brand-500/40">
            <h3 className="text-lg font-black text-ink mb-2">{modalTitle}</h3>
            <p className="text-sm text-ink-muted mb-6">{modalDesc}</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-line text-ink-muted hover:bg-white/10">Cancel</button>
              <button
                onClick={executeModalAction}
                disabled={modalBusy}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700 disabled:opacity-50"
              >
                {modalBusy ? 'Processing…' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ScreenshotThumb({ paymentId, screenshotName }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const objectUrlRef = useRef('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { blob } = await apiFetchBlob(`/api/payments/${paymentId}/screenshot`);
        if (cancelled) return;
        const objUrl = URL.createObjectURL(blob);
        objectUrlRef.current = objUrl;
        setUrl(objUrl);
      } catch (err) {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current); };
  }, [paymentId]);

  if (loading) return <span className="text-ink-subtle text-xs">Loading…</span>;
  if (failed || !url) return <span className="text-rose-400 text-xs font-bold">No image</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" title={screenshotName || 'Payment screenshot'}>
      <img src={url} alt="Payment screenshot" className="w-16 h-12 object-cover rounded-lg border border-line hover:opacity-90" loading="lazy" />
    </a>
  );
}

function Kpi({ label, value, delta, tone }) {
  const dot = { brand:'bg-brand-500', emerald:'bg-emerald-500', amber:'bg-amber-500', rose:'bg-rose-500' }[tone] || 'bg-brand-500';
  return (
    <div className="card">
      <p className="text-xs uppercase tracking-wider font-semibold text-ink-subtle">{label}</p>
      <p className="mt-2 text-2xl font-black text-ink">{value}</p>
      {delta && <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-ink-muted"><span className={['w-1.5 h-1.5 rounded-full', dot].join(' ')} /> {delta}</p>}
    </div>
  );
}

function Tab({ active, onClick, children }) {
  return (
    <button onClick={onClick} className={['px-4 py-2 rounded-xl text-sm font-bold border transition-colors', active ? 'bg-brand-500/15 text-brand-300 border-brand-400/40' : 'border-line text-ink-muted hover:text-ink'].join(' ')}>
      {children}
    </button>
  );
}

function Badge({ tone, children }) {
  const cls = {
    brand:   'bg-brand-500/15 text-brand-300 border-brand-400/30',
    emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
    amber:   'bg-amber-500/15 text-amber-300 border-amber-400/30',
    rose:    'bg-rose-500/15 text-rose-300 border-rose-400/30',
    slate:   'bg-white/[0.07] text-ink-soft border-line',
  }[tone] || 'bg-white/[0.07] text-ink-soft border-line';
  return <span className={['inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border', cls].join(' ')}>{children}</span>;
}
