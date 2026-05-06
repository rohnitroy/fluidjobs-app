import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  MoreHorizontal,
  Download,
  ExternalLink,
  Users,
  Minus,
  Eye,
  FileText,
  MessageSquare,
  AlertCircle,
  CheckCircle,
  XCircle,
  Clock,
  Calendar,
  Check,
  X,
  CheckSquare,
  User as LucideUser,
  LayoutGrid,
  List
} from 'lucide-react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { useDashboardHeader } from './NewDashboardContainer';
import {
  TimeCircle,
  Danger,
  User as IconlyUser,
  InfoSquare,
  Show,
  Paper,
  Calendar as IconlyCalendar,
  TickSquare,
  Graph,
  Document,
  MoreSquare,
  Filter,
  Edit,
  Setting,
  Star,
  Login,
  CloseSquare,
  TwoUsers as IconlyUsers
} from 'react-iconly';
import { PipelineCandidate, InterviewStage, CandidateStatus, JobStage } from './types';
import { STATUS_COLORS } from './constants';
import { CandidateService } from '../../services/candidateService';
import { ValidationService } from '../../services';
import { useAuth } from '../../contexts/AuthProvider';
import { useDebounce } from './useDebounce';
import { usePipelineOptimizations } from './usePipelineOptimizations';
import OptimizedCandidateRow from './OptimizedCandidateRow';
import { StageJumpModal, FeedbackReviewModal } from './StageJumpModals';
import { HMReviewModal } from './HMReviewModal';
import { CandidateCardActions } from './CandidateCardComponents';
import InterviewScheduler from '../interview/InterviewScheduler';
import TestLinkScheduler from '../interview/TestLinkScheduler';

// Display name overrides â€” DB values stay unchanged, only UI labels change
const STAGE_DISPLAY_NAMES: Record<string, string> = {
  'Assignment': 'Assessment',
  'Assessment': 'Assessment',
};
const stageDisplayName = (stage: string): string => STAGE_DISPLAY_NAMES[stage] || stage;

// Stage-specific card hover border/shadow colors
const getCardHoverClass = (stage: string): string => {
  switch (stage) {
    case 'Rejected':    return 'hover:border-red-300 hover:shadow-[0_4px_20px_-4px_rgba(239,68,68,0.3)]';
    case 'On Hold':     return 'hover:border-yellow-300 hover:shadow-[0_4px_20px_-4px_rgba(234,179,8,0.3)]';
    case 'Dropped':     return 'hover:border-gray-400 hover:shadow-[0_4px_20px_-4px_rgba(107,114,128,0.3)]';
    case 'No Show':     return 'hover:border-gray-400 hover:shadow-[0_4px_20px_-4px_rgba(107,114,128,0.3)]';
    case 'Selected':
    case 'Joined':      return 'hover:border-green-300 hover:shadow-[0_4px_20px_-4px_rgba(34,197,94,0.3)]';
    default:            return 'hover:border-blue-300 hover:shadow-[0_4px_20px_-4px_rgba(59,130,246,0.3)]';
  }
};

// Production pipeline stages - unified with InterviewStage enum
const BOARD_STAGES = [
  InterviewStage.APPLIED,
  InterviewStage.SCREENING,           // Added: Screening stage
  InterviewStage.HM_REVIEW,
  InterviewStage.CV_SHORTLIST,
  InterviewStage.ASSIGNMENT,          // Single assignment column (no separate result)
  InterviewStage.L1_TECHNICAL,
  InterviewStage.L2_TECHNICAL,
  InterviewStage.L3_TECHNICAL,
  InterviewStage.L4_TECHNICAL,
  InterviewStage.HR_ROUND,
  InterviewStage.MANAGEMENT_ROUND,
  InterviewStage.SELECTED,
  InterviewStage.JOINED,
  InterviewStage.REJECTED,            // Terminal outcome
  InterviewStage.DROPPED,             // Terminal outcome
  InterviewStage.NO_SHOW,             // Terminal outcome
  InterviewStage.ON_HOLD              // On hold status
];

// Terminal outcomes (now included in board for visibility)
const TERMINAL_OUTCOMES: string[] = [
  InterviewStage.REJECTED,
  InterviewStage.DROPPED,
  InterviewStage.NO_SHOW
];

// Combined for filtering/display purposes
const ALL_STAGES = BOARD_STAGES;

// Helper to get icon for stage
const getStageIcon = (stage: string) => {
  switch (stage) {
    case InterviewStage.APPLIED: return <Document set="bold" primaryColor="currentColor" />;
    case InterviewStage.SCREENING: return <Filter set="bold" primaryColor="currentColor" />;
    case InterviewStage.CV_SHORTLIST: return <Paper set="bold" primaryColor="currentColor" />;
    case InterviewStage.HM_REVIEW: return <IconlyUser set="bold" primaryColor="currentColor" />;
    case InterviewStage.ASSIGNMENT: return <Edit set="bold" primaryColor="currentColor" />;
    case InterviewStage.ASSIGNMENT_RESULT: return <Graph set="bold" primaryColor="currentColor" />;
    case InterviewStage.L1_TECHNICAL:
    case InterviewStage.L2_TECHNICAL:
    case InterviewStage.L3_TECHNICAL:
    case InterviewStage.L4_TECHNICAL: return <Setting set="bold" primaryColor="currentColor" />;
    case InterviewStage.HR_ROUND: return <IconlyUsers set="bold" primaryColor="currentColor" />;
    case InterviewStage.MANAGEMENT_ROUND: return <Star set="bold" primaryColor="currentColor" />;
    case InterviewStage.SELECTED: return <TickSquare set="bold" primaryColor="currentColor" />;
    case InterviewStage.JOINED: return <Login set="bold" primaryColor="currentColor" />;
    case InterviewStage.REJECTED:
    case InterviewStage.DROPPED:
    case InterviewStage.NO_SHOW: return <Danger set="bold" primaryColor="currentColor" />;
    case InterviewStage.ON_HOLD: return <TimeCircle set="bold" primaryColor="currentColor" />;
    default: return <InfoSquare set="bold" primaryColor="currentColor" />;
  }
};

interface PipelineBoardProps {
  onViewProfile: (id: string) => void;
  candidates: PipelineCandidate[];
  users?: any[];
  stages?: JobStage[];
  isReadOnly?: boolean;
  teamAssignments?: Record<string, string[]>;
  jobId?: string;
  onAssignmentChange?: () => void;
  jobAssignedRecruiterIds?: number[];
  assignedStages?: string[] | null;
  externalViewMode?: 'board' | 'list'; // Controlled from parent to fix toggle persistence
}

