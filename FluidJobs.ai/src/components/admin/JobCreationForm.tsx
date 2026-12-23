import * as React from 'react';
import { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Check,
  X
} from 'lucide-react';
import { locationService } from '../../services/locationService';
import './JobCreationForm.css';
import SuccessModal from '../../components/SuccessModal';
import ImagePickerModal from '../common/ImagePickerModal';
import { safeClosest } from '../../utils/domHelpers';
import { formatJobTitle, getDuplicateTitleError } from '../../utils/jobTitleUtils';

interface JobCreationFormProps {
  onBack: () => void;
  isSuperAdmin?: boolean;
}

// Refactored to section-based layout
const IMG_PROXY = (url: string) => `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/image-proxy?url=${encodeURIComponent(url)}`;

const JobCreationForm: React.FC<JobCreationFormProps> = ({ onBack, isSuperAdmin = false }) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [activeSection, setActiveSection] = useState('account');
  const [selectedAccount, setSelectedAccount] = useState('');
  const [accounts, setAccounts] = useState<any[]>([]);
  const [currentAdmin, setCurrentAdmin] = useState<any>(null);
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [formData, setFormData] = useState({
    job_title: '',
    job_domain: '',
    min_experience: '',
    max_experience: '',
    job_type: '',
    no_of_openings: '1',
    min_salary: '',
    max_salary: '',
    show_salary_to_candidate: true,
    registration_opening_date: '',
    registration_closing_date: '',
    locations: '',
    mode_of_job: '',
    skills: '',
    education: '',
    job_description: '',
  });
  const [skillsInput, setSkillsInput] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [showSkillsSuggestions, setShowSkillsSuggestions] = useState(false);
  const [locationInput, setLocationInput] = useState('');
  const [selectedLocation, setSelectedLocation] = useState<string>('');
  const [showDomainSuggestions, setShowDomainSuggestions] = useState(false);
  const [apiDomainSuggestions, setApiDomainSuggestions] = useState<string[]>([]);
  const [showMinExpSuggestions, setShowMinExpSuggestions] = useState(false);
  const [showMaxExpSuggestions, setShowMaxExpSuggestions] = useState(false);
  const [showJobTypeSuggestions, setShowJobTypeSuggestions] = useState(false);
  const [showLocationSuggestions, setShowLocationSuggestions] = useState(false);
  const [locationSuggestions, setLocationSuggestions] = useState<string[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [showModeSuggestions, setShowModeSuggestions] = useState(false);
  const [showAccountDropdown, setShowAccountDropdown] = useState(false);
  const [selectedImage, setSelectedImage] = useState('');
  const [selectedImageId, setSelectedImageId] = useState<number | undefined>(undefined);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [uploadedPdfUrl, setUploadedPdfUrl] = useState('');
  const [pdfFileName, setPdfFileName] = useState('');
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [uploadedPdfFile, setUploadedPdfFile] = useState<File | null>(null);
  const [isGeneratingFromPdf, setIsGeneratingFromPdf] = useState(false);
  const [isUserEditing, setIsUserEditing] = useState(false);
  const [showPdfSuccessModal, setShowPdfSuccessModal] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  const [users, setUsers] = useState<any[]>([]);
  const [usedImages, setUsedImages] = useState<string[]>([]); // images used by other jobs in the same account
  const [selectedHiringManager, setSelectedHiringManager] = useState('');
  const [selectedRecruiters, setSelectedRecruiters] = useState<string[]>([]);
  const [hiringStages, setHiringStages] = useState<any[]>([
    { id: 'screening', name: 'Screening', type: 'standard', isMandatory: true, remarksRequired: false, order: 1 },
    { id: 'hm_review', name: 'HM Review', type: 'standard', isMandatory: false, remarksRequired: false, order: 2 },
    { id: 'cv_shortlist', name: 'CV Shortlist', type: 'standard', isMandatory: false, remarksRequired: false, order: 3 },
    { id: 'assignment', name: 'Assessment', type: 'standard', isMandatory: false, remarksRequired: true, order: 4 },
    { id: 'l1_tech', name: 'L1 Technical', type: 'standard', isMandatory: false, remarksRequired: true, order: 5 },
    { id: 'l2_tech', name: 'L2 Technical', type: 'standard', isMandatory: false, remarksRequired: true, order: 6 },
    { id: 'l3_tech', name: 'L3 Technical', type: 'standard', isMandatory: false, remarksRequired: true, order: 7 },
    { id: 'l4_tech', name: 'L4 Technical', type: 'standard', isMandatory: false, remarksRequired: true, order: 8 },
    { id: 'hr_round', name: 'HR Round', type: 'standard', isMandatory: true, remarksRequired: true, order: 9 },
    { id: 'management', name: 'Management Round', type: 'standard', isMandatory: false, remarksRequired: true, order: 10 }
  ]);
  const [newStageInput, setNewStageInput] = useState('');
  const [currentStageType, setCurrentStageType] = useState<'standard' | 'custom'>('standard');
  const [showNewStageInput, setShowNewStageInput] = useState(false);
  const [completedSections, setCompletedSections] = useState<Set<string>>(new Set());
  const [teamAssignments, setTeamAssignments] = useState<{ [userId: string]: string[] }>({});
  const [titleWarning, setTitleWarning] = useState('');
  const [isCheckingTitle, setIsCheckingTitle] = useState(false);
  const titleCheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Drag-and-drop for hiring stages
  const stageDragIndexRef = useRef<number | null>(null);
  const [stageDragOverIndex, setStageDragOverIndex] = useState<number | null>(null);

  const handleHiringDragStart = (e: React.DragEvent, index: number) => {
    if (hiringStages[index].isMandatory) { e.preventDefault(); return; }
    stageDragIndexRef.current = index;
    e.dataTransfer.effectAllowed = 'move';
  };
  const handleHiringDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    const from = stageDragIndexRef.current;
    if (from === null || from === index || hiringStages[index].isMandatory) return;
    e.dataTransfer.dropEffect = 'move';
    setStageDragOverIndex(index);
  };
  const handleHiringDrop = (e: React.DragEvent, toIndex: number) => {
    e.preventDefault();
    const fromIndex = stageDragIndexRef.current;
    if (fromIndex === null || fromIndex === toIndex) { stageDragIndexRef.current = null; setStageDragOverIndex(null); return; }
    if (hiringStages[toIndex].isMandatory || hiringStages[fromIndex].isMandatory) { stageDragIndexRef.current = null; setStageDragOverIndex(null); return; }
    const newStages = [...hiringStages];
    const [moved] = newStages.splice(fromIndex, 1);
    newStages.splice(toIndex, 0, moved);
    newStages.forEach((s, i) => s.order = i + 1);
    setHiringStages(newStages);
    stageDragIndexRef.current = null;
    setStageDragOverIndex(null);
  };
  const handleHiringDragEnd = () => { stageDragIndexRef.current = null; setStageDragOverIndex(null); };
  const [openResponsibilityDropdown, setOpenResponsibilityDropdown] = useState<string | null>(null);
  const responsibilityDropdownRef = useRef<HTMLDivElement | null>(null);

  // Draft persistence key — unique per user so drafts don't bleed between accounts
  const DRAFT_KEY = `job_creation_draft_${isSuperAdmin ? 'superadmin' : (JSON.parse(sessionStorage.getItem('fluidjobs_user') || '{}').id || 'user')}`;

  const experienceOptions = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10+'];
  const jobTypeOptions = ['Full-time', 'Part-time', 'Contract', 'Internship'];
  const openingsOptions = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
  const modeOptions = ['Work From Home', 'Hybrid', 'On-site'];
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

  const [showEducationSuggestions, setShowEducationSuggestions] = useState(false);
  const [educationInput, setEducationInput] = useState('');
  const [educationQualifications, setEducationQualifications] = useState<string[]>([]);

  const filteredEducation = educationSuggestions.filter(e =>
    e.toLowerCase().includes(educationInput.toLowerCase())
  ).slice(0, 8);

  // Guard: don't save draft until after the load effect has restored state
  const draftLoadedRef = useRef(false);
  // Track render count to skip the first save (which fires before load completes)
  const renderCountRef = useRef(0);

  // Load draft from localStorage on mount (all state is declared above this point)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const draft = JSON.parse(saved);
        if (draft.formData) setFormData(draft.formData);
        if (draft.selectedAccount) setSelectedAccount(draft.selectedAccount);
        if (draft.selectedSkills) setSelectedSkills(draft.selectedSkills);
        if (draft.selectedLocation) setSelectedLocation(draft.selectedLocation);
        if (draft.locationInput) setLocationInput(draft.locationInput);
        if (draft.activeSection) setActiveSection(draft.activeSection);
        if (draft.completedSections) setCompletedSections(new Set(draft.completedSections));
        if (draft.hiringStages) setHiringStages(draft.hiringStages);
        if (draft.selectedHiringManager) setSelectedHiringManager(draft.selectedHiringManager);
        if (draft.selectedRecruiters) setSelectedRecruiters(draft.selectedRecruiters);
        if (draft.teamAssignments) setTeamAssignments(draft.teamAssignments);
        if (draft.selectedImage) setSelectedImage(draft.selectedImage);
        if (draft.educationQualifications) setEducationQualifications(draft.educationQualifications);
        else if (draft.educationInput) setEducationQualifications([draft.educationInput]);
        // Restore rich-text editor content after the DOM has rendered
        if (draft.formData?.job_description) {
          setTimeout(() => {
            if (editorRef.current) {
              editorRef.current.innerHTML = draft.formData.job_description;
            }
          }, 0);
        }
      }
    } catch (_) {}
    draftLoadedRef.current = true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save draft to localStorage on every meaningful state change
  // Skip the first N renders that happen during/before the load effect settles
  useEffect(() => {
    renderCountRef.current += 1;
    // Skip the first 2 renders (initial mount + load effect state flush)
    if (renderCountRef.current <= 2) return;
    try {
      const draft = {
        formData,
        selectedAccount,
        selectedSkills,
        selectedLocation,
        locationInput,
        activeSection,
        completedSections: Array.from(completedSections),
        hiringStages,
        selectedHiringManager,
        selectedRecruiters,
        teamAssignments,
        selectedImage,
        educationQualifications,
      };
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch (_) {}
  }, [formData, selectedAccount, selectedSkills, selectedLocation, locationInput, activeSection, completedSections, hiringStages, selectedHiringManager, selectedRecruiters, teamAssignments, selectedImage, educationQualifications]);

  const sections = [
    { id: 'account', label: 'Account Selection' },
    { id: 'basic', label: 'Basic Information' },
    { id: 'image', label: 'Job Image' },
    { id: 'timeline', label: 'Timeline & Dates' },
    { id: 'location', label: 'Location & Mode' },
    { id: 'requirements', label: 'Requirements & Skills' },
    { id: 'compensation', label: 'Compensation' },
    { id: 'description', label: 'Job Description' },
    { id: 'process', label: 'Hiring Process' },
    { id: 'team', label: 'Team & Recruiters' }
  ];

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
  ];

  useEffect(() => {
    const hasOpenDropdown = showDomainSuggestions || showMinExpSuggestions || showMaxExpSuggestions ||
      showJobTypeSuggestions || showLocationSuggestions || showModeSuggestions || showSkillsSuggestions;

    if (hasOpenDropdown) {
      document.body.classList.add('dropdown-open');
    } else {
      document.body.classList.remove('dropdown-open');
    }

    return () => {
      document.body.classList.remove('dropdown-open');
    };
  }, [showDomainSuggestions, showMinExpSuggestions, showMaxExpSuggestions, showJobTypeSuggestions, showLocationSuggestions, showModeSuggestions, showSkillsSuggestions]);

  // Filter local tech domains based on user input
  useEffect(() => {
    const term = formData.job_domain.trim().toLowerCase();
    if (!term) {
      setApiDomainSuggestions([]); // Remove default dropdown on empty click
      return;
    }

    const matched = domainSuggestions.filter(domain =>
      domain.toLowerCase().includes(term)
    );

    setApiDomainSuggestions(matched.slice(0, 8));
  }, [formData.job_domain]);

  // Debounced job title duplicate check (useRef timer — avoids stale closure / StrictMode issues)
  useEffect(() => {
    if (titleCheckTimerRef.current) clearTimeout(titleCheckTimerRef.current);

    if (!formData.job_title.trim()) {
      setTitleWarning('');
      setIsCheckingTitle(false);
      return;
    }

    setIsCheckingTitle(true);
    titleCheckTimerRef.current = setTimeout(async () => {
      try {
        const baseUrl = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';
        let url = `${baseUrl}/api/jobs-enhanced/check-title?title=${encodeURIComponent(formData.job_title.trim())}`;
        if (selectedAccount) url += `&account_id=${selectedAccount}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.exists) {
          setTitleWarning('⚠️ A job with this title already exists. Using a unique title is strongly recommended.');
        } else {
          setTitleWarning('');
        }
      } catch (err) {
        console.warn('[check-title] Failed:', err);
        setTitleWarning('');
      } finally {
        setIsCheckingTitle(false);
      }
    }, 800);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.job_title, selectedAccount]);

  // Load location suggestions when user types
  useEffect(() => {
    if (!locationInput || locationInput.length < 1) {
      setLocationSuggestions([]);
      return;
    }

    const loadLocations = async () => {
      setLoadingLocations(true);
      try {
        const suggestions = await locationService.searchLocations(locationInput);
        setLocationSuggestions(suggestions.slice(0, 10));
      } catch (error) {
        console.error('Error loading location suggestions:', error);
        setLocationSuggestions([]);
      } finally {
        setLoadingLocations(false);
      }
    };

    const timer = setTimeout(loadLocations, 300);
    return () => clearTimeout(timer);
  }, [locationInput]);

  useEffect(() => {
    const fetchAccounts = async () => {
      try {
        const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
        if (!token) return;

        const endpoint = isSuperAdmin
          ? `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/superadmin/accounts?activeOnly=true`
          : `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/auth/my-accounts`;

        const response = await fetch(endpoint, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        if (!response.ok) {
          throw new Error('Failed to fetch accounts');
        }

        const data = await response.json();

        const transformedAccounts = isSuperAdmin
          ? data.map((account: any) => ({
            account_id: account.id,
            account_name: account.name
          }))
          : data.map((account: any) => ({
            account_id: account.account_id,
            account_name: account.account_name
          }));

        setAccounts(transformedAccounts);
      } catch (error) {
        console.error('Error fetching accounts:', error);
      }
    };

    const fetchUsers = async () => {
      try {
        const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
        if (!token || !selectedAccount) return;

        // Single endpoint for all roles — returns users assigned to the account
        const endpoint = `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/auth/account-users/${selectedAccount}`;

        const response = await fetch(endpoint, {
          headers: { 'Authorization': `Bearer ${token}` }
        });

        if (response.ok) {
          const data = await response.json();
          setUsers(Array.isArray(data) ? data : []);
        } else {
          console.error('[JobCreationForm] Failed to fetch account users. Status:', response.status);
          setUsers([]);
        }
      } catch (error) {
        console.error('[JobCreationForm] Error fetching users:', error);
        setUsers([]);
      }
    };

    const userStr = isSuperAdmin
      ? localStorage.getItem('superadmin')
      : sessionStorage.getItem('fluidjobs_user');

    if (userStr) {
      try {
        const user = JSON.parse(userStr);
        setCurrentAdmin(user);
      } catch (error) {
        console.error('Error parsing user:', error);
      }
    }

    fetchAccounts();
    if (selectedAccount) {
      fetchUsers();
    }
  }, [selectedAccount, isSuperAdmin]);


  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (formRef.current && !formRef.current.contains(target)) {
        setShowDomainSuggestions(false);
        setShowMinExpSuggestions(false);
        setShowMaxExpSuggestions(false);
        setShowJobTypeSuggestions(false);
        setShowLocationSuggestions(false);
        setShowModeSuggestions(false);
        setShowSkillsSuggestions(false);
        setShowAccountDropdown(false);
      }
    };

    const handleScroll = (event: Event) => {
      const target = event.target as Element;
      if (safeClosest(target, '.dropdown-content')) {
        return;
      }
      setShowDomainSuggestions(false);
      setShowMinExpSuggestions(false);
      setShowMaxExpSuggestions(false);
      setShowJobTypeSuggestions(false);
      setShowLocationSuggestions(false);
      setShowModeSuggestions(false);
      setShowSkillsSuggestions(false);
      setShowAccountDropdown(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('scroll', handleScroll, true);
    };
  }, []);

  // Close responsibility dropdown on outside click
  useEffect(() => {
    if (!openResponsibilityDropdown) return;
    const handleOutside = (e: MouseEvent) => {
      if (responsibilityDropdownRef.current && !responsibilityDropdownRef.current.contains(e.target as Node)) {
        setOpenResponsibilityDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openResponsibilityDropdown]);

  useEffect(() => {
    if (editorRef.current && formData.job_description && !isUserEditing) {
      editorRef.current.innerHTML = formData.job_description;
    }
  }, [formData.job_description, isUserEditing, activeSection]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      setFormData(prev => ({ ...prev, [name]: (e.target as HTMLInputElement).checked }));
    } else if (name === 'job_title') {
      setFormData(prev => ({ ...prev, job_title: formatJobTitle(value) }));
    } else {
      setFormData(prev => {
        const updated = { ...prev, [name]: value };
        // Cross-validate min/max experience
        if (name === 'min_experience' || name === 'max_experience') {
          const min = parseFloat(name === 'min_experience' ? value : prev.min_experience);
          const max = parseFloat(name === 'max_experience' ? value : prev.max_experience);
          if (!isNaN(min) && !isNaN(max) && min > max) {
            setErrors(errs => ({ ...errs, min_experience: 'Min experience cannot be greater than max experience' }));
          } else {
            setErrors(errs => ({ ...errs, min_experience: '' }));
          }
        }
        return updated;
      });
    }
  };

  const handleSkillsInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSkillsInput(value);
    setShowSkillsSuggestions(value.length > 0);
  };

  const handleSkillsKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && skillsInput.trim()) {
      e.preventDefault();
      const skill = skillsInput.trim();
      if (!selectedSkills.includes(skill)) {
        toggleSkill(skill);
      }
      setSkillsInput('');
      setShowSkillsSuggestions(false);
    }
  };

  const toggleSkill = (skill: string) => {
    setSelectedSkills(prev => {
      const updated = prev.includes(skill)
        ? prev.filter(s => s !== skill)
        : [...prev, skill];
      setFormData(prevForm => ({ ...prevForm, skills: updated.join(', ') }));
      if (updated.length > 0) {
        setErrors(prevErrors => ({ ...prevErrors, skills: '' }));
      }
      return updated;
    });
  };

  const filteredSkills = skillsSuggestions.filter(skill =>
    skill.toLowerCase().includes(skillsInput.toLowerCase()) &&
    !selectedSkills.includes(skill)
  ).slice(0, 10);

  const validateForm = (): boolean => {
    const newErrors: { [key: string]: string } = {};

    if (!selectedAccount) newErrors.selectedAccount = 'Please select an account';
    if (!formData.job_title.trim()) newErrors.job_title = 'Job title is required';
    if (!formData.job_domain.trim()) newErrors.job_domain = 'Job domain is required';
    if (!formData.min_experience.trim()) newErrors.min_experience = 'Min experience is required';
    if (!formData.max_experience.trim()) newErrors.max_experience = 'Max experience is required';
    if (!formData.job_type.trim()) newErrors.job_type = 'Job type is required';
    if (!formData.no_of_openings.trim()) newErrors.no_of_openings = 'Number of openings is required';
    else if (parseInt(formData.no_of_openings) < 1) newErrors.no_of_openings = 'Number of openings must be at least 1';
    if (!formData.min_salary.trim()) newErrors.min_salary = 'Min CTC is required';
    else if (formData.max_salary.trim() && parseInt(parseIndianCurrency(formData.min_salary)) > parseInt(parseIndianCurrency(formData.max_salary))) {
      newErrors.min_salary = 'Min CTC cannot be greater than Max CTC';
    }
    if (!formData.registration_opening_date.trim()) newErrors.registration_opening_date = 'Registration opening date is required';
    if (!formData.locations.trim()) newErrors.locations = 'At least one location is required';
    if (!formData.mode_of_job.trim()) newErrors.mode_of_job = 'Mode of job is required';
    if (!formData.skills.trim()) newErrors.skills = 'At least one skill is required';
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = formData.job_description;
    const textContent = tempDiv.textContent || tempDiv.innerText || '';
    if (!textContent.trim()) newErrors.job_description = 'Job description is required';
    if (!selectedImage) newErrors.selectedImage = 'Please select a job posting image';

    // Team: every responsibility must have at least one assigned user
    if (hiringStages.length > 0) {
      const allResponsibilityValues = hiringStages.map(s =>
        s.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
      );
      const assignedSet = new Set(Object.values(teamAssignments).flat());
      const uncovered = allResponsibilityValues.filter(v => !assignedSet.has(v));
      if (uncovered.length > 0) {
        newErrors.teamAssignments = 'All responsibilities must have at least one team member assigned.';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateSection = (sectionId: string): boolean => {
    const newErrors: { [key: string]: string } = {};

    switch (sectionId) {
      case 'account':
        if (!selectedAccount) newErrors.selectedAccount = 'Please select an account';
        break;
      case 'basic':
        if (!formData.job_title.trim()) newErrors.job_title = 'Job title is required';
        else if (titleWarning) newErrors.job_title = getDuplicateTitleError(titleWarning);
        if (!formData.job_domain.trim()) newErrors.job_domain = 'Job domain is required';
        if (!formData.min_experience.trim()) newErrors.min_experience = 'Min experience is required';
        else if (!formData.max_experience.trim()) newErrors.max_experience = 'Max experience is required';
        else if (parseFloat(formData.min_experience) > parseFloat(formData.max_experience)) {
          newErrors.min_experience = 'Min experience cannot be greater than max experience';
        }
        if (!formData.max_experience.trim()) newErrors.max_experience = 'Max experience is required';
        if (!formData.job_type.trim()) newErrors.job_type = 'Job type is required';
        if (!formData.no_of_openings.trim()) newErrors.no_of_openings = 'Number of openings is required';
        else if (parseInt(formData.no_of_openings) < 1) newErrors.no_of_openings = 'Number of openings must be at least 1';
        break;
      case 'image':
        if (!selectedImage) newErrors.selectedImage = 'Please select a job posting image';
        break;
      case 'timeline':
        if (!formData.registration_opening_date.trim()) newErrors.registration_opening_date = 'Registration opening date is required';
        break;
      case 'location':
        if (!formData.locations.trim()) newErrors.locations = 'At least one location is required';
        if (!formData.mode_of_job.trim()) newErrors.mode_of_job = 'Mode of job is required';
        break;
      case 'description':
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = formData.job_description;
        const textContent = tempDiv.textContent || tempDiv.innerText || '';
        if (!textContent.trim()) newErrors.job_description = 'Job description is required';
        break;
      case 'requirements':
        if (!formData.skills.trim()) newErrors.skills = 'At least one skill is required';
        break;
      case 'compensation':
        if (!formData.min_salary.trim()) newErrors.min_salary = 'Min CTC is required';
        else if (formData.max_salary.trim() && parseInt(parseIndianCurrency(formData.min_salary)) > parseInt(parseIndianCurrency(formData.max_salary))) {
          newErrors.min_salary = 'Min CTC cannot be greater than Max CTC';
        }
        break;
    }

    setErrors(prev => ({ ...prev, ...newErrors }));

    if (Object.keys(newErrors).length === 0) {
      setCompletedSections(prev => {
        const newSet = new Set(prev);
        newSet.add(sectionId);
        return newSet;
      });
      return true;
    }
    return false;
  };

  const handleSectionChange = (sectionId: string) => {
    // Allow going back to any completed section OR current section without validation
    if (completedSections.has(sectionId) || sectionId === activeSection) {
      setActiveSection(sectionId);
    } else if (validateSection(activeSection)) {
      setActiveSection(sectionId);
    }
  };

  const handleNextSection = () => {
    if (validateSection(activeSection)) {
      const currentIndex = sections.findIndex(s => s.id === activeSection);
      if (currentIndex < sections.length - 1) {
        setActiveSection(sections[currentIndex + 1].id);
      }
    }
  };

  const handlePrevSection = () => {
    const currentIndex = sections.findIndex(s => s.id === activeSection);
    if (currentIndex > 0) {
      setActiveSection(sections[currentIndex - 1].id);
    }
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

  // Parse formatted Indian currency back to raw number string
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
      if (n < 1000) {
        const remainder = convert(n % 100);
        return (ones[Math.floor(n / 100)] + ' Hundred' + (remainder ? ' ' + remainder : '')).trim();
      }
      if (n < 100000) {
        const remainder = convert(n % 1000);
        return (convert(Math.floor(n / 1000)) + ' Thousand' + (remainder ? ' ' + remainder : '')).trim();
      }
      if (n < 10000000) {
        const remainder = convert(n % 100000);
        return (convert(Math.floor(n / 100000)) + ' Lakh' + (remainder ? ' ' + remainder : '')).trim();
      }
      const remainder = convert(n % 10000000);
      return (convert(Math.floor(n / 10000000)) + ' Crore' + (remainder ? ' ' + remainder : '')).trim();
    };

    return convert(num) + ' Rupees';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Block submission if a duplicate title exists
    if (titleWarning) {
      setErrors(prev => ({ ...prev, job_title: getDuplicateTitleError(titleWarning) }));
      return;
    }
    if (validateForm()) {
      try {
        let closingDate = formData.registration_closing_date;
        if (!closingDate && formData.registration_opening_date) {
          const openDate = new Date(formData.registration_opening_date);
          openDate.setMonth(openDate.getMonth() + 6);
          closingDate = openDate.toISOString().split('T')[0];
        }

        const jobPayload = {
          job_title: formData.job_title.trim(),
          job_domain: formData.job_domain,
          job_type: formData.job_type,
          locations: formData.locations.split(', ').filter(loc => loc.trim()),
          mode_of_job: formData.mode_of_job,
          min_experience: formData.min_experience,
          max_experience: formData.max_experience,
          skills: formData.skills.split(', ').filter(skill => skill.trim()),
          min_salary: parseIndianCurrency(formData.min_salary) || null,
          max_salary: formData.max_salary ? parseIndianCurrency(formData.max_salary) : null,
          show_salary_to_candidate: formData.show_salary_to_candidate,
          job_description: formData.job_description,
          education: formData.education,
          education_qualifications: educationQualifications,
          selected_image: selectedImage,
          cover_image_id: selectedImageId,
          jd_attachment_name: uploadedPdfUrl,
          registration_opening_date: formData.registration_opening_date,
          registration_closing_date: closingDate,
          job_close_days: 30,
          no_of_openings: parseInt(formData.no_of_openings) || 1,
          account_id: parseInt(selectedAccount) || null,
          created_by_user_id: currentAdmin?.id || null,
          interview_stages: hiringStages, // Add interview stages to payload
          team_assignments: teamAssignments // Include team assignments
        };

        const endpoint = isSuperAdmin
          ? `${process.env.REACT_APP_BACKEND_URL}/api/superadmin/create-job`
          : `${process.env.REACT_APP_BACKEND_URL}/api/jobs-enhanced/create`;

        const submitToken = localStorage.getItem('superadmin_token') || sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('token');
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(submitToken ? { 'Authorization': `Bearer ${submitToken}` } : {})
          },
          body: JSON.stringify(jobPayload)
        });

        const data = await response.json();

        if (data.success) {
          // Save team assignments separately if job was created and we have assignments
          const newJobId = data.jobId;
          if (newJobId && Object.keys(teamAssignments).length > 0 && submitToken) {
            await fetch(
              `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/update-team-assignments/${newJobId}`,
              {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${submitToken}` },
                body: JSON.stringify({ team_assignments: teamAssignments })
              }
            ).catch(() => {}); // non-blocking
          }
          localStorage.removeItem(DRAFT_KEY);
          setShowSuccessModal(true);
          window.dispatchEvent(new Event('jobCreated'));
          setTimeout(() => {
            setShowSuccessModal(false);
            onBack();
          }, 5000);
        } else {
          alert('Failed to create job: ' + (data.error || 'Unknown error'));
        }
      } catch (error) {
        console.error('Error creating job:', error);
        alert('Failed to create job. Please try again.');
      }
    }
  };

  const generateDescription = async () => {
    setIsGeneratingFromPdf(true);

    try {
      // --- BRANCH 1: PDF uploaded → extract text directly, display as-is ---
      if (uploadedPdfFile) {
        const formDataGenerate = new FormData();
        formDataGenerate.append('jdFile', uploadedPdfFile);
        formDataGenerate.append('show_salary_to_candidate', String(formData.show_salary_to_candidate));
        const pdfRes = await fetch(
          `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/generate-jd-from-pdf`,
          { method: 'POST', body: formDataGenerate }
        );
        const pdfData = await pdfRes.json();
        if (pdfData.success && pdfData.jobDescription) {
          setIsUserEditing(false);
          setFormData(prev => ({ ...prev, job_description: pdfData.jobDescription }));
          setErrors(prev => ({ ...prev, job_description: '' }));
          setShowPdfSuccessModal(true);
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
            job_title: formData.job_title,
            job_domain: formData.job_domain,
            min_experience: formData.min_experience,
            max_experience: formData.max_experience,
            job_type: formData.job_type,
            location: formData.locations,
            skills: formData.skills,
            education: formData.education,
            min_salary: formData.min_salary ? parseIndianCurrency(formData.min_salary) : '',
            max_salary: formData.max_salary ? parseIndianCurrency(formData.max_salary) : '',
            show_salary_to_candidate: formData.show_salary_to_candidate
          })
        }
      );

      const data = await response.json();
      if (data.success && data.description) {
        setIsUserEditing(false);
        setFormData(prev => ({ ...prev, job_description: data.description }));
        setErrors(prev => ({ ...prev, job_description: '' }));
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

  const execEditorCommand = (command: string, value?: string) => {
    document.execCommand(command, false, value);
    editorRef.current?.focus();
  };

  const handleEditorChange = () => {
    if (editorRef.current) {
      setIsUserEditing(true);
      setFormData(prev => ({ ...prev, job_description: editorRef.current!.innerHTML }));
    }
  };

  return (
    <div className="min-h-screen bg-white job-form-container">
      <div className="w-full p-4">
        <div className="max-w-7xl mx-auto">
          {/* Draft banner */}
          {localStorage.getItem(DRAFT_KEY) && (
            <div className="mb-4 flex items-center justify-between px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-sm">
              <span className="text-amber-800">Draft restored — your progress has been saved automatically.</span>
              <button
                type="button"
                onClick={() => { localStorage.removeItem(DRAFT_KEY); window.location.reload(); }}
                className="ml-4 text-amber-700 underline hover:text-amber-900 text-xs font-medium"
              >
                Discard draft
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            <div className="lg:col-span-1">
              <div className="bg-white rounded-2xl border border-gray-200 p-4 sticky top-4">
                <nav className="space-y-1">
                  {sections.map((section) => (
                    <button
                      key={section.id}
                      onClick={() => handleSectionChange(section.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-all ${activeSection === section.id
                        ? 'bg-blue-50 text-blue-600 border border-blue-200'
                        : completedSections.has(section.id)
                          ? 'text-gray-600 hover:bg-gray-50 border border-green-300 bg-green-50'
                          : 'text-gray-600 hover:bg-gray-50'
                        }`}
                    >
                      <span className="text-left flex-1">{section.label}</span>
                      {completedSections.has(section.id) && (
                        <svg className="w-4 h-4 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </button>
                  ))}
                </nav>
              </div>
            </div>

            <div className="lg:col-span-3">
              <form ref={formRef} onSubmit={handleSubmit}>
                <div className="bg-white rounded-2xl border border-gray-200 p-6">
                  {activeSection === 'account' && (
                    <div className="space-y-6">
                      <h3 className="text-lg font-semibold text-gray-900">Account Selection</h3>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-3">
                          Select your account <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setShowAccountDropdown(!showAccountDropdown)}
                            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-white text-gray-900 flex items-center justify-between"
                          >
                            <span>{selectedAccount ? accounts.find(acc => acc.account_id.toString() === selectedAccount)?.account_name || 'Select an account' : 'Select an account'}</span>
                            <svg className={`w-5 h-5 transition-transform ${showAccountDropdown ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                          </button>
                          {showAccountDropdown && (
                            <div className="dropdown-content absolute top-full mt-1 w-full bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto z-50 transition-all duration-300 ease-in-out">
                              <div className="p-2">
                                {accounts.map(account => (
                                  <div
                                    key={account.account_id}
                                    onClick={() => {
                                      setSelectedAccount(account.account_id.toString());
                                      setShowAccountDropdown(false);
                                      setErrors(prev => ({ ...prev, selectedAccount: '' }));
                                    }}
                                    className="px-3 py-2 hover:bg-blue-100 cursor-pointer text-sm rounded text-gray-900 bg-white mb-1 transition-colors duration-200"
                                  >
                                    {account.account_name}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                        {errors.selectedAccount && <p className="text-red-500 text-sm mt-1">{errors.selectedAccount}</p>}
                      </div>
                      <div className="flex justify-between mt-4 pt-4 border-t border-gray-200">
                        <div />
                        <button
                          type="button"
                          onClick={handleNextSection}
                          className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}

                  {activeSection === 'basic' && (
                    <div className="space-y-6">
                      <h3 className="text-lg font-semibold text-gray-900">Basic Information</h3>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Job Title <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          name="job_title"
                          value={formData.job_title}
                          onChange={handleInputChange}
                          placeholder="Ex. Software Engineer"
                          className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 ${errors.job_title ? 'border-red-500' : 'border-gray-300'
                            }`}
                        />
                        {errors.job_title && <p className="text-red-500 text-sm mt-1">{errors.job_title}</p>}
                        {isCheckingTitle && (
                          <p className="text-gray-400 text-xs mt-1">Checking title availability...</p>
                        )}
                        {titleWarning && (
                          <div className="mt-2 p-2 bg-red-50 border border-red-400 rounded-md flex items-start gap-2 animate-in fade-in slide-in-from-top-1 duration-200">
                            <span className="text-red-600 text-sm font-medium">⚠️ This job title already exists. Please choose another name.</span>
                          </div>
                        )}
                        {!titleWarning && !isCheckingTitle && formData.job_title.trim() && !errors.job_title && (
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
                            name="job_domain"
                            value={formData.job_domain}
                            onChange={handleInputChange}
                            onFocus={() => setShowDomainSuggestions(true)}
                            onBlur={() => setTimeout(() => setShowDomainSuggestions(false), 300)}
                            placeholder="Ex. Software Development"
                            className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white text-gray-900 ${errors.job_domain ? 'border-red-500' : 'border-gray-300'}`}
                            autoComplete="off"
                          />
                          {errors.job_domain && <p className="text-red-500 text-sm mt-1">{errors.job_domain}</p>}
                          {showDomainSuggestions && apiDomainSuggestions.length > 0 && (
                            <div className="dropdown-content absolute top-full mt-1 w-full bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto z-50 transition-all duration-300 ease-in-out">
                              <div className="p-2">
                                {apiDomainSuggestions.map((domain, index) => (
                                  <div
                                    key={index}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      setFormData(prev => ({ ...prev, job_domain: domain }));
                                      setShowDomainSuggestions(false);
                                      setErrors(prev => ({ ...prev, job_domain: '' }));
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

                      <div className="grid grid-cols-2 gap-8">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Min Experience (in Yrs) <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="number"
                            name="min_experience"
                            min="0"
                            max="50"
                            value={formData.min_experience}
                            onChange={handleInputChange}
                            placeholder="e.g. 2"
                            className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white text-gray-900 ${errors.min_experience ? 'border-red-500' : 'border-gray-300'}`}
                          />
                          {errors.min_experience && <p className="text-red-500 text-sm mt-1">{errors.min_experience}</p>}
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Max Experience (in Yrs) <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="number"
                            name="max_experience"
                            min="0"
                            max="50"
                            value={formData.max_experience}
                            onChange={handleInputChange}
                            placeholder="e.g. 5"
                            className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white text-gray-900 ${errors.max_experience ? 'border-red-500' : 'border-gray-300'}`}
                          />
                          {errors.max_experience && <p className="text-red-500 text-sm mt-1">{errors.max_experience}</p>}
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Job Type <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setShowJobTypeSuggestions(!showJobTypeSuggestions)}
                            className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white text-gray-900 flex items-center justify-between ${errors.job_type ? 'border-red-500' : 'border-gray-300'
                              }`}
                          >
                            <span>{formData.job_type || 'Select Job Type'}</span>
                            <svg className={`w-4 h-4 transition-transform ${showJobTypeSuggestions ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                          </button>
                          {errors.job_type && <p className="text-red-500 text-sm mt-1">{errors.job_type}</p>}
                          {showJobTypeSuggestions && (
                            <div className="dropdown-content absolute top-full mt-1 w-full bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto z-50 transition-all duration-300 ease-in-out">
                              <div className="p-2">
                                {jobTypeOptions.map(type => (
                                  <div
                                    key={type}
                                    onClick={() => {
                                      setFormData(prev => ({ ...prev, job_type: type }));
                                      setShowJobTypeSuggestions(false);
                                      setErrors(prev => ({ ...prev, job_type: '' }));
                                    }}
                                    className="px-3 py-2 hover:bg-blue-100 cursor-pointer text-sm rounded text-gray-900 bg-white mb-1 transition-colors duration-200"
                                  >
                                    {type}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          No of Openings <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="number"
                          name="no_of_openings"
                          value={formData.no_of_openings}
                          onChange={handleInputChange}
                          min="1"
                          placeholder="Enter number of openings"
                          className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 ${errors.no_of_openings ? 'border-red-500' : 'border-gray-300'
                            }`}
                        />
                        {errors.no_of_openings && <p className="text-red-500 text-sm mt-1">{errors.no_of_openings}</p>}
                      </div>
                      <div className="flex justify-between mt-4 pt-4 border-t border-gray-200">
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
                          Next
                        </button>
                      </div>
                    </div>
                  )}

                  {activeSection === 'image' && (
                    <div className="space-y-6">
                      <h3 className="text-lg font-semibold text-gray-900">Job Image</h3>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Job Posting Image <span className="text-red-500">*</span>
                        </label>
                        {selectedImage ? (
                          <div className="relative rounded-lg overflow-hidden border-2 border-indigo-600 w-64 h-40">
                            <img
                              src={selectedImage}
                              alt="Selected Cover"
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-x-0 bottom-0 bg-black bg-opacity-50 p-2 flex justify-center">
                              <button
                                type="button"
                                onClick={() => setShowImageModal(true)}
                                className="text-white text-sm hover:underline font-medium"
                              >
                                Change Image
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            onClick={() => setShowImageModal(true)}
                            className="w-full h-32 border-2 border-dashed border-gray-300 rounded-lg flex flex-col items-center justify-center cursor-pointer hover:bg-gray-50 hover:border-indigo-400 transition-colors"
                          >
                            <svg className="w-8 h-8 text-gray-400 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            <span className="text-sm font-medium text-gray-600">Click to Select Job Image</span>
                          </div>
                        )}
                        {errors.selectedImage && <p className="text-red-500 text-sm mt-1">{errors.selectedImage}</p>}
                      </div>
                      <div className="flex justify-between mt-4 pt-4 border-t border-gray-200">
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
                          Next
                        </button>
                      </div>
                    </div>
                  )}

                  {activeSection === 'timeline' && (
                    <div className="space-y-6">
                      <h3 className="text-lg font-semibold text-gray-900">Timeline & Dates</h3>
                      <div className="grid grid-cols-2 gap-6">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Registration Opening Date <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="date"
                            name="registration_opening_date"
                            value={formData.registration_opening_date}
                            onChange={handleInputChange}
                            min={new Date().toISOString().split('T')[0]}
                            className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 ${errors.registration_opening_date ? 'border-red-500' : 'border-gray-300'
                              }`}
                          />
                          {errors.registration_opening_date && <p className="text-red-500 text-sm mt-1">{errors.registration_opening_date}</p>}
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Registration Closing Date <span className="text-gray-400 text-xs">(Optional)</span>
                          </label>
                          <input
                            type="date"
                            name="registration_closing_date"
                            value={formData.registration_closing_date}
                            onChange={handleInputChange}
                            min={formData.registration_opening_date || new Date().toISOString().split('T')[0]}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                          <p className="text-xs text-gray-500 mt-1">If not provided, defaults to 6 months from opening date</p>
                        </div>
                      </div>
                      <div className="flex justify-between mt-6 pt-4 border-t border-gray-200">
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
                      <h3 className="text-lg font-semibold text-gray-900">Location & Mode</h3>
                      <div className="grid grid-cols-2 gap-6">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Location <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              autoComplete="off"
                              name="location_search"
                              value={selectedLocation || locationInput}
                              onChange={(e) => {
                                if (!selectedLocation) {
                                  setLocationInput(e.target.value);
                                  setShowLocationSuggestions(true);
                                }
                              }}
                              onFocus={() => {
                                if (!selectedLocation) {
                                  setShowLocationSuggestions(true);
                                }
                              }}
                              placeholder="Search city..."
                              className={`w-full px-3 py-2 pr-10 border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 ${errors.locations ? 'border-red-500' : 'border-gray-300'
                                }`}
                              readOnly={!!selectedLocation}
                            />
                            {selectedLocation && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedLocation('');
                                  setFormData(prev => ({ ...prev, locations: '' }));
                                  setLocationInput('');
                                }}
                                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                              >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            )}
                            {errors.locations && <p className="text-red-500 text-sm mt-1">{errors.locations}</p>}
                            {showLocationSuggestions && locationInput && !selectedLocation && (
                              <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto">
                                {loadingLocations ? (
                                  <div className="px-3 py-2 text-gray-400 text-sm text-center">Loading locations...</div>
                                ) : locationSuggestions.length === 0 ? (
                                  <div className="px-3 py-2 text-gray-400 text-sm text-center">No locations found</div>
                                ) : (
                                  locationSuggestions.map(city => (
                                    <div
                                      key={city}
                                      onClick={() => {
                                        setSelectedLocation(city);
                                        setFormData(prev => ({ ...prev, locations: city }));
                                        setLocationInput('');
                                        setShowLocationSuggestions(false);
                                        setErrors(prev => ({ ...prev, locations: '' }));
                                      }}
                                      className="px-3 py-2 hover:bg-gray-50 cursor-pointer text-sm"
                                    >
                                      {city}
                                    </div>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Mode of Job <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setShowModeSuggestions(!showModeSuggestions)}
                              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white text-gray-900 flex items-center justify-between ${errors.mode_of_job ? 'border-red-500' : 'border-gray-300'
                                }`}
                            >
                              <span>{formData.mode_of_job || 'Select Mode'}</span>
                              <svg className={`w-4 h-4 transition-transform ${showModeSuggestions ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </button>
                            {errors.mode_of_job && <p className="text-red-500 text-sm mt-1">{errors.mode_of_job}</p>}
                            {showModeSuggestions && (
                              <div className="dropdown-content absolute top-full mt-1 w-full bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto z-50 transition-all duration-300 ease-in-out">
                                <div className="p-2">
                                  {modeOptions.map(mode => (
                                    <div
                                      key={mode}
                                      onClick={() => {
                                        setFormData(prev => ({ ...prev, mode_of_job: mode }));
                                        setShowModeSuggestions(false);
                                        setErrors(prev => ({ ...prev, mode_of_job: '' }));
                                      }}
                                      className="px-3 py-2 hover:bg-blue-100 cursor-pointer text-sm rounded text-gray-900 bg-white mb-1 transition-colors duration-200"
                                    >
                                      {mode}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex justify-between mt-6 pt-4 border-t border-gray-200">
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
                    <div className="space-y-6">
                      <h3 className="text-lg font-semibold text-gray-900">Job Description</h3>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Job Description PDF
                        </label>
                        <input
                          type="file"
                          accept=".pdf"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setIsUploadingPdf(true);
                              const formDataUpload = new FormData();
                              formDataUpload.append('jdFile', file);

                              try {
                                const uploadResponse = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/upload-jd`, {
                                  method: 'POST',
                                  body: formDataUpload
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
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        {isUploadingPdf && <p className="text-sm text-gray-500 mt-1">🔄 Uploading PDF...</p>}
                        {pdfFileName && (
                          <div className="flex items-center gap-2 mt-1">
                            <p className="text-sm text-green-600">✓ {pdfFileName} uploaded. Click "Generate from PDF" to extract text.</p>
                            <button
                              type="button"
                              onClick={() => {
                                setUploadedPdfFile(null);
                                setUploadedPdfUrl('');
                                setPdfFileName('');
                                // Reset the file input
                                const input = document.querySelector('input[accept=".pdf"]') as HTMLInputElement;
                                if (input) input.value = '';
                              }}
                              className="flex-shrink-0 p-0.5 rounded-full text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                              title="Remove PDF"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="rich-text-editor">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Job Description <span className="text-red-500">*</span>
                        </label>
                        <div className="space-y-1">
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={generateDescription}
                              disabled={isGeneratingFromPdf}
                              className={`flex items-center gap-2 px-4 py-2 rounded-md transition-colors text-sm ${isGeneratingFromPdf
                                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                : 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200'
                                }`}
                            >
                              <Sparkles className="w-4 h-4" />
                              {isGeneratingFromPdf ? 'Generating...' : uploadedPdfFile ? 'Generate from PDF' : 'Generate Description'}
                            </button>
                          </div>

                          <div className={`border rounded-lg ${errors.job_description ? 'border-red-500' : 'border-gray-300'}`}>
                            <div className="rich-text-toolbar flex items-center gap-2 p-2 bg-gray-50 border-b border-gray-300 rounded-t-lg flex-wrap">
                              <select
                                onChange={(e) => execEditorCommand('formatBlock', e.target.value)}
                                className="px-3 py-1 border border-gray-300 rounded text-sm"
                                defaultValue="p"
                              >
                                <option value="p">Paragraph</option>
                                <option value="h1">Heading 1</option>
                                <option value="h2">Heading 2</option>
                                <option value="h3">Heading 3</option>
                              </select>

                              <div className="w-px h-6 bg-gray-300"></div>

                              <button type="button" onClick={() => execEditorCommand('bold')} className="p-2 hover:bg-gray-200 rounded" title="Bold">
                                <Bold className="w-4 h-4" />
                              </button>
                              <button type="button" onClick={() => execEditorCommand('italic')} className="p-2 hover:bg-gray-200 rounded" title="Italic">
                                <Italic className="w-4 h-4" />
                              </button>
                              <button type="button" onClick={() => execEditorCommand('underline')} className="p-2 hover:bg-gray-200 rounded" title="Underline">
                                <Underline className="w-4 h-4" />
                              </button>
                              <button type="button" onClick={() => execEditorCommand('strikeThrough')} className="p-2 hover:bg-gray-200 rounded" title="Strikethrough">
                                <Strikethrough className="w-4 h-4" />
                              </button>

                              <div className="w-px h-6 bg-gray-300"></div>

                              <button type="button" onClick={() => execEditorCommand('insertUnorderedList')} className="px-3 py-1 hover:bg-gray-200 rounded text-sm" title="Bullet List">
                                • List
                              </button>
                              <button type="button" onClick={() => execEditorCommand('insertOrderedList')} className="px-3 py-1 hover:bg-gray-200 rounded text-sm" title="Numbered List">
                                1. List
                              </button>

                              <div className="w-px h-6 bg-gray-300"></div>

                              <button
                                type="button"
                                onClick={() => {
                                  const url = prompt('Enter URL:');
                                  if (url) execEditorCommand('createLink', url);
                                }}
                                className="px-3 py-1 hover:bg-gray-200 rounded text-sm"
                              >
                                Link
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editorRef.current) {
                                    editorRef.current.innerHTML = '';
                                    setFormData(prev => ({ ...prev, job_description: '' }));
                                  }
                                }}
                                className="px-3 py-1 hover:bg-gray-200 rounded text-sm text-red-600"
                              >
                                Clear
                              </button>
                            </div>

                            <div
                              ref={editorRef}
                              contentEditable
                              onInput={handleEditorChange}
                              className="min-h-[200px] max-h-[400px] overflow-y-auto p-3 focus:outline-none cursor-text bg-white rounded-b-lg text-sm text-gray-800"
                              style={{ whiteSpace: 'pre-wrap', wordWrap: 'break-word' }}
                              data-placeholder="Enter job description here..."
                            />
                          </div>
                          {errors.job_description && <p className="text-red-500 text-sm mt-1">{errors.job_description}</p>}
                        </div>
                      </div>
                      <div className="flex justify-between mt-6 pt-4 border-t border-gray-200">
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

                  {activeSection === 'requirements' && (
                    <div className="space-y-6">
                      <h3 className="text-lg font-semibold text-gray-900">Requirements & Skills</h3>

                      {/* Education */}
                      <div className="relative">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Education Qualifications
                        </label>
                        
                        {/* Selected qualifications */}
                        {educationQualifications.length > 0 && (
                          <div className="flex flex-wrap gap-2 mb-3">
                            {educationQualifications.map((qual, idx) => (
                              <div key={idx} className="inline-flex items-center px-3 py-1 bg-indigo-100 text-indigo-800 text-sm rounded-full">
                                {qual}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = educationQualifications.filter((_, i) => i !== idx);
                                    setEducationQualifications(updated);
                                    setFormData(prev => ({ ...prev, education: updated.join(', ') }));
                                  }}
                                  className="ml-2 text-indigo-600 hover:text-indigo-800"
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
                          onBlur={() => setTimeout(() => setShowEducationSuggestions(false), 300)}
                          placeholder="e.g. B.Tech, MBA, Any Graduate..."
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          autoComplete="off"
                        />
                        {showEducationSuggestions && filteredEducation.length > 0 && (
                          <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-56 overflow-y-auto">
                            {filteredEducation.map((edu, idx) => (
                              <div
                                key={idx}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  if (!educationQualifications.includes(edu)) {
                                    const updated = [...educationQualifications, edu];
                                    setEducationQualifications(updated);
                                    setFormData(prev => ({ ...prev, education: updated.join(', ') }));
                                  }
                                  setEducationInput('');
                                  setShowEducationSuggestions(false);
                                }}
                                className="px-3 py-2 hover:bg-indigo-50 cursor-pointer text-sm text-gray-800"
                              >
                                {edu}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="relative">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Skills <span className="text-red-500">*</span>
                        </label>

                        {selectedSkills.length > 0 && (
                          <div className="flex flex-wrap gap-2 mb-3">
                            {selectedSkills.map(skill => (
                              <span key={skill} className="inline-flex items-center px-3 py-1 bg-indigo-100 text-indigo-800 text-sm rounded-full">
                                {skill}
                                <button
                                  type="button"
                                  onClick={() => toggleSkill(skill)}
                                  className="ml-2 text-indigo-600 hover:text-indigo-800"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}

                        <input
                          type="text"
                          value={skillsInput}
                          onChange={handleSkillsInputChange}
                          onKeyPress={handleSkillsKeyPress}
                          onFocus={() => setShowSkillsSuggestions(skillsInput.length > 0)}
                          placeholder="Type to search skills or press Enter to add custom skill..."
                          className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 ${errors.skills ? 'border-red-500' : 'border-gray-300'
                            }`}
                        />
                        {errors.skills && <p className="text-red-500 text-sm mt-1">{errors.skills}</p>}

                        {showSkillsSuggestions && filteredSkills.length > 0 && (
                          <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto">
                            {filteredSkills.map(skill => (
                              <label key={skill} className="flex items-center px-3 py-2 hover:bg-gray-50 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={selectedSkills.includes(skill)}
                                  onChange={() => {
                                    toggleSkill(skill);
                                    setSkillsInput('');
                                    setShowSkillsSuggestions(false);
                                  }}
                                  className="mr-3 text-indigo-600"
                                />
                                <span className="text-sm">{skill}</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex justify-between mt-4 pt-4 border-t border-gray-200">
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
                          Next
                        </button>
                      </div>
                    </div>
                  )}

                  {activeSection === 'compensation' && (
                    <div className="space-y-6">
                      <h3 className="text-lg font-semibold text-gray-900">Compensation</h3>

                      <div className="grid grid-cols-2 gap-4">
                        {/* Min CTC */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Min CTC (INR per annum) <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            name="min_salary"
                            value={formData.min_salary}
                            onChange={(e) => {
                              const raw = e.target.value.replace(/[^0-9]/g, '');
                              const formatted = formatIndianCurrency(raw);
                              setFormData(prev => ({ ...prev, min_salary: formatted }));
                              setErrors(prev => ({ ...prev, min_salary: '' }));
                            }}
                            placeholder="e.g. 5,00,000"
                            className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 ${errors.min_salary ? 'border-red-500' : 'border-gray-300'}`}
                          />
                          {formData.min_salary && (
                            <p className="text-xs text-gray-500 mt-1 italic">{numberToWords(parseInt(parseIndianCurrency(formData.min_salary)))}</p>
                          )}
                          {errors.min_salary && <p className="text-red-500 text-sm mt-1">{errors.min_salary}</p>}
                        </div>

                        {/* Max CTC */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Max CTC (INR per annum) <span className="text-gray-400 text-xs font-normal">(Optional)</span>
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            name="max_salary"
                            value={formData.max_salary}
                            onChange={(e) => {
                              const raw = e.target.value.replace(/[^0-9]/g, '');
                              const formatted = formatIndianCurrency(raw);
                              setFormData(prev => ({ ...prev, max_salary: formatted }));
                              setErrors(prev => ({ ...prev, min_salary: '' }));
                            }}
                            placeholder="e.g. 8,00,000"
                            className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 ${errors.max_salary ? 'border-red-500' : 'border-gray-300'}`}
                          />
                          {formData.max_salary && (
                            <p className="text-xs text-gray-500 mt-1 italic">{numberToWords(parseInt(parseIndianCurrency(formData.max_salary)))}</p>
                          )}
                        </div>
                      </div>

                      <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                        <label className="flex items-start gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            name="show_salary_to_candidate"
                            checked={formData.show_salary_to_candidate}
                            onChange={handleInputChange}
                            className="mt-0.5 w-4 h-4 accent-indigo-600"
                          />
                          <div>
                            <span className="text-sm font-medium text-gray-800">Show CTC to candidates</span>
                            <p className="text-xs text-gray-500 mt-0.5">
                              When checked, the salary range will be visible on the public careers page. Uncheck to keep it confidential.
                            </p>
                          </div>
                        </label>
                      </div>

                      <div className="flex justify-between mt-4 pt-4 border-t border-gray-200">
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
                          Next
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
                                    {/* User Info */}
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

                                    {/* Assigned Responsibility Tags */}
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

                                    {/* Add Responsibility Dropdown */}
                                    <div className="relative" ref={openResponsibilityDropdown === user.id ? responsibilityDropdownRef : null}>
                                      <button
                                        type="button"
                                        onClick={() => setOpenResponsibilityDropdown(prev => prev === user.id ? null : user.id)}
                                        className="text-xs text-blue-600 hover:text-blue-700 cursor-pointer font-medium flex items-center gap-1"
                                      >
                                        <span>+ Add responsibility</span>
                                        <svg className={`w-3 h-3 transition-transform ${openResponsibilityDropdown === user.id ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                        </svg>
                                      </button>
                                      {openResponsibilityDropdown === user.id && (
                                        <div className="absolute z-10 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                                          <div className="p-1">
                                            {(() => {
                                              const stageResponsibilities: { value: string; label: string }[] = [];
                                              hiringStages.forEach(stage => {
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
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* RIGHT: Read-only Responsibility Map Panel */}
                        {hiringStages.length > 0 && (
                          <div className="w-64 flex-shrink-0">
                            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 sticky top-4">
                              <div className="flex items-center gap-2 mb-4">
                                <svg className="w-4 h-4 text-indigo-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                                </svg>
                                <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide">Responsibility Map</span>
                              </div>
                              <div className="space-y-3">
                                {hiringStages.map((stage, idx) => {
                                  const stageSlug = stage.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
                                  const assignedUsers = users.filter(u =>
                                    (teamAssignments[u.id] || []).includes(stageSlug)
                                  );
                                  return (
                                    <div key={idx} className="bg-white rounded-lg border border-gray-200 p-3">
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
                        const allResponsibilities = hiringStages.map(stage => ({
                          value: stage.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''),
                          label: stage.name + ' Interviewer',
                        }));
                        const assignedResponsibilities = new Set(
                          Object.values(teamAssignments).flat()
                        );
                        const uncovered = allResponsibilities.filter(r => !assignedResponsibilities.has(r.value));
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
                              {allResponsibilities.map(r => {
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
                                Assign at least one team member to each responsibility before creating the job.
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
                      <div className="flex justify-between mt-4 pt-4 border-t border-gray-200">
                        <button
                          type="button"
                          onClick={handlePrevSection}
                          className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium flex items-center gap-2"
                        >
                          ← Previous
                        </button>
                        <button
                          type="submit"
                          disabled={!!titleWarning || isCheckingTitle || (() => {
                            const allResponsibilities = hiringStages.map(stage =>
                              stage.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
                            );
                            const assignedResponsibilities = new Set(Object.values(teamAssignments).flat());
                            return allResponsibilities.length > 0 && allResponsibilities.some(r => !assignedResponsibilities.has(r));
                          })()}
                          className="px-8 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          Create Job Opening
                        </button>
                      </div>
                    </div>
                  )}

                  {activeSection === 'process' && (
                    <div className="space-y-6">
                      <div className="flex justify-between items-center">
                        <h3 className="text-lg font-semibold text-gray-900">Hiring Process</h3>
                        <span className="text-sm text-gray-500">{hiringStages.length} stages</span>
                      </div>

                      <div className="space-y-3">
                        {hiringStages.map((stage, index) => (
                          <div key={stage.id}
                            className={`group flex items-center gap-3 p-4 rounded-lg border transition-all ${
                              stage.isMandatory ? 'border-amber-200 bg-amber-50' : 'border-gray-200 bg-gray-50 hover:border-blue-300'
                            } ${stageDragOverIndex === index ? 'border-blue-400 bg-blue-50 scale-[1.01]' : ''}`}
                            draggable={!stage.isMandatory}
                            onDragStart={(e) => handleHiringDragStart(e, index)}
                            onDragOver={(e) => handleHiringDragOver(e, index)}
                            onDrop={(e) => handleHiringDrop(e, index)}
                            onDragEnd={handleHiringDragEnd}
                          >
                            {/* Drag handle */}
                            <div className={`flex-shrink-0 transition-opacity ${stage.isMandatory ? 'opacity-20 cursor-not-allowed' : 'opacity-40 group-hover:opacity-80 cursor-grab active:cursor-grabbing'}`}>
                              <svg className="w-4 h-4 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                                <path d="M7 2a2 2 0 1 0 .001 4.001A2 2 0 0 0 7 2zm0 6a2 2 0 1 0 .001 4.001A2 2 0 0 0 7 8zm0 6a2 2 0 1 0 .001 4.001A2 2 0 0 0 7 14zm6-8a2 2 0 1 0-.001-4.001A2 2 0 0 0 13 6zm0 2a2 2 0 1 0 .001 4.001A2 2 0 0 0 13 8zm0 6a2 2 0 1 0 .001 4.001A2 2 0 0 0 13 14z"/>
                              </svg>
                            </div>
                            <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium flex-shrink-0 ${stage.isMandatory ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-600'}`}>
                              {index + 1}
                            </span>

                            <div className="flex-1">
                              {stage.isMandatory ? (
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-gray-900">{stage.name}</span>
                                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-700 uppercase tracking-wide">
                                    Mandatory
                                  </span>
                                </div>
                              ) : (
                                <input
                                  type="text"
                                  value={stage.name}
                                  onChange={(e) => {
                                    const newStages = [...hiringStages];
                                    newStages[index] = { ...newStages[index], name: e.target.value };
                                    setHiringStages(newStages);
                                  }}
                                  className="w-full bg-transparent border-none outline-none text-sm font-medium text-gray-700 focus:bg-white focus:border focus:border-blue-300 focus:rounded px-2 py-1 transition-all"
                                  placeholder="Enter stage name..."
                                />
                              )}
                            </div>

                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() => {
                                  if (index > 0) {
                                    const newStages = [...hiringStages];
                                    [newStages[index - 1], newStages[index]] = [newStages[index], newStages[index - 1]];
                                    // Update order
                                    newStages.forEach((s, i) => s.order = i + 1);
                                    setHiringStages(newStages);
                                  }
                                }}
                                disabled={index === 0 || stage.isMandatory || hiringStages[index - 1].isMandatory}
                                className={`p-1 transition-colors ${index === 0 || stage.isMandatory || hiringStages[index - 1].isMandatory ? 'text-gray-300 cursor-not-allowed' : 'text-gray-400 hover:text-blue-600'}`}
                                title={stage.isMandatory || hiringStages[index - 1]?.isMandatory ? "Cannot reorder mandatory stages" : "Move up"}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                                </svg>
                              </button>

                              <button
                                onClick={() => {
                                  if (index < hiringStages.length - 1) {
                                    const newStages = [...hiringStages];
                                    [newStages[index], newStages[index + 1]] = [newStages[index + 1], newStages[index]];
                                    // Update order
                                    newStages.forEach((s, i) => s.order = i + 1);
                                    setHiringStages(newStages);
                                  }
                                }}
                                disabled={index === hiringStages.length - 1 || stage.isMandatory || hiringStages[index + 1].isMandatory}
                                className={`p-1 transition-colors ${index === hiringStages.length - 1 || stage.isMandatory || hiringStages[index + 1].isMandatory ? 'text-gray-300 cursor-not-allowed' : 'text-gray-400 hover:text-blue-600'}`}
                                title={stage.isMandatory || hiringStages[index + 1]?.isMandatory ? "Cannot reorder mandatory stages" : "Move down"}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                </svg>
                              </button>

                              <button
                                onClick={() => setHiringStages(hiringStages.filter((_, i) => i !== index))}
                                disabled={stage.isMandatory}
                                className={`p-1 transition-colors ${stage.isMandatory ? 'text-gray-300 cursor-not-allowed' : 'text-gray-400 hover:text-red-600'}`}
                                title={stage.isMandatory ? "Cannot remove mandatory stage" : "Remove stage"}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              </button>
                            </div>
                          </div>
                        ))}

                        <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
                          <div className="space-y-3">
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={newStageInput}
                                onChange={(e) => setNewStageInput(e.target.value)}
                                onKeyPress={(e) => {
                                  if (e.key === 'Enter' && newStageInput.trim()) {
                                    e.preventDefault();
                                    const newStage = {
                                      id: `stage_${Date.now()}`,
                                      name: newStageInput.trim(),
                                      type: 'custom',
                                      isMandatory: false,
                                      remarksRequired: true,
                                      order: hiringStages.length + 1
                                    };
                                    setHiringStages([...hiringStages, newStage]);
                                    setNewStageInput('');
                                  }
                                }}
                                placeholder="Enter custom stage name..."
                                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                              />
                              <button
                                onClick={() => {
                                  if (newStageInput.trim()) {
                                    const newStage = {
                                      id: `stage_${Date.now()}`,
                                      name: newStageInput.trim(),
                                      type: 'custom',
                                      isMandatory: false,
                                      remarksRequired: true,
                                      order: hiringStages.length + 1
                                    };
                                    setHiringStages([...hiringStages, newStage]);
                                    setNewStageInput('');
                                  }
                                }}
                                disabled={!newStageInput.trim()}
                                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                </svg>
                                Add
                              </button>
                            </div>

                            <div>
                              <p className="text-xs text-gray-500 mb-2">Quick add common stages:</p>
                              <div className="flex flex-wrap gap-2">
                                {predefinedStages
                                  .filter(stage => !hiringStages.some(s => s.name === stage))
                                  .slice(0, 6)
                                  .map(stage => (
                                    <button
                                      key={stage}
                                      onClick={() => {
                                        const newStage = {
                                          id: `stage_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
                                          name: stage,
                                          type: 'standard',
                                          isMandatory: false,
                                          remarksRequired: true,
                                          order: hiringStages.length + 1
                                        };
                                        setHiringStages([...hiringStages, newStage]);
                                      }}
                                      className="px-3 py-1 bg-gray-100 text-gray-700 text-xs rounded-full hover:bg-blue-100 hover:text-blue-700 transition-all"
                                    >
                                      + {stage}
                                    </button>
                                  ))}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                          <div className="flex gap-3">
                            <svg className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <div className="text-sm text-blue-800">
                              <p className="font-medium mb-1">Customize your hiring process</p>
                              <ul className="text-xs space-y-1 text-blue-700">
                                <li>• Click on stage names to edit them</li>
                                <li>• Use ↑↓ arrows to reorder stages</li>
                                <li>• Add custom stages or use quick-add buttons</li>
                              </ul>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex justify-between mt-6 pt-6 border-t border-gray-200">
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
                          Next → Assign Team
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>

        <SuccessModal
          isOpen={showSuccessModal}
          onClose={() => {
            setShowSuccessModal(false);
            onBack();
          }}
          title="Success!"
          message="Job created successfully"
          autoClose={true}
          autoCloseDelay={3000}
        />

        <SuccessModal
          isOpen={showPdfSuccessModal}
          onClose={() => setShowPdfSuccessModal(false)}
          title="Success!"
          message="✅ Job description generated from PDF successfully!"
        />
        <ImagePickerModal
          isOpen={showImageModal}
          onClose={() => setShowImageModal(false)}
          currentImageId={selectedImageId}
          accountId={selectedAccount ? parseInt(selectedAccount) : undefined}
          onSelect={(imageUrl, imageId) => {
            setSelectedImage(imageUrl);
            setSelectedImageId(imageId);
            setErrors(prev => ({ ...prev, selectedImage: '' }));
            setShowImageModal(false);
            setCompletedSections(prev => { const s = new Set(prev); s.add('image'); return s; });
          }}
        />
      </div>
    </div>
  );
};

export default JobCreationForm;
