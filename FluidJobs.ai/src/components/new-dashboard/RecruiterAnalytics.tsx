import React, { useState, useEffect, useCallback } from 'react';
import { Users, UserCheck, UserX, Clock, ChevronUp, ChevronDown, ArrowUpDown, Search, Loader2, RefreshCw, ChevronRight } from 'lucide-react';
import { useDashboardHeader } from './NewDashboardContainer';

const API = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

const getToken = () =>
  sessionStorage.getItem('fluidjobs_token') ||
  localStorage.getItem('superadmin_token') ||
  localStorage.getItem('token') || '';

interface RecruiterRow {
  id: number;
  name: string;
  email: string;
  role: string;
  responsibilities: string[];
  totalManaged: number;
  rejected: number;
  onHold: number;
  dropped: number;
  selected: number;
  placed: number;
  joined: number;
  avgHiringTimeDays: number;
  // Calculated fields
  currentWorkload?: number;
  conversionRate?: number;
  successRate?: number;
}

type SortKey = keyof Omit<RecruiterRow, 'email' | 'responsibilities'>;

interface RecruiterAnalyticsProps {
  jobId?: string;
  teamAssignments?: Record<string, string[]>;
  users?: any[];
}

const formatResponsibility = (r: string) =>
  r.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

const RecruiterAnalytics: React.FC<RecruiterAnalyticsProps> = ({ jobId }) => {
  const { setHeaderActions } = useDashboardHeader();
  const [recruiters, setRecruiters] = useState<RecruiterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<'all' | 'week' | 'month'>('all');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('placed');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

  const fetchData = useCallback(async () => {
    if (!jobId) { setLoading(false); return; }
    setLoading(true);
    try {
      const params = period !== 'all' ? `?period=${period}` : '';
      const res = await fetch(`${API}/api/recruiters-analytics/by-job/${jobId}${params}`, {
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data.success) {
        // Calculate additional metrics
        const enrichedRecruiters = (data.recruiters || []).map((r: RecruiterRow) => {
          // Current workload = candidates not in terminal states (Selected, Joined, Rejected, Dropped, No Show)
          const currentWorkload = r.totalManaged - r.selected - r.joined - r.rejected - r.dropped;
          
          // Conversion rate = (Selected + Joined) / Total Managed * 100
          const conversionRate = r.totalManaged > 0 
            ? Math.round((r.placed / r.totalManaged) * 100) 
            : 0;
          
          // Success rate = Joined / (Selected + Joined) * 100 (how many selected actually joined)
          const successRate = r.placed > 0
            ? Math.round((r.joined / r.placed) * 100)
            : 0;
          
          return {
            ...r,
            currentWorkload: Math.max(0, currentWorkload),
            conversionRate,
            successRate
          };
        });
        
        setRecruiters(enrichedRecruiters);
      }
    } catch (err) {
      console.error('Failed to fetch job recruiter analytics:', err);
    } finally {
      setLoading(false);
    }
  }, [jobId, period]);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    setHeaderActions(
      <div className="flex items-center gap-2">
        <div className="flex items-center bg-gray-100 rounded-lg p-0.5 gap-0.5">
          {(['all', 'week', 'month'] as const).map(p => (
            <button key={p} onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${period === p ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
              {p === 'all' ? 'All Time' : p === 'week' ? 'This Week' : 'This Month'}
            </button>
          ))}
        </div>
        <button onClick={fetchData} disabled={loading}
          className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50" title="Refresh">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
    );
  }, [period, loading, fetchData, setHeaderActions]);

  const toggleExpand = (id: number) => {
    setExpandedRows(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('desc'); }
  };

  const filtered = React.useMemo(() => {
    const q = search.toLowerCase();
    const rows = recruiters.filter(r =>
      r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q) || r.role.toLowerCase().includes(q)
    );
    rows.sort((a, b) => {
      const av = a[sortKey] as number | string;
      const bv = b[sortKey] as number | string;
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
    return rows;
  }, [recruiters, search, sortKey, sortDir]);

  const SortIcon: React.FC<{ col: SortKey }> = ({ col }) => {
    if (sortKey !== col) return <ArrowUpDown className="w-3 h-3 ml-1 opacity-0 group-hover:opacity-40 transition-opacity inline" />;
    return sortDir === 'asc'
      ? <ChevronUp className="w-3 h-3 ml-1 text-blue-600 inline" />
      : <ChevronDown className="w-3 h-3 ml-1 text-blue-600 inline" />;
  };

  const Th: React.FC<{ col?: SortKey; children: React.ReactNode; align?: string; title?: string }> = ({ col, children, align = 'left', title }) => (
    <th onClick={() => col && toggleSort(col)}
      className={`px-2 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide select-none ${col ? 'cursor-pointer group hover:text-gray-700' : ''} text-${align}`}
      title={title}
    >
      {children}{col && <SortIcon col={col} />}
    </th>
  );

  if (!jobId) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Users className="w-10 h-10 text-gray-200 mb-3" />
        <p className="text-sm text-gray-400 font-medium">No job selected</p>
      </div>
    );
  }

  const COLS = 14;

  return (
    <div className="space-y-5">
      <style>{`
        .ra-expand-btn { display:flex; align-items:center; justify-content:center; width:26px; height:26px; border-radius:6px; border:1px solid #e5e7eb; background:white; cursor:pointer; transition:background 0.15s,border-color 0.15s; flex-shrink:0; }
        .ra-expand-btn:hover { background:#eff6ff; border-color:#bfdbfe; }
        .ra-expand-btn.open { background:#eff6ff; border-color:#93c5fd; }
        .ra-expand-btn svg { transition:transform 0.2s ease; }
        .ra-expand-btn.open svg { transform:rotate(90deg); }
      `}</style>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        {[
          { label: 'Assigned Recruiters', value: recruiters.length, icon: <Users className="w-5 h-5 text-blue-600" />, bg: 'bg-blue-50' },
          { label: 'Total Managed', value: recruiters.reduce((s, r) => s + r.totalManaged, 0), icon: <UserCheck className="w-5 h-5 text-emerald-600" />, bg: 'bg-emerald-50' },
          { label: 'Current Workload', value: recruiters.reduce((s, r) => s + (r.currentWorkload || 0), 0), icon: <Clock className="w-5 h-5 text-amber-600" />, bg: 'bg-amber-50', tooltip: 'Active candidates (not yet selected/joined/rejected)' },
          { label: 'Selected + Joined', value: recruiters.reduce((s, r) => s + r.placed, 0), icon: <UserX className="w-5 h-5 text-indigo-600" />, bg: 'bg-indigo-50' },
          { label: 'Avg Conversion', value: recruiters.length ? Math.round(recruiters.reduce((s, r) => s + (r.conversionRate || 0), 0) / recruiters.length) : 0, icon: <ChevronUp className="w-5 h-5 text-green-600" />, bg: 'bg-green-50', suffix: '%', tooltip: 'Average conversion rate across all recruiters' },
          { label: 'Avg Hiring Time', value: recruiters.length ? Math.round(recruiters.reduce((s, r) => s + r.avgHiringTimeDays, 0) / recruiters.length) : 0, icon: <Clock className="w-5 h-5 text-purple-600" />, bg: 'bg-purple-50', suffix: 'd' },
        ].map((card, i) => (
          <div key={i} className="bg-white border border-gray-100 rounded-xl p-5 flex items-center gap-4 shadow-sm" title={(card as any).tooltip}>
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${card.bg}`}>{card.icon}</div>
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-0.5">{card.label}</p>
              <p className="text-2xl font-semibold text-gray-900 tabular-nums">{card.value}{(card as any).suffix || ''}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Performance Table */}
      <div className="bg-white border border-gray-100 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">Recruiter Analytics</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              {filtered.length} recruiter{filtered.length !== 1 ? 's' : ''} assigned to this job — click the arrow to see responsibilities
            </p>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
            <input type="text" placeholder="Search recruiters" value={search} onChange={e => setSearch(e.target.value)}
              className="h-8 pl-9 pr-3 w-52 rounded-lg border border-gray-200 bg-gray-50 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-400/10 transition-all" />
          </div>
        </div>

        <div className="w-full">
          <table className="w-full text-left">
            <colgroup>
              <col style={{ width: '32px' }} />
              <col style={{ width: '20%' }} />
              <col style={{ width: '8%' }} />
              <col style={{ width: '7%' }} />
              <col style={{ width: '7%' }} />
              <col style={{ width: '6%' }} />
              <col style={{ width: '6%' }} />
              <col style={{ width: '6%' }} />
              <col style={{ width: '6%' }} />
              <col style={{ width: '8%' }} />
              <col style={{ width: '6%' }} />
              <col style={{ width: '7%' }} />
              <col style={{ width: '7%' }} />
              <col style={{ width: '6%' }} />
            </colgroup>
            <thead className="bg-gray-50/60 border-b border-gray-100">
              <tr>
                <th className="px-2 py-3 w-8" />
                <Th col="name">Recruiter</Th>
                <Th>Role</Th>
                <Th col="totalManaged" align="center">Managed</Th>
                <Th align="center" title="Active candidates (not yet in terminal state)">Workload</Th>
                <Th col="rejected" align="center">Rejected</Th>
                <Th col="onHold" align="center">On Hold</Th>
                <Th col="dropped" align="center">Dropped</Th>
                <Th col="selected" align="center">Selected</Th>
                <Th col="placed" align="center">Sel+Joined</Th>
                <Th col="joined" align="center">Joined</Th>
                <Th align="center" title="Conversion rate: (Selected + Joined) / Total Managed">Conv %</Th>
                <Th align="center" title="Success rate: Joined / (Selected + Joined)">Success %</Th>
                <Th col="avgHiringTimeDays" align="center">Avg Time</Th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={COLS} className="py-16 text-center"><Loader2 className="w-5 h-5 text-gray-300 animate-spin mx-auto" /></td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={COLS} className="py-16 text-center text-sm text-gray-400">{search ? 'No recruiters match your search' : 'No recruiters assigned to this job yet'}</td></tr>
              ) : filtered.map((r) => {
                const isOpen = expandedRows.has(r.id);
                return (
                  <React.Fragment key={r.id}>
                    <tr className="border-t border-gray-50 hover:bg-gray-50/60 transition-colors duration-100">
                      <td className="px-2 py-3">
                        <button className={`ra-expand-btn${isOpen ? ' open' : ''}`} onClick={() => toggleExpand(r.id)} title={isOpen ? 'Collapse' : 'View responsibilities'}>
                          <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                        </button>
                      </td>
                      <td className="px-2 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-xs font-semibold text-blue-700 flex-shrink-0">
                            {r.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">{r.name}</p>
                            <p className="text-xs text-gray-400 truncate">{r.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-3">
                        <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 capitalize">{r.role}</span>
                      </td>
                      <td className="px-2 py-3 text-center"><span className="text-sm font-semibold text-gray-900 tabular-nums">{r.totalManaged}</span></td>
                      <td className="px-2 py-3 text-center">
                        <span className={`inline-block min-w-[28px] text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full ${
                          (r.currentWorkload || 0) > 10 ? 'bg-red-50 text-red-600' : 
                          (r.currentWorkload || 0) > 5 ? 'bg-amber-50 text-amber-600' : 
                          'bg-green-50 text-green-600'
                        }`}>
                          {r.currentWorkload || 0}
                        </span>
                      </td>
                      <td className="px-2 py-3 text-center"><span className={`inline-block min-w-[28px] text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full ${r.rejected > 0 ? 'bg-red-50 text-red-600' : 'text-gray-400'}`}>{r.rejected}</span></td>
                      <td className="px-2 py-3 text-center"><span className={`inline-block min-w-[28px] text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full ${r.onHold > 0 ? 'bg-amber-50 text-amber-600' : 'text-gray-400'}`}>{r.onHold}</span></td>
                      <td className="px-2 py-3 text-center"><span className={`inline-block min-w-[28px] text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full ${r.dropped > 0 ? 'bg-orange-50 text-orange-600' : 'text-gray-400'}`}>{r.dropped}</span></td>
                      <td className="px-2 py-3 text-center"><span className={`inline-block min-w-[28px] text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full ${r.selected > 0 ? 'bg-blue-50 text-blue-600' : 'text-gray-400'}`}>{r.selected}</span></td>
                      <td className="px-2 py-3 text-center"><span className={`inline-block min-w-[28px] text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full ${r.placed > 0 ? 'bg-emerald-50 text-emerald-600' : 'text-gray-400'}`}>{r.placed}</span></td>
                      <td className="px-2 py-3 text-center"><span className={`inline-block min-w-[28px] text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full ${r.joined > 0 ? 'bg-teal-50 text-teal-600' : 'text-gray-400'}`}>{r.joined}</span></td>
                      <td className="px-2 py-3 text-center">
                        <span className={`text-sm font-semibold tabular-nums ${
                          (r.conversionRate || 0) >= 50 ? 'text-green-600' : 
                          (r.conversionRate || 0) >= 25 ? 'text-amber-600' : 
                          'text-red-600'
                        }`}>
                          {r.conversionRate || 0}%
                        </span>
                      </td>
                      <td className="px-2 py-3 text-center">
                        <span className={`text-sm font-semibold tabular-nums ${
                          (r.successRate || 0) >= 80 ? 'text-green-600' : 
                          (r.successRate || 0) >= 50 ? 'text-amber-600' : 
                          'text-gray-600'
                        }`}>
                          {r.successRate || 0}%
                        </span>
                      </td>
                      <td className="px-2 py-3 text-center"><span className="text-sm text-gray-600 tabular-nums">{r.avgHiringTimeDays > 0 ? `${r.avgHiringTimeDays}d` : '—'}</span></td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={COLS} className="p-0">
                          <div className="px-6 py-4 bg-slate-50 border-t border-gray-100">
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Responsibilities</p>
                            {r.responsibilities.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {r.responsibilities.map((resp, i) => (
                                  <span key={i} className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                                    {formatResponsibility(resp)}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400 italic">No responsibilities listed</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {!loading && filtered.length > 0 && (
          <div className="px-5 py-3 border-t border-gray-50 bg-gray-50/30 flex items-center justify-between text-xs text-gray-400">
            <span>Showing <span className="font-medium text-gray-600">{filtered.length}</span> of {recruiters.length} recruiters</span>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" /> Selected+Joined</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-teal-400 inline-block" /> Joined</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-400 inline-block" /> Rejected</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default RecruiterAnalytics;
