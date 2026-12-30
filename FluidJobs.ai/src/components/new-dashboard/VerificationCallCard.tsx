import React from 'react';
import { PhoneCall } from 'lucide-react';
import { useRealtime } from '../../hooks/useRealtime';

// AI verification calls: the panel on a candidate's profile, and the parts the
// Verification Calls page shares with it.

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

type Value = string | number | null;
type Answer = { label: string; from: Value; to: Value; result: 'confirmed' | 'changed' | 'not_answered' };
type PhoneCallRecord = {
  callId: string | null;
  at: string;
  durationSeconds: number;
  outcome: string | null;
  answers: Record<string, Answer> | null;
  transcript: { speaker: 'agent' | 'candidate'; text: string }[];
};
export type Verification = {
  id: number;
  candidate_id: string;
  full_name?: string;
  job_title?: string | null;
  status: string;
  outcome: string | null;
  attempt_count: number | null;
  max_attempts: number | null;
  next_attempt_at: string | null;
  summary: string | null;
  proposed_changes: Record<string, { label: string; from: Value; to: Value }> | null;
  review_status: 'none' | 'pending' | 'approved' | 'rejected';
  reviewed_by: string | null;
  updated_at: string;
  call_log: PhoneCallRecord[];
};

const request = async (path: string, method = 'GET') => {
  const token =
    sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token') || '';
  const r = await fetch(`${BACKEND_URL}/api/verification-calls${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(method === 'GET' ? {} : { body: '{}' }),
  });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || `HTTP ${r.status}`);
  return r;
};
export const callsApi = async (path: string, method = 'GET') => (await request(path, method)).json();

export const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';

const length = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} sec` : `${s} sec`);

const OUTCOMES: Record<string, string> = {
  successful_contact: 'Answered',
  unreachable: 'Not answered',
  callback_requested: 'Asked to be called back',
  not_interested: 'Not interested',
};

export function statusText(v: Verification): string {
  const tries = v.max_attempts ? ` (attempt ${v.attempt_count || 0} of ${v.max_attempts})` : '';
  switch (v.status) {
    case 'requested': return 'Call requested. It goes out within calling hours (Mon–Fri, 10 AM–5 PM).';
    case 'not_sent': return "The call wasn't requested because the calling agent couldn't be reached.";
    case 'calling': return 'Calling now.';
    case 'retry_scheduled': return `${v.outcome === 'successful_contact' ? 'The call ended before any questions were answered' : 'Not answered'}${tries}. Next try ${when(v.next_attempt_at)}.`;
    case 'callback': return `Candidate asked to be called back${tries}. Next call ${when(v.next_attempt_at)}.`;
    case 'completed': return v.proposed_changes ? 'Candidate answered and gave corrections.' : 'Candidate answered.';
    case 'exhausted': return `Couldn't complete the call after ${v.max_attempts || v.attempt_count} attempts.`;
    case 'dnc_blocked': return 'Candidate asked not to be called again.';
    default: return v.status;
  }
}

const answerText = (a: Answer) =>
  a.result === 'changed' ? `changed from ${a.from ?? 'not set'} to ${a.to}` :
  a.result === 'confirmed' ? `confirmed${a.from !== null ? ` (${a.from})` : ''}` :
  'no answer given';

/** Loads the audio only when asked. An <audio> tag can't send the login itself, so we fetch it first. */
const Recording: React.FC<{ path: string }> = ({ path }) => {
  const [src, setSrc] = React.useState('');
  const [state, setState] = React.useState<'idle' | 'loading' | string>('idle');
  React.useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  if (src) return <audio controls autoPlay src={src} className="mt-2 w-full h-9" aria-label="Call recording" />;
  const load = async () => {
    setState('loading');
    try {
      setSrc(URL.createObjectURL(await (await request(path)).blob()));
    } catch (e: any) {
      setState(e.message || 'Something went wrong');
    }
  };
  return (
    <div className="mt-2">
      <button
        type="button"
        disabled={state === 'loading'}
        onClick={load}
        className="px-2.5 py-1 font-semibold rounded border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
      >
        {state === 'loading' ? 'Loading recording…' : 'Play recording'}
      </button>
      {state !== 'idle' && state !== 'loading' && <p role="alert" className="text-red-600 mt-1">{state}</p>}
    </div>
  );
};

/** Corrections with their approval buttons, then every phone call. Text size comes from the parent. */
export const VerificationDetails: React.FC<{
  v: Verification; canReview: boolean; onChanged: () => void; open?: boolean;
}> = ({ v, canReview, onChanged, open }) => {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const changes = Object.values(v.proposed_changes || {});

  const review = async (action: 'approve' | 'reject') => {
    setBusy(true);
    setError('');
    try {
      await callsApi(`/${v.id}/${action}`, 'POST');
      onChanged();
    } catch (e: any) {
      setError(e.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {v.summary && <p className="text-gray-500 mt-1 italic">“{v.summary}”</p>}

      {changes.length > 0 && (
        <div className="mt-2 rounded border border-amber-200 bg-amber-50 p-2">
          <p className="font-semibold text-amber-800 mb-1">
            {v.review_status === 'pending' ? 'Corrections waiting for approval' :
              v.review_status === 'approved' ? `Corrections approved by ${v.reviewed_by}` :
              `Corrections rejected by ${v.reviewed_by}`}
          </p>
          <ul className="space-y-0.5">
            {changes.map(c => (
              <li key={c.label} className="text-gray-700">
                <span className="font-medium">{c.label}:</span>{' '}
                <span className="line-through text-gray-500">{c.from ?? 'not set'}</span> → <span className="font-semibold">{c.to}</span>
              </li>
            ))}
          </ul>
          {v.review_status === 'pending' && canReview && (
            <div className="flex flex-wrap gap-2 mt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => review('approve')}
                className="px-2.5 py-1 font-semibold rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Approve and update
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => review('reject')}
                className="px-2.5 py-1 font-semibold rounded border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Keep current details
              </button>
            </div>
          )}
          {v.review_status === 'pending' && !canReview && (
            <p className="text-gray-500 mt-1">An Admin or SuperAdmin needs to review these.</p>
          )}
          {error && <p role="alert" className="text-red-600 mt-1">{error}</p>}
        </div>
      )}

      {(v.call_log || []).map((c, i) => (
        <details key={c.callId || i} open={open && i === v.call_log.length - 1} className="mt-2 rounded border border-gray-200 bg-white p-2">
          <summary className="cursor-pointer text-gray-700">
            <span className="font-semibold">Call {i + 1}</span> · {when(c.at)} · {OUTCOMES[c.outcome || ''] || 'Ended'}
            {c.durationSeconds > 0 && ` · ${length(c.durationSeconds)}`}
          </summary>
          {c.answers && (
            <ul className="mt-2 space-y-0.5 text-gray-700">
              {Object.values(c.answers).map(a => (
                <li key={a.label}><span className="font-medium">{a.label}:</span> {answerText(a)}</li>
              ))}
            </ul>
          )}
          {c.callId && c.durationSeconds > 0 && <Recording path={`/${v.id}/recording/${encodeURIComponent(c.callId)}`} />}
          {c.transcript.length > 0 ? (
            <div className="mt-2 max-h-72 overflow-y-auto border-t border-gray-100 pt-2 space-y-1.5" tabIndex={0} aria-label="Transcript">
              {c.transcript.map((t, n) => (
                <p key={n} className="text-gray-700">
                  <span className={`font-semibold ${t.speaker === 'agent' ? 'text-blue-600' : 'text-gray-900'}`}>
                    {t.speaker === 'agent' ? 'AI agent' : 'Candidate'}:
                  </span>{' '}{t.text}
                </p>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-gray-500">No transcript for this call.</p>
          )}
        </details>
      ))}
    </>
  );
};

/** Profile panel. Renders nothing until a call has been requested for this candidate. */
const VerificationCallCard: React.FC<{ candidateId: string }> = ({ candidateId }) => {
  const [rows, setRows] = React.useState<Verification[]>([]);
  const [canReview, setCanReview] = React.useState(false);

  const load = React.useCallback(() => {
    callsApi(`/candidate/${encodeURIComponent(candidateId)}`)
      .then(d => {
        setRows(d?.data || []);
        setCanReview(!!d?.canReview);
      })
      .catch(() => setRows([]));
  }, [candidateId]);

  React.useEffect(load, [load]);
  useRealtime({ candidate_updated: e => { if (String(e.candidateId) === candidateId) load(); } });

  if (!rows.length) return null;
  return (
    <div className="pt-3 border-t border-gray-100 text-[11px]" data-testid="verification-call-card">
      <div className="font-semibold text-gray-700 flex items-center gap-1 mb-1.5">
        <PhoneCall className="w-3.5 h-3.5 text-blue-600" />
        VERIFICATION CALL
      </div>
      {rows.map((v, i) => (
        <div key={v.id} className={i ? 'mt-3 pt-3 border-t border-gray-100' : ''}>
          {i > 0 && <p className="font-semibold text-gray-700">Earlier request · {when(v.updated_at)}</p>}
          <p className="text-gray-600 leading-relaxed">{statusText(v)}</p>
          <VerificationDetails v={v} canReview={canReview} onChanged={load} />
        </div>
      ))}
    </div>
  );
};

export default VerificationCallCard;
