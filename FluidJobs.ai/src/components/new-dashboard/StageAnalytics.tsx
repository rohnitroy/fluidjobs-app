import React, { useState, useEffect, useMemo } from 'react';
import { Download, TrendingUp, Users, CheckCircle, Clock, ArrowRight, XCircle } from 'lucide-react';
import { useDashboardHeader } from './NewDashboardContainer';

const API = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

const getToken = () =>
  sessionStorage.getItem('fluidjobs_token') ||
  localStorage.getItem('superadmin_token') ||
  localStorage.getItem('token') || '';

// Canonical stage order for the funnel
const STAGE_ORDER = [
  'Applied', 'Screening', 'CV Shortlist', 'HM Review', 'Assignment',
  'L1 Technical', 'L2 Technical', 'L3 Technical', 'L4 Technical',
  'HR Round', 'Management Round', 'Selected', 'Joined',
];

const TERMINAL = ['Rejected', 'Dropped', 'No Show', 'On Hold'];

interface Analytics {
  total: number;
  finalSelections: number;
  rejected: number;
  conversionRate: number;
  avgDaysToHire: number;
  stageCounts: Record<string, number>;
  passedThrough: Record<string, number>;
  stageAvgDays: Record<string, number>;
}

interface StageRow {
  stage: string;
  inStage: number;
  passedThrough: number;
  passRate: number;
  avgDays: number;
}

interface StageAnalyticsProps {
  jobId?: string;
}

