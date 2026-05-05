// JobOpeningsView_redesigned.tsx - Modern SaaS UI for Jobs Page
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Filter, ChevronDown, MoreVertical, Edit2, Eye, Trash2, Play } from 'lucide-react';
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
}

interface JobOpeningsViewRedesignedProps {
  hideHeader?: boolean;
  searchQuery?: string;
  showFilters?: boolean;
  jobTab?: string;
  onJobTabChange?: (tab: string) => void;
}

// Visual KPI Components
const MiniBars: React.FC<{ values: number[]; color: string }> = ({ values, color }) => {
  const max = Math.max(...values);
  return (
    <div className="flex items-end gap-1.5 h-16">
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
    <div className="flex items-center gap-1.5 h-16">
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
    <div className="flex gap-1.5 h-16">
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
    <div className="space-y-2.5 h-16 flex flex-col justify-center">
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
    <div className="h-16 flex items-center">
      <div className="w-full h-3.5 bg-gray-100 rounded-full overflow-hidden">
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
  showFilters: externalShowFilters,
  jobTab = 'all',
  onJobTabChange
}) => {
  const navigate = useNavigate();
  const currentUser = JSON.parse(sessionStorage.getItem('fluidjobs_user') || localStorage.getItem('superadmin') || '{}');
  const userRole = currentUser.role || 'User';
  const canDeleteJobs = ['Admin', 'SuperAdmin', 'admin', 'superadmin'].includes(userRole);

  const [jobs, setJobs] = useState<JobData[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [showJobDashboard, setShowJobDashboard] = useState(false);
  const [selectedJobForDashboard, setSelectedJobForDashboard] = useState<JobData | null>(null);
  const [defaultDashboardTab, setDefaultDashboardTab] = useState<string | undefined>(undefined);

  const activeSearchQuery = externalSearchQuery !== undefined ? externalSearchQuery : searchQuery;

  useEffect(() => {
    fetchJobs();
  }, []);

  const fetchJobs = async () => {
    setLoading(true);
    try {
      const result = await jobService.getJobs();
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
          created_by_user_name: job.created_by_user_name
        }));
        console.log('Formatted jobs:', formattedJobs);
        setJobs(formattedJobs);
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

    // Search filter
    if (activeSearchQuery && !job.title.toLowerCase().includes(activeSearchQuery.toLowerCase())) {
      return false;
    }

    return true;
  });

  // Calculate KPI stats
  const totalJobs = jobs.length;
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
    setDefaultDashboardTab('overview');
    setShowJobDashboard(true);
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
        <div className="bg-white border-b border-gray-200">
          <div className="px-6 py-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h1 className="text-[24px] font-semibold text-gray-900">Job Openings</h1>
                <p className="text-[14px] text-[#6B7280] mt-1">View and manage all job openings</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input
                    type="text"
                    placeholder="Search job openings..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-[320px] pl-10 pr-4 py-2.5 border border-gray-300 rounded-[12px] focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-[14px]"
                  />
                </div>
                <button
                  onClick={() => setShowFilters(!showFilters)}
                  className="px-4 py-2.5 border border-gray-300 rounded-[12px] hover:bg-gray-50 transition-colors flex items-center gap-2 text-[14px] font-medium text-gray-700"
                >
                  <Filter size={18} />
                  Filters
                </button>
                <button className="px-4 py-2.5 border border-gray-300 rounded-[12px] hover:bg-gray-50 transition-colors flex items-center gap-2 text-[14px] font-medium text-gray-700">
                  Sort by: Newest
                  <ChevronDown size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="px-6 py-6">
        {/* Tabs */}
        <div className="flex gap-3 mb-6">
          <button
            onClick={() => onJobTabChange?.('all')}
            className={`px-6 py-2.5 rounded-full text-[14px] font-medium transition-all flex items-center gap-2 ${
              jobTab === 'all'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            All Jobs 
            <span className={`px-2 py-0.5 rounded-full text-[12px] font-semibold ${
              jobTab === 'all' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
            }`}>
              {totalJobs}
            </span>
          </button>
          <button
            onClick={() => onJobTabChange?.('published')}
            className={`px-6 py-2.5 rounded-full text-[14px] font-medium transition-all flex items-center gap-2 ${
              jobTab === 'published'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            Published 
            <span className={`px-2 py-0.5 rounded-full text-[12px] font-semibold ${
              jobTab === 'published' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
            }`}>
              {publishedJobs}
            </span>
          </button>
          <button
            onClick={() => onJobTabChange?.('pending')}
            className={`px-6 py-2.5 rounded-full text-[14px] font-medium transition-all flex items-center gap-2 ${
              jobTab === 'pending'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            Pending 
            <span className={`px-2 py-0.5 rounded-full text-[12px] font-semibold ${
              jobTab === 'pending' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
            }`}>
              {pendingJobs}
            </span>
          </button>
          <button
            onClick={() => onJobTabChange?.('paused')}
            className={`px-6 py-2.5 rounded-full text-[14px] font-medium transition-all flex items-center gap-2 ${
              jobTab === 'paused'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            Paused 
            <span className={`px-2 py-0.5 rounded-full text-[12px] font-semibold ${
              jobTab === 'paused' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
            }`}>
              {pausedJobs}
            </span>
          </button>
          <button
            onClick={() => onJobTabChange?.('closed')}
            className={`px-6 py-2.5 rounded-full text-[14px] font-medium transition-all flex items-center gap-2 ${
              jobTab === 'closed'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            Closed 
            <span className={`px-2 py-0.5 rounded-full text-[12px] font-semibold ${
              jobTab === 'closed' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
            }`}>
              {closedJobs}
            </span>
          </button>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-5 gap-5 mb-6">
          {/* Total Jobs */}
          <div className="bg-white rounded-[14px] p-5 shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-200 cursor-pointer border border-gray-100">
            <div className="text-[13px] text-[#6B7280] font-medium mb-1">Total Jobs</div>
            <div className="text-[26px] font-semibold text-gray-900 mb-1">{totalJobs}</div>
            <div className="text-[11px] text-green-600 font-medium mb-3">↑ 15% vs last month</div>
            <MiniBars values={[20, 40, 60, 50, 80]} color="#2563EB" />
          </div>

          {/* Published */}
          <div className="bg-white rounded-[14px] p-5 shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-200 cursor-pointer border border-gray-100">
            <div className="text-[13px] text-[#6B7280] font-medium mb-1">Published</div>
            <div className="text-[26px] font-semibold text-gray-900 mb-1">{publishedJobs}</div>
            <div className="text-[11px] text-green-600 font-medium mb-3">↑ 10% vs last month</div>
            <TrendBlocks values={[8, 12, 16, 14, 18]} color="#16A34A" />
          </div>

          {/* Pending */}
          <div className="bg-white rounded-[14px] p-5 shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-200 cursor-pointer border border-gray-100">
            <div className="text-[13px] text-[#6B7280] font-medium mb-1">Pending</div>
            <div className="text-[26px] font-semibold text-gray-900 mb-1">{pendingJobs}</div>
            <div className="text-[11px] text-red-600 font-medium mb-3">↓ 20% vs last month</div>
            <SegmentedBar segments={5} active={pendingJobs} color="#F59E0B" />
          </div>

          {/* Paused */}
          <div className="bg-white rounded-[14px] p-5 shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-200 cursor-pointer border border-gray-100">
            <div className="text-[13px] text-[#6B7280] font-medium mb-1">Paused</div>
            <div className="text-[26px] font-semibold text-gray-900 mb-1">{pausedJobs}</div>
            <div className="text-[11px] text-gray-600 font-medium mb-3">No change</div>
            <DualProgress value={30} color="#8B5CF6" />
          </div>

          {/* Closed */}
          <div className="bg-white rounded-[14px] p-5 shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-200 cursor-pointer border border-gray-100">
            <div className="text-[13px] text-[#6B7280] font-medium mb-1">Closed</div>
            <div className="text-[26px] font-semibold text-gray-900 mb-1">{closedJobs}</div>
            <div className="text-[11px] text-red-600 font-medium mb-3">↑ 10% vs last month</div>
            <ProgressBar value={10} color="#EF4444" />
          </div>
        </div>

        {/* Jobs Grid */}
        <div className="grid grid-cols-3 gap-6">
          {filteredJobs.map((job) => (
            <div
              key={job.jobId}
              className="bg-white rounded-[14px] overflow-hidden shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer border border-gray-100"
              onClick={() => handleViewDetails(job)}
            >
              {/* Image Header */}
              <div className="relative h-[150px] overflow-hidden bg-gradient-to-br from-blue-50 to-indigo-100">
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
                    <svg className="w-16 h-16 text-blue-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                )}
                {/* Status Badge */}
                <div className="absolute top-3 right-3">
                  <span className={`px-3 py-1 rounded-full text-[11px] font-semibold border ${getStatusBadgeClass(job.status)}`}>
                    {getStatusLabel(job.status)}
                  </span>
                </div>
              </div>

              {/* Content */}
              <div className="p-5">
                {/* Title */}
                <h3 className="text-[16px] font-semibold text-gray-900 mb-2.5 line-clamp-2 leading-snug">
                  {job.title}
                </h3>

                {/* Meta Info */}
                <div className="flex items-center gap-2 text-[12px] text-[#6B7280] mb-4">
                  <span>Posted: {formatDate(job.created_at)}</span>
                  {job.account_name && (
                    <>
                      <span>•</span>
                      <span className="truncate">{job.account_name}</span>
                    </>
                  )}
                </div>

                {/* Job Details */}
                <div className="space-y-2 mb-4 pb-4 border-b border-gray-100">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[#6B7280]">Type</span>
                    <span className="font-medium text-gray-900">{job.workplace}</span>
                  </div>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[#6B7280]">Salary</span>
                    <span className="font-medium text-gray-900">{formatSalary(job.min_salary, job.max_salary)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[#6B7280]">Location</span>
                    <span className="font-medium text-gray-900 truncate ml-2">{job.location}</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleViewDetails(job);
                    }}
                    className="flex-1 px-3 py-2 text-[13px] font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Eye size={14} />
                    View Details
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/admin-dashboard/jobs/edit/${job.jobId}`);
                    }}
                    className="px-3 py-2 text-[13px] font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    onClick={(e) => e.stopPropagation()}
                    className="px-3 py-2 text-[13px] font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                  >
                    <MoreVertical size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Empty State */}
        {filteredJobs.length === 0 && !loading && (
          <div className="bg-white rounded-[16px] p-12 text-center">
            <div className="text-gray-400 mb-4">
              <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-[18px] font-semibold text-gray-900 mb-2">No jobs found</h3>
            <p className="text-[14px] text-[#6B7280]">
              {activeSearchQuery ? 'Try adjusting your search query' : 'No jobs available in this category'}
            </p>
          </div>
        )}

        {/* Pagination */}
        {filteredJobs.length > 0 && (
          <div className="flex items-center justify-between mt-8">
            <div className="text-[14px] text-[#6B7280]">
              Showing 1 to {Math.min(9, filteredJobs.length)} of {filteredJobs.length} jobs
            </div>
            <div className="flex items-center gap-2">
              <button className="px-4 py-2 border border-gray-300 rounded-lg text-[14px] font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                Previous
              </button>
              <button className="px-4 py-2 bg-blue-600 text-white rounded-lg text-[14px] font-medium shadow-sm">
                1
              </button>
              <button className="px-4 py-2 border border-gray-300 rounded-lg text-[14px] font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                2
              </button>
              <button className="px-4 py-2 border border-gray-300 rounded-lg text-[14px] font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                Next
              </button>
            </div>
            <select className="px-3 py-2 border border-gray-300 rounded-lg text-[14px] text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option>9 per page</option>
              <option>18 per page</option>
              <option>27 per page</option>
            </select>
          </div>
        )}
      </div>
    </div>
  );
};

export default JobOpeningsViewRedesigned;
