// JobOpeningsView_redesigned.tsx - Modern SaaS UI for Jobs Page
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ChevronDown, Eye, Edit2, Copy, Archive, Users, CheckSquare, Square, X, SlidersHorizontal } from 'lucide-react';
import NewDashboardContainer from '../new-dashboard/NewDashboardContainer';
import Loader from '../Loader';
import { jobService } from '../../services/jobService';

interface JobData {
  jobId: string;
  title: string;
  experience: string;
  location: string;
  workplace: string;
  tags: string[];
  image: string;
  description: {
    overview: string;
    responsibilities: string[];
    qualifications: string[];
  };
  created_at?: string;
  registration_closing_date?: string;
  min_salary?: number;
  max_salary?: number;
  job_domain?: string;
  status?: string;
  account_name?: string;
  created_by_user_name?: string;
  status_reason?: string;
  status_updated_at?: string;
  status_updated_by_name?: string;
  application_count?: number;
}

interface JobOpeningsViewRedesignedProps {
  hideHeader?: boolean;
  searchQuery?: string;
  showFilters?: boolean;
  jobTab?: string;
  onJobTabChange?: (tab: string) => void;
}

// Custom Dropdown Component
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

// Visual KPI Components
const MiniBars: React.FC<{ values: number[]; color: string }> = ({ values, color }) => {
  const max = Math.max(...values);
  return (
    <div className="flex items-end gap-1.5 h-14">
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
    <div className="flex items-center gap-1.5 h-14">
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
    <div className="flex gap-1.5 h-14">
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
    <div className="space-y-2.5 h-14 flex flex-col justify-center">
      <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${value}%`, backgroundColor: color }}
        />
      </div>
      <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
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
    <div className="h-14 flex items-center">
      <div className="w-full h-4 bg-gray-100 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${value}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
};

const JobOpeningsViewRedesigned: React.FC<JobOpeningsViewRedesignedProps> = ({
  hideHeader = false,
  searchQuery: externalSearchQuery,
  jobTab = 'all',
  onJobTabChange
}) => {
  const navigate = useNavigate();

  const [jobs, setJobs] = useState<JobData[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [showJobDashboard, setShowJobDashboard] = useState(false);
  const [selectedJobForDashboard, setSelectedJobForDashboard] = useState<JobData | null>(null);
  
  // New state for enhanced features
  const [selectedJobs, setSelectedJobs] = useState<Set<string>>(new Set());
  const [sortBy, setSortBy] = useState<string>('newest');
  const [filterDepartment, setFilterDepartment] = useState<string>('all');
  const [filterLocation, setFilterLocation] = useState<string>('all');
  const [filterWorkplace, setFilterWorkplace] = useState<string>('all');
  const [hoveredJobId, setHoveredJobId] = useState<string | null>(null);
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalJobs, setTotalJobs] = useState<number>(0);
  const [itemsPerPage, setItemsPerPage] = useState<number>(9);

  const activeSearchQuery = externalSearchQuery !== undefined ? externalSearchQuery : searchQuery;

  useEffect(() => {
    fetchJobs();
  }, [currentPage, itemsPerPage]);

  const fetchJobs = async () => {
    setLoading(true);
    try {
      const result = await jobService.getJobs(currentPage, itemsPerPage);
      console.log('Fetched jobs:', result);

      if (result.success && result.jobs) {
        const formattedJobs: JobData[] = result.jobs.map((job: any) => ({
          jobId: job.job_id.toString(),
          title: job.job_title,
          experience: `${job.min_experience}-${job.max_experience} years`,
          location: Array.isArray(job.locations) 
            ? job.locations.join(', ') 
            : (typeof job.locations === 'string' 
                ? job.locations.replace(/[{}"]/g, '').split(',').map((l: string) => l.trim()).join(', ') 
                : job.locations),
          workplace: job.workplace || job.job_type,
          tags: [job.job_domain],
          image: job.selected_image || 'https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?w=400&h=250&fit=crop',
          description: {
            overview: job.job_description || 'Join our team and contribute to exciting projects.',
            responsibilities: [
              'Work on innovative projects',
              'Collaborate with cross-functional teams',
              'Drive technical excellence'
            ],
            qualifications: [
              `${job.min_experience}-${job.max_experience} years of experience`,
              'Strong communication skills'
            ]
          },
          created_at: job.created_at,
          registration_closing_date: job.registration_closing_date,
          min_salary: job.min_salary,
          max_salary: job.max_salary,
          job_domain: job.job_domain,
          status: job.status,
          status_reason: job.status_reason,
          status_updated_at: job.status_updated_at,
          status_updated_by_name: job.status_updated_by_name,
          account_name: job.account_name,
          created_by_user_name: job.created_by_user_name,
          application_count: job.application_count || 0
        }));
        console.log('Formatted jobs:', formattedJobs);
        setJobs(formattedJobs);
        
        // Update pagination state
        if (result.pagination) {
          setTotalPages(result.pagination.totalPages);
          setTotalJobs(result.pagination.totalJobs);
          setCurrentPage(result.pagination.currentPage);
        }
      }
    } catch (error) {
      console.error('Error fetching jobs:', error);
      setJobs([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredJobs = jobs.filter(job => {
    // Tab filter
    if (jobTab !== 'all') {
      const status = (job.status || '').toLowerCase();
      if (jobTab === 'published' && status !== 'published' && status !== 'active') return false;
      if (jobTab === 'pending' && status !== 'pending') return false;
      if (jobTab === 'paused' && status !== 'unpublished' && status !== 'paused') return false;
      if (jobTab === 'closed' && status !== 'closed') return false;
    }

    // Search filter - search by title, location, department
    if (activeSearchQuery) {
      const query = activeSearchQuery.toLowerCase();
      const matchesTitle = job.title.toLowerCase().includes(query);
      const matchesLocation = job.location.toLowerCase().includes(query);
      const matchesDepartment = job.job_domain?.toLowerCase().includes(query);
      if (!matchesTitle && !matchesLocation && !matchesDepartment) return false;
    }

    // Department filter
    if (filterDepartment !== 'all' && job.job_domain !== filterDepartment) return false;

    // Location filter
    if (filterLocation !== 'all' && !job.location.includes(filterLocation)) return false;

    // Workplace filter
    if (filterWorkplace !== 'all' && job.workplace !== filterWorkplace) return false;

    return true;
  });

  // Sort jobs
  const sortedJobs = [...filteredJobs].sort((a, b) => {
    switch (sortBy) {
      case 'newest':
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      case 'oldest':
        return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
      case 'applications':
        return (b.application_count || 0) - (a.application_count || 0);
      case 'title':
        return a.title.localeCompare(b.title);
      default:
        return 0;
    }
  });

  // Get unique values for filters
  const departments = Array.from(new Set(jobs.map(j => j.job_domain).filter(Boolean))) as string[];
  const locations = Array.from(new Set(jobs.flatMap(j => j.location.split(',').map(l => l.trim()))));
  const workplaces = Array.from(new Set(jobs.map(j => j.workplace).filter(Boolean))) as string[];

  // Bulk action handlers
  const toggleSelectAll = () => {
    if (selectedJobs.size === sortedJobs.length) {
      setSelectedJobs(new Set());
    } else {
      setSelectedJobs(new Set(sortedJobs.map(j => j.jobId)));
    }
  };

  const toggleSelectJob = (jobId: string) => {
    const newSelected = new Set(selectedJobs);
    if (newSelected.has(jobId)) {
      newSelected.delete(jobId);
    } else {
      newSelected.add(jobId);
    }
    setSelectedJobs(newSelected);
  };

  const handleBulkAction = async (action: string) => {
    console.log(`Bulk action: ${action} on jobs:`, Array.from(selectedJobs));
    
    const jobIds = Array.from(selectedJobs).map(id => parseInt(id));
    let reason = '';
    
    if (action === 'pause' || action === 'close') {
      reason = prompt(`Please provide a reason for ${action}ing these jobs:`) || '';
      if (!reason.trim()) {
        alert(`A reason is required to ${action} jobs.`);
        return;
      }
    }
    
    setLoading(true);
    try {
      const result = await jobService.bulkUpdateJobStatus(jobIds, action as 'publish' | 'pause' | 'close', reason);
      
      if (result.success) {
        alert(result.message || `Successfully ${action}ed ${result.updatedCount} job(s)`);
        setSelectedJobs(new Set());
        await fetchJobs();
      } else {
        alert(result.message || `Failed to ${action} jobs`);
      }
    } catch (error) {
      console.error('Bulk action error:', error);
      alert(`Error performing bulk ${action}`);
    } finally {
      setLoading(false);
    }
  };

  const clearFilters = () => {
    setFilterDepartment('all');
    setFilterLocation('all');
    setFilterWorkplace('all');
    setSearchQuery('');
  };

  // Calculate KPI stats from current page jobs
  const publishedJobs = jobs.filter(j => ['published', 'active'].includes((j.status || '').toLowerCase())).length;
  const pendingJobs = jobs.filter(j => (j.status || '').toLowerCase() === 'pending').length;
  const pausedJobs = jobs.filter(j => ['unpublished', 'paused'].includes((j.status || '').toLowerCase())).length;
  const closedJobs = jobs.filter(j => (j.status || '').toLowerCase() === 'closed').length;

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const formatSalary = (min?: number, max?: number) => {
    if (!min || !max) return 'Not Specified';
    const formatNum = (num: number) => {
      if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
      return `₹${(num / 1000).toFixed(0)}K`;
    };
    return `${formatNum(min)} - ${formatNum(max)}`;
  };

  const getStatusBadgeClass = (status?: string) => {
    const s = (status || '').toLowerCase();
    if (s === 'published' || s === 'active') return 'bg-[#DCFCE7] text-[#166534] border-[#22C55E]';
    if (s === 'pending') return 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]';
    if (s === 'paused' || s === 'unpublished') return 'bg-[#EDE9FE] text-[#5B21B6] border-[#8B5CF6]';
    if (s === 'closed') return 'bg-[#FEE2E2] text-[#991B1B] border-[#EF4444]';
    return 'bg-gray-100 text-gray-800 border-gray-300';
  };

  const getStatusLabel = (status?: string) => {
    const s = (status || '').toLowerCase();
    if (s === 'published' || s === 'active') return 'Published';
    if (s === 'pending') return 'Pending';
    if (s === 'paused' || s === 'unpublished') return 'Paused';
    if (s === 'closed') return 'Closed';
    return status || 'Unknown';
  };

  const handleViewDetails = (job: JobData) => {
    setSelectedJobForDashboard(job);
    setShowJobDashboard(true);
  };

  const handleQuickAction = async (e: React.MouseEvent, action: string, job: JobData) => {
    e.stopPropagation();
    console.log(`Quick action: ${action} on job:`, job.jobId);
    
    if (action === 'edit') {
      // Navigate to edit page (implement based on your routing)
      alert(`Edit functionality will navigate to job edit page for: ${job.title}`);
      return;
    }
    
    if (action === 'duplicate') {
      if (!window.confirm(`Are you sure you want to duplicate "${job.title}"?`)) return;
      
      setLoading(true);
      try {
        const result = await jobService.duplicateJob(job.jobId);
        if (result.success) {
          alert(result.message || 'Job duplicated successfully');
          await fetchJobs();
        } else {
          alert(result.message || 'Failed to duplicate job');
        }
      } catch (error) {
        console.error('Duplicate error:', error);
        alert('Error duplicating job');
      } finally {
        setLoading(false);
      }
      return;
    }
    
    if (action === 'archive') {
      const reason = prompt(`Please provide a reason for archiving "${job.title}":`);
      if (reason === null) return; // User cancelled
      
      setLoading(true);
      try {
        const result = await jobService.archiveJob(job.jobId, reason);
        if (result.success) {
          alert(result.message || 'Job archived successfully');
          await fetchJobs();
        } else {
          alert(result.message || 'Failed to archive job');
        }
      } catch (error) {
        console.error('Archive error:', error);
        alert('Error archiving job');
      } finally {
        setLoading(false);
      }
      return;
    }
  };

  if (showJobDashboard && selectedJobForDashboard) {
    return (
      <NewDashboardContainer
        onBack={() => {
          setShowJobDashboard(false);
          setSelectedJobForDashboard(null);
          fetchJobs();
        }}
        jobId={selectedJobForDashboard.jobId}
        jobTitle={selectedJobForDashboard.title}
      />
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader />
      </div>
    );
  }

  return (
    <div className="h-full bg-[#F8FAFC] overflow-auto">
      {/* Header */}
      {!hideHeader && (
        <>
          {/* Page Title Section - Below Breadcrumbs */}
          <div className="flex-shrink-0 bg-white border-b border-gray-200 pt-6 pb-5">
            <div className="px-8">
              <h1 className="text-3xl font-semibold text-gray-900">Job Openings</h1>
              <p className="text-gray-600 mt-1">View and manage all job openings</p>
            </div>
          </div>

          {/* Search and Filters Bar */}
          <div className="bg-white border-b border-gray-200">
            <div className="px-5 py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {/* Enhanced Search */}
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                    <input
                      type="text"
                      placeholder="Search by title, location, department..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-[320px] pl-9 pr-3 py-2 border border-gray-300 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-[13px]"
                    />
                  </div>
                  
                  {/* Filters Button */}
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`px-3.5 py-2 border rounded-[10px] transition-colors flex items-center gap-2 text-[13px] font-medium ${
                      showFilters 
                        ? 'bg-blue-50 border-blue-300 text-blue-700' 
                        : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <SlidersHorizontal size={16} />
                    Filters
                    {(filterDepartment !== 'all' || filterLocation !== 'all' || filterWorkplace !== 'all') && (
                      <span className="ml-1 px-1.5 py-0.5 bg-blue-600 text-white rounded-full text-[10px] font-bold">
                        {[filterDepartment, filterLocation, filterWorkplace].filter(f => f !== 'all').length}
                      </span>
                    )}
                  </button>
                  
                  {/* Sort Dropdown */}
                  <CustomDropdown
                    value={sortBy}
                    onChange={setSortBy}
                    options={[
                      { value: 'newest', label: 'Newest First' },
                      { value: 'oldest', label: 'Oldest First' },
                      { value: 'applications', label: 'Most Applications' },
                      { value: 'title', label: 'Title (A-Z)' }
                    ]}
                    placeholder="Sort by"
                    icon={<ChevronDown size={14} />}
                    width="w-[160px]"
                  />
                </div>
              </div>

            {/* Filter Panel */}
            {showFilters && (
              <div className="mt-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 flex-1">
                    <span className="text-[12px] font-medium text-gray-700">Department:</span>
                    <CustomDropdown
                      value={filterDepartment}
                      onChange={setFilterDepartment}
                      options={[
                        { value: 'all', label: 'All Departments' },
                        ...departments.map(d => ({ value: d, label: d }))
                      ]}
                      placeholder="Select Department"
                      width="w-[180px]"
                    />
                  </div>
                  
                  <div className="flex items-center gap-2 flex-1">
                    <span className="text-[12px] font-medium text-gray-700">Location:</span>
                    <CustomDropdown
                      value={filterLocation}
                      onChange={setFilterLocation}
                      options={[
                        { value: 'all', label: 'All Locations' },
                        ...locations.map(l => ({ value: l, label: l }))
                      ]}
                      placeholder="Select Location"
                      width="w-[180px]"
                    />
                  </div>
                  
                  <div className="flex items-center gap-2 flex-1">
                    <span className="text-[12px] font-medium text-gray-700">Workplace:</span>
                    <CustomDropdown
                      value={filterWorkplace}
                      onChange={setFilterWorkplace}
                      options={[
                        { value: 'all', label: 'All Types' },
                        ...workplaces.map(w => ({ value: w, label: w }))
                      ]}
                      placeholder="Select Type"
                      width="w-[180px]"
                    />
                  </div>
                  
                  <button
                    onClick={clearFilters}
                    className="px-3 py-1.5 text-[12px] font-medium text-gray-600 hover:text-gray-900 flex items-center gap-1.5"
                  >
                    <X size={14} />
                    Clear
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>
        </>
      )}

      <div className="px-5 py-4">
        {/* Tabs with Bulk Actions */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex gap-2.5">
            <button
              onClick={() => onJobTabChange?.('all')}
              className={`px-5 py-2 rounded-lg text-[13px] font-medium transition-all flex items-center gap-2 ${
                jobTab === 'all'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
              }`}
            >
              All Jobs 
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                jobTab === 'all' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
              }`}>
                {totalJobs}
              </span>
            </button>
            <button
              onClick={() => onJobTabChange?.('published')}
              className={`px-5 py-2 rounded-lg text-[13px] font-medium transition-all flex items-center gap-2 ${
                jobTab === 'published'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
              }`}
            >
              Published 
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                jobTab === 'published' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
              }`}>
                {publishedJobs}
              </span>
            </button>
            <button
              onClick={() => onJobTabChange?.('pending')}
              className={`px-5 py-2 rounded-lg text-[13px] font-medium transition-all flex items-center gap-2 ${
                jobTab === 'pending'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
              }`}
            >
              Pending 
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                jobTab === 'pending' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
              }`}>
                {pendingJobs}
              </span>
            </button>
            <button
              onClick={() => onJobTabChange?.('paused')}
              className={`px-5 py-2 rounded-lg text-[13px] font-medium transition-all flex items-center gap-2 ${
                jobTab === 'paused'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
              }`}
            >
              Paused 
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                jobTab === 'paused' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
              }`}>
                {pausedJobs}
              </span>
            </button>
            <button
              onClick={() => onJobTabChange?.('closed')}
              className={`px-5 py-2 rounded-lg text-[13px] font-medium transition-all flex items-center gap-2 ${
                jobTab === 'closed'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
              }`}
            >
              Closed 
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                jobTab === 'closed' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
              }`}>
                {closedJobs}
              </span>
            </button>
          </div>

          {/* Bulk Actions */}
          {selectedJobs.size > 0 && (
            <div className="flex items-center gap-2 bg-blue-50 px-3 py-2 rounded-lg border border-blue-200">
              <span className="text-[13px] font-medium text-blue-900">
                {selectedJobs.size} selected
              </span>
              <div className="h-4 w-px bg-blue-300" />
              <button
                onClick={() => handleBulkAction('publish')}
                className="px-2.5 py-1 text-[12px] font-medium text-blue-700 hover:bg-blue-100 rounded transition-colors"
              >
                Publish
              </button>
              <button
                onClick={() => handleBulkAction('pause')}
                className="px-2.5 py-1 text-[12px] font-medium text-blue-700 hover:bg-blue-100 rounded transition-colors"
              >
                Pause
              </button>
              <button
                onClick={() => handleBulkAction('close')}
                className="px-2.5 py-1 text-[12px] font-medium text-blue-700 hover:bg-blue-100 rounded transition-colors"
              >
                Close
              </button>
              <button
                onClick={() => setSelectedJobs(new Set())}
                className="ml-1 p-1 text-blue-700 hover:bg-blue-100 rounded transition-colors"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </div>

        {/* Select All Checkbox */}
        {sortedJobs.length > 0 && (
          <div className="mb-3 flex items-center gap-2">
            <button
              onClick={toggleSelectAll}
              className="flex items-center gap-2 px-3 py-1.5 text-[12px] font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              {selectedJobs.size === sortedJobs.length ? (
                <CheckSquare size={16} className="text-blue-600" />
              ) : (
                <Square size={16} className="text-gray-400" />
              )}
              Select All
            </button>
          </div>
        )}

        {/* Jobs Grid - More space without KPI cards */}
        <div className="grid grid-cols-3 gap-4">
          {sortedJobs.map((job) => (
            <div
              key={job.jobId}
              className="bg-white rounded-[12px] overflow-hidden shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 cursor-pointer border border-gray-100 relative group"
              onClick={() => handleViewDetails(job)}
              onMouseEnter={() => setHoveredJobId(job.jobId)}
              onMouseLeave={() => setHoveredJobId(null)}
            >
              {/* Selection Checkbox */}
              <div className="absolute top-3 left-3 z-10">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSelectJob(job.jobId);
                  }}
                  className="p-1 bg-white rounded-md shadow-sm hover:bg-gray-50 transition-colors"
                >
                  {selectedJobs.has(job.jobId) ? (
                    <CheckSquare size={16} className="text-blue-600" />
                  ) : (
                    <Square size={16} className="text-gray-400" />
                  )}
                </button>
              </div>

              {/* Quick Actions on Hover */}
              {hoveredJobId === job.jobId && (
                <div className="absolute top-3 right-3 z-10 flex gap-1.5">
                  <button
                    onClick={(e) => handleQuickAction(e, 'edit', job)}
                    className="p-2 bg-white rounded-lg shadow-md hover:bg-blue-50 transition-colors"
                    title="Edit Job"
                  >
                    <Edit2 size={14} className="text-blue-600" />
                  </button>
                  <button
                    onClick={(e) => handleQuickAction(e, 'duplicate', job)}
                    className="p-2 bg-white rounded-lg shadow-md hover:bg-green-50 transition-colors"
                    title="Duplicate Job"
                  >
                    <Copy size={14} className="text-green-600" />
                  </button>
                  <button
                    onClick={(e) => handleQuickAction(e, 'archive', job)}
                    className="p-2 bg-white rounded-lg shadow-md hover:bg-red-50 transition-colors"
                    title="Archive Job"
                  >
                    <Archive size={14} className="text-red-600" />
                  </button>
                </div>
              )}

              {/* Image Header */}
              <div className="relative h-[130px] overflow-hidden bg-gradient-to-br from-blue-50 to-indigo-100">
                {job.image ? (
                  <img
                    src={job.image}
                    alt={job.title}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      // Fallback to gradient if image fails to load
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <svg className="w-14 h-14 text-blue-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                )}
                
                {/* Status Badge */}
                {!hoveredJobId || hoveredJobId !== job.jobId ? (
                  <div className="absolute top-2.5 right-2.5">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${getStatusBadgeClass(job.status)}`}>
                      {getStatusLabel(job.status)}
                    </span>
                  </div>
                ) : null}

                {/* Application Count Badge */}
                <div className="absolute bottom-2.5 right-2.5">
                  <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white/95 backdrop-blur-sm rounded-full shadow-sm">
                    <Users size={12} className="text-blue-600" />
                    <span className="text-[11px] font-semibold text-gray-900">
                      {job.application_count || 0}
                    </span>
                    <span className="text-[10px] text-gray-500">applicants</span>
                  </div>
                </div>
              </div>

              {/* Content */}
              <div className="p-4">
                {/* Title */}
                <h3 className="text-[15px] font-semibold text-gray-900 mb-2 line-clamp-2 leading-snug">
                  {job.title}
                </h3>

                {/* Meta Info */}
                <div className="flex items-center gap-2 text-[11px] text-[#6B7280] mb-3">
                  <span>Posted: {formatDate(job.created_at)}</span>
                  {job.account_name && (
                    <>
                      <span>•</span>
                      <span className="truncate">{job.account_name}</span>
                    </>
                  )}
                </div>

                {/* Job Details */}
                <div className="space-y-1.5 mb-3 pb-3 border-b border-gray-100">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-[#6B7280]">Type</span>
                    <span className="font-medium text-gray-900">{job.workplace}</span>
                  </div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-[#6B7280]">Salary</span>
                    <span className="font-medium text-gray-900">{formatSalary(job.min_salary, job.max_salary)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-[#6B7280]">Location</span>
                    <span className="font-medium text-gray-900 truncate ml-2">{job.location}</span>
                  </div>
                </div>

                {/* Actions */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleViewDetails(job);
                  }}
                  className="w-full px-3 py-2 text-[13px] font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  <Eye size={14} />
                  View Details
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Empty State */}
        {sortedJobs.length === 0 && !loading && (
          <div className="bg-white rounded-[14px] p-10 text-center">
            <div className="text-gray-400 mb-3">
              <svg className="w-14 h-14 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-[16px] font-semibold text-gray-900 mb-1.5">No jobs found</h3>
            <p className="text-[13px] text-[#6B7280]">
              {activeSearchQuery || filterDepartment !== 'all' || filterLocation !== 'all' || filterWorkplace !== 'all'
                ? 'Try adjusting your search or filters'
                : 'No jobs available in this category'}
            </p>
          </div>
        )}

        {/* Pagination */}
        {totalJobs > 0 && (
          <div className="flex items-center justify-between mt-6">
            <div className="text-[13px] text-[#6B7280]">
              Showing {((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, totalJobs)} of {totalJobs} jobs
            </div>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className={`px-3.5 py-1.5 border rounded-lg text-[13px] font-medium transition-colors ${
                  currentPage === 1 
                    ? 'border-gray-200 text-gray-400 cursor-not-allowed' 
                    : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                Previous
              </button>
              
              {/* Page Numbers */}
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum: number;
                if (totalPages <= 5) {
                  pageNum = i + 1;
                } else if (currentPage <= 3) {
                  pageNum = i + 1;
                } else if (currentPage >= totalPages - 2) {
                  pageNum = totalPages - 4 + i;
                } else {
                  pageNum = currentPage - 2 + i;
                }
                
                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors ${
                      currentPage === pageNum
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'border border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
              
              <button 
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className={`px-3.5 py-1.5 border rounded-lg text-[13px] font-medium transition-colors ${
                  currentPage === totalPages 
                    ? 'border-gray-200 text-gray-400 cursor-not-allowed' 
                    : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                Next
              </button>
            </div>
            <select 
              value={itemsPerPage}
              onChange={(e) => {
                setItemsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-[13px] text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value={9}>9 per page</option>
              <option value={18}>18 per page</option>
              <option value={27}>27 per page</option>
            </select>
          </div>
        )}
      </div>
    </div>
  );
};

export default JobOpeningsViewRedesigned;