const StageAnalytics: React.FC<StageAnalyticsProps> = ({ jobId }) => {
  const { setHeaderActions } = useDashboardHeader();
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!jobId) {
      setLoading(false);
      return;
    }
    const fetchAnalytics = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(`${API}/api/pipeline-stages/analytics/${jobId}`, {
          headers: { Authorization: `Bearer ${getToken()}` }
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.success) setAnalytics(data.analytics);
        else throw new Error(data.error || 'Failed to load analytics');
      } catch (err: any) {
        console.error('StageAnalytics error:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchAnalytics();
  }, [jobId]);

  useEffect(() => {
    setHeaderActions(
      <button className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors">
        <Download className="w-3.5 h-3.5" /> Export
      </button>
    );
    return () => setHeaderActions(null);
  }, [setHeaderActions]);

  // Build per-stage rows from analytics data
  const stageRows = useMemo((): StageRow[] => {
    if (!analytics) return [];
    const { stageCounts, passedThrough, stageAvgDays } = analytics;

    return STAGE_ORDER
      .filter(stage => (stageCounts[stage] || 0) > 0 || (passedThrough[stage] || 0) > 0)
      .map((stage) => {
        const inStage = stageCounts[stage] || 0;
        const passed = passedThrough[stage] || 0;
        const appeared = Math.max(inStage, passed);
        const passRate = appeared > 0 ? Math.round((passed / appeared) * 100) : 0;
        return {
          stage,
          inStage,
          passedThrough: passed,
          passRate,
          avgDays: stageAvgDays[stage] || 0,
        };
      });
  }, [analytics]);

  // Funnel stages for the overview strip
  const funnelStages = useMemo(() => {
    if (!analytics) return [];
    return STAGE_ORDER
      .filter(s => (analytics.passedThrough[s] || 0) > 0)
      .map(s => ({ stage: s, count: analytics.passedThrough[s] || 0 }));
  }, [analytics]);

  if (!jobId) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="w-12 h-12 bg-gray-50 rounded-xl flex items-center justify-center mb-3">
          <TrendingUp className="w-5 h-5 text-gray-300" />
        </div>
        <p className="text-sm text-gray-400 font-medium">Select a job to view analytics</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-7 w-7 border-2 border-gray-200 border-t-blue-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <XCircle className="w-8 h-8 text-red-300 mb-3" />
        <p className="text-sm text-gray-500 font-medium">Failed to load analytics</p>
        <p className="text-xs text-gray-400 mt-1">{error}</p>
      </div>
    );
  }

  const a = analytics!;

  return (
    <div className="flex flex-col gap-6 pb-12">

      {/* Summary Cards */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Total Applicants', value: a.total.toLocaleString(), icon: <Users className="w-4 h-4" />, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'Final Selections', value: a.finalSelections.toLocaleString(), icon: <CheckCircle className="w-4 h-4" />, color: 'text-emerald-600', bg: 'bg-emerald-50' },
          { label: 'Overall Conversion', value: `${a.conversionRate}%`, icon: <TrendingUp className="w-4 h-4" />, color: 'text-indigo-600', bg: 'bg-indigo-50' },
          { label: 'Avg. Days to Hire', value: `${a.avgDaysToHire}d`, icon: <Clock className="w-4 h-4" />, color: 'text-slate-600', bg: 'bg-slate-100' },
        ].map((card, i) => (
          <div key={i} className="bg-white rounded-xl border border-gray-100 p-5 flex items-start gap-4">
            <div className={`${card.bg} ${card.color} p-2.5 rounded-lg flex-shrink-0`}>
              {card.icon}
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900 leading-tight">{card.value}</p>
              <p className="text-xs text-gray-400 mt-0.5 font-medium">{card.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Stage Breakdown Table */}
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-50 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-800">Interview Stage Breakdown</h3>
            <p className="text-xs text-gray-400 mt-0.5">
              {a.total} applicant{a.total !== 1 ? 's' : ''} · {stageRows.length} active stages
            </p>
          </div>
          <span className="text-xs font-semibold text-indigo-500 bg-indigo-50 px-2.5 py-1 rounded-full">
            {a.conversionRate}% conversion
          </span>
        </div>

        {stageRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-12 h-12 bg-gray-50 rounded-xl flex items-center justify-center mb-3">
              <TrendingUp className="w-5 h-5 text-gray-300" />
            </div>
            <p className="text-sm text-gray-400 font-medium">No stage data yet</p>
            <p className="text-xs text-gray-300 mt-1">Data appears as candidates progress through stages</p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-50">
                {['Stage', 'Currently In', 'Passed Through', 'Rejected', 'Pass Rate', 'Avg. Days'].map(h => (
                  <th key={h} className={`px-6 py-3 text-[11px] font-semibold text-gray-400 uppercase tracking-wider ${h === 'Stage' ? 'text-left' : 'text-right'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {stageRows.map((row) => {
                const rateColor =
                  row.passRate >= 70 ? 'text-emerald-600 bg-emerald-50' :
                  row.passRate >= 45 ? 'text-amber-600 bg-amber-50' :
                  'text-red-500 bg-red-50';
                const rejected = Math.max(0, row.passedThrough - row.inStage);

                return (
                  <tr key={row.stage} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-400 flex-shrink-0" />
                        <span className="text-sm font-medium text-gray-700">{row.stage}</span>
                      </div>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <span className="text-sm font-semibold text-gray-800">{row.inStage}</span>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <span className="text-sm font-semibold text-emerald-600">{row.passedThrough}</span>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <span className="text-sm font-semibold text-red-400">{rejected}</span>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${rateColor}`}>
                        {row.passRate}%
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <span className="text-sm text-gray-400 font-medium">
                        {row.avgDays > 0 ? `${row.avgDays}d` : '—'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* Terminal stage summary */}
        {a.rejected > 0 && (
          <div className="px-6 py-3 border-t border-gray-50 flex items-center gap-6 bg-gray-50/40">
            <span className="text-xs text-gray-400 font-medium">Terminal outcomes:</span>
            <span className="text-xs font-semibold text-red-500">{a.rejected} rejected / dropped / no-show</span>
          </div>
        )}
      </div>

      {/* Funnel Overview */}
      {funnelStages.length > 1 && (
        <div className="bg-white rounded-xl border border-gray-100 p-6">
          <h3 className="text-sm font-semibold text-gray-800 mb-4">Funnel Overview</h3>
          <div className="flex items-center gap-1 flex-wrap">
            {funnelStages.map((item, idx) => (
              <React.Fragment key={item.stage}>
                <div className="flex flex-col items-center gap-1 min-w-[72px]">
                  <span className="text-lg font-bold text-gray-800">{item.count}</span>
                  <span className="text-[10px] text-gray-400 font-medium text-center leading-tight">{item.stage}</span>
                </div>
                {idx < funnelStages.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-gray-200 flex-shrink-0 mb-4" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

    </div>
  );
};

export default StageAnalytics;
