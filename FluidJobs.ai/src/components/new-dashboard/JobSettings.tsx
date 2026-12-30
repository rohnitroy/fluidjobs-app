import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useDashboardHeader } from './NewDashboardContainer';
import { JobStage } from './types';
import { Info, FileText, CheckSquare, DollarSign, Users, ClipboardList, Trash2, Calendar, MapPin, Briefcase, Upload, Sparkles, X, Plus, ChevronUp, ChevronDown, Edit3, GripVertical, Image, AlertCircle, Check, Bold, Italic, Underline, Strikethrough } from 'lucide-react';
import SuccessModal from '../SuccessModal';
import ImagePickerModal from '../common/ImagePickerModal';
import { formatJobTitle, getDuplicateTitleError } from '../../utils/jobTitleUtils';
import { locationService } from '../../services/locationService';
import './JobSettings.css';

// YYYY-MM-DD in local time. toISOString() would convert to UTC, turning midnight in India into the previous day.
const toDateInput = (value?: string | null) => value ? new Date(value).toLocaleDateString('en-CA') : '';

const educationSuggestions = [
  // Engineering & Technology
  'B.Tech (Computer Science)', 'B.Tech (Information Technology)', 'B.Tech (Electronics & Communication)',
  'B.Tech (Electrical Engineering)', 'B.Tech (Mechanical Engineering)', 'B.Tech (Civil Engineering)',
  'B.Tech (Chemical Engineering)', 'B.Tech (Biotechnology)', 'B.Tech (Aerospace Engineering)',
  'M.Tech (Computer Science)', 'M.Tech (Data Science)', 'M.Tech (AI & ML)', 'M.Tech (VLSI)',
  'M.Tech (Software Engineering)', 'M.Tech (Cybersecurity)',
  'BE (Computer Science)', 'BE (Electronics)', 'BE (Electrical)', 'BE (Mechanical)',
  'Diploma in Computer Engineering', 'Diploma in Electronics', 'Diploma in Mechanical Engineering',
  'Diploma in Civil Engineering', 'Diploma in Electrical Engineering',
  'B.Sc (Computer Science)', 'B.Sc (Information Technology)', 'B.Sc (Electronics)',
  'M.Sc (Computer Science)', 'M.Sc (Data Science)', 'M.Sc (Information Technology)',
  // Management
  'MBA (Finance)', 'MBA (Marketing)', 'MBA (Human Resources)', 'MBA (Operations)',
  'MBA (Business Analytics)', 'MBA (International Business)', 'MBA (IT Management)',
  'BBA', 'BMS', 'PGDM',
  // Commerce & Finance
  'B.Com', 'M.Com', 'CA (Chartered Accountant)', 'CMA', 'CS (Company Secretary)',
  'B.Com (Hons)', 'BBA (Finance)',
  // Arts & Science
  'BA', 'MA', 'B.Sc', 'M.Sc', 'BCA', 'MCA',
  // Law
  'LLB', 'LLM', 'BA LLB',
  // Medical & Life Sciences
  'MBBS', 'BDS', 'B.Pharm', 'M.Pharm', 'B.Sc (Nursing)',
  // General
  'Any Graduate', 'Any Post Graduate', 'Any Engineering Graduate',
  'Graduate in any discipline', 'Post Graduate in any discipline',
  '10th Pass', '12th Pass', 'ITI',
];

const skillsSuggestions = [
  'Python', 'JavaScript', 'Java', 'C#', 'TypeScript', 'Go', 'PHP', 'C++', 'Ruby', 'Swift', 'Kotlin', 'Rust', 'SQL', 'HTML5', 'CSS3',
  'React.js', 'Angular', 'Vue.js', 'Next.js', 'Svelte', 'Redux', 'Tailwind CSS', 'Bootstrap', 'Sass', 'Webpack',
  'Node.js', 'Express.js', 'Django', 'Flask', 'Spring Boot', '.NET', 'ASP.NET', 'Ruby on Rails', 'Laravel',
  'Data Structures', 'Algorithms', 'OOP', 'REST APIs', 'GraphQL', 'Microservices', 'Git', 'SDLC', 'TDD',
  'AWS', 'Microsoft Azure', 'Google Cloud', 'Docker', 'Kubernetes', 'CI/CD', 'Jenkins', 'GitHub Actions', 'Terraform', 'Ansible',
  'Machine Learning', 'Deep Learning', 'NLP', 'Computer Vision', 'TensorFlow', 'PyTorch', 'Pandas', 'NumPy', 'Scikit-learn',
  'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Elasticsearch', 'Database Design', 'Query Optimization',
  'Network Security', 'Application Security', 'Penetration Testing', 'SIEM', 'Cryptography',
  'Linux Administration', 'Windows Server', 'Active Directory', 'VMware', 'System Monitoring',
  'Agile', 'Scrum', 'Kanban', 'Jira', 'Project Management',
  'Figma', 'Sketch', 'Adobe XD', 'Wireframing', 'User Research', 'Usability Testing',
  'Communication', 'Teamwork', 'Problem Solving', 'Leadership', 'Time Management',
  'Generative AI', 'Prompt Engineering', 'MLOps', 'Blockchain', 'Smart Contracts', 'Solidity', 'Web3', 'IoT', 'AR/VR'
];

const domainSuggestions = [
  // Tech & Engineering
  'Software Engineering', 'Frontend Development', 'Backend Development', 'Full Stack Development',
  'Mobile Development', 'DevOps & SRE', 'Cloud Computing', 'Data Science', 'Machine Learning',
  'Artificial Intelligence', 'Data Engineering', 'Cybersecurity', 'IT & Systems',
  'Quality Assurance (QA)', 'Blockchain & Web3', 'Game Development', 'AR/VR/XR',
  'Embedded Systems', 'Network Engineering', 'Database Administration',

  // Product & Design
  'Product Management', 'Project Management', 'UI/UX Design', 'Product Design',
  'Graphic Design', 'Technical Writing', 'Scrum & Agile',

  // Business & Operations
  'Digital Marketing', 'Sales & Business Development', 'Human Resources (HR)',
  'Talent Acquisition', 'Finance & Accounting', 'Operations', 'Customer Success',
  'Legal & Compliance', 'Strategy & Consulting', 'Supply Chain & Logistics'
];

