import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useRealtime } from '../../hooks/useRealtime';
import { callsApi, statusText, Verification, VerificationDetails, when } from '../../components/new-dashboard/VerificationCallCard';

// Every AI verification call, for Admin and SuperAdmin. Corrections waiting for approval come first.

const FILTERS: Record<string, (v: Verification) => boolean> = {
  All: () => true,
  'Needs approval': v => v.review_status === 'pending',
  'In progress': v => ['requested', 'calling', 'retry_scheduled', 'callback'].includes(v.status),
  Answered: v => v.status === 'completed',
  'Not reached': v => ['exhausted', 'not_sent', 'dnc_blocked'].includes(v.status),
};

const VerificationCalls: React.FC = () => {
  const [rows, setRows] = React.useState<Verification[] | null>(null);
  const [error, setError] = React.useState('');
  const [filter, setFilter] = React.useState('All');
  const [openId, setOpenId] = React.useState<number | null>(null);

  const load = React.useCallback(() => {
    callsApi('')
      .then(d => { setRows(d.data); setError(''); })
      .catch(e => setError(e.message));
  }, []);
  React.useEffect(load, [load]);
  useRealtime({ candidate_updated: load });

  const shown = (rows || []).filter(FILTERS[filter]);

  return (
    <div className="p-6 pb-24">{/* room for the floating assistant button */}
      <h1 className="text-xl font-semibold text-gray-900">Verification Calls</h1>
      <p className="text-sm text-gray-500 mt-1">Calls the AI agent makes to confirm a candidate's experience, notice period and work mode.</p>

      <div className="flex flex-wrap gap-2 mt-4" role="group" aria-label="Filter calls">
        {Object.entries(FILTERS).map(([name, test]) => (
          <button
            key={name}
            type="button"
            aria-pressed={filter === name}
            onClick={() => setFilter(name)}
            className={`px-3 py-1.5 text-sm rounded-lg border ${filter === name ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}`}
          >
            {name} ({(rows || []).filter(test).length})
          </button>
        ))}
      </div>

      {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
      {!rows && !error && <p className="mt-6 text-sm text-gray-500">Loading calls…</p>}
      {rows && shown.length === 0 && (
        <p className="mt-6 text-sm text-gray-500">{rows.length ? 'No calls match this filter.' : 'No verification calls yet.'}</p>
      )}

      <ul className="mt-4 space-y-2">
        {shown.map(v => {
          const open = openId === v.id;
          return (
            <li key={v.id} className="bg-white border border-gray-200 rounded-lg text-sm">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : v.id)}
                className="w-full flex items-start gap-3 p-4 text-left hover:bg-gray-50 rounded-lg"
              >
                {open ? <ChevronDown className="w-4 h-4 mt-0.5 flex-shrink-0 text-gray-500" /> : <ChevronRight className="w-4 h-4 mt-0.5 flex-shrink-0 text-gray-500" />}
                <span className="flex-1 min-w-0">
                  <span className="font-semibold text-gray-900">{v.full_name}</span>
                  {v.job_title && <span className="text-gray-500"> · {v.job_title}</span>}
                  <span className="block text-gray-600 mt-0.5">{statusText(v)}</span>
                  {v.proposed_changes && (
                    <span className="block text-gray-700 mt-0.5">
                      {Object.values(v.proposed_changes).map(c => `${c.label}: ${c.from ?? 'not set'} → ${c.to}`).join(' · ')}
                    </span>
                  )}
                </span>
                {v.review_status === 'pending' && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 whitespace-nowrap">Needs approval</span>
                )}
                <span className="text-xs text-gray-500 whitespace-nowrap mt-0.5">{when(v.updated_at)}</span>
              </button>
              {open && (
                <div className="px-4 pb-4 pl-11">
                  <VerificationDetails v={v} canReview onChanged={load} open />
                  <Link to={`../candidates/${encodeURIComponent(v.candidate_id)}`} className="inline-block mt-3 text-blue-600 hover:underline">
                    Open candidate profile
                  </Link>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default VerificationCalls;
