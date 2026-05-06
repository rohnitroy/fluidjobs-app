import React from 'react';
import { ArrowLeft, Download, Mail, Phone, Linkedin, FileText, MapPin, Calendar, Building, DollarSign, User, Clock, Briefcase, Check, X, AlertCircle, MessageSquare, XCircle, Lock, Sparkles } from 'lucide-react';
import { Candidate, InterviewStage, CandidateStatus } from './types';
import { CandidateService } from '../../services/candidateService';
import { ValidationService } from '../../services';
import { StageJumpModal } from './StageJumpModals';
import InterviewScheduler from '../interview/InterviewScheduler';
import TestLinkScheduler from '../interview/TestLinkScheduler';
import SkillsRadarChart from './SkillsRadarChart';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import SuccessModal from '../SuccessModal';

interface CandidateProfileProps {
  candidate: Candidate;
  onBack: () => void;
  onStageUpdate?: (candidateId: string, newStage: string) => void;
  onCandidateUpdate?: (updatedCandidate: Candidate) => void;
  onDirtyChange?: (isDirty: boolean) => void;
  jobId?: string;
  jobStages?: { name: string; order?: number }[];
}

type EditSection = 'contact' | 'experience' | 'compensation' | 'personal' | 'employment' | 'skills' | null;

interface CandidateComment {
  id: number;
  candidate_id: string;
  job_id: number | null;
  comment_text: string;
  author_id: string;
  author_name: string;
  author_role: string;
  created_at: string;
}

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

