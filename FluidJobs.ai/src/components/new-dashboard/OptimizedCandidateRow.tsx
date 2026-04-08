import React, { memo } from 'react';
import { CheckCircle, AlertCircle, Clock, Eye, User, ChevronRight, ChevronLeft, MessageSquare } from 'lucide-react';
import { PipelineCandidate, InterviewStage } from './types';
import { STATUS_COLORS } from './constants';

interface OptimizedCandidateRowProps {
  candidate: PipelineCandidate;
  index: number;
  boardStages: InterviewStage[];
  auditStatus: {
    status: 'healthy' | 'warning' | 'critical';
    reasons: string[];
    feedbackViolations: number;
    flags: Array<{
      type: string;
      severity: 'critical' | 'warning';
      message: string;
      details?: string;
    }>;
    criticalCount: number;
    warningCount: number;
  };
  feedbackStatus: 'submitted' | 'incomplete' | 'pending' | 'missing';
  skippedStages?: InterviewStage[];
  onViewProfile: (id: string) => void;
  onRowClick: (candidate: PipelineCandidate) => void;
  onStageJump?: (candidate: PipelineCandidate, direction: 'forward' | 'backward') => void;
  onViewFeedback?: (candidate: PipelineCandidate, stage: InterviewStage) => void;
}

