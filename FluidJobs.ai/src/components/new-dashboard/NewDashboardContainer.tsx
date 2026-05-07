import React, { useState, useEffect, useMemo, useCallback, memo, createContext, useContext } from 'react';
import { useNavigate, useParams, useBlocker } from 'react-router-dom';
import { ArrowLeft, BarChart3, Users, Kanban, TrendingUp, Settings, UserCircle, ChevronDown, Check, Sparkles } from 'lucide-react';

import AnalyticsWidget from './AnalyticsWidget';
import PipelineBoard from './PipelineBoard';
import CandidateTracker from './CandidateTracker';
import CandidateProfile from './CandidateProfile';
import RecruiterAnalytics from './RecruiterAnalytics';
import JobSettings from './JobSettings';
import ErrorBoundary from './ErrorBoundary';
import { ErrorToastContainer, useErrorHandler } from './ErrorHandler';
import { Candidate, InterviewStage, CandidateStatus } from './types';
import { CandidateService } from '../../services/candidateService';
import { useRealtime } from '../../hooks/useRealtime';

// Context for hoisting header actions
export interface DashboardHeaderContextType {
  setHeaderActions: (actions: React.ReactNode) => void;
}

export const DashboardHeaderContext = createContext<DashboardHeaderContextType>({
  setHeaderActions: () => { },
});

export const useDashboardHeader = () => useContext(DashboardHeaderContext);

interface NewDashboardContainerProps {
  onBack: () => void;
  isSidebarExpanded?: boolean;
  jobId?: string;
  jobTitle?: string;
}

// Memoized menu item component
const MenuItem = memo(({
  item,
  isActive,
  onClick
}: {
  item: { id: string; label: string; icon: any };
  isActive: boolean;
  onClick: () => void;
}) => (
  <button
    onClick={onClick}
    className={`flex items-center space-x-2 px-4 border-b-2 transition-colors h-full ${isActive
      ? 'border-blue-500 text-blue-600'
      : 'border-transparent text-gray-600 hover:text-gray-900'
      }`}
  >
    <item.icon className="w-4 h-4" />
    <span className="text-sm font-medium">{item.label}</span>
  </button>
));

MenuItem.displayName = 'MenuItem';

