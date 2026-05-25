import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    Users, UserCheck, UserX, Clock, ChevronUp, ChevronDown,
    ArrowUpDown, Search, Loader2, RefreshCw, ChevronRight, AlertCircle
} from 'lucide-react';
import { apiFetch } from '../../utils/apiClient';
import { useToast } from '../../contexts/ToastContext';

const API = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

interface JobAssignment {
    job_id: number;
    job_title: string;
    responsibilities: string | string[] | null;
}

interface Summary {
    totalRecruiters: number;
    totalAssignedCandidates: number;
    totalUnassignedCandidates: number;
    avgCandidateAgingDays: number;
}

interface RecruiterRow {
    id: number;
    name: string;
    email: string;
    role: string;
    jobAssignments: JobAssignment[];
    jobs: number;
    rejected: number;
    onHold: number;
    dropped: number;
    selected: number;
    placed: number;
    joined: number;
    avgHiringTimeDays: number;
}

type SortKey = keyof Omit<RecruiterRow, 'email' | 'jobAssignments'>;

function parseResponsibilities(raw: string | string[] | null): string[] {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.filter(Boolean);
    try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter(Boolean);
        return [String(parsed)];
    } catch {
        return raw ? [String(raw)] : [];
    }
}

const AnimatedNumber: React.FC<{ value: number; suffix?: string }> = ({ value, suffix = '' }) => {
    const [display, setDisplay] = useState(0);
    const prev = useRef(0);
    useEffect(() => {
        const from = prev.current;
        const diff = value - from;
        if (diff === 0) return;
        const start = performance.now();
        const duration = 700;
        const tick = (now: number) => {
            const p = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - p, 3);
            setDisplay(Math.round(from + diff * eased));
            if (p < 1) requestAnimationFrame(tick);
            else prev.current = value;
        };
        requestAnimationFrame(tick);
    }, [value]);
    return <>{display.toLocaleString()}{suffix}</>;
};

