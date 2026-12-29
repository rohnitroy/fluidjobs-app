import React from 'react';
import { PhoneCall } from 'lucide-react';

// Latest AI verification call for a candidate, with Admin/SuperAdmin review of corrections.
// Renders nothing until a call has been requested for this candidate.

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

type Change = { label: string; from: string | number | null; to: string | number };
type Verification = {
  id: number;
  status: string;
  attempt_count: number | null;
  max_attempts: number | null;
  next_attempt_at: string | null;
  summary: string | null;
  proposed_changes: Record<string, Change> | null;
  review_status: 'none' | 'pending' | 'approved' | 'rejected';
  reviewed_by: string | null;
  updated_at: string;
};

const token = () =>
  sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token') || '';

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';

function statusText(v: Verification): string {
  const tries = v.max_attempts ? ` (attempt ${v.attempt_count || 0} of ${v.max_attempts})` : '';
  switch (v.status) {
    case 'requested': return 'Call requested. It goes out within calling hours (Mon–Fri, 10 AM–5 PM).';
    case 'not_sent': return "The call wasn't requested because the calling agent couldn't be reached.";
    case 'calling': return 'Calling now.';
    case 'retry_scheduled': return `Not answered${tries}. Next try ${when(v.next_attempt_at)}.`;
    case 'callback': return `Candidate asked to be called back ${when(v.next_attempt_at)}.`;
    case 'completed': return v.proposed_changes ? 'Candidate answered and gave corrections.' : 'Candidate answered and confirmed the details.';
    case 'exhausted': return `Couldn't reach the candidate after ${v.max_attempts || v.attempt_count} attempts.`;
    case 'dnc_blocked': return 'Candidate asked not to be called again.';
    default: return v.status;
  }
}

const VerificationCallCard: React.FC<{ candidateId: string }> = ({ candidateId }) => {
  const [v, setV] = React.useState<Verification | null>(null);
  const [canReview, setCanReview] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  const load = React.useCallback(() => {
    fetch(`${BACKEND_URL}/api/verification-calls/candidate/${encodeURIComponent(candidateId)}`, {
      headers: { Authorization: `Bearer ${token()}` },
    })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        setV(d?.data?.[0] || null);
        setCanReview(!!d?.canReview);
      })
      .catch(() => setV(null));
  }, [candidateId]);

  React.useEffect(load, [load]);

  const review = async (action: 'approve' | 'reject') => {
    if (!v) return;
    setBusy(true);
    setError('');
    try {
      const r = await fetch(`${BACKEND_URL}/api/verification-calls/${v.id}/${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || `HTTP ${r.status}`);
      load();
    } catch (e: any) {
      setError(e.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  if (!v) return null;
  const changes = Object.values(v.proposed_changes || {});

  return (
    <div className="pt-3 border-t border-gray-100" data-testid="verification-call-card">
      <div className="text-[11px] font-semibold text-gray-700 flex items-center gap-1 mb-1.5">
        <PhoneCall className="w-3.5 h-3.5 text-indigo-600" />
        VERIFICATION CALL
      </div>
      <p className="text-[11px] text-gray-600 leading-relaxed">{statusText(v)}</p>
      {v.summary && <p className="text-[10px] text-gray-500 mt-1 italic">“{v.summary}”</p>}

      {changes.length > 0 && (
        <div className="mt-2 rounded border border-amber-200 bg-amber-50 p-2">
          <p className="text-[10px] font-semibold text-amber-800 mb-1">
            {v.review_status === 'pending' ? 'Corrections waiting for approval' :
              v.review_status === 'approved' ? `Corrections approved by ${v.reviewed_by}` :
              `Corrections rejected by ${v.reviewed_by}`}
          </p>
          <ul className="space-y-0.5">
            {changes.map(c => (
              <li key={c.label} className="text-[10px] text-gray-700">
                <span className="font-medium">{c.label}:</span>{' '}
                <span className="line-through text-gray-400">{c.from ?? 'not set'}</span> → <span className="font-semibold">{c.to}</span>
              </li>
            ))}
          </ul>
          {v.review_status === 'pending' && canReview && (
            <div className="flex gap-2 mt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => review('approve')}
                className="px-2.5 py-1 text-[10px] font-semibold rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                Approve and update
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => review('reject')}
                className="px-2.5 py-1 text-[10px] font-semibold rounded border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Keep current details
              </button>
            </div>
          )}
          {v.review_status === 'pending' && !canReview && (
            <p className="text-[10px] text-gray-500 mt-1">An Admin or SuperAdmin needs to review these.</p>
          )}
          {error && <p className="text-[10px] text-red-600 mt-1">{error}</p>}
        </div>
      )}
    </div>
  );
};

export default VerificationCallCard;
