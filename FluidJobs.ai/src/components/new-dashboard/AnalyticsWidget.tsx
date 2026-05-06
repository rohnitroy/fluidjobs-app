import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Inbox, Clock, UserCheck, UserX, Star, UserMinus,
  ArrowRight, CheckCircle, Calendar, MessageCircle,
  ChevronDown, TrendingUp, AlertCircle
} from 'lucide-react';
import { Candidate, InterviewStage, CandidateStatus } from './types';
import { useDashboardHeader } from './NewDashboardContainer';

const API = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

const getToken = () =>
  sessionStorage.getItem('fluidjobs_token') ||
  localStorage.getItem('superadmin_token') ||
  localStorage.getItem('token') || '';

// ── KPI Card ──────────────────────────────────────────────────────────────────
interface KPICardProps {
  label: string;
  value: string | number;
  icon: React.ComponentType<any>;
  colorClass: string;
  bgClass: string;
}

const KPICard: React.FC<KPICardProps> = ({ label, value, icon: Icon, colorClass, bgClass }) => (
  <div className="bg-white p-5 rounded-xl border border-gray-100 flex items-start gap-4 hover:shadow-sm transition-shadow">
    <div className={`${bgClass} ${colorClass} p-2.5 rounded-lg flex-shrink-0`}>
      <Icon className="w-4 h-4" strokeWidth={1.5} />
    </div>
    <div>
      <p className="text-2xl font-bold text-gray-900 leading-tight">{value}</p>
      <p className="text-xs text-gray-400 mt-0.5 font-medium">{label}</p>
    </div>
  </div>
);

// ── Funnel Bar ────────────────────────────────────────────────────────────────
const FunnelBar: React.FC<{ label: string; count: number; total: number }> = ({ label, count, total }) => {
  const pct = total > 0 ? Math.max((count / total) * 100, 1) : 0;
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-gray-500 font-medium w-28 flex-shrink-0 truncate" title={label}>{label}</span>
      <div className="flex-1 h-6 bg-gray-50 rounded-lg overflow-hidden border border-gray-100">
        <div
          className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-lg flex items-center justify-end pr-2 transition-all duration-700"
          style={{ width: `${pct}%` }}
        >
          {pct > 12 && <span className="text-white text-[10px] font-semibold">{count}</span>}
        </div>
      </div>
      {pct <= 12 && <span className="text-xs font-semibold text-gray-600 w-6 text-right">{count}</span>}
    </div>
  );
};

// ── Activity Item ─────────────────────────────────────────────────────────────
interface ActivityItem {
  id: string;
  changedBy: string;
  candidateName: string;
  fromStage: string;
  toStage: string;
  movedAt: string;
  reason?: string;
  timeAgo: string;
}

