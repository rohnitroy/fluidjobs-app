import React, { useState, useRef, useEffect } from 'react';
import { X, AlertCircle, MessageSquare, User as LucideUser, ChevronDown, Check } from 'lucide-react';
import { PipelineCandidate, StageTransition } from './types';

// ── Custom Stage Dropdown ─────────────────────────────────────────────────────
interface CustomStageDropdownProps {
    value: string | null;
    options: string[];
    onChange: (stage: string) => void;
    placeholder: string;
    direction: 'forward' | 'backward';
}

const CustomStageDropdown: React.FC<CustomStageDropdownProps> = ({ value, options, onChange, placeholder, direction }) => {
    const [isOpen, setIsOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const isForward = direction === 'forward';

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setIsOpen(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className={`w-full px-4 py-2.5 bg-white border-2 rounded-lg flex items-center justify-between transition-all ${isOpen
                    ? isForward ? 'border-blue-500 ring-2 ring-blue-100' : 'border-amber-500 ring-2 ring-amber-100'
                    : 'border-gray-300 hover:border-gray-400'}`}
            >
                <span className={value ? 'text-gray-900 font-medium' : 'text-gray-400'}>{value || placeholder}</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''} ${isOpen ? (isForward ? 'text-blue-600' : 'text-amber-600') : 'text-gray-400'}`} />
            </button>
            {isOpen && (
                <div className="absolute z-50 w-full mt-2 bg-white border border-gray-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
                    {options.length === 0
                        ? <div className="px-4 py-3 text-sm text-gray-500 text-center">No stages available</div>
                        : options.map(opt => (
                            <button key={opt} type="button" onClick={() => { onChange(opt); setIsOpen(false); }}
                                className={`w-full px-4 py-2.5 text-left flex items-center justify-between transition-all ${value === opt
                                    ? isForward ? 'bg-blue-50 text-blue-700 font-medium' : 'bg-amber-50 text-amber-700 font-medium'
                                    : 'text-gray-700 hover:bg-gray-50'}`}>
                                <span>{opt}</span>
                                {value === opt && <Check className={`w-4 h-4 ${isForward ? 'text-blue-600' : 'text-amber-600'}`} />}
                            </button>
                        ))}
                </div>
            )}
        </div>
    );
};

// ── StageJumpModal ────────────────────────────────────────────────────────────
export interface StageAssignee {
    id: string;
    name: string;
    role?: string;
}

interface StageJumpModalProps {
    show: boolean;
    candidates: PipelineCandidate[];
    direction: 'forward' | 'backward';
    targetStage: string | null;
    feedback: string;
    availableStages: string[];
    // Assignment score (shown when target is Assignment stage)
    assignmentScore?: string;
    onAssignmentScoreChange?: (score: string) => void;
    // Inline interviewer picker (shown when 2+ assignees for target stage)
    stageAssignees?: StageAssignee[];
    selectedAssigneeIds?: string[];
    onAssigneeToggle?: (id: string) => void;
    onClose: () => void;
    onTargetStageChange: (stage: string) => void;
    onFeedbackChange: (feedback: string) => void;
    onExecute: () => void;
}

export const StageJumpModal: React.FC<StageJumpModalProps> = ({
    show, candidates, direction, targetStage, feedback, availableStages,
    assignmentScore = '', onAssignmentScoreChange,
    stageAssignees = [], selectedAssigneeIds = [], onAssigneeToggle,
    onClose, onTargetStageChange, onFeedbackChange, onExecute,
}) => {
    if (!show || !candidates || candidates.length === 0) return null;

    const isForward = direction === 'forward';
    // Assignment score — shown when moving TO Assignment stage OR from Assignment to L1 Technical
    const isAssignmentTarget = targetStage === 'Assignment';
    const isFromAssignmentToL1 = candidates.length > 0 && candidates[0].stage === 'Assignment' && targetStage === 'L1 Technical';
    const showAssignmentScore = (isAssignmentTarget || isFromAssignmentToL1) && isForward;

    const hasMultipleAssignees = stageAssignees.length >= 2;

    const canExecute = !!targetStage && !!feedback.trim()
        && (!showAssignmentScore || assignmentScore.trim() !== '')
        && (!hasMultipleAssignees || selectedAssigneeIds.length > 0);

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full mx-4 max-h-[90vh] flex flex-col">
                {/* Header */}
                <div className={`px-6 py-4 flex items-center justify-between rounded-t-2xl flex-shrink-0 ${isForward ? 'bg-gradient-to-r from-blue-600 to-indigo-600' : 'bg-gradient-to-r from-amber-600 to-orange-600'}`}>
                    <div className="flex items-center gap-3">
                        <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            {isForward
                                ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                                : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 17l-5-5m0 0l5-5m-5 5h12" />}
                        </svg>
                        <div>
                            <h3 className="text-lg font-semibold text-white">{isForward ? 'Move Candidate' : 'Move Backward'}</h3>
                            <p className="text-sm text-white/80">
                                {candidates.length === 1 ? candidates[0].name : `${candidates.length} candidates selected`}
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-white/80 hover:text-white"><X className="w-5 h-5" /></button>
                </div>

                {/* Scrollable content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                    {/* Current stage */}
                    <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                        <div className="text-xs font-medium text-gray-500 mb-1">{candidates.length === 1 ? 'Current Stage' : 'Moving From'}</div>
                        <div className="text-sm font-semibold text-gray-900">
                            {candidates.length === 1 ? candidates[0].stage : Array.from(new Set(candidates.map(c => c.stage))).join(', ')}
                        </div>
                    </div>

                    {/* Stage selection */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            {isForward ? 'Move to Stage' : 'Return to Stage'} <span className="text-red-500">*</span>
                        </label>
                        <CustomStageDropdown value={targetStage} options={availableStages} onChange={onTargetStageChange} placeholder="Select a stage..." direction={direction} />
                    </div>

                    {/* Inline interviewer picker — shown when 2+ users assigned to target stage */}
                    {hasMultipleAssignees && targetStage && (
                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                        <p className="text-xs font-semibold text-blue-800 mb-2">
                                Select {['CV Shortlist', 'Screening', 'HM Review'].includes(targetStage) ? 'recruiter(s)' : 'interviewer(s)'} for {targetStage} <span className="text-red-500">*</span>
                            </p>
                            <div className="space-y-1.5">
                                {stageAssignees.map(a => (
                                    <label key={a.id} className="flex items-center gap-2 cursor-pointer group">
                                        <input
                                            type="checkbox"
                                            checked={selectedAssigneeIds.includes(a.id)}
                                            onChange={() => onAssigneeToggle?.(a.id)}
                                            className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                                        />
                                        <span className="text-sm text-gray-800 group-hover:text-blue-700 transition-colors">{a.name}</span>
                                        {a.role && <span className="text-xs text-gray-400">({a.role})</span>}
                                    </label>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Assignment score — shown when moving to Assignment OR from Assignment to L1 Technical */}
                    {showAssignmentScore && (
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                Assignment Score (%) <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="number"
                                min="0"
                                max="100"
                                value={assignmentScore}
                                onChange={e => onAssignmentScoreChange?.(e.target.value)}
                                placeholder="e.g. 78"
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                            />
                            <p className="text-xs text-gray-400 mt-1">Score will be displayed on the candidate card and stored permanently.</p>
                        </div>
                    )}

                    {/* Feedback / reason */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            {isForward ? 'Reason / Feedback' : 'Reason for Moving Back'} <span className="text-red-500">*</span>
                        </label>
                        <textarea
                            value={feedback}
                            onChange={e => onFeedbackChange(e.target.value)}
                            rows={3}
                            placeholder={isForward ? 'Explain why this candidate is being moved...' : 'Explain why returning to this stage...'}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none transition-all"
                        />
                        <p className="text-xs text-gray-500 mt-1">Recorded in the hiring timeline.</p>
                    </div>
                </div>

                {/* Footer */}
                <div className="bg-gray-50 px-6 py-4 flex justify-end gap-2 border-t border-gray-200 rounded-b-2xl flex-shrink-0">
                    <button onClick={onClose} className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 font-medium">Cancel</button>
                    <button
                        onClick={onExecute}
                        disabled={!canExecute}
                        className={`px-4 py-2 rounded-lg font-medium transition-all ${!canExecute
                            ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                            : isForward ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-sm' : 'bg-amber-600 text-white hover:bg-amber-700 shadow-sm'}`}
                    >
                        {isForward ? 'Move Candidate' : 'Move Back'}
                    </button>
                </div>
            </div>
        </div>
    );
};

// ── FeedbackReviewModal ───────────────────────────────────────────────────────
export type FeedbackType = 'hm_review' | 'skip' | 'stage_move' | 'assignment' | 'interview' | 'general';

interface FeedbackReviewModalProps {
    show: boolean;
    candidate: PipelineCandidate | null;
    stage: string | null;
    feedbackData: { exists: boolean; feedback: string; isEmpty: boolean; timestamp?: string; providedBy?: string };
    feedbackType?: FeedbackType;
    stageHistory?: StageTransition[];
    onClose: () => void;
}

export const FeedbackReviewModal: React.FC<FeedbackReviewModalProps> = ({
    show, candidate, stage, stageHistory = [], onClose,
}) => {
    if (!show || !candidate || !stage) return null;

    const feedbackEntries = stageHistory
        .filter(Boolean)
        .filter((e: any) => e.type !== 'hm_decision') // HM decisions shown separately
        .map((entry: any) => ({
            stageName: entry.toStage || entry.stage || stage,
            date: entry.timestamp || entry.changedAt || '',
            by: entry.movedBy || entry.changedBy || entry.userName || 'Admin',
            feedback: (entry.reason || entry.feedback || '').trim(),
            assignmentScore: entry.assignmentScore ?? null,
            assignees: entry.assignees ?? null,
        }))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full mx-4 max-h-[85vh] flex flex-col">
                {/* Header */}
                <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-4 flex items-center justify-between rounded-t-2xl flex-shrink-0">
                    <div className="flex items-center gap-3">
                        <MessageSquare className="w-5 h-5 text-white" />
                        <div>
                            <h3 className="text-lg font-semibold text-white">Hiring Timeline</h3>
                            <p className="text-sm text-blue-100">{candidate.name}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-white/80 hover:text-white"><X className="w-5 h-5" /></button>
                </div>

                {/* Entries */}
                <div className="flex-1 overflow-y-auto p-6 space-y-3">
                    {feedbackEntries.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-16 text-center">
                            <MessageSquare className="w-10 h-10 text-gray-200 mb-3" />
                            <p className="text-sm font-medium text-gray-500">No movement recorded yet</p>
                        </div>
                    ) : feedbackEntries.map((entry, i) => (
                        <div key={i} className="bg-gray-50 border border-gray-200 rounded-xl p-4 hover:border-blue-200 hover:bg-blue-50/30 transition-colors">
                            {/* Stage + date */}
                            <div className="flex items-center justify-between mb-2">
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 border border-blue-200">
                                    {entry.stageName}
                                </span>
                                <span className="text-xs text-gray-400">
                                    {entry.date ? new Date(entry.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}
                                </span>
                            </div>

                            {/* By */}
                            <div className="flex items-center gap-1.5 mb-2">
                                <LucideUser className="w-3.5 h-3.5 text-gray-400" />
                                <span className="text-xs text-gray-500">By <span className="font-medium text-gray-700">{entry.by}</span></span>
                                {entry.assignees && entry.assignees.length > 0 && (
                                    <span className="text-xs text-indigo-600 ml-2">· Assigned: {entry.assignees.join(', ')}</span>
                                )}
                            </div>

                            {/* Assignment score pill */}
                            {entry.assignmentScore !== null && entry.assignmentScore !== undefined && (
                                <div className="mb-2">
                                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${Number(entry.assignmentScore) >= 70
                                        ? 'bg-green-50 text-green-700 border-green-200'
                                        : 'bg-orange-50 text-orange-700 border-orange-200'}`}>
                                        Assignment Score: {entry.assignmentScore}%
                                    </span>
                                </div>
                            )}

                            {/* Feedback */}
                            {entry.feedback ? (
                                <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap bg-white rounded-lg p-3 border border-gray-100">{entry.feedback}</p>
                            ) : (
                                <p className="text-sm text-gray-400 italic bg-white rounded-lg p-3 border border-gray-100">No feedback provided.</p>
                            )}
                        </div>
                    ))}
                </div>

                {/* Footer */}
                <div className="border-t border-gray-100 px-6 py-4 flex items-center justify-between bg-gray-50 rounded-b-2xl flex-shrink-0">
                    <span className="text-xs text-gray-400">{feedbackEntries.length} stage movement{feedbackEntries.length !== 1 ? 's' : ''}</span>
                    <button onClick={onClose} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm">Close</button>
                </div>
            </div>
        </div>
    );
};
