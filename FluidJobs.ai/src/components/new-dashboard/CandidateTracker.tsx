import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import ReactDOM from 'react-dom';
import { Candidate, InterviewStage } from './types';
import { STATUS_COLORS } from './constants';
import { useDashboardHeader } from './NewDashboardContainer';
import { CandidateService } from '../../services/candidateService';
import { Search, FileText, Eye, Sparkles, X, Briefcase, User, ChevronLeft, ChevronRight, ChevronDown, Clock, UserCheck, Loader2, CheckSquare, Square, Users, AlertCircle, PlusCircle } from 'lucide-react';
import axios from 'axios';
import TinyBarChart from './TinyBarChart';

const API_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';
const getToken = () => sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');

// ============================================================================
// KPI VISUAL COMPONENTS (Phase 1 - SaaS Redesign)
// ============================================================================

// Visual KPI Components - No Icons, Pure Visual Representations
const MiniBars: React.FC<{ values: number[]; color: string }> = ({ values, color }) => {
  const max = Math.max(...values);
  return (
    <div className="flex items-end gap-1.5 h-12">
      {values.map((val, idx) => (
        <div
          key={idx}
          className="flex-1 rounded-t-sm transition-all duration-300"
          style={{
            height: `${(val / max) * 100}%`,
            backgroundColor: color,
            opacity: 0.7 + (val / max) * 0.3
          }}
        />
      ))}
    </div>
  );
};

const TrendBlocks: React.FC<{ values: number[]; color: string }> = ({ values, color }) => {
  return (
    <div className="flex items-center gap-1.5 h-12">
      {values.map((val, idx) => (
        <div
          key={idx}
          className="flex-1 rounded transition-all duration-300"
          style={{
            height: `${30 + (val / Math.max(...values)) * 70}%`,
            backgroundColor: color,
            opacity: 0.6 + (val / Math.max(...values)) * 0.4
          }}
        />
      ))}
    </div>
  );
};

const SegmentedBar: React.FC<{ segments: number; active: number; color: string }> = ({ segments, active, color }) => {
  return (
    <div className="flex gap-1.5 h-12">
      {Array.from({ length: segments }).map((_, idx) => (
        <div
          key={idx}
          className="flex-1 rounded transition-all duration-300"
          style={{
            backgroundColor: idx < active ? color : '#E5E7EB',
            opacity: idx < active ? 1 : 0.3
          }}
        />
      ))}
    </div>
  );
};

const DualProgress: React.FC<{ value: number; color: string }> = ({ value, color }) => {
  return (
    <div className="space-y-2 h-12 flex flex-col justify-center">
      <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${value}%`, backgroundColor: color }}
        />
      </div>
      <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${100 - value}%`, backgroundColor: color, opacity: 0.4 }}
        />
      </div>
    </div>
  );
};