function timeAgo(isoStr: string): string {
  const diff = Math.floor((Date.now() - new Date(isoStr).getTime()) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

// ── Main Component ────────────────────────────────────────────────────────────
interface DashboardProps {
  jobId?: string;
  stages?: any[];
  candidates?: Candidate[];
}

const Dashboard: React.FC<DashboardProps> = ({ jobId, stages, candidates = [] }) => {
  const { setHeaderActions } = useDashboardHeader();
  const [timeFilter, setTimeFilter] = useState('all_time'); // Changed from 'this_month' to 'all_time'
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Debug logging
  useEffect(() => {
    console.log('AnalyticsWidget - Received props:', {
      jobId,
      stagesCount: stages?.length || 0,
      candidatesCount: candidates?.length || 0,
      firstThreeCandidates: candidates.slice(0, 3).map(c => ({
        id: c.id,
        name: c.name,
        currentStage: c.currentStage,
        appliedDate: c.appliedDate
      }))
    });
  }, [jobId, stages, candidates]);

  const filterOptions = [
    { label: 'All Time', value: 'all_time' },
    { label: 'Today', value: 'today' },
    { label: 'This Week', value: 'this_week' },
    { label: 'This Month', value: 'this_month' },
    { label: 'Last Month', value: 'last_month' },
  ];
  const activeLabel = filterOptions.find(o => o.value === timeFilter)?.label || 'All Time';

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Fetch recent pipeline activity from stage_history
  const fetchActivity = useCallback(async () => {
    if (!jobId) return;
    try {
      setActivityLoading(true);
      const res = await fetch(`${API}/api/pipeline-stages/activity/${jobId}?limit=30`, {
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.success && Array.isArray(data.activity)) {
        const items: ActivityItem[] = data.activity.map((r: any, i: number) => ({
          id: `${r.candidate_id}-${r.moved_at}-${i}`,
          changedBy: r.changed_by || 'System',
          candidateName: r.candidate_name || r.candidate_id,
          fromStage: r.from_stage || '',
          toStage: r.to_stage || '',
          movedAt: r.moved_at || new Date().toISOString(),
          reason: r.reason || '',
          timeAgo: timeAgo(r.moved_at || new Date().toISOString()),
        }));
        setActivity(items);
      }
    } catch (err) {
      console.error('Activity fetch error:', err);
    } finally {
      setActivityLoading(false);
    }
  }, [jobId]);

  useEffect(() => { fetchActivity(); }, [fetchActivity]);

  // Auto-refresh activity every 30s
  useEffect(() => {
    const interval = setInterval(fetchActivity, 30000);
    return () => clearInterval(interval);
  }, [fetchActivity]);

  // Header: date filter dropdown (also rendered on tab)
  useEffect(() => {
    const DateFilter = () => (
      <div ref={dropdownRef} className="relative">
        <button
          onClick={() => setDropdownOpen(p => !p)}
          className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold bg-white border border-gray-200 rounded-lg text-gray-700 hover:bg-gray-50 transition-all"
        >
          <Calendar className="w-3.5 h-3.5 text-gray-400" strokeWidth={1.5} />
          {activeLabel}
          <ChevronDown className={`w-3 h-3 text-gray-400 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
        </button>
        {dropdownOpen && (
          <div className="absolute right-0 mt-1 w-40 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden z-50">
            {filterOptions.map(opt => (
              <button
                key={opt.value}
                onClick={() => { setTimeFilter(opt.value); setDropdownOpen(false); }}
                className={`w-full text-left px-4 py-2 text-xs font-medium transition-colors ${timeFilter === opt.value ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-gray-50'}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>
    );
    setHeaderActions(<DateFilter />);
    return () => setHeaderActions(null);
  }, [timeFilter, dropdownOpen, activeLabel, setHeaderActions]);

  // Date filter component for rendering on the tab
  const DateFilterComponent = () => (
    <div ref={dropdownRef} className="relative">
      <button
        onClick={() => setDropdownOpen(p => !p)}
        className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold bg-white border border-gray-200 rounded-lg text-gray-700 hover:bg-gray-50 transition-all"
      >
        <Calendar className="w-3.5 h-3.5 text-gray-400" strokeWidth={1.5} />
        {activeLabel}
        <ChevronDown className={`w-3 h-3 text-gray-400 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
      </button>
      {dropdownOpen && (
        <div className="absolute right-0 mt-1 w-40 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden z-50">
          {filterOptions.map(opt => (
            <button
              key={opt.value}
              onClick={() => { setTimeFilter(opt.value); setDropdownOpen(false); }}
              className={`w-full text-left px-4 py-2 text-xs font-medium transition-colors ${timeFilter === opt.value ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-gray-50'}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  // Filter candidates by time period
  const filteredCandidates = useMemo(() => {
    console.log('AnalyticsWidget - Filtering candidates:', {
      totalCandidates: candidates.length,
      timeFilter,
      sampleAppliedDates: candidates.slice(0, 3).map(c => ({
        name: c.name,
        appliedDate: c.appliedDate,
        parsed: new Date(c.appliedDate).toISOString()
      }))
    });
    
    if (!candidates.length) return [];
    
    // If 'all_time', return all candidates without filtering
    if (timeFilter === 'all_time') {
      console.log('AnalyticsWidget - All Time filter, returning all candidates');
      return candidates;
    }
    
    const now = new Date();
    const cutoff = new Date();
    switch (timeFilter) {
      case 'today': cutoff.setHours(0, 0, 0, 0); break;
      case 'this_week': cutoff.setDate(now.getDate() - now.getDay()); cutoff.setHours(0, 0, 0, 0); break;
      case 'this_month': cutoff.setDate(1); cutoff.setHours(0, 0, 0, 0); break;
      case 'last_month': {
        cutoff.setMonth(now.getMonth() - 1); cutoff.setDate(1); cutoff.setHours(0, 0, 0, 0);
        const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
        const filtered = candidates.filter(c => {
          const d = new Date(c.appliedDate);
          return d >= cutoff && d <= endOfLastMonth;
        });
        console.log('AnalyticsWidget - After filtering:', {
          filteredCount: filtered.length,
          cutoff: cutoff.toISOString(),
          endOfLastMonth: endOfLastMonth.toISOString()
        });
        return filtered;
      }
      default: 
        console.log('AnalyticsWidget - No filter, returning all candidates');
        return candidates;
    }
    const filtered = candidates.filter(c => new Date(c.appliedDate) >= cutoff);
    console.log('AnalyticsWidget - After filtering:', {
      filteredCount: filtered.length,
      cutoff: cutoff.toISOString(),
      now: now.toISOString()
    });
    return filtered;
  }, [candidates, timeFilter]);

  // KPI stats from real candidate data
  const stats = useMemo(() => {
    const total = filteredCandidates.length;
    const byStage: Record<string, number> = {};
    filteredCandidates.forEach(c => {
      const s = c.currentStage || 'Applied';
      byStage[s] = (byStage[s] || 0) + 1;
    });

    const terminalStages = [InterviewStage.REJECTED, InterviewStage.DROPPED, InterviewStage.NO_SHOW];
    const active = filteredCandidates.filter(c => !terminalStages.includes(c.currentStage as InterviewStage) && c.currentStage !== InterviewStage.JOINED).length;
    const shortlisted = (byStage[InterviewStage.CV_SHORTLIST] || 0) + (byStage[InterviewStage.CV_SHORTLISTED] || 0);
    const rejected = terminalStages.reduce((s, st) => s + (byStage[st] || 0), 0);
    const selected = (byStage[InterviewStage.SELECTED] || 0) + (byStage[InterviewStage.JOINED] || 0);
    const onHold = byStage[InterviewStage.ON_HOLD] || 0;

    return { total, active, shortlisted, rejected, selected, onHold, byStage };
  }, [filteredCandidates]);

  // Funnel stages
  const funnelStages = useMemo(() => {
    const order = [
      { label: 'Total Applied', key: 'total' },
      { label: 'Screening', key: InterviewStage.SCREENING },
      { label: 'HM Review', key: InterviewStage.HM_REVIEW },
      { label: 'CV Shortlist', key: InterviewStage.CV_SHORTLIST },
      { label: 'L1 Technical', key: InterviewStage.L1_TECHNICAL },
      { label: 'L2 Technical', key: InterviewStage.L2_TECHNICAL },
      { label: 'HR Round', key: InterviewStage.HR_ROUND },
      { label: 'Management', key: InterviewStage.MANAGEMENT_ROUND },
      { label: 'Selected', key: InterviewStage.SELECTED },
    ];

    // If job has custom stages, use those instead of defaults
    if (stages && stages.length > 0) {
      const custom = [
        { label: 'Total Applied', key: 'total' },
        ...stages.map((s: any) => ({ label: s.name || s, key: s.name || s })),
        { label: 'Selected', key: InterviewStage.SELECTED },
      ];
      return custom.map(s => ({
        label: s.label,
        count: s.key === 'total' ? stats.total : (stats.byStage[s.key] || 0),
      }));
    }

    return order.map(s => ({
      label: s.label,
      count: s.key === 'total' ? stats.total : (stats.byStage[s.key] || 0),
    }));
  }, [stats, stages]);

  const conversionRate = stats.total > 0
    ? ((stats.selected / stats.total) * 100).toFixed(1)
    : '0.0';

  // Filter activity by time period
  const filteredActivity = useMemo(() => {
    if (!activity.length) return [];
    const now = Date.now();
    const cutoffMs: Record<string, number> = {
      today: 86400000,
      this_week: 7 * 86400000,
      this_month: 30 * 86400000,
      last_month: 60 * 86400000,
    };
    const ms = cutoffMs[timeFilter] || Infinity;
    return activity.filter(a => now - new Date(a.movedAt).getTime() <= ms);
  }, [activity, timeFilter]);

  return (
    <div className="space-y-6 pb-12">
      {/* Time Filter on Tab */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Executive Summary</h2>
          <p className="text-xs text-gray-500 mt-0.5">Overview of recruitment metrics and activity</p>
        </div>
        <DateFilterComponent />
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <KPICard label="Total Profiles" value={stats.total} icon={Inbox} colorClass="text-blue-600" bgClass="bg-blue-50" />
        <KPICard label="Active" value={stats.active} icon={Clock} colorClass="text-amber-600" bgClass="bg-amber-50" />
        <KPICard label="Shortlisted" value={stats.shortlisted} icon={UserCheck} colorClass="text-indigo-600" bgClass="bg-indigo-50" />
        <KPICard label="Rejected" value={stats.rejected} icon={UserX} colorClass="text-red-500" bgClass="bg-red-50" />
        <KPICard label="Selected" value={stats.selected} icon={Star} colorClass="text-emerald-600" bgClass="bg-emerald-50" />
        <KPICard label="On Hold" value={stats.onHold} icon={UserMinus} colorClass="text-slate-500" bgClass="bg-slate-100" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Recruitment Funnel */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-100 p-6">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-sm font-semibold text-gray-800">Recruitment Funnel</h3>
            <span className="text-xs font-semibold text-indigo-500 bg-indigo-50 px-2.5 py-1 rounded-full">
              {conversionRate}% conversion
            </span>
          </div>
          <div className="space-y-3">
            {funnelStages.map((s, i) => (
              <FunnelBar key={i} label={s.label} count={s.count} total={stats.total} />
            ))}
          </div>
          <div className="mt-5 pt-4 border-t border-gray-50 flex items-center justify-between text-[11px] text-gray-400 font-medium">
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
              {activeLabel}
            </span>
            <span>{stats.total} total candidates</span>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white rounded-xl border border-gray-100 p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-sm font-semibold text-gray-800">Recent Activity</h3>
            <button
              onClick={fetchActivity}
              className="text-[10px] text-gray-400 hover:text-blue-500 transition-colors font-medium"
              title="Refresh"
            >
              Refresh
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto max-h-80 pr-1">
            {activityLoading ? (
              <div className="flex items-center justify-center py-10">
                <div className="animate-spin rounded-full h-5 w-5 border-2 border-gray-200 border-t-blue-500" />
              </div>
            ) : filteredActivity.length > 0 ? (
              filteredActivity.map(item => (
                <div key={item.id} className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-gray-50 transition-colors group">
                  <div className="w-7 h-7 rounded-full bg-blue-50 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <ArrowRight className="w-3.5 h-3.5 text-blue-500" strokeWidth={2} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-gray-800 truncate">{item.changedBy}</span>
                      <span className="text-[10px] text-gray-400 whitespace-nowrap flex-shrink-0">{item.timeAgo}</span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">
                      moved{' '}
                      <span className="font-medium text-gray-700">{item.candidateName}</span>
                      {item.fromStage && item.toStage && (
                        <>
                          {' '}from{' '}
                          <span className="text-gray-600">{item.fromStage}</span>
                          {' '}→{' '}
                          <span className="font-semibold text-blue-600">{item.toStage}</span>
                        </>
                      )}
                    </p>
                    {item.reason && (
                      <p className="text-[10px] text-gray-400 mt-0.5 italic truncate">"{item.reason}"</p>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="w-10 h-10 bg-gray-50 rounded-xl flex items-center justify-center mb-3">
                  <Clock className="w-5 h-5 text-gray-300" strokeWidth={1} />
                </div>
                <p className="text-xs font-medium text-gray-500">No activity yet</p>
                <p className="text-[11px] text-gray-400 mt-1">
                  {jobId ? 'Stage moves will appear here in real time' : 'Open a job to see activity'}
                </p>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-gray-50 flex items-center justify-between text-[10px] text-gray-400 font-medium flex-shrink-0">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live · refreshes every 30s
            </span>
            <span>{filteredActivity.length} events</span>
          </div>
        </div>

      </div>
    </div>
  );
};

export default Dashboard;