interface StatCardProps {
    label: string; value: number; suffix?: string;
    icon: React.ReactNode; iconBg: string; delay?: number; mounted: boolean;
}
const StatCard: React.FC<StatCardProps> = ({ label, value, suffix, icon, iconBg, delay = 0, mounted }) => (
    <div className="bg-white border border-gray-100 rounded-xl p-5 flex items-center gap-4 hover:shadow-md transition-shadow duration-200"
        style={{ animation: `fadeInUp 0.4s ease-out ${delay}ms both` }}>
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${iconBg}`}>{icon}</div>
        <div className="min-w-0">
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-0.5">{label}</p>
            <p className="text-2xl font-semibold text-gray-900 tabular-nums leading-none">
                {mounted ? <AnimatedNumber value={value} suffix={suffix} /> : '—'}
            </p>
        </div>
    </div>
);

const JobAssignmentsPanel: React.FC<{ assignments: JobAssignment[] }> = ({ assignments }) => {
    if (!assignments.length) {
        return <div className="px-6 py-4 text-sm text-gray-400 italic">No job assignments found.</div>;
    }
    return (
        <div className="px-6 py-4 bg-slate-50 border-t border-gray-100">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
                Job Assignments &amp; Responsibilities
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {assignments.map((a) => {
                    const tags = parseResponsibilities(a.responsibilities);
                    return (
                        <div key={a.job_id} className="bg-white border border-gray-100 rounded-lg p-3">
                            <p className="text-sm font-medium text-gray-800 mb-2 truncate" title={a.job_title}>
                                {a.job_title || `Job #${a.job_id}`}
                            </p>
                            {tags.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                    {tags.map((tag, i) => (
                                        <span key={i} className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                                            {tag}
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <span className="text-xs text-gray-400 italic">No responsibilities listed</span>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

const RecruitersDashboard: React.FC = () => {
    const { showToast } = useToast();
    const [summary, setSummary] = useState<Summary>({ totalRecruiters: 0, totalAssignedCandidates: 0, totalUnassignedCandidates: 0, avgCandidateAgingDays: 0 });
    const [recruiters, setRecruiters] = useState<RecruiterRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [period, setPeriod] = useState<'all' | 'week' | 'month'>('all');
    const [search, setSearch] = useState('');
    const [sortKey, setSortKey] = useState<SortKey>('placed');
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
    const [mounted, setMounted] = useState(false);
    const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

    const token = useCallback(() =>
        sessionStorage.getItem('fluidjobs_token') ||
        localStorage.getItem('superadmin_token') ||
        localStorage.getItem('token') || '', []);

    const fetchData = useCallback(async () => {
        setLoading(true);
        setMounted(false);
        setError(null);
        try {
            const params = period !== 'all' ? `?period=${period}` : '';
            const response = await apiFetch(`${API}/api/recruiters-analytics${params}`, {
                headers: { Authorization: `Bearer ${token()}` },
                skipErrorToast: true // We'll handle errors ourselves
            });

            if (response.ok && response.data.success) {
                setSummary(response.data.summary);
                setRecruiters(response.data.recruiters || []);
                setError(null);
            } else if (!response.ok) {
                // Handle error
                if (response.status === 403) {
                    setError('You don\'t have permission to view recruiter analytics. Only Admin and SuperAdmin can access this feature.');
                    showToast('error', 'Access Denied', 'You don\'t have permission to view this page.', 7000);
                } else if (response.status === 401) {
                    setError('Your session has expired. Please refresh the page or log in again.');
                    showToast('error', 'Session Expired', 'Your session has expired. Please refresh the page.', 7000);
                } else {
                    setError('Failed to load recruiter analytics. Please try again.');
                    showToast('error', 'Error', response.data.error || 'Failed to load data', 5000);
                }
                console.error('Failed to fetch recruiter analytics:', response.data);
            }
        } catch (err) {
            console.error('Failed to fetch recruiter analytics:', err);
            setError('An unexpected error occurred. Please try again.');
            showToast('error', 'Error', 'An unexpected error occurred.', 5000);
        } finally {
            setLoading(false);
            setTimeout(() => setMounted(true), 50);
        }
    }, [period, token, showToast]);

    useEffect(() => { fetchData(); }, [fetchData]);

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
            r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q) ||
            (r.role || '').toLowerCase().includes(q)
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

    const Th: React.FC<{ col?: SortKey; children: React.ReactNode; align?: string; minWidth?: string }> = ({ col, children, align = 'left', minWidth }) => (
        <th onClick={() => col && toggleSort(col)}
            className={`px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap select-none ${col ? 'cursor-pointer group hover:text-gray-700' : ''} text-${align}`}
            style={minWidth ? { minWidth } : undefined}>
            {children}{col && <SortIcon col={col} />}
        </th>
    );

    return (
        <div className="h-full bg-gray-50 overflow-y-auto">
            <style>{`
                @keyframes fadeInUp { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }
                .rd-row:hover { background-color: #f8fafc; }
                .rd-expand-btn { display:flex; align-items:center; justify-content:center; width:28px; height:28px; border-radius:6px; border:1px solid #e5e7eb; background:white; cursor:pointer; transition:background 0.15s,border-color 0.15s; flex-shrink:0; }
                .rd-expand-btn:hover { background:#eff6ff; border-color:#bfdbfe; }
                .rd-expand-btn.open { background:#eff6ff; border-color:#93c5fd; }
                .rd-expand-btn svg { transition:transform 0.2s ease; }
                .rd-expand-btn.open svg { transform:rotate(90deg); }
            `}</style>

            {/* Error State */}
            {error && (
                <div className="bg-red-50 border-b border-red-200 p-6">
                    <div className="max-w-7xl mx-auto flex items-start gap-4">
                        <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
                        <div>
                            <h3 className="font-semibold text-red-900">Access Denied</h3>
                            <p className="text-red-700 text-sm mt-1">{error}</p>
                        </div>
                    </div>
                </div>
            )}

            {/* Loading State */}
            {loading && (
                <div className="flex items-center justify-center h-96">
                    <div className="text-center">
                        <Loader2 className="w-12 h-12 animate-spin text-blue-600 mx-auto mb-4" />
                        <p className="text-gray-600 font-medium">Loading recruiter analytics...</p>
                    </div>
                </div>
            )}

            {/* Success State */}
            {!loading && !error && (
                <>
                <div className="bg-white border-b border-gray-100 sticky top-0 z-10">
                    <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4 flex-wrap">
                        <div>
                            <h1 className="text-[24px] font-semibold text-gray-900 mb-1">Recruiters Performance</h1>
                            <p className="text-[14px] text-[#6B7280]">Global performance overview of all assigned users across jobs</p>
                        </div>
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
                                className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50" title="Refresh">
                                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                            </button>
                        </div>
                    </div>
                </div>

                <div className="w-full px-6 py-6 space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 max-w-full">
                    <StatCard label="Total Assigned Users" value={summary.totalRecruiters} icon={<Users className="w-5 h-5 text-blue-600" />} iconBg="bg-blue-50" delay={0} mounted={mounted} />
                    <StatCard label="Assigned Candidates" value={summary.totalAssignedCandidates} icon={<UserCheck className="w-5 h-5 text-emerald-600" />} iconBg="bg-emerald-50" delay={60} mounted={mounted} />
                    <StatCard label="Unassigned Candidates" value={summary.totalUnassignedCandidates} icon={<UserX className="w-5 h-5 text-amber-600" />} iconBg="bg-amber-50" delay={120} mounted={mounted} />
                    <StatCard label="Avg Candidate Aging" value={summary.avgCandidateAgingDays} suffix=" days" icon={<Clock className="w-5 h-5 text-purple-600" />} iconBg="bg-purple-50" delay={180} mounted={mounted} />
                </div>

                <div className="bg-white border border-gray-100 rounded-xl overflow-hidden" style={{ animation: 'fadeInUp 0.4s ease-out 240ms both' }}>
                    <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-4 flex-wrap">
                        <div>
                            <h2 className="text-sm font-semibold text-gray-900">Recruiters Performance</h2>
                            <p className="text-xs text-gray-400 mt-0.5">{filtered.length} user{filtered.length !== 1 ? 's' : ''} — click the arrow on any row to see job assignments</p>
                        </div>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                            <input type="text" placeholder="Search by name, email, role" value={search} onChange={e => setSearch(e.target.value)}
                                className="h-8 pl-9 pr-3 w-60 rounded-lg border border-gray-200 bg-gray-50 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-400/10 transition-all" />
                        </div>
                    </div>

                    <div className="w-full overflow-x-auto">
                        <table className="w-full text-left min-w-[1200px]">
                            <thead className="bg-gray-50/60 border-b border-gray-100">
                                <tr>
                                    <th className="px-4 py-3 w-10" />
                                    <Th col="name" minWidth="200px">Recruiter</Th>
                                    <Th minWidth="100px">Role</Th>
                                    <Th col="jobs" align="center" minWidth="70px">Jobs</Th>
                                    <Th col="rejected" align="center" minWidth="90px">Rejected</Th>
                                    <Th col="onHold" align="center" minWidth="90px">On Hold</Th>
                                    <Th col="dropped" align="center" minWidth="90px">Dropped</Th>
                                    <Th col="selected" align="center" minWidth="90px">Selected</Th>
                                    <Th col="placed" align="center" minWidth="140px">Selected+Joined</Th>
                                    <Th col="joined" align="center" minWidth="80px">Joined</Th>
                                    <Th col="avgHiringTimeDays" align="center" minWidth="130px">Avg Hiring Time</Th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr><td colSpan={11} className="py-16 text-center"><Loader2 className="w-5 h-5 text-gray-300 animate-spin mx-auto" /></td></tr>
                                ) : filtered.length === 0 ? (
                                    <tr><td colSpan={11} className="py-16 text-center text-sm text-gray-400">{search ? 'No users match your search' : 'No assigned users found'}</td></tr>
                                ) : filtered.map((r, idx) => {
                                    const isOpen = expandedRows.has(r.id);
                                    return (
                                        <React.Fragment key={r.id}>
                                            <tr className="rd-row border-t border-gray-50 transition-colors duration-100"
                                                style={{ animation: `fadeInUp 0.3s ease-out ${idx * 30}ms both` }}>
                                                <td className="px-4 py-3.5">
                                                    <button className={`rd-expand-btn${isOpen ? ' open' : ''}`} onClick={() => toggleExpand(r.id)} title={isOpen ? 'Collapse' : 'View job assignments'}>
                                                        <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                                                    </button>
                                                </td>
                                                <td className="px-4 py-3.5">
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
                                                <td className="px-4 py-3.5">
                                                    <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 capitalize">{r.role || 'User'}</span>
                                                </td>
                                                <td className="px-4 py-3.5 text-center"><span className="text-sm font-semibold text-gray-900 tabular-nums">{r.jobs}</span></td>
                                                <td className="px-4 py-3.5 text-center"><span className={`inline-block min-w-[28px] text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full ${r.rejected > 0 ? 'bg-red-50 text-red-600' : 'text-gray-400'}`}>{r.rejected}</span></td>
                                                <td className="px-4 py-3.5 text-center"><span className={`inline-block min-w-[28px] text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full ${r.onHold > 0 ? 'bg-amber-50 text-amber-600' : 'text-gray-400'}`}>{r.onHold}</span></td>
                                                <td className="px-4 py-3.5 text-center"><span className={`inline-block min-w-[28px] text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full ${r.dropped > 0 ? 'bg-orange-50 text-orange-600' : 'text-gray-400'}`}>{r.dropped}</span></td>
                                                <td className="px-4 py-3.5 text-center"><span className={`inline-block min-w-[28px] text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full ${r.selected > 0 ? 'bg-blue-50 text-blue-600' : 'text-gray-400'}`}>{r.selected}</span></td>
                                                <td className="px-4 py-3.5 text-center"><span className={`inline-block min-w-[28px] text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full ${r.placed > 0 ? 'bg-emerald-50 text-emerald-600' : 'text-gray-400'}`}>{r.placed}</span></td>
                                                <td className="px-4 py-3.5 text-center"><span className={`inline-block min-w-[28px] text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full ${r.joined > 0 ? 'bg-teal-50 text-teal-600' : 'text-gray-400'}`}>{r.joined}</span></td>
                                                <td className="px-4 py-3.5 text-center"><span className="text-sm text-gray-600 tabular-nums">{r.avgHiringTimeDays > 0 ? `${r.avgHiringTimeDays}d` : '—'}</span></td>
                                            </tr>
                                            {isOpen && (
                                                <tr>
                                                    <td colSpan={11} className="p-0">
                                                        <JobAssignmentsPanel assignments={r.jobAssignments} />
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
                            <span>Showing <span className="font-medium text-gray-600">{filtered.length}</span> of {recruiters.length} users</span>
                            <div className="flex items-center gap-3">
                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" /> Selected+Joined</span>
                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-teal-400 inline-block" /> Joined</span>
                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-400 inline-block" /> Rejected</span>
                            </div>
                        </div>
                    )}
                </div>
                </div>
                </>
            )}
        </div>
    );
};

export default RecruitersDashboard;
