import React, { useState, useEffect } from 'react';
import { X, Check, Clock, ThumbsUp, ThumbsDown, Minus } from 'lucide-react';
import { PipelineCandidate } from './types';

interface HMReviewModalProps {
    show: boolean;
    candidate: PipelineCandidate | null;
    onClose: () => void;
    onSubmit: (decision: 'Approve' | 'Reject' | 'On Hold', feedback: string) => void;
    isSubmitting?: boolean;
}

const DECISIONS: { value: 'Approve' | 'Reject' | 'On Hold'; label: string; icon: React.ReactNode; color: string; activeColor: string }[] = [
    {
        value: 'Approve',
        label: 'Approve',
        icon: <ThumbsUp className="w-4 h-4" />,
        color: 'border-gray-200 text-gray-600 hover:border-green-300 hover:bg-green-50 hover:text-green-700',
        activeColor: 'border-green-500 bg-green-50 text-green-700 font-semibold',
    },
    {
        value: 'Reject',
        label: 'Reject',
        icon: <ThumbsDown className="w-4 h-4" />,
        color: 'border-gray-200 text-gray-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700',
        activeColor: 'border-red-500 bg-red-50 text-red-700 font-semibold',
    },
    {
        value: 'On Hold',
        label: 'On Hold',
        icon: <Minus className="w-4 h-4" />,
        color: 'border-gray-200 text-gray-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700',
        activeColor: 'border-amber-500 bg-amber-50 text-amber-700 font-semibold',
    },
];

const SUBMIT_COLORS: Record<string, string> = {
    Approve: 'bg-green-600 hover:bg-green-700',
    Reject: 'bg-red-600 hover:bg-red-700',
    'On Hold': 'bg-amber-600 hover:bg-amber-700',
};

export const HMReviewModal: React.FC<HMReviewModalProps> = ({
    show,
    candidate,
    onClose,
    onSubmit,
    isSubmitting = false,
}) => {
    const [decision, setDecision] = useState<'Approve' | 'Reject' | 'On Hold' | null>(null);
    const [notes, setNotes] = useState('');

    useEffect(() => {
        if (show) {
            setDecision(null);
            setNotes('');
        }
    }, [show, candidate?.id]);

    if (!show || !candidate) return null;

    const handleSubmit = () => {
        if (!decision) return;
        onSubmit(decision, notes.trim() || `${decision} by Hiring Manager`);
    };

    const submitBtnColor = decision ? SUBMIT_COLORS[decision] : 'bg-gray-300 cursor-not-allowed';

    return (
        <>
            {/* Backdrop */}
            <div
                className="fixed inset-0 bg-black/50 z-[100]"
                onClick={onClose}
            />

            {/* Modal */}
            <div className="fixed inset-0 flex items-center justify-center p-4 z-[101] pointer-events-none">
                <div className="w-full max-w-md bg-white rounded-xl shadow-xl pointer-events-auto flex flex-col">

                    {/* Header */}
                    <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                        <div>
                            <h2 className="text-base font-semibold text-gray-900">HM Review</h2>
                            <p className="text-xs text-gray-500 mt-0.5">Hiring Manager decision required to proceed</p>
                        </div>
                        <button
                            onClick={onClose}
                            className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Body */}
                    <div className="px-5 py-4 space-y-4">

                        {/* Candidate info */}
                        <div className="bg-gray-50 rounded-lg px-4 py-3">
                            <p className="text-sm font-semibold text-gray-900">{candidate.name}</p>
                            <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1">
                                {candidate.experience && (
                                    <span className="text-xs text-gray-500">{candidate.experience} exp</span>
                                )}
                                {candidate.currentCompany && (
                                    <span className="text-xs text-gray-500">{candidate.currentCompany}</span>
                                )}
                                {candidate.appliedDate && (
                                    <span className="text-xs text-gray-500">
                                        Applied {new Date(candidate.appliedDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Decision buttons */}
                        <div>
                            <p className="text-xs font-medium text-gray-700 mb-2">Decision</p>
                            <div className="flex gap-2">
                                {DECISIONS.map(d => (
                                    <button
                                        key={d.value}
                                        onClick={() => setDecision(d.value)}
                                        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-sm transition-all ${decision === d.value ? d.activeColor : d.color}`}
                                    >
                                        {d.icon}
                                        {d.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Notes */}
                        <div>
                            <label className="text-xs font-medium text-gray-700 block mb-1.5">
                                Notes <span className="text-gray-400 font-normal">(optional)</span>
                            </label>
                            <textarea
                                value={notes}
                                onChange={e => setNotes(e.target.value)}
                                placeholder="Add any comments or reasoning..."
                                rows={3}
                                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none transition-all"
                            />
                        </div>

                        {/* Block notice */}
                        <p className="text-xs text-gray-400 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                            Candidate cannot be moved to the next stage without an HM decision.
                        </p>
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-100">
                        <button
                            onClick={onClose}
                            className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleSubmit}
                            disabled={!decision || isSubmitting}
                            className={`px-5 py-2 text-sm text-white rounded-lg transition-colors flex items-center gap-1.5 ${submitBtnColor}`}
                        >
                            {isSubmitting ? (
                                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                            ) : (
                                <Check className="w-4 h-4" />
                            )}
                            Submit Decision
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
};