const ProgressBar: React.FC<{ value: number; color: string }> = ({ value, color }) => {
  return (
    <div className="h-12 flex items-center">
      <div className="w-full h-3.5 bg-gray-100 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${value}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
};

// ============================================================================
// END KPI VISUAL COMPONENTS
// ============================================================================

// Custom animated dropdown component
interface DropdownOption { value: string; label: string; }
const CustomDropdown: React.FC<{
  value: string;
  onChange: (v: string) => void;
  options: DropdownOption[];
  placeholder: string;
  icon?: React.ReactNode;
  width?: string;
}> = ({ value, onChange, options, placeholder, icon, width = 'w-40' }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find(o => o.value === value);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div ref={ref} className={`relative ${width}`}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className={`w-full flex items-center gap-2 pl-2.5 pr-2 py-2 bg-white border rounded-lg text-sm transition-all duration-150 cursor-pointer
          ${open ? 'border-blue-400 ring-2 ring-blue-400/10 text-gray-800' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}
      >
        {icon && <span className="text-gray-400 flex-shrink-0">{icon}</span>}
        <span className={`flex-1 text-left truncate ${selected ? 'text-gray-800' : 'text-gray-400'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-gray-400 flex-shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute z-50 top-full left-0 mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden"
          style={{ animation: 'dropdownOpen 0.15s ease-out' }}>
          {options.map(opt => (
            <button
              key={opt.value}
              type="button"
              onClick={() => { onChange(opt.value); setOpen(false); }}
              className={`w-full text-left px-3 py-2 text-sm transition-colors duration-100
                ${opt.value === value ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-700 hover:bg-gray-50'}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

interface CandidateAssignment {
  candidate_id: number;
  recruiter_id: number;
  recruiter_name: string;
  assigned_at: string;
}

interface TrackerProps {
  onAddCandidate: () => void;
  onViewProfile: (id: string) => void;
  jobId?: string;
  isReadOnly?: boolean;
}

interface PaginationInfo {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  itemsPerPage: number;
  startItem: number;
  endItem: number;
}

const CandidateTracker: React.FC<TrackerProps> = ({ onAddCandidate, onViewProfile, jobId, isReadOnly = false }) => {
  const { setHeaderActions } = useDashboardHeader();
  const currentUser = JSON.parse(sessionStorage.getItem('fluidjobs_user') || localStorage.getItem('superadmin') || '{}');
  const isSalesRole = currentUser.role?.toLowerCase() === 'sales';
  const isInterviewerRole = currentUser.role?.toLowerCase() === 'interviewer';
  
  // Only SuperAdmin, Admin, Recruiter, and HR can create candidates and use Add to Job
  const canCreateCandidate = ['superadmin', 'admin', 'recruiter', 'hr'].includes(currentUser.role?.toLowerCase() || '');
  
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilters, setActiveFilters] = useState<any>({});
  const [aiFilter, setAiFilter] = useState<'all' | 'top' | 'review'>('all');

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);

  // Modal states
  const [showRestrictModal, setShowRestrictModal] = useState(false);
  const [showUnrestrictModal, setShowUnrestrictModal] = useState(false);
  const [restrictReason, setRestrictReason] = useState('');
  const [unrestrictReason, setUnrestrictReason] = useState('');
  const [showJobNotificationModal, setShowJobNotificationModal] = useState(false);
  const [selectedJobForNotification, setSelectedJobForNotification] = useState('');
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<{ top: number; right: number } | null>(null);
  const [availableJobs, setAvailableJobs] = useState<{ job_id: number; job_title: string; locations: string }[]>([]);

  // ── Batch-select / Claim state (Recruiter role) ────────────────────────
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [assignments, setAssignments] = useState<CandidateAssignment[]>([]);

  // ── Add to Job state (Admin/all roles for bulk-imported candidates) ────
  const [bulkSelectedIds, setBulkSelectedIds] = useState<Set<string>>(new Set());
  const [showAddToJobModal, setShowAddToJobModal] = useState(false);
  const [addToJobId, setAddToJobId] = useState('');
  const [addToJobBusy, setAddToJobBusy] = useState(false);
  const [addToJobToast, setAddToJobToast] = useState('');
  const [publishedJobs, setPublishedJobs] = useState<{ job_id: number; job_title: string; locations: string }[]>([]);
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimToast, setClaimToast] = useState('');

  // Current user session - use the currentUser already declared above
  const userRole: string = currentUser.role || '';
  const isRecruiter = userRole === 'Recruiter';
  const isAdminLike = ['Admin', 'SuperAdmin'].includes(userRole);
  const currentUserId: number | null = currentUser.id || null;

  // Active job ID from filters (if recruiter has a job in context)
  const activeJobId = activeFilters.jobId && activeFilters.jobId !== 'all' ? Number(activeFilters.jobId) : null;

  // Helper functions
  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase();
  };

  const getAvatarColor = (name: string) => {
    const colors = ['bg-purple-500', 'bg-blue-500', 'bg-green-500', 'bg-yellow-500', 'bg-red-500', 'bg-indigo-500'];
    const index = name.length % colors.length;
    return colors[index];
  };

  // Helper function to calculate relative time
  const getRelativeTime = (dateString: string) => {
    if (!dateString) return 'N/A';

    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffMinutes = Math.floor(diffMs / (1000 * 60));

      if (diffDays > 30) {
        const months = Math.floor(diffDays / 30);
        return `${months} month${months > 1 ? 's' : ''} ago`;
      } else if (diffDays > 0) {
        return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
      } else if (diffHours > 0) {
        return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
      } else if (diffMinutes > 0) {
        return `${diffMinutes} minute${diffMinutes > 1 ? 's' : ''} ago`;
      } else {
        return 'Just now';
      }
    } catch (error) {
      return 'N/A';
    }
  };

  // Helper functions from ManageCandidates — kept for potential future use

  // Fetch candidates from database using CandidateService
  const fetchCandidates = useCallback(async () => {
    try {
      setLoading(true);
      console.log('CandidateTracker: fetchCandidates called with jobId:', jobId);
      
      // If jobId is provided, fetch only candidates for that specific job
      if (jobId) {
        const token = getToken();
        const res = await axios.get<{ success: boolean; candidates: Candidate[] }>(
          `${API_URL}/api/job-applications/by-job/${jobId}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        );
        
        if (res.data?.success && Array.isArray(res.data.candidates)) {
          console.log('CandidateTracker: Fetched job-specific candidates count:', res.data.candidates.length, 'for jobId:', jobId);
          setCandidates(res.data.candidates);
        } else {
          console.log('CandidateTracker: No candidates found for jobId:', jobId);
          setCandidates([]);
        }
      } else {
        // Fetch all candidates when no jobId is provided
        const result = await CandidateService.getCandidates(1, 1000);
        console.log('CandidateTracker: Fetched all candidates count:', result?.candidates?.length || 0);
        setCandidates(result.candidates && result.candidates.length > 0 ? result.candidates : []);
      }
    } catch (error) {
      console.error('CandidateTracker: Error fetching candidates:', error);
      setCandidates([]);
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  // Fetch real job list for the job filter dropdown
  const fetchAvailableJobs = async () => {
    try {
      const token = getToken();
      const res = await axios.get<{ success: boolean; jobs: any[] }>(
        `${API_URL}/api/jobs-enhanced/list`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.data?.jobs) {
        const mapped = res.data.jobs.map((j: any) => ({
          job_id: j.job_id || j.id,
          job_title: j.job_title || j.title,
          locations: Array.isArray(j.locations) ? j.locations.join(', ') : (j.locations || j.location || '')
        }));
        setAvailableJobs(mapped);
        // Published jobs for "Add to Job" modal — filter by status
        const publishedOnly = res.data.jobs
          .filter((j: any) => ['published', 'active'].includes((j.status || '').toLowerCase()))
          .map((j: any) => ({
            job_id: j.job_id || j.id,
            job_title: j.job_title || j.title,
            locations: Array.isArray(j.locations) ? j.locations.join(', ') : (j.locations || j.location || '')
          }));
        setPublishedJobs(publishedOnly);
        // Job filter dropdown also only shows published jobs
        setAvailableJobs(publishedOnly);
      }
    } catch (err) {
      // silently fail — filter just won't show job options
    }
  };

  // Toggle bulk-select for "Add to Job" (works for all roles)
  const toggleBulkSelect = (id: string) => {
    setBulkSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleBulkSelectAll = (pageIds: string[]) => {
    const allSelected = pageIds.every(id => bulkSelectedIds.has(id));
    setBulkSelectedIds(prev => {
      const next = new Set(prev);
      if (allSelected) pageIds.forEach(id => next.delete(id));
      else pageIds.forEach(id => next.add(id));
      return next;
    });
  };

  const handleAddToJob = async () => {
    if (!addToJobId || bulkSelectedIds.size === 0) return;
    setAddToJobBusy(true);
    try {
      const res = await axios.post<{ added: number; alreadyApplied: number; jobTitle: string; errors: string[] }>(
        `${API_URL}/api/bulk-import/add-to-job`,
        { candidateIds: Array.from(bulkSelectedIds), jobId: parseInt(addToJobId) },
        { headers: { Authorization: `Bearer ${getToken()}` } }
      );
      const d = res.data;
      setAddToJobToast(`${d.added} candidate${d.added !== 1 ? 's' : ''} added to "${d.jobTitle}"${d.alreadyApplied > 0 ? ` (${d.alreadyApplied} already applied)` : ''}`);
      setTimeout(() => setAddToJobToast(''), 4000);
      setBulkSelectedIds(new Set());
      setShowAddToJobModal(false);
      setAddToJobId('');
    } catch {
      setAddToJobToast('Failed to add candidates to job. Please try again.');
      setTimeout(() => setAddToJobToast(''), 3000);
    } finally {
      setAddToJobBusy(false);
    }
  };

  // Fetch existing assignments for the active job
  const fetchAssignments = useCallback(async (jobId: number) => {
    try {
      const res = await axios.get<{ success: boolean; assignments: CandidateAssignment[] }>(
        `${API_URL}/api/candidate-assignments/${jobId}`,
        { headers: { Authorization: `Bearer ${getToken()}` } }
      );
      if (res.data?.assignments) setAssignments(res.data.assignments);
    } catch (err) {
      console.error('Failed to fetch candidate assignments:', err);
    }
  }, []);

  // Claim selected candidates
  const handleClaim = async () => {
    if (!activeJobId || selectedIds.size === 0) return;
    try {
      setClaimBusy(true);
      const res = await axios.post<{ success: boolean; claimed: number[]; alreadyClaimed: number[]; message: string }>(
        `${API_URL}/api/candidate-assignments/claim`,
        { jobId: activeJobId, candidateIds: Array.from(selectedIds).map(Number) },
        { headers: { Authorization: `Bearer ${getToken()}` } }
      );
      setClaimToast(res.data.message || `${selectedIds.size} candidate(s) claimed.`);
      setTimeout(() => setClaimToast(''), 3000);
      setSelectedIds(new Set());
      await fetchAssignments(activeJobId);
    } catch (err) {
      setClaimToast('Failed to claim candidates. Please try again.');
      setTimeout(() => setClaimToast(''), 3000);
    } finally {
      setClaimBusy(false);
    }
  };

  // Toggle single candidate checkbox
  const toggleSelect = (id: string, blocked: boolean) => {
    if (blocked) return;
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Toggle select-all on current page
  const toggleSelectAll = (pageIds: string[]) => {
    const allSelected = pageIds.every(id => selectedIds.has(id));
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (allSelected) pageIds.forEach(id => next.delete(id));
      else pageIds.forEach(id => next.add(id));
      return next;
    });
  };

  // Get assignment info for a candidate
  const getAssignment = (candidateId: string | number): CandidateAssignment | undefined =>
    assignments.find(a => String(a.candidate_id) === String(candidateId));

  // Sample data fallback — removed, only real DB data is used

  useEffect(() => {
    fetchCandidates();
    fetchAvailableJobs();
  }, [fetchCandidates]);

  // Listen for bulk import completion — refresh list and show toast
  useEffect(() => {
    const handleBulkImport = (e: CustomEvent) => {
      const { processed, total } = e.detail || {};
      if (processed > 0) {
        setAddToJobToast(`✓ ${processed} candidate${processed !== 1 ? 's' : ''} imported successfully! Refreshing list...`);
        setTimeout(() => setAddToJobToast(''), 5000);
        fetchCandidates();
      }
    };
    window.addEventListener('bulkImportComplete', handleBulkImport as EventListener);
    return () => window.removeEventListener('bulkImportComplete', handleBulkImport as EventListener);
  }, [fetchCandidates]);

  // Re-fetch assignments when job filter changes
  useEffect(() => {
    if (activeJobId) fetchAssignments(activeJobId);
    else setAssignments([]);
    setSelectedIds(new Set()); // clear selection on job change
  }, [activeJobId, fetchAssignments]);

  useEffect(() => {
    // Don't show Add Candidate button for Sales and Interviewer roles (read-only) or roles without create permission
    if (isReadOnly || isSalesRole || !canCreateCandidate) {
      setHeaderActions(null);
      return;
    }
    
    setHeaderActions(
      <button
        onClick={onAddCandidate}
        className="px-3 py-1.5 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700 transition-all shadow-sm"
      >
        Add Candidate
      </button>
    );
    return () => setHeaderActions(null);
  }, [setHeaderActions, onAddCandidate, isReadOnly, isSalesRole, canCreateCandidate]);

  const reviewResume = async (candidateId: string) => {
    console.log('AI Resume Review for candidate:', candidateId);
    // Implement AI review functionality
  };

  const handleRestrictCandidate = async () => {
    if (!restrictReason.trim() || !selectedCandidate) return;
    try {
      const userStr = sessionStorage.getItem('fluidjobs_user');
      const user = userStr ? JSON.parse(userStr) : { id: 1, name: 'Admin', role: 'Admin' };
      const response = await fetch(`${API_URL}/api/candidate-restrictions/restrict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateId: selectedCandidate.id,
          userId: user.id,
          reason: restrictReason,
          userName: user.name || 'Admin',
          userRole: user.role || 'Admin',
          candidateName: selectedCandidate.name
        })
      });
      if (response.ok) {
        setCandidates(prev => prev.map(c => c.id === selectedCandidate.id ? { ...c, isRestricted: true } : c));
        setShowRestrictModal(false);
        setRestrictReason('');
      } else {
        alert('Failed to restrict candidate');
      }
    } catch (err) {
      console.error('Error restricting candidate:', err);
      alert('Failed to restrict candidate');
    }
  };

  const handleUnrestrictCandidate = async () => {
    if (!unrestrictReason.trim() || !selectedCandidate) return;
    try {
      const userStr = sessionStorage.getItem('fluidjobs_user');
      const user = userStr ? JSON.parse(userStr) : { id: 1, name: 'Admin', role: 'Admin' };
      const response = await fetch(`${API_URL}/api/candidate-restrictions/unrestrict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateId: selectedCandidate.id,
          userId: user.id,
          reason: unrestrictReason,
          userName: user.name || 'Admin',
          userRole: user.role || 'Admin',
          candidateName: selectedCandidate.name
        })
      });
      if (response.ok) {
        setCandidates(prev => prev.map(c => c.id === selectedCandidate.id ? { ...c, isRestricted: false } : c));
        setShowUnrestrictModal(false);
        setUnrestrictReason('');
      } else {
        alert('Failed to unrestrict candidate');
      }
    } catch (err) {
      console.error('Error unrestricting candidate:', err);
      alert('Failed to unrestrict candidate');
    }
  };

  const sendJobNotification = () => {
    if (selectedCandidate && selectedJobForNotification) {
      console.log('Sending job notification to:', selectedCandidate.name, 'for job:', selectedJobForNotification);
      setShowJobNotificationModal(false);
      setSelectedJobForNotification('');
    }
  };

  const filteredCandidates = useMemo(() => {
    return candidates.filter(c => {
      const q = activeFilters.query?.toLowerCase() || '';
      const matchesQuery = c.name.toLowerCase().includes(q) || c.jobTitle.toLowerCase().includes(q) || c.email.toLowerCase().includes(q);

      const matchesSource = !activeFilters.source || c.source?.toLowerCase() === activeFilters.source.toLowerCase();
      
      // Only apply job filter when NOT in job-specific mode (jobId prop not provided)
      // When jobId prop is provided, we're already showing only that job's candidates
      const matchesJob = jobId ? true : (!activeFilters.jobId || activeFilters.jobId === 'all' || c.jobId?.toString() === activeFilters.jobId.toString());

      // Legacy Filters Logic
      const matchesExperience = !activeFilters.experience || (() => {
        const exp = c.experienceYears || 0;
        const [min, max] = activeFilters.experience.split('-').map(Number);
        if (activeFilters.experience === '8+') return exp >= 8;
        return exp >= min && exp <= (max || 100);
      })();

      const matchesLocation = !activeFilters.location || (() => {
        const q = activeFilters.location.toLowerCase();
        // Check all possible location fields — different endpoints use different field names
        const loc = (c.location || (c as any).city || (c as any).currentCity || '').toLowerCase();
        return loc.includes(q);
      })();

      let matchesDate = true;
      if (activeFilters.fromDate) {
        matchesDate = matchesDate && new Date(c.applicationDate || c.appliedDate) >= new Date(activeFilters.fromDate);
      }
      if (activeFilters.toDate) {
        // Add one day to toDate to make it inclusive/end of day
        const toDate = new Date(activeFilters.toDate);
        toDate.setHours(23, 59, 59, 999);
        matchesDate = matchesDate && new Date(c.applicationDate || c.appliedDate) <= toDate;
      }

      return matchesQuery && matchesSource && matchesJob && matchesDate && matchesExperience && matchesLocation;
    }).filter(c => {
      // AI score filter
      const score = (c as any).resumeScore || 0;
      if (aiFilter === 'top') return score >= 75;
      if (aiFilter === 'review') return score >= 50 && score < 75;
      return true;
    }).sort((a, b) => {
      // When AI filter is active, sort by score first
      if (aiFilter === 'top' || aiFilter === 'review') {
        return ((b as any).resumeScore || 0) - ((a as any).resumeScore || 0);
      }
      if (activeFilters.sort === 'oldest') {
        return new Date(a.applicationDate || a.appliedDate).getTime() - new Date(b.applicationDate || b.appliedDate).getTime();
      }
      if (activeFilters.sort === 'experience_high') {
        return (b.experienceYears || 0) - (a.experienceYears || 0);
      }
      if (activeFilters.sort === 'experience_low') {
        return (a.experienceYears || 0) - (b.experienceYears || 0);
      }
      // Default Newest
      return new Date(b.applicationDate || b.appliedDate).getTime() - new Date(a.applicationDate || a.appliedDate).getTime();
    });
  }, [candidates, activeFilters, aiFilter, jobId]);

  // ============================================================================
  // KPI METRICS CALCULATION (Phase 2 - SaaS Redesign)
  // ============================================================================
  const kpiMetrics = useMemo(() => {
    const total = filteredCandidates.length;
    
    // Count by stage/status
    const shortlisted = filteredCandidates.filter(c => 
      (c.currentStage?.toLowerCase() || '').includes('shortlist') ||
      (c.status?.toLowerCase() || '').includes('shortlist')
    ).length;
    
    const inInterview = filteredCandidates.filter(c => 
      (c.currentStage?.toLowerCase() || '').includes('interview') ||
      (c.status?.toLowerCase() || '').includes('interview')
    ).length;
    
    const offered = filteredCandidates.filter(c => 
      (c.currentStage?.toLowerCase() || '').includes('offer') ||
      (c.status?.toLowerCase() || '').includes('offer') ||
      (c.currentStage?.toLowerCase() || '').includes('selected')
    ).length;
    
    const rejected = filteredCandidates.filter(c => 
      (c.currentStage?.toLowerCase() || '').includes('reject') ||
      (c.status?.toLowerCase() || '').includes('reject')
    ).length;

    // Calculate percentages
    const shortlistedPercentage = total > 0 ? Math.round((shortlisted / total) * 100) : 0;
    const inInterviewPercentage = total > 0 ? Math.round((inInterview / total) * 100) : 0;
    const offeredPercentage = total > 0 ? Math.round((offered / total) * 100) : 0;
    const rejectedPercentage = total > 0 ? Math.round((rejected / total) * 100) : 0;

    // Generate dynamic bar values for visualizations
    const generateBarsForTotal = () => {
      const bars = [shortlisted, inInterview, offered, rejected, total];
      return bars.map(v => Math.max(v, 1));
    };

    const generateBarsForShortlisted = () => {
      const base = shortlisted;
      return [
        Math.max(Math.floor(base * 0.6), 1),
        Math.max(Math.floor(base * 0.75), 1),
        Math.max(Math.floor(base * 0.85), 1),
        Math.max(Math.floor(base * 0.95), 1),
        Math.max(base, 1)
      ];
    };

    return {
      total,
      shortlisted,
      inInterview,
      offered,
      rejected,
      shortlistedPercentage,
      inInterviewPercentage,
      offeredPercentage,
      rejectedPercentage,
      generateBarsForTotal,
      generateBarsForShortlisted
    };
  }, [filteredCandidates]);
  // ============================================================================
  // END KPI METRICS CALCULATION
  // ============================================================================

  // Pagination calculations
  const paginationInfo = useMemo((): PaginationInfo => {
    const totalItems = filteredCandidates.length;
    const totalPages = Math.ceil(totalItems / itemsPerPage);
    const startItem = (currentPage - 1) * itemsPerPage + 1;
    const endItem = Math.min(currentPage * itemsPerPage, totalItems);

    return {
      currentPage,
      totalPages,
      totalItems,
      itemsPerPage,
      startItem,
      endItem
    };
  }, [filteredCandidates.length, currentPage, itemsPerPage]);

  // Get paginated candidates
  const paginatedCandidates = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return filteredCandidates.slice(startIndex, endIndex);
  }, [filteredCandidates, currentPage, itemsPerPage]);

  // Reset to first page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeFilters]);

  // Pagination handlers
  const handlePageChange = (page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, paginationInfo.totalPages)));
  };

  const handleItemsPerPageChange = (newItemsPerPage: number) => {
    setItemsPerPage(newItemsPerPage);
    setCurrentPage(1); // Reset to first page
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className={`max-w-[1400px] mx-auto space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-8 ${(isReadOnly || isSalesRole) ? 'tracker-readonly' : ''}`}>
      {/* View Only Banner for Sales */}
      {(isReadOnly || isSalesRole) && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-yellow-600" />
          <span className="text-xs text-yellow-800 font-medium">View Only Mode - You cannot add or edit candidates</span>
        </div>
      )}
      
      <style>{`
        .tracker-readonly input[type="checkbox"] {
          display: none;
        }
        @keyframes dropdownOpen {
          from { opacity: 0; transform: translateY(-6px) scaleY(0.95); }
          to { opacity: 1; transform: translateY(0) scaleY(1); }
        }
      `}</style>

      {/* ============================================================================ */}
      {/* KPI CARDS SECTION (Phase 2 - SaaS Redesign) */}
      {/* ============================================================================ */}
      <div className="grid grid-cols-5 gap-3">
        {/* Total Candidates */}
        <div className="bg-white rounded-[10px] p-3 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-pointer border border-gray-100">
          <div className="text-[11px] text-[#6B7280] font-medium mb-0.5">Total Candidates</div>
          <div className="text-[20px] font-semibold text-gray-900 mb-0.5">{kpiMetrics.total}</div>
          <div className="text-[9px] text-[#6B7280] font-medium mb-1.5">All candidates</div>
          <TinyBarChart values={kpiMetrics.generateBarsForTotal()} color="#2563EB" />
        </div>

        {/* Shortlisted */}
        <div className="bg-white rounded-[10px] p-3 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-pointer border border-gray-100">
          <div className="text-[11px] text-[#6B7280] font-medium mb-0.5">Shortlisted</div>
          <div className="text-[20px] font-semibold text-gray-900 mb-0.5">{kpiMetrics.shortlisted}</div>
          <div className="text-[9px] text-[#6B7280] font-medium mb-1.5">{kpiMetrics.shortlistedPercentage}% of total</div>
          <TrendBlocks values={kpiMetrics.generateBarsForShortlisted()} color="#16A34A" />
        </div>

        {/* In Interview */}
        <div className="bg-white rounded-[10px] p-3 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-pointer border border-gray-100">
          <div className="text-[11px] text-[#6B7280] font-medium mb-0.5">In Interview</div>
          <div className="text-[20px] font-semibold text-gray-900 mb-0.5">{kpiMetrics.inInterview}</div>
          <div className="text-[9px] text-[#6B7280] font-medium mb-1.5">{kpiMetrics.inInterviewPercentage}% in process</div>
          <SegmentedBar segments={5} active={Math.min(kpiMetrics.inInterview, 5)} color="#F59E0B" />
        </div>

        {/* Offered */}
        <div className="bg-white rounded-[10px] p-3 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-pointer border border-gray-100">
          <div className="text-[11px] text-[#6B7280] font-medium mb-0.5">Offered</div>
          <div className="text-[20px] font-semibold text-gray-900 mb-0.5">{kpiMetrics.offered}</div>
          <div className="text-[9px] text-[#6B7280] font-medium mb-1.5">{kpiMetrics.offeredPercentage}% received offers</div>
          <DualProgress value={kpiMetrics.offeredPercentage} color="#8B5CF6" />
        </div>

        {/* Rejected */}
        <div className="bg-white rounded-[10px] p-3 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-pointer border border-gray-100">
          <div className="text-[11px] text-[#6B7280] font-medium mb-0.5">Rejected</div>
          <div className="text-[20px] font-semibold text-gray-900 mb-0.5">{kpiMetrics.rejected}</div>
          <div className="text-[9px] text-[#6B7280] font-medium mb-1.5">{kpiMetrics.rejectedPercentage}% not selected</div>
          <ProgressBar value={kpiMetrics.rejectedPercentage} color="#EF4444" />
        </div>
      </div>
      {/* ============================================================================ */}
      {/* END KPI CARDS SECTION */}
      {/* ============================================================================ */}

      {/* ============================================================================ */}
      {/* FILTER BAR (Phase 3 - SaaS Redesign) */}
      {/* ============================================================================ */}
      <div className="bg-white p-2.5 rounded-lg border border-gray-200 shadow-sm flex flex-col lg:flex-row items-start lg:items-center gap-2">
        {/* Search - Flex Grow */}
        <div className="relative flex-1 min-w-[240px] w-full lg:w-auto">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 w-3.5 h-3.5" />
          <input
            type="text"
            placeholder="Search candidates by name, email, or skills..."
            className="w-full pl-8 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
            onChange={(e) => setActiveFilters((prev: any) => ({ ...prev, query: e.target.value }))}
            value={activeFilters.query || ''}
          />
        </div>

        {/* Filters Group - Horizontal Scroll on mobile, Flex wrap on desktop */}
        <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto">

          {/* Job Filter — only shown in global (non-job-scoped) mode */}
          {!jobId && (
            <CustomDropdown
              value={activeFilters.jobId || 'all'}
              onChange={(v) => setActiveFilters((prev: any) => ({ ...prev, jobId: v }))}
              options={[
                { value: 'all', label: 'All Jobs' },
                ...availableJobs.map(j => ({ value: String(j.job_id), label: j.job_title }))
              ]}
              placeholder="All Jobs"
              icon={<Briefcase className="w-3.5 h-3.5" />}
              width="w-44"
            />
          )}

          {/* Experience Filter */}
          <CustomDropdown
            value={activeFilters.experience || ''}
            onChange={(v) => setActiveFilters((prev: any) => ({ ...prev, experience: v }))}
            options={[
              { value: '', label: 'Experience' },
              { value: '0-2', label: '0-2 Years' },
              { value: '3-5', label: '3-5 Years' },
              { value: '5-8', label: '5-8 Years' },
              { value: '8+', label: '8+ Years' },
            ]}
            placeholder="Experience"
            icon={<Clock className="w-3.5 h-3.5" />}
            width="w-36"
          />

          {/* Source Filter */}
          <CustomDropdown
            value={activeFilters.source || ''}
            onChange={(v) => setActiveFilters((prev: any) => ({ ...prev, source: v }))}
            options={[
              { value: '', label: 'Source' },
              { value: 'LinkedIn', label: 'LinkedIn' },
              { value: 'Naukri', label: 'Naukri' },
              { value: 'Indeed', label: 'Indeed' },
              { value: 'Agency', label: 'Agency' },
              { value: 'Referral', label: 'Referral' },
              { value: 'Career Page', label: 'Career Page' },
              { value: 'Database', label: 'Database' },
              { value: 'Bulk Import', label: 'Bulk Import' },
            ]}
            placeholder="Source"
            icon={<User className="w-3.5 h-3.5" />}
            width="w-32"
          />

          {/* Location Filter - Input style */}
          <div className="relative">
            <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg>
            </div>
            <input
              type="text"
              placeholder="Location"
              className="pl-8 pr-3 py-2 w-[140px] bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none hover:border-gray-300 transition-colors"
              value={activeFilters.location || ''}
              onChange={(e) => setActiveFilters((prev: any) => ({ ...prev, location: e.target.value }))}
            />
          </div>

          <div className="h-6 w-px bg-gray-200 mx-1 hidden lg:block" />

          {/* Sort Filter */}
          <CustomDropdown
            value={activeFilters.sort || 'newest'}
            onChange={(v) => setActiveFilters((prev: any) => ({ ...prev, sort: v }))}
            options={[
              { value: 'newest', label: 'Newest' },
              { value: 'oldest', label: 'Oldest' },
              { value: 'experience_high', label: 'Exp: High-Low' },
              { value: 'experience_low', label: 'Exp: Low-High' },
            ]}
            placeholder="Sort"
            width="w-36"
          />

          {/* Clear Button */}
          {(activeFilters.query || (!jobId && activeFilters.jobId) || activeFilters.experience || activeFilters.source || activeFilters.location) && (
            <button
              onClick={() => setActiveFilters({})}
              className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
              title="Clear Filters"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {/* AI Match Filter - Square with rounded corners */}
          <div className="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-lg p-0.5">
            {(['all', 'top', 'review'] as const).map(f => (
              <button
                key={f}
                onClick={() => setAiFilter(f)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                  aiFilter === f
                    ? f === 'top' ? 'bg-green-500 text-white shadow-sm' : f === 'review' ? 'bg-amber-500 text-white shadow-sm' : 'bg-white text-gray-700 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {f === 'top' && <Sparkles className="w-3 h-3" />}
                {f === 'all' ? 'All' : f === 'top' ? 'Top Matches' : 'Needs Review'}
              </button>
            ))}
          </div>
        </div>
      </div>
      {/* ============================================================================ */}
      {/* END FILTER BAR */}
      {/* ============================================================================ */}

      {/* Claim toast */}
      {claimToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-sm font-medium px-5 py-2.5 rounded-lg shadow-lg">
          {claimToast}
        </div>
      )}

      {/* Floating Claim Action Bar */}
      {isRecruiter && activeJobId && selectedIds.size > 0 && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 bg-white border border-slate-200 rounded-2xl shadow-2xl px-5 py-3">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center">
              <span className="text-white text-xs font-bold">{selectedIds.size}</span>
            </div>
            <span className="text-sm font-medium text-slate-700">
              {selectedIds.size} candidate{selectedIds.size > 1 ? 's' : ''} selected
            </span>
          </div>
          <div className="w-px h-5 bg-slate-200" />
          <button
            onClick={handleClaim}
            disabled={claimBusy}
            className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-60"
          >
            {claimBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
            Claim Batch
          </button>
          <button
            onClick={() => setSelectedIds(new Set())}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Floating Add to Job Action Bar */}
      {canCreateCandidate && bulkSelectedIds.size > 0 && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 bg-white border border-green-200 rounded-2xl shadow-2xl px-5 py-3"
          style={{ bottom: isRecruiter && activeJobId && selectedIds.size > 0 ? '80px' : '32px' }}>
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-green-600 flex items-center justify-center">
              <span className="text-white text-xs font-bold">{bulkSelectedIds.size}</span>
            </div>
            <span className="text-sm font-medium text-slate-700">
              {bulkSelectedIds.size} candidate{bulkSelectedIds.size > 1 ? 's' : ''} selected
            </span>
          </div>
          <div className="w-px h-5 bg-slate-200" />
          <button
            onClick={() => setShowAddToJobModal(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-xl transition-colors"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Add to Job
          </button>
          <button
            onClick={() => setBulkSelectedIds(new Set())}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Add to Job / Bulk Import Toast */}
      {addToJobToast && (
        <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 text-white text-sm font-medium px-5 py-3 rounded-xl shadow-xl flex items-center gap-2 ${addToJobToast.startsWith('✓') ? 'bg-green-600' : 'bg-slate-900'}`}>
          {addToJobToast}
        </div>
      )}

      {/* Recruiter Assignment Info Banner */}
      {(isRecruiter || isAdminLike) && activeJobId && assignments.length > 0 && (
        <div className="bg-blue-50/60 border border-blue-100 rounded-xl px-4 py-3 flex items-center gap-3">
          <Users className="w-4 h-4 text-blue-500 flex-shrink-0" />
          <p className="text-[13px] text-blue-700">
            <span className="font-semibold">{assignments.length}</span> candidates claimed by recruiters for this job.
            {isRecruiter && <span className="ml-1 text-blue-600">Select unclaimed candidates to add them to your batch.</span>}
          </p>
        </div>
      )}

      {/* Card-Based Candidate List */}
      <div className="space-y-2">
        {/* Header Row - Sticky */}
        <div className="bg-gray-50/80 rounded-lg px-4 py-2.5 flex items-center gap-3 text-[10px] font-semibold text-gray-500 uppercase tracking-wider sticky top-0 z-10">
          {canCreateCandidate && (
            <div className="w-8 flex items-center justify-center">
              <button
                onClick={() => toggleBulkSelectAll(paginatedCandidates.map(c => c.id))}
                className="text-gray-400 hover:text-blue-600 transition-colors"
                title="Select all on this page"
              >
                {paginatedCandidates.length > 0 && paginatedCandidates.every(c => bulkSelectedIds.has(c.id))
                  ? <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                  : <Square className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
          {isRecruiter && activeJobId && (
            <div className="w-8 flex items-center justify-center">
              <button
                onClick={() => toggleSelectAll(paginatedCandidates.map(c => c.id))}
                className="text-gray-400 hover:text-blue-600 transition-colors"
                title="Claim select all on this page"
              >
                {paginatedCandidates.length > 0 && paginatedCandidates.every(c => selectedIds.has(c.id))
                  ? <CheckSquare className="w-3.5 h-3.5 text-purple-600" />
                  : <Square className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
          <div className="flex-1 min-w-[200px]">Candidate</div>
          <div className="w-[140px]">Experience</div>
          <div className="w-[140px]">CTC</div>
          <div className="w-[80px]">Notice</div>
          <div className="w-[110px]">Stage</div>
          <div className="w-[70px] text-center">Score</div>
          <div className="w-[100px]">Recruiter</div>
          {(isRecruiter || isAdminLike) && activeJobId && (
            <div className="w-[100px]">Claimed By</div>
          )}
          {!['Sales', 'Interviewer'].includes(userRole) && (
            <div className="w-[80px] text-right">Actions</div>
          )}
        </div>

        {/* Candidate Cards */}
        <div className="space-y-2">
          {paginatedCandidates.map((c, index) => {
            // Determine company to display based on Working? status
            let displayCompany = 'Not specified';

            if (c.currentlyEmployed?.toLowerCase() === 'yes') {
              displayCompany = c.currentCompany || c.lastWorkingDay || 'Not specified';
            } else {
              displayCompany = c.lastWorkingDay || c.currentCompany || 'Not specified';
            }

            // Calculate aging in days
            const agingDays = Math.floor((new Date().getTime() - new Date(c.applicationDate || c.appliedDate).getTime()) / (1000 * 60 * 60 * 24));

            // Assignment info
            const assignment = getAssignment(c.id);
            const isClaimedByMe = assignment && currentUserId && assignment.recruiter_id === currentUserId;
            const isClaimedByOther = assignment && (!currentUserId || assignment.recruiter_id !== currentUserId);
            const isChecked = selectedIds.has(c.id);
            const isBulkChecked = bulkSelectedIds.has(c.id);
            const isBlocked = isRecruiter && !!isClaimedByOther;

            // Calculate match score
            const score = (c as any).resumeScore || (c as any).resume_score || 0;
            const getScoreColor = () => {
              if (score >= 75) return 'bg-green-50 text-green-700 border-green-200';
              if (score >= 50) return 'bg-yellow-50 text-yellow-700 border-yellow-200';
              return 'bg-red-50 text-red-700 border-red-200';
            };
            const getScoreLabel = () => {
              if (score >= 75) return 'Top Match';
              if (score >= 50) return 'Good Match';
              return 'Needs Review';
            };

            return (
              <div
                key={c.id}
                className={`bg-white rounded-lg border transition-all duration-200 cursor-pointer ${
                  isBlocked ? 'opacity-60 border-gray-200' : 'hover:bg-gray-50/50 hover:shadow-md border-gray-100'
                } ${isBulkChecked ? 'bg-green-50/40 border-green-200' : isChecked ? 'bg-blue-50/40 border-blue-200' : ''}`}
                onClick={() => !isRecruiter && onViewProfile(c.id)}
              >
                <div className="px-4 py-3 flex items-center gap-3">
                  {/* BULK-SELECT CHECKBOX */}
                  {canCreateCandidate && (
                    <div className="w-8 flex items-center justify-center" onClick={(e) => { e.stopPropagation(); toggleBulkSelect(c.id); }}>
                      <button className={`transition-colors ${isBulkChecked ? 'text-green-600' : 'text-gray-300 hover:text-green-400'}`}>
                        {isBulkChecked ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  )}
                  
                  {/* RECRUITER CLAIM CHECKBOX */}
                  {isRecruiter && activeJobId && (
                    <div className="w-8 flex items-center justify-center" onClick={(e) => { e.stopPropagation(); toggleSelect(c.id, isBlocked); }}>
                      {isClaimedByOther ? (
                        <span title={`Claimed by ${assignment?.recruiter_name}`}><UserCheck className="w-3.5 h-3.5 text-slate-300" /></span>
                      ) : (
                        <button className={`transition-colors ${isChecked ? 'text-blue-600' : 'text-gray-300 hover:text-blue-400'}`}>
                          {isChecked ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                        </button>
                      )}
                    </div>
                  )}

                  {/* CANDIDATE INFO */}
                  <div className="flex-1 min-w-[200px] flex items-center gap-3" onClick={() => onViewProfile(c.id)}>
                    {/* Avatar Circle */}
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center text-[13px] font-semibold flex-shrink-0 ${
                      c.isRestricted 
                        ? 'bg-red-50 border-2 border-red-200 text-red-700' 
                        : 'bg-blue-50 border-2 border-blue-200 text-blue-700'
                    }`}>
                      {c.name ? c.name.charAt(0).toUpperCase() : '?'}
                    </div>
                    
                    {/* Name, Role, Contact */}
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                        <span className="text-[13px] font-semibold text-gray-900 truncate" title={c.name}>{c.name}</span>
                        {c.isRestricted && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-100 text-red-700 border border-red-200 flex-shrink-0">RESTRICTED</span>
                        )}
                        {/* Job Opening Tags - Only show when NOT in job-specific mode */}
                        {!jobId && (() => {
                          // Get job information from candidateJobStatuses or use jobId
                          const jobStatuses = (c as any).candidateJobStatuses || [];
                          if (jobStatuses.length > 0) {
                            // Show first job (or all jobs if multiple)
                            return jobStatuses.slice(0, 2).map((jobStatus: any, idx: number) => (
                              <span 
                                key={idx}
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 flex-shrink-0"
                                title={`Applied to: ${jobStatus.job_title}`}
                              >
                                <Briefcase className="w-2.5 h-2.5 mr-1" />
                                {jobStatus.job_title}
                              </span>
                            ));
                          } else if (c.jobId) {
                            // Fallback: show job from availableJobs list
                            const job = availableJobs.find(j => String(j.job_id) === String(c.jobId));
                            if (job) {
                              return (
                                <span 
                                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 flex-shrink-0"
                                  title={`Applied to: ${job.job_title}`}
                                >
                                  <Briefcase className="w-2.5 h-2.5 mr-1" />
                                  {job.job_title}
                                </span>
                              );
                            }
                          }
                          return null;
                        })()}
                      </div>
                      <span className="text-[11px] text-gray-600 truncate" title={c.jobTitle}>{c.jobTitle}</span>
                      <div className="flex items-center gap-2 text-[10px] text-gray-500 mt-0.5">
                        <span className="truncate max-w-[150px]" title={c.email}>{c.email}</span>
                        {c.phone && (
                          <>
                            <span>•</span>
                            <span>{c.phone}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* EXPERIENCE */}
                  <div className="w-[140px] flex flex-col gap-0.5">
                    <div className="text-[12px] font-medium text-gray-900">{c.experienceYears} yrs</div>
                    <div className="text-[10px] text-gray-500 truncate" title={displayCompany}>
                      {displayCompany}
                    </div>
                  </div>

                  {/* CTC */}
                  <div className="w-[140px] flex flex-col gap-0.5">
                    <div className="text-[11px] text-gray-900">
                      ₹{c.currentSalary || (c.ctc?.current ? `${(c.ctc.current / 100000).toFixed(1)}L` : '0')}
                    </div>
                    <div className="text-[10px] text-gray-500">
                      → ₹{c.expectedSalary || (c.ctc?.expected ? `${(c.ctc.expected / 100000).toFixed(1)}L` : '0')}
                    </div>
                  </div>

                  {/* NOTICE PERIOD */}
                  <div className="w-[80px]">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium ${
                      c.noticePeriod?.toLowerCase() === 'immediate' 
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' 
                        : 'bg-gray-50 text-gray-700 border border-gray-100'
                    }`}>
                      {c.noticePeriod || '—'}
                    </span>
                  </div>

                  {/* STAGE */}
                  <div className="w-[110px] flex flex-col gap-1">
                    <span className={`inline-flex items-center px-2 py-1 rounded text-[10px] font-semibold border whitespace-nowrap w-fit ${
                      STATUS_COLORS[c.currentStage] || 'bg-gray-100 text-gray-700 border-gray-200'
                    }`}>
                      {c.currentStage.replace(/_/g, ' ')}
                    </span>
                    {agingDays > 30 && (
                      <span className="inline-flex items-center gap-0.5 text-[9px] text-orange-600 font-medium">
                        <Clock className="w-2.5 h-2.5" />
                        {agingDays}d aging
                      </span>
                    )}
                  </div>

                  {/* SCORE - Circular Badge */}
                  <div className="w-[70px] flex items-center justify-center">
                    {score ? (
                      <div className="flex flex-col items-center gap-0.5">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-bold border-2 ${getScoreColor()}`}>
                          {score}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[10px] text-gray-300">—</span>
                    )}
                  </div>

                  {/* RECRUITER */}
                  <div className="w-[100px]">
                    {(() => {
                      const assigned = (c as any).assignedRecruiters || [];
                      if (assigned.length > 0) {
                        return (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-100">
                            <User className="w-2.5 h-2.5" />
                            {assigned.map((r: any) => r.recruiterName?.split(' ')[0]).join(', ')}
                          </span>
                        );
                      }
                      const fallbackAssignment = getAssignment(c.id);
                      if (fallbackAssignment?.recruiter_name) {
                        return (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-100">
                            <User className="w-2.5 h-2.5" />
                            {fallbackAssignment.recruiter_name.split(' ')[0]}
                          </span>
                        );
                      }
                      return <span className="text-[10px] text-gray-300">Unassigned</span>;
                    })()}
                  </div>

                  {/* CLAIMED BY */}
                  {(isRecruiter || isAdminLike) && activeJobId && (
                    <div className="w-[100px]" onClick={(e) => e.stopPropagation()}>
                      {assignment ? (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-medium border ${
                          isClaimedByMe
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}>
                          <UserCheck className="w-2.5 h-2.5" />
                          {isClaimedByMe ? 'You' : assignment.recruiter_name.split(' ')[0]}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-300">Unclaimed</span>
                      )}
                    </div>
                  )}

                  {/* ACTIONS */}
                  {!['Sales', 'Interviewer'].includes(userRole) && (
                    <div className="w-[80px] flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (openMenuId === c.id) {
                            setOpenMenuId(null);
                            setMenuPosition(null);
                          } else {
                            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                            setMenuPosition({
                              top: rect.bottom + window.scrollY + 4,
                              right: window.innerWidth - rect.right,
                            });
                            setOpenMenuId(c.id);
                          }
                        }}
                        className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-all"
                        title="Actions"
                      >
                        <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                          <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Empty State */}
        {paginatedCandidates.length === 0 && (
          <div className="bg-white rounded-lg p-16 flex flex-col items-center justify-center text-gray-400 gap-3">
            <Search className="w-12 h-12 opacity-20" />
            <p className="text-[13px] font-medium text-gray-500">No candidates match your current filter criteria.</p>
            {paginationInfo.totalItems > 0 && (
              <p className="text-[11px] text-gray-400">
                Try adjusting your filters or changing the page size.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Results Summary and Pagination Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white rounded-lg border border-gray-200 px-5 py-3">
        <div className="flex items-center gap-4">
          <div className="text-[12px] text-gray-600">
            Showing <span className="font-medium text-gray-900">{paginationInfo.startItem}</span> to{' '}
            <span className="font-medium text-gray-900">{paginationInfo.endItem}</span> of{' '}
            <span className="font-medium text-gray-900">{paginationInfo.totalItems}</span> candidates
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[12px] text-gray-600">Show:</label>
            <select
              value={itemsPerPage}
              onChange={(e) => handleItemsPerPageChange(Number(e.target.value))}
              className="text-[12px] border border-gray-300 rounded-lg px-2.5 py-1 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span className="text-[12px] text-gray-600">per page</span>
          </div>
        </div>

        {/* Pagination Controls */}
        {paginationInfo.totalPages > 1 && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1}
              className="p-2 text-gray-400 hover:text-gray-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors rounded-lg hover:bg-gray-100"
              title="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-1">
              {/* Show page numbers with ellipsis for large page counts */}
              {Array.from({ length: Math.min(5, paginationInfo.totalPages) }, (_, i) => {
                let pageNum: number;
                if (paginationInfo.totalPages <= 5) {
                  pageNum = i + 1;
                } else if (currentPage <= 3) {
                  pageNum = i + 1;
                } else if (currentPage >= paginationInfo.totalPages - 2) {
                  pageNum = paginationInfo.totalPages - 4 + i;
                } else {
                  pageNum = currentPage - 2 + i;
                }

                return (
                  <button
                    key={pageNum}
                    onClick={() => handlePageChange(pageNum)}
                    className={`px-3 py-1 text-[12px] font-medium rounded-lg transition-all ${
                      currentPage === pageNum
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-gray-600 hover:bg-gray-100 border border-gray-300'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === paginationInfo.totalPages}
              className="p-2 text-gray-400 hover:text-gray-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors rounded-lg hover:bg-gray-100"
              title="Next page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

            {/* Portal-rendered actions dropdown — escapes overflow:hidden on the table container */}
      {openMenuId && menuPosition && (() => {
        const candidate = paginatedCandidates.find(c => c.id === openMenuId);
        if (!candidate) return null;
        return ReactDOM.createPortal(
          <>
            {/* Backdrop to close on outside click */}
            <div
              className="fixed inset-0 z-[9998]"
              onClick={() => { setOpenMenuId(null); setMenuPosition(null); }}
            />
            <div
              className="fixed z-[9999] w-44 bg-white border border-gray-200 rounded-xl shadow-xl py-1"
              style={{ top: menuPosition.top, right: menuPosition.right }}
            >
              {/* View Profile — always available */}
              <button
                onClick={(e) => { e.stopPropagation(); setOpenMenuId(null); setMenuPosition(null); onViewProfile(candidate.id); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                View Profile
              </button>
              {/* Divider */}
              {!isSalesRole && <div className="my-1 border-t border-gray-100" />}
              {!candidate.isRestricted && !isSalesRole && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedCandidate(candidate);
                    setOpenMenuId(null);
                    setMenuPosition(null);
                    setShowRestrictModal(true);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                  </svg>
                  Restrict
                </button>
              )}
              {candidate.isRestricted && !isSalesRole && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedCandidate(candidate);
                    setOpenMenuId(null);
                    setMenuPosition(null);
                    setShowUnrestrictModal(true);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-green-600 hover:bg-green-50 transition-colors"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Unrestrict
                </button>
              )}
            </div>
          </>,
          document.body
        );
      })()}

      {/* Modals remain the same for restrict/unrestrict functionality */}
      {showRestrictModal && selectedCandidate && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-900">Restrict Candidate</h2>
              <button
                onClick={() => setShowRestrictModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="mb-4">
              <p className="text-sm text-gray-600 mb-4">
                Restricting: <strong>{selectedCandidate.name}</strong>
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Reason for Restriction *</label>
                <textarea
                  value={restrictReason}
                  onChange={(e) => setRestrictReason(e.target.value)}
                  placeholder="Enter reason for restricting this candidate..."
                  rows={4}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent resize-none"
                />
              </div>

              <button
                onClick={handleRestrictCandidate}
                disabled={!restrictReason.trim()}
                className="w-full bg-red-600 text-white py-3 rounded-lg font-semibold hover:bg-red-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Restrict Candidate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unrestrict Modal */}
      {showUnrestrictModal && selectedCandidate && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-900">Unrestrict Candidate</h2>
              <button
                onClick={() => setShowUnrestrictModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="mb-4">
              <p className="text-sm text-gray-600 mb-4">
                Unrestricting: <strong>{selectedCandidate.name}</strong>
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Reason for Unrestriction *</label>
                <textarea
                  value={unrestrictReason}
                  onChange={(e) => setUnrestrictReason(e.target.value)}
                  placeholder="Enter reason for unrestricting this candidate..."
                  rows={4}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
                />
              </div>

              <button
                onClick={handleUnrestrictCandidate}
                disabled={!unrestrictReason.trim()}
                className="w-full bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Unrestrict Candidate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Job Notification Modal */}
      {showJobNotificationModal && selectedCandidate && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-900">Send Job Notification</h2>
              <button
                onClick={() => setShowJobNotificationModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="mb-4">
              <p className="text-sm text-gray-600 mb-4">
                Sending notification to: <strong>{selectedCandidate.name}</strong> ({selectedCandidate.email})
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Select Job</label>
                <select
                  value={selectedJobForNotification}
                  onChange={(e) => setSelectedJobForNotification(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">Select a job</option>
                  {availableJobs.map((job) => (
                    <option key={job.job_id} value={job.job_id.toString()}>
                      {job.job_title} - {job.locations}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={sendJobNotification}
                disabled={!selectedJobForNotification}
                className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Send Notification
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add to Job Modal */}
      {showAddToJobModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Add Candidates to Job</h2>
                <p className="text-sm text-gray-500 mt-0.5">{bulkSelectedIds.size} candidate{bulkSelectedIds.size !== 1 ? 's' : ''} selected</p>
              </div>
              <button
                onClick={() => { setShowAddToJobModal(false); setAddToJobId(''); }}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">Select Published Job</label>
              {publishedJobs.length === 0 ? (
                <div className="text-sm text-gray-500 bg-gray-50 rounded-lg p-4 text-center">
                  No published jobs found. Please publish a job first.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {publishedJobs.map((job) => (
                    <label
                      key={job.job_id}
                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${addToJobId === String(job.job_id) ? 'border-green-400 bg-green-50' : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'}`}
                    >
                      <input
                        type="radio"
                        name="addToJob"
                        value={String(job.job_id)}
                        checked={addToJobId === String(job.job_id)}
                        onChange={(e) => setAddToJobId(e.target.value)}
                        className="text-green-600"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">{job.job_title}</p>
                        {job.locations && <p className="text-xs text-gray-500 truncate">{job.locations}</p>}
                      </div>
                      {addToJobId === String(job.job_id) && <CheckSquare className="w-4 h-4 text-green-600 flex-shrink-0" />}
                    </label>
                  ))}
                </div>
              )}
              <div className="mt-4 bg-blue-50 border border-blue-100 rounded-lg p-3 text-xs text-blue-700">
                Selected candidates will be added to the <strong>Applied</strong> stage of the chosen job and will appear in the job pipeline board.
              </div>
            </div>
            <div className="flex gap-3 px-6 pb-6">
              <button
                onClick={() => { setShowAddToJobModal(false); setAddToJobId(''); }}
                className="flex-1 py-2.5 text-sm font-medium text-gray-700 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleAddToJob}
                disabled={!addToJobId || addToJobBusy}
                className="flex-1 py-2.5 text-sm font-semibold text-white bg-green-600 rounded-xl hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {addToJobBusy
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> Adding...</>
                  : <><PlusCircle className="w-4 h-4" /> Add Candidates</>
                }
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CandidateTracker;