// ── Audit flag chip config ────────────────────────────────────────────────────
const FLAG_CONFIG: Record<string, { bg: string; text: string; border: string; label: string }> = {
  moved_without_feedback: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', label: 'No Feedback' },
  low_score_advanced:     { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', label: 'Low Score' },
  aging_exceeds_sla:      { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', label: 'Aging Risk' },
  no_hiring_manager:      { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', label: 'No Owner' },
  skipped_stage:          { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200', label: 'Stage Skipped' },
  assignment_gap:         { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200', label: 'Unassigned' },
};

const OptimizedCandidateRow: React.FC<OptimizedCandidateRowProps> = memo(({
  candidate,
  index,
  boardStages,
  auditStatus,
  feedbackStatus,
  skippedStages = [],
  onViewProfile,
  onRowClick,
  onStageJump,
  onViewFeedback,
}) => {
  const currentStageIndex = boardStages.indexOf(candidate.stage as InterviewStage);
  const progressPct = Math.round(((currentStageIndex + 1) / boardStages.length) * 100);
  const resumeScore = (candidate as any).resumeScore || (candidate as any).resume_score || 0;

  // Recruiter — prefer assignedRecruiters, fall back to hiringManager
  const assigned = (candidate as any).assignedRecruiters || [];
  const recruiterDisplay = assigned.length > 0
    ? assigned.map((r: any) => r.recruiterName?.split(' ')[0]).join(', ')
    : ((candidate as any).hiringManager && (candidate as any).hiringManager !== 'Not Assigned'
        ? (candidate as any).hiringManager
        : null);

  // Applied date
  const appliedDate = candidate.appliedDate
    ? new Date(candidate.appliedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';

  // Aging color
  const agingColor = candidate.aging > 21 ? 'text-red-600' : candidate.aging > 10 ? 'text-amber-600' : 'text-gray-400';

  // Health indicator
  const healthDot = auditStatus.status === 'healthy'
    ? 'bg-green-500'
    : auditStatus.status === 'warning'
    ? 'bg-amber-500'
    : 'bg-red-500';

  return (
    <tr
      className="group border-b border-gray-50 hover:bg-blue-50/30 transition-colors duration-150 cursor-pointer"
      onClick={() => onRowClick(candidate)}
    >
      {/* ── Candidate ─────────────────────────────────────────────────────── */}
      <td className="px-5 py-3.5">
        <div className="flex items-center gap-3">
          {/* Health dot */}
          <div className={`w-2 h-2 rounded-full flex-shrink-0 ${healthDot}`} title={auditStatus.status} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <button
                onClick={(e) => { e.stopPropagation(); onViewProfile(candidate.id); }}
                className="text-sm font-semibold text-gray-900 hover:text-blue-600 transition-colors truncate block max-w-[140px]"
                title={candidate.name}
              >
                {candidate.name}
              </button>
              {resumeScore >= 80 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-green-100 text-green-700 text-[9px] font-bold rounded-full border border-green-200 flex-shrink-0">
                  ⚡ {resumeScore}%
                </span>
              )}
              {resumeScore >= 60 && resumeScore < 80 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-amber-100 text-amber-700 text-[9px] font-bold rounded-full border border-amber-200 flex-shrink-0">
                  ⚡ {resumeScore}%
                </span>
              )}
              {resumeScore > 0 && resumeScore < 60 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-red-50 text-red-600 text-[9px] font-bold rounded-full border border-red-200 flex-shrink-0">
                  ⚡ {resumeScore}%
                </span>
              )}
            </div>
            <span className="text-xs text-gray-400 truncate block max-w-[160px]" title={(candidate as any).email}>
              {(candidate as any).email || '—'}
            </span>
            {/* Top matched skills */}
            {(() => {
              const matched: string[] = (candidate as any).matchedSkills || [];
              const fallback: string[] = (candidate as any).skills || [];
              const display = (matched.length > 0 ? matched : fallback).slice(0, 3);
              if (display.length === 0) return null;
              return (
                <div className="flex flex-wrap gap-0.5 mt-1">
                  {display.map(s => (
                    <span key={s} className="px-1.5 py-0.5 bg-blue-50 text-blue-600 text-[9px] font-medium rounded border border-blue-100">{s}</span>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      </td>

      {/* ── Stage ─────────────────────────────────────────────────────────── */}
      <td className="px-5 py-3.5">
        <div className="flex flex-col gap-1">
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${STATUS_COLORS[candidate.stage as InterviewStage] || 'bg-gray-100 text-gray-700 border-gray-200'}`}>
            {candidate.stage}
          </span>
          <div className="flex items-center gap-1.5">
            <Clock className={`w-3 h-3 flex-shrink-0 ${agingColor}`} />
            <span className={`text-[10px] font-medium ${agingColor}`}>{candidate.aging}d</span>
            {skippedStages.length > 0 && (
              <span className="text-[10px] text-orange-600 font-medium">· {skippedStages.length} skipped</span>
            )}
          </div>
        </div>
      </td>

      {/* ── Progress ──────────────────────────────────────────────────────── */}
      <td className="px-5 py-3.5">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <div className="w-24 h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${progressPct >= 75 ? 'bg-green-500' : progressPct >= 40 ? 'bg-blue-500' : 'bg-gray-400'}`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-[10px] text-gray-400 font-medium">{progressPct}%</span>
          </div>
          <span className="text-[10px] text-gray-400">
            {appliedDate}
          </span>
        </div>
      </td>

      {/* ── Recruiter ─────────────────────────────────────────────────────── */}
      <td className="px-5 py-3.5">
        {recruiterDisplay ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-purple-700">
            <div className="w-5 h-5 rounded-full bg-purple-100 flex items-center justify-center text-[9px] font-bold text-purple-700 flex-shrink-0">
              {recruiterDisplay.charAt(0).toUpperCase()}
            </div>
            {recruiterDisplay}
          </span>
        ) : (
          <span className="text-xs text-gray-300 italic">Unassigned</span>
        )}
      </td>

      {/* ── Resume Score ──────────────────────────────────────────────────── */}
      <td className="px-5 py-3.5">
        {resumeScore > 0 ? (
          <div className="flex flex-col gap-0.5">
            <span className={`text-sm font-bold ${resumeScore >= 80 ? 'text-green-600' : resumeScore >= 60 ? 'text-amber-600' : 'text-red-600'}`}>
              {resumeScore}
            </span>
            <div className="w-12 h-1 bg-gray-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${resumeScore >= 80 ? 'bg-green-500' : resumeScore >= 60 ? 'bg-amber-500' : 'bg-red-500'}`}
                style={{ width: `${resumeScore}%` }}
              />
            </div>
          </div>
        ) : (
          <span className="text-xs text-gray-300">—</span>
        )}
      </td>

      {/* ── Audit ─────────────────────────────────────────────────────────── */}
      <td className="px-5 py-3.5">
        {auditStatus.flags.length === 0 ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-green-700 bg-green-50 px-2 py-0.5 rounded-full border border-green-200">
            <CheckCircle className="w-3 h-3" />
            Healthy
          </span>
        ) : (
          <div className="flex flex-col gap-1">
            {(() => {
              const first = auditStatus.flags[0];
              const cfg = FLAG_CONFIG[first.type] || { bg: 'bg-gray-50', text: 'text-gray-700', border: 'border-gray-200', label: 'Issue' };
              return (
                <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${cfg.bg} ${cfg.text} ${cfg.border} whitespace-nowrap`}
                  title={first.message}>
                  <AlertCircle className="w-3 h-3 flex-shrink-0" />
                  {cfg.label}
                </span>
              );
            })()}
            {auditStatus.flags.length > 1 && (
              <span className="text-[10px] text-gray-400 pl-1">+{auditStatus.flags.length - 1} more</span>
            )}
          </div>
        )}
      </td>

      {/* ── Actions ───────────────────────────────────────────────────────── */}
      <td className="px-4 py-3.5">
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {onStageJump && (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); onStageJump(candidate, 'backward'); }}
                className="p-1.5 text-gray-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                title="Move back"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); onStageJump(candidate, 'forward'); }}
                className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                title="Move forward"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {onViewFeedback && (
            <button
              onClick={(e) => { e.stopPropagation(); onViewFeedback(candidate, candidate.stage as InterviewStage); }}
              className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
              title="View feedback"
            >
              <MessageSquare className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={(e) => { e.stopPropagation(); onViewProfile(candidate.id); }}
            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
            title="View profile"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );
}, (prev, next) =>
  prev.candidate.id === next.candidate.id &&
  prev.candidate.stage === next.candidate.stage &&
  prev.candidate.aging === next.candidate.aging &&
  prev.auditStatus.status === next.auditStatus.status &&
  prev.auditStatus.flags.length === next.auditStatus.flags.length &&
  prev.feedbackStatus === next.feedbackStatus
);

OptimizedCandidateRow.displayName = 'OptimizedCandidateRow';
export default OptimizedCandidateRow;