const JobSettings: React.FC<{ onDirtyChange?: (isDirty: boolean) => void; onSaveSuccess?: () => void; isReadOnly?: boolean }> = ({ onDirtyChange, onSaveSuccess, isReadOnly }) => {
  const { setHeaderActions } = useDashboardHeader();
  const currentUser = JSON.parse(sessionStorage.getItem('fluidjobs_user') || localStorage.getItem('superadmin') || '{}');
  
  // Check if user can approve jobs (Admin/SuperAdmin/HR)
  const canApproveJobs = ['admin', 'superadmin', 'hr'].includes(currentUser.role?.toLowerCase() || '');
  
  // Any role that isn't admin/superadmin/hr must go through approval flow
  const needsApproval = !canApproveJobs && !!currentUser.role;
  
  const isReadonlyStatus = !canApproveJobs;

  const { jobSlug } = useParams<{ jobSlug?: string }>();
  const jobId = jobSlug ? jobSlug.match(/^(\d+)/)?.[1] : null;

  const [jobDetails, setJobDetails] = useState({
    title: 'AI Lead',
    domain: 'Software Development',
    location: 'Remote',
    type: 'Full-time',
    minExperience: '3',
    maxExperience: '7',
    numberOfOpenings: '2',
    modeOfJob: 'Remote',
    description: '',
    requirements: [] as string[],
    skills: [] as string[],
    education: '',
    salary: {
      min: 0,
      max: 0,
      currency: 'INR',
      showToCandidate: true
    },
    registrationOpeningDate: '',
    registrationClosingDate: '',
    status: 'Active',
    statusReason: '',
    hiringManager: '',
    recruiters: [] as string[],
    accountId: null as number | null,
    // Populated from DB on mount via useEffect below
    interviewStages: [] as JobStage[]
  });

  const [activeSection, setActiveSection] = useState('basic');
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [locationInput, setLocationInput] = useState('');
  const [locationSuggestions, setLocationSuggestions] = useState<string[]>([]);
  const [loadingLocationSuggestions, setLoadingLocationSuggestions] = useState(false);
  const [showLocationSuggestions, setShowLocationSuggestions] = useState(false);
  const [skillInput, setSkillInput] = useState('');
  const [showSkillSuggestions, setShowSkillSuggestions] = useState(false);
  const [newStageInput, setNewStageInput] = useState('');
  const [currentStageType, setCurrentStageType] = useState<'standard' | 'custom'>('standard');
  const [showNewStageInput, setShowNewStageInput] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedImageId, setSelectedImageId] = useState<number | undefined>(undefined);
  const [users, setUsers] = useState<any[]>([]);
  const [teamAssignments, setTeamAssignments] = useState<{ [userId: string]: string[] }>({});
  // occupiedStages: stage name -> count of candidates currently in that stage
  const [occupiedStages, setOccupiedStages] = useState<Record<string, number>>({});
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [titleWarning, setTitleWarning] = useState('');
  const [isCheckingTitle, setIsCheckingTitle] = useState(false);
  const [showDomainSuggestions, setShowDomainSuggestions] = useState(false);
  const [apiDomainSuggestions, setApiDomainSuggestions] = useState<string[]>([]);
  const [showEducationSuggestions, setShowEducationSuggestions] = useState(false);
  const [educationInput, setEducationInput] = useState('');
  const [educationQualifications, setEducationQualifications] = useState<string[]>([]);
  const [minSalaryDisplay, setMinSalaryDisplay] = useState('');
  const [maxSalaryDisplay, setMaxSalaryDisplay] = useState('');

  const [showStatusModal, setShowStatusModal] = useState(false);
  const [statusAction, setStatusAction] = useState<'Paused' | 'Closed' | 'Active' | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [isChangingStatus, setIsChangingStatus] = useState(false);
  const [activeCandidatesCount, setActiveCandidatesCount] = useState<number>(0);
  const [jobActivityLog, setJobActivityLog] = useState<any[]>([]);

  const editorRef = useRef<HTMLDivElement>(null);
  const [isUserEditing, setIsUserEditing] = useState(false);
  const [isGeneratingFromPdf, setIsGeneratingFromPdf] = useState(false);
  const [uploadedPdfFile, setUploadedPdfFile] = useState<File | null>(null);
  const [pdfFileName, setPdfFileName] = useState('');
  const [uploadedPdfUrl, setUploadedPdfUrl] = useState('');
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);

  const validateSection = (sectionId: string) => {
    let newErrors: { [key: string]: string } = {};

    switch (sectionId) {
      case 'basic':
        if (!jobDetails.title.trim()) newErrors.title = 'Job title is required';
        else if (titleWarning) newErrors.title = getDuplicateTitleError(titleWarning);
        if (!jobDetails.domain) newErrors.domain = 'Job domain is required';
        if (!jobDetails.minExperience) newErrors.minExperience = 'Min experience is required';
        else if (!jobDetails.maxExperience) newErrors.maxExperience = 'Max experience is required';
        else if (parseFloat(jobDetails.minExperience) > parseFloat(jobDetails.maxExperience)) {
          newErrors.minExperience = 'Min experience cannot be greater than max experience';
        }
        if (!jobDetails.maxExperience) newErrors.maxExperience = 'Max experience is required';
        if (!jobDetails.type) newErrors.type = 'Job type is required';
        if (!jobDetails.numberOfOpenings || parseInt(jobDetails.numberOfOpenings) < 1) newErrors.numberOfOpenings = 'Valid number of openings is required';
        break;
      case 'image':
        if (!selectedImage) newErrors.selectedImage = 'Job posting image is required';
        break;
      case 'timeline':
        if (!jobDetails.registrationOpeningDate) newErrors.registrationOpeningDate = 'Registration opening date is required';
        // closing date is optional — auto-calculated to +6 months on save if not set
        break;
      case 'location':
        if (selectedLocations.length === 0) newErrors.locations = 'At least one location is required';
        if (!jobDetails.modeOfJob) newErrors.modeOfJob = 'Mode of job is required';
        break;
      case 'description': {
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = jobDetails.description;
        const textContent = tempDiv.textContent || tempDiv.innerText || '';
        if (!textContent.trim()) newErrors.description = 'Job description is required';
        break;
      }
      case 'requirements':
        if (jobDetails.skills.length === 0) newErrors.skills = 'At least one skill is required';
        break;
      case 'compensation':
        if (!minSalaryDisplay.trim()) newErrors.minSalary = 'Min CTC is required';
        else if (maxSalaryDisplay.trim() && parseInt(parseIndianCurrency(minSalaryDisplay)) > parseInt(parseIndianCurrency(maxSalaryDisplay))) {
          newErrors.minSalary = 'Min CTC cannot be greater than Max CTC';
        }
        break;
    }

    setErrors(prev => ({ ...prev, ...newErrors }));
    return Object.keys(newErrors).length === 0;
  };
  const [blockedStageName, setBlockedStageName] = useState<string | null>(null); // for locked-stage tooltip modal

  // --- Confirmation popup states ---
  const [showDiscardModal, setShowDiscardModal] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showNavigationWarningModal, setShowNavigationWarningModal] = useState(false);
  const [pendingSectionId, setPendingSectionId] = useState<string | null>(null);
  // Snapshot of original data to detect dirty state
  const originalJobDetails = useRef(JSON.stringify(jobDetails));
  const originalLocations = useRef(JSON.stringify(selectedLocations));
  const originalCoverImage = useRef<string | null>(null);
  const originalTeamAssignments = useRef(JSON.stringify({}));
  const jobLoadedRef = useRef(false); // guard: don't report dirty until initial load completes

  const isDirty = () => {
    if (!jobLoadedRef.current) return false; // not loaded yet — never dirty
    return JSON.stringify(jobDetails) !== originalJobDetails.current ||
      JSON.stringify(selectedLocations) !== originalLocations.current ||
      selectedImage !== originalCoverImage.current ||
      JSON.stringify(teamAssignments) !== originalTeamAssignments.current;
  };

  // Load location suggestions when user types
  useEffect(() => {
    if (!locationInput || locationInput.length < 1) {
      setLocationSuggestions([]);
      return;
    }

    const loadLocations = async () => {
      setLoadingLocationSuggestions(true);
      try {
        const suggestions = await locationService.searchLocations(locationInput);
        setLocationSuggestions(suggestions.slice(0, 10));
      } catch (error) {
        console.error('Error loading location suggestions:', error);
        setLocationSuggestions([]);
      } finally {
        setLoadingLocationSuggestions(false);
      }
    };

    const timer = setTimeout(loadLocations, 300);
    return () => clearTimeout(timer);
  }, [locationInput]);

  // Load real hiring stages AND selected image from DB for this job on mount
  useEffect(() => {
    if (!jobId) return;
    
    console.log(`%c[JobSettings] Loading job ${jobId}`, 'color: purple; font-weight: bold');
    
    // Reset loaded flag so dirty detection is suppressed during load
    jobLoadedRef.current = false;
    setJobDetails({
      title: 'Loading...',
      domain: '',
      location: '',
      type: 'Full-time',
      minExperience: '0',
      maxExperience: '0',
      numberOfOpenings: '1',
      modeOfJob: 'Remote',
      description: '',
      requirements: [],
      skills: [],
      education: '',
      salary: { min: 0, max: 0, currency: 'INR', showToCandidate: true },
      registrationOpeningDate: '',
      registrationClosingDate: '',
      status: 'Active', // Default until loaded
      statusReason: '',
      hiringManager: '',
      recruiters: [],
      accountId: null,
      interviewStages: []
    });
    setJobActivityLog([]);
    setSelectedImage(null);
    setTeamAssignments({});

    const controller = new AbortController();
    const signal = controller.signal;

    const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
    fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/${jobId}`, {
      headers: token ? { 'Authorization': `Bearer ${token}` } : {},
      signal
    })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data) { 
          console.warn('[JobSettings] Could not fetch job', jobId); 
          return; 
        }
        // Prefer hiring_process (full objects) over interview_stages (plain strings)
        // Both are now returned by the API; hiring_process has richer metadata
        const rawStages: any[] = (Array.isArray(data.hiring_process) && data.hiring_process.length > 0)
          ? data.hiring_process
          : (data.interview_stages || data.stages || []);
        console.log('[JobSettings] raw stages from API for job', jobId, rawStages);
        let loaded: JobStage[] = [];
        if (Array.isArray(rawStages) && rawStages.length > 0) {
          loaded = rawStages
            .map((s: any, idx: number) => {
              const name = typeof s === 'string' ? s : (s.name || '');
              return {
                id: s.id || `stage_${idx}`,
                name,
                type: (s.type as 'standard' | 'custom') || 'standard',
                isMandatory: s.isMandatory ?? false,
                remarksRequired: s.remarksRequired ?? false,
                order: s.order || idx + 1
              };
            })
            // Filter out corrupted entries like "[object Object]"
            .filter(s => s.name && s.name !== '[object Object]' && s.name.trim() !== '');

          // Apply canonical order so HM Review always precedes CV Shortlist
          const CANONICAL_ORDER: Record<string, number> = {
            'Screening': 1, 'HM Review': 2, 'CV Shortlist': 3,
            'Assessment': 4, 'Assignment': 4, 'L1 Technical': 5, 'L2 Technical': 6,
            'L3 Technical': 7, 'L4 Technical': 8, 'HR Round': 9, 'Management Round': 10,
          };
          loaded.sort((a, b) => {
            const oa = CANONICAL_ORDER[a.name] ?? 99;
            const ob = CANONICAL_ORDER[b.name] ?? 99;
            return oa - ob;
          });
          loaded.forEach((s, i) => { s.order = i + 1; });
        }

        // Load the main job details - DO NOT use prev state to avoid pollution
        const normalizedStatus = data.status ? (data.status.charAt(0).toUpperCase() + data.status.slice(1).toLowerCase()) : 'Active';
        
        console.log(`%c[JobSettings] Job ${jobId} loaded`, 'color: blue; font-weight: bold');
        console.log(`  Raw status from API: "${data.status}"`);
        console.log(`  Normalized status: "${normalizedStatus}"`);
        console.log(`  Title: "${data.title}"`);
        
        setJobDetails({
          title: data.title || 'Untitled Job',
          domain: data.industry || data.job_domain || '',
          location: data.location || '',
          type: data.jobType || data.type || 'Full-time',
          minExperience: data.minExperience || data.min_experience || '0',
          maxExperience: data.maxExperience || data.max_experience || '0',
          numberOfOpenings: data.noOfOpenings || data.no_of_openings || '1',
          modeOfJob: data.modeOfJob || data.mode_of_job || 'Remote',
          description: data.description || '',
          skills: data.skills || [],
          requirements: Array.isArray(data.requirements) ? data.requirements : [],
          education: data.education || '',
          status: normalizedStatus,
          statusReason: data.status_reason || data.statusReason || '',
          accountId: data.account_id || data.accountId || null,
          salary: {
            min: data.minSalary || data.min_salary || 0,
            max: data.maxSalary || data.max_salary || 0,
            currency: 'INR',
            showToCandidate: data.showSalaryToCandidate !== undefined ? data.showSalaryToCandidate : true
          },
          registrationOpeningDate: toDateInput(data.registrationOpeningDate || data.registration_opening_date),
          registrationClosingDate: toDateInput(data.registrationClosingDate || data.registration_closing_date),
          hiringManager: '',
          recruiters: [],
          interviewStages: loaded
        });
        // Load selected locations from API response
        console.log('[JobSettings] Loading locations from API:', data.locations);
        setSelectedLocations(data.locations || []);
        console.log('[JobSettings] setSelectedLocations called with:', data.locations || []);
        // Initialize salary display states
        const rawMin = parseInt(data.minSalary || data.min_salary || 0) || 0;
        const rawMax = parseInt(data.maxSalary || data.max_salary || 0) || 0;
        const fmtIndian = (n: number) => {
          const s = String(n);
          const last3 = s.slice(-3);
          const rest = s.slice(0, -3);
          return rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3 : last3;
        };
        if (rawMin) setMinSalaryDisplay(fmtIndian(rawMin));
        if (rawMax) setMaxSalaryDisplay(fmtIndian(rawMax));
        // Also init education input
        if (data.education_qualifications && Array.isArray(data.education_qualifications)) {
          setEducationQualifications(data.education_qualifications);
        } else if (data.education) {
          setEducationQualifications([data.education]);
        }

        // Refresh snapshot with FULL data — mark as loaded so isDirty() becomes active
        setTimeout(() => {
          setJobDetails(latest => {
            originalJobDetails.current = JSON.stringify(latest);
            jobLoadedRef.current = true; // now safe to detect real changes
            return latest;
          });
          // Also update originalLocations snapshot
          originalLocations.current = JSON.stringify(data.locations || []);
        }, 150);

        // Load the saved cover image
        if (data.selectedImage || data.selected_image) {
          setSelectedImage(data.selectedImage || data.selected_image);
          originalCoverImage.current = data.selectedImage || data.selected_image;
        }
        if (data.cover_image_id) {
          setSelectedImageId(data.cover_image_id);
        }

        // Load team assignments
        if (data.team_assignments && typeof data.team_assignments === 'object') {
          setTeamAssignments(data.team_assignments);
          originalTeamAssignments.current = JSON.stringify(data.team_assignments);
        }
      })
      .catch(err => { if (err.name !== 'AbortError') console.error('[JobSettings] Error loading stages:', err); });

    // Fetch job activity log
    const fetchActivityLog = async () => {
      try {
        const res = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/${jobId}/activity`, {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {},
          signal
        });
        if (res.ok) {
          const logData = await res.json();
          setJobActivityLog(logData.activity || []);
        }
      } catch (e: any) {
        if (e.name !== 'AbortError') console.error('[JobSettings] Error fetching activity log:', e);
      }
    };
    fetchActivityLog();

    return () => controller.abort();
  }, [jobId]); // run once on mount

  // Report dirty state to parent (NewDashboardContainer) for tab/route navigation protection
  useEffect(() => {
    if (onDirtyChange) {
      onDirtyChange(isDirty());
    }
  }, [jobDetails, selectedLocations, teamAssignments, onDirtyChange]);

  // Browser close/refresh warning when dirty
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  });

  // Filter local tech domains based on user input
  useEffect(() => {
    const term = jobDetails.domain?.trim().toLowerCase() || '';
    if (!term) {
      setApiDomainSuggestions([]);
      return;
    }

    const matched = domainSuggestions.filter(domain =>
      domain.toLowerCase().includes(term)
    );

    setApiDomainSuggestions(matched.slice(0, 8));
  }, [jobDetails.domain]);

  // Debounced job title duplicate check
  useEffect(() => {
    if (!jobDetails.title?.trim()) {
      setTitleWarning('');
      return;
    }
    const timer = setTimeout(async () => {
      setIsCheckingTitle(true);
      try {
        const baseUrl = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';
        let url = `${baseUrl}/api/jobs-enhanced/check-title?title=${encodeURIComponent(jobDetails.title)}`;
        if (jobId) url += `&exclude_job_id=${jobId}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.exists) {
          setTitleWarning('⚠️ A different job with this title already exists. Using a unique title is strongly recommended to avoid confusion on the Jobs and Careers pages.');
        } else {
          setTitleWarning('');
        }
      } catch (err) {
        console.warn('[check-title] Failed:', err);
        setTitleWarning('');
      } finally {
        setIsCheckingTitle(false);
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [jobDetails.title, jobId]);

  const titleChanged = jobDetails.title.trim() !== String(JSON.parse(originalJobDetails.current).title || '').trim();

  const handleCancelClick = () => {
    if (isDirty()) {
      setShowDiscardModal(true);
    }
    // If not dirty, nothing to discard
  };

  const handleStatusClick = async (newStatus: string) => {
    if (isReadonlyStatus) return;
    if ((jobDetails.status || '').toLowerCase() === newStatus.toLowerCase()) return;

    if (newStatus === 'Active') {
      // Reactivation also requires a reason
      setStatusAction('Active' as any);
      setStatusReason('');
      setShowStatusModal(true);
    } else {
      if (newStatus === 'Closed') {
        const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
        try {
          const res = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/${jobId}/active-candidates-count`, {
            headers: token ? { 'Authorization': `Bearer ${token}` } : {}
          });
          if (res.ok) {
            const data = await res.json();
            setActiveCandidatesCount(data.count || 0);
          }
        } catch (e) {
          console.error('Error fetching candidates count:', e);
        }
      }
      setStatusAction(newStatus as 'Paused' | 'Closed');
      setStatusReason('');
      setShowStatusModal(true);
    }
  };

  const confirmStatusChange = async (status: string, reason: string) => {
    if (!jobId) return;
    setIsChangingStatus(true);
    const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');

    console.log(`[JobSettings] Changing job ${jobId} status to "${status}" with reason: "${reason}"`);

    try {
      const res = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/${jobId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          status,
          reason,
          isReactivation: status === 'Active' && jobDetails.status === 'Paused'
        })
      });

      const resData = await res.json();
      console.log(`[JobSettings] Status change response:`, resData);

      if (res.ok) {
        // Normalize stored status back to display value
        const displayStatus = resData.status || status;
        console.log(`[JobSettings] Status updated successfully. Display status: "${displayStatus}"`);
        
        setJobDetails(prev => ({ ...prev, status: displayStatus, statusReason: reason || '' }));
        const currentSnap = originalJobDetails.current ? JSON.parse(originalJobDetails.current) : {};
        originalJobDetails.current = JSON.stringify({ ...currentSnap, status: displayStatus, statusReason: reason || '' });

        // Refresh activity log
        const logRes = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/${jobId}/activity`, {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {}
        });
        if (logRes.ok) {
          const logData = await logRes.json();
          setJobActivityLog(logData.activity || []);
        }

        setShowStatusModal(false);
        if (onSaveSuccess) onSaveSuccess(); // Refresh parent dashboards
        
        // Notify other components (jobs list, careers page) to re-fetch
        console.log(`[JobSettings] Dispatching jobStatusChanged event for job ${jobId}`);
        window.dispatchEvent(new CustomEvent('jobStatusChanged', { detail: { jobId, status: displayStatus } }));
      } else {
        console.error(`[JobSettings] Status change failed:`, resData);
        alert(resData.error || 'Failed to update job status');
      }
    } catch (err) {
      console.error('[JobSettings] Failed to update status', err);
      alert('Error updating job status.');
    } finally {
      setIsChangingStatus(false);
    }
  };

  const handleConfirmDiscard = () => {
    // Reset to original snapshot
    setJobDetails(JSON.parse(originalJobDetails.current));
    setSelectedLocations(JSON.parse(originalLocations.current));
    setTeamAssignments(JSON.parse(originalTeamAssignments.current));
    setShowDiscardModal(false);
  };

  // Guard internal section switching
  const handleSectionClick = (sectionId: string) => {
    if (!validateSection(activeSection)) {
      return; // prevent navigation if current section is invalid
    }

    if (isDirty()) {
      setPendingSectionId(sectionId);
      setShowNavigationWarningModal(true);
    } else {
      setActiveSection(sectionId);
    }
  };

  const handleConfirmSectionNavigation = () => {
    // Discard changes and navigate to pending section
    setJobDetails(JSON.parse(originalJobDetails.current));
    setSelectedLocations(JSON.parse(originalLocations.current));
    setTeamAssignments(JSON.parse(originalTeamAssignments.current));
    setShowNavigationWarningModal(false);
    if (pendingSectionId) {
      setActiveSection(pendingSectionId);
      setPendingSectionId(null);
    }
  };

  const handleCancelSectionNavigation = () => {
    setShowNavigationWarningModal(false);
    setPendingSectionId(null);
  };

  const SECTION_ORDER = ['basic', 'image', 'timeline', 'location', 'requirements', 'compensation', 'description', 'process', 'team'];

  const handleNextSection = () => {
    if (!validateSection(activeSection)) return; // block if current section invalid
    const currentIndex = SECTION_ORDER.indexOf(activeSection);
    if (currentIndex < SECTION_ORDER.length - 1) {
      setActiveSection(SECTION_ORDER[currentIndex + 1]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrevSection = () => {
    const currentIndex = SECTION_ORDER.indexOf(activeSection);
    if (currentIndex > 0) {
      setActiveSection(SECTION_ORDER[currentIndex - 1]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const handleSaveClick = () => {
    if (titleWarning) {
      // Don't allow saving when a duplicate title exists
      setErrors(prev => ({ ...prev, title: getDuplicateTitleError(titleWarning) }));
      return;
    }
    setErrors(prev => { const e = { ...prev }; delete e.teamAssignments; return e; });
    if (isDirty()) {
      // Check before saving: details and stages are saved separately, so a refusal midway leaves a half-saved job
      if (jobDetails.interviewStages.length === 0) {
        alert('Nothing was saved: this job has no hiring stages loaded. Refresh the page, or add a stage under Hiring Process.');
        return;
      }
      if (needsApproval) {
        // Recruiter/Sales: Submit for approval
        setShowApprovalModal(true);
      } else {
        // Admin/SuperAdmin: Direct save
        setShowSaveModal(true);
      }
    }
  };

  const handleConfirmApprovalRequest = async () => {
    try {
      setIsSaving(true);

      const payload = {
        job_id: jobId || 1, // Fallback to 1 if no valid slug
        changes_json: {
          ...jobDetails,
          locations: selectedLocations,
          education_qualifications: educationQualifications,
          ...(selectedImage && selectedImage !== originalCoverImage.current && { selectedImage, coverImageId: selectedImageId }),
          ...(JSON.stringify(teamAssignments) !== originalTeamAssignments.current && {
            teamAssignments,
            teamNames: Object.fromEntries(users.map(u => [u.id, u.name])) // shown to the reviewer
          })
        }
      };

      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');

      const response = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/edit-request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error('Failed to submit edit request');
      }

      setIsSaving(false);
      setShowApprovalModal(false);
      setShowSuccessModal(true);
      setTimeout(() => setShowSuccessModal(false), 3000);

      originalJobDetails.current = JSON.stringify(jobDetails);
      originalLocations.current = JSON.stringify(selectedLocations);
      originalCoverImage.current = selectedImage;
      originalTeamAssignments.current = JSON.stringify(teamAssignments);
      // Explicitly notify parent that dirty state is cleared after save
      if (onDirtyChange) onDirtyChange(false);
    } catch (error) {
      console.error('Error submitting edit request:', error);
      setIsSaving(false);
      setShowApprovalModal(false);
      alert('Failed to submit edit request. Please try again.');
    }
  };

  const handleConfirmSave = async () => {
    try {
      setIsSaving(true);

      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
      if (jobId && token) {
        // 1. Save main job details
        // Auto-calculate closing date if not set (+6 months from opening)
        let closingDate = jobDetails.registrationClosingDate;
        if (!closingDate && jobDetails.registrationOpeningDate) {
          const openDate = new Date(jobDetails.registrationOpeningDate);
          openDate.setMonth(openDate.getMonth() + 6);
          closingDate = openDate.toISOString().split('T')[0];
        }

        const jobUpdatePayload = {
          title: jobDetails.title,
          job_title: jobDetails.title,
          domain: jobDetails.domain,
          job_domain: jobDetails.domain,
          type: jobDetails.type,
          job_type: jobDetails.type,
          locations: selectedLocations,
          minExperience: jobDetails.minExperience,
          min_experience: jobDetails.minExperience,
          maxExperience: jobDetails.maxExperience,
          max_experience: jobDetails.maxExperience,
          numberOfOpenings: jobDetails.numberOfOpenings,
          no_of_openings: jobDetails.numberOfOpenings,
          modeOfJob: jobDetails.modeOfJob,
          mode_of_job: jobDetails.modeOfJob,
          description: jobDetails.description,
          job_description: jobDetails.description,
          skills: jobDetails.skills,
          requirements: jobDetails.requirements,
          education: jobDetails.education,
          education_qualifications: educationQualifications,
          salary: jobDetails.salary,
          registrationOpeningDate: jobDetails.registrationOpeningDate,
          registration_opening_date: jobDetails.registrationOpeningDate,
          registrationClosingDate: closingDate,
          registration_closing_date: closingDate,
        };

        const jobRes = await fetch(
          `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/${jobId}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify(jobUpdatePayload)
          }
        );
        
        if (!jobRes.ok) {
          const err = await jobRes.json().catch(() => ({}));
          throw new Error(err.error || `Failed to update job`);
        }

        // 2. Save hiring stages — send plain name strings, not full objects
        const stagesRes = await fetch(
          `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/update-stages/${jobId}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ interview_stages: jobDetails.interviewStages.map(s => s.name) })
          }
        );
        if (!stagesRes.ok) {
          const err = await stagesRes.json().catch(() => ({}));
          throw new Error(err.error || `Failed to update stages`);
        }

        // 3. Save selected image if changed
        if (selectedImage) {
          await fetch(
            `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/update-image/${jobId}`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
              body: JSON.stringify({ selected_image: selectedImage, cover_image_id: selectedImageId })
            }
          ).catch(() => { }); // non-blocking
        }

        // 4. Save team assignments
        await fetch(
          `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/update-team-assignments/${jobId}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ team_assignments: teamAssignments })
          }
        ).catch(() => { }); // non-blocking
      }

      // Update the snapshot to the new saved state
      originalJobDetails.current = JSON.stringify(jobDetails);
      originalLocations.current = JSON.stringify(selectedLocations);
      originalCoverImage.current = selectedImage;
      originalTeamAssignments.current = JSON.stringify(teamAssignments);

      // Explicitly clear dirty flag in parent
      if (onDirtyChange) onDirtyChange(false);
      // Notify parent to refresh pipeline stages
      if (onSaveSuccess) onSaveSuccess();
      // Notify jobs list to re-fetch
      window.dispatchEvent(new CustomEvent('jobStatusChanged', { detail: { jobId } }));

      setIsSaving(false);
      setShowSaveModal(false);
      setShowSuccessModal(true);
      setTimeout(() => setShowSuccessModal(false), 3000);
    } catch (error) {
      console.error('Error saving job settings:', error);
      setIsSaving(false);
      setShowSaveModal(false);
      alert(`Failed to save job settings: ${error instanceof Error ? error.message : 'please try again.'}`);
    }
  };

  // Predefined stage options for quick selection — must match InterviewStage enum values
  const predefinedStages = [
    'HM Review',
    'CV Shortlist',
    'Assessment',
    'L1 Technical',
    'L2 Technical',
    'L3 Technical',
    'L4 Technical',
    'HR Round',
    'Management Round',
    'Offer Extended',
    'Reference Check',
    'Background Verification'
  ];

  // Options
  const domainOptions = [
    'Software Development', 'Data Science', 'Machine Learning', 'Web Development',
    'Mobile Development', 'DevOps', 'Quality Assurance', 'UI/UX Design',
    'Product Management', 'Digital Marketing', 'Sales', 'Human Resources', 'Finance', 'Operations'
  ];

  const experienceOptions = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10+'];
  const openingsOptions = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '10+'];
  const modeOptions = ['Remote', 'Hybrid', 'On-site'];

  const handleInputChange = (field: string, value: any) => {
    if (field === 'title' && typeof value === 'string') {
      setJobDetails(prev => ({
        ...prev,
        title: formatJobTitle(value)
      }));
    } else {
      setJobDetails(prev => {
        const updated = { ...prev, [field]: value };
        // Cross-validate min/max experience
        if (field === 'minExperience' || field === 'maxExperience') {
          const min = parseFloat(field === 'minExperience' ? value : prev.minExperience);
          const max = parseFloat(field === 'maxExperience' ? value : prev.maxExperience);
          if (!isNaN(min) && !isNaN(max) && min > max) {
            setErrors(errs => ({ ...errs, minExperience: 'Min experience cannot be greater than max experience' }));
          } else {
            setErrors(errs => ({ ...errs, minExperience: '' }));
          }
        }
        return updated;
      });
    }
  };

  const execEditorCommand = (command: string, value?: string) => {
    document.execCommand(command, false, value);
    editorRef.current?.focus();
  };

  const handleEditorChange = () => {
    if (editorRef.current) {
      setIsUserEditing(true);
      handleInputChange('description', editorRef.current.innerHTML);
      if (errors.description) setErrors(prev => ({ ...prev, description: '' }));
    }
  };

  useEffect(() => {
    if (editorRef.current && !isUserEditing) {
      // Sync DB/State data to contentEditable div when loaded/updated externally
      editorRef.current.innerHTML = jobDetails.description || '';
    }
  }, [jobDetails.description, isUserEditing]);

  // When the user navigates TO the description section, always populate the editor
  // with the current description (the ref only mounts when the section is active)
  useEffect(() => {
    if (activeSection === 'description') {
      setIsUserEditing(false);
      // Use a microtask to ensure the DOM has mounted the contentEditable div
      setTimeout(() => {
        if (editorRef.current) {
          editorRef.current.innerHTML = jobDetails.description || '';
        }
      }, 0);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection]);

  const generateDescription = async () => {
    setIsGeneratingFromPdf(true);

    try {
      // --- BRANCH 1: PDF uploaded → extract text directly, display as-is ---
      if (uploadedPdfFile) {
        const formDataGenerate = new FormData();
        formDataGenerate.append('jdFile', uploadedPdfFile);
        formDataGenerate.append('show_salary_to_candidate', String(jobDetails.salary.showToCandidate));
        const pdfRes = await fetch(
          `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/generate-jd-from-pdf`,
          { method: 'POST', body: formDataGenerate }
        );
        const pdfData = await pdfRes.json();
        if (pdfData.success && pdfData.jobDescription) {
          setIsUserEditing(false);
          handleInputChange('description', pdfData.jobDescription);
          if (errors.description) setErrors(prev => ({ ...prev, description: '' }));
        } else {
          alert(pdfData.error || 'Failed to extract text from PDF. Please check the file and try again.');
        }
        return;
      }

      // --- BRANCH 2: No PDF → call backend AI proxy with form data ---
      const response = await fetch(
        `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/ai/generate-jd`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            job_title: jobDetails.title,
            job_domain: jobDetails.domain,
            min_experience: jobDetails.minExperience,
            max_experience: jobDetails.maxExperience,
            job_type: jobDetails.type,
            location: selectedLocations,
            skills: jobDetails.skills,
            education: jobDetails.education,
            min_salary: jobDetails.salary.min,
            max_salary: jobDetails.salary.max,
            show_salary_to_candidate: jobDetails.salary.showToCandidate
          })
        }
      );

      const data = await response.json();
      if (data.success && data.description) {
        setIsUserEditing(false);
        handleInputChange('description', data.description);
        if (errors.description) setErrors(prev => ({ ...prev, description: '' }));
      } else {
        alert('Failed to generate description. Please try again.');
      }
    } catch (error) {
      console.error('[generateDescription] Error:', error);
      alert('Failed to generate description. Please check your connection and try again.');
    } finally {
      setIsGeneratingFromPdf(false);
    }
  };

  const handleSalaryChange = (field: string, value: number | string | boolean) => {
    setJobDetails(prev => ({
      ...prev,
      salary: {
        ...prev.salary,
        [field]: value
      }
    }));
  };

  // Format number to Indian comma style: 5,00,000
  const formatIndianCurrency = (val: string): string => {
    // Remove all non-numeric characters
    const num = val.replace(/[^0-9]/g, '');
    if (!num) return '';
    
    const lastThree = num.slice(-3);
    const rest = num.slice(0, -3);
    const formatted = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree : lastThree;
    return formatted;
  };

  const parseIndianCurrency = (val: string): string => val.replace(/,/g, '');

  const numberToWords = (num: number): string => {
    if (!num || num === 0) return 'Zero Rupees';
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const convert = (n: number): string => {
      if (n === 0) return '';
      if (n < 10) return ones[n];
      if (n < 20) return teens[n - 10];
      if (n < 100) return (tens[Math.floor(n / 10)] + ' ' + ones[n % 10]).trim();
      if (n < 1000) return (ones[Math.floor(n / 100)] + ' Hundred' + (convert(n % 100) ? ' ' + convert(n % 100) : '')).trim();
      if (n < 100000) return (convert(Math.floor(n / 1000)) + ' Thousand' + (convert(n % 1000) ? ' ' + convert(n % 1000) : '')).trim();
      if (n < 10000000) return (convert(Math.floor(n / 100000)) + ' Lakh' + (convert(n % 100000) ? ' ' + convert(n % 100000) : '')).trim();
      return (convert(Math.floor(n / 10000000)) + ' Crore' + (convert(n % 10000000) ? ' ' + convert(n % 10000000) : '')).trim();
    };
    return convert(num) + ' Rupees';
  };

  const filteredEducation = educationSuggestions.filter(e =>
    e.toLowerCase().includes(educationInput.toLowerCase())
  ).slice(0, 8);

  const filteredSkills = skillsSuggestions.filter(s =>
    s.toLowerCase().includes(skillInput.toLowerCase()) &&
    !jobDetails.skills.includes(s)
  ).slice(0, 10);

  const addRequirement = () => {
    setJobDetails(prev => ({
      ...prev,
      requirements: [...prev.requirements, '']
    }));
  };

  const updateRequirement = (index: number, value: string) => {
    setJobDetails(prev => ({
      ...prev,
      requirements: prev.requirements.map((req, i) => i === index ? value : req)
    }));
  };

  const removeRequirement = (index: number) => {
    setJobDetails(prev => ({
      ...prev,
      requirements: prev.requirements.filter((_, i) => i !== index)
    }));
  };

  const addLocation = (city: string) => {
    if (!selectedLocations.includes(city)) {
      setSelectedLocations([...selectedLocations, city]);
      setLocationInput('');
      setShowLocationSuggestions(false);
      if (errors.locations) setErrors(prev => ({ ...prev, locations: '' }));
    }
  };

  const removeLocation = (city: string) => {
    setSelectedLocations(selectedLocations.filter(loc => loc !== city));
  };

  const addSkill = () => {
    if (skillInput.trim() && !jobDetails.skills.includes(skillInput.trim())) {
      setJobDetails(prev => ({
        ...prev,
        skills: [...prev.skills, skillInput.trim()]
      }));
      setSkillInput('');
      if (errors.skills) setErrors(prev => ({ ...prev, skills: '' }));
    }
  };

  const removeSkill = (skill: string) => {
    setJobDetails(prev => ({
      ...prev,
      skills: prev.skills.filter(s => s !== skill)
    }));
  };



  const addHiringStage = (stageName?: string) => {
    const nameToAdd = stageName || newStageInput;
    if (nameToAdd.trim()) {
      const newStage: JobStage = {
        id: `stage_${Date.now()}`,
        name: nameToAdd.trim(),
        type: currentStageType,
        isMandatory: false,
        remarksRequired: true,
        order: jobDetails.interviewStages.length + 1
      };

      setJobDetails(prev => ({
        ...prev,
        interviewStages: [...prev.interviewStages, newStage]
      }));
      setNewStageInput('');
      setShowNewStageInput(false);
    }
  };

  const removeHiringStage = (index: number) => {
    const stage = jobDetails.interviewStages[index];
    if (stage.isMandatory) return;

    const count = occupiedStages[stage.name] || 0;
    if (count > 0) {
      setBlockedStageName(stage.name);
      return;
    }

    setJobDetails(prev => ({
      ...prev,
      interviewStages: prev.interviewStages.filter((_, i) => i !== index)
    }));
  };

  const moveStageUp = (index: number) => {
    if (index > 0) {
      const newStages = [...jobDetails.interviewStages];
      [newStages[index - 1], newStages[index]] = [newStages[index], newStages[index - 1]];
      newStages.forEach((s, i) => s.order = i + 1);
      setJobDetails(prev => ({ ...prev, interviewStages: newStages }));
    }
  };

  const moveStageDown = (index: number) => {
    if (index < jobDetails.interviewStages.length - 1) {
      const newStages = [...jobDetails.interviewStages];
      [newStages[index], newStages[index + 1]] = [newStages[index + 1], newStages[index]];
      newStages.forEach((s, i) => s.order = i + 1);
      setJobDetails(prev => ({ ...prev, interviewStages: newStages }));
    }
  };

  // Drag-and-drop state for stage reordering
  const dragIndexRef = useRef<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const handleStageDragStart = (e: React.DragEvent, index: number) => {
    if (jobDetails.interviewStages[index].isMandatory) { e.preventDefault(); return; }
    dragIndexRef.current = index;
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleStageDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    const from = dragIndexRef.current;
    if (from === null || from === index) return;
    // Block drop onto or adjacent to mandatory stages
    const stages = jobDetails.interviewStages;
    if (stages[index].isMandatory) return;
    e.dataTransfer.dropEffect = 'move';
    setDragOverIndex(index);
  };

  const handleStageDrop = (e: React.DragEvent, toIndex: number) => {
    e.preventDefault();
    const fromIndex = dragIndexRef.current;
    if (fromIndex === null || fromIndex === toIndex) { dragIndexRef.current = null; setDragOverIndex(null); return; }
    const stages = jobDetails.interviewStages;
    if (stages[toIndex].isMandatory || stages[fromIndex].isMandatory) { dragIndexRef.current = null; setDragOverIndex(null); return; }
    const newStages = [...stages];
    const [moved] = newStages.splice(fromIndex, 1);
    newStages.splice(toIndex, 0, moved);
    newStages.forEach((s, i) => s.order = i + 1);
    setJobDetails(prev => ({ ...prev, interviewStages: newStages }));
    dragIndexRef.current = null;
    setDragOverIndex(null);
  };

  const handleStageDragEnd = () => { dragIndexRef.current = null; setDragOverIndex(null); };

  const updateStageName = (index: number, newName: string) => {
    setJobDetails(prev => ({
      ...prev,
      interviewStages: prev.interviewStages.map((stage, i) =>
        i === index ? { ...stage, name: newName } : stage
      )
    }));
  };

  const toggleStageRemarks = (index: number) => {
    setJobDetails(prev => ({
      ...prev,
      interviewStages: prev.interviewStages.map((stage, i) =>
        i === index ? { ...stage, remarksRequired: !stage.remarksRequired } : stage
      )
    }));
  };

  // Fetch occupied stages: how many candidates are currently in each stage for this job
  useEffect(() => {
    const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
    if (!jobId || !token) return;
    fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/pipeline-stages/${jobId}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data?.success && Array.isArray(data.stages)) {
          const counts: Record<string, number> = {};
          data.stages.forEach((s: any) => {
            const stage = s.current_stage || '';
            if (stage) counts[stage] = (counts[stage] || 0) + 1;
          });
          setOccupiedStages(counts);
        }
      })
      .catch(() => { });
  }, [jobId]);

  // Fetch users for team assignment — scoped to the job's account
  useEffect(() => {
    const accountId = jobDetails.accountId;
    if (!accountId) return;

    const fetchUsers = async () => {
      try {
        const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
        if (!token) return;

        const response = await fetch(
          `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/auth/account-users/${accountId}`,
          { headers: { 'Authorization': `Bearer ${token}` } }
        );

        if (response.ok) {
          const data = await response.json();
          setUsers(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        console.error('[JobSettings] Error fetching users:', error);
      }
    };

    fetchUsers();
  }, [jobDetails.accountId]);

  useEffect(() => {
    // Don't show save/cancel buttons in read-only mode
    if (!isReadOnly) {
      setHeaderActions(
        <div className="flex gap-2">
          <button
            onClick={handleCancelClick}
            className="px-3 py-1.5 bg-white border border-gray-300 text-gray-700 text-xs font-medium rounded-lg hover:bg-gray-50 transition-all"
          >
            Cancel
          </button>
          <button
            onClick={handleSaveClick}
            disabled={!!titleWarning || isCheckingTitle}
            className="px-3 py-1.5 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Save Changes
          </button>
        </div>
      );
    }
    return () => setHeaderActions(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setHeaderActions, jobDetails, selectedLocations, selectedImage, teamAssignments, titleWarning, isCheckingTitle, isReadOnly, needsApproval]);

  const sections = [
    { id: 'basic', label: 'Basic Information', icon: Info },
    { id: 'image', label: 'Job Image', icon: Image },
    { id: 'timeline', label: 'Timeline & Dates', icon: Calendar },
    { id: 'location', label: 'Location & Mode', icon: MapPin },
    { id: 'requirements', label: 'Requirements & Skills', icon: CheckSquare },
    { id: 'compensation', label: 'Compensation', icon: DollarSign },
    { id: 'description', label: 'Job Description', icon: FileText },
    { id: 'process', label: 'Hiring Process', icon: ClipboardList },
    { id: 'team', label: 'Team & Recruiters', icon: Users },
  ];

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12">
      {/* Read-Only Mode Banner */}
      {isReadOnly && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-semibold text-yellow-900">View-Only Mode</h4>
            <p className="text-sm text-yellow-700 mt-1">
              You have read-only access to this job's settings. Contact an Admin or HR to make changes.
            </p>
          </div>
        </div>
      )}
      
      {/* Header */}


      {/* Job Status Card */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-1">Job Status</h3>
        <p className="text-sm text-gray-500 mb-5">
          Control the visibility of this job opening on the public careers page.
        </p>

        {(() => {
          const s = (jobDetails.status || '').toLowerCase();
          const isActive   = s === 'published' || s === 'active';
          const isPaused   = s === 'paused';
          const isClosed   = s === 'closed';
          const isPending  = s === 'pending';
          const isRejected = s === 'rejected';

          // For pending/rejected jobs, show a different UI
          if (isPending) {
            return (
              <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl border-2 bg-blue-50 border-blue-200">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full rounded-full opacity-60 bg-blue-400" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-blue-500" />
                </span>
                <span className="text-sm font-semibold text-blue-700">
                  Pending Approval — Awaiting Admin Review
                </span>
              </div>
            );
          }

          if (isRejected) {
            return (
              <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl border-2 bg-gray-50 border-gray-200">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-gray-500" />
                </span>
                <span className="text-sm font-semibold text-gray-700">
                  Rejected — Not Approved for Publishing
                </span>
              </div>
            );
          }

          return (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                {/* Current status badge */}
                <div className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl border-2 flex-shrink-0 ${
                  isActive ? 'bg-emerald-50 border-emerald-200' :
                  isPaused ? 'bg-amber-50 border-amber-200' :
                             'bg-red-50 border-red-200'
                }`}>
                  {/* Animated dot */}
                  <span className="relative flex h-2.5 w-2.5">
                    <span className={`absolute inline-flex h-full w-full rounded-full opacity-60 ${
                      isActive ? 'animate-ping bg-emerald-500' :
                      isPaused ? 'bg-amber-400' : 'bg-red-400'
                    }`} />
                    <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                      isActive ? 'bg-emerald-500' :
                      isPaused ? 'bg-amber-500' : 'bg-red-500'
                    }`} />
                  </span>
                  <span className={`text-sm font-semibold ${
                    isActive ? 'text-emerald-700' :
                    isPaused ? 'text-amber-700' : 'text-red-700'
                  }`}>
                    {isActive ? 'Active — Accepting Applications' :
                     isPaused ? 'Paused — Hidden from Careers Page' :
                                'Closed — No Longer Accepting'}
                  </span>
                </div>

              {/* Action buttons — contextual based on current status */}
              {!isReadonlyStatus && !isClosed && !isPending && !isRejected && (
                <div className="flex items-center gap-2 flex-wrap">
                  {isActive && (
                    <>
                      <button
                        onClick={() => handleStatusClick('Paused')}
                        disabled={isChangingStatus}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-700 text-sm font-medium hover:bg-amber-100 transition-colors disabled:opacity-50"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        Pause
                      </button>
                      <button
                        onClick={() => handleStatusClick('Closed')}
                        disabled={isChangingStatus}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-300 bg-red-50 text-red-700 text-sm font-medium hover:bg-red-100 transition-colors disabled:opacity-50"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                        </svg>
                        Close
                      </button>
                    </>
                  )}
                  {isPaused && (
                    <>
                      <button
                        onClick={() => handleStatusClick('Active')}
                        disabled={isChangingStatus}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 text-sm font-medium hover:bg-emerald-100 transition-colors disabled:opacity-50"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        Reactivate
                      </button>
                      <button
                        onClick={() => handleStatusClick('Closed')}
                        disabled={isChangingStatus}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-300 bg-red-50 text-red-700 text-sm font-medium hover:bg-red-100 transition-colors disabled:opacity-50"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                        </svg>
                        Close
                      </button>
                    </>
                  )}
                  {isChangingStatus && (
                    <svg className="animate-spin h-4 w-4 text-gray-400" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                  )}
                </div>
              )}

              {isClosed && (
                <p className="text-xs text-gray-400 italic">Closed jobs cannot be reactivated.</p>
              )}
              {isReadonlyStatus && !isClosed && !isPending && !isRejected && (
                <p className="text-xs text-gray-400 italic">You don't have permission to change job status.</p>
              )}
              </div>

              {/* Status reason (if paused/closed) */}
              {jobDetails.statusReason && (
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
                  <p className="text-xs text-gray-500 font-medium mb-0.5">Reason</p>
                  <p className="text-sm text-gray-700 italic">"{jobDetails.statusReason}"</p>
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Job Activity Log */}
      {jobActivityLog.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-gray-500" />
            Job Activity Log
          </h3>
          <div className="space-y-4 max-h-48 overflow-y-auto pr-2">
            {jobActivityLog.map((log) => (
              <div key={log.id} className="flex gap-4 items-start pb-4 border-b border-gray-100 last:border-0 last:pb-0">
                <div className={`mt-1 flex-shrink-0 w-2 h-2 rounded-full ${
                  log.action === 'Created'      ? 'bg-blue-500' :
                  log.action === 'Active'       ? 'bg-emerald-500' :
                  log.action === 'Paused'       ? 'bg-amber-500' :
                  log.action === 'Re-activated' ? 'bg-indigo-500' :
                                                  'bg-red-500'
                }`} />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-gray-900">
                      {log.action} <span className="text-gray-500 font-normal">by {log.performedBy}</span>
                    </p>
                    <span className="text-xs text-gray-500">
                      {new Date(log.createdAt).toLocaleString(undefined, {
                        year: 'numeric', month: 'short', day: 'numeric',
                        hour: '2-digit', minute: '2-digit'
                      })}
                    </span>
                  </div>
                  {log.reason && (
                    <p className="text-sm text-gray-600 mt-1 italic">"{log.reason}"</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Settings Navigation */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-2xl border border-gray-200 p-4">
            <nav className="space-y-1">
              {sections.map((section) => (
                <button
                  key={section.id}
                  onClick={() => handleSectionClick(section.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-all ${activeSection === section.id
                    ? 'bg-blue-50 text-blue-600 border border-blue-200'
                    : 'text-gray-600 hover:bg-gray-50'
                    }`}
                >
                  <section.icon className="w-4 h-4" />
                  {section.label}
                </button>
              ))}
            </nav>
          </div>
        </div>

        {/* Settings Content */}
        <div className={`lg:col-span-3 ${isReadOnly ? 'pointer-events-none opacity-60' : ''}`}>
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            {activeSection === 'basic' && (
              <div className="space-y-6">
                <h3 className="text-lg font-semibold text-gray-900">Basic Information</h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Job Title <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={jobDetails.title}
                      onChange={(e) => {
                        handleInputChange('title', e.target.value);
                        if (errors.title) setErrors(prev => ({ ...prev, title: '' }));
                      }}
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.title ? 'border-red-500' : 'border-gray-300'}`}
                    />
                    {errors.title && <p className="text-red-500 text-sm mt-1">{errors.title}</p>}
                    {titleChanged && isCheckingTitle && !errors.title && (
                      <p className="text-gray-400 text-xs mt-1">Checking title availability...</p>
                    )}
                    {titleWarning && !errors.title && (
                      <div className="mt-2 p-2 bg-red-50 border border-red-400 rounded-md flex items-start gap-2 animate-in fade-in slide-in-from-top-1 duration-200">
                        <span className="text-red-600 text-sm font-medium">⚠️ This job title already exists. Please choose another name.</span>
                      </div>
                    )}
                    {titleChanged && !titleWarning && !isCheckingTitle && jobDetails.title.trim() && !errors.title && (
                      <div className="mt-2 p-2 bg-green-50 border border-green-200 rounded-md flex items-center gap-2 animate-in fade-in slide-in-from-top-1 duration-200">
                        <Check className="w-4 h-4 text-green-600" />
                        <span className="text-green-700 text-sm font-medium">This job title is available!</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Job Domain <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={jobDetails.domain}
                        onChange={(e) => {
                          handleInputChange('domain', e.target.value);
                          if (errors.domain) setErrors(prev => ({ ...prev, domain: '' }));
                        }}
                        onFocus={() => setShowDomainSuggestions(true)}
                        onBlur={() => setTimeout(() => setShowDomainSuggestions(false), 300)}
                        placeholder="Ex. Software Development"
                        className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.domain ? 'border-red-500' : 'border-gray-300'}`}
                        autoComplete="off"
                      />
                      {errors.domain && <p className="text-red-500 text-sm mt-1">{errors.domain}</p>}
                      {showDomainSuggestions && apiDomainSuggestions.length > 0 && (
                        <div className="dropdown-content absolute top-full mt-1 w-full bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto z-50 transition-all duration-300 ease-in-out">
                          <div className="p-2">
                            {apiDomainSuggestions.map((domain, index) => (
                              <div
                                key={index}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setJobDetails(prev => ({ ...prev, domain }));
                                  setShowDomainSuggestions(false);
                                  if (errors.domain) setErrors(prev => ({ ...prev, domain: '' }));
                                }}
                                className="px-3 py-2 hover:bg-blue-100 cursor-pointer text-sm rounded text-gray-900 bg-white mb-1 transition-colors duration-200"
                              >
                                {domain}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Employment Type <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={jobDetails.type}
                      onChange={(e) => {
                        handleInputChange('type', e.target.value);
                        if (errors.type) setErrors(prev => ({ ...prev, type: '' }));
                      }}
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.type ? 'border-red-500' : 'border-gray-300'}`}
                    >
                      <option value="">Select Job Type</option>
                      <option>Full-time</option>
                      <option>Part-time</option>
                      <option>Contract</option>
                      <option>Internship</option>
                    </select>
                    {errors.type && <p className="text-red-500 text-sm mt-1">{errors.type}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Min Experience (Years) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      value={jobDetails.minExperience}
                      onChange={(e) => {
                        handleInputChange('minExperience', e.target.value);
                        if (errors.minExperience) setErrors(prev => ({ ...prev, minExperience: '' }));
                      }}
                      placeholder="e.g. 2"
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.minExperience ? 'border-red-500' : 'border-gray-300'}`}
                    />
                    {errors.minExperience && <p className="text-red-500 text-sm mt-1">{errors.minExperience}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Max Experience (Years) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      value={jobDetails.maxExperience}
                      onChange={(e) => {
                        handleInputChange('maxExperience', e.target.value);
                        if (errors.maxExperience) setErrors(prev => ({ ...prev, maxExperience: '' }));
                      }}
                      placeholder="e.g. 5"
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.maxExperience ? 'border-red-500' : 'border-gray-300'}`}
                    />
                    {errors.maxExperience && <p className="text-red-500 text-sm mt-1">{errors.maxExperience}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Number of Openings <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      value={jobDetails.numberOfOpenings}
                      onChange={(e) => {
                        handleInputChange('numberOfOpenings', e.target.value);
                        if (errors.numberOfOpenings) setErrors(prev => ({ ...prev, numberOfOpenings: '' }));
                      }}
                      min="1"
                      placeholder="Enter number of openings"
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.numberOfOpenings ? 'border-red-500' : 'border-gray-300'}`}
                    />
                    {errors.numberOfOpenings && <p className="text-red-500 text-sm mt-1">{errors.numberOfOpenings}</p>}
                  </div>
                </div>


                <div className="flex justify-end mt-6 pt-4 pr-16 border-t border-gray-200">{/* pr-16: clear of the AI assistant button */}
                  <button
                    type="button"
                    onClick={handleNextSection}
                    className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium"
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'image' && (
              <div className="space-y-6">
                <h3 className="text-lg font-semibold text-gray-900">Job Opening Image</h3>

                <div className="space-y-4">
                  <div className="text-sm text-gray-600">
                    Select an attractive image for your job opening to make it stand out to candidates.
                  </div>

                  {/* Current cover image */}
                  {selectedImage ? (
                    <div className="relative rounded-xl overflow-hidden border-2 border-indigo-400 ring-2 ring-indigo-100 max-w-2xl">
                      <img
                        src={selectedImage}
                        alt="Current job cover"
                        className="w-full aspect-[2/1] object-cover"
                      />
                      <div className="absolute top-2 left-2 bg-indigo-600 text-white text-xs px-2 py-1 rounded-full font-medium flex items-center gap-1">
                        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                        Current Cover
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-40 bg-gray-50 rounded-xl border-2 border-dashed border-gray-300">
                      <div className="text-center">
                        <svg className="w-8 h-8 text-gray-400 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                        <p className="text-sm text-gray-500">No cover image selected</p>
                      </div>
                    </div>
                  )}

                  {/* Image Selection Button */}
                  <div className="flex gap-3">
                    <button
                      onClick={() => setShowImageModal(true)}
                      className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg text-sm transition-all flex items-center gap-2"
                    >
                      <Image className="w-4 h-4" />
                      {selectedImage ? 'Change Cover Image' : 'Select Image'}
                    </button>
                  </div>

                  {/* Image Guidelines */}
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <h4 className="text-sm font-medium text-blue-900 mb-2">Image Guidelines</h4>
                    <ul className="text-xs text-blue-700 space-y-1">
                      <li>• Recommended size: 1200x600 pixels</li>
                      <li>• Formats: JPG, PNG, WebP</li>
                      <li>• Maximum file size: 2MB</li>
                      <li>• Use professional, relevant imagery</li>
                    </ul>
                  </div>
                </div>

                <div className="flex justify-between mt-6 pt-4 pr-16 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={handlePrevSection}
                    className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium flex items-center gap-2"
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSection}
                    className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium"
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'timeline' && (
              <div className="space-y-6">
                <h3 className="text-lg font-semibold text-gray-900">Timeline & Dates</h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Registration Opening Date <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={jobDetails.registrationOpeningDate}
                      onChange={(e) => {
                        handleInputChange('registrationOpeningDate', e.target.value);
                        if (errors.registrationOpeningDate) setErrors(prev => ({ ...prev, registrationOpeningDate: '' }));
                      }}
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.registrationOpeningDate ? 'border-red-500' : 'border-gray-300'}`}
                    />
                    {errors.registrationOpeningDate && <p className="text-red-500 text-sm mt-1">{errors.registrationOpeningDate}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Registration Closing Date <span className="text-gray-400 text-xs font-normal">(optional — defaults to +6 months)</span>
                    </label>
                    <input
                      type="date"
                      value={jobDetails.registrationClosingDate}
                      onChange={(e) => {
                        handleInputChange('registrationClosingDate', e.target.value);
                        if (errors.registrationClosingDate) setErrors(prev => ({ ...prev, registrationClosingDate: '' }));
                      }}
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.registrationClosingDate ? 'border-red-500' : 'border-gray-300'}`}
                    />
                    {errors.registrationClosingDate && <p className="text-red-500 text-sm mt-1">{errors.registrationClosingDate}</p>}
                  </div>
                </div>

                <div className="flex justify-between mt-6 pt-4 pr-16 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={handlePrevSection}
                    className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium flex items-center gap-2"
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSection}
                    className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium"
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'location' && (
              <div className="space-y-6">
                <h3 className="text-lg font-semibold text-gray-900">Location & Work Mode</h3>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Mode of Job <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={jobDetails.modeOfJob}
                    onChange={(e) => {
                      handleInputChange('modeOfJob', e.target.value);
                      if (errors.modeOfJob) setErrors(prev => ({ ...prev, modeOfJob: '' }));
                    }}
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.modeOfJob ? 'border-red-500' : 'border-gray-300'}`}
                  >
                    {modeOptions.map(mode => (
                      <option key={mode} value={mode}>{mode}</option>
                    ))}
                  </select>
                  {errors.modeOfJob && <p className="text-red-500 text-sm mt-1">{errors.modeOfJob}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Locations <span className="text-red-500">*</span>
                  </label>

                  {selectedLocations.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-3">
                      {selectedLocations.map(location => (
                        <span key={location} className="inline-flex items-center px-3 py-1 bg-blue-100 text-blue-800 text-sm rounded-full">
                          {location}
                          <button
                            type="button"
                            onClick={() => removeLocation(location)}
                            className="ml-2 text-blue-600 hover:text-blue-800"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="relative">
                    <input
                      type="text"
                      autoComplete="off"
                      name="location_search_settings"
                      value={locationInput}
                      onChange={(e) => {
                        setLocationInput(e.target.value);
                        setShowLocationSuggestions(true);
                      }}
                      onFocus={() => setShowLocationSuggestions(true)}
                      placeholder="Search and add cities..."
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                    {showLocationSuggestions && locationInput && (
                      <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                        {locationSuggestions
                          .filter(city => !selectedLocations.includes(city))
                          .slice(0, 10)
                          .map(city => (
                            <div
                              key={city}
                              onClick={() => addLocation(city)}
                              className="px-3 py-2 hover:bg-gray-50 cursor-pointer text-sm"
                            >
                              {city}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                  {errors.locations && <p className="text-red-500 text-sm mt-2">{errors.locations}</p>}
                </div>

                <div className="flex justify-between mt-6 pt-4 pr-16 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={handlePrevSection}
                    className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium flex items-center gap-2"
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSection}
                    className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium"
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'description' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h3 className="text-lg font-semibold text-gray-900">Job Description</h3>
                  <button
                    type="button"
                    onClick={generateDescription}
                    disabled={isGeneratingFromPdf}
                    className={`flex items-center gap-2 px-4 py-2 ${isGeneratingFromPdf
                      ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                      : uploadedPdfFile
                        ? 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200'
                        : 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                      } rounded-lg text-sm font-medium transition-all`}
                  >
                    <Sparkles className="w-4 h-4" />
                    {isGeneratingFromPdf ? 'Generating...' : uploadedPdfFile ? 'Generate from PDF' : 'Generate Description'}
                  </button>
                </div>

                <div className="bg-gray-50 p-4 border border-gray-200 rounded-lg">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Job Description PDF <span className="text-gray-500 font-normal">(Optional context)</span></label>
                  <div className="flex items-center gap-3">
                    <input
                      type="file"
                      accept=".pdf"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setIsUploadingPdf(true);
                          try {
                            const formDataPdf = new FormData();
                            formDataPdf.append('jdFile', file);
                            const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');

                            const uploadResponse = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/upload-jd`, {
                              method: 'POST',
                              headers: { 'Authorization': `Bearer ${token}` },
                              body: formDataPdf
                            });

                            const uploadData = await uploadResponse.json();
                            if (uploadData.success) {
                              setUploadedPdfUrl(uploadData.filename);
                              setPdfFileName(uploadData.originalName);
                              setUploadedPdfFile(file);
                            } else {
                              alert('Failed to upload PDF');
                            }
                          } catch (error) {
                            console.error('Error uploading PDF:', error);
                            alert('Failed to upload PDF');
                          } finally {
                            setIsUploadingPdf(false);
                          }
                        }
                      }}
                      className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                    <div className="text-gray-500">
                      {isUploadingPdf ? <span className="text-sm">🔄 Uploading...</span> : <Upload className="w-5 h-5" />}
                    </div>
                  </div>
                  {pdfFileName && <p className="text-sm text-green-600 mt-2 font-medium">✓ {pdfFileName} uploaded. Click "Generate from PDF" to extract text.</p>}
                </div>

                <div className="rich-text-editor">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Description <span className="text-red-500">*</span></label>
                  <div className={`border rounded-lg ${errors.description ? 'border-red-500' : 'border-gray-300'}`}>
                    <div className="rich-text-toolbar flex items-center gap-2 p-2 bg-gray-50 border-b border-gray-300 rounded-t-lg flex-wrap">
                      <select
                        onChange={(e) => execEditorCommand('formatBlock', e.target.value)}
                        className="px-3 py-1 border border-gray-300 rounded text-sm focus:outline-none"
                        defaultValue="p"
                      >
                        <option value="p">Paragraph</option>
                        <option value="h1">Heading 1</option>
                        <option value="h2">Heading 2</option>
                        <option value="h3">Heading 3</option>
                      </select>

                      <div className="w-px h-6 bg-gray-300"></div>

                      <button type="button" onClick={() => execEditorCommand('bold')} className="p-2 text-gray-700 hover:bg-gray-200 rounded" title="Bold">
                        <Bold className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => execEditorCommand('italic')} className="p-2 text-gray-700 hover:bg-gray-200 rounded" title="Italic">
                        <Italic className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => execEditorCommand('underline')} className="p-2 text-gray-700 hover:bg-gray-200 rounded" title="Underline">
                        <Underline className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => execEditorCommand('strikeThrough')} className="p-2 text-gray-700 hover:bg-gray-200 rounded" title="Strikethrough">
                        <Strikethrough className="w-4 h-4" />
                      </button>

                      <div className="w-px h-6 bg-gray-300"></div>

                      <button type="button" onClick={() => execEditorCommand('insertUnorderedList')} className="px-3 py-1 text-gray-700 hover:bg-gray-200 rounded text-sm font-medium" title="Bullet List">
                        • List
                      </button>
                      <button type="button" onClick={() => execEditorCommand('insertOrderedList')} className="px-3 py-1 text-gray-700 hover:bg-gray-200 rounded text-sm font-medium" title="Numbered List">
                        1. List
                      </button>

                      <div className="w-px h-6 bg-gray-300"></div>

                      <button
                        type="button"
                        onClick={() => {
                          const url = prompt('Enter URL:');
                          if (url) execEditorCommand('createLink', url);
                        }}
                        className="px-3 py-1 text-gray-700 hover:bg-gray-200 rounded text-sm font-medium"
                      >
                        Link
                      </button>
                      <button
                        type="button"
                        onClick={() => execEditorCommand('unlink')}
                        className="px-3 py-1 text-gray-700 hover:bg-gray-200 rounded text-sm font-medium"
                      >
                        Unlink
                      </button>

                      <div className="flex-1"></div>
                      <button
                        type="button"
                        onClick={() => {
                          if (editorRef.current) {
                            editorRef.current.innerHTML = '';
                            handleInputChange('description', '');
                          }
                        }}
                        className="px-3 py-1 hover:bg-red-50 border border-transparent hover:border-red-200 rounded text-sm text-red-600 transition-colors"
                      >
                        Clear
                      </button>
                    </div>

                    <div
                      ref={editorRef}
                      contentEditable
                      onInput={handleEditorChange}
                      className="min-h-[250px] max-h-[500px] overflow-y-auto p-4 focus:outline-none bg-white rounded-b-lg text-sm text-gray-800 cursor-text"
                      style={{ whiteSpace: 'pre-wrap', wordWrap: 'break-word' }}
                      data-placeholder="Enter job description here..."
                    />
                  </div>
                  {errors.description && <p className="text-red-500 text-sm mt-1">{errors.description}</p>}
                </div>
              </div>
            )}

            {activeSection === 'requirements' && (
              <div className="space-y-6">
                <div className="flex justify-between items-center">
                  <h3 className="text-lg font-semibold text-gray-900">Requirements & Skills</h3>
                </div>

                {/* Education */}
                <div className="relative">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Education Qualifications</label>
                  
                  {/* Selected qualifications */}
                  {educationQualifications.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-3">
                      {educationQualifications.map((qual, idx) => (
                        <div key={idx} className="inline-flex items-center px-3 py-1 bg-blue-100 text-blue-800 text-sm rounded-full">
                          {qual}
                          <button
                            type="button"
                            onClick={() => {
                              const updated = educationQualifications.filter((_, i) => i !== idx);
                              setEducationQualifications(updated);
                              handleInputChange('education_qualifications', updated);
                            }}
                            className="ml-2 text-blue-600 hover:text-blue-800"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  
                  {/* Input field */}
                  <input
                    type="text"
                    value={educationInput}
                    onChange={(e) => {
                      setEducationInput(e.target.value);
                      setShowEducationSuggestions(e.target.value.length > 0);
                    }}
                    onFocus={() => setShowEducationSuggestions(educationInput.length > 0)}
                    onBlur={() => setTimeout(() => setShowEducationSuggestions(false), 150)}
                    placeholder="e.g. B.Tech, MBA, Any Graduate..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  {showEducationSuggestions && filteredEducation.length > 0 && (
                    <div className="absolute z-50 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-48 overflow-y-auto">
                      {filteredEducation.map((edu, i) => (
                        <div
                          key={i}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            if (!educationQualifications.includes(edu)) {
                              const updated = [...educationQualifications, edu];
                              setEducationQualifications(updated);
                              handleInputChange('education_qualifications', updated);
                            }
                            setEducationInput('');
                            setShowEducationSuggestions(false);
                          }}
                          className="px-3 py-2 hover:bg-blue-50 cursor-pointer text-sm text-gray-700"
                        >
                          {edu}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Requirements */}
                <div>
                  <div className="flex justify-between items-center mb-3">
                    <label className="block text-sm font-medium text-gray-700">Requirements</label>
                    <button
                      onClick={addRequirement}
                      className="px-3 py-1 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-all"
                    >
                      Add Requirement
                    </button>
                  </div>

                  <div className="space-y-3">
                    {jobDetails.requirements.map((req, index) => (
                      <div key={index} className="flex gap-2">
                        <input
                          type="text"
                          value={req}
                          onChange={(e) => updateRequirement(index, e.target.value)}
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          placeholder="Enter requirement..."
                        />
                        <button
                          onClick={() => removeRequirement(index)}
                          className="px-3 py-2 text-red-600 hover:bg-red-50 rounded-lg transition-all"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Skills */}
                <div className="relative">
                  <label className="block text-sm font-medium text-gray-700 mb-3">
                    Skills <span className="text-red-500">*</span>
                  </label>

                  {jobDetails.skills.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-3">
                      {jobDetails.skills.map((skill, index) => (
                        <span
                          key={index}
                          className="inline-flex items-center gap-1 px-3 py-1 bg-indigo-100 text-indigo-800 text-sm rounded-full"
                        >
                          {skill}
                          <button
                            type="button"
                            onClick={() => removeSkill(skill)}
                            className="ml-1 text-indigo-600 hover:text-indigo-800"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <input
                    type="text"
                    value={skillInput}
                    onChange={(e) => {
                      setSkillInput(e.target.value);
                      setShowSkillSuggestions(e.target.value.length > 0);
                    }}
                    onKeyPress={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSkill();
                        setShowSkillSuggestions(false);
                      }
                    }}
                    onFocus={() => setShowSkillSuggestions(skillInput.length > 0)}
                    onBlur={() => setTimeout(() => setShowSkillSuggestions(false), 200)}
                    placeholder="Type to search skills or press Enter to add custom skill..."
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.skills ? 'border-red-500' : 'border-gray-300'}`}
                  />
                  {errors.skills && <p className="text-red-500 text-sm mt-1">{errors.skills}</p>}

                  {showSkillSuggestions && filteredSkills.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                      {filteredSkills.map(skill => (
                        <label key={skill} className="flex items-center px-3 py-2 hover:bg-gray-50 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={jobDetails.skills.includes(skill)}
                            onChange={() => {
                              if (jobDetails.skills.includes(skill)) {
                                removeSkill(skill);
                              } else {
                                setJobDetails(prev => ({ ...prev, skills: [...prev.skills, skill] }));
                                if (errors.skills) setErrors(prev => ({ ...prev, skills: '' }));
                              }
                              setSkillInput('');
                              setShowSkillSuggestions(false);
                            }}
                            className="mr-3 text-indigo-600"
                          />
                          <span className="text-sm">{skill}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-between mt-6 pt-4 pr-16 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={handlePrevSection}
                    className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium flex items-center gap-2"
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSection}
                    className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium"
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'compensation' && (
              <div className="space-y-6">
                <h3 className="text-lg font-semibold text-gray-900">Compensation</h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Min CTC (INR per annum) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={minSalaryDisplay}
                      onChange={(e) => {
                        const formatted = formatIndianCurrency(e.target.value);
                        setMinSalaryDisplay(formatted);
                        handleSalaryChange('min', parseInt(parseIndianCurrency(formatted)) || 0);
                        if (errors.minSalary) setErrors(prev => ({ ...prev, minSalary: '' }));
                      }}
                      placeholder="e.g. 5,00,000"
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.minSalary ? 'border-red-500' : 'border-gray-300'}`}
                    />
                    {jobDetails.salary.min > 0 && (
                      <p className="text-xs text-gray-500 mt-1">{numberToWords(jobDetails.salary.min)}</p>
                    )}
                    {errors.minSalary && <p className="text-red-500 text-sm mt-1">{errors.minSalary}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Max CTC (INR per annum) <span className="text-gray-400 text-xs">(optional)</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={maxSalaryDisplay}
                      onChange={(e) => {
                        const formatted = formatIndianCurrency(e.target.value);
                        setMaxSalaryDisplay(formatted);
                        handleSalaryChange('max', parseInt(parseIndianCurrency(formatted)) || 0);
                        if (errors.maxSalary) setErrors(prev => ({ ...prev, maxSalary: '' }));
                      }}
                      placeholder="e.g. 8,00,000"
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.maxSalary ? 'border-red-500' : 'border-gray-300'}`}
                    />
                    {jobDetails.salary.max > 0 && (
                      <p className="text-xs text-gray-500 mt-1">{numberToWords(jobDetails.salary.max)}</p>
                    )}
                    {errors.maxSalary && <p className="text-red-500 text-sm mt-1">{errors.maxSalary}</p>}
                  </div>
                </div>

                <div className="bg-gray-50 rounded-lg p-4">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={jobDetails.salary.showToCandidate}
                      onChange={(e) => handleSalaryChange('showToCandidate', e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-blue-600"
                    />
                    <div>
                      <span className="text-sm font-medium text-gray-800">Show CTC to candidates</span>
                      <p className="text-xs text-gray-500 mt-0.5">
                        When enabled, the salary range will be visible on the public careers page. If unchecked, CTC details remain hidden from candidates.
                      </p>
                    </div>
                  </label>
                </div>

                <div className="flex justify-between mt-6 pt-4 pr-16 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={handlePrevSection}
                    className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium flex items-center gap-2"
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSection}
                    className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium"
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'team' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">Assign Hiring Team</h3>
                  <p className="text-sm text-gray-500 mt-1">Select responsibilities for each team member for this specific job opening.</p>
                </div>

                {/* Two-column layout: left = user cards, right = responsibility map */}
                <div className="flex gap-5 items-start">
                  {/* LEFT: User Assignment Cards */}
                  <div className="flex-1 min-w-0">
                    {users.length === 0 ? (
                      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6 text-center">
                        <svg className="w-12 h-12 text-yellow-400 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                        <p className="text-sm font-medium text-yellow-800">No users found for this account</p>
                        <p className="text-xs text-yellow-600 mt-1">Please add users to your account before assigning team roles.</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {users
                          .filter(user => user.role?.toLowerCase() !== 'sales') // Exclude Sales role
                          .map(user => {
                          const userAssignments = teamAssignments[user.id] || [];
                          const hasAssignments = userAssignments.length > 0;

                          return (
                            <div
                              key={user.id}
                              className={`p-4 rounded-lg border transition-all ${hasAssignments
                                ? 'bg-blue-50/30 border-blue-200'
                                : 'bg-white border-gray-200 hover:border-gray-300'
                                }`}
                            >
                              {/* User Info Section */}
                              <div className="flex items-start gap-3 mb-3">
                                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-semibold text-sm flex-shrink-0">
                                  {user.name?.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) || 'U'}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="text-sm font-semibold text-gray-900 truncate">{user.name || 'Unknown User'}</div>
                                  <div className="flex items-center gap-2 mt-0.5">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600">
                                      {user.role || 'User'}
                                    </span>
                                    <span className="text-xs text-gray-400 truncate">{user.email}</span>
                                  </div>
                                </div>
                              </div>

                              {/* Assigned Responsibilities Tags */}
                              {userAssignments.length > 0 && (
                                <div className="mb-3 pb-3 border-b border-gray-200">
                                  <div className="text-xs font-medium text-gray-500 mb-2">Assigned Responsibilities:</div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {userAssignments.map(responsibility => (
                                      <span
                                        key={responsibility}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-100 text-blue-700 rounded-md text-xs font-medium"
                                      >
                                        {responsibility.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setTeamAssignments(prev => ({
                                              ...prev,
                                              [user.id]: prev[user.id].filter(r => r !== responsibility)
                                            }));
                                          }}
                                          className="hover:bg-blue-200 rounded-full p-0.5 transition-colors"
                                        >
                                          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                          </svg>
                                        </button>
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Add Responsibility Dropdown — stage-derived only, matching JobCreationForm */}
                              <div className="relative">
                                <details className="group">
                                  <summary className="text-xs text-blue-600 hover:text-blue-700 cursor-pointer font-medium list-none flex items-center gap-1">
                                    <span>+ Add responsibility</span>
                                    <svg className="w-3 h-3 group-open:rotate-180 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                    </svg>
                                  </summary>
                                  <div className="absolute z-10 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                                    <div className="p-1">
                                      {(() => {
                                        // Build responsibilities ONLY from hiring stages — matches JobCreationForm exactly
                                        const stageResponsibilities: { value: string; label: string }[] = [];
                                        jobDetails.interviewStages.forEach(stage => {
                                          const val = stage.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
                                          stageResponsibilities.push({ value: val, label: stage.name + ' Interviewer' });
                                        });

                                        // Filter responsibilities based on user role
                                        const userRole = user.role?.toLowerCase() || '';
                                        let filteredResponsibilities = stageResponsibilities;
                                        
                                        if (userRole === 'interviewer') {
                                          // Interviewers: Only interview stages (L1-L4, HR Round, Management Round)
                                          filteredResponsibilities = stageResponsibilities.filter(r => 
                                            r.value.includes('l1_technical') || 
                                            r.value.includes('l2_technical') || 
                                            r.value.includes('l3_technical') || 
                                            r.value.includes('l4_technical') || 
                                            r.value.includes('hr_round') || 
                                            r.value.includes('management_round')
                                          );
                                        } else if (userRole === 'hr') {
                                          // HR: Screening, HR Round, and HM Review stages
                                          filteredResponsibilities = stageResponsibilities.filter(r => 
                                            r.value.includes('screening') || 
                                            r.value.includes('hr_round') || 
                                            r.value.includes('hm_review')
                                          );
                                        } else if (userRole === 'recruiter') {
                                          // Recruiters: All stages except final decision stages
                                          filteredResponsibilities = stageResponsibilities.filter(r => 
                                            !r.value.includes('management_round')
                                          );
                                        }
                                        // Admin and SuperAdmin get all responsibilities (no filter)

                                        const isAdminOrSuperAdmin = user.role?.toLowerCase() === 'admin' || user.role?.toLowerCase() === 'superadmin';
                                        const allResponsibilityValues = filteredResponsibilities.map(r => r.value);
                                        const hasAllResponsibilities = allResponsibilityValues.length > 0 && allResponsibilityValues.every(value => userAssignments.includes(value));

                                        if (filteredResponsibilities.length === 0) {
                                          return (
                                            <p className="px-3 py-2 text-xs text-gray-400 italic">No applicable stages for this role. Add relevant stages in the Hiring Process section first.</p>
                                          );
                                        }

                                        return (
                                          <>
                                            {isAdminOrSuperAdmin && (
                                              <>
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setTeamAssignments(prev => ({
                                                      ...prev,
                                                      [user.id]: hasAllResponsibilities ? [] : allResponsibilityValues
                                                    }));
                                                  }}
                                                  className={`w-full text-left px-3 py-2 text-sm rounded hover:bg-gray-50 transition-colors flex items-center gap-2 ${hasAllResponsibilities ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-700'}`}
                                                >
                                                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${hasAllResponsibilities ? 'bg-blue-600 border-blue-600' : 'border-gray-300'}`}>
                                                    {hasAllResponsibilities && (
                                                      <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                                                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                                      </svg>
                                                    )}
                                                  </div>
                                                  All responsibilities
                                                </button>
                                                <div className="border-t border-gray-200 my-1"></div>
                                              </>
                                            )}
                                            {filteredResponsibilities.map(option => {
                                              const isSelected = userAssignments.includes(option.value);
                                              return (
                                                <button
                                                  key={option.value}
                                                  type="button"
                                                  onClick={() => {
                                                    setTeamAssignments(prev => {
                                                      const current = prev[user.id] || [];
                                                      return {
                                                        ...prev,
                                                        [user.id]: isSelected
                                                          ? current.filter(r => r !== option.value)
                                                          : [...current, option.value]
                                                      };
                                                    });
                                                  }}
                                                  className={`w-full text-left px-3 py-2 text-sm rounded hover:bg-gray-50 transition-colors flex items-center gap-2 ${isSelected ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-700'}`}
                                                >
                                                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${isSelected ? 'bg-blue-600 border-blue-600' : 'border-gray-300'}`}>
                                                    {isSelected && (
                                                      <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                                                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                                      </svg>
                                                    )}
                                                  </div>
                                                  {option.label}
                                                </button>
                                              );
                                            })}
                                          </>
                                        );
                                      })()}
                                    </div>
                                  </div>
                                </details>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* RIGHT: Read-only Responsibility Map Panel */}
                  {jobDetails.interviewStages.length > 0 && (
                    <div className="w-64 flex-shrink-0">
                      <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 sticky top-4">
                        <div className="flex items-center gap-2 mb-4">
                          <svg className="w-4 h-4 text-indigo-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                          </svg>
                          <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide">Responsibility Map</span>
                        </div>
                        <div className="space-y-3">
                          {jobDetails.interviewStages.map(stage => {
                            const stageSlug = stage.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
                            // Find all users assigned to this stage slug
                            const assignedUsers = users.filter(u =>
                              (teamAssignments[u.id] || []).includes(stageSlug)
                            );
                            return (
                              <div key={stage.id} className="bg-white rounded-lg border border-gray-200 p-3">
                                <div className="text-xs font-semibold text-gray-600 mb-2 truncate" title={stage.name + ' Interviewer'}>
                                  {stage.name} Interviewer
                                </div>
                                {assignedUsers.length > 0 ? (
                                  <div className="flex flex-col gap-1.5">
                                    {assignedUsers.map(u => (
                                      <div key={u.id} className="flex items-center gap-2">
                                        <div className="w-6 h-6 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-semibold text-[10px] flex-shrink-0">
                                          {u.name?.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) || 'U'}
                                        </div>
                                        <span className="text-xs text-gray-700 truncate font-medium">{u.name}</span>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-xs text-gray-400 italic">Unassigned</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Responsibility Coverage Checklist */}
                {(() => {
                  const stages = jobDetails.interviewStages || [];
                  const allResponsibilities = stages.map((stage: any) => ({
                    value: stage.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''),
                    label: stage.name + ' Interviewer',
                  }));
                  const assignedResponsibilities = new Set(
                    Object.values(teamAssignments).flat()
                  );
                  const uncovered = allResponsibilities.filter((r: any) => !assignedResponsibilities.has(r.value));
                  const allCovered = uncovered.length === 0 && allResponsibilities.length > 0;
                  return (
                    <div className={`mt-4 rounded-xl border ${allCovered ? 'border-green-200 bg-green-50' : 'border-amber-200 bg-amber-50'} p-4`}>
                      <div className="flex items-center gap-2 mb-3">
                        {allCovered ? (
                          <svg className="w-4 h-4 text-green-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4 text-amber-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        )}
                        <span className={`text-sm font-semibold ${allCovered ? 'text-green-800' : 'text-amber-800'}`}>
                          Responsibility Coverage
                        </span>
                        <span className={`ml-auto text-xs font-medium px-2 py-0.5 rounded-full ${allCovered ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                          {allResponsibilities.length - uncovered.length}/{allResponsibilities.length} covered
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {allResponsibilities.map((r: any) => {
                          const covered = assignedResponsibilities.has(r.value);
                          return (
                            <div key={r.value} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium ${covered ? 'bg-green-100 text-green-800' : 'bg-white border border-amber-200 text-amber-800'}`}>
                              {covered ? (
                                <svg className="w-3.5 h-3.5 text-green-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                              ) : (
                                <svg className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01" />
                                </svg>
                              )}
                              {r.label}
                            </div>
                          );
                        })}
                      </div>
                      {!allCovered && (
                        <p className="mt-2 text-xs text-amber-700">
                          Assign at least one team member to each responsibility before saving.
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Summary */}
                {Object.keys(teamAssignments).filter(userId => teamAssignments[userId].length > 0).length > 0 && (
                  <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="flex items-start gap-2">
                      <svg className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                      </svg>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-blue-900">
                          {Object.keys(teamAssignments).filter(userId => teamAssignments[userId].length > 0).length} team member(s) assigned
                        </p>
                        <p className="text-xs text-blue-700 mt-1">
                          These assignments will determine stage ownership and notification routing in the hiring pipeline.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-between mt-6 pt-4 pr-16 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={handlePrevSection}
                    className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium flex items-center gap-2"
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSection}
                    className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium"
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'process' && (
              <div className="space-y-6">
                <div className="flex justify-between items-center">
                  <h3 className="text-lg font-semibold text-gray-900">Hiring Process</h3>
                  <span className="text-sm text-gray-500">{jobDetails.interviewStages.length} stages</span>
                </div>

                <div className="space-y-3">
                  {jobDetails.interviewStages.map((stage, index) => {
                    const occupiedCount = occupiedStages[stage.name] || 0;
                    const isOccupied = occupiedCount > 0;

                    // Number circle color: amber=mandatory, orange=occupied, blue=default
                    const circleClass = stage.isMandatory
                      ? 'bg-amber-100 text-amber-700'
                      : isOccupied
                        ? 'bg-orange-100 text-orange-700'
                        : 'bg-blue-100 text-blue-600';

                    return (
                      <div key={index}
                        className={`group flex items-center gap-3 p-4 bg-gray-50 rounded-lg border transition-all ${
                          stage.isMandatory ? 'border-amber-200 bg-amber-50' : 'border-gray-200 hover:border-gray-300'
                        } ${dragOverIndex === index ? 'border-blue-400 bg-blue-50 scale-[1.01]' : ''}`}
                        draggable={!stage.isMandatory}
                        onDragStart={(e) => handleStageDragStart(e, index)}
                        onDragOver={(e) => handleStageDragOver(e, index)}
                        onDrop={(e) => handleStageDrop(e, index)}
                        onDragEnd={handleStageDragEnd}
                      >
                        {/* Drag Handle */}
                        <div className={`flex flex-col gap-1 transition-opacity ${stage.isMandatory ? 'opacity-20 cursor-not-allowed' : 'opacity-40 group-hover:opacity-80 cursor-grab active:cursor-grabbing'}`}>
                          <GripVertical className="w-4 h-4 text-gray-400" />
                        </div>

                        {/* Stage Number */}
                        <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium flex-shrink-0 ${circleClass}`}>
                          {index + 1}
                        </span>

                        {/* Stage Name - Editable or Display */}
                        <div className="flex-1">
                          {stage.isMandatory ? (
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-gray-900">{stage.name}</span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-700 uppercase tracking-wide">
                                Mandatory
                              </span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={stage.name}
                                onChange={(e) => updateStageName(index, e.target.value)}
                                className="flex-1 bg-transparent border-none outline-none text-sm font-medium text-gray-700 focus:bg-white focus:border focus:border-blue-300 focus:rounded px-2 py-1 transition-all"
                                placeholder="Enter stage name..."
                              />
                              {isOccupied && (
                                <span className="flex-shrink-0 inline-flex items-center gap-1 px-2 py-0.5 bg-orange-100 text-orange-700 rounded text-[10px] font-semibold">
                                  🔒 {occupiedCount} candidate{occupiedCount > 1 ? 's' : ''}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {/* Move Up */}
                          <button
                            onClick={() => moveStageUp(index)}
                            disabled={index === 0 || stage.isMandatory || jobDetails.interviewStages[index - 1].isMandatory}
                            className={`p-1 transition-colors ${index === 0 || stage.isMandatory || jobDetails.interviewStages[index - 1].isMandatory ? 'text-gray-300 cursor-not-allowed' : 'text-gray-400 hover:text-blue-600'}`}
                            title={stage.isMandatory || jobDetails.interviewStages[index - 1]?.isMandatory ? "Cannot reorder mandatory stages" : "Move up"}
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>

                          {/* Move Down */}
                          <button
                            onClick={() => moveStageDown(index)}
                            disabled={index === jobDetails.interviewStages.length - 1 || stage.isMandatory || jobDetails.interviewStages[index + 1].isMandatory}
                            className={`p-1 transition-colors ${index === jobDetails.interviewStages.length - 1 || stage.isMandatory || jobDetails.interviewStages[index + 1].isMandatory ? 'text-gray-300 cursor-not-allowed' : 'text-gray-400 hover:text-blue-600'}`}
                            title={stage.isMandatory || jobDetails.interviewStages[index + 1]?.isMandatory ? "Cannot reorder mandatory stages" : "Move down"}
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>

                          {/* Remove — locked only if candidates are currently in this stage */}
                          {isOccupied ? (
                            <button
                              onClick={() => setBlockedStageName(stage.name)}
                              className="p-1 text-orange-400 hover:text-orange-600 transition-colors"
                              title={`${occupiedCount} candidate(s) in this stage — move them first`}
                            >
                              <AlertCircle className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              onClick={() => removeHiringStage(index)}
                              disabled={stage.isMandatory}
                              className={`p-1 transition-colors ${stage.isMandatory ? 'text-gray-300 cursor-not-allowed' : 'text-gray-400 hover:text-red-600'}`}
                              title={stage.isMandatory ? "Cannot remove mandatory stage" : "Remove stage"}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Add New Stage */}
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
                    <div className="space-y-3">
                      {/* Custom Stage Input */}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newStageInput}
                          onChange={(e) => setNewStageInput(e.target.value)}
                          onKeyPress={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addHiringStage(newStageInput);
                            }
                          }}
                          placeholder="Enter custom stage name..."
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                        />
                        <button
                          onClick={() => addHiringStage(newStageInput)}
                          disabled={!newStageInput.trim()}
                          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
                        >
                          <Plus className="w-4 h-4" />
                          Add
                        </button>
                      </div>

                      {/* Quick Add Buttons */}
                      <div>
                        <p className="text-xs text-gray-500 mb-2">Quick add common stages:</p>
                        <div className="flex flex-wrap gap-2">
                          {predefinedStages
                            .filter(stage => !jobDetails.interviewStages.some(s => s.name === stage))
                            .slice(0, 6)
                            .map(stage => (
                              <button
                                key={stage}
                                onClick={() => addHiringStage(stage)}
                                className="px-3 py-1 bg-gray-100 text-gray-700 text-xs rounded-full hover:bg-blue-100 hover:text-blue-700 transition-all"
                              >
                                + {stage}
                              </button>
                            ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Help Text */}
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <div className="flex gap-3">
                      <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                      <div className="text-sm text-blue-800">
                        <p className="font-medium mb-1">Customize your hiring process</p>
                        <ul className="text-xs space-y-1 text-blue-700">
                          <li>• Click on stage names to edit them</li>
                          <li>• Use ↑↓ arrows to reorder stages</li>
                          <li>• Add custom stages or use quick-add buttons</li>
                          <li>• Remove stages you don't need with the trash icon</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-between mt-6 pt-4 pr-16 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={handlePrevSection}
                    className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium flex items-center gap-2"
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSection}
                    className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium"
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Image Selection Modal */}
      <ImagePickerModal
        isOpen={showImageModal}
        onClose={() => setShowImageModal(false)}
        currentImageId={selectedImageId}
        accountId={jobDetails.accountId ?? undefined}
        excludeJobId={jobId ? parseInt(jobId) : undefined}
        onSelect={(imageUrl, imageId) => {
          setSelectedImage(imageUrl);
          setSelectedImageId(imageId);
          setShowImageModal(false);
          if (errors.selectedImage) {
            setErrors(prev => ({ ...prev, selectedImage: '' }));
          }
        }}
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

      {/* Request Approval Modal */}
      {showApprovalModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom duration-500">
            <div className="p-6 text-center">
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-6 h-6 text-blue-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Submit Changes for Approval?</h3>
              <p className="text-sm text-gray-500 mb-6">
                As a Recruiter, updates to active job postings require Admin approval. Would you like to submit an edit request now?
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowApprovalModal(false)}
                  disabled={isSaving}
                  className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 bg-white rounded-xl hover:bg-gray-50 hover:border-gray-300 transition-all font-medium text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmApprovalRequest}
                  disabled={isSaving}
                  className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 hover:shadow-lg hover:shadow-blue-600/20 active:scale-[0.98] transition-all font-medium text-sm flex items-center justify-center"
                >
                  {isSaving ? (
                    <span className="flex items-center space-x-2">
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    </span>
                  ) : 'Submit Request'}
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
                Are you sure you want to save the changes to the job settings?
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

      {/* Success Modal */}
      <SuccessModal
        isOpen={showSuccessModal}
        onClose={() => setShowSuccessModal(false)}
        title="Success"
        message="Job settings updated successfully."
      />

      {/* Unsaved Changes Warning Modal (for internal section navigation) */}
      {showNavigationWarningModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom duration-500">
            <div className="p-6 text-center">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-6 h-6 text-red-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Unsaved Changes</h3>
              <p className="text-sm text-gray-500 mb-6">
                You have unsaved changes. Are you sure you want to leave this section? Your changes will be lost.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={handleCancelSectionNavigation}
                  className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
                >
                  Stay on Page
                </button>
                <button
                  onClick={handleConfirmSectionNavigation}
                  className="flex-1 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700"
                >
                  Discard & Leave
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Blocked Stage Modal */}
      {blockedStageName && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full mx-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0">
                <AlertCircle className="w-6 h-6 text-orange-600" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-gray-900">Stage Has Active Candidates</h3>
                <p className="text-xs text-gray-500 mt-0.5">Cannot remove this stage</p>
              </div>
            </div>
            <p className="text-sm text-gray-700 mb-2">
              The <span className="font-semibold text-orange-700">{blockedStageName}</span> stage currently has{' '}
              <span className="font-semibold">{occupiedStages[blockedStageName] || 0} candidate(s)</span> in it.
            </p>
            <p className="text-sm text-gray-500 mb-5">
              Please move or reject all candidates in this stage in the Hiring Pipeline before removing it.
            </p>
            <div className="flex justify-end">
              <button
                onClick={() => setBlockedStageName(null)}
                className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-all"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Change Status Modal (Pause / Close / Reactivate) */}
      {showStatusModal && statusAction && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-4 mb-4">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${
                statusAction === 'Closed'  ? 'bg-red-100' :
                statusAction === 'Paused' ? 'bg-amber-100' :
                                            'bg-emerald-100'
              }`}>
                <AlertCircle className={`w-6 h-6 ${
                  statusAction === 'Closed'  ? 'text-red-600' :
                  statusAction === 'Paused' ? 'text-amber-600' :
                                              'text-emerald-600'
                }`} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  {statusAction === 'Closed'  ? 'Close Job Opening' :
                   statusAction === 'Paused' ? 'Pause Job Opening' :
                                               'Reactivate Job Opening'}
                </h3>
                <p className="text-sm text-gray-500 mt-0.5">
                  {statusAction === 'Closed'  ? 'This job will be permanently closed and moved to the Closed tab.' :
                   statusAction === 'Paused' ? 'This job will be temporarily hidden from the public careers page.' :
                                               'This job will be made visible again on the public careers page.'}
                </p>
              </div>
            </div>

            {/* Warning for active candidates when closing */}
            {statusAction === 'Closed' && activeCandidatesCount > 0 && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-800">
                  <span className="font-semibold block mb-0.5">Warning: Active Candidates</span>
                  There are currently {activeCandidatesCount} active candidates in the pipeline. Closing will not reject them, but no new applications will be accepted.
                </p>
              </div>
            )}

            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Reason for {statusAction === 'Closed' ? 'closing' : statusAction === 'Paused' ? 'pausing' : 'reactivating'} this job <span className="text-red-500">*</span>
              </label>
              <textarea
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder={
                  statusAction === 'Closed'  ? 'e.g., Position filled, budget freeze...' :
                  statusAction === 'Paused' ? 'e.g., Reviewing existing applicants, on hold...' :
                                              'e.g., Resuming hiring, new budget approved...'
                }
                className="w-full h-24 p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm resize-none"
                autoFocus
              />
            </div>

            <div className="flex justify-end gap-3">
              <button
                onClick={() => { setShowStatusModal(false); setStatusAction(null); setStatusReason(''); }}
                disabled={isChangingStatus}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => confirmStatusChange(statusAction, statusReason)}
                disabled={!statusReason.trim() || isChangingStatus}
                className={`flex items-center gap-2 px-6 py-2 text-sm font-medium text-white rounded-lg transition-all ${
                  !statusReason.trim() || isChangingStatus ? 'bg-gray-400 cursor-not-allowed' :
                  statusAction === 'Closed'  ? 'bg-red-600 hover:bg-red-700' :
                  statusAction === 'Paused' ? 'bg-amber-600 hover:bg-amber-700' :
                                              'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {isChangingStatus ? (
                  <>
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Updating...
                  </>
                ) : (
                  statusAction === 'Closed'  ? 'Confirm Close' :
                  statusAction === 'Paused' ? 'Confirm Pause' :
                                              'Confirm Reactivate'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div >
  );
};

export default JobSettings;