const CandidateProfile: React.FC<CandidateProfileProps> = ({ candidate, onBack, onStageUpdate, onCandidateUpdate, onDirtyChange, jobId, jobStages }) => {
  const [showMoveModal, setShowMoveModal] = React.useState(false);
  const [isEditing, setIsEditing] = React.useState(false);
  const [activeEditSection, setActiveEditSection] = React.useState<EditSection>(null);
  const [editedCandidate, setEditedCandidate] = React.useState<Candidate>(candidate);
  const [displayCandidate, setDisplayCandidate] = React.useState<Candidate>(candidate);
  const [showDiscardModal, setShowDiscardModal] = React.useState(false);
  const [showSaveModal, setShowSaveModal] = React.useState(false);
  const [showSuccessModal, setShowSuccessModal] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  // Stage jump modal state (mirrors pipeline board)
  const [showStageJumpModal, setShowStageJumpModal] = React.useState(false);
  const [jumpTargetStage, setJumpTargetStage] = React.useState<string | null>(null);
  const [jumpFeedback, setJumpFeedback] = React.useState('');
  const [isMovingStage, setIsMovingStage] = React.useState(false);
  
  // Interview Scheduler Modal state
  const [showInterviewScheduler, setShowInterviewScheduler] = React.useState(false);
  const [schedulerStage, setSchedulerStage] = React.useState<string>('');

  // Assignment score popup state
  const [showScorePopup, setShowScorePopup] = React.useState(false);
  const [pendingScore, setPendingScore] = React.useState('');
  const [savingScore, setSavingScore] = React.useState(false);

  // Test link modal state
  const [showTestLinkModal, setShowTestLinkModal] = React.useState(false);
  // Comments state
  const [comments, setComments] = React.useState<CandidateComment[]>([]);
  const [newComment, setNewComment] = React.useState('');
  const [isPostingComment, setIsPostingComment] = React.useState(false);

  // Edit history state (for "Old Data" PDF)
  const [editHistory, setEditHistory] = React.useState<any[]>([]);

  // Phase 5: Tab state
  const [activeTab, setActiveTab] = React.useState<'notes' | 'ai-insights' | 'resume' | 'activity'>('notes');

  // Edit lock: disabled once candidate has passed through all 3 of Screening, CV Shortlist, HM Review.
  // If any of those stages was jumped/skipped, editing stays open.
  const isEditLocked = React.useMemo(() => {
    const LOCK_STAGES = [InterviewStage.SCREENING, InterviewStage.CV_SHORTLIST, InterviewStage.HM_REVIEW];
    const visitedStages = new Set((candidate.stageHistory || []).map((h: any) => h.toStage || h.stage));
    const currentIdx = (candidate as any).BOARD_STAGES
      ? (candidate as any).BOARD_STAGES.indexOf(candidate.currentStage)
      : -1;
    // All 3 must have been visited (not just passed)
    const allThreeVisited = LOCK_STAGES.every(s => visitedStages.has(s));
    // Also check: candidate is past HM Review stage
    const hmReviewVisited = visitedStages.has(InterviewStage.HM_REVIEW);
    return allThreeVisited && hmReviewVisited;
  }, [candidate]);

  // Resolve current logged-in user for avatar display
  const currentUser = React.useMemo(() => {
    try {
      const u = JSON.parse(sessionStorage.getItem('fluidjobs_user') || localStorage.getItem('superadmin') || '{}');
      return { name: u.name || u.email || 'Me', role: u.role || 'User' };
    } catch { return { name: 'Me', role: 'User' }; }
  }, []);
  const currentUserInitials = currentUser.name.split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 2) || 'ME';

  // Load comments on mount / when candidate changes
  React.useEffect(() => {
    const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
    if (!token) return;
    const url = `${BACKEND_URL}/api/candidates/${candidate.id}/comments${jobId ? `?jobId=${jobId}` : ''}`;
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(data => { if (data.success) setComments(data.comments); })
      .catch(() => {});
  }, [candidate.id, jobId]);

  // Load edit history
  React.useEffect(() => {
    const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
    if (!token) return;
    fetch(`${BACKEND_URL}/api/candidates/${candidate.id}/edit-history`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(data => { if (data.success) setEditHistory(data.history || []); })
      .catch(() => {});
  }, [candidate.id]);

  const handlePostComment = async () => {
    if (!newComment.trim()) return;
    const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
    if (!token) return;
    setIsPostingComment(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/candidates/${candidate.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ comment_text: newComment.trim(), job_id: jobId ? parseInt(jobId) : undefined })
      });
      const data = await res.json();
      if (data.success) {
        setComments(prev => [...prev, data.comment]);
        setNewComment('');
      }
    } catch (e) {
      console.error('Failed to post comment', e);
    } finally {
      setIsPostingComment(false);
    }
  };

  React.useEffect(() => {
    setDisplayCandidate(candidate);
    setEditedCandidate(candidate);
  }, [candidate]);

  // Check for unsaved changes
  React.useEffect(() => {
    if (!onDirtyChange) return;

    // Simple deep comparison
    const isDirty = isEditing && JSON.stringify(displayCandidate) !== JSON.stringify(editedCandidate);
    onDirtyChange(isDirty);

  }, [isEditing, displayCandidate, editedCandidate, onDirtyChange]);

  const handleEditClick = () => {
    setIsEditing(true);
    setEditedCandidate({ ...displayCandidate });
  };

  const handleCancelClick = () => {
    setShowDiscardModal(true);
  };

  const handleConfirmDiscard = () => {
    setIsEditing(false);
    setEditedCandidate({ ...displayCandidate });
    setShowDiscardModal(false);
  };

  const handleSaveClick = () => {
    setShowSaveModal(true);
  };



  const handleExportHistory = async (stageName: string) => {
    // Only show if this stage was actually visited AND there's history
    const visitedStages = new Set((candidate.stageHistory || []).map((h: any) => h.toStage || h.stage));
    if (!visitedStages.has(stageName)) {
      alert(`No edit history available — ${stageName} was not visited.`);
      return;
    }
    if (editHistory.length === 0) {
      alert('No changes have been made to this candidate\'s details.');
      return;
    }

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth  = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const brandBlue  = [66, 133, 244] as [number, number, number];   // #4285f4
    const darkBlue   = [30,  64, 175] as [number, number, number];   // blue-800
    const lightGray  = [248, 250, 252] as [number, number, number];
    const textDark   = [15,  23,  42] as [number, number, number];   // slate-900

    // ── Header: white background, blue logo + name ────────────────────────────
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, 24, 'F');
    // Bottom border on header
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.4);
    doc.line(0, 24, pageWidth, 24);

    // Try to embed the logo PNG
    try {
      const logoUrl = `${window.location.origin}/images/FLuid Live Icon light theme.png`;
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        i.crossOrigin = 'anonymous';
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = logoUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width  = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const b64 = canvas.toDataURL('image/png');
      const logoH = 12;
      const logoW = (img.naturalWidth / img.naturalHeight) * logoH;
      doc.addImage(b64, 'PNG', 12, (24 - logoH) / 2, logoW, logoH);
      // No separate brand text — the rectangular logo already contains the name
    } catch {
      doc.setTextColor(...brandBlue);
      doc.setFontSize(16);
      doc.setFont('helvetica', 'normal');
      doc.text('fluid.live', 12, 15.5);
    }

    // Right side of header: document type in dark text
    doc.setTextColor(100, 116, 139); // slate-500
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text('CANDIDATE EDIT HISTORY', pageWidth - 12, 15.5, { align: 'right' });

    // ── Thin accent line below header ─────────────────────────────────────────
    doc.setDrawColor(...darkBlue);
    doc.setLineWidth(0.5);
    doc.line(0, 22, pageWidth, 22);

    // ── Candidate info block ──────────────────────────────────────────────────
    doc.setFillColor(...lightGray);
    doc.rect(0, 24, pageWidth, 20, 'F');

    doc.setTextColor(...textDark);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(candidate.name, 12, 33);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`ID: ${candidate.id}  ·  Stage Context: ${stageName}`, 12, 39);

    // Right side: generated date
    doc.setTextColor(100, 116, 139);
    doc.text(`Generated: ${new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`, pageWidth - 12, 39, { align: 'right' });

    // ── Section title ─────────────────────────────────────────────────────────
    doc.setTextColor(...darkBlue);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('FIELD CHANGE LOG', 12, 52);
    doc.setDrawColor(...brandBlue);
    doc.setLineWidth(0.3);
    doc.line(12, 54, pageWidth - 12, 54);

    // ── Build table rows grouped by edit session ──────────────────────────────
    const sessions: Record<string, any[]> = {};
    editHistory.forEach(row => {
      const key = `${row.edited_at?.slice(0, 16)}__${row.edited_by}`;
      if (!sessions[key]) sessions[key] = [];
      sessions[key].push(row);
    });

    const tableRows: any[] = [];
    Object.entries(sessions).forEach(([, rows]) => {
      const first = rows[0];
      const sessionLabel = `${new Date(first.edited_at).toLocaleString('en-IN', {
        day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
      })}  ·  Edited by: ${first.edited_by}${first.edited_by_role ? ` (${first.edited_by_role})` : ''}`;

      // Session header spanning all 3 columns
      tableRows.push([{
        content: sessionLabel,
        colSpan: 3,
        styles: {
          fillColor: [239, 246, 255],
          textColor: darkBlue,
          fontStyle: 'bold',
          fontSize: 7.5,
          cellPadding: { top: 3, bottom: 3, left: 4, right: 4 }
        }
      }]);

      rows.forEach(r => {
        tableRows.push([
          r.field_label || r.field_name,
          r.old_value ?? '—',
          r.new_value ?? '—',
        ]);
      });
    });

    autoTable(doc, {
      head: [['Field', 'Previous Value', 'New Value']],
      body: tableRows,
      startY: 57,
      styles: { fontSize: 8.5, cellPadding: { top: 3, bottom: 3, left: 4, right: 4 }, font: 'helvetica' },
      headStyles: {
        fillColor: darkBlue,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.5,
      },
      alternateRowStyles: { fillColor: lightGray },
      columnStyles: {
        0: { cellWidth: 45, fontStyle: 'bold', textColor: textDark },
        1: { cellWidth: 65, textColor: [185, 28, 28] },   // red — old value
        2: { cellWidth: 65, textColor: [21, 128, 61], fontStyle: 'bold' }, // green — new value
      },
      margin: { left: 12, right: 12 },
      tableLineColor: [226, 232, 240],
      tableLineWidth: 0.2,
    });

    // ── Footer on every page: blue bar with white copyright ──────────────────
    const totalPages = (doc as any).internal.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      // Blue footer bar
      doc.setFillColor(...brandBlue);
      doc.rect(0, pageHeight - 14, pageWidth, 14, 'F');
      // White copyright text
      doc.setFontSize(7);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(255, 255, 255);
      doc.text(`© ${new Date().getFullYear()} fluid.live — Confidential. For internal use only.`, 12, pageHeight - 5.5);
      // Page number right-aligned
      doc.text(`Page ${p} of ${totalPages}`, pageWidth - 12, pageHeight - 5.5, { align: 'right' });
    }

    doc.save(`${candidate.name.replace(/\s+/g, '_')}_EditHistory_${stageName.replace(/\s+/g, '_')}.pdf`);
  };

  const handleConfirmSave = async () => {
    try {
      setIsSaving(true);
      const result = await CandidateService.saveCandidate(editedCandidate);
      if (result.success) {
        setIsEditing(false);
        setIsSaving(false);
        setShowSaveModal(false);

        // Use server response if available to get latest version/timestamps
        const finalCandidate = result.candidate || editedCandidate;

        setDisplayCandidate(finalCandidate);
        setEditedCandidate(finalCandidate); // Also update edited candidate to match latest
        setShowSuccessModal(true);

        // if (onStageUpdate && finalCandidate.currentStage !== candidate.currentStage) {
        //   // If stage changed during edit, notify parent
        //   // onStageUpdate(finalCandidate.id, finalCandidate.currentStage);
        // }

        if (onCandidateUpdate) {
          onCandidateUpdate(finalCandidate);
        }

        // Auto-close success modal after 3 seconds
        setTimeout(() => {
          setShowSuccessModal(false);
        }, 3000);
      } else {
        alert('Failed to save candidate: ' + result.error);
        setIsSaving(false);
        setShowSaveModal(false);
      }
    } catch (error) {
      console.error('Error saving candidate:', error);
      alert('Failed to save candidate');
      setIsSaving(false);
      setShowSaveModal(false);
    }
  };

  const handleInputChange = (field: keyof Candidate, value: any) => {
    setEditedCandidate(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleNestedInputChange = (parent: keyof Candidate, field: string, value: any) => {
    setEditedCandidate(prev => ({
      ...prev,
      [parent]: {
        ...(prev[parent] as any),
        [field]: value
      }
    }));
  };

  // Define the stage progression — use job's custom stages when available
  const FIXED_TERMINAL = [
    InterviewStage.SELECTED,
    InterviewStage.JOINED,
    InterviewStage.REJECTED,
    InterviewStage.DROPPED,
    InterviewStage.NO_SHOW,
    InterviewStage.ON_HOLD
  ];

  const BOARD_STAGES: string[] = React.useMemo(() => {
    // Canonical order ensures HM Review always precedes CV Shortlist
    // regardless of the order stages were saved in the DB
    const CANONICAL_ORDER: Record<string, number> = {
      [InterviewStage.SCREENING]: 1,
      [InterviewStage.HM_REVIEW]: 2,
      [InterviewStage.CV_SHORTLIST]: 3,
      [InterviewStage.ASSIGNMENT]: 4,
      [InterviewStage.L1_TECHNICAL]: 5,
      [InterviewStage.L2_TECHNICAL]: 6,
      [InterviewStage.L3_TECHNICAL]: 7,
      [InterviewStage.L4_TECHNICAL]: 8,
      [InterviewStage.HR_ROUND]: 9,
      [InterviewStage.MANAGEMENT_ROUND]: 10,
    };

    if (jobStages && jobStages.length > 0) {
      const middle = jobStages.map(s => s.name);
      const sortedMiddle = [...middle].sort((a, b) => {
        const oa = CANONICAL_ORDER[a] ?? 99;
        const ob = CANONICAL_ORDER[b] ?? 99;
        return oa - ob;
      });
      return [
        InterviewStage.APPLIED,
        ...sortedMiddle,
        InterviewStage.SELECTED,
        InterviewStage.JOINED,
        InterviewStage.REJECTED,
        InterviewStage.DROPPED,
        InterviewStage.NO_SHOW,
        InterviewStage.ON_HOLD
      ].filter((v, i, a) => a.indexOf(v) === i);
    }
    return [
      InterviewStage.APPLIED,
      InterviewStage.SCREENING,
      InterviewStage.HM_REVIEW,
      InterviewStage.CV_SHORTLIST,
      InterviewStage.ASSIGNMENT,
      InterviewStage.ASSIGNMENT_RESULT,
      InterviewStage.L1_TECHNICAL,
      InterviewStage.L2_TECHNICAL,
      InterviewStage.L3_TECHNICAL,
      InterviewStage.L4_TECHNICAL,
      InterviewStage.HR_ROUND,
      InterviewStage.MANAGEMENT_ROUND,
      InterviewStage.SELECTED,
      InterviewStage.JOINED,
      InterviewStage.REJECTED,
      InterviewStage.DROPPED,
      InterviewStage.NO_SHOW,
      InterviewStage.ON_HOLD
    ];
  }, [jobStages]);

  // Terminal outcomes
  const TERMINAL_OUTCOMES: string[] = [
    InterviewStage.REJECTED,
    InterviewStage.DROPPED,
    InterviewStage.NO_SHOW
  ];

  // Helper function: Check if a specific stage has feedback
  const getStageFeedback = (stage: string): {
    exists: boolean;
    feedback: string;
    isEmpty: boolean;
    timestamp?: string;
    providedBy?: string;
  } => {
    // Mock feedback data - in production, this would come from candidate.stageHistory
    const mockFeedback: { [key: string]: any } = {
      [InterviewStage.HM_REVIEW]: candidate.hmReview?.hmFeedback ? {
        exists: true,
        feedback: candidate.hmReview.hmFeedback,
        isEmpty: candidate.hmReview.hmFeedback.trim().length === 0,
        timestamp: candidate.hmReview.reviewedOn,
        providedBy: candidate.hmReview.reviewedBy
      } : null,
      [InterviewStage.L1_TECHNICAL]: candidate.interviews?.l1?.status === 'Cleared' ? {
        exists: true,
        feedback: 'Strong technical fundamentals. Good problem-solving approach.',
        isEmpty: false,
        timestamp: candidate.interviews.l1.feedbackDate,
        providedBy: candidate.interviews.l1.interviewer
      } : null,
      [InterviewStage.L2_TECHNICAL]: candidate.interviews?.l2?.status === 'Cleared' ? {
        exists: true,
        feedback: 'Excellent system design skills. Clear communication.',
        isEmpty: false,
        timestamp: candidate.interviews.l2.feedbackDate,
        providedBy: candidate.interviews.l2.interviewer
      } : null,
    };

    const stageFeedback = mockFeedback[stage];
    if (stageFeedback) {
      return stageFeedback;
    }

    return {
      exists: false,
      feedback: '',
      isEmpty: true
    };
  };

  // Helper function: Check for skipped stages
  const checkSkippedStages = (): { hasSkipped: boolean; skippedStages: string[] } => {
    const currentStageIndex = BOARD_STAGES.indexOf(candidate.currentStage);
    const skippedStages: string[] = [];

    // Check if candidate has stage history
    if (candidate.stageHistory && candidate.stageHistory.length > 0) {
      const visitedStages = new Set(candidate.stageHistory.map(h => h.toStage));

      // Check all stages before current
      for (let i = 0; i < currentStageIndex; i++) {
        const stage = BOARD_STAGES[i];

        // Skip optional stages
        if (stage === InterviewStage.SCREENING ||
          stage === InterviewStage.L3_TECHNICAL ||
          stage === InterviewStage.L4_TECHNICAL) {
          continue;
        }

        if (!visitedStages.has(stage)) {
          skippedStages.push(stage);
        }
      }
    }

    return {
      hasSkipped: skippedStages.length > 0,
      skippedStages
    };
  };

  // Build real stage history from candidate.stageHistory (DB-loaded JSONB array)
  const buildRealStageHistory = () => {
    const history: { 
      stage: string; 
      movedBy: string; 
      timestamp: string; 
      feedback: string; 
      hasFeedback: boolean; 
      score: number | null; 
      duration: number;
      recruiterName?: string;
      recruiterChanged?: boolean;
      newRecruiterName?: string;
      assignmentMethod?: string;
      assignees?: string[];
    }[] = [];
    const rawHistory: any[] = (candidate as any).stageHistory || [];

    // Group all entries by toStage — stack feedback for same stage
    const byStage: Record<string, any[]> = {};
    rawHistory.forEach(entry => {
      const s = entry.toStage || entry.stage;
      if (!s) return;
      if (!byStage[s]) byStage[s] = [];
      byStage[s].push(entry);
    });

    BOARD_STAGES.forEach(stage => {
      const entries = byStage[stage];
      if (!entries || entries.length === 0) return;
      // Use the latest entry for timestamp/movedBy, stack all feedback
      const latest = entries[entries.length - 1];
      const allFeedback = entries
        .map(e => e.reason || e.feedback || '')
        .filter(Boolean)
        .join(' | ');
      
      // Fallback recruiter: use from history entry, then from candidate's current assigned recruiter
      const fallbackRecruiter = (() => {
        const assigned = (candidate as any).assignedRecruiters || [];
        return assigned.length > 0 ? assigned[0].recruiterName : undefined;
      })();

      history.push({
        stage,
        movedBy: latest.changedBy || latest.movedBy || 'System',
        timestamp: latest.timestamp || new Date().toISOString(),
        feedback: allFeedback || '',
        hasFeedback: allFeedback.length > 0,
        // Only show score on the Assignment stage itself
        score: stage === 'Assignment' ? (latest.assignmentScore || null) : null,
        duration: 0,
        // recruiterName: use from stageHistory entry if present, otherwise fall back to candidate's assigned recruiter
        recruiterName: latest.recruiterName || fallbackRecruiter,
        recruiterChanged: latest.recruiterChanged || false,
        newRecruiterName: latest.newRecruiterName,
        assignmentMethod: latest.recruiterAssignmentMethod || (latest.recruiterName ? 'admin' : (fallbackRecruiter ? 'admin' : undefined)),
        assignees: latest.assignees
      });
    });

    return history;
  };

  // Helper function: Get stage status for timeline
  const getStageStatus = (stage: string):
    'completed' | 'current' | 'pending' | 'skipped' | 'not-visited' | 'terminal' => {
    const currentStageIndex = BOARD_STAGES.indexOf(candidate.currentStage);
    const stageIndex = BOARD_STAGES.indexOf(stage);

    if (TERMINAL_OUTCOMES.includes(stage)) {
      return stage === candidate.currentStage ? 'terminal' : 'pending';
    }

    if (stageIndex < currentStageIndex) {
      // Check if stage was actually visited
      const visitedStages = new Set((candidate.stageHistory || []).map((h: any) => h.toStage || h.stage));
      
      // If not visited, it's "not-visited" (can still be visited later via stage jump)
      if (!visitedStages.has(stage)) {
        return 'not-visited';
      }
      return 'completed';
    }

    if (stageIndex === currentStageIndex) {
      return 'current';
    }

    return 'pending';
  };

  // Get current stage from candidate
  const getCurrentStage = (): string => {
    return candidate.currentStage;
  };

  // Get next stage
  const getNextStage = (): string => {
    const currentStage = getCurrentStage();
    const currentIndex = BOARD_STAGES.indexOf(currentStage);
    if (currentIndex < BOARD_STAGES.length - 1) {
      return BOARD_STAGES[currentIndex + 1];
    }
    return currentStage;
  };

  // Show the stage jump modal (mirrors pipeline board behaviour)
  const handleMoveToNextStage = () => {
    // Block if no recruiter assigned
    const assigned = (candidate as any).assignedRecruiters || [];
    if (assigned.length === 0) {
      alert('Please assign a recruiter to this candidate before moving them to the next stage.');
      return;
    }
    setJumpTargetStage(null);
    setJumpFeedback('');
    setShowStageJumpModal(true);
    setShowMoveModal(false);
  };

  // Get available forward stages (same logic as PipelineBoard)
  const getAvailableForwardStages = (): string[] => {
    const currentIndex = BOARD_STAGES.indexOf(candidate.currentStage);
    return BOARD_STAGES.slice(currentIndex + 1);
  };

  // Execute the actual stage move after feedback is collected
  const executeTimelineMove = async () => {
    if (!jumpTargetStage || !jumpFeedback.trim()) return;
    try {
      setIsMovingStage(true);
      const sessionUser = JSON.parse(sessionStorage.getItem('fluidjobs_user') || localStorage.getItem('superadmin') || '{}');
      const user = { id: sessionUser.id || 'admin', name: sessionUser.name || 'Admin', role: 'admin' } as any;

      const validationResult = ValidationService.validateStageTransition(candidate, jumpTargetStage, user);
      if (!validationResult.valid) {
        alert(validationResult.reason || 'Cannot move to this stage');
        setShowStageJumpModal(false);
        return;
      }

      const effectiveJobId = jobId || (candidate as any).jobId || (candidate as any).job_id || '';
      const success = await CandidateService.updateJobCandidateStage(
        effectiveJobId,
        candidate.id,
        jumpTargetStage,
        jumpFeedback.trim()
      );

      if (success) {
        const newHistoryEntry = {
          toStage: jumpTargetStage,
          fromStage: candidate.currentStage,
          stage: jumpTargetStage,
          changedBy: user.name,
          movedBy: user.name,
          timestamp: new Date().toISOString(),
          reason: jumpFeedback.trim(),
          feedback: jumpFeedback.trim(),
          hasFeedback: true,
        };
        if (candidate.stageHistory) {
          (candidate.stageHistory as any[]).push(newHistoryEntry);
        } else {
          (candidate as any).stageHistory = [newHistoryEntry];
        }
        if (onStageUpdate) onStageUpdate(candidate.id, jumpTargetStage);
        setShowStageJumpModal(false);
        setJumpTargetStage(null);
        setJumpFeedback('');
      } else {
        alert('Failed to update stage. Please try again.');
      }
    } catch (error) {
      console.error('Stage update failed:', error);
      alert('Failed to update candidate stage. Please try again.');
    } finally {
      setIsMovingStage(false);
    }
  };

  // Check if candidate can move to next stage using production validation
  const canMoveToNextStage = (): boolean => {
    const user = { id: 'current-user', name: 'Current User', role: 'admin' } as any;
    const targetStage = getNextStage();
    const validationResult = ValidationService.validateStageTransition(candidate, targetStage, user);
    return validationResult.valid;
  };

  // Save assignment score via API and update local stageHistory
  const saveAssignmentScore = async () => {
    const score = Number(pendingScore);
    if (!pendingScore || isNaN(score) || score < 0 || score > 100) {
      alert('Please enter a valid score between 0 and 100.');
      return;
    }
    setSavingScore(true);
    try {
      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
      const res = await fetch(`${BACKEND_URL}/api/pipeline-stages/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          jobId: jobId ? parseInt(jobId) : undefined,
          candidateId: candidate.id,
          newStage: 'Assignment',
          reason: `Assignment score updated: ${score}%`,
          updatedBy: 'Admin',
          assignmentScore: score
        })
      });
      if (res.ok) {
        // Update local stageHistory
        const history = (candidate as any).stageHistory || [];
        const idx = history.findIndex((e: any) => e.toStage === 'Assignment');
        if (idx >= 0) {
          history[idx] = { ...history[idx], assignmentScore: score };
        } else {
          history.push({ toStage: 'Assignment', fromStage: 'Assignment', assignmentScore: score, timestamp: new Date().toISOString(), changedBy: 'Admin', reason: `Score: ${score}%` });
        }
        (candidate as any).stageHistory = [...history];
        setShowScorePopup(false);
        setPendingScore('');
      } else {
        alert('Failed to save score. Please try again.');
      }
    } catch (e) {
      alert('Network error. Please try again.');
    } finally {
      setSavingScore(false);
    }
  };

  // Interview stages that show the Schedule Interview button
  const INTERVIEW_STAGES = ['L1 Technical', 'L2 Technical', 'L3 Technical', 'L4 Technical', 'HR Round', 'Management Round'];

  // Handle unsaved changes warning for browser actions (refresh/close)
  React.useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      // Logic for browser warning
      // Only warn if editing AND there are changes
      const isDirty = isEditing && JSON.stringify(displayCandidate) !== JSON.stringify(editedCandidate);

      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isEditing, displayCandidate, editedCandidate]);

  const handleBack = () => {
    onBack();
  };

  // Quick stage move handler for sticky header actions
  const handleQuickStageMove = async (targetStage: InterviewStage) => {
    if (!onStageUpdate) return;
    
    try {
      await onStageUpdate(candidate.id, targetStage as string);
      // Optionally show success message
    } catch (error) {
      console.error('Failed to move stage:', error);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 relative"> {/* Added relative for absolute positioning context */}
      {/* PHASE 1: STICKY HEADER - Decision-First Interface (Compact) - Positioned to cover breadcrumbs area */}
      <div className="sticky top-0 z-50 bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-[1400px] mx-auto px-5 py-2.5">
          <div className="flex items-center justify-between gap-4">
            {/* Left: Back Button + Candidate Info */}
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                onClick={handleBack}
                className="flex-shrink-0 p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-all"
                title="Back to Candidates"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              {/* Avatar + Name + Meta */}
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center text-[13px] font-bold flex-shrink-0 ${
                  displayCandidate.isRestricted 
                    ? 'bg-red-50 border-2 border-red-200 text-red-700' 
                    : 'bg-blue-50 border-2 border-blue-200 text-blue-700'
                }`}>
                  {displayCandidate.name ? displayCandidate.name.charAt(0).toUpperCase() : '?'}
                </div>
                
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h1 className="text-[15px] font-bold text-gray-900 truncate">{displayCandidate.name}</h1>
                    {displayCandidate.isRestricted && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-bold bg-red-100 text-red-700 border border-red-200 flex-shrink-0">
                        RESTRICTED
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-gray-500 flex-wrap">
                    <Briefcase className="w-3 h-3 flex-shrink-0" />
                    <span className="truncate">{displayCandidate.position || displayCandidate.jobTitle}</span>
                    <span>•</span>
                    <Clock className="w-3 h-3 flex-shrink-0" />
                    <span>{displayCandidate.experienceYears || displayCandidate.experience || '0 yrs'}</span>
                    {displayCandidate.currentCompany && (
                      <>
                        <span>•</span>
                        <Building className="w-3 h-3 flex-shrink-0" />
                        <span className="truncate">{displayCandidate.currentCompany}</span>
                      </>
                    )}
                    {displayCandidate.location && (
                      <>
                        <span>•</span>
                        <MapPin className="w-3 h-3 flex-shrink-0" />
                        <span className="truncate">{displayCandidate.location}</span>
                      </>
                    )}
                    {displayCandidate.appliedDate && (
                      <>
                        <span>•</span>
                        <Calendar className="w-3 h-3 flex-shrink-0" />
                        <span>Applied {new Date(displayCandidate.appliedDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Stage Badge + Edit Profile Button */}
            <div className="flex items-center gap-2.5 flex-shrink-0">
              {/* Stage Badge */}
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                candidate.currentStage === InterviewStage.SELECTED ? 'bg-green-50 text-green-700 border-green-200' :
                candidate.currentStage === InterviewStage.REJECTED ? 'bg-red-50 text-red-700 border-red-200' :
                candidate.currentStage === InterviewStage.DROPPED ? 'bg-gray-50 text-gray-700 border-gray-200' :
                'bg-blue-50 text-blue-700 border-blue-200'
              }`}>
                {candidate.currentStage.replace(/_/g, ' ')}
              </span>

              {/* Edit Profile Button - Opens inline edit drawer */}
              <button
                onClick={() => {
                  setIsEditing(true);
                  setActiveEditSection('contact');
                  setEditedCandidate({ ...displayCandidate });
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-xs font-medium"
                title="Edit Profile"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                Edit Profile
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content - Shrinks when editing */}
      <div 
        className={`max-w-[1400px] mx-auto px-5 py-4 transition-all duration-500 ease-in-out ${
          isEditing ? 'mr-[40%] pr-8' : ''
        }`}
        style={{
          minWidth: isEditing ? '60%' : 'auto'
        }}
      >
      <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12">
      
      {/* PHASE 2: TWO-COLUMN LAYOUT (40% / 60%) */}
      <div className="grid grid-cols-12 gap-4 items-start">
        {/* Left Panel (40%) - Candidate Overview */}
        <div className="col-span-5 space-y-3">
          <div className="relative bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">

            {/* PHASE 3: COMPACT LEFT PANEL */}
            
            {/* Edit Actions - Hidden (using new Edit Profile button in header instead) */}
            <div className="absolute top-3 right-3 z-10" style={{ display: 'none' }}>
              {isEditing ? (
                <div className="flex gap-1.5">
                  <button
                    onClick={handleCancelClick}
                    className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-all"
                    title="Discard Changes"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={handleSaveClick}
                    disabled={isSaving}
                    className="p-1.5 text-white bg-green-600 hover:bg-green-700 rounded-lg transition-all"
                    title="Save Changes"
                  >
                    {isSaving ? (
                      <span className="block w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ) : isEditLocked ? (
                <div
                  className="p-1.5 text-gray-300 bg-gray-50 rounded-lg cursor-not-allowed"
                  title="Editing locked"
                >
                  <Lock className="w-3.5 h-3.5" />
                </div>
              ) : (
                <button
                  onClick={handleEditClick}
                  className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-all"
                  title="Edit Profile"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                </button>
              )}
            </div>

            <div className="p-4 space-y-3">
              
              {/* Contact Info - Inline with Icons */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[12px]">
                  <Mail className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                  <a href={`mailto:${displayCandidate.email}`} className="text-blue-600 hover:underline truncate">
                    {displayCandidate.email}
                  </a>
                </div>
                <div className="flex items-center gap-2 text-[12px]">
                  <Phone className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                  <a href={`tel:${displayCandidate.phone}`} className="text-gray-900">
                    {displayCandidate.phone}
                  </a>
                </div>
                {displayCandidate.location && (
                  <div className="flex items-center gap-2 text-[12px]">
                    <MapPin className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                    <span className="text-gray-900">{displayCandidate.location}</span>
                  </div>
                )}
                {displayCandidate.linkedinUrl && (
                  <div className="flex items-center gap-2 text-[12px]">
                    <Linkedin className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                    <a href={displayCandidate.linkedinUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline truncate">
                      LinkedIn Profile
                    </a>
                  </div>
                )}
              </div>

              {/* Experience Summary - Compact */}
              <div className="pt-3 border-t border-gray-100">
                <div className="text-[11px] font-semibold text-gray-500 mb-2">EXPERIENCE</div>
                <div className="text-[13px] text-gray-900 font-medium">
                  {candidate.experience} • {displayCandidate.currentCompany || displayCandidate.lastWorkingDay || 'Not specified'}
                </div>
              </div>

              {/* Compensation - Inline Format */}
              <div className="pt-3 border-t border-gray-100">
                <div className="text-[11px] font-semibold text-gray-500 mb-2">COMPENSATION</div>
                <div className="text-[13px] text-gray-900">
                  <span className="font-medium">
                    ₹{candidate.currentSalary || (candidate.ctc?.current ? `${(candidate.ctc.current / 100000).toFixed(1)}L` : '0')}
                  </span>
                  <span className="text-gray-400 mx-1.5">→</span>
                  <span className="font-medium">
                    ₹{candidate.expectedSalary || (candidate.ctc?.expected ? `${(candidate.ctc.expected / 100000).toFixed(1)}L` : '0')}
                  </span>
                </div>
                <div className="mt-2">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium ${
                    candidate.noticePeriod?.toLowerCase() === 'immediate'
                      ? 'bg-green-50 text-green-700 border border-green-200'
                      : 'bg-gray-50 text-gray-700 border border-gray-100'
                  }`}>
                    Notice: {candidate.noticePeriod || '—'}
                  </span>
                </div>
                {/* Show Last CTC if candidate is not currently working */}
                {candidate.currentlyWorking === 'no' && candidate.lastCTC && (
                  <div className="mt-2 text-[12px] text-gray-600">
                    <span className="text-gray-500">Last CTC:</span>{' '}
                    <span className="font-medium text-gray-900">
                      ₹{(parseInt(candidate.lastCTC) / 100000).toFixed(1)}L
                    </span>
                  </div>
                )}
              </div>

              {/* Personal Details Section - NEW */}
              <div className="pt-3 border-t border-gray-100">
                <div className="text-[11px] font-semibold text-gray-500 mb-2">PERSONAL DETAILS</div>
                <div className="space-y-1.5 text-[12px]">
                  {candidate.gender && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">Gender:</span>
                      <span className="text-gray-900 font-medium capitalize">{candidate.gender}</span>
                    </div>
                  )}
                  {candidate.maritalStatus && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">Marital Status:</span>
                      <span className="text-gray-900 font-medium capitalize">{candidate.maritalStatus}</span>
                    </div>
                  )}
                  {candidate.workMode && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">Work Mode:</span>
                      <span className="text-gray-900 font-medium capitalize">
                        {candidate.workMode.replace(/-/g, ' ')}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Employment Status Section - NEW */}
              {(candidate.currentlyWorking || candidate.joiningDate || candidate.lastCompany) && (
                <div className="pt-3 border-t border-gray-100">
                  <div className="text-[11px] font-semibold text-gray-500 mb-2">EMPLOYMENT STATUS</div>
                  <div className="space-y-1.5 text-[12px]">
                    {candidate.currentlyWorking && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">Currently Working:</span>
                        <span className={`font-medium ${candidate.currentlyWorking === 'yes' ? 'text-green-700' : 'text-gray-700'}`}>
                          {candidate.currentlyWorking === 'yes' ? 'Yes' : 'No'}
                        </span>
                      </div>
                    )}
                    {candidate.currentlyWorking === 'no' && candidate.joiningDate && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">Can Join By:</span>
                        <span className="text-gray-900 font-medium">
                          {new Date(candidate.joiningDate).toLocaleDateString('en-IN', { 
                            day: 'numeric', 
                            month: 'short', 
                            year: 'numeric' 
                          })}
                        </span>
                      </div>
                    )}
                    {candidate.currentlyWorking === 'no' && candidate.lastCompany && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">Last Company:</span>
                        <span className="text-gray-900 font-medium">{candidate.lastCompany}</span>
                      </div>
                    )}
                    {candidate.jobProfile && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">Applied For:</span>
                        <span className="text-gray-900 font-medium">{candidate.jobProfile}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Skills - Compact Tags */}
              <div className="pt-3 border-t border-gray-100">
                <div className="text-[11px] font-semibold text-gray-500 mb-2">KEY SKILLS</div>
                <div className="flex flex-wrap gap-1">
                  {(() => {
                    const skills = candidate.skills || [];
                    const displaySkills = skills.slice(0, 8);
                    const remaining = skills.length - 8;
                    
                    return (
                      <>
                        {displaySkills.map((skill, idx) => (
                          <span key={idx} className="px-2 py-0.5 bg-blue-50 text-blue-700 text-[10px] font-medium rounded border border-blue-200">
                            {skill}
                          </span>
                        ))}
                        {remaining > 0 && (
                          <span className="px-2 py-0.5 bg-gray-50 text-gray-600 text-[10px] font-medium rounded border border-gray-200">
                            +{remaining} more
                          </span>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* AI Score Card - Expanded for Better Balance - ALWAYS SHOW */}
              <div className="pt-3 border-t border-gray-100 bg-gradient-to-br from-indigo-50/50 to-white rounded-lg p-4 border border-indigo-100">
                {(() => {
                  const score = (candidate as any).resumeScore || (candidate as any).resume_score || 0;
                  const matchedSkills = candidate.skills?.slice(0, 5) || [];
                  const missingSkills = ['Python', 'AWS'].slice(0, 3); // Placeholder - should come from backend

                  return (
                    <>
                      <div className="flex items-center justify-between mb-3">
                        <div className="text-[11px] font-semibold text-gray-700 flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                          AI MATCH ANALYSIS
                        </div>
                        <div className={`text-[20px] font-bold ${
                          score >= 75 ? 'text-green-700' : score >= 50 ? 'text-yellow-700' : 'text-red-700'
                        }`}>
                          {score || 0}%
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="w-full bg-gray-200 rounded-full h-2 mb-3">
                        <div
                          className={`h-2 rounded-full transition-all ${
                            score >= 75 ? 'bg-green-500' : score >= 50 ? 'bg-yellow-500' : 'bg-red-500'
                          }`}
                          style={{ width: `${score || 0}%` }}
                        ></div>
                      </div>

                      {/* Match Quality Label */}
                      <div className="mb-4">
                        <span className={`inline-flex items-center px-2 py-1 rounded text-[10px] font-bold ${
                          score >= 75 ? 'bg-green-100 text-green-700 border border-green-200' :
                          score >= 50 ? 'bg-yellow-100 text-yellow-700 border border-yellow-200' :
                          'bg-red-100 text-red-700 border border-red-200'
                        }`}>
                          {score >= 75 ? '✓ Top Match' : score >= 50 ? '~ Good Match' : score > 0 ? '✗ Needs Review' : '⚠ Not Analyzed'}
                        </span>
                      </div>

                      {/* Skills Radar Chart */}
                      {matchedSkills.length > 0 && (
                        <div className="mb-4 pb-4 border-b border-indigo-100">
                          <SkillsRadarChart skills={matchedSkills} maxSkills={6} />
                        </div>
                      )}

                      {/* Matched Skills */}
                      {matchedSkills.length > 0 && (
                        <div className="mb-2">
                          <p className="text-[9px] font-semibold text-gray-500 mb-1.5">✓ Matched Skills</p>
                          <div className="flex flex-wrap gap-1">
                            {matchedSkills.map(s => (
                              <span key={s} className="px-2 py-0.5 bg-green-50 text-green-700 text-[9px] font-medium rounded border border-green-200">{s}</span>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {/* Missing Skills */}
                      {missingSkills.length > 0 && (
                        <div className="mb-2">
                          <p className="text-[9px] font-semibold text-gray-500 mb-1.5">✗ Missing Skills</p>
                          <div className="flex flex-wrap gap-1">
                            {missingSkills.map(s => (
                              <span key={s} className="px-2 py-0.5 bg-red-50 text-red-700 text-[9px] font-medium rounded border border-red-200">{s}</span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* AI Recommendation */}
                      <div className="mt-3 pt-3 border-t border-indigo-100">
                        <p className="text-[9px] font-semibold text-indigo-700 mb-1">AI Recommendation</p>
                        <p className="text-[10px] text-gray-600 leading-relaxed">
                          {score >= 75 
                            ? 'Strong candidate with excellent skill match. Recommend fast-tracking to interview.'
                            : score >= 50
                            ? 'Good potential candidate. Consider for next round with skill assessment.'
                            : score > 0
                            ? 'Limited skill match. May require additional training or upskilling.'
                            : 'Resume analysis pending. Please wait for AI processing to complete.'}
                        </p>
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* CV Actions - Full Width Buttons */}
              {(() => {
                const resumeUrl = candidate.resumeUrl || (candidate as any).resume;
                if (!resumeUrl) return null;

                return (
                  <div className="pt-3 border-t border-gray-100 space-y-2">
                    <button
                      onClick={() => window.open(resumeUrl, '_blank')}
                      className="w-full px-4 py-2.5 text-[12px] font-semibold text-white bg-gray-900 hover:bg-gray-800 rounded-lg transition-all flex items-center justify-center gap-2"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      View CV
                    </button>
                    <button
                      onClick={() => {
                        const link = document.createElement('a');
                        link.href = resumeUrl;
                        link.download = `${candidate.name}_Resume.pdf`;
                        link.click();
                      }}
                      className="w-full px-4 py-2.5 text-[12px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all flex items-center justify-center gap-2"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download CV
                    </button>
                  </div>
                );
              })()}

            </div>

            {/* Hidden: Original long left panel content */}
            <div style={{display: 'none'}}>
            <div className="h-24 bg-gradient-to-r from-blue-600 to-indigo-600"></div>
            <div className="px-6 pb-8 -mt-12 text-center">
              <div className="w-24 h-24 rounded-2xl border-4 border-white mx-auto mb-4 bg-blue-50 flex items-center justify-center text-3xl font-bold text-blue-700 shadow-sm">
                {displayCandidate.name ? displayCandidate.name.charAt(0).toUpperCase() : '?'}
              </div>
              <h2 className="text-xl font-bold text-slate-900">{displayCandidate.name}</h2>
              <p className="text-sm font-medium text-slate-500 mb-4">{displayCandidate.position || displayCandidate.jobTitle}</p>

              <div className="flex flex-wrap justify-center gap-2 mb-6">
                <span className="px-2.5 py-1 bg-emerald-50 text-emerald-600 text-[10px] font-black uppercase rounded-full border border-emerald-100">
                  {candidate.currentStage}
                </span>
                {candidate.source && candidate.source !== 'Applied' && candidate.source !== candidate.currentStage && (
                  <span className="px-2.5 py-1 bg-blue-50 text-blue-600 text-[10px] font-black uppercase rounded-full border border-blue-100">
                    {candidate.source}
                  </span>
                )}
                {candidate.isRestricted && (
                  <span className="px-2.5 py-1 bg-red-50 text-red-600 text-[10px] font-black uppercase rounded-full border border-red-100">
                    RESTRICTED
                  </span>
                )}
                {getCurrentStage() === 'HM Review' && !canMoveToNextStage() && (
                  <span className="px-2.5 py-1 bg-amber-50 text-amber-600 text-[10px] font-black uppercase rounded-full border border-amber-100">
                    ⚠️ NEEDS HM APPROVAL
                  </span>
                )}
              </div>

              <div className="flex gap-2 justify-center mb-8">
                <a
                  href={`mailto:${displayCandidate.email}`}
                  className="w-10 h-10 flex items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-blue-600 hover:text-white transition-all"
                  title={`Email ${displayCandidate.email}`}
                >
                  <Mail className="w-4 h-4" />
                </a>
                {displayCandidate.linkedinUrl ? (
                  <a
                    href={displayCandidate.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-10 h-10 flex items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-blue-600 hover:text-white transition-all"
                    title="View LinkedIn Profile"
                  >
                    <Linkedin className="w-4 h-4" />
                  </a>
                ) : (
                  <button
                    disabled
                    className="w-10 h-10 flex items-center justify-center rounded-xl bg-slate-50 text-slate-300 cursor-not-allowed"
                    title="LinkedIn not available"
                  >
                    <Linkedin className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="space-y-4 text-left pt-6 border-t border-slate-100">
                {/* Contact Information Section */}
                <div className="pb-4 border-b border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Contact Information</p>
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Email</span>
                      {isEditing ? (
                        <input
                          type="email"
                          value={editedCandidate.email}
                          onChange={(e) => handleInputChange('email', e.target.value)}
                          className="text-right border-b border-gray-300 focus:border-blue-500 outline-none w-48"
                        />
                      ) : (
                        <a href={`mailto:${displayCandidate.email}`} className="text-blue-600 font-bold hover:underline text-xs">
                          {displayCandidate.email}
                        </a>
                      )}
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Mobile</span>
                      {isEditing ? (
                        <input
                          type="tel"
                          value={editedCandidate.phone}
                          onChange={(e) => handleInputChange('phone', e.target.value)}
                          className="text-right border-b border-gray-300 focus:border-blue-500 outline-none w-48"
                        />
                      ) : (
                        <a href={`tel:${displayCandidate.phone}`} className="text-blue-600 font-bold hover:underline">
                          {displayCandidate.phone}
                        </a>
                      )}
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Current City</span>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editedCandidate.location}
                          onChange={(e) => handleInputChange('location', e.target.value)}
                          className="text-right border-b border-gray-300 focus:border-blue-500 outline-none w-48"
                        />
                      ) : (
                        <span className="text-slate-900 font-bold">{displayCandidate.location}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Employment Details Section */}
                <div className="pb-4 border-b border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Employment Details</p>
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Profile</span>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editedCandidate.jobTitle || editedCandidate.position}
                          onChange={(e) => {
                            handleInputChange('jobTitle', e.target.value);
                            handleInputChange('position', e.target.value);
                          }}
                          className="text-right border-b border-gray-300 focus:border-blue-500 outline-none w-48"
                        />
                      ) : (
                        <span className="text-slate-900 font-bold text-right">{displayCandidate.position || displayCandidate.jobTitle}</span>
                      )}
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Total Exp</span>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editedCandidate.experience}
                          onChange={(e) => handleInputChange('experience', e.target.value)}
                          className="text-right border-b border-gray-300 focus:border-blue-500 outline-none w-20"
                        />
                      ) : (
                        <span className="text-slate-900 font-bold">{candidate.experience}</span>
                      )}
                    </div>

                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Current Company</span>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editedCandidate.currentCompany || ''}
                          onChange={(e) => handleInputChange('currentCompany', e.target.value)}
                          className="text-right border-b border-gray-300 focus:border-blue-500 outline-none w-48"
                          placeholder="Current Company"
                        />
                      ) : (
                        <span className="text-slate-900 font-bold text-right">{candidate.currentCompany || 'Not specified'}</span>
                      )}
                    </div>

                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Last Company</span>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editedCandidate.lastWorkingDay || ''}
                          onChange={(e) => handleInputChange('lastWorkingDay', e.target.value)}
                          className="text-right border-b border-gray-300 focus:border-blue-500 outline-none w-48"
                          placeholder="Last Company"
                        />
                      ) : (
                        <span className="text-slate-900 font-bold text-right">{candidate.lastWorkingDay || 'Not specified'}</span>
                      )}
                    </div>

                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Work Mode in Prev Co</span>
                      {isEditing ? (
                        <select
                          value={editedCandidate.modeOfJob || ''}
                          onChange={(e) => handleInputChange('modeOfJob', e.target.value)}
                          className="text-right border-b border-gray-300 focus:border-blue-500 outline-none bg-white"
                        >
                          <option value="">Select</option>
                          <option value="On-site">On-site</option>
                          <option value="Hybrid">Hybrid</option>
                          <option value="Remote">Remote</option>
                          <option value="Work From Home">Work From Home</option>
                        </select>
                      ) : (
                        <span className="text-slate-900 font-bold">{candidate.modeOfJob || 'Not specified'}</span>
                      )}
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Working?</span>
                      {isEditing ? (
                        <select
                          value={editedCandidate.currentlyEmployed || ''}
                          onChange={(e) => handleInputChange('currentlyEmployed', e.target.value)}
                          className="text-right border-b border-gray-300 focus:border-blue-500 outline-none bg-white"
                        >
                          <option value="">Select</option>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </select>
                      ) : (
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${candidate.currentlyEmployed?.toLowerCase() === 'yes'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-600'
                          }`}>
                          {candidate.currentlyEmployed || 'Not specified'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Compensation & Availability Section */}
                <div className="pb-4 border-b border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Compensation & Availability</p>
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Current CTC</span>
                      {isEditing ? (
                        <div className="flex items-center justify-end gap-2">
                          <span className="text-xs text-gray-500">₹</span>
                          <input
                            type="number"
                            value={editedCandidate.ctc?.current || 0}
                            onChange={(e) => handleNestedInputChange('ctc', 'current', parseFloat(e.target.value) || 0)}
                            className="text-right border-b border-gray-300 focus:border-blue-500 outline-none w-24"
                          />
                        </div>
                      ) : (
                        <span className="text-slate-900 font-bold">
                          {candidate.currentSalary || (candidate.ctc.current ? `INR ${candidate.ctc.current.toLocaleString('en-IN')}` : 'INR 0')}
                        </span>
                      )}
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Expected CTC</span>
                      {isEditing ? (
                        <div className="flex items-center justify-end gap-2">
                          <span className="text-xs text-gray-500">₹</span>
                          <input
                            type="number"
                            value={editedCandidate.ctc?.expected || 0}
                            onChange={(e) => handleNestedInputChange('ctc', 'expected', parseFloat(e.target.value) || 0)}
                            className="text-right border-b border-gray-300 focus:border-blue-500 outline-none w-24"
                          />
                        </div>
                      ) : (
                        <span className="text-slate-900 font-bold">
                          {candidate.expectedSalary || (candidate.ctc.expected ? `INR ${candidate.ctc.expected.toLocaleString('en-IN')}` : 'INR 0')}
                        </span>
                      )}
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Notice Period</span>
                      {isEditing ? (
                        <select
                          value={editedCandidate.noticePeriod || 'Immediate'}
                          onChange={(e) => handleInputChange('noticePeriod', e.target.value)}
                          className="text-right border-b border-gray-300 focus:border-blue-500 outline-none bg-white"
                        >
                          <option value="Immediate">Immediate</option>
                          <option value="15 Days">15 Days</option>
                          <option value="30 Days">30 Days</option>
                          <option value="45 Days">45 Days</option>
                          <option value="60 Days">60 Days</option>
                          <option value="90 Days">90 Days</option>
                        </select>
                      ) : (
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${candidate.noticePeriod?.toLowerCase() === 'immediate'
                          ? 'bg-green-100 text-green-700'
                          : candidate.noticePeriod?.includes('60') || candidate.noticePeriod?.includes('90')
                            ? 'bg-red-100 text-red-700'
                            : 'bg-blue-100 text-blue-700'
                          }`}>
                          {candidate.noticePeriod}
                        </span>
                      )}
                    </div>
                    {/* Hide Earliest Date of Joining if Notice Period is "Immediate" */}
                    {/* Always show in edit mode if user wants to set it */}
                    {(isEditing || (candidate.noticePeriod?.toLowerCase() !== 'immediate' && candidate.joiningDate)) && (
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-slate-400 font-medium">Earliest DOJ</span>
                        {isEditing ? (
                          <input
                            type="date"
                            value={editedCandidate.joiningDate ? new Date(editedCandidate.joiningDate).toISOString().split('T')[0] : ''}
                            onChange={(e) => handleInputChange('joiningDate', e.target.value)}
                            className="text-right border-b border-gray-300 focus:border-blue-500 outline-none w-32 px-2 py-1"
                          />
                        ) : (
                          <span className="text-slate-900 font-bold">
                            {candidate.joiningDate ? new Date(candidate.joiningDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Additional Information Section */}
                <div className="pb-4 border-b border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Additional Information</p>
                  <div className="space-y-2">
                    {/* Recruiter — use live assignedRecruiters, fall back to hiringManager */}
                    {(() => {
                      const assigned = (candidate as any).assignedRecruiters || [];
                      const recruiterDisplay = assigned.length > 0
                        ? assigned.map((r: any) => r.recruiterName).join(', ')
                        : (candidate.hiringManager && candidate.hiringManager !== 'Not Assigned' ? candidate.hiringManager : null);
                      return (
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-slate-400 font-medium">Recruiter</span>
                          <span className={`font-bold flex items-center gap-1 ${recruiterDisplay ? 'text-slate-900' : 'text-slate-400 italic'}`}>
                            <Briefcase className="w-3 h-3 text-purple-600" />
                            {recruiterDisplay || 'Not Assigned'}
                          </span>
                        </div>
                      );
                    })()}
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Gender</span>
                      {isEditing ? (
                        <select
                          value={editedCandidate.gender ? editedCandidate.gender.charAt(0).toUpperCase() + editedCandidate.gender.slice(1).toLowerCase() : ''}
                          onChange={(e) => handleInputChange('gender', e.target.value)}
                          className="text-right border-b border-gray-300 focus:border-blue-500 outline-none bg-white px-2 py-1"
                        >
                          <option value="">Select</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      ) : (
                        <span className="text-slate-900 font-bold">{candidate.gender || '—'}</span>
                      )}
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Marital Status</span>
                      {isEditing ? (
                        <select
                          value={editedCandidate.maritalStatus ? editedCandidate.maritalStatus.charAt(0).toUpperCase() + editedCandidate.maritalStatus.slice(1).toLowerCase() : ''}
                          onChange={(e) => handleInputChange('maritalStatus', e.target.value)}
                          className="text-right border-b border-gray-300 focus:border-blue-500 outline-none bg-white px-2 py-1"
                        >
                          <option value="">Select</option>
                          <option value="Single">Single</option>
                          <option value="Married">Married</option>
                          <option value="Divorced">Divorced</option>
                          <option value="Widowed">Widowed</option>
                        </select>
                      ) : (
                        <span className="text-slate-900 font-bold">{candidate.maritalStatus || '—'}</span>
                      )}
                    </div>
                    {/* LinkedIn URL */}
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">LinkedIn</span>
                      {isEditing ? (
                        <input
                          type="url"
                          value={editedCandidate.linkedinUrl || ''}
                          onChange={(e) => handleInputChange('linkedinUrl', e.target.value)}
                          placeholder="https://linkedin.com/in/..."
                          className="text-right border-b border-gray-300 focus:border-blue-500 outline-none w-48 text-xs"
                        />
                      ) : (
                        candidate.linkedinUrl ? (
                          <a
                            href={candidate.linkedinUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1"
                          >
                            <Linkedin className="w-3 h-3" />
                            View Profile
                          </a>
                        ) : (
                          <span className="text-slate-400 italic text-xs">Not provided</span>
                        )
                      )}
                    </div>
                  </div>
                </div>

                {/* Application Metadata Section - Reordered */}
                <div className="pb-4 border-b border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Application Metadata</p>
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Application Time</span>
                      <span className="text-slate-500 text-xs font-medium">{(() => {
                        const raw = candidate.applicationDate || candidate.appliedDate;
                        if (!raw) return '—';
                        try {
                          const d = new Date(raw);
                          if (isNaN(d.getTime())) return raw;
                          return d.toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false
                          }).replace(',', ' ·');
                        } catch { return raw; }
                      })()}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Source</span>
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-medium rounded">{candidate.source}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 font-medium">Unique ID</span>
                      <span className="text-slate-400 text-[10px] font-mono select-all cursor-text" title="Click to copy">{candidate.id}</span>
                    </div>
                  </div>
                </div>

                {/* Key Skills Section */}
                <div className="pb-4 border-b border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Key Skills</p>
                  <div className="flex flex-wrap gap-2">
                    {(() => {
                      const skills = (candidate.skills && candidate.skills.length > 0)
                        ? candidate.skills
                        : ((candidate as any).extracted_skills || []);
                      if (!skills || skills.length === 0) {
                        return <span className="text-xs text-slate-400 italic">No skills extracted yet</span>;
                      }
                      return skills.map((tag: string) => (
                        <span key={tag} className="px-2 py-1 bg-slate-50 text-slate-600 text-[10px] font-bold rounded-lg border border-slate-200">
                          {tag}
                        </span>
                      ));
                    })()}
                  </div>
                </div>

                {/* Resume Score Section */}
                <div className="pb-4">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Resume Score</p>
                  <div className="flex justify-between items-center">
                    <span className={`text-2xl font-bold ${((candidate as any).resumeScore || candidate.resumeScore || 0) >= 80 ? 'text-green-600' :
                      ((candidate as any).resumeScore || candidate.resumeScore || 0) >= 60 ? 'text-yellow-600' :
                        'text-red-600'
                      }`}>
                      {(candidate as any).resumeScore || candidate.resumeScore || 0}/100
                    </span>
                  </div>
                </div>
              </div>

              {/* Resume Section - Explicit text labels */}
              {(() => {
                const resumeUrl = candidate.resumeUrl || (candidate as any).resume_url || (candidate as any).resume_link;
                
                console.log('%c[CandidateProfile] Resume URL Debug', 'color: orange; font-weight: bold');
                console.log('  Candidate ID:', candidate.id);
                console.log('  Candidate Name:', candidate.name);
                console.log('  candidate.resumeUrl:', candidate.resumeUrl);
                console.log('  candidate.resume_url:', (candidate as any).resume_url);
                console.log('  candidate.resume_link:', (candidate as any).resume_link);
                console.log('  Final resumeUrl:', resumeUrl);
                console.log('  Full candidate object:', candidate);
                
                if (!resumeUrl) {
                  console.log('%c[CandidateProfile] No resume URL found - buttons will not show', 'color: red');
                  return null;
                }
                
                console.log('%c[CandidateProfile] Resume URL found - showing buttons', 'color: green');
                
                return (
                <div className="space-y-2 mt-6">
                  <button
                    onClick={async () => {
                      try {
                        // If it's a relative path (old data), route through backend
                        if (!resumeUrl.startsWith('http')) {
                          window.open(`${BACKEND_URL}${resumeUrl}`, '_blank');
                          return;
                        }
                        
                        // For Cloudinary URLs, fix the path and open directly
                        if (resumeUrl.includes('cloudinary.com')) {
                          let fixedUrl = resumeUrl;
                          
                          // Remove duplicate .pdf.pdf extension if present
                          if (fixedUrl.endsWith('.pdf.pdf')) {
                            fixedUrl = fixedUrl.replace(/\.pdf\.pdf$/, '.pdf');
                          }
                          
                          // Ensure it uses https
                          fixedUrl = fixedUrl.replace('http://', 'https://');
                          
                          // For PDFs, ensure we're using /raw/upload/ (not /image/upload/)
                          // PDFs are uploaded as resource_type: 'raw' in Cloudinary
                          if (fixedUrl.includes('.pdf') && fixedUrl.includes('/image/upload/')) {
                            fixedUrl = fixedUrl.replace('/image/upload/fl_attachment/', '/raw/upload/');
                            fixedUrl = fixedUrl.replace('/image/upload/', '/raw/upload/');
                          }
                          
                          console.log('[CandidateProfile] Opening Cloudinary PDF:', fixedUrl);
                          window.open(fixedUrl, '_blank');
                          return;
                        }
                        
                        // For other URLs, try presigned-url endpoint
                        const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token') || '';
                        const res = await fetch(`${BACKEND_URL}/api/upload/presigned-url?url=${encodeURIComponent(resumeUrl)}`, {
                          headers: { Authorization: `Bearer ${token}` }
                        });
                        const data = await res.json();
                        window.open(data.url || resumeUrl, '_blank');
                      } catch (err) {
                        console.error('[CandidateProfile] Error opening resume:', err);
                        window.open(resumeUrl.startsWith('http') ? resumeUrl : `${BACKEND_URL}${resumeUrl}`, '_blank');
                      }
                    }}
                    className="w-full py-3 bg-slate-900 text-white rounded-xl text-sm font-bold hover:bg-slate-800 transition-all flex items-center justify-center gap-2"
                  >
                    <FileText className="w-4 h-4" /> View CV
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        // If it's a relative path (old data), route through backend
                        if (!resumeUrl.startsWith('http')) {
                          const link = document.createElement('a');
                          link.href = `${BACKEND_URL}${resumeUrl}`;
                          link.download = candidate.name ? `${candidate.name.replace(/\s+/g, '_')}_CV.pdf` : 'CV.pdf';
                          link.target = '_blank';
                          link.click();
                          return;
                        }
                        
                        // For Cloudinary URLs, fix the path and download
                        if (resumeUrl.includes('cloudinary.com')) {
                          let fixedUrl = resumeUrl;
                          
                          // Remove duplicate .pdf.pdf extension if present
                          if (fixedUrl.endsWith('.pdf.pdf')) {
                            fixedUrl = fixedUrl.replace(/\.pdf\.pdf$/, '.pdf');
                          }
                          
                          // Ensure it uses https
                          fixedUrl = fixedUrl.replace('http://', 'https://');
                          
                          // For PDFs, ensure we're using /raw/upload/ (not /image/upload/)
                          // PDFs are uploaded as resource_type: 'raw' in Cloudinary
                          if (fixedUrl.includes('.pdf') && fixedUrl.includes('/image/upload/')) {
                            fixedUrl = fixedUrl.replace('/image/upload/fl_attachment/', '/raw/upload/');
                            fixedUrl = fixedUrl.replace('/image/upload/', '/raw/upload/');
                          }
                          
                          // For download, add fl_attachment flag to force download
                          if (fixedUrl.includes('/raw/upload/') && !fixedUrl.includes('fl_attachment')) {
                            fixedUrl = fixedUrl.replace('/raw/upload/', '/raw/upload/fl_attachment/');
                          }
                          
                          console.log('[CandidateProfile] Downloading Cloudinary PDF:', fixedUrl);
                          const link = document.createElement('a');
                          link.href = fixedUrl;
                          link.download = candidate.name ? `${candidate.name.replace(/\s+/g, '_')}_CV.pdf` : 'CV.pdf';
                          link.target = '_blank';
                          link.click();
                          return;
                        }
                        
                        // For other URLs, try presigned-url endpoint
                        const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token') || '';
                        const res = await fetch(`${BACKEND_URL}/api/upload/presigned-url?url=${encodeURIComponent(resumeUrl)}`, {
                          headers: { Authorization: `Bearer ${token}` }
                        });
                        const data = await res.json();
                        const link = document.createElement('a');
                        link.href = data.url || resumeUrl;
                        link.download = candidate.name ? `${candidate.name.replace(/\s+/g, '_')}_CV.pdf` : 'CV.pdf';
                        link.target = '_blank';
                        link.click();
                      } catch (err) {
                        console.error('[CandidateProfile] Error downloading resume:', err);
                        const link = document.createElement('a');
                        link.href = resumeUrl.startsWith('http') ? resumeUrl : `${BACKEND_URL}${resumeUrl}`;
                        link.download = candidate.name ? `${candidate.name.replace(/\s+/g, '_')}_CV.pdf` : 'CV.pdf';
                        link.target = '_blank';
                        link.click();
                      }
                    }}
                    className="w-full py-3 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-all flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Download CV
                  </button>
                </div>
                );
              })()}

              {/* AI Insights Card */}
              {(() => {
                const score = (candidate as any).resumeScore || candidate.resumeScore || 0;
                const matchedSkills: string[] = (candidate as any).matchedSkills || [];
                const missingSkills: string[] = (candidate as any).missingSkills || [];
                const allSkills: string[] = (candidate as any).skills || [];
                const aiSummary: string | null = (candidate as any).aiSummary || null;
                const otherSkills = allSkills.filter(s => !matchedSkills.includes(s)).slice(0, 5);

                // Only show if we have meaningful AI data
                if (score === 0 && matchedSkills.length === 0 && !aiSummary) return null;

                const scoreColor = score >= 80 ? 'text-green-600' : score >= 60 ? 'text-amber-600' : 'text-red-600';
                const ringColor = score >= 80 ? '#22c55e' : score >= 60 ? '#f59e0b' : '#ef4444';
                const circumference = 2 * Math.PI * 20;
                const dashOffset = circumference - (score / 100) * circumference;

                return (
                  <div className="mt-4 rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/60 to-white p-4">
                    <div className="flex items-center gap-1.5 mb-3">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                      <span className="text-[11px] font-bold text-indigo-700 uppercase tracking-widest">AI Insights</span>
                    </div>

                    {/* Score ring */}
                    <div className="flex items-center gap-3 mb-3">
                      <svg width="52" height="52" viewBox="0 0 52 52">
                        <circle cx="26" cy="26" r="20" fill="none" stroke="#e5e7eb" strokeWidth="5" />
                        <circle
                          cx="26" cy="26" r="20" fill="none"
                          stroke={ringColor} strokeWidth="5"
                          strokeDasharray={circumference}
                          strokeDashoffset={dashOffset}
                          strokeLinecap="round"
                          transform="rotate(-90 26 26)"
                        />
                        <text x="26" y="30" textAnchor="middle" fontSize="11" fontWeight="700" fill={ringColor}>{score}</text>
                      </svg>
                      <div>
                        <p className={`text-lg font-bold leading-none ${scoreColor}`}>{score}%</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">Match Score</p>
                      </div>
                    </div>

                    {/* Matched skills */}
                    {matchedSkills.length > 0 && (
                      <div className="mb-2">
                        <p className="text-[10px] font-semibold text-gray-500 mb-1.5">Matched</p>
                        <div className="flex flex-wrap gap-1">
                          {matchedSkills.slice(0, 6).map(s => (
                            <span key={s} className="px-2 py-0.5 bg-green-100 text-green-700 text-[10px] font-medium rounded-full border border-green-200">{s}</span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Missing skills */}
                    {missingSkills.length > 0 && (
                      <div className="mb-2">
                        <p className="text-[10px] font-semibold text-gray-500 mb-1.5">Missing</p>
                        <div className="flex flex-wrap gap-1">
                          {missingSkills.slice(0, 4).map(s => (
                            <span key={s} className="px-2 py-0.5 bg-red-50 text-red-600 text-[10px] font-medium rounded-full border border-red-200">{s}</span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Other extracted skills */}
                    {otherSkills.length > 0 && (
                      <div className="mb-2">
                        <p className="text-[10px] font-semibold text-gray-500 mb-1.5">Other Skills</p>
                        <div className="flex flex-wrap gap-1">
                          {otherSkills.map(s => (
                            <span key={s} className="px-2 py-0.5 bg-gray-100 text-gray-600 text-[10px] font-medium rounded-full border border-gray-200">{s}</span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* AI Summary */}
                    {aiSummary && (
                      <p className="text-[11px] text-gray-500 leading-relaxed mt-2 border-t border-indigo-100 pt-2 line-clamp-2">{aiSummary}</p>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
          </div>
          {/* End of hidden original content */}
        </div>

        {/* Right Panel (60%) - Timeline & Journey */}
        <div className="col-span-7 space-y-3">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[15px] font-bold text-gray-900">Hiring Journey Timeline</h3>
              <div className="flex gap-2 items-center">
                {/* Recruiter badge */}
                {(() => {
                  const assigned = (candidate as any).assignedRecruiters || [];
                  return assigned.length > 0 ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 bg-purple-50 border border-purple-200 rounded-lg text-[10px] font-medium text-purple-700">
                      <div className="w-3.5 h-3.5 rounded-full bg-purple-200 flex items-center justify-center text-[8px] font-bold text-purple-700">
                        {assigned[0].recruiterName.charAt(0).toUpperCase()}
                      </div>
                      <span>{assigned.map((r: any) => r.recruiterName.split(' ')[0]).join(' · ')}</span>
                    </div>
                  ) : null;
                })()}
                <button
                  onClick={handleMoveToNextStage}
                  className="px-3 py-1.5 text-[11px] font-semibold rounded-lg transition-all bg-blue-600 text-white hover:bg-blue-700"
                >
                  Move to Next Stage
                </button>
              </div>
            </div>

            {/* PHASE 4: HORIZONTAL PIPELINE STEPPER (More Compact) */}
            <div className="mb-4 pb-4 border-b border-gray-200">
              <div className="flex items-center justify-between overflow-x-auto pb-1.5">
                {BOARD_STAGES.filter(stage => !TERMINAL_OUTCOMES.includes(stage)).map((stage, index, arr) => {
                  const stageStatus = getStageStatus(stage);
                  const isLast = index === arr.length - 1;
                  
                  return (
                    <div key={stage} className="flex items-center flex-shrink-0">
                      {/* Stage Step (Smaller) */}
                      <div className="flex flex-col items-center">
                        <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                          stageStatus === 'completed'
                            ? 'bg-green-500 text-white'
                            : stageStatus === 'current'
                            ? 'bg-blue-600 text-white ring-3 ring-blue-100'
                            : stageStatus === 'skipped'
                            ? 'bg-red-100 text-red-600 border-2 border-red-300'
                            : 'bg-gray-100 text-gray-400 border-2 border-gray-200'
                        }`}>
                          {stageStatus === 'completed' ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : stageStatus === 'current' ? (
                            <div className="w-2 h-2 rounded-full bg-white animate-pulse"></div>
                          ) : stageStatus === 'skipped' ? (
                            <X className="w-3 h-3" />
                          ) : (
                            <span>{index + 1}</span>
                          )}
                        </div>
                        <span className={`mt-1 text-[8px] font-medium text-center max-w-[55px] leading-tight ${
                          stageStatus === 'current' ? 'text-blue-700' :
                          stageStatus === 'completed' ? 'text-gray-700' :
                          stageStatus === 'skipped' ? 'text-red-600' :
                          'text-gray-400'
                        }`}>
                          {stage === 'Assignment' ? 'Assessment' : stage.replace(/_/g, ' ')}
                        </span>
                      </div>
                      
                      {/* Connector Line (Thinner) */}
                      {!isLast && (
                        <div className={`h-0.5 w-6 mx-0.5 ${
                          stageStatus === 'completed' ? 'bg-green-300' :
                          stageStatus === 'current' ? 'bg-blue-200' :
                          'bg-gray-200'
                        }`}></div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Enhanced Timeline - All 18 Stages (More Compact) */}
            <div className="space-y-0.5">
              {/* Active Stages Section */}
              <div className="mb-3">
                <h4 className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-2">Detailed Timeline</h4>

                {BOARD_STAGES.filter(stage => !TERMINAL_OUTCOMES.includes(stage)).map((stage, index) => {
                  const stageStatus = getStageStatus(stage);
                  const stageHistory = buildRealStageHistory();
                  const stageData = stageHistory.find(h => h.stage === stage);
                  const isLast = index === BOARD_STAGES.filter(s => !TERMINAL_OUTCOMES.includes(s)).length - 1;

                  return (
                    <div key={stage} className="relative">
                      {/* Timeline Line (Thinner) */}
                      {!isLast && (
                        <div className={`absolute left-[13px] top-7 bottom-0 w-0.5 ${stageStatus === 'completed' ? 'bg-green-300' :
                          stageStatus === 'current' ? 'bg-blue-300' :
                            stageStatus === 'skipped' ? 'bg-red-200' :
                            stageStatus === 'not-visited' ? 'bg-amber-200' :
                              'bg-gray-200'
                          }`}></div>
                      )}

                      {/* Stage Item (More Compact) */}
                      <div className={`relative flex gap-2.5 pb-3 ${stageStatus === 'current' ? 'bg-blue-50/50 -mx-2.5 px-2.5 py-1.5 rounded-lg' : ''
                        }`}>
                        {/* Stage Icon (Smaller) */}
                        <div className={`relative z-10 flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center border-2 transition-all ${stageStatus === 'completed'
                          ? 'bg-green-100 border-green-400 text-green-700' :
                          stageStatus === 'current'
                            ? 'bg-blue-100 border-blue-400 text-blue-700 ring-2 ring-blue-100' :
                            stageStatus === 'skipped'
                              ? 'bg-red-50 border-red-300 text-red-600' :
                            stageStatus === 'not-visited'
                              ? 'bg-amber-50 border-amber-300 text-amber-600' :
                              'bg-gray-50 border-gray-300 text-gray-400'
                          }`}>
                          {stageStatus === 'completed' && <Check className="w-3 h-3" />}
                          {stageStatus === 'current' && <div className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse"></div>}
                          {stageStatus === 'skipped' && <X className="w-3 h-3" />}
                          {stageStatus === 'not-visited' && <div className="w-1.5 h-1.5 rounded-full bg-amber-400"></div>}
                          {stageStatus === 'pending' && <div className="w-1.5 h-1.5 rounded-full bg-gray-300"></div>}
                        </div>

                        {/* Stage Content */}
                        <div className="flex-1 min-w-0">

                          {/* Stage Name & Status */}
                          <div className="flex items-start justify-between gap-2 mb-0.5">
                            <div>
                              <h4 className={`text-[12px] font-semibold ${stageStatus === 'current' ? 'text-blue-900' :
                                stageStatus === 'completed' ? 'text-gray-900' :
                                  stageStatus === 'skipped' ? 'text-red-700' :
                                  stageStatus === 'not-visited' ? 'text-amber-700' :
                                    'text-gray-500'
                                }`}>
                                {stage === 'Assignment' ? 'Assessment' : stage}
                              </h4>
                              {stageStatus === 'current' && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-blue-100 text-blue-700 text-[9px] font-medium rounded border border-blue-200 mt-0.5">
                                  Current Stage
                                </span>
                              )}
                              {stageStatus === 'not-visited' && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-amber-100 text-amber-700 text-[9px] font-medium rounded border border-amber-200 mt-0.5">
                                  Not Visited Yet
                                </span>
                              )}
                              {stageStatus === 'skipped' && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-red-100 text-red-700 text-[9px] font-medium rounded border border-red-200 mt-0.5">
                                  Skipped
                                </span>
                              )}
                            </div>

                            <div className="flex flex-col items-end gap-0.5">
                              {stageData && stageStatus !== 'pending' && (
                                <span className="text-[10px] text-gray-500 whitespace-nowrap">
                                  {stageData.duration}d
                                </span>
                              )}
                              {(stage === 'Screening' || stage === 'CV Shortlist' || stage === 'HM Review') && (() => {
                                const visitedStages = new Set((candidate.stageHistory || []).map((h: any) => h.toStage || h.stage));
                                const stageVisited = visitedStages.has(stage);
                                const hasHistory = editHistory.length > 0;
                                if (!stageVisited || !hasHistory) return null;
                                return (
                                  <button
                                    onClick={(e) => { e.stopPropagation(); handleExportHistory(stage); }}
                                    className="flex items-center gap-1 px-2 py-1 text-[10px] font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded transition-colors border border-blue-200"
                                    title="Download candidate edit history PDF"
                                  >
                                    <FileText className="w-3 h-3" />
                                    Old Data
                                  </button>
                                );
                              })()}
                            </div>
                          </div>

                          {/* Stage Details - Only for completed and current */}
                          {stageData && (stageStatus === 'completed' || stageStatus === 'current') && (
                            <div className="space-y-2 mt-2">
                              {/* Timestamp & User */}
                              <div className="flex items-center gap-3 text-xs text-gray-600">
                                <div className="flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                  <span>{new Date(stageData.timestamp).toLocaleDateString('en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}</span>
                                </div>
                                <div className="flex items-center gap-1">
                                  <User className="w-3 h-3" />
                                  <span>{stageData.movedBy}</span>
                                </div>
                              </div>

                              {/* Score — only shown on Assignment stage */}
                              {stage === 'Assignment' && (stageStatus === 'completed' || stageStatus === 'current') && (
                                stageData?.score ? (
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs text-gray-500">Score:</span>
                                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${stageData.score >= 80 ? 'bg-green-100 text-green-700 border border-green-200' :
                                      stageData.score >= 60 ? 'bg-yellow-100 text-yellow-700 border border-yellow-200' :
                                        'bg-red-100 text-red-700 border border-red-200'
                                      }`}>
                                      {stageData.score}%
                                    </span>
                                    <button
                                      onClick={() => { setPendingScore(String(stageData.score)); setShowScorePopup(true); }}
                                      className="text-[10px] text-blue-600 hover:underline"
                                    >
                                      Edit
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => setShowScorePopup(true)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 transition-colors"
                                  >
                                    <FileText className="w-3 h-3" />
                                    Pending Score — Click to add
                                  </button>
                                )
                              )}

                              {/* Schedule Interview button — only on interview stages */}
                              {INTERVIEW_STAGES.includes(stage) && stageStatus === 'current' && (
                                <button
                                  onClick={() => { setSchedulerStage(stage); setShowInterviewScheduler(true); }}
                                  className="mt-2 flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700 transition-colors"
                                >
                                  <Calendar className="w-3 h-3" />
                                  Schedule Interview
                                </button>
                              )}

                              {/* Send Test Link button — only on Assignment stage */}
                              {stage === 'Assignment' && stageStatus === 'current' && (
                                <button
                                  onClick={() => setShowTestLinkModal(true)}
                                  className="mt-2 flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 text-white text-xs font-medium rounded-lg hover:bg-purple-700 transition-colors"
                                >
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                                  </svg>
                                  Send Test Link
                                </button>
                              )}

                              {/* Assessment sent info — shown on Assignment stage */}
                              {stage === 'Assignment' && (() => {
                                const rawHistory = (candidate as any).stageHistory || [];
                                const assessments = rawHistory.filter((e: any) => e.type === 'assessment_sent');
                                if (assessments.length === 0) return null;
                                const latest = assessments[assessments.length - 1];
                                return (
                                  <div className="mt-2 p-2.5 bg-purple-50 border border-purple-100 rounded-lg">
                                    <div className="flex items-center gap-1.5 mb-1">
                                      <svg className="w-3 h-3 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                      <span className="text-xs font-semibold text-purple-700">Assessment Sent</span>
                                    </div>
                                    <p className="text-xs text-purple-800 font-medium">{latest.testName}</p>
                                    {latest.testLink && (
                                      <a href={latest.testLink} target="_blank" rel="noopener noreferrer" className="text-[10px] text-purple-600 hover:underline truncate block max-w-[200px]">
                                        {latest.testLink.replace(/^https?:\/\//, '')}
                                      </a>
                                    )}
                                  </div>
                                );
                              })()}

                              {/* Interview scheduled confirmation — shown on interview stages */}
                              {INTERVIEW_STAGES.includes(stage) && (() => {
                                const rawHistory = (candidate as any).stageHistory || [];
                                const scheduled = rawHistory.filter((e: any) => e.type === 'interview_scheduled' && e.interviewStage === stage);
                                if (scheduled.length === 0) return null;
                                const latest = scheduled[scheduled.length - 1];
                                return (
                                  <div className="mt-2 p-2.5 bg-blue-50 border border-blue-100 rounded-lg">
                                    <div className="flex items-center gap-1.5 mb-1">
                                      <svg className="w-3 h-3 text-blue-600" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/></svg>
                                      <span className="text-xs font-semibold text-blue-700">Interview Scheduled</span>
                                    </div>
                                    <p className="text-[10px] text-blue-600">
                                      {new Date(latest.scheduledAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                    </p>
                                    {latest.meetLink && (
                                      <a href={latest.meetLink} target="_blank" rel="noopener noreferrer" className="text-[10px] text-blue-600 hover:underline">
                                        Join Meet
                                      </a>
                                    )}
                                  </div>
                                );
                              })()}

                              {/* Recruiter Information */}
                              {stageData.recruiterName && (
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs text-gray-500">Recruiter:</span>
                                  <div className="flex items-center gap-1.5">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-green-50 text-green-700 border border-green-200">
                                      <User className="w-3 h-3" />
                                      {stageData.recruiterName}
                                    </span>
                                    {stageData.assignmentMethod && (
                                      <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${
                                        stageData.assignmentMethod === 'self' 
                                          ? 'bg-blue-100 text-blue-700' 
                                          : 'bg-purple-100 text-purple-700'
                                      }`}>
                                        {stageData.assignmentMethod === 'self' ? 'Self-assigned' : 'Assigned by Admin'}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}

                              {/* Recruiter Change Indicator */}
                              {stageData.recruiterChanged && stageData.newRecruiterName && (
                                <div className="p-2 bg-purple-50 rounded-lg border border-purple-200">
                                  <div className="flex items-center gap-1.5 text-xs text-purple-700">
                                    <AlertCircle className="w-3 h-3" />
                                    <span className="font-medium">Recruiter Changed:</span>
                                    <span>{stageData.newRecruiterName}</span>
                                  </div>
                                </div>
                              )}

                              {/* Stage Assigned Users */}
                              {stageData.assignees && stageData.assignees.length > 0 && (
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs text-gray-500">Assigned to:</span>
                                  <div className="flex flex-wrap gap-1">
                                    {stageData.assignees.map((assignee, idx) => (
                                      <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
                                        <User className="w-3 h-3" />
                                        {assignee}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Feedback */}
                              {stageData.hasFeedback ? (
                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-200">
                                  <div className="flex items-center gap-1 mb-1">
                                    <MessageSquare className="w-3 h-3 text-gray-500" />
                                    <span className="text-[10px] font-medium text-gray-500 uppercase tracking-wider">Feedback</span>
                                  </div>
                                  <p className="text-xs text-gray-700 leading-relaxed">
                                    {stageData.feedback}
                                  </p>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1 text-xs text-amber-600">
                                  <AlertCircle className="w-3 h-3" />
                                  <span>No feedback provided</span>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Pending State Message */}
                          {stageStatus === 'pending' && (
                            <p className="text-xs text-gray-400 mt-1">Pending</p>
                          )}

                          {/* Not Visited State Message */}
                          {stageStatus === 'not-visited' && (
                            <p className="text-xs text-amber-600 mt-1">Not visited yet — can be visited later</p>
                          )}

                          {/* Skipped State Message */}
                          {stageStatus === 'skipped' && (
                            <p className="text-xs text-red-600 mt-1">This stage was skipped in the process</p>
                          )}

                          {/* Fallback: Assignment score + test link when stageData is null but stage is current */}
                          {!stageData && stageStatus === 'current' && stage === 'Assignment' && (
                            <div className="space-y-2 mt-2">
                              <button
                                onClick={() => setShowScorePopup(true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 transition-colors"
                              >
                                <FileText className="w-3 h-3" />
                                Pending Score — Click to add
                              </button>
                              <button
                                onClick={() => setShowTestLinkModal(true)}
                                className="mt-1 flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 text-white text-xs font-medium rounded-lg hover:bg-purple-700 transition-colors"
                              >
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                                </svg>
                                Send Test Link
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Terminal Outcomes Section */}
              <div className="pt-4 border-t-2 border-gray-300">
                <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4">Terminal Outcomes</h4>

                {TERMINAL_OUTCOMES.map((stage, index) => {
                  const stageStatus = getStageStatus(stage);
                  const isActive = stage === candidate.currentStage;

                  return (
                    <div key={stage} className={`relative flex gap-4 pb-4 ${isActive ? 'bg-red-50/50 -mx-4 px-4 py-3 rounded-lg' : ''
                      }`}>
                      {/* Stage Icon */}
                      <div className={`relative z-10 flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center border-2 ${isActive
                        ? 'bg-red-100 border-red-400 text-red-700 ring-4 ring-red-100' :
                        'bg-gray-50 border-gray-300 text-gray-400'
                        }`}>
                        {isActive ? <XCircle className="w-4 h-4" /> : <div className="w-2 h-2 rounded-full bg-gray-300"></div>}
                      </div>

                      {/* Stage Content */}
                      <div className="flex-1">
                        <h4 className={`text-sm font-semibold ${isActive ? 'text-red-900' : 'text-gray-500'
                          }`}>
                          {stage}
                        </h4>
                        {isActive && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-700 text-[10px] font-medium rounded border border-red-200 mt-1">
                            Current Status
                          </span>
                        )}
                        {!isActive && (
                          <p className="text-xs text-gray-400 mt-1">Not applicable</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* On Hold Status */}
              {candidate.status === CandidateStatus.ON_HOLD && (
                <div className="mt-4 p-4 bg-blue-50 border-2 border-blue-200 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertCircle className="w-5 h-5 text-blue-600" />
                    <h4 className="text-sm font-semibold text-blue-900">On Hold</h4>
                  </div>
                  <p className="text-xs text-blue-700">
                    {candidate.onHoldReason || 'This candidate\'s application is currently on hold.'}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* PHASE 5: TAB-BASED CONTENT SECTION (Compact) */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            {/* Tab Navigation (Compact) */}
            <div className="border-b border-gray-200 px-4">
              <div className="flex gap-4">
                <button
                  onClick={() => setActiveTab('notes')}
                  className={`relative py-3 text-[12px] font-semibold transition-all ${
                    activeTab === 'notes'
                      ? 'text-blue-600'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}>
                  <div className="flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Notes</span>
                    {comments.length > 0 && (
                      <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                        activeTab === 'notes'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}>
                        {comments.length}
                      </span>
                    )}
                  </div>
                  {activeTab === 'notes' && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></div>
                  )}
                </button>

                <button
                  onClick={() => setActiveTab('ai-insights')}
                  className={`relative py-3 text-[12px] font-semibold transition-all ${
                    activeTab === 'ai-insights'
                      ? 'text-blue-600'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}>
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>AI Insights</span>
                  </div>
                  {activeTab === 'ai-insights' && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></div>
                  )}
                </button>

                <button
                  onClick={() => setActiveTab('resume')}
                  className={`relative py-3 text-[12px] font-semibold transition-all ${
                    activeTab === 'resume'
                      ? 'text-blue-600'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}>
                  <div className="flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Resume</span>
                  </div>
                  {activeTab === 'resume' && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></div>
                  )}
                </button>

                <button
                  onClick={() => setActiveTab('activity')}
                  className={`relative py-3 text-[12px] font-semibold transition-all ${
                    activeTab === 'activity'
                      ? 'text-blue-600'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Activity</span>
                  </div>
                  {activeTab === 'activity' && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></div>
                  )}
                </button>
              </div>
            </div>

            {/* Tab Content (Compact) */}
            <div className="p-4">
              {/* Notes Tab */}
              {activeTab === 'notes' && (
                <div className="space-y-4">
                  <h3 className="text-[13px] font-bold text-gray-900">Internal Reviewer Comments</h3>

                  {/* Comments list */}
                  <div className="space-y-3">
              {comments.length > 0 ? (
                comments.map((comment) => {
                  const initials = comment.author_name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
                  const ts = new Date(comment.created_at);
                  const relTime = (() => {
                    const diff = Date.now() - ts.getTime();
                    const mins = Math.floor(diff / 60000);
                    if (mins < 1) return 'just now';
                    if (mins < 60) return `${mins}m ago`;
                    const hrs = Math.floor(mins / 60);
                    if (hrs < 24) return `${hrs}h ago`;
                    return ts.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
                  })();
                  return (
                    <div key={comment.id} className="flex gap-3">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                        {initials}
                      </div>
                      <div className="flex-1 p-4 bg-slate-50 rounded-2xl rounded-tl-none border border-slate-100">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="text-sm font-bold text-slate-900">{comment.author_name}</span>
                          <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-[10px] font-bold rounded-full uppercase tracking-wide">
                            {comment.author_role}
                          </span>
                          <span className="text-[10px] text-slate-400 ml-auto">{relTime}</span>
                        </div>
                        <p className="text-sm text-slate-700 leading-relaxed">{comment.comment_text}</p>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-8">
                  <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm text-slate-400">No comments yet. Be the first to add a note.</p>
                </div>
              )}
                  </div>

                  {/* Job Application Status */}
                  {candidate.candidateJobStatuses && candidate.candidateJobStatuses.length > 0 && (
                    <div className="bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg border-2 border-blue-300 p-4">
                      <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center">
                        <Briefcase className="w-5 h-5 mr-2 text-blue-600" />
                        Job Application Status
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {candidate.candidateJobStatuses.map((status) => (
                          <span
                            key={`${status.job_id}-${status.status}`}
                            className={`px-4 py-2 rounded-full text-sm font-semibold shadow-md ${status.status === 'shortlisted'
                              ? 'bg-yellow-200 text-yellow-800'
                              : 'bg-green-400 text-green-900'
                              }`}
                          >
                            {status.status === 'shortlisted' ? 'Shortlisted' : 'Selected'} for: {status.job_title}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* New comment input */}
                  <div className="flex gap-3 pt-4 border-t border-gray-100">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-xs font-bold flex-shrink-0" title={currentUser.name}>
                      {currentUserInitials}
                    </div>
                    <div className="flex-1 relative">
                      <textarea
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handlePostComment(); }}
                        placeholder={`Add an internal note as ${currentUser.name} (${currentUser.role})... (Ctrl+Enter to submit)`}
                        className="w-full bg-slate-100 border border-transparent focus:border-blue-300 rounded-2xl p-4 pr-28 text-sm focus:ring-2 focus:ring-blue-500 outline-none min-h-[90px] resize-none transition-all"
                      />
                      <button
                        onClick={handlePostComment}
                        disabled={isPostingComment || !newComment.trim()}
                        className="absolute bottom-3 right-3 px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                      >
                        {isPostingComment ? (
                          <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          <MessageSquare className="w-3 h-3" />
                        )}
                        Post
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* AI Insights Tab */}
              {activeTab === 'ai-insights' && (
                <div className="space-y-6">
                  <h3 className="text-[15px] font-bold text-gray-900">AI-Powered Analysis</h3>
                  
                  {(() => {
                    const score = (candidate as any).resumeScore || candidate.resumeScore || 0;
                    const matchedSkills: string[] = (candidate as any).matchedSkills || candidate.skills?.slice(0, 5) || [];
                    const missingSkills: string[] = (candidate as any).missingSkills || ['Python', 'AWS', 'Docker'];
                    const aiSummary: string | null = (candidate as any).aiSummary || null;

                    if (score === 0 && matchedSkills.length === 0 && !aiSummary) {
                      return (
                        <div className="text-center py-12">
                          <Sparkles className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                          <p className="text-sm text-gray-400">No AI insights available yet</p>
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-6">
                        {/* Match Score Card */}
                        <div className="bg-gradient-to-br from-indigo-50 to-white rounded-lg p-6 border border-indigo-100">
                          <div className="flex items-center justify-between mb-4">
                            <h4 className="text-[13px] font-bold text-gray-700">Overall Match Score</h4>
                            <div className={`text-3xl font-bold ${
                              score >= 75 ? 'text-green-600' : score >= 50 ? 'text-yellow-600' : 'text-red-600'
                            }`}>
                              {score}%
                            </div>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-2">
                            <div
                              className={`h-2 rounded-full transition-all ${
                                score >= 75 ? 'bg-green-500' : score >= 50 ? 'bg-yellow-500' : 'bg-red-500'
                              }`}
                              style={{ width: `${score}%` }}
                            ></div>
                          </div>
                        </div>

                        {/* Matched Skills */}
                        {matchedSkills.length > 0 && (
                          <div>
                            <h4 className="text-[12px] font-bold text-gray-700 mb-3">✓ Matched Skills</h4>
                            <div className="flex flex-wrap gap-2">
                              {matchedSkills.map(skill => (
                                <span key={skill} className="px-3 py-1.5 bg-green-50 text-green-700 text-[11px] font-medium rounded-lg border border-green-200">
                                  {skill}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Missing Skills */}
                        {missingSkills.length > 0 && (
                          <div>
                            <h4 className="text-[12px] font-bold text-gray-700 mb-3">✗ Missing Skills</h4>
                            <div className="flex flex-wrap gap-2">
                              {missingSkills.map(skill => (
                                <span key={skill} className="px-3 py-1.5 bg-red-50 text-red-700 text-[11px] font-medium rounded-lg border border-red-200">
                                  {skill}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* AI Summary */}
                        {aiSummary && (
                          <div className="bg-blue-50 rounded-lg p-4 border border-blue-100">
                            <h4 className="text-[12px] font-bold text-blue-900 mb-2">AI Summary</h4>
                            <p className="text-[13px] text-blue-800 leading-relaxed">{aiSummary}</p>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Resume Tab */}
              {activeTab === 'resume' && (
                <div className="space-y-6">
                  <h3 className="text-[15px] font-bold text-gray-900">Resume Viewer</h3>
                  
                  {(() => {
                    const resumeUrl = candidate.resumeUrl || (candidate as any).resume;
                    
                    if (!resumeUrl) {
                      return (
                        <div className="text-center py-12">
                          <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                          <p className="text-sm text-gray-400 mb-4">No resume available</p>
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-4">
                        {/* Resume Actions */}
                        <div className="flex gap-3">
                          <button
                            onClick={() => window.open(resumeUrl, '_blank')}
                            className="flex-1 px-4 py-3 text-[13px] font-semibold text-white bg-gray-900 hover:bg-gray-800 rounded-lg transition-all flex items-center justify-center gap-2"
                          >
                            <FileText className="w-4 h-4" />
                            View Full Resume
                          </button>
                          <button
                            onClick={() => {
                              const link = document.createElement('a');
                              link.href = resumeUrl;
                              link.download = `${candidate.name}_Resume.pdf`;
                              link.click();
                            }}
                            className="flex-1 px-4 py-3 text-[13px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all flex items-center justify-center gap-2"
                          >
                            <Download className="w-4 h-4" />
                            Download
                          </button>
                        </div>

                        {/* Resume Preview (iframe) */}
                        <div className="bg-gray-50 rounded-lg border border-gray-200 overflow-hidden" style={{ height: '600px' }}>
                          <iframe
                            src={`${resumeUrl}#toolbar=0`}
                            className="w-full h-full"
                            title="Resume Preview"
                          />
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Activity Tab */}
              {activeTab === 'activity' && (
                <div className="space-y-6">
                  <h3 className="text-[15px] font-bold text-gray-900">Activity Log</h3>
                  
                  <div className="space-y-3">
                    {(() => {
                      const stageHistory = buildRealStageHistory();
                      
                      if (stageHistory.length === 0) {
                        return (
                          <div className="text-center py-12">
                            <Clock className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                            <p className="text-sm text-gray-400">No activity recorded yet</p>
                          </div>
                        );
                      }

                      return stageHistory.map((activity, index) => (
                        <div key={index} className="flex gap-3 p-4 bg-gray-50 rounded-lg border border-gray-100">
                          <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                            <div className="w-2 h-2 rounded-full bg-blue-600"></div>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2 mb-1">
                              <p className="text-[13px] font-semibold text-gray-900">
                                Moved to <span className="text-blue-600">{activity.stage}</span>
                              </p>
                              <span className="text-[10px] text-gray-500 whitespace-nowrap">
                                {new Date(activity.timestamp).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-600">
                              by <span className="font-medium">{activity.movedBy}</span>
                            </p>
                            {activity.feedback && (
                              <p className="text-[12px] text-gray-700 mt-2 p-2 bg-white rounded border border-gray-200">
                                {activity.feedback}
                              </p>
                            )}
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Stage Jump Modal — mirrors pipeline board */}
        <StageJumpModal
          show={showStageJumpModal}
          candidates={[candidate as any]}
          direction="forward"
          targetStage={jumpTargetStage}
          feedback={jumpFeedback}
          availableStages={getAvailableForwardStages()}
          onClose={() => { setShowStageJumpModal(false); setJumpTargetStage(null); setJumpFeedback(''); }}
          onTargetStageChange={setJumpTargetStage}
          onFeedbackChange={setJumpFeedback}
          onExecute={executeTimelineMove}
        />

        {/* Discard Changes Modal */}
        {showDiscardModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom duration-500">
              <div className="p-6 text-center">
                <div className="w-12 h-12 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <AlertCircle className="w-6 h-6 text-amber-600" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Discard Changes?</h3>
                <p className="text-sm text-gray-500 mb-6">
                  Are you sure you want to discard your changes? This action cannot be undone.
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowDiscardModal(false)}
                    className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
                  >
                    Keep Editing
                  </button>
                  <button
                    onClick={handleConfirmDiscard}
                    className="flex-1 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700"
                  >
                    Discard
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Save Changes Modal */}
        {showSaveModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom duration-500">
              <div className="p-6 text-center">
                <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Check className="w-6 h-6 text-blue-600" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Save Changes?</h3>
                <p className="text-sm text-gray-500 mb-6">
                  Are you sure you want to save the changes to the candidate profile?
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowSaveModal(false)}
                    className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
                    disabled={isSaving}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleConfirmSave}
                    className="flex-1 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 flex items-center justify-center"
                    disabled={isSaving}
                  >
                    {isSaving ? (
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    ) : 'Save'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <SuccessModal
          isOpen={showSuccessModal}
          onClose={() => setShowSuccessModal(false)}
          title="Success"
          message="Candidate details updated successfully."
        />

        {/* Interview Scheduler — fills the candidate profile panel */}
        {showInterviewScheduler && (
          <div className="absolute inset-0 z-50 bg-white overflow-auto flex flex-col">
            <InterviewScheduler
              isOpen={showInterviewScheduler}
              onClose={() => setShowInterviewScheduler(false)}
              candidate={{
                id: candidate.id,
                name: candidate.name,
                email: candidate.email,
                phone: candidate.phone
              }}
              jobTitle={candidate.position || candidate.jobTitle || 'Position'}
              jobId={jobId || ''}
              interviewStage={schedulerStage || candidate.currentStage}
              onScheduleSuccess={() => {
                console.log('Interview scheduled successfully');
                setShowInterviewScheduler(false);
              }}
            />
          </div>
        )}

        {/* Assignment Score Popup */}
        {showScorePopup && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 backdrop-blur-sm">
            <div className="bg-white rounded-2xl shadow-2xl p-6 w-80">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-gray-900">Enter Assignment Score</h3>
                <button onClick={() => { setShowScorePopup(false); setPendingScore(''); }} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="mb-4">
                <label className="block text-xs font-medium text-gray-600 mb-1.5">Score (0 – 100)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={pendingScore}
                  onChange={e => setPendingScore(e.target.value)}
                  placeholder="e.g. 78"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  autoFocus
                  onKeyDown={e => e.key === 'Enter' && saveAssignmentScore()}
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => { setShowScorePopup(false); setPendingScore(''); }}
                  className="flex-1 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={saveAssignmentScore}
                  disabled={savingScore || !pendingScore}
                  className="flex-1 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  {savingScore ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  Save Score
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Assessment Scheduler — slides in over the main content area */}
        {showTestLinkModal && (
          <div className="absolute inset-0 z-50 bg-white overflow-auto flex flex-col">
            <TestLinkScheduler
              isOpen={showTestLinkModal}
              onClose={() => setShowTestLinkModal(false)}
              candidate={{
                id: candidate.id,
                name: candidate.name,
                email: candidate.email,
                phone: candidate.phone
              }}
              jobTitle={candidate.position || candidate.jobTitle || 'Position'}
              jobId={jobId || ''}
              onSendSuccess={() => setShowTestLinkModal(false)}
            />
          </div>
        )}

        {/* INLINE EDIT PANEL - Integrated split-screen when editing */}
        {isEditing && activeEditSection && (
          <div
            className="absolute right-0 bg-gray-50 overflow-y-auto z-40 transition-all duration-500 ease-in-out"
            style={{ 
              width: '40%',
              top: '16px', // Match the py-4 (1rem = 16px) top padding of main content
              height: 'calc(100% - 16px)', // Adjust height to account for top offset
              minWidth: '480px',
              maxWidth: '600px',
              paddingLeft: '12px', // Match gap-4 spacing (1rem = 16px, but using 12px for tighter fit)
              paddingRight: '20px'
            }}
          >
            {/* Card-style container matching left sections */}
            <div>
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              {/* Panel Header - Compact */}
              <div className="sticky top-0 bg-white border-b border-gray-200 px-4 py-2.5 z-10">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-blue-100 flex items-center justify-center">
                      <svg className="w-3 h-3 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-gray-900">Edit Details</h2>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowDiscardModal(true)}
                    className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors group"
                    title="Close"
                  >
                    <X className="w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600" />
                  </button>
                </div>
              </div>

              {/* Panel Content - Compact Layout */}
              <div className="flex flex-row h-full">
                {/* Left Navigation Menu - Compact */}
                <div className="w-36 flex-shrink-0 border-r border-gray-100 py-2 px-1.5 bg-gray-50/50">
                  <nav className="space-y-0.5">
                    <button
                      onClick={() => setActiveEditSection('contact')}
                      className={`w-full text-left px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                        activeEditSection === 'contact'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-gray-600 hover:bg-white hover:text-gray-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Mail className="w-3 h-3" />
                        <span>Contact</span>
                      </div>
                    </button>
                    
                    <div className="border-b border-gray-200 my-1"></div>
                    
                    <button
                      onClick={() => setActiveEditSection('experience')}
                      className={`w-full text-left px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                        activeEditSection === 'experience'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-gray-600 hover:bg-white hover:text-gray-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Briefcase className="w-3 h-3" />
                        <span>Experience</span>
                      </div>
                    </button>
                    
                    <div className="border-b border-gray-200 my-1"></div>
                    
                    <button
                      onClick={() => setActiveEditSection('compensation')}
                      className={`w-full text-left px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                        activeEditSection === 'compensation'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-gray-600 hover:bg-white hover:text-gray-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <DollarSign className="w-3 h-3" />
                        <span>Compensation</span>
                      </div>
                    </button>
                    
                    <div className="border-b border-gray-200 my-1"></div>
                    
                    <button
                      onClick={() => setActiveEditSection('personal')}
                      className={`w-full text-left px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                        activeEditSection === 'personal'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-gray-600 hover:bg-white hover:text-gray-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <User className="w-3 h-3" />
                        <span>Personal</span>
                      </div>
                    </button>
                    
                    <div className="border-b border-gray-200 my-1"></div>
                    
                    <button
                      onClick={() => setActiveEditSection('employment')}
                      className={`w-full text-left px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                        activeEditSection === 'employment'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-gray-600 hover:bg-white hover:text-gray-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3 h-3" />
                        <span>Employment</span>
                      </div>
                    </button>
                    
                    <div className="border-b border-gray-200 my-1"></div>
                    
                    <button
                      onClick={() => setActiveEditSection('skills')}
                      className={`w-full text-left px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                        activeEditSection === 'skills'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-gray-600 hover:bg-white hover:text-gray-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        <span>Skills</span>
                      </div>
                    </button>
                  </nav>
                </div>

                {/* Right Form Content - Compact & Clean */}
                <div className="flex-1 overflow-y-auto p-3 bg-white">
                  {/* Contact Info Section */}
                  {activeEditSection === 'contact' && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-1.5 mb-3">
                        <div className="w-0.5 h-4 bg-blue-600 rounded-full"></div>
                        <h3 className="text-[11px] font-bold text-gray-900 uppercase tracking-wide">Contact Information</h3>
                      </div>
                      
                      <div className="pb-3 border-b border-gray-100">
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Full Name</label>
                        <input
                          type="text"
                          value={editedCandidate.name}
                          onChange={(e) => handleInputChange('name', e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                        />
                      </div>

                      <div className="pb-3 border-b border-gray-100">
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Email</label>
                        <input
                          type="email"
                          value={editedCandidate.email}
                          onChange={(e) => handleInputChange('email', e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                        />
                      </div>

                      <div className="pb-3 border-b border-gray-100">
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Phone</label>
                        <input
                          type="tel"
                          value={editedCandidate.phone}
                          onChange={(e) => handleInputChange('phone', e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                        />
                      </div>

                      <div className="pb-3 border-b border-gray-100">
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Location</label>
                        <input
                          type="text"
                          value={editedCandidate.location}
                          onChange={(e) => handleInputChange('location', e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">LinkedIn Profile</label>
                        <input
                          type="url"
                          value={editedCandidate.linkedinUrl || ''}
                          onChange={(e) => handleInputChange('linkedinUrl', e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                          placeholder="https://linkedin.com/in/..."
                        />
                      </div>
                    </div>
                  )}

                  {/* Experience Section */}
                  {activeEditSection === 'experience' && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-1.5 mb-3">
                        <div className="w-0.5 h-4 bg-blue-600 rounded-full"></div>
                        <h3 className="text-[11px] font-bold text-gray-900 uppercase tracking-wide">Experience</h3>
                      </div>
                      
                      <div className="pb-3 border-b border-gray-100">
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Job Profile (if general application)</label>
                        <input
                          type="text"
                          value={(editedCandidate as any).jobProfile || ''}
                          onChange={(e) => handleInputChange('jobProfile' as any, e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                          placeholder="e.g., Software Engineer"
                        />
                      </div>

                      <div className="pb-3 border-b border-gray-100">
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Total Experience</label>
                        <input
                          type="text"
                          value={editedCandidate.experience}
                          onChange={(e) => handleInputChange('experience', e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                          placeholder="e.g., 2 Years"
                        />
                      </div>

                      <div className="pb-3 border-b border-gray-100">
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Current Company</label>
                        <input
                          type="text"
                          value={editedCandidate.currentCompany || ''}
                          onChange={(e) => handleInputChange('currentCompany', e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Last Company</label>
                        <input
                          type="text"
                          value={(editedCandidate as any).lastCompany || ''}
                          onChange={(e) => handleInputChange('lastCompany' as any, e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                          placeholder="For non-working candidates"
                        />
                      </div>
                    </div>
                  )}

                  {/* Compensation Section */}
                  {activeEditSection === 'compensation' && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-1.5 mb-3">
                        <div className="w-0.5 h-4 bg-blue-600 rounded-full"></div>
                        <h3 className="text-[11px] font-bold text-gray-900 uppercase tracking-wide">Compensation</h3>
                      </div>
                      
                      <div className="pb-3 border-b border-gray-100">
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Current CTC (₹)</label>
                        <input
                          type="number"
                          value={editedCandidate.ctc?.current || 0}
                          onChange={(e) => handleNestedInputChange('ctc', 'current', parseFloat(e.target.value) || 0)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                        />
                      </div>

                      <div className="pb-3 border-b border-gray-100">
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Expected CTC (₹L)</label>
                        <input
                          type="number"
                          value={editedCandidate.ctc?.expected || 0}
                          onChange={(e) => handleNestedInputChange('ctc', 'expected', parseFloat(e.target.value) || 0)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                        />
                      </div>

                      <div className="pb-3 border-b border-gray-100">
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Last CTC (₹)</label>
                        <input
                          type="text"
                          value={(editedCandidate as any).lastCTC || ''}
                          onChange={(e) => handleInputChange('lastCTC' as any, e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                          placeholder="For non-working candidates"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Notice Period</label>
                        <select
                          value={editedCandidate.noticePeriod}
                          onChange={(e) => handleInputChange('noticePeriod', e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                        >
                          <option value="Immediate">Immediate</option>
                          <option value="15 Days">15 Days</option>
                          <option value="1 Month">1 Month</option>
                          <option value="2 Months">2 Months</option>
                          <option value="3 Months">3 Months</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Personal Details Section */}
                  {activeEditSection === 'personal' && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-1.5 mb-3">
                        <div className="w-0.5 h-4 bg-blue-600 rounded-full"></div>
                        <h3 className="text-[11px] font-bold text-gray-900 uppercase tracking-wide">Personal Details</h3>
                      </div>
                      
                      <div className="pb-3 border-b border-gray-100">
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Gender</label>
                        <select
                          value={editedCandidate.gender || ''}
                          onChange={(e) => handleInputChange('gender', e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                        >
                          <option value="">Select Gender</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      <div className="pb-3 border-b border-gray-100">
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Marital Status</label>
                        <select
                          value={editedCandidate.maritalStatus || ''}
                          onChange={(e) => handleInputChange('maritalStatus', e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                        >
                          <option value="">Select Status</option>
                          <option value="Single">Single</option>
                          <option value="Married">Married</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Work Mode</label>
                        <select
                          value={(editedCandidate as any).workMode || ''}
                          onChange={(e) => handleInputChange('workMode' as any, e.target.value)}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                        >
                          <option value="">Select Mode</option>
                          <option value="Work from Office">Work from Office</option>
                          <option value="Work from Home">Work from Home</option>
                          <option value="Hybrid">Hybrid</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Employment Status Section */}
                  {activeEditSection === 'employment' && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-1.5 mb-3">
                        <div className="w-0.5 h-4 bg-blue-600 rounded-full"></div>
                        <h3 className="text-[11px] font-bold text-gray-900 uppercase tracking-wide">Employment Status</h3>
                      </div>
                      
                      <div className="pb-3 border-b border-gray-100">
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Currently Working</label>
                        <select
                          value={(editedCandidate as any).currentlyWorking || editedCandidate.currentlyEmployed || ''}
                          onChange={(e) => {
                            handleInputChange('currentlyWorking' as any, e.target.value);
                            handleInputChange('currentlyEmployed', e.target.value);
                          }}
                          className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                        >
                          <option value="">Select Status</option>
                          <option value="Yes">Yes</option>
                          <option value="yes">Yes</option>
                          <option value="No">No</option>
                          <option value="no">No</option>
                        </select>
                      </div>

                      {((editedCandidate as any).currentlyWorking === 'Yes' || (editedCandidate as any).currentlyWorking === 'yes') && (
                        <div className="pb-3 border-b border-gray-100">
                          <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Last Working Day</label>
                          <input
                            type="date"
                            value={(editedCandidate as any).lastWorkingDay || ''}
                            onChange={(e) => handleInputChange('lastWorkingDay' as any, e.target.value)}
                            className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                          />
                        </div>
                      )}

                      {((editedCandidate as any).currentlyWorking === 'No' || (editedCandidate as any).currentlyWorking === 'no') && (
                        <div>
                          <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Earliest Joining Date</label>
                          <input
                            type="date"
                            value={(editedCandidate as any).joiningDate || ''}
                            onChange={(e) => handleInputChange('joiningDate' as any, e.target.value)}
                            className="w-full h-9 px-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px]"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Skills Section */}
                  {activeEditSection === 'skills' && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-1.5 mb-3">
                        <div className="w-0.5 h-4 bg-blue-600 rounded-full"></div>
                        <h3 className="text-[11px] font-bold text-gray-900 uppercase tracking-wide">Key Skills</h3>
                      </div>
                      
                      <div>
                        <label className="block text-[10px] font-medium text-gray-700 mb-1.5">Skills (comma-separated)</label>
                        <textarea
                          value={(editedCandidate.skills || []).join(', ')}
                          onChange={(e) => handleInputChange('skills', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                          className="w-full h-20 px-2.5 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-[12px] resize-none"
                          placeholder="React, JavaScript, Node.js"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Panel Footer - Compact Actions */}
              <div className="sticky bottom-0 bg-white border-t border-gray-200 px-3 py-2 flex gap-2">
                <button
                  onClick={() => setShowDiscardModal(true)}
                  className="flex-1 h-8 px-3 bg-white border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 hover:border-gray-300 transition-all text-[11px] font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveClick}
                  disabled={isSaving}
                  className="flex-1 h-8 px-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all text-[11px] font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  {isSaving ? (
                    <>
                      <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            </div>
          </div>
        )}

      </div>
    </div>
    </div>
    </div>
  );
};

export default CandidateProfile;