const PipelineBoard: React.FC<PipelineBoardProps> = ({ 
  onViewProfile, 
  candidates: propCandidates, 
  users = [], 
  stages: jobStages, 
  isReadOnly = false,
  teamAssignments = {}, 
  jobId, 
  onAssignmentChange,
  jobAssignedRecruiterIds = [],
  assignedStages = null,
  externalViewMode
}) => {
  const { setHeaderActions } = useDashboardHeader();
  const currentUserData = JSON.parse(sessionStorage.getItem('fluidjobs_user') || localStorage.getItem('superadmin') || '{}');
  const isSalesRole = currentUserData.role?.toLowerCase() === 'sales';
  const isInterviewerRole = currentUserData.role?.toLowerCase() === 'interviewer';
  const isHRRole = currentUserData.role?.toLowerCase() === 'hr';

  // Roles that are fully read-only (no move, no actions): Sales
  // HR and Interviewer can move and perform actions ONLY on their assigned stages
  const isFullyReadOnly = isReadOnly || isSalesRole;
  // Actions (Hold/Drop/Reject/HM Review) disabled for Sales only
  // HR and Interviewer can perform these actions on their assigned stages
  const isActionsDisabled = isFullyReadOnly;
  // Status actions are now allowed for HR/Interviewer on their assigned stages
  // This flag is kept for backward compatibility but no longer locks status actions
  const isStatusLocked = false;
  // Hide selection checkboxes for Sales, HR, and Interviewer
  const canSelectCandidates = !isSalesRole && !isHRRole && !isInterviewerRole;
  // Use candidates from props instead of hardcoded ones
  const [candidates, setCandidates] = useState<PipelineCandidate[]>(propCandidates || []);
  // viewMode is controlled externally (from NewDashboardContainer) for persistence
  // Use externalViewMode directly â€” no local state needed to avoid sync issues
  const viewMode = externalViewMode || 'board';
  const setViewMode = (_: 'board' | 'list') => {}; // no-op, controlled by parent
  // Fallback: Try to get user from authService if hook returns null
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [activeStages, setActiveStages] = useState<string[]>(BOARD_STAGES);

  // Get authenticated user
  const { user: authUser } = useAuth();

  // Normalize legacy stage names -> canonical InterviewStage enum values
  const STAGE_ALIAS: Record<string, string> = {
    'Technical Assessment': InterviewStage.ASSIGNMENT,
    'Assessment': InterviewStage.ASSIGNMENT,
    'Assignment Result': InterviewStage.ASSIGNMENT,
    'Phone Screening': InterviewStage.SCREENING,
    'Application Review': InterviewStage.CV_SHORTLIST,
    'L1 Technical Interview': InterviewStage.L1_TECHNICAL,
    'L2 Technical Interview': InterviewStage.L2_TECHNICAL,
    'L3 Technical Interview': InterviewStage.L3_TECHNICAL,
    'L4 Technical Interview': InterviewStage.L4_TECHNICAL,
    'System Design Round': InterviewStage.ASSIGNMENT,
    'Cultural Fit Interview': InterviewStage.MANAGEMENT_ROUND,
    'Final Interview': InterviewStage.MANAGEMENT_ROUND,
  };

  useEffect(() => {
    if (jobStages && jobStages.length > 0) {
      const middleStages = jobStages.map(s => STAGE_ALIAS[s.name] || s.name);

      // Canonical order for known stages â€” ensures HM Review always precedes CV Shortlist
      // regardless of the order they were saved in the DB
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
      const sortedMiddle = [...middleStages].sort((a, b) => {
        const oa = CANONICAL_ORDER[a] ?? 99;
        const ob = CANONICAL_ORDER[b] ?? 99;
        return oa - ob;
      });

      const fullStages = [
        InterviewStage.APPLIED,
        ...sortedMiddle,
        InterviewStage.SELECTED,
        InterviewStage.JOINED,
        InterviewStage.REJECTED,
        InterviewStage.DROPPED,
        InterviewStage.ON_HOLD
      ];

      const uniqueStages = Array.from(new Set(fullStages)).filter(s => s !== InterviewStage.ASSIGNMENT_RESULT);
      setActiveStages(uniqueStages);
    } else {
      // If no job stages, use the standard ones but ensure terminal outcomes are present
      setActiveStages(BOARD_STAGES);
    }
  }, [jobStages]);

  useEffect(() => {
    console.log('PipelineBoard - useEffect triggered, authUser:', authUser);

    if (authUser) {
      console.log('PipelineBoard - User from useAuth:', authUser);
      setCurrentUser(authUser);
    } else {
      console.log('PipelineBoard - authUser is null, trying authService fallback...');

      // Fallback to authService
      try {
        const { authService } = require('../../services/authService');
        const user = authService.getCurrentUser();
        console.log('PipelineBoard - User from authService fallback:', user);

        if (user) {
          setCurrentUser(user);
        } else {
          // Last resort: check sessionStorage directly
          console.log('PipelineBoard - authService returned null, checking sessionStorage...');
          const sessionUser = sessionStorage.getItem('fluidjobs_user');
          console.log('PipelineBoard - sessionStorage fluidjobs_user:', sessionUser);

          if (sessionUser) {
            const parsedUser = JSON.parse(sessionUser);
            console.log('PipelineBoard - Parsed user from sessionStorage:', parsedUser);
            setCurrentUser(parsedUser);
          } else {
            // Check localStorage too (superadmin might be stored there)
            const localUser = localStorage.getItem('superadmin') || localStorage.getItem('currentUser');
            if (localUser) {
              try {
                const parsedLocalUser = JSON.parse(localUser);
                console.log('PipelineBoard - Parsed user from localStorage:', parsedLocalUser);
                setCurrentUser(parsedLocalUser);
              } catch (e) {
                console.error('PipelineBoard - Error parsing localStorage user:', e);
              }
            } else {
              // Create a basic user object so the board can still render
              console.warn('PipelineBoard - No user found, using guest mode');
              setCurrentUser({ id: 'guest', name: 'User', email: '', role: 'Admin' } as any);
            }
          }
        }
      } catch (error) {
        console.error('PipelineBoard - Error retrieving user:', error);
      }
    }
  }, [authUser]);

  // Board-level toast for score save
  const [boardToast, setBoardToast] = React.useState<string | null>(null);
  const showBoardToast = (msg: string) => {
    setBoardToast(msg);
    setTimeout(() => setBoardToast(null), 3000);
  };



  // Selection state
  const [selectedCandidates, setSelectedCandidates] = useState<Set<string>>(new Set());
  const [stageSelections, setStageSelections] = useState<{ [key: string]: boolean }>({});

  // Assignment score popup state (for Assignment stage card)
  const [showBoardScorePopup, setShowBoardScorePopup] = useState(false);
  const [boardScoreCandidate, setBoardScoreCandidate] = useState<PipelineCandidate | null>(null);
  const [boardPendingScore, setBoardPendingScore] = useState('');
  const [boardSavingScore, setBoardSavingScore] = useState(false);

  // Test link modal state (for Assignment stage card)
  const [showBoardTestLink, setShowBoardTestLink] = useState(false);
  const [boardTestLinkCandidate, setBoardTestLinkCandidate] = useState<PipelineCandidate | null>(null);

  // Warning modal state (replaces browser alert())
  const [warningModal, setWarningModal] = useState<{ show: boolean; type: 'recruiter' | 'hm' | 'generic'; message: string; candidateName?: string } | null>(null);

  // Modal states

  const [showBulkMoveModal, setShowBulkMoveModal] = useState(false);
  const [bulkMoveFeedback, setBulkMoveFeedback] = useState('');

  const [showHMReviewModal, setShowHMReviewModal] = useState(false);
  const [showHMFeedbackModal, setShowHMFeedbackModal] = useState(false);
  const [selectedCandidateForHMReview, setSelectedCandidateForHMReview] = useState<PipelineCandidate | null>(null);
  const [selectedCandidateForFeedback, setSelectedCandidateForFeedback] = useState<PipelineCandidate | null>(null);
  const [hmDecision, setHmDecision] = useState<'Approve' | 'Reject' | 'On Hold'>('Approve');
  const [isHMSubmitting, setIsHMSubmitting] = useState(false);
  const [hmFeedback, setHmFeedback] = useState('');

  // Stage jump modal states
  const [showStageJumpModal, setShowStageJumpModal] = useState(false);
  const [selectedCandidatesForJump, setSelectedCandidatesForJump] = useState<PipelineCandidate[]>([]);
  const [jumpDirection, setJumpDirection] = useState<'forward' | 'backward'>('forward');
  const [targetJumpStage, setTargetJumpStage] = useState<string | null>(null);
  const [jumpFeedback, setJumpFeedback] = useState('');
  const [jumpAssignmentScore, setJumpAssignmentScore] = useState('');

  // Feedback review modal states
  // Feedback review modal states
  const [showFeedbackReviewModal, setShowFeedbackReviewModal] = useState(false);
  const [selectedFeedbackStage, setSelectedFeedbackStage] = useState<string | null>(null);
  const [selectedFeedbackCandidate, setSelectedFeedbackCandidate] = useState<PipelineCandidate | null>(null);

  // Rejection Cooldown State
  const [showCooldownModal, setShowCooldownModal] = useState(false);
  const [cooldownCandidate, setCooldownCandidate] = useState<PipelineCandidate | null>(null);
  const [daysSinceRejection, setDaysSinceRejection] = useState<number>(0);


  // Multi-Interviewer Picker state - now inline inside StageJumpModal
  const [stageAssignees, setStageAssignees] = useState<{ id: string; name: string; role?: string }[]>([]);
  const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<string[]>([]);

  // Recruiter Assignment Modal state
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignModalCandidate, setAssignModalCandidate] = useState<PipelineCandidate | null>(null);
  const [assigningInProgress, setAssigningInProgress] = useState(false);
  const [assignDropdownRecruiterId, setAssignDropdownRecruiterId] = useState<string>('');
  const [assignDropdownOpen, setAssignDropdownOpen] = useState(false);
  const [assignDropdownSearch, setAssignDropdownSearch] = useState('');

  // Bulk Recruiter Assignment Modal state
  const [showBulkAssignRecruiterModal, setShowBulkAssignRecruiterModal] = useState(false);
  const [bulkAssignRecruiterId, setBulkAssignRecruiterId] = useState<string>('');
  const [bulkAssigningInProgress, setBulkAssigningInProgress] = useState(false);
  const [bulkAssignDropdownOpen, setBulkAssignDropdownOpen] = useState(false);
  const [bulkAssignDropdownSearch, setBulkAssignDropdownSearch] = useState('');

  // Interview Scheduler Modal state
  const [showInterviewScheduler, setShowInterviewScheduler] = useState(false);
  const [selectedCandidateForInterview, setSelectedCandidateForInterview] = useState<PipelineCandidate | null>(null);

  // Enhanced Recruiter Tracking State
  const [candidateRecruiterMap, setCandidateRecruiterMap] = useState<Map<string, any>>(new Map());
  const [candidateAccessMap, setCandidateAccessMap] = useState<Map<string, boolean>>(new Map());
  const [loadingRecruiterData, setLoadingRecruiterData] = useState(false);


  // Configuration: Define which stages allow skipping
  const SKIPPABLE_STAGES: string[] = [
    InterviewStage.ASSIGNMENT,
    InterviewStage.L1_TECHNICAL,
    InterviewStage.L2_TECHNICAL,
    InterviewStage.L3_TECHNICAL,
    InterviewStage.L4_TECHNICAL,
  ];

  // Helper function to check if a stage is skippable
  const isStageSkippable = (stage: string): boolean => {
    return SKIPPABLE_STAGES.includes(stage);
  };

  // Helper function to convert auth user to validation service user format
  const toValidationUser = (user: any) => {
    if (!user) return null;

    // Map role string to UserRole enum
    const roleMap: { [key: string]: string } = {
      'Admin': 'admin',
      'HR': 'hr',
      'Sales': 'recruiter',
      'Candidate': 'candidate',
      'Client': 'client'
    };

    return {
      ...user,
      role: roleMap[user.role] || user.role.toLowerCase()
    };
  };

  // Get random user from database users
  const getRandomUser = (roleFilter?: string[]) => {
    if (users.length === 0) return 'Not Assigned';

    let filteredUsers = users;
    if (roleFilter && roleFilter.length > 0) {
      filteredUsers = users.filter(user => roleFilter.includes(user.role));
    }

    if (filteredUsers.length === 0) return users[0]?.full_name || 'Not Assigned';
    return filteredUsers[Math.floor(Math.random() * filteredUsers.length)]?.full_name || 'Not Assigned';
  };

  // Get assigned recruiters for a candidate from the assignedRecruiters field on the candidate
  const getAssignedRecruiters = (candidate: PipelineCandidate): { recruiterId: number; recruiterName: string }[] => {
    return candidate.assignedRecruiters || [];
  };

  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // ENHANCED RECRUITER TRACKING FUNCTIONS
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

  /**
   * Fetch current recruiter for a candidate
   */
  const fetchCurrentRecruiter = async (candidateId: string) => {
    if (!jobId) return null;
    try {
      const result = await CandidateService.getCurrentRecruiter(parseInt(jobId), candidateId);
      if (result.success && result.recruiter) {
        setCandidateRecruiterMap(prev => new Map(prev).set(candidateId, result.recruiter));
        return result.recruiter;
      }
      return null;
    } catch (error) {
      console.error('Error fetching recruiter:', error);
      return null;
    }
  };

  /**
   * Check if current user can act on a candidate
   */
  const checkCandidateAccess = async (candidateId: string, currentStage: string): Promise<boolean> => {
    if (!jobId) return false;
    
    // Sales has no access
    const userRole = currentUserData.role?.toLowerCase();
    if (userRole === 'sales') return false;

    try {
      const result = await CandidateService.checkAccess(parseInt(jobId), candidateId, currentStage);
      const hasAccess = result.success && result.canAct === true;
      setCandidateAccessMap(prev => new Map(prev).set(candidateId, hasAccess));
      return hasAccess;
    } catch (error) {
      console.error('Error checking access:', error);
      return false;
    }
  };

  /**
   * Assign recruiter to a candidate
   */
  const assignRecruiterToCandidate = async (
    candidateId: string,
    recruiterId: number,
    recruiterName: string,
    recruiterRole: string,
    assignmentMethod: 'self' | 'admin'
  ): Promise<boolean> => {
    if (!jobId) return false;
    
    try {
      const result = await CandidateService.assignRecruiter(
        parseInt(jobId),
        candidateId,
        recruiterId,
        recruiterName,
        recruiterRole,
        assignmentMethod
      );

      if (result.success) {
        // Update local state
        await fetchCurrentRecruiter(candidateId);
        
        // Update candidate in list
        setCandidates(prev => prev.map(c => 
          c.id === candidateId 
            ? { 
                ...c, 
                currentRecruiter: {
                  recruiterId,
                  recruiterName,
                  assignmentMethod
                },
                assignedRecruiters: [{ recruiterId, recruiterName }]
              }
            : c
        ));

        return true;
      }
      return false;
    } catch (error) {
      console.error('Error assigning recruiter:', error);
      return false;
    }
  };

  /**
   * Get recruiter display info for a candidate
   */
  const getRecruiterDisplay = (candidate: PipelineCandidate): {
    hasRecruiter: boolean;
    recruiterName: string;
    assignmentMethod?: 'self' | 'admin' | 'system';
    badgeText?: string;
    badgeColor?: string;
  } => {
    // Check currentRecruiter first (enhanced tracking)
    if (candidate.currentRecruiter) {
      const method = candidate.currentRecruiter.assignmentMethod;
      return {
        hasRecruiter: true,
        recruiterName: candidate.currentRecruiter.recruiterName,
        assignmentMethod: method,
        badgeText: method === 'self' ? 'Self-assigned' : 'Assigned by Admin',
        badgeColor: method === 'self' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'
      };
    }

    // Fallback to assignedRecruiters (legacy)
    const assigned = getAssignedRecruiters(candidate);
    if (assigned.length > 0) {
      return {
        hasRecruiter: true,
        recruiterName: assigned.map(r => r.recruiterName).join(', '),
        assignmentMethod: undefined
      };
    }

    return {
      hasRecruiter: false,
      recruiterName: ''
    };
  };

  /**
   * Check if user can move candidate from current stage
   */
  const canMoveCandidate = async (candidate: PipelineCandidate): Promise<{ canMove: boolean; reason?: string }> => {
    const userRole = currentUserData.role?.toLowerCase();
    
    // Sales cannot move
    if (userRole === 'sales') {
      return { canMove: false, reason: 'Sales role does not have permission to move candidates.' };
    }

    // Check if recruiter assigned (required for moving from Applied)
    if (candidate.stage === InterviewStage.APPLIED) {
      const recruiterInfo = getRecruiterDisplay(candidate);
      if (!recruiterInfo.hasRecruiter) {
        return { canMove: false, reason: 'A recruiter must be assigned before moving this candidate.' };
      }
    }

    // Check access via backend (applies to ALL roles including SuperAdmin/Admin)
    try {
      const result = await CandidateService.checkAccess(parseInt(jobId || '0'), candidate.id, candidate.stage);
      if (!result.canAct) {
        const msg = result.message || 'You are not assigned to this candidate or stage. Only the assigned recruiter and selected interviewers can move this candidate.';
        return { canMove: false, reason: msg };
      }
    } catch {
      // If check fails, fall through
    }

    return { canMove: true };
  };

  /**
   * Render enhanced recruiter tag with badge - clickable on all stages
   */
  const renderRecruiterTag = (candidate: PipelineCandidate, isClickable: boolean = true) => {
    const recruiterInfo = getRecruiterDisplay(candidate);
    const canAssignRecruiter = ['admin', 'superadmin', 'recruiter'].includes(currentUserData.role?.toLowerCase() || '');
    
    const content = (
      <div className="space-y-1.5">
        <div className={`flex items-center gap-2 text-xs px-2 py-1.5 rounded-lg ${
          recruiterInfo.hasRecruiter 
            ? 'bg-green-50 border border-green-200 hover:bg-green-100' 
            : 'bg-amber-50 border border-amber-200 hover:bg-amber-100'
        } transition-colors`}>
          {recruiterInfo.hasRecruiter ? (
            <>
              <div className="w-4 h-4 rounded-full bg-green-200 flex items-center justify-center ring-1 ring-white text-[9px] font-bold text-green-700 flex-shrink-0">
                {recruiterInfo.recruiterName.charAt(0).toUpperCase()}
              </div>
              <span className="text-gray-500 flex-shrink-0">Recruiter:</span>
              <span className="font-medium text-green-700 truncate">
                {recruiterInfo.recruiterName.split(' ')[0]}
              </span>
              {canAssignRecruiter && isClickable && (
                <span className="ml-auto text-gray-400 text-[10px] flex-shrink-0">Edit</span>
              )}
            </>
          ) : (
            <>
              <AlertCircle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
              <span className="text-amber-700 font-medium">No Recruiter Assigned</span>
              {canAssignRecruiter && isClickable && (
                <span className="ml-auto text-amber-500 text-[10px]">Click to assign</span>
              )}
            </>
          )}
        </div>
        {recruiterInfo.badgeText && recruiterInfo.hasRecruiter && (
          <div className="flex justify-end">
            <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${recruiterInfo.badgeColor}`}>
              {recruiterInfo.badgeText}
            </span>
          </div>
        )}
      </div>
    );

    if (isClickable && canAssignRecruiter) {
      return (
        <div className="mb-3">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setAssignModalCandidate(candidate);
              setAssignDropdownRecruiterId('');
              setShowAssignModal(true);
            }}
            className="w-full text-left"
            title="Click to assign / change recruiter"
          >
            {content}
          </button>
        </div>
      );
    }

    return <div className="mb-3">{content}</div>;
  };

  // Get all recruiter users on this job (for assign modal dropdown)
  // Only Admin, SuperAdmin, and Recruiter roles can be assigned as recruiters
  // If jobAssignedRecruiterIds is populated, only show those recruiters.
  // Falls back to all recruiter-role users if no specific assignment list exists.
  const getJobRecruiters = (): { id: number; name: string }[] => {
    if (jobAssignedRecruiterIds.length > 0) {
      return users
        .filter(u => jobAssignedRecruiterIds.includes(Number(u.id)) && ['Recruiter', 'Admin', 'SuperAdmin'].includes(u.role))
        .map(u => ({ id: Number(u.id), name: u.name || u.full_name || 'Unknown' }));
    }
    return users
      .filter(u => ['Recruiter', 'Admin', 'SuperAdmin'].includes(u.role))
      .map(u => ({ id: Number(u.id), name: u.name || u.full_name || 'Unknown' }));
  };

  // Handle status action (Reject / Drop / Hold) - opens reason modal
  const handleStatusAction = (candidate: PipelineCandidate, action: 'Reject' | 'Drop' | 'Hold') => {
    if (isActionsDisabled) return;
    // Check permission before allowing status action
    canMoveCandidate(candidate).then(check => {
      if (!check.canMove) {
        setWarningModal({
          show: true,
          type: 'generic',
          message: check.reason || 'You do not have permission to perform actions on this candidate.',
          candidateName: candidate.name
        });
        return;
      }
      setActionCandidate(candidate);
      setActionType(action);
      setActionReason('');
    });
  };

  // Confirm the action ï¿½ï¿½ move candidate to the target stage
  const handleConfirmAction = async () => {
    if (!actionCandidate || !actionType) return;
    const stageMap: Record<string, string> = {
      Reject: InterviewStage.REJECTED,
      Drop: InterviewStage.DROPPED,
      Hold: InterviewStage.ON_HOLD
    };
    const targetStage = stageMap[actionType];
    setActionLoading(true);
    try {
      const result = await CandidateService.updateJobCandidateStage(
        jobId || '',
        actionCandidate.id,
        targetStage,
        actionReason || `${actionType}ed via pipeline board`
      );
      if (result.success) {
        setCandidates(prev => prev.map(c =>
          c.id === actionCandidate.id ? { ...c, stage: targetStage } : c
        ));
      } else if (result.error) {
        alert(result.error);
      }
    } catch (e) {
      console.error('Action failed:', e);
    } finally {
      setActionLoading(false);
      setActionCandidate(null);
      setActionType(null);
      setActionReason('');
    }
  };

  // Handle schedule interview - opens interview scheduler modal
  const handleScheduleInterview = (candidate: PipelineCandidate) => {
    setSelectedCandidateForInterview(candidate);
    setShowInterviewScheduler(true);
  };

  // Save assignment score from board card
  const saveBoardAssignmentScore = async () => {
    if (!boardScoreCandidate) return;
    const score = Number(boardPendingScore);
    if (!boardPendingScore || isNaN(score) || score < 0 || score > 100) {
      alert('Please enter a valid score between 0 and 100.');
      return;
    }
    setBoardSavingScore(true);
    try {
      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
      const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';
      const res = await fetch(`${BACKEND_URL}/api/pipeline-stages/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          jobId: jobId ? parseInt(jobId) : undefined,
          candidateId: boardScoreCandidate.id,
          newStage: 'Assignment',
          reason: `Assignment score: ${score}%`,
          updatedBy: 'Admin',
          assignmentScore: score
        })
      });
      if (res.ok) {
        const history = (boardScoreCandidate as any).stageHistory || [];
        const idx = history.findIndex((e: any) => e.toStage === 'Assignment');
        if (idx >= 0) history[idx] = { ...history[idx], assignmentScore: score };
        else history.push({ toStage: 'Assignment', assignmentScore: score, timestamp: new Date().toISOString() });
        (boardScoreCandidate as any).stageHistory = [...history];
        setShowBoardScorePopup(false);
        setBoardPendingScore('');
        setBoardScoreCandidate(null);
        showBoardToast('âœ“ Score saved successfully');
      } else {
        alert('Failed to save score.');
      }
    } catch { alert('Network error.'); }
    finally { setBoardSavingScore(false); }
  };

  // Map stage names to responsibility slugs used in JobSettings
  const STAGE_TO_RESPONSIBILITY: Record<string, string[]> = {
    'CV Shortlist': ['cv_shortlist_reviewer', 'cv_shortlist'],
    'HM Review': ['hiring_manager', 'hm_review'],
    'Assignment': ['assignment_reviewer', 'assignment'],
    'L1 Technical': ['l1_technical_interviewer', 'l1_technical'],
    'L2 Technical': ['l2_technical_interviewer', 'l2_technical'],
    'L3 Technical': ['l3_technical_interviewer', 'l3_technical'],
    'L4 Technical': ['l4_technical_interviewer', 'l4_technical'],
    'HR Round': ['hr_round'],
    'Management Round': ['management_round', 'final_decision_maker'],
    'Screening': ['screening'],
    'Selected': ['final_decision_maker'],
  };

  // Helper to get all assignees for a stage from teamAssignments
  const getStageAssignees = useCallback((stage: string) => {
    const list: any[] = [];
    // Build slug for this stage (for custom stages not in the map above)
    const stageSlug = stage.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const knownSlugs = STAGE_TO_RESPONSIBILITY[stage] || [stageSlug, `${stageSlug}_interviewer`];

    Object.entries(teamAssignments || {}).forEach(([userId, responsibilities]) => {
      const user = users.find(u => String(u.id) === userId);
      if (!user) return;
      const hasStage = (responsibilities as string[]).some(r =>
        knownSlugs.includes(r) || r === stageSlug
      );
      if (hasStage) {
        list.push({
          id: userId,
          name: user.name || user.full_name || 'Assigned Member',
          role: user.role
        });
      }
    });
    return list;
  }, [teamAssignments, users]);

  // Helper to get all owners for a stage (for card display)
  // Checks per-candidate stage assignments first, then job-level teamAssignments
  const getStageOwner = useCallback((stage: string, candidate?: any) => {
    // 1. Check per-candidate stage assignments from stageHistory (set during stage jump)
    if (candidate) {
      const stageEntry = [...(candidate.stageHistory || [])].reverse().find((e: any) => e.toStage === stage) as any;
      const historyAssignees: string[] = stageEntry?.assignees ?? [];
      if (historyAssignees.length > 0) {
        return { name: historyAssignees.join(', '), role: '', label: 'Assigned' };
      }
      // 2. Check stageAssignedUsers from backend (loaded on page refresh)
      const stageUsers: any[] = (candidate as any).stageAssignedUsers || [];
      if (stageUsers.length > 0) {
        const names = stageUsers.map((u: any) => u.userName || u.name).filter(Boolean).join(', ');
        if (names) return { name: names, role: '', label: 'Assigned' };
      }
    }
    // 3. Fall back to job-level teamAssignments
    const assignees = getStageAssignees(stage);
    if (assignees.length > 0) {
      return {
        name: assignees.map(a => a.name).join(', '),
        role: assignees[0].role,
        label: 'Interviewer'
      };
    }
    return null;
  }, [getStageAssignees]);


  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [openStageMenu, setOpenStageMenu] = useState<string | null>(null);

  // Action modal state (Reject / Drop / Hold with reason)
  const [actionCandidate, setActionCandidate] = useState<PipelineCandidate | null>(null);
  const [actionType, setActionType] = useState<'Reject' | 'Drop' | 'Hold' | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Audit Intelligence Mode states
  const [selectedCandidateTimeline, setSelectedCandidateTimeline] = useState<PipelineCandidate | null>(null);
  const [showTimelineDrawer, setShowTimelineDrawer] = useState(false);
  const [auditFilters, setAuditFilters] = useState<Set<string>>(new Set()); // Changed to Set for multi-select
  const [agingFilter, setAgingFilter] = useState<number | null>(null);

  // Performance optimizations: Debounce search query
  const debouncedSearchQuery = useDebounce(searchQuery, 300);

  // Update candidates when props change
  useEffect(() => {
    setCandidates(propCandidates || []);
  }, [propCandidates]);

  // Feedback Intelligence System

  // Check if a specific stage has feedback
  const getStageFeedback = (candidate: PipelineCandidate, stage: string): {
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

  // Get feedback status for current stage
  const getFeedbackStatus = (candidate: PipelineCandidate): 'submitted' | 'incomplete' | 'pending' | 'missing' => {
    const currentStageIndex = activeStages.indexOf(candidate.stage);

    // First stage (Applied) doesn't require feedback
    if (currentStageIndex === 0) {
      return 'pending';
    }

    // Terminal stages don't require feedback
    if (TERMINAL_OUTCOMES.includes(candidate.stage)) {
      return 'submitted';
    }

    // Check current stage feedback
    const stageFeedback = getStageFeedback(candidate, candidate.stage);

    if (stageFeedback.exists) {
      if (stageFeedback.isEmpty) {
        return 'incomplete';
      }
      return 'submitted';
    }

    // If in HM Review or interview stages, feedback is pending
    if (candidate.stage === InterviewStage.HM_REVIEW ||
      candidate.stage.includes('Technical') ||
      candidate.stage === InterviewStage.HR_ROUND ||
      candidate.stage === InterviewStage.MANAGEMENT_ROUND) {
      return 'pending';
    }

    return 'missing';
  };

  // Check for audit violations - feedback missing on completed stages
  const checkFeedbackViolations = useCallback((candidate: PipelineCandidate): {
    hasViolations: boolean;
    violations: Array<{ stage: string; reason: string }>;
  } => {
    const violations: Array<{ stage: string; reason: string }> = [];
    const currentStageIndex = activeStages.indexOf(candidate.stage);

    // Check all completed stages (before current stage)
    for (let i = 1; i < currentStageIndex; i++) {
      const stage = activeStages[i];

      // Skip stages that don't require feedback
      if (stage === InterviewStage.APPLIED ||
        stage === InterviewStage.SCREENING ||
        stage === InterviewStage.CV_SHORTLIST) {
        continue;
      }

      const stageFeedback = getStageFeedback(candidate, stage);

      if (!stageFeedback.exists) {
        violations.push({
          stage,
          reason: 'Candidate advanced without feedback'
        });
      } else if (stageFeedback.isEmpty) {
        violations.push({
          stage,
          reason: 'Feedback exists but is empty'
        });
      }
    }

    return {
      hasViolations: violations.length > 0,
      violations
    };
  }, []);

  // Audit Flag Engine - Comprehensive Audit Checks

  // Define SLA thresholds per stage (in days)
  const STAGE_SLA: { [key: string]: number } = {
    [InterviewStage.APPLIED]: 2,
    [InterviewStage.SCREENING]: 3,
    [InterviewStage.CV_SHORTLIST]: 2,
    [InterviewStage.HM_REVIEW]: 3,
    [InterviewStage.ASSIGNMENT]: 7,
    [InterviewStage.ASSIGNMENT_RESULT]: 3,
    [InterviewStage.L1_TECHNICAL]: 5,
    [InterviewStage.L2_TECHNICAL]: 5,
    [InterviewStage.L3_TECHNICAL]: 5,
    [InterviewStage.L4_TECHNICAL]: 5,
    [InterviewStage.HR_ROUND]: 4,
    [InterviewStage.MANAGEMENT_ROUND]: 3,
    [InterviewStage.SELECTED]: 7,
    [InterviewStage.JOINED]: 0,
    [InterviewStage.REJECTED]: 0,
    [InterviewStage.DROPPED]: 0,
    [InterviewStage.NO_SHOW]: 0,
    [InterviewStage.ON_HOLD]: 0
  };

  // Score threshold for advancement
  const SCORE_THRESHOLD = 70;

  // Audit Flag 1: Moved without feedback
  const checkMovedWithoutFeedback = (candidate: PipelineCandidate): boolean => {
    const feedbackCheck = checkFeedbackViolations(candidate);
    return feedbackCheck.hasViolations;
  };

  // Audit Flag 2: Advanced despite score < threshold
  const checkLowScoreAdvanced = (candidate: PipelineCandidate): boolean => {
    const currentStageIndex = activeStages.indexOf(candidate.stage);

    // Check assignment score
    if (candidate.assignmentScore && candidate.assignmentScore < SCORE_THRESHOLD) {
      const assignmentResultIndex = activeStages.indexOf(InterviewStage.ASSIGNMENT_RESULT);
      if (currentStageIndex > assignmentResultIndex) {
        return true;
      }
    }

    // Check interview scores
    if (candidate.interviews) {
      const interviewStages = [
        { stage: InterviewStage.L1_TECHNICAL, score: candidate.interviews.l1?.score },
        { stage: InterviewStage.L2_TECHNICAL, score: candidate.interviews.l2?.score },
        { stage: InterviewStage.L3_TECHNICAL, score: candidate.interviews.l3?.score },
        { stage: InterviewStage.L4_TECHNICAL, score: candidate.interviews.l4?.score }
      ];

      for (const { stage, score } of interviewStages) {
        if (score && score < SCORE_THRESHOLD) {
          const stageIndex = activeStages.indexOf(stage);
          if (currentStageIndex > stageIndex) {
            return true;
          }
        }
      }
    }

    return false;
  };

  // Audit Flag 3: Aging exceeds SLA for current stage
  const checkAgingExceedsSLA = (candidate: PipelineCandidate): { exceeds: boolean; sla: number; actual: number } => {
    const sla = STAGE_SLA[candidate.stage] || 7;
    return {
      exceeds: candidate.aging > sla,
      sla,
      actual: candidate.aging
    };
  };

  // Audit Flag 4: No hiring manager assigned
  const checkNoHiringManager = (candidate: PipelineCandidate): boolean => {
    return !candidate.hiringManager || candidate.hiringManager.trim() === '';
  };

  // Audit Flag 5: Skipped stage detected
  const checkSkippedStages = (candidate: PipelineCandidate): { hasSkipped: boolean; skippedStages: string[] } => {
    const currentStageIndex = activeStages.indexOf(candidate.stage);
    const skippedStages: string[] = [];

    // Check if candidate has stage history
    if (candidate.stageHistory && candidate.stageHistory.length > 0) {
      const visitedStages = new Set(candidate.stageHistory.map(h => h.toStage));

      // Check all stages before current
      for (let i = 0; i < currentStageIndex; i++) {
        const stage = activeStages[i];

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

  // Audit Flag 6: Assignment completed but no result stage entered
  const checkAssignmentWithoutResult = (candidate: PipelineCandidate): boolean => {
    const currentStageIndex = activeStages.indexOf(candidate.stage);
    const assignmentIndex = activeStages.indexOf(InterviewStage.ASSIGNMENT);
    const assignmentResultIndex = activeStages.indexOf(InterviewStage.ASSIGNMENT_RESULT);

    // If past assignment but never entered assignment result
    if (currentStageIndex > assignmentIndex && currentStageIndex !== assignmentResultIndex) {
      // Check if assignment result was in history
      if (candidate.stageHistory && candidate.stageHistory.length > 0) {
        const hasAssignmentResult = candidate.stageHistory.some(
          h => h.toStage === InterviewStage.ASSIGNMENT_RESULT
        );
        return !hasAssignmentResult;
      }
      // If no history, assume it was skipped
      return true;
    }

    return false;
  };

  // Comprehensive Audit Status Engine
  interface AuditFlag {
    type: 'moved_without_feedback' | 'low_score_advanced' | 'aging_exceeds_sla' |
    'no_hiring_manager' | 'skipped_stage' | 'assignment_without_result';
    severity: 'critical' | 'warning';
    message: string;
    details?: string;
  }

  const computeAuditFlags = (candidate: PipelineCandidate): AuditFlag[] => {
    const flags: AuditFlag[] = [];

    // Flag 1: Moved without feedback (CRITICAL)
    if (checkMovedWithoutFeedback(candidate)) {
      const feedbackCheck = checkFeedbackViolations(candidate);
      flags.push({
        type: 'moved_without_feedback',
        severity: 'critical',
        message: `${feedbackCheck.violations.length} stage(s) missing feedback`,
        details: feedbackCheck.violations.map(v => v.stage).join(', ')
      });
    }

    // Flag 2: Advanced despite low score (CRITICAL)
    if (checkLowScoreAdvanced(candidate)) {
      flags.push({
        type: 'low_score_advanced',
        severity: 'critical',
        message: `Advanced with score < ${SCORE_THRESHOLD}%`,
        details: `Score: ${candidate.assignmentScore || 'N/A'}%`
      });
    }

    // Flag 3: Aging exceeds SLA (WARNING)
    const agingCheck = checkAgingExceedsSLA(candidate);
    if (agingCheck.exceeds) {
      flags.push({
        type: 'aging_exceeds_sla',
        severity: 'warning',
        message: `Aging exceeds SLA (${agingCheck.actual}d > ${agingCheck.sla}d)`,
        details: `Current stage: ${candidate.stage}`
      });
    }

    // Flag 4: No hiring manager (WARNING)
    if (checkNoHiringManager(candidate)) {
      flags.push({
        type: 'no_hiring_manager',
        severity: 'warning',
        message: 'No hiring manager assigned',
        details: 'Candidate lacks ownership'
      });
    }

    // Flag 5: Skipped stages (WARNING)
    const skippedCheck = checkSkippedStages(candidate);
    if (skippedCheck.hasSkipped) {
      flags.push({
        type: 'skipped_stage',
        severity: 'warning',
        message: `${skippedCheck.skippedStages.length} stage(s) skipped`,
        details: skippedCheck.skippedStages.join(', ')
      });
    }

    // Flag 6: Assignment without result (CRITICAL)
    if (checkAssignmentWithoutResult(candidate)) {
      flags.push({
        type: 'assignment_without_result',
        severity: 'critical',
        message: 'Assignment completed but no result recorded',
        details: 'Missing assignment evaluation'
      });
    }

    return flags;
  };

  // Enhanced audit status with all flags
  const getAuditStatus = (candidate: PipelineCandidate): {
    status: 'healthy' | 'warning' | 'critical';
    reasons: string[];
    feedbackViolations: number;
    flags: AuditFlag[];
    criticalCount: number;
    warningCount: number;
  } => {
    const flags = computeAuditFlags(candidate);
    const criticalFlags = flags.filter(f => f.severity === 'critical');
    const warningFlags = flags.filter(f => f.severity === 'warning');

    const reasons = flags.map(f => f.message);
    const feedbackViolations = flags.find(f => f.type === 'moved_without_feedback')
      ? checkFeedbackViolations(candidate).violations.length
      : 0;

    // Determine overall status
    let status: 'healthy' | 'warning' | 'critical' = 'healthy';
    if (criticalFlags.length > 0) {
      status = 'critical';
    } else if (warningFlags.length > 0) {
      status = 'warning';
    }

    return {
      status,
      reasons,
      feedbackViolations,
      flags,
      criticalCount: criticalFlags.length,
      warningCount: warningFlags.length
    };
  };

  // Rejection Cooldown Logic
  const checkRejectionCooldown = (candidate: PipelineCandidate): boolean => {
    // Check if moving to Applied (Re-application)

    if (candidate.stage === InterviewStage.REJECTED) {
      let rejectionDate = new Date();

      // Try to find actual rejection date from history
      if (candidate.stageHistory && candidate.stageHistory.length > 0) {
        const rejectionEntry = [...candidate.stageHistory]
          .reverse()
          .find(h => h.toStage === InterviewStage.REJECTED);

        if (rejectionEntry) {
          rejectionDate = new Date(rejectionEntry.timestamp);
        } else {
          // Fallback: use lastUpdateDate
          rejectionDate = new Date(candidate.lastUpdateDate || Date.now());
        }
      } else {
        // Fallback for demo: 30 days ago
        rejectionDate.setDate(rejectionDate.getDate() - 30);
      }

      const now = new Date();
      const diffTime = Math.abs(now.getTime() - rejectionDate.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays < 180) { // 6 months
        setDaysSinceRejection(diffDays);
        return true; // Cooldown active
      }
    }
    return false;
  };

  const generateMockStageHistory = (candidate: PipelineCandidate) => {
    // If candidate has real stageHistory data, use it directly
    if (candidate.stageHistory && candidate.stageHistory.length > 0) {
      return candidate.stageHistory.map((entry: any) => ({
        stage: entry.toStage || entry.stage,
        movedBy: entry.movedBy || entry.changedBy || 'System',
        timestamp: entry.timestamp || entry.changedAt || new Date().toISOString(),
        feedback: (entry.reason || entry.feedback || '').trim() || undefined,
        hasFeedback: !!(entry.reason || entry.feedback),
        score: entry.score || entry.assignmentScore || null,
        duration: entry.duration || null
      }));
    }

    // Fallback: generate placeholder history (no real data available)
    const currentStageIndex = activeStages.indexOf(candidate.stage);
    const history = [];

    for (let i = 0; i <= currentStageIndex; i++) {
      const stage = activeStages[i];
      const daysAgo = (currentStageIndex - i) * 3;
      const date = new Date();
      date.setDate(date.getDate() - daysAgo);

      const stageFeedback = getStageFeedback(candidate, stage);

      history.push({
        stage,
        movedBy: 'System',
        timestamp: date.toISOString(),
        feedback: stageFeedback.exists ? stageFeedback.feedback : undefined,
        hasFeedback: stageFeedback.exists && !stageFeedback.isEmpty,
        score: null,
        duration: i < currentStageIndex ? 3 : candidate.aging
      });
    }

    return history;
  };


  // Get stage status for timeline
  const getStageStatus = (stage: string, candidate: PipelineCandidate):
    'completed' | 'current' | 'pending' | 'skipped' | 'not-visited' | 'terminal' => {
    const currentStageIndex = activeStages.indexOf(candidate.stage);
    const stageIndex = activeStages.indexOf(stage);

    if (TERMINAL_OUTCOMES.includes(stage)) {
      return stage === candidate.stage ? 'terminal' : 'pending';
    }

    if (stageIndex < currentStageIndex) {
      // Check if stage was actually visited
      const visitedStages = new Set(((candidate as any).stageHistory || []).map((h: any) => h.toStage || h.stage));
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

  // Update candidates when props change
  useEffect(() => {
    setCandidates(propCandidates || []);
  }, [propCandidates]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (openStageMenu) {
        setOpenStageMenu(null);
      }
      if (openDropdown) {
        setOpenDropdown(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [openStageMenu, openDropdown]);

  // Selection handlers
  const handleCandidateSelect = (candidateId: string, checked: boolean) => {
    const newSelection = new Set(selectedCandidates);
    if (checked) {
      newSelection.add(candidateId);
    } else {
      newSelection.delete(candidateId);
    }
    setSelectedCandidates(newSelection);
  };

  const handleStageSelectAll = (stage: string, checked: boolean) => {
    const stageCandidates = candidates.filter(c => c.stage === stage);
    const newSelection = new Set(selectedCandidates);

    if (checked) {
      stageCandidates.forEach(c => newSelection.add(c.id));
    } else {
      stageCandidates.forEach(c => newSelection.delete(c.id));
    }

    setSelectedCandidates(newSelection);
    setStageSelections({ ...stageSelections, [stage]: checked });
  };

  const clearSelection = () => {
    setSelectedCandidates(new Set());
    setStageSelections({});
  };

  // Get next stage for selected candidates
  const getNextStage = (currentStage: string): string => {
    const currentIndex = activeStages.indexOf(currentStage);
    if (currentIndex < activeStages.length - 1) {
      return activeStages[currentIndex + 1];
    }
    return currentStage;
  };

  // Get previous stage for feedback display
  const getPreviousStage = (currentStage: string): string => {
    const currentIndex = activeStages.indexOf(currentStage);
    if (currentIndex > 0) {
      return activeStages[currentIndex - 1];
    }
    return currentStage; // fallback: show current if no previous
  };

  // ==================== STAGE JUMPING SYSTEM ====================

  // Get available forward stages (can skip multiple at once)
  const getAvailableForwardStages = (candidate: PipelineCandidate): string[] => {
    const currentIndex = activeStages.indexOf(candidate.stage);

    // Stages visited so far (from stageHistory)
    const visitedStages = new Set(
      (candidate.stageHistory || []).map((e: any) => e.toStage || e.stage).filter(Boolean)
    );
    // Also mark current stage as visited
    visitedStages.add(candidate.stage);

    const availableStages: string[] = [];

    // Include skipped stages (before current index, not yet visited)
    for (let i = 1; i < currentIndex; i++) {
      const stage = activeStages[i];
      if (!visitedStages.has(stage)) {
        availableStages.push(stage);
      }
    }

    // Include all stages after current
    for (let i = currentIndex + 1; i < activeStages.length; i++) {
      availableStages.push(activeStages[i]);
    }

    return availableStages;
  };

  // Get available backward stages (any previously visited stage)
  const getAvailableBackwardStages = (candidate: PipelineCandidate): string[] => {
    const availableStages: string[] = [];

    // Get all stages before current
    const currentIndex = activeStages.indexOf(candidate.stage);
    for (let i = 0; i < currentIndex; i++) {
      availableStages.push(activeStages[i]);
    }

    return availableStages;
  };

  // Get skip status for a stage - determines if it's "Skipped" or "Skipped (Later Completed)"
  const getStageSkipStatus = (candidate: PipelineCandidate, stage: string):
    'not_skipped' | 'skipped' | 'skipped_later_completed' => {

    if (!candidate.stageHistory || candidate.stageHistory.length === 0) {
      return 'not_skipped';
    }

    const stageHistory = candidate.stageHistory;
    const stageIndex = activeStages.indexOf(stage);
    const currentIndex = activeStages.indexOf(candidate.stage);

    // Only check stages before current
    if (stageIndex >= currentIndex) {
      return 'not_skipped';
    }

    // Check if stage was visited
    const wasVisited = stageHistory.some(h => h.toStage === stage);

    if (!wasVisited) {
      // Stage was skipped - now check if it was later completed
      // Look for any history entry that went back to this stage after skipping it
      let wasSkippedInitially = false;
      let wasLaterCompleted = false;

      for (let i = 0; i < stageHistory.length; i++) {
        const entry = stageHistory[i];
        const entryStageIndex = activeStages.indexOf(entry.toStage);

        // If we jumped past this stage, it was skipped
        if (entryStageIndex > stageIndex && !wasVisited) {
          wasSkippedInitially = true;
        }

        // If we later came back to this stage
        if (entry.toStage === stage && wasSkippedInitially) {
          wasLaterCompleted = true;
          break;
        }
      }

      if (wasLaterCompleted) {
        return 'skipped_later_completed';
      } else if (wasSkippedInitially) {
        return 'skipped';
      }
    }

    return 'not_skipped';
  };

  // Handle opening stage jump modal
  const handleStageJump = async (candidate: PipelineCandidate, direction: 'forward' | 'backward', targetStage?: InterviewStage) => {

    const resolvedTarget = targetStage || null;

    // Interviewer/HR stage restriction: can only move candidates from their assigned stage
    if ((isInterviewerRole || isHRRole) && assignedStages !== null) {
      if (!assignedStages.includes(candidate.stage)) {
        alert(`You are only assigned to move candidates from: ${assignedStages.length > 0 ? assignedStages.join(', ') : 'no stages'}. This candidate is currently in "${candidate.stage}".`);
        return;
      }
    }

    // Sales: fully blocked from moving
    if (isSalesRole) return;

    // Enhanced access control check
    const accessCheck = await canMoveCandidate(candidate);
    if (!accessCheck.canMove) {
      setWarningModal({ 
        show: true, 
        type: 'generic', 
        message: accessCheck.reason || 'You do not have permission to move this candidate.', 
        candidateName: candidate.name 
      });
      return;
    }

    // Block forward move from HM Review without an Approve decision
    if (direction === 'forward' && candidate.stage === InterviewStage.HM_REVIEW) {
      if (!canMoveToNextStage(candidate)) {
        setWarningModal({ show: true, type: 'hm', message: 'This candidate requires HM approval before moving to the next stage. Please submit a review first.', candidateName: candidate.name });
        return;
      }
    }

    // Compute assignees for the target stage (shown inline in StageJumpModal)
    const assignees = resolvedTarget ? getStageAssignees(resolvedTarget) : [];
    setStageAssignees(assignees);
    setSelectedAssigneeIds([]);
    setJumpAssignmentScore('');    setSelectedCandidatesForJump([candidate]);
    setJumpDirection(direction);
    setTargetJumpStage(targetStage || null);
    setJumpFeedback('');
    setShowStageJumpModal(true);
  };

  // Execute stage jump with validation
  const executeStageJump = async () => {
    if (selectedCandidatesForJump.length === 0 || !targetJumpStage) {
      alert('Please select a target stage.');
      return;
    }

    const feedbackToUse = jumpFeedback.trim() || `Moved to ${targetJumpStage} by admin`;

    try {
      const effectiveUser = currentUser || { id: 'admin', name: 'Admin', role: 'superadmin', email: 'admin@fluidjobs.ai' };

      // Check if moving from Applied stage - require recruiter assignment
      // Use the LATEST candidate state from the candidates array, not the stale selectedCandidatesForJump
      const candidatesFromApplied = selectedCandidatesForJump.filter(c => c.stage === InterviewStage.APPLIED);
      if (candidatesFromApplied.length > 0) {
        const candidatesWithoutRecruiter = candidatesFromApplied.filter(c => {
          // Get the LATEST candidate state from the candidates array
          const latestCandidate = candidates.find(candidate => candidate.id === c.id);
          const recruiterInfo = getRecruiterDisplay(latestCandidate || c);
          return !recruiterInfo.hasRecruiter;
        });
        
        if (candidatesWithoutRecruiter.length > 0) {
          alert(`Cannot move ${candidatesWithoutRecruiter.length} candidate(s) from Applied stage without assigning a recruiter first. Please assign a recruiter to all selected candidates before moving.`);
          return;
        }
      }

      // Validate the transition (We validate the first candidate as rep for bulk for now)
      const validationResult = ValidationService.validateStageTransition(
        selectedCandidatesForJump[0],
        targetJumpStage,
        toValidationUser(effectiveUser)
      );

      if (!validationResult.valid) {
        alert(`Cannot move to ${targetJumpStage}: ${validationResult.reason || 'Validation failed'}`);
        return;
      }

      // Rejection Cooldown Check
      if (targetJumpStage === InterviewStage.APPLIED) {
        const triggeredCooldown = selectedCandidatesForJump.find(c => checkRejectionCooldown(c));
        if (triggeredCooldown) {
          setCooldownCandidate(triggeredCooldown);
          setShowCooldownModal(true);
          return;
        }
      }

      const finalReason = feedbackToUse;

      // Resolve assignment score and assignee names for storage
      const isAssignmentScoreMove = selectedCandidatesForJump[0]?.stage === 'Assignment';
      const scoreToStore = isAssignmentScoreMove && jumpAssignmentScore.trim()
        ? Number(jumpAssignmentScore)
        : undefined;
      
      // Build assignees array with both ID and name
      const assigneesWithIds = selectedAssigneeIds.length > 0
        ? selectedAssigneeIds
            .map(id => {
              const assignee = stageAssignees.find(a => a.id === id);
              return assignee ? { id: Number(assignee.id), name: assignee.name } : null;
            })
            .filter((a): a is { id: number; name: string } => a !== null)
        : undefined;

      // Use direct pipeline-stages update (bypasses complex validation chain)
      const results = await Promise.all(
        selectedCandidatesForJump.map(c =>
          CandidateService.updateJobCandidateStage(jobId || c.jobId || '', c.id, targetJumpStage, finalReason, scoreToStore, assigneesWithIds)
        )
      );

      // Check for permission errors â€“ if any 403, show the error message
      const permissionError = results.find(r => !r.success && r.error);
      if (permissionError) {
        alert(permissionError.error);
        return;
      }

      const successfulIds = selectedCandidatesForJump
        .filter((_, i) => results[i].success)
        .map(c => c.id);

      if (successfulIds.length > 0) {
        setCandidates(prev => prev.map(c =>
          successfulIds.includes(c.id) ? {
            ...c,
            stage: targetJumpStage,
            // Append to local stageHistory for immediate card update
            stageHistory: [
              ...(c.stageHistory || []),
              {
                id: `move_${Date.now()}`,
                candidateId: c.id,
                fromStage: c.stage,
                toStage: targetJumpStage,
                timestamp: new Date(),
                userId: String(currentUser?.id || ''),
                userName: currentUser?.name || 'Admin',
                reason: finalReason,
                ...(scoreToStore !== undefined && { assignmentScore: scoreToStore }),
                ...(assigneesWithIds && { assignees: assigneesWithIds.map(a => a.name) }),
              } as any,
            ],
          } : c
        ));

        const newSelection = new Set(selectedCandidates);
        successfulIds.forEach(id => newSelection.delete(id));
        setSelectedCandidates(newSelection);

        setShowStageJumpModal(false);
        setSelectedCandidatesForJump([]);
        setTargetJumpStage(null);
        setJumpFeedback('');
      } else {
        alert('Failed to update one or more candidates.');
      }
    } catch (error) {
      console.error('Stage jump error:', error);
      alert('An error occurred while moving candidates.');
    }
  };

  // ==================== END STAGE JUMPING SYSTEM ====================

  // Modal handlers


  const handleBulkMove = () => {
    const selectedCandidatesList = candidates.filter(c => selectedCandidates.has(c.id));
    if (selectedCandidatesList.length === 0) return;
    setSelectedCandidatesForJump(selectedCandidatesList);
    setJumpDirection('forward');
    setTargetJumpStage(null);
    setJumpFeedback('');
    setShowStageJumpModal(true);
  };

  // Handle bulk recruiter assignment
  const handleBulkAssignRecruiter = () => {
    const selectedCandidatesList = candidates.filter(c => selectedCandidates.has(c.id));
    if (selectedCandidatesList.length === 0) return;
    
    // Open a special bulk assign modal
    setShowBulkAssignRecruiterModal(true);
  };

  // Get bulk action button text and check if action is allowed
  const getBulkActionInfo = (): { text: string; disabled: boolean; reason?: string } => {
    if (selectedCandidates.size === 0) return { text: 'Move to Next Stage', disabled: true };

    const selectedCandidatesList = candidates.filter(c => selectedCandidates.has(c.id));
    if (selectedCandidatesList.length === 0) return { text: 'Move to Next Stage', disabled: true };

    // Block bulk move if any candidate has no recruiter assigned
    const unassignedApplied = selectedCandidatesList.filter(
      c => getAssignedRecruiters(c).length === 0
    );
    if (unassignedApplied.length > 0) {
      return {
        text: 'Move to Next Stage',
        disabled: true,
        reason: `${unassignedApplied.length} candidate(s) need a recruiter assigned first`
      };
    }

    // Check if any selected candidates cannot move to next stage
    const blockedCandidates = selectedCandidatesList.filter(c => !canMoveToNextStage(c));
    if (blockedCandidates.length > 0) {
      const hmReviewBlocked = blockedCandidates.filter(c => c.stage === 'HM Review');
      if (hmReviewBlocked.length > 0) {
        return {
          text: 'Move to Next Stage',
          disabled: true,
          reason: `${hmReviewBlocked.length} candidate(s) need HM approval first`
        };
      }
    }

    const firstCandidate = selectedCandidatesList[0];
    const nextStage = getNextStage(firstCandidate.stage);
    return { text: `Move to ${nextStage}`, disabled: false };
  };

  // Filter candidates - exclude terminal outcomes from active pipeline
  const activeCandidates = candidates.filter(candidate =>
    !TERMINAL_OUTCOMES.includes(candidate.stage) && candidate.status !== 'Rejected'
  );

  // Performance optimization: Use memoized filtering and audit computations
  const {
    filteredCandidates,
    auditStatusMap,
    healthMetrics,
    cleanupCache
  } = usePipelineOptimizations(
    candidates,
    debouncedSearchQuery,
    stageFilter,
    auditFilters,
    agingFilter,
    activeStages,
    getStageFeedback,
    checkFeedbackViolations
  );

  // Cleanup cache periodically
  useEffect(() => {
    const interval = setInterval(cleanupCache, 10000); // Every 10 seconds
    return () => clearInterval(interval);
  }, [cleanupCache]);

  // Helper function to toggle audit filter (multi-select)
  const toggleAuditFilter = (filter: string) => {
    const newFilters = new Set(auditFilters);
    if (newFilters.has(filter)) {
      newFilters.delete(filter);
    } else {
      newFilters.add(filter);
    }
    setAuditFilters(newFilters);
  };

  // HM Review handlers
  const handleHMReview = (candidate: PipelineCandidate) => {
    if (isActionsDisabled) return; // Sales, HR, Interviewer cannot perform HM Review
    setSelectedCandidateForHMReview(candidate);
    setHmDecision('Approve');
    setHmFeedback('');
    setShowHMReviewModal(true);
  };

  const handleViewHMFeedback = (candidate: PipelineCandidate) => {
    setSelectedCandidateForFeedback(candidate);
    setShowHMFeedbackModal(true);
  };

  const handleHMReviewSubmit = async (decision: 'Approve' | 'Reject' | 'On Hold', feedback: string) => {
    if (!selectedCandidateForHMReview) return;
    const candidate = selectedCandidateForHMReview;
    const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';
    const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token');
    const reviewerName = currentUser?.name || currentUser?.full_name || 'Hiring Manager';

    setIsHMSubmitting(true);
    try {
      // 1. Persist HM decision to backend (stored in stage_history as hm_decision entry)
      await fetch(`${BACKEND_URL}/api/pipeline-stages/hm-decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          jobId: candidate.jobId || jobId,
          candidateId: candidate.id,
          decision,
          notes: feedback,
          reviewedBy: reviewerName,
        }),
      });

      // 2. If Reject ï¿½ also move stage to Rejected via the normal update endpoint
      if (decision === 'Reject') {
        await fetch(`${BACKEND_URL}/api/pipeline-stages/update`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            jobId: candidate.jobId || jobId,
            candidateId: candidate.id,
            newStage: InterviewStage.REJECTED,
            reason: feedback || 'Rejected by Hiring Manager',
            updatedBy: reviewerName,
          }),
        });
      }

      // 3. Update local state
      setCandidates(prev => prev.map(c =>
        c.id === candidate.id ? {
          ...c,
          hmReview: {
            reviewStatus: 'Reviewed',
            hmDecision: decision,
            hmFeedback: feedback,
            reviewedBy: reviewerName,
            reviewedOn: new Date().toLocaleString(),
          },
          stage: decision === 'Reject' ? InterviewStage.REJECTED : c.stage,
          status: decision === 'On Hold' ? CandidateStatus.ON_HOLD : c.status,
          lastUpdateDate: new Date().toISOString().split('T')[0],
          // Append hm_decision entry to local stageHistory so canMoveToNextStage reads it
          stageHistory: [
            ...(c.stageHistory || []),
            {
              id: `hm_${Date.now()}`,
              candidateId: c.id,
              fromStage: 'HM Review',
              toStage: 'HM Review',
              timestamp: new Date(),
              userId: String(currentUser?.id || ''),
              userName: reviewerName,
              reason: feedback,
              hmDecision: decision,
              type: 'hm_decision',
            } as any,
          ],
        } : c
      ));
    } catch (err) {
      console.error('[HMReview] Failed to persist decision:', err);
    } finally {
      setIsHMSubmitting(false);
      setShowHMReviewModal(false);
      setSelectedCandidateForHMReview(null);
      setHmDecision('Approve');
      setHmFeedback('');
    }
  };

  const getHMReviewStatusBadge = (candidate: PipelineCandidate) => {
    if (candidate.stage !== 'HM Review') return null;

    const review = candidate.hmReview;
    if (!review || review.reviewStatus === 'Pending Review') {
      return (
        <span className="px-2 py-1 bg-yellow-50 text-yellow-700 border border-yellow-200 text-xs font-medium rounded-full inline-flex items-center gap-1">
          <Clock className="w-3.5 h-3.5 text-yellow-500" />
          Pending HM Review
        </span>
      );
    }

    switch (review.hmDecision) {
      case 'Approve':
        return (
          <span className="px-2 py-1 bg-green-50 text-green-700 border border-green-200 text-xs font-medium rounded-full inline-flex items-center gap-1">
            <CheckSquare className="w-3.5 h-3.5 text-emerald-500" />
            HM Approved
          </span>
        );
      case 'Reject':
        return (
          <span className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 text-xs font-medium rounded-full inline-flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 text-red-500" />
            HM Rejected
          </span>
        );
      case 'On Hold':
        return (
          <span className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 text-xs font-medium rounded-full inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-blue-500" />
            HM On Hold
          </span>
        );
      default:
        return (
          <span className="px-2 py-1 bg-gray-50 text-gray-700 border border-gray-200 text-xs font-medium rounded-full inline-flex items-center gap-1">
            <CheckSquare className="w-3.5 h-3.5 text-emerald-500" />
            HM Reviewed
          </span>
        );
    }
  };

  const getHMReviewActionButton = (candidate: PipelineCandidate) => {
    if (candidate.stage !== 'HM Review') return null;
    
    // HR can perform HM Review if assigned to HM Review stage
    // Interviewer and Sales cannot perform HM Review
    const canPerformHMReview = !isSalesRole && !isInterviewerRole && 
      (!isHRRole || (assignedStages && assignedStages.includes('HM Review')));
    
    if (!canPerformHMReview) return null;

    const review = candidate.hmReview;
    const isPending = !review || review.reviewStatus === 'Pending Review';

    return (
      <button
        onClick={() => isPending ? handleHMReview(candidate) : setSelectedCandidateForHMReview(candidate)}
        className="w-full mt-3 pt-3 border-t border-gray-100 flex items-center justify-center gap-1 text-blue-600 hover:text-blue-700 text-xs font-medium transition-colors"
      >
        {isPending ? (
          <>
            <FileText className="w-3 h-3" />
            Review Candidate
          </>
        ) : (
          <>
            <MessageSquare className="w-3 h-3" />
            View HM Feedback
          </>
        )}
      </button>
    );
  };

  // Check if candidate can move to next stage using production validation
  const canMoveToNextStage = (candidate: PipelineCandidate): boolean => {
    // HM Review gate: candidate cannot leave HM Review without an Approve decision
    if (candidate.stage === InterviewStage.HM_REVIEW) {
      // Check local hmReview field first (set after modal submit)
      if (candidate.hmReview?.hmDecision === 'Approve') return true;
      // Also check stageHistory for a persisted hm_decision entry
      const hmEntry = (candidate.stageHistory || []).find(
        (e: any) => e.type === 'hm_decision' && e.hmDecision === 'Approve'
      );
      return !!hmEntry;
    }

    const user = { id: 'current-user', name: 'Current User', role: 'admin' } as any;
    const targetStage = getNextStage(candidate.stage);
    const validationResult = ValidationService.validateStageTransition(candidate, targetStage, user);
    return validationResult.valid;
  };

  // Stage action handlers
  const handleStageAction = (stage: string, action: string) => {
    switch (action) {
      case 'export':
        alert(`Export ${stage} candidates to CSV`);
        break;
      default:
        break;
    }
    setOpenStageMenu(null);
  };

  return (
    <div className={`${viewMode === 'board' ? 'h-[calc(100vh-140px)]' : 'min-h-0'} flex flex-col gap-6 animate-in fade-in duration-500 ${isFullyReadOnly ? 'pipeline-readonly' : ''}`}>
      {/* View Only Banner for Sales */}
      {isFullyReadOnly && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg px-4 py-3 flex items-center gap-2 mx-6 mt-6">
          <AlertCircle className="w-5 h-5 text-yellow-600" />
          <span className="text-sm text-yellow-800 font-medium">View Only Mode - You cannot move candidates or edit pipeline</span>
        </div>
      )}
      {/* Partial read-only banner for HR/Interviewer with assigned stages */}
      {!isFullyReadOnly && isActionsDisabled && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 flex items-center gap-2 mx-6 mt-6">
          <AlertCircle className="w-5 h-5 text-blue-500" />
          <span className="text-sm text-blue-800 font-medium">
            {assignedStages && assignedStages.length > 0
              ? `You can only move candidates from your assigned stage${assignedStages.length > 1 ? 's' : ''}: ${assignedStages.join(', ')}`
              : 'You are not assigned to any stage on this job. Pipeline is view-only.'}
          </span>
        </div>
      )}
      
      <style>{`
        .pipeline-readonly input[type="checkbox"] {
          display: none;
        }
        .pipeline-readonly {
          pointer-events: auto;
        }
        .pipeline-readonly .draggable-card {
          cursor: default !important;
        }
      `}</style>

      {/* Bulk Action Bar - Hidden for HR and Interviewer */}
      {selectedCandidates.size > 0 && !isFullyReadOnly && !isHRRole && !isInterviewerRole && (
        <div className="sticky top-0 z-10 bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 flex items-center justify-between animate-in slide-in-from-top duration-200 mx-6">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-blue-900">
              {selectedCandidates.size} candidate{selectedCandidates.size > 1 ? 's' : ''} selected
            </span>
            {getBulkActionInfo().reason && (
              <span className="text-xs text-amber-700 bg-amber-100 px-2 py-1 rounded-full">
                {getBulkActionInfo().reason}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {!isFullyReadOnly && (
              <>
                <button
                  onClick={handleBulkAssignRecruiter}
                  className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition-all flex items-center gap-2"
                  title={(() => {
                    const selectedList = candidates.filter(c => selectedCandidates.has(c.id));
                    const allHaveRecruiters = selectedList.every(c => getRecruiterDisplay(c).hasRecruiter);
                    return allHaveRecruiters ? "Edit recruiter for selected candidates" : "Assign recruiter to selected candidates";
                  })()}
                >
                  <LucideUser className="w-4 h-4" />
                  {(() => {
                    const selectedList = candidates.filter(c => selectedCandidates.has(c.id));
                    const allHaveRecruiters = selectedList.every(c => getRecruiterDisplay(c).hasRecruiter);
                    return allHaveRecruiters ? "Edit Recruiter" : "Assign Recruiter";
                  })()}
                </button>
                <button
                  onClick={handleBulkMove}
                  disabled={getBulkActionInfo().disabled}
                  className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  title={getBulkActionInfo().reason}
                >
                  {getBulkActionInfo().text}
                </button>
                <button
                  onClick={clearSelection}
                  className="px-4 py-2 bg-white text-gray-700 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-50 transition-all"
                >
                  Clear Selection
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {viewMode === 'board' ? (
        /* Board View - Modern Redesign with Subtle Borders & Dot Pattern */
        <div className="flex-1 overflow-x-auto overflow-y-hidden relative bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:16px_16px] scrollbar-thin px-6">
          {/* Subtle edge gradient for scroll indication */}
          <div className="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-white/80 to-transparent pointer-events-none z-10"></div>

          <div className="flex gap-6 pb-4 select-none h-full min-h-[600px] min-w-max">
            {activeStages.map(stage => {
              // Terminal stages use full candidates list (not filtered); active stages use activeCandidates
              const isTerminal = TERMINAL_OUTCOMES.includes(stage);
              const columnCandidates = isTerminal
                ? candidates.filter(c => c.stage === stage)
                : activeCandidates.filter(c => c.stage === stage);
              const stageSelectedCount = columnCandidates.filter(c => selectedCandidates.has(c.id)).length;
              const isStageFullySelected = columnCandidates.length > 0 && stageSelectedCount === columnCandidates.length;

              return (
                <div
                  key={stage}
                  className={`flex-shrink-0 w-80 flex flex-col max-h-full rounded-lg p-1 ${stage !== 'On Hold' ? 'border-r border-[#F3F4F6]' : ''
                    }`}
                >

                  {/* Standardized Stage Header - Clean Modern Design */}
                  <div className="sticky top-0 bg-white/95 backdrop-blur-sm z-20 px-3 py-3 border-b border-gray-100 mb-2">
                    {/* Top Row: Title + Count Pill */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="text-gray-400">
                          {getStageIcon(stage)}
                        </div>
                        <h3 className="text-xs font-poppins font-semibold text-gray-900 uppercase tracking-wider">{stageDisplayName(stage)}</h3>
                        <span className="inline-flex items-center justify-center bg-gray-100 text-gray-600 text-[10px] font-medium px-1.5 py-0.5 rounded-full">
                          {columnCandidates.length}
                        </span>
                      </div>

                      {/* Actions (Checkbox + Menu) */}
                      <div className="flex items-center gap-1">
                        {!isFullyReadOnly && (
                          <label className="flex items-center justify-center w-6 h-6 rounded hover:bg-gray-100 cursor-pointer transition-colors duration-200 group" title="Select all in column">
                            <input
                              type="checkbox"
                              checked={isStageFullySelected}
                              onChange={(e) => handleStageSelectAll(stage, e.target.checked)}
                              className="w-3.5 h-3.5 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                            />
                          </label>
                        )}
                        <button
                          onClick={() => setOpenStageMenu(openStageMenu === stage ? null : stage)}
                          className="w-6 h-6 flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded transition-colors duration-200"
                          title="Stage actions"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </div>
                    </div>



                    {openStageMenu === stage && (
                      <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-lg border border-gray-200 shadow-lg z-50 overflow-hidden">
                        <div className="p-2">
                          <div className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-100 mb-1">
                            {stage} Actions
                          </div>

                          {columnCandidates.length === 0 ? (
                            <div className="px-3 py-8 text-center">
                              <div className="flex justify-center mb-2">
                                <FileText className="w-8 h-8 text-gray-300" />
                              </div>
                              <p className="text-xs text-gray-400 font-medium">No candidates in this stage</p>
                            </div>
                          ) : (
                            <button
                              onClick={() => handleStageAction(stage, 'export')}
                              className="w-full text-left px-3 py-2.5 text-sm rounded-lg transition-colors duration-[120ms] flex items-center gap-3 text-gray-700 hover:bg-gray-50"
                            >
                              <Download className="w-4 h-4" />
                              <span className="font-medium">Export Candidates</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Rejection Cooldown Modal */}
                  {showCooldownModal && cooldownCandidate && (
                    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
                      <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200 border-l-4 border-red-500">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                              <AlertCircle className="w-6 h-6 text-red-600" />
                            </div>
                            <h3 className="text-lg font-bold text-gray-900">Re-application Policy</h3>
                          </div>

                          <div className="bg-red-50 border border-red-100 rounded-lg p-4 mb-4">
                            <p className="text-sm text-red-800 font-medium">Cooldown Period Active</p>
                            <p className="text-sm text-red-700 mt-1">
                              Candidate <strong>{cooldownCandidate.name}</strong> was rejected {daysSinceRejection} days ago.
                            </p>
                          </div>

                          <p className="text-gray-600 text-sm mb-6 leading-relaxed">
                            Policy requires a minimum <strong>6-month (180 days)</strong> cooldown period before a rejected candidate can re-apply.
                            <br /><br />
                            Please advise the candidate to apply again after the cooldown period expires.
                          </p>

                          <div className="flex justify-end">
                            <button
                              onClick={() => setShowCooldownModal(false)}
                              className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg font-medium transition-colors"
                            >
                              Close & Dismiss
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Cards Container - Clean */}
                  <div className="flex-1 overflow-y-auto space-y-3 px-4 pt-4 pb-2">
                    {columnCandidates.length === 0 ? (
                      <div className="h-32 flex flex-col items-center justify-center text-gray-300 gap-2 opacity-50">
                        <Users className="w-5 h-5 opacity-30" />
                        <div className="text-center px-4">
                          <p className="text-xs font-medium text-gray-500">No candidates yet</p>
                          <p className="text-[10px] text-gray-400 mt-1">
                            {stage === 'Applied' && 'Candidates will appear here when they apply'}
                            {stage === 'Screening' && 'Candidates scheduled for initial screening'}
                            {stage === 'CV Shortlist' && 'Move candidates here after initial screening'}
                            {stage === 'HM Review' && 'Candidates await manager review'}
                            {stage === 'Assignment' && 'Candidates with assigned tasks'}
                            {stage === 'Assignment Result' && 'Evaluated assignments appear here'}
                            {stage === 'L1 Technical' && 'Scheduled for first technical round'}
                            {stage === 'L2 Technical' && 'Advanced technical candidates'}
                            {stage === 'L3 Technical' && 'System design candidates'}
                            {stage === 'L4 Technical' && 'Final technical round candidates'}
                            {stage === 'HR Round' && 'Candidates for HR evaluation'}
                            {stage === 'Management Round' && 'Executive review candidates'}
                            {stage === 'Selected' && 'Candidates with offers extended'}
                            {stage === 'Joined' && 'Successfully onboarded employees'}
                            {stage === 'Rejected' && 'Candidates not selected'}
                            {stage === 'Dropped' && 'Candidates who withdrew'}
                            {stage === 'No Show' && 'Candidates who missed interviews'}
                            {stage === 'On Hold' && 'Candidates on hold'}
                          </p>
                        </div>
                      </div>
                    ) : (
                      columnCandidates.map(candidate => {
                        // Stage-specific card rendering
                        if (stage === 'Applied') {
                          return (
                            <div
                              key={candidate.id}
                              className={`bg-white p-5 rounded-xl border transition-all duration-200 cursor-pointer relative ${selectedCandidates.has(candidate.id) ? 'border-l-[3px] border-l-amber-400 bg-amber-50/10 border-y-transparent border-r-transparent' : 'border-gray-100 hover:border-gray-200 hover:shadow-md hover:-translate-y-0.5'}`}
                            >
                              {/* Top row: checkbox + candidate name + skip badge + action buttons */}
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-start gap-3 flex-1">
                                  {canSelectCandidates && <input
                                    type="checkbox"
                                    checked={selectedCandidates.has(candidate.id)}
                                    onChange={(e) => handleCandidateSelect(candidate.id, e.target.checked)}
                                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
                                  />}
                                  <div className="flex-1">
                                    <button
                                      onClick={() => onViewProfile(candidate.id)}
                                      className="text-left group w-full"
                                    >
                                      <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                        {candidate.name}
                                      </h4>
                                    </button>
                                    <div className="mt-1">
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <CandidateCardActions
                                    candidate={candidate}
                                    onViewFeedback={async (candidate, stage) => {
                                      // stageHistory is loaded from DB via /by-job endpoint
                                      const history = (candidate as any).stageHistory || [];
                                      setSelectedFeedbackCandidate({ ...candidate, stageHistory: history });
                                      setSelectedFeedbackStage(getPreviousStage(stage));
                                      setShowFeedbackReviewModal(true);
                                    }}
                                    onStatusAction={handleStatusAction}
                                    onMoveStage={(c) => handleStageJump(c, 'forward')}
                                    onScheduleInterview={handleScheduleInterview}
                                    isReadOnly={isFullyReadOnly}
                                    isStatusLocked={(isHRRole || isInterviewerRole) && assignedStages !== null && !assignedStages.includes(candidate.stage)}
                                  />
                                </div>
                              </div>

                              {/* Applied date + aging badge inline */}
                              <div className="flex items-center justify-between mb-3">
                                <p className="text-[11px] text-gray-500">Applied: {new Date(candidate.appliedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                                <div className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${candidate.aging <= 3 ? 'bg-gray-50 text-gray-600 border-gray-200' :
                                  candidate.aging <= 7 ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                                    candidate.aging <= 14 ? 'bg-orange-50 text-orange-700 border-orange-200' :
                                      'bg-red-50 text-red-700 border-red-200'
                                  }`}>
                                  {candidate.aging}d
                                </div>
                              </div>

                              {/* Status badge */}
                              <div className="mb-3">
                                <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${candidate.status === 'Active' ? 'bg-green-50 text-green-700 border border-green-200' :
                                  candidate.status === 'On Hold' ? 'bg-yellow-50 text-yellow-700 border border-yellow-200' :
                                    'bg-gray-50 text-gray-700 border border-gray-200'
                                  }`}>
                                  {candidate.status}
                                </span>
                              </div>

                              {/* Recruiter Assignment Tag â€” clickable, shows assigned recruiter(s) or amber prompt */}
                              {(() => {
                                const recruiterInfo = getRecruiterDisplay(candidate);
                                // Only Admin, SuperAdmin, and Recruiter can assign recruiters
                                const canAssignRecruiter = ['admin', 'superadmin', 'recruiter'].includes(currentUserData.role?.toLowerCase() || '');
                                return (
                                  <div className="mb-3">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (!canAssignRecruiter) return; // Sales, HR, Interviewer: view only
                                        setAssignModalCandidate(candidate);
                                        setAssignDropdownRecruiterId('');
                                        setShowAssignModal(true);
                                      }}
                                      className={`w-full text-left ${!canAssignRecruiter ? 'cursor-default' : ''}`}
                                      title={!canAssignRecruiter ? 'View only' : 'Click to assign / change recruiter'}
                                    >
                                      {!recruiterInfo.hasRecruiter ? (
                                        <div className="flex items-center gap-2 text-xs px-2 py-1.5 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100 transition-colors">
                                          <AlertCircle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
                                          <span className="text-amber-700 font-medium">No Recruiter Assigned</span>
                                          {!isSalesRole && <span className="ml-auto text-amber-500 text-[10px]">Click to assign</span>}
                                        </div>
                                      ) : (
                                        <div className="space-y-1.5">
                                          <div className="flex items-center gap-2 text-xs px-2 py-1.5 rounded-lg bg-green-50 border border-green-200 hover:bg-green-100 transition-colors">
                                            <div className="w-4 h-4 rounded-full bg-green-200 flex items-center justify-center ring-1 ring-white text-[9px] font-bold text-green-700 flex-shrink-0">
                                              {recruiterInfo.recruiterName.charAt(0).toUpperCase()}
                                            </div>
                                            <span className="text-gray-500 flex-shrink-0">Recruiter:</span>
                                            <span className="font-medium text-green-700 truncate">
                                              {recruiterInfo.recruiterName.split(' ')[0]}
                                            </span>
                                            <span className="ml-auto text-gray-400 text-[10px] flex-shrink-0">Edit</span>
                                          </div>
                                          {recruiterInfo.badgeText && (
                                            <div className="flex justify-end">
                                              <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${recruiterInfo.badgeColor}`}>
                                                {recruiterInfo.badgeText}
                                              </span>
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </button>
                                  </div>
                                );
                              })()}


                              {/* Team owner for this stage — check stageHistory first, then stageAssignedUsers from backend, then job-level teamAssignments */}
                              {(() => {
                                // 1. Check stageHistory for assignees set during stage move
                                const stageEntry = [...(candidate.stageHistory || [])].reverse().find((e: any) => e.toStage === stage) as any;
                                const historyAssignees: string[] = stageEntry?.assignees ?? [];
                                if (historyAssignees.length > 0) {
                                  return (
                                    <div className="mb-3">
                                      <div className="flex items-center gap-2 text-xs">
                                        <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                          <LucideUser className="w-2 h-2 text-indigo-600" />
                                        </div>
                                        <span className="text-gray-500">Assigned:</span>
                                        <span className="font-medium text-indigo-700">{historyAssignees.join(', ')}</span>
                                      </div>
                                    </div>
                                  );
                                }
                                // 2. Check stageAssignedUsers from backend (assigned separately from stage move)
                                const stageUsers: any[] = (candidate as any).stageAssignedUsers || [];
                                if (stageUsers.length > 0) {
                                  const names = stageUsers.map((u: any) => u.userName || u.name).filter(Boolean).join(', ');
                                  if (names) return (
                                    <div className="mb-3">
                                      <div className="flex items-center gap-2 text-xs">
                                        <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                          <LucideUser className="w-2 h-2 text-indigo-600" />
                                        </div>
                                        <span className="text-gray-500">Assigned:</span>
                                        <span className="font-medium text-indigo-700">{names}</span>
                                      </div>
                                    </div>
                                  );
                                }
                                // 3. Fall back to job-level teamAssignments
                                const owner = getStageOwner(stage, candidate);
                                return owner ? (
                                  <div className="mb-3">
                                    <div className="flex items-center gap-2 text-xs">
                                      <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                        <LucideUser className="w-2 h-2 text-indigo-600" />
                                      </div>
                                      <span className="text-gray-500">{owner.label}:</span>
                                      <span className="font-medium text-indigo-700">{owner.name}</span>
                                      {owner.role && <span className="text-gray-400">({owner.role})</span>}
                                    </div>
                                  </div>
                                ) : null;
                              })()}



                              {/* Subtle divider + Check status action */}

                            </div>
                          );
                        }

                        if (stage === 'CV Shortlist') {
                          // Read real data from stageHistory
                          const stageEntry = [...(candidate.stageHistory || [])].reverse().find((e: any) => e.toStage === stage) as any;
                          const stageAssigneeNames = stageEntry?.assignees ?? null;
                          
                          return (
                            <div
                              key={candidate.id}
                              className={`bg-white p-5 rounded-xl border transition-all duration-200 cursor-pointer relative ${selectedCandidates.has(candidate.id) ? 'border-l-[3px] border-l-amber-400 bg-amber-50/10 border-y-transparent border-r-transparent' : 'border-gray-100 hover:border-gray-200 hover:shadow-md hover:-translate-y-0.5'}`}
                            >
                              {/* Top row: checkbox + candidate name + skip badge + action buttons */}
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-start gap-3 flex-1">
                                  {canSelectCandidates && <input
                                    type="checkbox"
                                    checked={selectedCandidates.has(candidate.id)}
                                    onChange={(e) => handleCandidateSelect(candidate.id, e.target.checked)}
                                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
                                  />}
                                  <div className="flex-1">
                                    <button
                                      onClick={() => onViewProfile(candidate.id)}
                                      className="text-left group w-full"
                                    >
                                      <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                        {candidate.name}
                                      </h4>
                                    </button>
                                    <div className="mt-1">
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <CandidateCardActions
                                    candidate={candidate}
                                    onViewFeedback={async (candidate, stage) => {
                                      // stageHistory is loaded from DB via /by-job endpoint
                                      const history = (candidate as any).stageHistory || [];
                                      setSelectedFeedbackCandidate({ ...candidate, stageHistory: history });
                                      setSelectedFeedbackStage(getPreviousStage(stage));
                                      setShowFeedbackReviewModal(true);
                                    }}
                                    onStatusAction={handleStatusAction}
                                    onMoveStage={(c) => handleStageJump(c, 'forward')}
                                    onScheduleInterview={handleScheduleInterview}
                                    isReadOnly={isFullyReadOnly}
                                    isStatusLocked={(isHRRole || isInterviewerRole) && assignedStages !== null && !assignedStages.includes(candidate.stage)}
                                  />
                                </div>
                              </div>

                              {/* Applied date + aging badge inline (smaller) */}
                              <div className="flex items-center justify-between mb-3">
                                <p className="text-[11px] text-gray-500">Applied: {new Date(candidate.appliedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                                <div className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${candidate.aging <= 3 ? 'bg-gray-50 text-gray-600 border-gray-200' :
                                  candidate.aging <= 7 ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                                    candidate.aging <= 14 ? 'bg-orange-50 text-orange-700 border-orange-200' :
                                      'bg-red-50 text-red-700 border-red-200'
                                  }`}>
                                  {candidate.aging}d
                                </div>
                              </div>

                              {/* Primary Shortlisted badge + lighter Active badge */}
                              <div className="flex items-center gap-2 mb-3">
                                <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                  Shortlisted
                                </span>
                                <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-medium bg-gray-50 text-gray-500 border border-gray-100">
                                  Active
                                </span>
                              </div>

                              {/* Recruiter Assignment Tag - clickable on all stages */}
                              {renderRecruiterTag(candidate, true)}

                              {/* Stage Assignee from stageHistory */}
                              {stageAssigneeNames && stageAssigneeNames.length > 0 ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                    <LucideUser className="w-2 h-2 text-indigo-600" />
                                  </div>
                                  <span className="text-gray-600">Interviewer:</span>
                                  <span className="font-medium text-indigo-700">{stageAssigneeNames.join(', ')}</span>
                                </div>
                              ) : (() => { const owner = getStageOwner(stage, candidate); return owner ? (
                                <div className="mb-4">
                                  <div className="flex items-center gap-2 text-xs">
                                    <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                      <LucideUser className="w-2 h-2 text-indigo-600" />
                                    </div>
                                    <span className="text-gray-500 truncate">{owner.label}:</span>
                                    <span className="font-medium text-indigo-700 truncate">{owner.name}</span>
                                  </div>
                                </div>
                              ) : null; })()}

                              {/* Increased spacing + Check status action */}

                            </div>
                          );
                        }

                        if (stage === 'HM Review') {
                          // Read real data from stageHistory
                          const stageEntry = [...(candidate.stageHistory || [])].reverse().find((e: any) => e.toStage === stage) as any;
                          const stageAssigneeNames = stageEntry?.assignees ?? null;
                          
                          const review = candidate.hmReview;
                          const isPending = !review || review.reviewStatus === 'Pending Review';
                          const isReviewed = review?.reviewStatus === 'Reviewed';
                          const hasValidDecision = isReviewed && review?.hmDecision && ['Approve', 'Reject', 'On Hold'].includes(review.hmDecision);
                          const hasFeedback = review?.hmFeedback && review.hmFeedback.trim().length > 0;

                          return (
                            <div
                              key={candidate.id}
                              className={`group bg-white p-5 rounded-xl border transition-all duration-200 cursor-pointer relative ${selectedCandidates.has(candidate.id)
                                ? 'border-l-[3px] border-l-amber-400 bg-amber-50/10 border-y-transparent border-r-transparent'
                                : `border-gray-100 hover:-translate-y-0.5 ${isPending
                                  ? 'hover:border-yellow-300 hover:shadow-[0_4px_20px_-4px_rgba(250,204,21,0.3)]'
                                  : review?.hmDecision === 'Approve'
                                    ? 'hover:border-green-300 hover:shadow-[0_4px_20px_-4px_rgba(34,197,94,0.3)]'
                                    : review?.hmDecision === 'Reject'
                                      ? 'hover:border-red-300 hover:shadow-[0_4px_20px_-4px_rgba(239,68,68,0.3)]'
                                      : review?.hmDecision === 'On Hold'
                                        ? 'hover:border-blue-300 hover:shadow-[0_4px_20px_-4px_rgba(59,130,246,0.3)]'
                                        : 'hover:border-gray-200 hover:shadow-md'
                                }`
                                }`}
                            >
                              {/* Top row: checkbox + candidate name + skip badge + action buttons */}
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-start gap-3 flex-1">
                                  {canSelectCandidates && <input
                                    type="checkbox"
                                    checked={selectedCandidates.has(candidate.id)}
                                    onChange={(e) => handleCandidateSelect(candidate.id, e.target.checked)}
                                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
                                  />}
                                  <div className="flex-1">
                                    <button
                                      onClick={() => onViewProfile(candidate.id)}
                                      className="text-left group w-full"
                                    >
                                      <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                        {candidate.name}
                                      </h4>
                                    </button>
                                    <div className="mt-1">
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <CandidateCardActions
                                    candidate={candidate}
                                    onViewFeedback={async (candidate, stage) => {
                                      // stageHistory is loaded from DB via /by-job endpoint
                                      const history = (candidate as any).stageHistory || [];
                                      setSelectedFeedbackCandidate({ ...candidate, stageHistory: history });
                                      setSelectedFeedbackStage(getPreviousStage(stage));
                                      setShowFeedbackReviewModal(true);
                                    }}
                                    onStatusAction={handleStatusAction}
                                    onMoveStage={(c) => handleStageJump(c, 'forward')}
                                    onScheduleInterview={handleScheduleInterview}
                                    isReadOnly={isFullyReadOnly}
                                    isStatusLocked={(isHRRole || isInterviewerRole) && assignedStages !== null && !assignedStages.includes(candidate.stage)}
                                  />
                                </div>
                              </div>

                              {/* HM Review Status Badge - directly below candidate name */}
                              <div className="mb-3">
                                {isPending && (
                                  <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-yellow-50 text-yellow-700 border border-yellow-200">
                                    Pending Review
                                  </span>
                                )}
                                {hasValidDecision && review?.hmDecision === 'Approve' && (
                                  <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-200">
                                    Reviewed &mdash; Approved
                                  </span>
                                )}
                                {hasValidDecision && review?.hmDecision === 'Reject' && (
                                  <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
                                    Reviewed &mdash; Rejected
                                  </span>
                                )}
                                {hasValidDecision && review?.hmDecision === 'On Hold' && (
                                  <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-gray-50 text-gray-700 border border-gray-200">
                                    On Hold
                                  </span>
                                )}
                              </div>

                              {/* Applied date + aging badge inline (consistent format) */}
                              <div className="flex items-center justify-between mb-3">
                                <p className="text-[11px] text-gray-500">Applied: {new Date(candidate.appliedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                                <div className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${candidate.aging <= 3 ? 'bg-gray-50 text-gray-600 border-gray-200' :
                                  candidate.aging <= 7 ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                                    candidate.aging <= 14 ? 'bg-orange-50 text-orange-700 border-orange-200' :
                                      'bg-red-50 text-red-700 border-red-200'
                                  }`}>
                                  {candidate.aging}d
                                </div>
                              </div>

                              {/* Recruiter Assignment Tag - clickable on all stages */}
                              {renderRecruiterTag(candidate, true)}

                              {/* Stage Assignee from stageHistory */}
                              {stageAssigneeNames && stageAssigneeNames.length > 0 ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                    <LucideUser className="w-2 h-2 text-indigo-600" />
                                  </div>
                                  <span className="text-gray-600">Reviewer:</span>
                                  <span className="font-medium text-indigo-700">{stageAssigneeNames.join(', ')}</span>
                                </div>
                              ) : (() => { const owner = getStageOwner(stage, candidate); return owner ? (
                                <div className="mb-4">
                                  <div className="flex items-center gap-2 text-xs">
                                    <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                      <LucideUser className="w-2 h-2 text-indigo-600" />
                                    </div>
                                    <span className="text-gray-500 truncate">{owner.label}:</span>
                                    <span className="font-medium text-indigo-700 truncate">{owner.name}</span>
                                  </div>
                                </div>
                              ) : null; })()}

                              {/* Feedback Preview - ONLY for non-pending states with valid decision and feedback */}
                              {!isPending && hasValidDecision && hasFeedback && (
                                <div className="mb-4 p-3 bg-gray-50 rounded-lg border border-gray-100">
                                  <div className="text-[10px] font-medium text-gray-400 uppercase tracking-wider mb-2">Feedback</div>
                                  <div className="text-xs text-gray-700 truncate" title={review.hmFeedback}>
                                    {review.hmFeedback}
                                  </div>
                                </div>
                              )}

                              {/* Action area - show for pending OR for reviewed with feedback */}
                              {(isPending || (!isPending && hasValidDecision && hasFeedback)) && (
                                <div className="mt-4 pt-3 border-t border-gray-100">
                                  {isPending ? (
                                    <button
                                      onClick={() => handleHMReview(candidate)}
                                      className="flex items-center gap-2 text-blue-600 hover:text-blue-700 text-xs font-medium transition-colors"
                                    >
                                      <FileText className="w-3 h-3" />
                                      Review Candidate
                                    </button>
                                  ) : (
                                    <button
                                      onClick={() => handleViewHMFeedback(candidate)}
                                      className="flex items-center gap-2 text-gray-600 hover:text-gray-700 text-xs font-medium transition-colors"
                                    >
                                      <MessageSquare className="w-3 h-3" />
                                      View HM Feedback
                                    </button>
                                  )}
                                </div>
                              )}

                              {/* Subtle gray divider at bottom for visual consistency */}
                              <div className="absolute bottom-0 left-4 right-4 h-px bg-gray-100"></div>
                            </div>
                          );
                        }

                        if (stage === 'Assignment') {
                          // Read assignment score from stageHistory (persisted from modal input)
                          const assignmentEntry = (candidate.stageHistory || []).find(
                            (e: any) => e.toStage === 'Assignment' && e.assignmentScore !== undefined && e.assignmentScore !== null
                          ) as any;
                          const assignmentScore = assignmentEntry?.assignmentScore ?? null;
                          const assignees = assignmentEntry?.assignees ?? null;

                          return (
                            <div
                              key={candidate.id}
                              className={`group bg-white p-5 rounded-xl border transition-all duration-200 cursor-pointer relative ${selectedCandidates.has(candidate.id)
                                ? 'border-l-[3px] border-l-amber-400 bg-amber-50/10 border-y-transparent border-r-transparent'
                                : assignmentScore !== null
                                  ? 'border-gray-100 hover:-translate-y-0.5 hover:border-green-300 hover:shadow-[0_4px_20px_-4px_rgba(34,197,94,0.3)]'
                                  : `border-gray-100 hover:-translate-y-0.5 ${getCardHoverClass(stage)}`
                                }`}
                            >
                              {/* Top row: checkbox + candidate name + skip badge + action buttons */}
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-start gap-3 flex-1">
                                  {canSelectCandidates && <input
                                    type="checkbox"
                                    checked={selectedCandidates.has(candidate.id)}
                                    onChange={(e) => handleCandidateSelect(candidate.id, e.target.checked)}
                                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
                                  />}
                                  <div className="flex-1">
                                    <button
                                      onClick={() => onViewProfile(candidate.id)}
                                      className="text-left group w-full"
                                    >
                                      <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                        {candidate.name}
                                      </h4>
                                    </button>
                                    <div className="mt-1">
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <CandidateCardActions
                                    candidate={candidate}
                                    onViewFeedback={async (candidate, stage) => {
                                      // stageHistory is loaded from DB via /by-job endpoint
                                      const history = (candidate as any).stageHistory || [];
                                      setSelectedFeedbackCandidate({ ...candidate, stageHistory: history });
                                      setSelectedFeedbackStage(getPreviousStage(stage));
                                      setShowFeedbackReviewModal(true);
                                    }}
                                    onStatusAction={handleStatusAction}
                                    onMoveStage={(c) => handleStageJump(c, 'forward')}
                                    onScheduleInterview={handleScheduleInterview}
                                    isReadOnly={isFullyReadOnly}
                                    isStatusLocked={(isHRRole || isInterviewerRole) && assignedStages !== null && !assignedStages.includes(candidate.stage)}
                                  />
                                </div>
                              </div>

                              {/* Assignment Score ï¿½ from real stageHistory */}
                              <div className="mb-3">
                                {assignmentScore !== null ? (
                                  <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                                    <div className="flex items-center justify-between mb-1.5">
                                      <span className="text-xs font-medium text-gray-600">Assignment Score</span>
                                      <span className={`text-base font-bold ${Number(assignmentScore) >= 85 ? 'text-green-600' : Number(assignmentScore) >= 70 ? 'text-blue-600' : 'text-orange-600'}`}>
                                        {assignmentScore}%
                                      </span>
                                    </div>
                                    <div className="w-full bg-gray-200 rounded-full h-1.5">
                                      <div className={`h-1.5 rounded-full ${Number(assignmentScore) >= 85 ? 'bg-green-500' : Number(assignmentScore) >= 70 ? 'bg-blue-500' : 'bg-orange-500'}`}
                                        style={{ width: `${assignmentScore}%` }} />
                                    </div>
                                  </div>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border bg-blue-50 text-blue-700 border-blue-200">
                                    <FileText className="w-3.5 h-3.5" /> Pending Score
                                  </span>
                                )}
                              </div>

                              {/* Assigned interviewers from stageHistory */}
                              {assignees && assignees.length > 0 && (
                                <div className="mb-3 text-xs text-gray-500">
                                  Assigned to: <span className="font-medium text-indigo-700">{assignees.join(', ')}</span>
                                </div>
                              )}

                              {/* Recruiter Assignment Tag - clickable on all stages */}
                              {renderRecruiterTag(candidate, true)}

                              {/* Stage Assignee - only show if NOT already shown above */}
                              {!assignees && (() => { const owner = getStageOwner(stage, candidate); return owner ? (
                                <div className="mb-4">
                                  <div className="flex items-center gap-2 text-xs">
                                    <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                      <LucideUser className="w-2 h-2 text-indigo-600" />
                                    </div>
                                    <span className="text-gray-500 truncate">{owner.label}:</span>
                                    <span className="font-medium text-indigo-700 truncate">{owner.name}</span>
                                  </div>
                                </div>
                              ) : null; })()}

                              {/* Action area â€” Score popup + Test link for Assignment stage */}
                              <div className="flex items-center gap-2 mt-2 flex-wrap">
                                {/* Assessment sent confirmation badge */}
                                {(() => {
                                  const sent = (candidate.stageHistory || []).find((e: any) => e.type === 'assessment_sent');
                                  return sent ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-green-50 text-green-700 border border-green-200">
                                      <svg className="w-2.5 h-2.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/></svg>
                                      Assessment Sent
                                    </span>
                                  ) : null;
                                })()}
                                {assignmentScore === null ? (
                                  <button
                                    onClick={(e) => { e.stopPropagation(); setBoardScoreCandidate(candidate); setBoardPendingScore(''); setShowBoardScorePopup(true); }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 transition-colors"
                                  >
                                    <FileText className="w-3 h-3" />
                                    Add Score
                                  </button>
                                ) : (
                                  <button
                                    onClick={(e) => { e.stopPropagation(); setBoardScoreCandidate(candidate); setBoardPendingScore(String(assignmentScore)); setShowBoardScorePopup(true); }}
                                    className="text-[10px] text-blue-600 hover:underline"
                                  >
                                    Edit Score
                                  </button>
                                )}
                                <button
                                  onClick={(e) => { e.stopPropagation(); setBoardTestLinkCandidate(candidate); setShowBoardTestLink(true); }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100 transition-colors"
                                >
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg>
                                  {(candidate.stageHistory || []).find((e: any) => e.type === 'assessment_sent') ? 'Resend' : 'Send Test'}
                                </button>
                              </div>

                              {/* Subtle gray divider at bottom for visual consistency */}
                              <div className="absolute bottom-0 left-4 right-4 h-px bg-gray-100"></div>
                            </div>
                          );
                        }

                        if (stage === 'Assignment Result') {
                          // Read real assignment score from stageHistory
                          const assignmentEntry = (candidate.stageHistory || []).find((e: any) => e.toStage === 'Assignment' && e.assignmentScore !== undefined) as any;
                          const score = assignmentEntry?.assignmentScore ?? null;
                          const assignees = assignmentEntry?.assignees ?? null;
                          const isPassed = score !== null ? Number(score) >= 70 : null;

                          return (
                            <div
                              key={candidate.id}
                              className={`group bg-white p-5 rounded-xl border transition-all duration-200 cursor-pointer relative ${selectedCandidates.has(candidate.id)
                                ? 'border-l-[3px] border-l-amber-400 bg-amber-50/10 border-y-transparent border-r-transparent'
                                : `border-gray-100 hover:-translate-y-0.5 ${isPassed === true
                                  ? 'hover:border-green-300 hover:shadow-[0_4px_20px_-4px_rgba(34,197,94,0.3)]'
                                  : isPassed === false
                                    ? 'hover:border-orange-300 hover:shadow-[0_4px_20px_-4px_rgba(249,115,22,0.3)]'
                                    : 'hover:border-blue-300 hover:shadow-[0_4px_20px_-4px_rgba(59,130,246,0.3)]'
                                }`
                              }`}
                            >
                              {/* Top row: checkbox + candidate name + action buttons */}
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-start gap-3 flex-1">
                                  {canSelectCandidates && <input
                                    type="checkbox"
                                    checked={selectedCandidates.has(candidate.id)}
                                    onChange={(e) => handleCandidateSelect(candidate.id, e.target.checked)}
                                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
                                  />}
                                  <div className="flex-1">
                                    <button
                                      onClick={() => onViewProfile(candidate.id)}
                                      className="text-left group w-full"
                                    >
                                      <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                        {candidate.name}
                                      </h4>
                                    </button>
                                    <div className="mt-1"></div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <CandidateCardActions
                                    candidate={candidate}
                                    onViewFeedback={async (candidate, stage) => {
                                      const history = (candidate as any).stageHistory || [];
                                      setSelectedFeedbackCandidate({ ...candidate, stageHistory: history });
                                      setSelectedFeedbackStage(getPreviousStage(stage));
                                      setShowFeedbackReviewModal(true);
                                    }}
                                    onStatusAction={handleStatusAction}
                                    onMoveStage={(c) => handleStageJump(c, 'forward')}
                                    onScheduleInterview={handleScheduleInterview}
                                    isReadOnly={isFullyReadOnly}
                                    isStatusLocked={(isHRRole || isInterviewerRole) && assignedStages !== null && !assignedStages.includes(candidate.stage)}
                                  />
                                </div>
                              </div>

                              {/* Assignment Score - PRIMARY VISUAL ELEMENT */}
                              {score !== null ? (
                                <div className="mb-4 p-4 bg-gray-50 rounded-lg border border-gray-100">
                                  <div className="flex items-center justify-between mb-2">
                                    <span className="text-xs font-medium text-gray-600">Assignment Score</span>
                                    <span className={`text-lg font-bold ${Number(score) >= 85 ? 'text-green-600' : Number(score) >= 70 ? 'text-blue-600' : Number(score) >= 60 ? 'text-orange-600' : 'text-red-600'}`}>
                                      {score}%
                                    </span>
                                  </div>
                                  <div className="w-full bg-gray-200 rounded-full h-2">
                                    <div
                                      className={`h-2 rounded-full transition-all ${Number(score) >= 85 ? 'bg-green-500' : Number(score) >= 70 ? 'bg-blue-500' : Number(score) >= 60 ? 'bg-orange-500' : 'bg-red-500'}`}
                                      style={{ width: `${score}%` }}
                                    ></div>
                                  </div>
                                </div>
                              ) : (
                                <div className="mb-4 p-3 bg-gray-50 rounded-lg border border-gray-100">
                                  <span className="text-xs text-gray-400">Score not recorded</span>
                                </div>
                              )}

                              {/* Status Badge */}
                              {isPassed !== null && (
                                <div className="mb-3">
                                  <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border ${isPassed ? 'bg-green-50 text-green-700 border-green-200' : 'bg-orange-50 text-orange-700 border-orange-200'}`}>
                                    {isPassed ? (
                                      <><CheckSquare className="w-3.5 h-3.5 text-emerald-500" />Passed</>
                                    ) : (
                                      <><AlertCircle className="w-3.5 h-3.5 text-orange-500" />Needs Review</>
                                    )}
                                  </span>
                                </div>
                              )}

                              {/* Recruiter Assignment Tag - clickable on all stages */}
                              {renderRecruiterTag(candidate, true)}

                              {/* Stage Assignee from stageHistory */}
                              {assignees && assignees.length > 0 ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                    <LucideUser className="w-2 h-2 text-indigo-600" />
                                  </div>
                                  <span className="text-gray-600">Reviewer:</span>
                                  <span className="font-medium text-indigo-700">{assignees.join(', ')}</span>
                                </div>
                              ) : (() => { const owner = getStageOwner(stage, candidate); return owner ? (
                                <div className="mb-4">
                                  <div className="flex items-center gap-2 text-xs">
                                    <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                      <LucideUser className="w-2 h-2 text-indigo-600" />
                                    </div>
                                    <span className="text-gray-500 truncate">{owner.label}:</span>
                                    <span className="font-medium text-indigo-700 truncate">{owner.name}</span>
                                  </div>
                                </div>
                              ) : null; })()}

                              <div className="absolute bottom-0 left-4 right-4 h-px bg-gray-100"></div>
                            </div>
                          );
                        }

                        if (stage === 'L1 Technical') {
                          // Read real data from stageHistory
                          const stageEntry = [...(candidate.stageHistory || [])].reverse().find((e: any) => e.toStage === stage) as any;
                          const assignmentEntry = (candidate.stageHistory || []).find((e: any) => e.toStage === 'Assignment' && e.assignmentScore !== undefined) as any;
                          const assignmentScore = assignmentEntry?.assignmentScore ?? null;
                          const stageAssigneeNames = stageEntry?.assignees ?? null;

                          return (
                            <div
                              key={candidate.id}
                              className={`group bg-white p-5 rounded-xl border transition-all duration-200 cursor-pointer relative ${selectedCandidates.has(candidate.id)
                                ? 'border-l-[3px] border-l-amber-400 bg-amber-50/10 border-y-transparent border-r-transparent'
                                : `border-gray-100 hover:-translate-y-0.5 ${getCardHoverClass(stage)}`
                                }`}
                            >
                              {/* Top row: checkbox + candidate name + skip badge + action buttons */}
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-start gap-3 flex-1">
                                  {canSelectCandidates && <input
                                    type="checkbox"
                                    checked={selectedCandidates.has(candidate.id)}
                                    onChange={(e) => handleCandidateSelect(candidate.id, e.target.checked)}
                                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
                                  />}
                                  <div className="flex-1">
                                    <button
                                      onClick={() => onViewProfile(candidate.id)}
                                      className="text-left group w-full"
                                    >
                                      <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                        {candidate.name}
                                      </h4>
                                    </button>
                                    <div className="mt-1">
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <CandidateCardActions
                                    candidate={candidate}
                                    onViewFeedback={async (candidate, stage) => {
                                      // stageHistory is loaded from DB via /by-job endpoint
                                      const history = (candidate as any).stageHistory || [];
                                      setSelectedFeedbackCandidate({ ...candidate, stageHistory: history });
                                      setSelectedFeedbackStage(getPreviousStage(stage));
                                      setShowFeedbackReviewModal(true);
                                    }}
                                    onStatusAction={handleStatusAction}
                                    onMoveStage={(c) => handleStageJump(c, 'forward')}
                                    onScheduleInterview={handleScheduleInterview}
                                    isReadOnly={isFullyReadOnly}
                                    isStatusLocked={(isHRRole || isInterviewerRole) && assignedStages !== null && !assignedStages.includes(candidate.stage)}
                                  />
                                </div>
                              </div>

                              {/* Applied date + aging */}
                              <div className="flex items-center justify-between mb-3">
                                <p className="text-[11px] text-gray-500">Applied: {new Date(candidate.appliedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                                <div className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${candidate.aging <= 3 ? 'bg-gray-50 text-gray-600 border-gray-200' : candidate.aging <= 7 ? 'bg-yellow-50 text-yellow-700 border-yellow-200' : 'bg-orange-50 text-orange-700 border-orange-200'}`}>
                                  {candidate.aging}d
                                </div>
                              </div>

                              {/* Assigned Interviewer from stageHistory */}
                              {stageAssigneeNames && stageAssigneeNames.length > 0 ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                    <LucideUser className="w-2 h-2 text-indigo-600" />
                                  </div>
                                  <span className="text-gray-600">Interviewer:</span>
                                  <span className="font-medium text-indigo-700">{stageAssigneeNames.join(', ')}</span>
                                </div>
                              ) : (() => { const owner = getStageOwner(stage, candidate); return owner ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                    <LucideUser className="w-2 h-2 text-indigo-600" />
                                  </div>
                                  <span className="text-gray-500">Interviewer:</span>
                                  <span className="font-medium text-indigo-700">{owner.name}</span>
                                </div>
                              ) : null; })()}

                              {/* Assignment score (carry-forward from Assignment stage) */}
                              {assignmentScore !== null && (
                                <div className="mb-3 p-2 bg-gray-50 rounded border border-gray-100">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs text-gray-500">Assignment:</span>
                                    <span className={`text-xs font-medium ${Number(assignmentScore) >= 70 ? 'text-green-600' : 'text-orange-600'}`}>
                                      {assignmentScore}%
                                    </span>
                                  </div>
                                </div>
                              )}

                              {/* Recruiter Assignment Tag - clickable on all stages */}
                              {renderRecruiterTag(candidate, true)}

                              {/* Interview scheduled confirmation badge */}
                              {(() => {
                                const scheduled = (candidate.stageHistory || []).find(
                                  (e: any) => e.type === 'interview_scheduled' && e.interviewStage === stage
                                );
                                return scheduled ? (
                                  <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                    <svg className="w-2.5 h-2.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/></svg>
                                    Interview Scheduled
                                  </div>
                                ) : null;
                              })()}

                              {/* Action area */}


                              {/* Subtle gray divider at bottom for visual consistency */}
                              <div className="absolute bottom-0 left-4 right-4 h-px bg-gray-100"></div>
                            </div>
                          );
                        }

                        if (stage === 'L2 Technical') {
                          // Read real data from stageHistory
                          const stageEntry = [...(candidate.stageHistory || [])].reverse().find((e: any) => e.toStage === stage) as any;
                          const assignmentEntry = (candidate.stageHistory || []).find((e: any) => e.toStage === 'Assignment' && e.assignmentScore !== undefined) as any;
                          const assignmentScore = assignmentEntry?.assignmentScore ?? null;
                          const stageAssigneeNames = stageEntry?.assignees ?? null;
                          const l1Entry = (candidate.stageHistory || []).find((e: any) => e.toStage === 'L1 Technical') as any;
                          const l1Score = l1Entry?.score ?? null;

                          return (
                            <div
                              key={candidate.id}
                              className={`group bg-white p-5 rounded-xl border transition-all duration-200 cursor-pointer relative ${selectedCandidates.has(candidate.id)
                                ? 'border-l-[3px] border-l-amber-400 bg-amber-50/10 border-y-transparent border-r-transparent'
                                : `border-gray-100 hover:-translate-y-0.5 ${getCardHoverClass(stage)}`
                              }`}
                            >
                              {/* Top row: checkbox + candidate name + action buttons */}
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-start gap-3 flex-1">
                                  {canSelectCandidates && <input
                                    type="checkbox"
                                    checked={selectedCandidates.has(candidate.id)}
                                    onChange={(e) => handleCandidateSelect(candidate.id, e.target.checked)}
                                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
                                  />}
                                  <div className="flex-1">
                                    <button
                                      onClick={() => onViewProfile(candidate.id)}
                                      className="text-left group w-full"
                                    >
                                      <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                        {candidate.name}
                                      </h4>
                                    </button>
                                    <div className="mt-1"></div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <CandidateCardActions
                                    candidate={candidate}
                                    onViewFeedback={async (candidate, stage) => {
                                      const history = (candidate as any).stageHistory || [];
                                      setSelectedFeedbackCandidate({ ...candidate, stageHistory: history });
                                      setSelectedFeedbackStage(getPreviousStage(stage));
                                      setShowFeedbackReviewModal(true);
                                    }}
                                    onStatusAction={handleStatusAction}
                                    onMoveStage={(c) => handleStageJump(c, 'forward')}
                                    onScheduleInterview={handleScheduleInterview}
                                    isReadOnly={isFullyReadOnly}
                                    isStatusLocked={(isHRRole || isInterviewerRole) && assignedStages !== null && !assignedStages.includes(candidate.stage)}
                                  />
                                </div>
                              </div>

                              {/* Applied date + aging */}
                              <div className="flex items-center justify-between mb-3">
                                <p className="text-[11px] text-gray-500">Applied: {new Date(candidate.appliedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                                <div className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${candidate.aging <= 3 ? 'bg-gray-50 text-gray-600 border-gray-200' : candidate.aging <= 7 ? 'bg-yellow-50 text-yellow-700 border-yellow-200' : 'bg-orange-50 text-orange-700 border-orange-200'}`}>
                                  {candidate.aging}d
                                </div>
                              </div>

                              {/* Assigned Interviewer from stageHistory */}
                              {stageAssigneeNames && stageAssigneeNames.length > 0 ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                    <LucideUser className="w-2 h-2 text-indigo-600" />
                                  </div>
                                  <span className="text-gray-600">Interviewer:</span>
                                  <span className="font-medium text-indigo-700">{stageAssigneeNames.join(', ')}</span>
                                </div>
                              ) : (() => { const owner = getStageOwner(stage, candidate); return owner ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                    <LucideUser className="w-2 h-2 text-indigo-600" />
                                  </div>
                                  <span className="text-gray-500">Interviewer:</span>
                                  <span className="font-medium text-indigo-700">{owner.name}</span>
                                </div>
                              ) : null; })()}

                              {/* Assignment score carry-forward */}
                              {assignmentScore !== null && (
                                <div className="mb-3 p-2 bg-gray-50 rounded border border-gray-100">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs text-gray-500">Assignment:</span>
                                    <span className={`text-xs font-medium ${Number(assignmentScore) >= 70 ? 'text-green-600' : 'text-orange-600'}`}>
                                      {assignmentScore}%
                                    </span>
                                  </div>
                                </div>
                              )}

                              {/* L1 score carry-forward */}
                              {l1Score !== null && (
                                <div className="mb-3 p-2 bg-gray-50 rounded border border-gray-100">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs text-gray-500">L1 Score:</span>
                                    <span className={`text-xs font-medium ${Number(l1Score) >= 80 ? 'text-green-600' : 'text-blue-600'}`}>
                                      {l1Score}%
                                    </span>
                                  </div>
                                </div>
                              )}

                              {/* Recruiter Assignment Tag - clickable on all stages */}
                              {renderRecruiterTag(candidate, true)}

                              <div className="absolute bottom-0 left-4 right-4 h-px bg-gray-100"></div>
                            </div>
                          );
                        }

                        if (stage === 'L3 Technical') {
                          // Read real data from stageHistory
                          const stageEntry = [...(candidate.stageHistory || [])].reverse().find((e: any) => e.toStage === stage) as any;
                          const assignmentEntry = (candidate.stageHistory || []).find((e: any) => e.toStage === 'Assignment' && e.assignmentScore !== undefined) as any;
                          const assignmentScore = assignmentEntry?.assignmentScore ?? null;
                          const stageAssigneeNames = stageEntry?.assignees ?? null;
                          const l1Entry = (candidate.stageHistory || []).find((e: any) => e.toStage === 'L1 Technical') as any;
                          const l2Entry = (candidate.stageHistory || []).find((e: any) => e.toStage === 'L2 Technical') as any;
                          const l1Score = l1Entry?.score ?? null;
                          const l2Score = l2Entry?.score ?? null;
                          const combinedConfidence = (l1Score !== null && l2Score !== null) ? Math.round((Number(l1Score) + Number(l2Score)) / 2) : null;

                          return (
                            <div
                              key={candidate.id}
                              className={`group bg-white p-5 rounded-xl border transition-all duration-200 cursor-pointer relative ${selectedCandidates.has(candidate.id)
                                ? 'border-l-[3px] border-l-amber-400 bg-amber-50/10 border-y-transparent border-r-transparent'
                                : `border-gray-100 hover:-translate-y-0.5 ${getCardHoverClass(stage)}`
                              }`}
                            >
                              {/* Top row: checkbox + candidate name + action buttons */}
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-start gap-3 flex-1">
                                  {canSelectCandidates && <input
                                    type="checkbox"
                                    checked={selectedCandidates.has(candidate.id)}
                                    onChange={(e) => handleCandidateSelect(candidate.id, e.target.checked)}
                                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
                                  />}
                                  <div className="flex-1">
                                    <button
                                      onClick={() => onViewProfile(candidate.id)}
                                      className="text-left group w-full"
                                    >
                                      <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                        {candidate.name}
                                      </h4>
                                    </button>
                                    <div className="mt-1"></div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <CandidateCardActions
                                    candidate={candidate}
                                    onViewFeedback={async (candidate, stage) => {
                                      const history = (candidate as any).stageHistory || [];
                                      setSelectedFeedbackCandidate({ ...candidate, stageHistory: history });
                                      setSelectedFeedbackStage(getPreviousStage(stage));
                                      setShowFeedbackReviewModal(true);
                                    }}
                                    onStatusAction={handleStatusAction}
                                    onMoveStage={(c) => handleStageJump(c, 'forward')}
                                    onScheduleInterview={handleScheduleInterview}
                                    isReadOnly={isFullyReadOnly}
                                    isStatusLocked={(isHRRole || isInterviewerRole) && assignedStages !== null && !assignedStages.includes(candidate.stage)}
                                  />
                                </div>
                              </div>

                              {/* Applied date + aging */}
                              <div className="flex items-center justify-between mb-3">
                                <p className="text-[11px] text-gray-500">Applied: {new Date(candidate.appliedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                                <div className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${candidate.aging <= 3 ? 'bg-gray-50 text-gray-600 border-gray-200' : candidate.aging <= 7 ? 'bg-yellow-50 text-yellow-700 border-yellow-200' : 'bg-orange-50 text-orange-700 border-orange-200'}`}>
                                  {candidate.aging}d
                                </div>
                              </div>

                              {/* Assigned Interviewer from stageHistory */}
                              {stageAssigneeNames && stageAssigneeNames.length > 0 ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                    <LucideUser className="w-2 h-2 text-indigo-600" />
                                  </div>
                                  <span className="text-gray-600">Interviewer:</span>
                                  <span className="font-medium text-indigo-700">{stageAssigneeNames.join(', ')}</span>
                                </div>
                              ) : (() => { const owner = getStageOwner(stage, candidate); return owner ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                    <LucideUser className="w-2 h-2 text-indigo-600" />
                                  </div>
                                  <span className="text-gray-500">Interviewer:</span>
                                  <span className="font-medium text-indigo-700">{owner.name}</span>
                                </div>
                              ) : null; })()}

                              {/* Assignment score carry-forward */}
                              {assignmentScore !== null && (
                                <div className="mb-2 p-2 bg-gray-50 rounded border border-gray-100">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs text-gray-500">Assignment:</span>
                                    <span className={`text-xs font-medium ${Number(assignmentScore) >= 70 ? 'text-green-600' : 'text-orange-600'}`}>{assignmentScore}%</span>
                                  </div>
                                </div>
                              )}

                              {/* Combined technical confidence from L1+L2 */}
                              {combinedConfidence !== null && (
                                <div className="mb-3 p-2 bg-gray-50 rounded border border-gray-100">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs text-gray-500">Tech Confidence:</span>
                                    <span className={`text-xs font-medium ${combinedConfidence >= 80 ? 'text-green-600' : combinedConfidence >= 70 ? 'text-blue-600' : 'text-orange-600'}`}>
                                      {combinedConfidence}%
                                    </span>
                                  </div>
                                </div>
                              )}

                              {/* Recruiter Assignment Tag - clickable on all stages */}
                              {renderRecruiterTag(candidate, true)}

                              <div className="absolute bottom-0 left-4 right-4 h-px bg-gray-100"></div>
                            </div>
                          );
                        }

                        if (stage === 'L4 Technical') {
                          // Read real data from stageHistory
                          const stageEntry = [...(candidate.stageHistory || [])].reverse().find((e: any) => e.toStage === stage) as any;
                          const assignmentEntry = (candidate.stageHistory || []).find((e: any) => e.toStage === 'Assignment' && e.assignmentScore !== undefined) as any;
                          const assignmentScore = assignmentEntry?.assignmentScore ?? null;
                          const stageAssigneeNames = stageEntry?.assignees ?? null;

                          return (
                            <div
                              key={candidate.id}
                              className={`group bg-white p-5 rounded-xl border transition-all duration-200 cursor-pointer relative ${selectedCandidates.has(candidate.id)
                                ? 'border-l-[3px] border-l-amber-400 bg-amber-50/10 border-y-transparent border-r-transparent'
                                : `border-gray-100 hover:-translate-y-0.5 ${getCardHoverClass(stage)}`
                              }`}
                            >
                              {/* Top row: checkbox + candidate name + action buttons */}
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-start gap-3 flex-1">
                                  {canSelectCandidates && <input
                                    type="checkbox"
                                    checked={selectedCandidates.has(candidate.id)}
                                    onChange={(e) => handleCandidateSelect(candidate.id, e.target.checked)}
                                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
                                  />}
                                  <div className="flex-1">
                                    <button
                                      onClick={() => onViewProfile(candidate.id)}
                                      className="text-left group w-full"
                                    >
                                      <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                        {candidate.name}
                                      </h4>
                                    </button>
                                    <div className="mt-1"></div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <CandidateCardActions
                                    candidate={candidate}
                                    onViewFeedback={async (candidate, stage) => {
                                      const history = (candidate as any).stageHistory || [];
                                      setSelectedFeedbackCandidate({ ...candidate, stageHistory: history });
                                      setSelectedFeedbackStage(getPreviousStage(stage));
                                      setShowFeedbackReviewModal(true);
                                    }}
                                    onStatusAction={handleStatusAction}
                                    onMoveStage={(c) => handleStageJump(c, 'forward')}
                                    onScheduleInterview={handleScheduleInterview}
                                    isReadOnly={isFullyReadOnly}
                                    isStatusLocked={(isHRRole || isInterviewerRole) && assignedStages !== null && !assignedStages.includes(candidate.stage)}
                                  />
                                </div>
                              </div>

                              {/* Applied date + aging */}
                              <div className="flex items-center justify-between mb-3">
                                <p className="text-[11px] text-gray-500">Applied: {new Date(candidate.appliedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                                <div className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${candidate.aging <= 3 ? 'bg-gray-50 text-gray-600 border-gray-200' : candidate.aging <= 7 ? 'bg-yellow-50 text-yellow-700 border-yellow-200' : 'bg-orange-50 text-orange-700 border-orange-200'}`}>
                                  {candidate.aging}d
                                </div>
                              </div>

                              {/* Assigned Interviewer from stageHistory */}
                              {stageAssigneeNames && stageAssigneeNames.length > 0 ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                    <LucideUser className="w-2 h-2 text-indigo-600" />
                                  </div>
                                  <span className="text-gray-600">Interviewer:</span>
                                  <span className="font-medium text-indigo-700">{stageAssigneeNames.join(', ')}</span>
                                </div>
                              ) : (() => { const owner = getStageOwner(stage, candidate); return owner ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                    <LucideUser className="w-2 h-2 text-indigo-600" />
                                  </div>
                                  <span className="text-gray-500">{owner.label}:</span>
                                  <span className="font-medium text-indigo-700">{owner.name}</span>
                                </div>
                              ) : null; })()}

                              {/* Assignment score carry-forward */}
                              {assignmentScore !== null && (
                                <div className="mb-3 p-2 bg-gray-50 rounded border border-gray-100">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs text-gray-500">Assignment:</span>
                                    <span className={`text-xs font-medium ${Number(assignmentScore) >= 70 ? 'text-green-600' : 'text-orange-600'}`}>{assignmentScore}%</span>
                                  </div>
                                </div>
                              )}

                              {/* Recruiter Assignment Tag - clickable on all stages */}
                              {renderRecruiterTag(candidate, true)}

                              <div className="absolute bottom-0 left-4 right-4 h-px bg-gray-100"></div>
                            </div>
                          );
                        }

                        if (stage === 'HR Round') {
                          // Read real data from stageHistory
                          const stageEntry = [...(candidate.stageHistory || [])].reverse().find((e: any) => e.toStage === stage) as any;
                          const stageAssigneeNames = stageEntry?.assignees ?? null;

                          return (
                            <div
                              key={candidate.id}
                              className={`group bg-white p-5 rounded-xl border transition-all duration-200 cursor-pointer relative ${selectedCandidates.has(candidate.id)
                                ? 'border-l-[3px] border-l-amber-400 bg-amber-50/10 border-y-transparent border-r-transparent'
                                : 'border-gray-100 hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-[0_4px_20px_-4px_rgba(245,158,11,0.3)]'
                              }`}
                            >
                              {/* Top row: checkbox + candidate name + action buttons */}
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-start gap-3 flex-1">
                                  {canSelectCandidates && <input
                                    type="checkbox"
                                    checked={selectedCandidates.has(candidate.id)}
                                    onChange={(e) => handleCandidateSelect(candidate.id, e.target.checked)}
                                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
                                  />}
                                  <div className="flex-1">
                                    <button
                                      onClick={() => onViewProfile(candidate.id)}
                                      className="text-left group w-full"
                                    >
                                      <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                        {candidate.name}
                                      </h4>
                                    </button>
                                    <div className="mt-1"></div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <CandidateCardActions
                                    candidate={candidate}
                                    onViewFeedback={async (candidate, stage) => {
                                      const history = (candidate as any).stageHistory || [];
                                      setSelectedFeedbackCandidate({ ...candidate, stageHistory: history });
                                      setSelectedFeedbackStage(getPreviousStage(stage));
                                      setShowFeedbackReviewModal(true);
                                    }}
                                    onStatusAction={handleStatusAction}
                                    onMoveStage={(c) => handleStageJump(c, 'forward')}
                                    onScheduleInterview={handleScheduleInterview}
                                    isReadOnly={isFullyReadOnly}
                                    isStatusLocked={(isHRRole || isInterviewerRole) && assignedStages !== null && !assignedStages.includes(candidate.stage)}
                                  />
                                </div>
                              </div>

                              {/* Applied date + aging */}
                              <div className="flex items-center justify-between mb-3">
                                <p className="text-[11px] text-gray-500">Applied: {new Date(candidate.appliedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                                <div className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${candidate.aging <= 3 ? 'bg-gray-50 text-gray-600 border-gray-200' : candidate.aging <= 7 ? 'bg-yellow-50 text-yellow-700 border-yellow-200' : 'bg-orange-50 text-orange-700 border-orange-200'}`}>
                                  {candidate.aging}d
                                </div>
                              </div>

                              {/* Assigned HR from stageHistory or team assignments */}
                              {stageAssigneeNames && stageAssigneeNames.length > 0 ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-amber-100 flex items-center justify-center">
                                    <LucideUser className="w-2 h-2 text-amber-600" />
                                  </div>
                                  <span className="text-gray-600">Assigned:</span>
                                  <span className="font-medium text-amber-700">{stageAssigneeNames.join(', ')}</span>
                                </div>
                              ) : (() => { const owner = getStageOwner(stage, candidate); return owner ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-amber-100 flex items-center justify-center">
                                    <LucideUser className="w-2 h-2 text-amber-600" />
                                  </div>
                                  <span className="text-gray-600">Assigned:</span>
                                  <span className="font-medium text-amber-700">{owner.name}</span>
                                </div>
                              ) : null; })()}

                              {/* Recruiter Assignment Tag - clickable on all stages */}
                              {renderRecruiterTag(candidate, true)}

                              <div className="absolute bottom-0 left-4 right-4 h-px bg-gray-100"></div>
                            </div>
                          );
                        }

                        if (stage === 'Management Round') {
                          // Read real data from stageHistory
                          const stageEntry = [...(candidate.stageHistory || [])].reverse().find((e: any) => e.toStage === stage) as any;
                          const stageAssigneeNames = stageEntry?.assignees ?? null;

                          return (
                            <div
                              key={candidate.id}
                              className={`group bg-white p-5 rounded-xl border transition-all duration-200 cursor-pointer relative ${selectedCandidates.has(candidate.id)
                                ? 'border-l-[3px] border-l-amber-400 bg-amber-50/10 border-y-transparent border-r-transparent'
                                : 'border-gray-100 hover:-translate-y-0.5 hover:border-purple-300 hover:shadow-[0_4px_20px_-4px_rgba(168,85,247,0.3)]'
                              }`}
                            >
                              {/* Top row: checkbox + candidate name + action buttons */}
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-start gap-3 flex-1">
                                  {canSelectCandidates && <input
                                    type="checkbox"
                                    checked={selectedCandidates.has(candidate.id)}
                                    onChange={(e) => handleCandidateSelect(candidate.id, e.target.checked)}
                                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
                                  />}
                                  <div className="flex-1">
                                    <button
                                      onClick={() => onViewProfile(candidate.id)}
                                      className="text-left group w-full"
                                    >
                                      <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                        {candidate.name}
                                      </h4>
                                    </button>
                                    <div className="mt-1"></div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <CandidateCardActions
                                    candidate={candidate}
                                    onViewFeedback={async (candidate, stage) => {
                                      const history = (candidate as any).stageHistory || [];
                                      setSelectedFeedbackCandidate({ ...candidate, stageHistory: history });
                                      setSelectedFeedbackStage(getPreviousStage(stage));
                                      setShowFeedbackReviewModal(true);
                                    }}
                                    onStatusAction={handleStatusAction}
                                    onMoveStage={(c) => handleStageJump(c, 'forward')}
                                    onScheduleInterview={handleScheduleInterview}
                                    isReadOnly={isFullyReadOnly}
                                    isStatusLocked={(isHRRole || isInterviewerRole) && assignedStages !== null && !assignedStages.includes(candidate.stage)}
                                  />
                                </div>
                              </div>

                              {/* Applied date + aging */}
                              <div className="flex items-center justify-between mb-3">
                                <p className="text-[11px] text-gray-500">Applied: {new Date(candidate.appliedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                                <div className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${candidate.aging <= 3 ? 'bg-gray-50 text-gray-600 border-gray-200' : candidate.aging <= 7 ? 'bg-yellow-50 text-yellow-700 border-yellow-200' : 'bg-orange-50 text-orange-700 border-orange-200'}`}>
                                  {candidate.aging}d
                                </div>
                              </div>

                              {/* Assigned from stageHistory or team assignments */}
                              {stageAssigneeNames && stageAssigneeNames.length > 0 ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-purple-100 flex items-center justify-center">
                                    <LucideUser className="w-2 h-2 text-purple-600" />
                                  </div>
                                  <span className="text-gray-600">Assigned:</span>
                                  <span className="font-medium text-purple-700">{stageAssigneeNames.join(', ')}</span>
                                </div>
                              ) : (() => { const owner = getStageOwner(stage, candidate); return owner ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-purple-100 flex items-center justify-center">
                                    <LucideUser className="w-2 h-2 text-purple-600" />
                                  </div>
                                  <span className="text-gray-600">{owner.label}:</span>
                                  <span className="font-medium text-purple-700">{owner.name}</span>
                                </div>
                              ) : null; })()}

                              {/* Recruiter Assignment Tag - clickable on all stages */}
                              {renderRecruiterTag(candidate, true)}

                              <div className="absolute bottom-0 left-4 right-4 h-px bg-gray-100"></div>
                            </div>
                          );
                        }

                        if (stage === 'Selected') {
                          // Read real data from stageHistory
                          const stageEntry = [...(candidate.stageHistory || [])].reverse().find((e: any) => e.toStage === stage) as any;
                          const movedAt = stageEntry?.timestamp ? new Date(stageEntry.timestamp) : null;
                          const offerAgingDays = movedAt ? Math.floor((Date.now() - movedAt.getTime()) / 86400000) : null;
                          const assignees = stageEntry?.assignees ?? null;

                          return (
                            <div
                              key={candidate.id}
                              className={`group bg-white p-5 rounded-xl border transition-all duration-200 cursor-pointer relative ${selectedCandidates.has(candidate.id)
                                ? 'border-l-[3px] border-l-amber-400 bg-amber-50/10 border-y-transparent border-r-transparent'
                                : `border-gray-100 hover:-translate-y-0.5 ${getCardHoverClass(stage)}`
                              }`}
                            >
                              {/* Top row: checkbox + candidate name + action buttons */}
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-start gap-3 flex-1">
                                  {canSelectCandidates && <input
                                    type="checkbox"
                                    checked={selectedCandidates.has(candidate.id)}
                                    onChange={(e) => handleCandidateSelect(candidate.id, e.target.checked)}
                                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
                                  />}
                                  <div className="flex-1">
                                    <button
                                      onClick={() => onViewProfile(candidate.id)}
                                      className="text-left group w-full"
                                    >
                                      <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                        {candidate.name}
                                      </h4>
                                    </button>
                                    <div className="mt-1"></div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <CandidateCardActions
                                    candidate={candidate}
                                    onViewFeedback={async (candidate, stage) => {
                                      const history = (candidate as any).stageHistory || [];
                                      setSelectedFeedbackCandidate({ ...candidate, stageHistory: history });
                                      setSelectedFeedbackStage(getPreviousStage(stage));
                                      setShowFeedbackReviewModal(true);
                                    }}
                                    onStatusAction={handleStatusAction}
                                    onMoveStage={(c) => handleStageJump(c, 'forward')}
                                    onScheduleInterview={handleScheduleInterview}
                                    isReadOnly={isFullyReadOnly}
                                    isStatusLocked={(isHRRole || isInterviewerRole) && assignedStages !== null && !assignedStages.includes(candidate.stage)}
                                  />
                                </div>
                              </div>

                              {/* Offer Status Badge */}
                              <div className="mb-3">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                                  Offer Extended
                                </span>
                              </div>

                              {/* Aging Since Offer */}
                              <div className="flex items-center justify-between mb-3">
                                <p className="text-xs text-gray-500">Offer sent:</p>
                                {offerAgingDays !== null ? (
                                  <div className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${offerAgingDays <= 3 ? 'bg-green-50 text-green-700 border-green-200' : offerAgingDays <= 7 ? 'bg-orange-50 text-orange-700 border-orange-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                                    {offerAgingDays}d ago
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-gray-400">ï¿½</span>
                                )}
                              </div>

                              {/* Stage Assignee from stageHistory */}
                              {assignees && assignees.length > 0 ? (
                                <div className="mb-3 flex items-center gap-2 text-xs">
                                  <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                    <LucideUser className="w-2 h-2 text-indigo-600" />
                                  </div>
                                  <span className="text-gray-600">HR:</span>
                                  <span className="font-medium text-indigo-700">{assignees.join(', ')}</span>
                                </div>
                              ) : (() => { const owner = getStageOwner(stage, candidate); return owner ? (
                                <div className="mb-4">
                                  <div className="flex items-center gap-2 text-xs">
                                    <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center ring-2 ring-white">
                                      <LucideUser className="w-2 h-2 text-indigo-600" />
                                    </div>
                                    <span className="text-gray-500 truncate">{owner.label}:</span>
                                    <span className="font-medium text-indigo-700 truncate">{owner.name}</span>
                                  </div>
                                </div>
                              ) : null; })()}

                              <div className="absolute bottom-0 left-4 right-4 h-px bg-gray-100"></div>
                            </div>
                          );
                        }

                        if (stage === 'Joined') {
                          // Read real joined date from stageHistory
                          const stageEntry = [...(candidate.stageHistory || [])].reverse().find((e: any) => e.toStage === stage) as any;
                          const joinedDateString = stageEntry?.timestamp
                            ? new Date(stageEntry.timestamp).toLocaleDateString('en-GB')
                            : new Date(candidate.appliedDate).toLocaleDateString('en-GB');

                          return (
                            <div
                              key={candidate.id}
                              className="group bg-white p-5 rounded-xl border border-gray-100 hover:border-green-300 hover:shadow-[0_4px_20px_-4px_rgba(34,197,94,0.3)] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer relative"
                            >
                              {/* Top row: candidate name + view icon (no checkbox for joined candidates) */}
                              <div className="flex items-start justify-between mb-3">
                                <button
                                  onClick={() => onViewProfile(candidate.id)}
                                  className="text-left group flex-1"
                                >
                                  <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                    {candidate.name}
                                  </h4>
                                </button>
                                <button
                                  onClick={() => onViewProfile(candidate.id)}
                                  className="p-1 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-all group"
                                  title="View candidate details"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                              </div>

                              {/* Joined Status Badge */}
                              <div className="mb-3">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-200">
                                  <CheckSquare className="w-3 h-3" />
                                  Joined
                                </span>
                              </div>

                              {/* Joined Date */}
                              <div className="mb-4">
                                <p className="text-xs text-gray-500">
                                  Joined: <span className="font-medium text-gray-700">{joinedDateString}</span>
                                </p>
                              </div>

                              {/* View Only Action */}
                              <div className="mt-4 pt-3 border-t border-gray-100 flex gap-2">
                                <button
                                  onClick={() => onViewProfile(candidate.id)}
                                  className="flex items-center gap-2 text-green-600 hover:text-green-700 text-xs font-medium transition-colors"
                                >
                                  <Eye className="w-3 h-3" />
                                  View Profile
                                </button>
                                {!isFullyReadOnly && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedCandidateForInterview(candidate);
                                      setShowInterviewScheduler(true);
                                    }}
                                    className="flex items-center gap-2 text-blue-600 hover:text-blue-700 text-xs font-medium transition-colors"
                                  >
                                    <Calendar className="w-3 h-3" />
                                    Schedule Interview
                                  </button>
                                )}
                              </div>

                              <div className="absolute bottom-0 left-4 right-4 h-px bg-green-200"></div>
                            </div>
                          );
                        }

                        // Default card for other stages (existing layout)
                        return (
                          <div
                            key={candidate.id}
                            className={`group bg-white p-5 rounded-xl border transition-all duration-200 cursor-pointer relative ${selectedCandidates.has(candidate.id)
                              ? 'border-l-[3px] border-l-amber-400 bg-amber-50/10 border-y-transparent border-r-transparent'
                              : `border-gray-100 hover:-translate-y-0.5 ${candidate.status === 'Rejected' || candidate.status === 'Dropped'
                                ? 'hover:border-red-300 hover:shadow-[0_4px_20px_-4px_rgba(239,68,68,0.3)]'
                                : candidate.status === 'Active'
                                  ? 'hover:border-green-300 hover:shadow-[0_4px_20px_-4px_rgba(34,197,94,0.3)]'
                                  : 'hover:border-blue-300 hover:shadow-[0_4px_20px_-4px_rgba(59,130,246,0.3)]'
                              }`
                              }`}
                          >
                            <div className="flex items-start gap-3 mb-3">
                              {canSelectCandidates && <input
                                type="checkbox"
                                checked={selectedCandidates.has(candidate.id)}
                                onChange={(e) => handleCandidateSelect(candidate.id, e.target.checked)}
                                className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
                              />}
                              <div className="flex-1">
                                <button
                                  onClick={() => onViewProfile(candidate.id)}
                                  className="text-left group"
                                >
                                  <h4 className="text-sm font-semibold text-gray-900 group-hover:text-blue-600 group-hover:underline transition-colors cursor-pointer">
                                    {candidate.name}
                                  </h4>
                                </button>
                                <p className="text-xs text-gray-500 mt-1">Applied: {new Date(candidate.appliedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                              </div>
                              <div className="flex items-center gap-1">
                                <CandidateCardActions
                                  candidate={candidate}
                                  onViewFeedback={async (candidate, stage) => {
                                    // stageHistory is loaded from DB via /by-job endpoint
                                      const history = (candidate as any).stageHistory || [];
                                    setSelectedFeedbackCandidate({ ...candidate, stageHistory: history });
                                    setSelectedFeedbackStage(getPreviousStage(stage));
                                    setShowFeedbackReviewModal(true);
                                  }}
                                    onStatusAction={handleStatusAction}
                                    onMoveStage={(c) => handleStageJump(c, 'forward')}
                                    onScheduleInterview={handleScheduleInterview}
                                    isReadOnly={isFullyReadOnly}
                                    isStatusLocked={(isHRRole || isInterviewerRole) && assignedStages !== null && !assignedStages.includes(candidate.stage)}
                                  />
                                <div className={`px-2 py-0.5 rounded text-xs font-medium ${candidate.aging > 15 ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600'}`}>
                                  {candidate.aging}d
                                </div>
                              </div>
                            </div>

                            {/* HM Review Status Badge */}
                            {candidate.stage === 'HM Review' && (
                              <div className="mb-3">
                                {getHMReviewStatusBadge(candidate)}
                              </div>
                            )}

                            {/* HM Feedback Preview */}
                            {candidate.stage === 'HM Review' && candidate.hmReview?.hmFeedback && (
                              <div className="mb-3 p-2 bg-gray-50 rounded-lg">
                                <div className="text-xs font-medium text-gray-600 mb-1">HM Feedback:</div>
                                <div className="text-xs text-gray-700 line-clamp-2" title={candidate.hmReview.hmFeedback}>
                                  {candidate.hmReview.hmFeedback.length > 60
                                    ? `${candidate.hmReview.hmFeedback.substring(0, 60)}...`
                                    : candidate.hmReview.hmFeedback
                                  }
                                </div>
                              </div>
                            )}

                            {/* Status Badge */}
                            <div className="mb-3">
                              <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${candidate.status === 'Active' ? 'bg-green-50 text-green-700 border border-green-200' :
                                candidate.status === 'Dropped' ? 'bg-yellow-50 text-yellow-700 border border-yellow-200' :
                                  candidate.status === 'Rejected' ? 'bg-red-50 text-red-700 border border-red-200' :
                                    'bg-gray-50 text-gray-700 border border-gray-200'
                                }`}>
                                {candidate.status}
                              </span>
                            </div>

                            {/* Assignment Score */}
                            {candidate.assignmentScore && (
                              <div className="mb-3">
                                <div className="text-xs text-gray-600 font-medium mb-1">
                                  Assignment Score: <span className="font-bold text-green-600">{candidate.assignmentScore}%</span>
                                </div>
                              </div>
                            )}

                            {/* Recruiter Assignment Tag â€” same as Applied card, shown on all stages */}
                            {(() => {
                              const assigned = getAssignedRecruiters(candidate);
                              return (
                                <div className="mb-3">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setAssignModalCandidate(candidate);
                                      setAssignDropdownRecruiterId('');
                                      setShowAssignModal(true);
                                    }}
                                    className="w-full text-left"
                                    title="Click to assign / change recruiter"
                                  >
                                    {assigned.length === 0 ? (
                                      <div className="flex items-center gap-2 text-xs px-2 py-1.5 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100 transition-colors">
                                        <AlertCircle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
                                        <span className="text-amber-700 font-medium">No Recruiter Assigned</span>
                                        <span className="ml-auto text-amber-500 text-[10px]">Click to assign</span>
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-2 text-xs px-2 py-1.5 rounded-lg bg-green-50 border border-green-200 hover:bg-green-100 transition-colors">
                                        <div className="flex -space-x-1 flex-shrink-0">
                                          {assigned.slice(0, 2).map((r) => (
                                            <div key={r.recruiterId} className="w-4 h-4 rounded-full bg-green-200 flex items-center justify-center ring-1 ring-white text-[9px] font-bold text-green-700">
                                              {r.recruiterName.charAt(0).toUpperCase()}
                                            </div>
                                          ))}
                                        </div>
                                        <span className="text-gray-500 flex-shrink-0">Recruiter:</span>
                                        <span className="font-medium text-green-700 truncate">
                                          {assigned.map(r => r.recruiterName.split(' ')[0]).join(', ')}
                                        </span>
                                        <span className="ml-auto text-gray-400 text-[10px] flex-shrink-0">Edit</span>
                                      </div>
                                    )}
                                  </button>
                                </div>
                              );
                            })()}

                            {/* Check Status Button or HM Review Action */}
                            {getHMReviewActionButton(candidate)}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Audit Intelligence Mode - List View */
        <div className="space-y-4 pb-6">
          {/* Pipeline Health Strip â€” 4 key metrics */}
          <div className="grid grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-gray-200 px-5 py-4 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center flex-shrink-0">
                <Users className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900">{healthMetrics.totalCandidates}</p>
                <p className="text-xs text-gray-500 font-medium">Total Candidates</p>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 px-5 py-4 flex items-center gap-4">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${healthMetrics.feedbackMissingPercent > 30 ? 'bg-red-50' : healthMetrics.feedbackMissingPercent > 15 ? 'bg-amber-50' : 'bg-green-50'}`}>
                <MessageSquare className={`w-5 h-5 ${healthMetrics.feedbackMissingPercent > 30 ? 'text-red-600' : healthMetrics.feedbackMissingPercent > 15 ? 'text-amber-600' : 'text-green-600'}`} />
              </div>
              <div>
                <p className={`text-2xl font-bold ${healthMetrics.feedbackMissingPercent > 30 ? 'text-red-600' : healthMetrics.feedbackMissingPercent > 15 ? 'text-amber-600' : 'text-green-600'}`}>
                  {healthMetrics.feedbackMissingPercent}%
                </p>
                <p className="text-xs text-gray-500 font-medium">Missing Feedback</p>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 px-5 py-4 flex items-center gap-4">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${healthMetrics.avgAging > 21 ? 'bg-red-50' : healthMetrics.avgAging > 14 ? 'bg-amber-50' : 'bg-green-50'}`}>
                <Clock className={`w-5 h-5 ${healthMetrics.avgAging > 21 ? 'text-red-600' : healthMetrics.avgAging > 14 ? 'text-amber-600' : 'text-green-600'}`} />
              </div>
              <div>
                <p className={`text-2xl font-bold ${healthMetrics.avgAging > 21 ? 'text-red-600' : healthMetrics.avgAging > 14 ? 'text-amber-600' : 'text-green-600'}`}>
                  {healthMetrics.avgAging}d
                </p>
                <p className="text-xs text-gray-500 font-medium">Avg Stage Aging</p>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 px-5 py-4 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-green-50 flex items-center justify-center flex-shrink-0">
                <CheckCircle className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <div className="flex items-baseline gap-2">
                  <p className="text-2xl font-bold text-green-600">{healthMetrics.healthyPercent}%</p>
                  <p className="text-sm font-semibold text-red-500">{healthMetrics.criticalPercent}% âš </p>
                </div>
                <p className="text-xs text-gray-500 font-medium">Healthy Â· Critical</p>
              </div>
            </div>
          </div>

          {/* Bottleneck indicator â€” only show if there is one */}
          {healthMetrics.bottleneckStage !== 'None' && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-3">
              <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <p className="text-sm text-amber-800">
                <span className="font-semibold">Bottleneck detected:</span> <span className="font-bold">{healthMetrics.bottleneckStage}</span> has {healthMetrics.maxAgingCount} candidate{healthMetrics.maxAgingCount !== 1 ? 's' : ''} aging &gt;7 days.
              </p>
            </div>
          )}

          {/* Filters Bar */}
          <div className="bg-white p-4 rounded-xl border border-gray-200">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex-1 min-w-[200px] relative">
                  <input
                    type="text"
                    placeholder="Search candidates..."
                    className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <Search className="absolute left-3 top-2.5 text-gray-400 w-4 h-4" />
                </div>
                <select
                  className="bg-white border border-gray-200 text-gray-700 text-sm font-medium rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500 min-w-[140px]"
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value)}
                >
                  <option value="">All Stages</option>
                  {ALL_STAGES.map(stage => (
                    <option key={stage} value={stage}>{stageDisplayName(stage)}</option>
                  ))}
                </select>
                <select
                  className="bg-white border border-gray-200 text-gray-700 text-sm font-medium rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500 min-w-[160px]"
                  value={auditFilters.size === 1 ? Array.from(auditFilters)[0] : ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAuditFilters(val ? new Set([val]) : new Set());
                  }}
                >
                  <option value="">All Candidates</option>
                  <optgroup label="Issues">
                    <option value="critical">Critical Issues</option>
                    <option value="missing-feedback">Missing Feedback</option>
                    <option value="assignment-gap">Unassigned</option>
                    <option value="no-owner">No Owner</option>
                  </optgroup>
                  <optgroup label="Aging">
                    <option value="aging-7">Aging &gt; 7 days</option>
                    <option value="sla-exceeded">SLA Exceeded</option>
                  </optgroup>
                  <optgroup label="Status">
                    <option value="on-hold">On Hold</option>
                    <option value="rejected">Rejected</option>
                    <option value="healthy">Healthy Only</option>
                  </optgroup>
                </select>
                {(searchQuery || stageFilter || auditFilters.size > 0) && (
                  <button
                    onClick={() => { setSearchQuery(''); setStageFilter(''); setAuditFilters(new Set()); setAgingFilter(null); }}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-800 px-2 py-1.5 rounded-lg hover:bg-blue-50 transition-colors whitespace-nowrap"
                  >
                    Clear {auditFilters.size > 0 ? `(${auditFilters.size})` : ''}
                  </button>
                )}
              </div>
              {auditFilters.size > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  {Array.from(auditFilters).map(f => (
                    <span key={f} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs font-medium">
                      {f.replace(/-/g, ' ')}
                      <button onClick={() => toggleAuditFilter(f)} className="hover:text-blue-900 ml-0.5">Ã—</button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Minimal Enterprise Audit Table */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-[220px]">Candidate</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-[160px]">Stage</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-[160px]">Progress</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-[130px]">Recruiter</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-[90px]">Score</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-[150px]">Audit</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider w-[100px]">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-50">
                  {filteredCandidates.map((candidate, index) => {
                    const feedbackStatus = getFeedbackStatus(candidate);
                    const auditStatus = auditStatusMap.get(candidate.id) || getAuditStatus(candidate);

                    return (
                      <OptimizedCandidateRow
                        key={candidate.id}
                        candidate={candidate}
                        index={index}
                        boardStages={BOARD_STAGES}
                        auditStatus={auditStatus}
                        feedbackStatus={feedbackStatus}
                        onViewProfile={onViewProfile}
                        onRowClick={(candidate) => {
                          // Go directly to profile instead of opening timeline drawer
                          onViewProfile(candidate.id);
                        }}
                      />
                    );
                  })}
                </tbody>
              </table>
              {filteredCandidates.length === 0 && (
                <div className="py-16 flex flex-col items-center justify-center text-gray-400">
                  <Search className="w-8 h-8 opacity-30 mb-2" />
                  <p className="text-sm">
                    {searchQuery || stageFilter ? 'No candidates match your filters' : 'No candidates found'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {/* Single Candidate Status Modal */}


      {/* Bulk Move Confirmation Modal */}

      {/* Pipeline Warning Modal */}
      {warningModal?.show && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Gradient header */}
            <div className={`px-6 py-5 ${warningModal.type === 'recruiter' ? 'bg-gradient-to-r from-amber-500 to-orange-500' : warningModal.type === 'generic' ? 'bg-gradient-to-r from-red-500 to-rose-600' : 'bg-gradient-to-r from-blue-600 to-indigo-600'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0">
                  {warningModal.type === 'recruiter' ? (
                    <AlertCircle className="w-5 h-5 text-white" />
                  ) : (
                    <Users className="w-5 h-5 text-white" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">
                    {warningModal.type === 'recruiter' ? 'Recruiter Required' : warningModal.type === 'generic' ? 'Permission Denied' : 'HM Approval Required'}
                  </h3>
                  {warningModal.candidateName && (
                    <p className="text-xs text-white/80 mt-0.5">{warningModal.candidateName}</p>
                  )}
                </div>
              </div>
            </div>
            {/* Body */}
            <div className="px-6 py-5">
              <p className="text-sm text-gray-700 leading-relaxed">{warningModal.message}</p>
            </div>
            {/* Footer */}
            <div className="px-6 pb-5 flex justify-end">
              <button
                onClick={() => setWarningModal(null)}
                className={`px-5 py-2 rounded-lg text-sm font-medium text-white transition-all ${warningModal.type === 'recruiter' ? 'bg-amber-500 hover:bg-amber-600' : warningModal.type === 'generic' ? 'bg-red-500 hover:bg-red-600' : 'bg-blue-600 hover:bg-blue-700'}`}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HM Review Modal - REPLACED WITH NEW COMPONENT */}
      <HMReviewModal
        show={showHMReviewModal}
        candidate={selectedCandidateForHMReview}
        onClose={() => {
          setShowHMReviewModal(false);
          setSelectedCandidateForHMReview(null);
        }}
        onSubmit={handleHMReviewSubmit}
        isSubmitting={isHMSubmitting}
      />

      {/* Board Assignment Score Popup */}
      {showBoardScorePopup && boardScoreCandidate && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-80">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-gray-900">Assignment Score</h3>
                <p className="text-xs text-gray-500 mt-0.5">{boardScoreCandidate.name}</p>
              </div>
              <button onClick={() => { setShowBoardScorePopup(false); setBoardPendingScore(''); }} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mb-4">
              <label className="block text-xs font-medium text-gray-600 mb-1.5">Score (0 â€“ 100)</label>
              <input
                type="number" min="0" max="100"
                value={boardPendingScore}
                onChange={e => setBoardPendingScore(e.target.value)}
                placeholder="e.g. 78"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                autoFocus
                onKeyDown={e => e.key === 'Enter' && saveBoardAssignmentScore()}
              />
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setShowBoardScorePopup(false); setBoardPendingScore(''); }} className="flex-1 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50">Cancel</button>
              <button onClick={saveBoardAssignmentScore} disabled={boardSavingScore || !boardPendingScore}
                className="flex-1 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-1.5">
                {boardSavingScore ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                Save Score
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Board Test Link Modal */}
      {showBoardTestLink && boardTestLinkCandidate && (
        <TestLinkScheduler
          isOpen={showBoardTestLink}
          onClose={() => { setShowBoardTestLink(false); setBoardTestLinkCandidate(null); }}
          candidate={{ id: boardTestLinkCandidate.id, name: boardTestLinkCandidate.name, email: (boardTestLinkCandidate as any).email || '' }}
          jobTitle={(boardTestLinkCandidate as any).jobTitle || 'Position'}
          jobId={jobId || ''}
          onSendSuccess={() => { setShowBoardTestLink(false); setBoardTestLinkCandidate(null); }}
        />
      )}

      {/* Board success toast */}
      {boardToast && (
        <div className="fixed top-5 right-5 z-[200] flex items-center gap-2.5 px-4 py-3 bg-green-600 text-white rounded-xl shadow-xl text-sm font-semibold animate-in slide-in-from-top-2 duration-300">
          <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
          {boardToast}
        </div>
      )}
      {showHMFeedbackModal && selectedCandidateForFeedback && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom duration-500">
            <div className="px-6 py-4 border-b border-gray-100">
              <h3 className="text-lg font-semibold text-gray-900">HM Review Feedback</h3>
            </div>

            <div className="p-6 space-y-6">
              {/* Candidate Information */}
              <div className="bg-gray-50 rounded-lg px-4 py-3">
                <p className="text-sm font-semibold text-gray-900">{selectedCandidateForFeedback.name}</p>
                {selectedCandidateForFeedback.jobTitle && (
                  <p className="text-xs text-gray-500 mt-0.5">{selectedCandidateForFeedback.jobTitle}</p>
                )}
              </div>

              {/* Review Status */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Review Status</label>
                <div className="p-3 bg-gray-50 rounded-lg border border-gray-200">
                  {selectedCandidateForFeedback.hmReview?.hmDecision === 'Approve' && (
                    <span className="inline-flex px-3 py-1.5 rounded-lg text-sm font-semibold bg-green-100 text-green-800 border border-green-200">
                      Approved
                    </span>
                  )}
                  {selectedCandidateForFeedback.hmReview?.hmDecision === 'Reject' && (
                    <span className="inline-flex px-3 py-1.5 rounded-lg text-sm font-semibold bg-red-100 text-red-800 border border-red-200">
                      Rejected
                    </span>
                  )}
                  {selectedCandidateForFeedback.hmReview?.hmDecision === 'On Hold' && (
                    <span className="inline-flex px-3 py-1.5 rounded-lg text-sm font-semibold bg-blue-100 text-blue-800 border border-blue-200">
                      On Hold
                    </span>
                  )}
                </div>
              </div>

              {/* Review Details */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Reviewed By</label>
                  <p className="text-sm text-gray-900">{selectedCandidateForFeedback.hmReview?.reviewedBy || selectedCandidateForFeedback.hiringManager || 'Not Assigned'}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Reviewed On</label>
                  <p className="text-sm text-gray-900">{selectedCandidateForFeedback.hmReview?.reviewedOn || 'N/A'}</p>
                </div>
              </div>

              {/* Feedback Content */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Feedback</label>
                <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 min-h-[100px]">
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">
                    {selectedCandidateForFeedback.hmReview?.hmFeedback || 'No feedback provided.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Close Button */}
            <div className="px-6 py-4 border-t border-gray-100">
              <button
                onClick={() => {
                  setShowHMFeedbackModal(false);
                  setSelectedCandidateForFeedback(null);
                }}
                className="w-full px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stage Timeline Drawer */}
      {showTimelineDrawer && selectedCandidateTimeline && (
        <div className="fixed inset-0 z-[100] flex items-center justify-end animate-in fade-in duration-300">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-gray-900/40 backdrop-blur-sm"
            onClick={() => {
              setShowTimelineDrawer(false);
              setSelectedCandidateTimeline(null);
            }}
          ></div>

          {/* Drawer */}
          <div className="relative w-full max-w-2xl h-full bg-white shadow-2xl animate-in slide-in-from-right duration-500 flex flex-col">
            {/* Header */}
            <div className="px-6 py-5 border-b border-gray-200 bg-gradient-to-r from-blue-50 to-white">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-4">
                  <img
                    src={`https://i.pravatar.cc/150?u=${selectedCandidateTimeline.id}`}
                    className="w-14 h-14 rounded-full border-2 border-blue-200"
                    alt={selectedCandidateTimeline.name}
                  />
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900">{selectedCandidateTimeline.name}</h2>
                    <p className="text-sm text-gray-600">{selectedCandidateTimeline.jobTitle || 'AI Lead'}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-gray-500">Applied: {selectedCandidateTimeline.appliedDate}</span>
                      <span className="text-xs text-gray-400">Â·</span>
                      <span className={`text-xs font-medium ${selectedCandidateTimeline.aging > 14 ? 'text-red-600' :
                        selectedCandidateTimeline.aging > 7 ? 'text-orange-600' :
                          'text-gray-600'
                        }`}>
                        {selectedCandidateTimeline.aging}d in current stage
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowTimelineDrawer(false);
                    setSelectedCandidateTimeline(null);
                  }}
                  className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Timeline Content */}
            <div className="flex-1 overflow-y-auto px-6 py-6">
              <div className="space-y-1">
                {/* Active Stages Section */}
                <div className="mb-6">
                  <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4">Active Pipeline</h3>

                  {BOARD_STAGES.filter(stage => !TERMINAL_OUTCOMES.includes(stage)).map((stage, index) => {
                    const stageStatus = getStageStatus(stage, selectedCandidateTimeline);
                    const stageHistory = generateMockStageHistory(selectedCandidateTimeline);
                    const stageData = stageHistory.find(h => h.stage === stage);
                    const isLast = index === BOARD_STAGES.filter(s => !TERMINAL_OUTCOMES.includes(s)).length - 1;

                    return (
                      <div key={stage} className="relative">
                        {/* Timeline Line */}
                        {!isLast && (
                          <div className={`absolute left-[15px] top-8 bottom-0 w-0.5 ${stageStatus === 'completed' ? 'bg-green-300' :
                            stageStatus === 'current' ? 'bg-blue-300' :
                              stageStatus === 'skipped' ? 'bg-red-200' :
                              stageStatus === 'not-visited' ? 'bg-amber-200' :
                                'bg-gray-200'
                            }`}></div>
                        )}

                        {/* Stage Item */}
                        <div className={`relative flex gap-4 pb-6 ${stageStatus === 'current' ? 'bg-blue-50/50 -mx-4 px-4 py-3 rounded-lg' : ''
                          }`}>
                          {/* Stage Icon */}
                          <div className={`relative z-10 flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all ${stageStatus === 'completed'
                            ? 'bg-green-100 border-green-400 text-green-700' :
                            stageStatus === 'current'
                              ? 'bg-blue-100 border-blue-400 text-blue-700 ring-4 ring-blue-100' :
                              stageStatus === 'skipped'
                                ? 'bg-red-50 border-red-300 text-red-600' :
                              stageStatus === 'not-visited'
                                ? 'bg-amber-50 border-amber-300 text-amber-600' :
                                'bg-gray-50 border-gray-300 text-gray-400'
                            }`}>
                            {stageStatus === 'completed' && <Check className="w-4 h-4" />}
                            {stageStatus === 'current' && <div className="w-2 h-2 rounded-full bg-blue-600 animate-pulse"></div>}
                            {stageStatus === 'skipped' && <X className="w-4 h-4" />}
                            {stageStatus === 'not-visited' && <div className="w-2 h-2 rounded-full bg-amber-400"></div>}
                            {stageStatus === 'pending' && <div className="w-2 h-2 rounded-full bg-gray-300"></div>}
                          </div>

                          {/* Stage Content */}
                          <div className="flex-1 min-w-0">
                            {/* Stage Name & Status */}
                            <div className="flex items-start justify-between gap-2 mb-1">
                              <div>
                                <h4 className={`text-sm font-semibold ${stageStatus === 'current' ? 'text-blue-900' :
                                  stageStatus === 'completed' ? 'text-gray-900' :
                                    stageStatus === 'skipped' ? 'text-red-700' :
                                    stageStatus === 'not-visited' ? 'text-amber-700' :
                                      'text-gray-500'
                                  }`}>
                                  {stageDisplayName(stage)}
                                </h4>
                                {stageStatus === 'current' && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-medium rounded border border-blue-200 mt-1">
                                    Current Stage
                                  </span>
                                )}
                                {stageStatus === 'not-visited' && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-medium rounded mt-1">
                                    Not Visited Yet
                                  </span>
                                )}
                                {stageStatus === 'skipped' && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 text-[10px] font-medium rounded border border-red-200 mt-1">
                                    Skipped
                                  </span>
                                )}
                              </div>

                              {stageData && stageStatus !== 'pending' && (
                                <span className="text-[10px] text-gray-500 whitespace-nowrap">
                                  {stageData.duration}d
                                </span>
                              )}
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
                                    <LucideUser className="w-3 h-3" />
                                    <span>{stageData.movedBy}</span>
                                  </div>
                                </div>

                                {/* Score */}
                                {stageData.score && (
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs text-gray-500">Score:</span>
                                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${stageData.score >= 80 ? 'bg-green-50 text-green-700 border border-green-200' :
                                      stageData.score >= 60 ? 'bg-yellow-50 text-yellow-700 border border-yellow-200' :
                                        'bg-red-50 text-red-700 border border-red-200'
                                      }`}>
                                      {stageData.score}%
                                    </span>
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
                              <p className="text-xs text-amber-600 mt-1">Not visited yet â€” can be visited later</p>
                            )}

                            {/* Skipped State Message */}
                            {stageStatus === 'skipped' && (
                              <p className="text-xs text-red-600 mt-1">This stage was skipped in the process</p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Terminal Outcomes Section */}
                <div className="pt-4 border-t-2 border-gray-300">
                  <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4">Terminal Outcomes</h3>

                  {TERMINAL_OUTCOMES.map((stage, index) => {
                    const stageStatus = getStageStatus(stage, selectedCandidateTimeline);
                    const isActive = stage === selectedCandidateTimeline.stage;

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
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 text-[10px] font-medium rounded border border-red-200 mt-1">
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
                {selectedCandidateTimeline.status === CandidateStatus.ON_HOLD && (
                  <div className="mt-4 p-4 bg-blue-50 border-2 border-blue-200 rounded-lg">
                    <div className="flex items-center gap-2 mb-2">
                      <AlertCircle className="w-5 h-5 text-blue-600" />
                      <h4 className="text-sm font-semibold text-blue-900">On Hold</h4>
                    </div>
                    <p className="text-xs text-blue-700">
                      {selectedCandidateTimeline.onHoldReason || 'This candidate\'s application is currently on hold.'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-200 bg-gray-50">
              <div className="flex items-center justify-between">
                <div className="text-xs text-gray-500">
                  Read-only timeline view
                </div>
                <button
                  onClick={() => onViewProfile(selectedCandidateTimeline.id)}
                  className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-all flex items-center gap-2"
                >
                  <Eye className="w-4 h-4" />
                  View Full Profile
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== STAGE JUMP MODAL ==================== */}
      <StageJumpModal
        show={showStageJumpModal}
        candidates={selectedCandidatesForJump}
        direction={jumpDirection}
        targetStage={targetJumpStage}
        feedback={jumpFeedback}
        availableStages={
          selectedCandidatesForJump.length > 0
            ? jumpDirection === 'forward'
              ? getAvailableForwardStages(selectedCandidatesForJump[0])
              : getAvailableBackwardStages(selectedCandidatesForJump[0])
            : []
        }
        assignmentScore={jumpAssignmentScore}
        onAssignmentScoreChange={setJumpAssignmentScore}
        stageAssignees={targetJumpStage ? getStageAssignees(targetJumpStage) : stageAssignees}
        selectedAssigneeIds={selectedAssigneeIds}
        onAssigneeToggle={(id) => setSelectedAssigneeIds(prev =>
          prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        )}
        onClose={() => {
          setShowStageJumpModal(false);
          setSelectedCandidatesForJump([]);
          setTargetJumpStage(null);
          setJumpFeedback('');
          setJumpAssignmentScore('');
          setSelectedAssigneeIds([]);
        }}
        onTargetStageChange={(stage) => {
          setTargetJumpStage(stage);
          // Update assignees when stage changes
          setStageAssignees(getStageAssignees(stage));
          setSelectedAssigneeIds([]);
        }}
        onFeedbackChange={setJumpFeedback}
        onExecute={executeStageJump}
      />

      {/* ==================== FEEDBACK REVIEW MODAL ==================== */}
      <FeedbackReviewModal
        show={showFeedbackReviewModal}
        candidate={selectedFeedbackCandidate}
        stage={selectedFeedbackStage}
        feedbackData={
          selectedFeedbackCandidate && selectedFeedbackStage
            ? getStageFeedback(selectedFeedbackCandidate, selectedFeedbackStage)
            : { exists: false, feedback: '', isEmpty: true }
        }
        stageHistory={selectedFeedbackCandidate?.stageHistory}
        onClose={() => {
          setShowFeedbackReviewModal(false);
          setSelectedFeedbackCandidate(null);
          setSelectedFeedbackStage(null);
        }}
      />

{/* ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ Recruiter Assign Modal ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ï¿½ */}
      {showAssignModal && assignModalCandidate && (() => {
        const isAdminOrSuper = ['Admin', 'SuperAdmin', 'admin', 'superadmin'].includes(currentUser?.role || '');
        const isRecruiter = ['Recruiter', 'recruiter'].includes(currentUser?.role || '');
        const assignedList = getAssignedRecruiters(assignModalCandidate);
        const jobRecruiters = getJobRecruiters();

        const handleSelfAssign = async () => {
          if (!jobId || !currentUser?.id) return;
          setAssigningInProgress(true);
          try {
            const success = await assignRecruiterToCandidate(
              assignModalCandidate.id,
              Number(currentUser.id),
              currentUser.name || currentUser.email || 'Unknown',
              currentUser.role || 'Recruiter',
              'self'
            );
            
            if (success) {
              onAssignmentChange?.();
              setShowAssignModal(false);
              setAssignModalCandidate(null);
            } else {
              alert('Failed to assign recruiter. Please try again.');
            }
          } catch (e) {
            alert('Network error. Please try again.');
          } finally {
            setAssigningInProgress(false);
          }
        };

        const handleAdminAssign = async () => {
          if (!jobId || !assignDropdownRecruiterId) return;
          setAssigningInProgress(true);
          try {
            const selectedRecruiter = jobRecruiters.find(r => String(r.id) === assignDropdownRecruiterId);
            if (!selectedRecruiter) {
              alert('Please select a valid recruiter.');
              setAssigningInProgress(false);
              return;
            }

            // Determine assignment method: if admin is assigning themselves, it's 'self', otherwise 'admin'
            const assignmentMethod = Number(currentUser?.id) === selectedRecruiter.id ? 'self' : 'admin';

            const success = await assignRecruiterToCandidate(
              assignModalCandidate.id,
              selectedRecruiter.id,
              selectedRecruiter.name,
              'Recruiter',
              assignmentMethod
            );
            
            if (success) {
              onAssignmentChange?.();
              setShowAssignModal(false);
              setAssignModalCandidate(null);
              setAssignDropdownRecruiterId('');
            } else {
              alert('Failed to assign recruiter. Please try again.');
            }
          } catch (e) {
            alert('Network error. Please try again.');
          } finally {
            setAssigningInProgress(false);
          }
        };

        return (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
              {/* Header */}
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">
                    {getRecruiterDisplay(assignModalCandidate).hasRecruiter ? "Edit Recruiter" : "Assign Recruiter"}
                  </h2>
                  <p className="text-sm text-gray-500 mt-0.5">{assignModalCandidate.name}</p>
                </div>
                <button onClick={() => { setShowAssignModal(false); setAssignModalCandidate(null); }} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Current assignment display */}
              {assignedList.length > 0 && (
                <div className="mb-4 p-3 bg-blue-50 border border-blue-100 rounded-xl">
                  <p className="text-xs font-semibold text-blue-700 mb-2">Currently Assigned</p>
                  <div className="flex flex-wrap gap-2">
                    {assignedList.map(r => (
                      <span key={r.recruiterId} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-blue-200 rounded-full text-xs font-medium text-blue-800">
                        <div className="w-4 h-4 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center">
                          {r.recruiterName.charAt(0).toUpperCase()}
                        </div>
                        {r.recruiterName}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* All candidates visible to all roles ï¿½ï¿½ visibility note */}
              <p className="text-xs text-gray-400 mb-4 flex items-center gap-1">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-gray-300"></span>
                All team members can see every candidate in the pipeline
              </p>

              {/* Recruiter: self-assign only */}
              {(isRecruiter || (!isAdminOrSuper)) && (
                <div className="space-y-3">
                  <div className="p-4 border border-gray-200 rounded-xl bg-gray-50">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
                        {(currentUser?.name || 'U').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{currentUser?.name || 'You'}</p>
                        <p className="text-xs text-gray-500 capitalize">{currentUser?.role || 'Recruiter'}</p>
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={handleSelfAssign}
                    disabled={assigningInProgress}
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {assigningInProgress ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    Assign to Me
                  </button>
                </div>
              )}

              {/* Admin / SuperAdmin: dropdown to pick any recruiter */}
              {isAdminOrSuper && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1.5">Select Recruiter</label>
                    <div className="relative">
                      {/* Custom dropdown trigger */}
                      <button
                        type="button"
                        onClick={() => { setAssignDropdownOpen(v => !v); setAssignDropdownSearch(''); }}
                        className="w-full flex items-center justify-between px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white hover:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                      >
                        <span className={assignDropdownRecruiterId ? 'text-gray-900 font-medium' : 'text-gray-400'}>
                          {assignDropdownRecruiterId
                            ? jobRecruiters.find(r => String(r.id) === assignDropdownRecruiterId)?.name || 'Select recruiter'
                            : 'Choose a recruiter'}
                        </span>
                        <svg className={`w-4 h-4 text-gray-400 transition-transform ${assignDropdownOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>

                      {/* Dropdown panel */}
                      {assignDropdownOpen && (
                        <div className="absolute z-20 top-full mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden">
                          {/* Search */}
                          <div className="p-2 border-b border-gray-100">
                            <div className="relative">
                              <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                              </svg>
                              <input
                                autoFocus
                                type="text"
                                value={assignDropdownSearch}
                                onChange={e => setAssignDropdownSearch(e.target.value)}
                                placeholder="Search recruitersâ€¦"
                                className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-400 focus:border-blue-400 outline-none"
                              />
                            </div>
                          </div>
                          {/* Options */}
                          <div className="max-h-48 overflow-y-auto">
                            {jobRecruiters
                              .filter(r => r.name.toLowerCase().includes(assignDropdownSearch.toLowerCase()))
                              .map(r => (
                                <button
                                  key={r.id}
                                  type="button"
                                  onClick={() => { setAssignDropdownRecruiterId(String(r.id)); setAssignDropdownOpen(false); setAssignDropdownSearch(''); }}
                                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm hover:bg-blue-50 transition-colors ${String(r.id) === assignDropdownRecruiterId ? 'bg-blue-50' : ''}`}
                                >
                                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
                                    {r.name.charAt(0).toUpperCase()}
                                  </div>
                                  <span className={`flex-1 text-left ${String(r.id) === assignDropdownRecruiterId ? 'font-semibold text-blue-700' : 'text-gray-800'}`}>{r.name}</span>
                                  {String(r.id) === assignDropdownRecruiterId && (
                                    <Check className="w-4 h-4 text-blue-600 flex-shrink-0" />
                                  )}
                                </button>
                              ))}
                            {jobRecruiters.filter(r => r.name.toLowerCase().includes(assignDropdownSearch.toLowerCase())).length === 0 && (
                              <p className="text-xs text-gray-400 text-center py-4">No recruiters found</p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Selected recruiter preview card */}
                    {assignDropdownRecruiterId && (() => {
                      const r = jobRecruiters.find(r => String(r.id) === assignDropdownRecruiterId);
                      return r ? (
                        <div className="mt-2 flex items-center gap-3 p-3 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 rounded-xl">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
                            {r.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-900">{r.name}</p>
                            <p className="text-xs text-gray-500">Recruiter</p>
                          </div>
                        </div>
                      ) : null;
                    })()}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setShowAssignModal(false); setAssignModalCandidate(null); setAssignDropdownRecruiterId(''); setAssignDropdownOpen(false); }}
                      className="flex-1 py-2.5 border border-gray-200 text-gray-700 font-semibold rounded-xl hover:bg-gray-50 transition-colors text-sm"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleAdminAssign}
                      disabled={assigningInProgress || !assignDropdownRecruiterId}
                      className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm flex items-center justify-center gap-2"
                    >
                      {assigningInProgress ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                      Assign
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* â–ˆâ–ˆâ–ˆâ–ˆ Bulk Recruiter Assign Modal â–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆ */}
      {showBulkAssignRecruiterModal && (() => {
        const selectedCandidatesList = candidates.filter(c => selectedCandidates.has(c.id));
        const isAdminOrSuper = ['Admin', 'SuperAdmin', 'admin', 'superadmin'].includes(currentUser?.role || '');
        const jobRecruiters = getJobRecruiters();

        const handleBulkAssign = async () => {
          if (!jobId || !bulkAssignRecruiterId || selectedCandidatesList.length === 0) return;
          
          setBulkAssigningInProgress(true);
          try {
            const selectedRecruiter = jobRecruiters.find(r => String(r.id) === bulkAssignRecruiterId);
            if (!selectedRecruiter) {
              alert('Please select a valid recruiter.');
              setBulkAssigningInProgress(false);
              return;
            }

            // Determine assignment method
            const assignmentMethod = Number(currentUser?.id) === selectedRecruiter.id ? 'self' : 'admin';

            // Assign recruiter to all selected candidates
            const results = await Promise.all(
              selectedCandidatesList.map(candidate =>
                assignRecruiterToCandidate(
                  candidate.id,
                  selectedRecruiter.id,
                  selectedRecruiter.name,
                  'Recruiter',
                  assignmentMethod
                )
              )
            );

            const successCount = results.filter(r => r).length;
            
            if (successCount > 0) {
              onAssignmentChange?.();
              setShowBulkAssignRecruiterModal(false);
              setBulkAssignRecruiterId('');
              clearSelection();
              alert(`Successfully assigned recruiter to ${successCount} candidate${successCount > 1 ? 's' : ''}`);
            } else {
              alert('Failed to assign recruiter. Please try again.');
            }
          } catch (e) {
            alert('Network error. Please try again.');
          } finally {
            setBulkAssigningInProgress(false);
          }
        };

        return (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
              {/* Header */}
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">
                    {selectedCandidatesList.every(c => getRecruiterDisplay(c).hasRecruiter) 
                      ? "Edit Recruiter" 
                      : "Bulk Assign Recruiter"}
                  </h2>
                  <p className="text-sm text-gray-500 mt-0.5">
                    {selectedCandidatesList.length} candidate{selectedCandidatesList.length > 1 ? 's' : ''} selected
                  </p>
                </div>
                <button 
                  onClick={() => { setShowBulkAssignRecruiterModal(false); setBulkAssignRecruiterId(''); }} 
                  className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Selected candidates preview */}
              <div className="mb-4 p-3 bg-blue-50 border border-blue-100 rounded-xl max-h-32 overflow-y-auto">
                <p className="text-xs font-semibold text-blue-700 mb-2">Selected Candidates</p>
                <div className="space-y-1">
                  {selectedCandidatesList.slice(0, 5).map(c => (
                    <div key={c.id} className="text-xs text-blue-800 flex items-center gap-2">
                      <div className="w-4 h-4 rounded-full bg-blue-200 flex items-center justify-center text-[9px] font-bold">
                        {c.name.charAt(0).toUpperCase()}
                      </div>
                      {c.name}
                    </div>
                  ))}
                  {selectedCandidatesList.length > 5 && (
                    <p className="text-xs text-blue-600 italic">
                      +{selectedCandidatesList.length - 5} more...
                    </p>
                  )}
                </div>
              </div>

              {/* Recruiter selection */}
              {isAdminOrSuper && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1.5">Select Recruiter</label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => { setBulkAssignDropdownOpen(v => !v); setBulkAssignDropdownSearch(''); }}
                        className="w-full flex items-center justify-between px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white hover:border-green-400 focus:outline-none focus:ring-2 focus:ring-green-500 transition-all"
                      >
                        <span className={bulkAssignRecruiterId ? 'text-gray-900 font-medium' : 'text-gray-400'}>
                          {bulkAssignRecruiterId
                            ? jobRecruiters.find(r => String(r.id) === bulkAssignRecruiterId)?.name || 'Select recruiter'
                            : 'Choose a recruiter'}
                        </span>
                        <svg className={`w-4 h-4 text-gray-400 transition-transform ${bulkAssignDropdownOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                      {bulkAssignDropdownOpen && (
                        <div className="absolute z-20 top-full mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden">
                          <div className="p-2 border-b border-gray-100">
                            <div className="relative">
                              <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                              </svg>
                              <input
                                autoFocus
                                type="text"
                                value={bulkAssignDropdownSearch}
                                onChange={e => setBulkAssignDropdownSearch(e.target.value)}
                                placeholder="Search recruitersâ€¦"
                                className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-green-400 focus:border-green-400 outline-none"
                              />
                            </div>
                          </div>
                          <div className="max-h-48 overflow-y-auto">
                            {jobRecruiters
                              .filter(r => r.name.toLowerCase().includes(bulkAssignDropdownSearch.toLowerCase()))
                              .map(r => (
                                <button
                                  key={r.id}
                                  type="button"
                                  onClick={() => { setBulkAssignRecruiterId(String(r.id)); setBulkAssignDropdownOpen(false); setBulkAssignDropdownSearch(''); }}
                                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm hover:bg-green-50 transition-colors ${String(r.id) === bulkAssignRecruiterId ? 'bg-green-50' : ''}`}
                                >
                                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-green-500 to-emerald-600 text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
                                    {r.name.charAt(0).toUpperCase()}
                                  </div>
                                  <span className={`flex-1 text-left ${String(r.id) === bulkAssignRecruiterId ? 'font-semibold text-green-700' : 'text-gray-800'}`}>{r.name}</span>
                                  {String(r.id) === bulkAssignRecruiterId && (
                                    <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                                  )}
                                </button>
                              ))}
                            {jobRecruiters.filter(r => r.name.toLowerCase().includes(bulkAssignDropdownSearch.toLowerCase())).length === 0 && (
                              <p className="text-xs text-gray-400 text-center py-4">No recruiters found</p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    {bulkAssignRecruiterId && (() => {
                      const r = jobRecruiters.find(r => String(r.id) === bulkAssignRecruiterId);
                      return r ? (
                        <div className="mt-2 flex items-center gap-3 p-3 bg-gradient-to-r from-green-50 to-emerald-50 border border-green-100 rounded-xl">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-green-500 to-emerald-600 text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
                            {r.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-900">{r.name}</p>
                            <p className="text-xs text-gray-500">Recruiter</p>
                          </div>
                        </div>
                      ) : null;
                    })()}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setShowBulkAssignRecruiterModal(false); setBulkAssignRecruiterId(''); setBulkAssignDropdownOpen(false); }}
                      className="flex-1 py-2.5 border border-gray-200 text-gray-700 font-semibold rounded-xl hover:bg-gray-50 transition-colors text-sm"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleBulkAssign}
                      disabled={bulkAssigningInProgress || !bulkAssignRecruiterId}
                      className="flex-1 py-2.5 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm flex items-center justify-center gap-2"
                    >
                      {bulkAssigningInProgress ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                      Assign to All
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Action Reason Modal (Reject / Drop / Hold) */}
      {actionCandidate && actionType && (() => {
        const config = {
          Reject: {
            title: 'Reject Candidate',
            label: 'Rejection Reason',
            placeholder: 'Enter reason for rejection...',
            btnClass: 'bg-red-600 hover:bg-red-700 text-white',
            headerClass: 'bg-red-50 border-red-100',
            titleClass: 'text-red-700',
            borderClass: 'border-red-200',
            focusClass: 'focus:ring-red-400 focus:border-red-400',
          },
          Drop: {
            title: 'Drop Candidate',
            label: 'Drop Reason',
            placeholder: 'Enter reason for dropping...',
            btnClass: 'bg-gray-700 hover:bg-gray-800 text-white',
            headerClass: 'bg-gray-50 border-gray-100',
            titleClass: 'text-gray-800',
            borderClass: 'border-gray-200',
            focusClass: 'focus:ring-gray-400 focus:border-gray-400',
          },
          Hold: {
            title: 'Put on Hold',
            label: 'Hold Reason',
            placeholder: 'Enter reason for putting on hold...',
            btnClass: 'bg-amber-500 hover:bg-amber-600 text-white',
            headerClass: 'bg-amber-50 border-amber-100',
            titleClass: 'text-amber-700',
            borderClass: 'border-amber-200',
            focusClass: 'focus:ring-amber-400 focus:border-amber-400',
          },
        }[actionType];

        return (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
              {/* Header */}
              <div className={`px-6 py-4 border-b ${config.headerClass}`}>
                <h2 className={`text-base font-bold ${config.titleClass}`}>{config.title}</h2>
                <p className="text-sm text-gray-500 mt-0.5">{actionCandidate.name}</p>
              </div>
              {/* Body */}
              <div className="px-6 py-5">
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">{config.label}</label>
                <textarea
                  value={actionReason}
                  onChange={e => setActionReason(e.target.value)}
                  placeholder={config.placeholder}
                  rows={3}
                  className={`w-full border ${config.borderClass} rounded-xl px-3 py-2.5 text-sm text-gray-900 resize-none focus:outline-none focus:ring-2 ${config.focusClass} transition-all`}
                  autoFocus
                />
              </div>
              {/* Footer */}
              <div className="px-6 pb-5 flex gap-2">
                <button
                  onClick={() => { setActionCandidate(null); setActionType(null); setActionReason(''); }}
                  className="flex-1 py-2.5 border border-gray-200 text-gray-700 font-semibold rounded-xl hover:bg-gray-50 transition-colors text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmAction}
                  disabled={actionLoading}
                  className={`flex-1 py-2.5 font-semibold rounded-xl transition-colors text-sm disabled:opacity-50 ${config.btnClass}`}
                >
                  {actionLoading ? 'Processing...' : `Confirm ${actionType}`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Interview Scheduler â€” fills the main content area as an overlay */}
      {showInterviewScheduler && selectedCandidateForInterview && (
        <div className="fixed inset-0 z-50 bg-white flex flex-col">
          <InterviewScheduler
            isOpen={showInterviewScheduler}
            onClose={() => {
              setShowInterviewScheduler(false);
              setSelectedCandidateForInterview(null);
            }}
            candidate={{
              id: selectedCandidateForInterview.id,
              name: selectedCandidateForInterview.name,
              email: selectedCandidateForInterview.email,
              phone: selectedCandidateForInterview.phone
            }}
            jobTitle={selectedCandidateForInterview.jobTitle || 'Position'}
            jobId={jobId || ''}
            interviewStage={selectedCandidateForInterview.stage}
            onScheduleSuccess={() => {
              console.log('Interview scheduled successfully');
            }}
          />
        </div>
      )}

    </div>
  );
};

export default PipelineBoard;