const NewDashboardContainer: React.FC<NewDashboardContainerProps> = ({ onBack, isSidebarExpanded = false, jobId: propJobId, jobTitle }) => {
  const { view, jobSlug, candidateId: urlCandidateId } = useParams<{ view: string; jobSlug: string; candidateId: string }>();
  // If view is not present in URL, default to 'executive-summary'
  const activeView = view || (urlCandidateId ? 'candidate-tracker' : 'executive-summary');

  // Role overriding logic
  const originalUser = useMemo(() => {
    return JSON.parse(sessionStorage.getItem('fluidjobs_user') || localStorage.getItem('superadmin') || '{}');
  }, []);
  const originalRole = originalUser?.role?.toLowerCase() || 'recruiter';

  // Restrict views based on effective role
  const isLimitedView = false; // Removed interviewer restriction - they can see all tabs
  const isJobSettingsReadOnly = originalRole === 'interviewer' || originalRole === 'sales' || originalRole === 'hr';
  const isPipelineReadOnly = originalRole === 'sales';

  const navigate = useNavigate();

  // Extract ID from slug (format: id-title-slug or just id)
  // If propJobId is provided (from parent), check if it's a slug or ID.
  const effectiveJobId = useMemo(() => {
    const rawId = propJobId || jobSlug || '';
    // Try to extract ID from start of string (e.g. "42-ai-lead" -> "42")
    const match = rawId.match(/^(\d+)/);
    return match ? match[1] : rawId;
  }, [propJobId, jobSlug]);


  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [headerActions, setHeaderActions] = useState<React.ReactNode>(null);
  // Pipeline view mode — lifted here so toggle persists across tab switches
  const [pipelineViewMode, setPipelineViewMode] = useState<'board' | 'list'>('board');

  const { errors, addError, clearErrors } = useErrorHandler();

  // Memoized constants
  // Job Info State
  const [jobInfo, setJobInfo] = useState({
    title: jobTitle || 'Loading...',
    domain: 'Software Development',
    workType: 'Remote',
    schedule: 'Full-time',
    status: 'Active',
    icon: jobTitle ? jobTitle.substring(0, 2).toUpperCase() : 'JO'
  });

  const [jobStages, setJobStages] = useState<any[]>([]);
  // Team assignments for job — used to display assigned member on pipeline cards
  const [jobTeamAssignments, setJobTeamAssignments] = useState<Record<string, string[]>>({});
  // IDs of recruiters assigned to this job (from assigned_recruiters column)

  // For interviewers and HR: compute which stages they are assigned to in this job
  // teamAssignments keys are userIds, values are arrays of stage slugs
  const interviewerAssignedStages = useMemo(() => {
    // null = no restriction (Admin, Recruiter, SuperAdmin)
    if (!['interviewer', 'hr'].includes(originalRole)) return null;
    const userId = String(originalUser?.id || '');
    if (!userId) return [];
    
    const responsibilitySlugs = jobTeamAssignments[userId] || [];
    
    // Map responsibility slugs back to actual stage names
    const RESPONSIBILITY_TO_STAGE: Record<string, string> = {
      'cv_shortlist_reviewer': 'CV Shortlist',
      'cv_shortlist': 'CV Shortlist',
      'hiring_manager': 'HM Review',
      'hm_review': 'HM Review',
      'assignment_reviewer': 'Assignment',
      'assignment': 'Assignment',
      'l1_technical_interviewer': 'L1 Technical',
      'l1_technical': 'L1 Technical',
      'l2_technical_interviewer': 'L2 Technical',
      'l2_technical': 'L2 Technical',
      'l3_technical_interviewer': 'L3 Technical',
      'l3_technical': 'L3 Technical',
      'l4_technical_interviewer': 'L4 Technical',
      'l4_technical': 'L4 Technical',
      'hr_round': 'HR Round',
      'management_round': 'Management Round',
      'final_decision_maker': 'Management Round',
      'screening': 'Screening',
    };
    
    // Convert slugs to stage names and remove duplicates
    const stageNames = responsibilitySlugs
      .map(slug => RESPONSIBILITY_TO_STAGE[slug])
      .filter(Boolean);
    
    return Array.from(new Set(stageNames));
  }, [originalRole, originalUser, jobTeamAssignments]);
  const [jobAssignedRecruiterIds, setJobAssignedRecruiterIds] = useState<number[]>([]);
  // Recruiter assignments per candidate: { [candidateId]: [{recruiterId, recruiterName}] }
  const [candidateAssignments, setCandidateAssignments] = useState<Record<string, { recruiterId: number; recruiterName: string }[]>>({});

  // Fetch job details — exposed as callback so JobSettings can trigger a refresh after saving stages
  const fetchJobDetails = useCallback(async () => {
    if (!effectiveJobId) return;
    try {
      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token');
      const response = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/${effectiveJobId}`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      if (response.ok) {
        const data = await response.json();
        setJobInfo(prev => ({
          ...prev,
          title: data.title || prev.title,
          status: data.status || prev.status,
          domain: data.job_domain || data.industry || prev.domain,
          workType: data.mode_of_job || data.location || prev.workType,
          schedule: data.job_type || data.employmentType || prev.schedule,
          icon: (data.title || 'JO').substring(0, 2).toUpperCase()
        }));

        if (data.stages || data.interview_stages) {
          setJobStages(data.stages || data.interview_stages);
        }
        // Store assigned recruiter IDs so PipelineBoard can filter the dropdown
        if (Array.isArray(data.assigned_recruiters)) {
          setJobAssignedRecruiterIds(data.assigned_recruiters.map(Number));
        }
        // Load team assignments for pipeline card display
        if (data.team_assignments && typeof data.team_assignments === 'object') {
          setJobTeamAssignments(data.team_assignments);
        }
      }
    } catch (error) {
      console.error('Error fetching job details:', error);
    }
  }, [effectiveJobId]);

  useEffect(() => {
    fetchJobDetails();
  }, [fetchJobDetails]);

  const menuItems = useMemo(() => {
    // All roles can see all tabs now (Interviewer and Sales in read-only mode)
    return [
      { id: 'executive-summary', label: 'Executive Summary', icon: BarChart3 },
      { id: 'hiring-pipeline', label: 'Hiring Pipeline', icon: Kanban },
      { id: 'candidate-tracker', label: 'Candidate Tracker', icon: Users },
      { id: 'interview-analytics', label: 'Recruiter Analytics', icon: TrendingUp },
      { id: 'job-settings', label: 'Job Settings', icon: Settings }
    ]
  }, []);

  // If role changes to limited and current view is not allowed, redirect
  useEffect(() => {
    if (isLimitedView && activeView !== 'hiring-pipeline' && activeView !== 'profile') {
      handleMenuClick('hiring-pipeline');
    }
  }, [isLimitedView, activeView]);

  const mapStageToBoard = useCallback((currentStage: string): string => {
    return currentStage;
  }, []);

  // Compute real aging in days from appliedDate
  const computeAging = useCallback((appliedDate: string | Date | undefined): number => {
    if (!appliedDate) return 0;
    const applied = new Date(appliedDate);
    if (Number.isNaN(applied.getTime())) return 0;
    return Math.max(0, Math.floor((Date.now() - applied.getTime()) / (1000 * 60 * 60 * 24)));
  }, []);

  // Memoized pipeline candidates — assignedRecruiters come directly from the backend (by-job endpoint)
  // candidateAssignments map is used as an override after a fresh assign action
  const pipelineCandidates = useMemo(() => {
    return candidates.map(candidate => {
      // Derive hmReview from stageHistory if not already set
      const stageHistory: any[] = (candidate as any).stageHistory || [];
      const hmEntry = stageHistory.find((e: any) => e.type === 'hm_decision');
      const derivedHmReview = hmEntry
        ? {
            reviewStatus: 'Reviewed' as const,
            hmDecision: hmEntry.hmDecision as 'Approve' | 'Reject' | 'On Hold',
            hmFeedback: hmEntry.hmNotes || hmEntry.reason || '',
            reviewedBy: hmEntry.changedBy || 'Hiring Manager',
            reviewedOn: hmEntry.timestamp ? new Date(hmEntry.timestamp).toLocaleString() : '',
          }
        : candidate.hmReview;

      return {
        ...candidate,
        stage: mapStageToBoard(candidate.currentStage),
        status: candidate.isOnHold ? CandidateStatus.ON_HOLD : CandidateStatus.ACTIVE,
        aging: computeAging(candidate.appliedDate),
        assignmentScore: candidate.assignmentScore ?? undefined,
        interviewer: null,
        interviewNote: null,
        hiringManager: candidate.hiringManager || 'Not Assigned',
        // Prefer live candidateAssignments map (updated after assign action), fall back to what came from DB
        assignedRecruiters: candidateAssignments[String(candidate.id)] ?? (candidate as any).assignedRecruiters ?? [],
        hmReview: derivedHmReview,
      };
    });
  }, [candidates, mapStageToBoard, computeAging, candidateAssignments]);

  // Memoized fetch functions
  const fetchUsers = useCallback(async () => {
    try {
      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
      const response = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/admin/users`, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        // /api/admin/users returns a plain array directly
        const userList = Array.isArray(data) ? data : (data.users || []);
        if (userList.length > 0) {
          setUsers(userList);
        }
      }
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  }, []);

  const fetchAssignments = useCallback(async () => {
    if (!effectiveJobId) return;
    try {
      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
      
      // Fetch pipeline stages which includes recruiter info in stage_history
      const pipelineRes = await fetch(
        `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/pipeline-stages/${effectiveJobId}`,
        { headers: token ? { 'Authorization': `Bearer ${token}` } : {} }
      );
      
      if (pipelineRes.ok) {
        const pipelineData = await pipelineRes.json();
        if (pipelineData.success && Array.isArray(pipelineData.stages)) {
          // Build assignment map from stage history which includes recruiter info
          const map: Record<string, { recruiterId: number; recruiterName: string }[]> = {};
          
          pipelineData.stages.forEach((stage: any) => {
            const candidateId = String(stage.candidate_id);
            
            // Check stage_history for recruiter info (most recent entry)
            if (stage.stage_history && Array.isArray(stage.stage_history) && stage.stage_history.length > 0) {
              // Find the most recent history entry with recruiter info
              const historyWithRecruiter = [...stage.stage_history]
                .reverse()
                .find((h: any) => h.recruiterId || h.recruiter_id);
              
              if (historyWithRecruiter) {
                const recruiterId = historyWithRecruiter.recruiterId || historyWithRecruiter.recruiter_id;
                const recruiterName = historyWithRecruiter.recruiterName || historyWithRecruiter.recruiter_name;
                
                if (recruiterId && recruiterName) {
                  map[candidateId] = [{
                    recruiterId: Number(recruiterId),
                    recruiterName: String(recruiterName)
                  }];
                }
              }
            }
          });
          
          setCandidateAssignments(map);
          return;
        }
      }
      
      // Fallback to old system if new system fails
      const res = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/candidate-assignments/${effectiveJobId}`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.assignments)) {
          // Group by candidate_id
          const map: Record<string, { recruiterId: number; recruiterName: string }[]> = {};
          data.assignments.forEach((a: any) => {
            const key = String(a.candidate_id);
            if (!map[key]) map[key] = [];
            map[key].push({ recruiterId: a.recruiter_id, recruiterName: a.recruiter_name });
          });
          setCandidateAssignments(map);
        }
      }
    } catch (e) {
      console.error('Error fetching candidate assignments:', e);
    }
  }, [effectiveJobId]);

  const fetchCandidates = useCallback(async () => {
    try {
      setLoading(true);
      clearErrors();

      // Fetch job-specific candidates if we have a jobId; fallback to global list
      if (effectiveJobId) {
        const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
        const res = await fetch(
          `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/job-applications/by-job/${effectiveJobId}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        );
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.candidates)) {
            console.log('fetchCandidates SUCCESS, got candidates:', data.candidates);
            setCandidates(data.candidates);
          } else {
            setCandidates([]);
          }
        } else {
          setCandidates([]);
        }
      } else {
        const result = await CandidateService.getCandidates(1, 1000);
        setCandidates(result.candidates && result.candidates.length > 0 ? result.candidates : []);
      }
    } catch (error) {
      console.error('Error fetching candidates:', error);
      addError({
        message: 'Failed to load candidates',
        details: 'Unable to fetch candidate data from the server. Please check your connection and try again.',
        retryable: true,
        onRetry: fetchCandidates
      });
      setCandidates([]);
    } finally {
      setLoading(false);
    }
  }, [effectiveJobId, addError, clearErrors]);

  useEffect(() => {
    fetchUsers();
    fetchCandidates();
    fetchAssignments();
  }, [fetchUsers, fetchCandidates, fetchAssignments]);

  // Real-time updates — refresh relevant data when backend emits events
  useRealtime({
    candidate_stage_moved: (e) => {
      // Only refresh if this event is for the current job
      if (!effectiveJobId || String(e.jobId) === String(effectiveJobId)) {
        fetchCandidates();
        fetchAssignments();
      }
    },
    candidate_added:    () => { fetchCandidates(); },
    candidate_updated:  (e) => {
      if (!effectiveJobId || String(e.jobId) === String(effectiveJobId)) fetchCandidates();
    },
    job_created:        () => { fetchJobDetails(); },
    job_updated:        (e) => {
      if (!effectiveJobId || String(e.jobId) === String(effectiveJobId)) fetchJobDetails();
    },
    user_created:       () => { fetchUsers(); },
    user_deleted:       () => { fetchUsers(); },
    interview_scheduled:(e) => {
      if (!effectiveJobId || String(e.jobId) === String(effectiveJobId)) fetchCandidates();
    },
  });

  const handleViewProfile = useCallback((candidateId: string) => {
    const candidate = candidates.find(c => c.id === candidateId);
    if (candidate) {
      setSelectedCandidate(candidate);
      setSelectedCandidateId(candidateId);
    }
    // Navigate to URL-based candidate profile route
    let urlSlug = effectiveJobId || 'default';
    if (!propJobId && jobSlug) {
      urlSlug = jobSlug;
    } else if (jobInfo.title && jobInfo.title !== 'Loading...') {
      const titleSlug = jobInfo.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      if (titleSlug) urlSlug = `${effectiveJobId}-${titleSlug}`;
    }
    const currentPath = window.location.pathname;
    let dashboardPrefix = '/admin-dashboard';
    if (currentPath.includes('/superadmin-dashboard')) dashboardPrefix = '/superadmin-dashboard';
    else if (currentPath.includes('/interviewer-dashboard')) dashboardPrefix = '/interviewer-dashboard';
    else if (currentPath.includes('/recruiter-dashboard')) dashboardPrefix = '/recruiter-dashboard';
    else if (currentPath.includes('/sales-dashboard')) dashboardPrefix = '/sales-dashboard';
    else if (currentPath.includes('/hr-dashboard')) dashboardPrefix = '/hr-dashboard';
    navigate(`${dashboardPrefix}/jobs/job-dashboard/${urlSlug}/candidate-tracker/${candidateId}`);
  }, [candidates, effectiveJobId, jobInfo.title, jobSlug, propJobId, navigate]);



  const handleAddCandidate = useCallback(() => {
    console.log('Add candidate functionality');
  }, []);

  const handleStageUpdate = useCallback(async (candidateId: string, newStage: string) => {
    try {
      const targetStage = newStage as InterviewStage;

      const currentUser = JSON.parse(sessionStorage.getItem('fluidjobs_user') || localStorage.getItem('superadmin') || '{}');
      const result = await CandidateService.updateCandidateStage({
        candidateId,
        newStage: targetStage,
        userId: String(currentUser.id || currentUser.adminId || 'unknown'),
        reason: 'Stage progression via dashboard profile view'
      });

      if (result.success && result.candidate) {
        setCandidates(prev => prev.map(c =>
          c.id === candidateId ? result.candidate! : c
        ));

        if (selectedCandidate && selectedCandidate.id === candidateId) {
          setSelectedCandidate(result.candidate);
        }
      } else {
        addError({
          message: 'Failed to update candidate stage',
          details: result.error || 'An unexpected error occurred while updating the candidate stage.',
          retryable: true,
          onRetry: () => handleStageUpdate(candidateId, newStage)
        });
      }
    } catch (error) {
      console.error('Stage update failed:', error);

      addError({
        message: 'Stage update failed',
        details: error instanceof Error ? error.message : 'Network error occurred. Please check your connection and try again.',
        retryable: true,
        onRetry: () => handleStageUpdate(candidateId, newStage)
      });
    }
  }, [selectedCandidate, addError]);

  // Unsaved changes protection
  const [isProfileDirty, setIsProfileDirty] = useState(false);
  const [showNavigationWarning, setShowNavigationWarning] = useState(false);
  const [pendingNavigationAction, setPendingNavigationAction] = useState<(() => void) | null>(null);

  // useBlocker handles all React Router navigation
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isProfileDirty && currentLocation.pathname !== nextLocation.pathname
  );

  const handleDirtyChange = useCallback((isDirty: boolean) => {
    setIsProfileDirty(isDirty);
  }, []);

  // For internal state changes (manual protection)
  const initiateManualNavigation = (action: () => void) => {
    if (isProfileDirty) {
      setPendingNavigationAction(() => action);
      setShowNavigationWarning(true);
    } else {
      action();
    }
  };

  // Helper for both router blocker and manual navigation
  const handleConfirmNavigation = () => {
    setIsProfileDirty(false); // Reset dirty state

    // Handle Router Blocker
    if (blocker.state === 'blocked') {
      blocker.proceed();
    }

    // Handle Manual Internal Navigation
    if (showNavigationWarning) {
      setShowNavigationWarning(false);
      if (pendingNavigationAction) {
        pendingNavigationAction();
        setPendingNavigationAction(null);
      }
    }
  };

  const handleCancelNavigation = () => {
    // Handle Router Blocker
    if (blocker.state === 'blocked') {
      blocker.reset();
    }

    // Handle Manual Internal Navigation
    if (showNavigationWarning) {
      setShowNavigationWarning(false);
      setPendingNavigationAction(null);
    }
  };


  const handleMenuClick = useCallback((viewId: string) => {
    // Standard navigation - useBlocker will catch this automatically if dirty
    // But we need to calculate the URL first
    let urlSlug = effectiveJobId || 'default';
    if (jobInfo.title && jobInfo.title !== 'AI Lead') {
      const titleSlug = jobInfo.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      if (titleSlug) {
        urlSlug = `${effectiveJobId}-${titleSlug}`;
      }
    }

    if (!propJobId && jobSlug) {
      urlSlug = jobSlug;
    }

    // Detect current dashboard from URL
    const currentPath = window.location.pathname;
    let dashboardPrefix = '/admin-dashboard';
    
    if (currentPath.includes('/superadmin-dashboard')) {
      dashboardPrefix = '/superadmin-dashboard';
    } else if (currentPath.includes('/interviewer-dashboard')) {
      dashboardPrefix = '/interviewer-dashboard';
    } else if (currentPath.includes('/recruiter-dashboard')) {
      dashboardPrefix = '/recruiter-dashboard';
    } else if (currentPath.includes('/sales-dashboard')) {
      dashboardPrefix = '/sales-dashboard';
    } else if (currentPath.includes('/hr-dashboard')) {
      dashboardPrefix = '/hr-dashboard';
    }

    // Use absolute path with correct route structure
    navigate(`${dashboardPrefix}/jobs/job-dashboard/${urlSlug}/${viewId}`);
  }, [navigate, effectiveJobId, jobInfo.title, jobSlug, propJobId]);

  const handleBackFromProfile = useCallback(() => {
    initiateManualNavigation(() => {
      setSelectedCandidateId(null);
      setSelectedCandidate(null);
      handleMenuClick('candidate-tracker');
    });
  }, [isProfileDirty]); // eslint-disable-line react-hooks/exhaustive-deps

  // Main Back Button (Top Left)
  const handleMainBack = () => {
    initiateManualNavigation(() => {
      onBack();
    });
  };

  const handleCandidateUpdate = useCallback((updatedCandidate: Candidate) => {
    setCandidates(prev => prev.map(c =>
      c.id === updatedCandidate.id ? updatedCandidate : c
    ));
    setSelectedCandidate(updatedCandidate);
  }, []);

  const renderContent = useMemo(() => {
    if (loading) {
      return (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-3 text-gray-600">Loading candidates...</span>
        </div>
      );
    }

    // Determine effective view - if a candidate is selected via URL, show profile
    const effectiveView = (urlCandidateId || selectedCandidate) ? 'profile' : activeView;

    switch (effectiveView) {
      case 'executive-summary':
        console.log('Executive Summary - Rendering with:', {
          effectiveJobId,
          jobStagesCount: jobStages?.length || 0,
          pipelineCandidatesCount: pipelineCandidates?.length || 0,
          candidatesCount: candidates?.length || 0,
          firstCandidate: pipelineCandidates?.[0],
          loading
        });
        return (
          <ErrorBoundary>
            <div className="w-full max-w-[1400px] mx-auto px-6 py-6">
              <AnalyticsWidget jobId={effectiveJobId} stages={jobStages} candidates={pipelineCandidates} />
              {/* Top Candidates widget — only shown when viewing a specific job */}
              {effectiveJobId && pipelineCandidates.length > 0 && (() => {
                const topCandidates = [...pipelineCandidates]
                  .filter(c => ((c as any).resumeScore || 0) > 0)
                  .sort((a, b) => ((b as any).resumeScore || 0) - ((a as any).resumeScore || 0))
                  .slice(0, 5);
                if (topCandidates.length === 0) return null;
                return (
                  <div className="mt-6 bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-indigo-500" />
                      <h3 className="text-sm font-bold text-gray-900">Top Candidates for this Job</h3>
                      <span className="ml-auto text-xs text-gray-400">Ranked by AI match score</span>
                    </div>
                    <div className="divide-y divide-gray-50">
                      {topCandidates.map((c, i) => {
                        const score = (c as any).resumeScore || 0;
                        const matched: string[] = (c as any).matchedSkills || (c as any).skills || [];
                        const scoreColor = score >= 80 ? 'text-green-600 bg-green-50 border-green-200' : score >= 60 ? 'text-amber-600 bg-amber-50 border-amber-200' : 'text-red-600 bg-red-50 border-red-200';
                        return (
                          <div key={c.id} className="flex items-center gap-4 px-5 py-3 hover:bg-gray-50 transition-colors">
                            <span className="text-xs font-bold text-gray-300 w-4">#{i + 1}</span>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-gray-900 truncate">{c.name}</p>
                              <div className="flex flex-wrap gap-1 mt-0.5">
                                {matched.slice(0, 3).map(s => (
                                  <span key={s} className="px-1.5 py-0.5 bg-blue-50 text-blue-600 text-[9px] font-medium rounded border border-blue-100">{s}</span>
                                ))}
                              </div>
                            </div>
                            <span className={`px-2 py-1 rounded-full text-xs font-bold border ${scoreColor}`}>{score}%</span>
                            <button
                              onClick={() => handleViewProfile(c.id)}
                              className="text-xs text-blue-600 hover:text-blue-700 font-medium whitespace-nowrap"
                            >
                              View →
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          </ErrorBoundary>
        );
      case 'hiring-pipeline':
        return (
          <ErrorBoundary>
            <PipelineBoard
              onViewProfile={handleViewProfile}
              candidates={pipelineCandidates}
              users={users}
              stages={jobStages}
              isReadOnly={isPipelineReadOnly}
              teamAssignments={jobTeamAssignments}
              jobId={effectiveJobId}
              onAssignmentChange={() => {
                fetchAssignments();
                fetchCandidates();
              }}
              jobAssignedRecruiterIds={jobAssignedRecruiterIds}
              assignedStages={interviewerAssignedStages}
              externalViewMode={pipelineViewMode}
            />
          </ErrorBoundary>
        );
      case 'candidate-tracker':
        return (
          <ErrorBoundary>
            <CandidateTracker onAddCandidate={handleAddCandidate} onViewProfile={handleViewProfile} isReadOnly={isPipelineReadOnly} jobId={effectiveJobId} />
          </ErrorBoundary>
        );
      case 'profile':
        return selectedCandidate ? (
          <ErrorBoundary>
            <CandidateProfile
              candidate={selectedCandidate}
              onBack={handleBackFromProfile}
              onStageUpdate={handleStageUpdate}
              onCandidateUpdate={handleCandidateUpdate}
              onDirtyChange={handleDirtyChange}
              jobId={effectiveJobId}
              jobStages={jobStages}
            />
          </ErrorBoundary>
        ) : null;
      case 'interview-analytics':
        return (
          <ErrorBoundary>
            <div className="w-full max-w-[1400px] mx-auto px-6 py-6">
              <RecruiterAnalytics jobId={effectiveJobId} teamAssignments={jobTeamAssignments} users={users} />
            </div>
          </ErrorBoundary>
        );
      case 'job-settings':
        return (
          <ErrorBoundary>
            <div className="w-full max-w-[1400px] mx-auto px-6 py-6">
              <JobSettings onDirtyChange={handleDirtyChange} onSaveSuccess={fetchJobDetails} isReadOnly={isJobSettingsReadOnly} />
            </div>
          </ErrorBoundary>
        );
      default:
        return (
          <ErrorBoundary>
            <div className="w-full max-w-[1400px] mx-auto px-6 py-6">
              <AnalyticsWidget jobId={effectiveJobId} stages={jobStages} candidates={pipelineCandidates} />
            </div>
          </ErrorBoundary>
        );
    }
  }, [loading, activeView, urlCandidateId, selectedCandidate, handleViewProfile, pipelineCandidates, users, handleAddCandidate, handleBackFromProfile, handleStageUpdate, handleCandidateUpdate, handleDirtyChange, jobStages]);

  // Reset actions when view changes
  useEffect(() => {
    setHeaderActions(null);
  }, [activeView, selectedCandidate]);

  // Sync URL candidateId param → selectedCandidate state
  useEffect(() => {
    if (!urlCandidateId) {
      // No candidate in URL — clear selection if we're not on candidate-tracker
      if (activeView !== 'candidate-tracker') {
        setSelectedCandidate(null);
        setSelectedCandidateId(null);
      }
      return;
    }
    // If candidates are loaded, find and set the selected one
    if (candidates.length > 0) {
      const found = candidates.find(c => c.id === urlCandidateId);
      if (found) {
        setSelectedCandidate(found);
        setSelectedCandidateId(urlCandidateId);
      }
    }
  }, [urlCandidateId, candidates]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clear selected candidate when user navigates to a different tab via URL (but not when navigating TO profile)
  useEffect(() => {
    // Don't clear if we're navigating to a view that shows the profile
    if (activeView === 'profile' || urlCandidateId) {
      return;
    }
    
    // Clear selection when navigating away from profile
    if (selectedCandidate || selectedCandidateId) {
      setSelectedCandidate(null);
      setSelectedCandidateId(null);
    }
  }, [activeView, urlCandidateId]); // eslint-disable-line react-hooks/exhaustive-deps


  const showModal = blocker.state === 'blocked' || showNavigationWarning;

  return (
    <div className="h-full bg-gray-50 flex flex-col">
      <ErrorToastContainer errors={errors} />

      {/* Navigation Warning Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4">
                <Settings className="w-6 h-6 text-red-600" />
                {/* Reusing Settings icon or AlertTriangle if imported */}
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">Unsaved Changes</h3>
              <p className="text-gray-500 mb-6">
                You have unsaved changes in the candidate profile. Are you sure you want to leave? Your changes will be lost.
              </p>
              <div className="flex gap-3 w-full">
                <button
                  onClick={handleCancelNavigation}
                  className="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium transition-colors"
                >
                  Stay on Page
                </button>
                <button
                  onClick={handleConfirmNavigation}
                  className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors"
                >
                  Discard & Leave
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Unified Page Header - Compact SaaS Style */}
        <div className="bg-white border-b border-gray-200 flex-shrink-0 ml-6">
          {/* Breadcrumb + Header Row */}
          <div className="px-6 pt-5 pb-3">
            {/* Back Button (Breadcrumb) */}
            <button
              onClick={handleMainBack}
              className="inline-flex items-center space-x-1.5 text-gray-500 hover:text-gray-900 transition-colors mb-3"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="text-sm font-medium">Back to Jobs</span>
            </button>

            {/* Job Title Row */}
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                {/* Job Avatar */}
                <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm">
                  <span className="text-white font-bold text-lg">{jobInfo.icon}</span>
                </div>

                {/* Job Title + Badges */}
                <div className="flex flex-col gap-2">
                  <h1 className="text-2xl font-semibold text-gray-900">{jobInfo.title}</h1>
                  
                  {/* Badges Row */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {jobInfo.domain && jobInfo.domain !== 'N/A' && (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                        {jobInfo.domain}
                      </span>
                    )}
                    {jobInfo.workType && jobInfo.workType !== 'N/A' && (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-gray-50 text-gray-600 border border-gray-100">
                        {jobInfo.workType}
                      </span>
                    )}
                    {jobInfo.schedule && jobInfo.schedule !== 'N/A' && (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-gray-50 text-gray-600 border border-gray-100">
                        {jobInfo.schedule}
                      </span>
                    )}
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                      jobInfo.status === 'Active' || jobInfo.status === 'Published'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                        : jobInfo.status === 'Closed'
                        ? 'bg-gray-50 text-gray-600 border-gray-100'
                        : 'bg-amber-50 text-amber-700 border-amber-100'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        jobInfo.status === 'Active' || jobInfo.status === 'Published' ? 'bg-emerald-500' :
                        jobInfo.status === 'Closed' ? 'bg-gray-400' : 'bg-amber-500'
                      }`} />
                      {jobInfo.status}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Navigation Tabs - Integrated */}
          {activeView !== 'profile' && !urlCandidateId && (
            <div className="flex flex-row justify-between items-center px-6 h-12 border-t border-gray-100">
              <div className="flex space-x-1 h-full">
                {menuItems.map((item) => (
                  <MenuItem
                    key={item.id}
                    item={item}
                    isActive={activeView === item.id}
                    onClick={() => handleMenuClick(item.id)}
                  />
                ))}
              </div>
              {/* Hoisted Actions Area */}
              <div className="flex items-center gap-2">
                {activeView === 'hiring-pipeline' ? (
                  <div className="flex bg-gray-50 p-0.5 rounded-lg border border-gray-200">
                    <button
                      onClick={() => setPipelineViewMode('board')}
                      className={`flex items-center px-3 py-1.5 rounded-md text-sm font-medium transition-all ${pipelineViewMode === 'board' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                    >
                      <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>
                      Board
                    </button>
                    <button
                      onClick={() => setPipelineViewMode('list')}
                      className={`flex items-center px-3 py-1.5 rounded-md text-sm font-medium transition-all ${pipelineViewMode === 'list' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                    >
                      <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" /></svg>
                      List
                    </button>
                  </div>
                ) : (
                  <div id="dashboard-header-actions" className="flex items-center gap-2">
                    {headerActions}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-auto">
          <DashboardHeaderContext.Provider value={{ setHeaderActions }}>
            {renderContent}
          </DashboardHeaderContext.Provider>
        </div>
      </div>
    </div>
  );
};

export default memo(NewDashboardContainer);
