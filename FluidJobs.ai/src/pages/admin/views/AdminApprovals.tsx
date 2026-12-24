import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate, useSearchParams, useParams } from 'react-router-dom';
import { DateFilterDropdown } from '../../../components/DateFilterDropdown';
import { inDateRange } from '../../../utils/approvalDateFilter';
import { EXTRA_EDIT_KEYS, listExtraEdits } from '../../../utils/jobEditDiff';
import { Check, X, Eye, MapPin, Briefcase, Calendar, User, Building, Clock, AlertCircle, Edit3, Filter, ChevronDown } from 'lucide-react';
import { usePermissions } from '../../../contexts/PermissionsContext';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

const AdminApprovals: React.FC = () => {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const { hasPermission, isLoaded: permissionsLoaded } = usePermissions();
    const admin = JSON.parse(sessionStorage.getItem('fluidjobs_user') || '{}');
    const userId = admin.id;
    const userRole = (admin.role || '').toLowerCase();

    // Permission-based: can this user approve/reject requests?
    const canApprove = hasPermission('approve_requests') || hasPermission('approve_jobs') || hasPermission('approve_job');
    // If user cannot approve, they are a submitter (only see their own)
    const isSubmitter = !canApprove;

    // Per-role allowed approval types for submitters
    // Recruiter: all 3 types | Sales: job_posting + job_edit only | HR: job_edit + candidate_restriction only
    const allowedTypesForRole = (): string[] => {
        if (userRole === 'sales') return ['job_posting', 'job_edit'];
        if (userRole === 'hr') return ['job_edit', 'candidate_restriction'];
        // recruiter sees all 3
        return ['job_posting', 'job_edit', 'candidate_restriction'];
    };

    // Filter items by what this role is allowed to see
    const filterByAllowedTypes = (items: any[]) => {
        if (!isSubmitter) return items; // admin/superadmin see everything
        const allowed = allowedTypesForRole();
        return items.filter(item => {
            const t = item.approval_type || 'job_posting';
            return allowed.includes(t);
        });
    };

    const [pendingApprovalsLoaded, setPendingApprovals] = useState<any[]>([]);
    const [approvedJobsLoaded, setApprovedJobs] = useState<any[]>([]);
    const [rejectedJobsLoaded, setRejectedJobs] = useState<any[]>([]);
    const [approvalsDateRange, setApprovalsDateRange] = useState({ start: '', end: '' });
    const pendingApprovals = inDateRange(pendingApprovalsLoaded, approvalsDateRange);
    const approvedJobs = inDateRange(approvedJobsLoaded, approvalsDateRange);
    const rejectedJobs = inDateRange(rejectedJobsLoaded, approvalsDateRange);

    const { status } = useParams();
    const approvalTab = status || 'pending';

    const approvalFilter = searchParams.get('filter') || 'all';

    const setApprovalTab = (tab: string) => {
        const currentPath = window.location.pathname;
        const basePath = currentPath.replace(/\/approvals(\/.*)?$/, '');
        navigate(`${basePath}/approvals/${tab}?filter=${approvalFilter}`);
    };

    const setApprovalFilter = (filter: string) => {
        setSearchParams({ filter });
    };

    const [showRejectModal, setShowRejectModal] = useState(false);
    const [itemToReject, setItemToReject] = useState<any>(null);
    const [rejectionReason, setRejectionReason] = useState('');
    const [submittingRejection, setSubmittingRejection] = useState(false);
    const [showFilterDropdown, setShowFilterDropdown] = useState(false);

    useEffect(() => {
        if (!searchParams.get('filter')) {
            setSearchParams({ filter: 'all' }, { replace: true });
        }
    }, []);

    useEffect(() => {
        // Which list to load depends on permissions, so wait for them
        if (!permissionsLoaded) return;
        fetchPendingApprovals();
        if (approvalTab === 'approved') fetchApprovedJobs();
        if (approvalTab === 'declined') fetchRejectedJobs();
    }, [approvalTab, permissionsLoaded, canApprove]);

    const getToken = () =>
        sessionStorage.getItem('fluidjobs_token') ||
        localStorage.getItem('superadmin_token') ||
        localStorage.getItem('token') || '';

    // Filter: submitters see only their own; admins see all from lower roles
    const filterByRole = (items: any[]) => {
        if (!isSubmitter) return items; // admin/superadmin see everything
        return items.filter(item => {
            const createdBy = item.created_by_user_id;
            const requestedBy = item.requested_by;
            return createdBy === userId || requestedBy === userId;
        });
    };

    const fetchPendingApprovals = async () => {
        try {
            const token = getToken();
            const headers = token ? { Authorization: `Bearer ${token}` } : {};

            // Submitters (Recruiter, Sales, HR, Interviewer) fetch only their own submissions
            if (isSubmitter) {
                const res = await axios.get<any>(`${BACKEND_URL}/api/jobs-enhanced/my-approvals?status=pending`, { headers });
                setPendingApprovals(res.data?.approvals || []);
                return;
            }

            const url = `${BACKEND_URL}/api/superadmin/pending-approvals`;

            const [jobsRes, editsRes] = await Promise.allSettled([
                axios.get<any[]>(url, { headers }),
                axios.get<any[]>(`${BACKEND_URL}/api/superadmin/edit-requests?status=pending`, { headers })
            ]);

            const jobs = jobsRes.status === 'fulfilled' ? jobsRes.value.data : [];
            const edits = editsRes.status === 'fulfilled'
                ? editsRes.value.data.map((e: any) => ({
                    ...e,
                    approval_type: 'job_edit',
                    created_by_user_id: e.requested_by
                }))
                : [];

            const combined = [...jobs, ...edits].sort(
                (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
            );
            setPendingApprovals(filterByRole(combined));
        } catch (err) {
            console.error('Error fetching pending approvals:', err);
        }
    };

    const fetchApprovedJobs = async () => {
        try {
            const token = getToken();
            const headers = token ? { Authorization: `Bearer ${token}` } : {};

            if (isSubmitter) {
                const res = await axios.get<any>(`${BACKEND_URL}/api/jobs-enhanced/my-approvals?status=approved`, { headers });
                setApprovedJobs(res.data?.approvals || []);
                return;
            }

            const url = `${BACKEND_URL}/api/superadmin/approved-jobs`;

            const [jobsRes, editsRes] = await Promise.allSettled([
                axios.get<any[]>(url, { headers }),
                axios.get<any[]>(`${BACKEND_URL}/api/superadmin/edit-requests?status=approved`, { headers })
            ]);

            const jobs = jobsRes.status === 'fulfilled' ? jobsRes.value.data : [];
            const edits = editsRes.status === 'fulfilled'
                ? editsRes.value.data.map((e: any) => ({
                    ...e,
                    approval_type: 'job_edit',
                    approved_at: e.reviewed_at,
                    created_by_user_id: e.requested_by
                }))
                : [];

            const combined = [...jobs, ...edits].sort(
                (a, b) => new Date(b.approved_at || b.created_at).getTime() - new Date(a.approved_at || a.created_at).getTime()
            );
            setApprovedJobs(filterByRole(combined));
        } catch (err) {
            console.error('Error fetching approved jobs:', err);
        }
    };

    const fetchRejectedJobs = async () => {
        try {
            const token = getToken();
            const headers = token ? { Authorization: `Bearer ${token}` } : {};

            if (isSubmitter) {
                const res = await axios.get<any>(`${BACKEND_URL}/api/jobs-enhanced/my-approvals?status=rejected`, { headers });
                setRejectedJobs(res.data?.approvals || []);
                return;
            }

            const url = `${BACKEND_URL}/api/superadmin/rejected-jobs`;

            const [jobsRes, editsRes] = await Promise.allSettled([
                axios.get<any[]>(url, { headers }),
                axios.get<any[]>(`${BACKEND_URL}/api/superadmin/edit-requests?status=rejected`, { headers })
            ]);

            const jobs = jobsRes.status === 'fulfilled' ? jobsRes.value.data : [];
            const edits = editsRes.status === 'fulfilled'
                ? editsRes.value.data.map((e: any) => ({
                    ...e,
                    approval_type: 'job_edit',
                    approved_at: e.reviewed_at,
                    created_by_user_id: e.requested_by
                }))
                : [];

            const combined = [...jobs, ...edits].sort(
                (a, b) => new Date(b.approved_at || b.created_at).getTime() - new Date(a.approved_at || a.created_at).getTime()
            );
            setRejectedJobs(filterByRole(combined));
        } catch (err) {
            console.error('Error fetching rejected jobs:', err);
        }
    };

    const handleApprove = async (id: number, approvalType: string) => {
        try {
            const token = getToken();
            const headers = token ? { Authorization: `Bearer ${token}` } : {};
            if (approvalType === 'candidate_restriction') {
                await axios.post(`${BACKEND_URL}/api/superadmin/approve-candidate-restriction/${id}`, {}, { headers });
            } else if (approvalType === 'job_edit') {
                await axios.put(`${BACKEND_URL}/api/superadmin/edit-requests/${id}/approve`, {}, { headers });
            } else {
                await axios.post(`${BACKEND_URL}/api/superadmin/approve-job/${id}`, {}, { headers });
            }
            fetchPendingApprovals();
        } catch (err) {
            console.error('Error approving:', err);
            alert((err as any)?.response?.data?.error || 'Failed to approve. Please try again.');
        }
    };

    const handleReject = (item: any) => {
        setItemToReject(item);
        setRejectionReason('');
        setShowRejectModal(true);
    };

    const handleRejectSubmit = async () => {
        if (!rejectionReason.trim()) { alert('Please enter a reason for rejection'); return; }
        try {
            setSubmittingRejection(true);
            const token = getToken();
            const headers = token ? { Authorization: `Bearer ${token}` } : {};
            if (itemToReject.approval_type === 'candidate_restriction') {
                await axios.post(`${BACKEND_URL}/api/superadmin/reject-candidate-restriction/${itemToReject.id}`, { reason: rejectionReason }, { headers });
            } else if (itemToReject.approval_type === 'job_edit') {
                await axios.put(`${BACKEND_URL}/api/superadmin/edit-requests/${itemToReject.id}/reject`, { reason: rejectionReason }, { headers });
            } else {
                await axios.post(`${BACKEND_URL}/api/superadmin/reject-job/${itemToReject.id}`, { reason: rejectionReason }, { headers });
            }
            fetchPendingApprovals();
            setShowRejectModal(false);
            setItemToReject(null);
            setRejectionReason('');
        } catch (err) {
            console.error('Error rejecting:', err);
            alert('Failed to reject. Please try again.');
        } finally {
            setSubmittingRejection(false);
        }
    };

    const getDisplayData = () => {
        let data: any[] = [];
        if (approvalTab === 'pending') data = pendingApprovals;
        else if (approvalTab === 'approved') data = approvedJobs;
        else if (approvalTab === 'declined') data = rejectedJobs;
        else data = pendingApprovals;

        // Apply role-based type filter first (for submitters)
        data = filterByAllowedTypes(data);

        // Then apply the user-selected filter dropdown
        if (approvalFilter === 'jobs') return data.filter(i => i.approval_type !== 'job_edit' && i.approval_type !== 'candidate_restriction');
        if (approvalFilter === 'edits') return data.filter(i => i.approval_type === 'job_edit');
        if (approvalFilter === 'candidates') return data.filter(i => i.approval_type === 'candidate_restriction');
        return data;
    };

    // Build filter options based on what this role can see
    const getFilterOptions = () => {
        const all = { value: 'all', label: 'All Types' };
        const jobs = { value: 'jobs', label: 'Job Approvals' };
        const edits = { value: 'edits', label: 'Job Edits' };
        const candidates = { value: 'candidates', label: 'Candidates' };

        if (!isSubmitter) return [all, jobs, edits, candidates]; // admin/superadmin see all filters
        if (userRole === 'sales') return [all, jobs, edits];
        if (userRole === 'hr') return [all, edits, candidates];
        return [all, jobs, edits, candidates]; // recruiter
    };

    const formatSalary = (range: string) => {
        if (!range) return 'N/A';
        const parts = range.split('-').map(s => s.trim());
        if (parts.length === 2) {
            return `INR ${parseInt(parts[0]).toLocaleString('en-IN')} - INR ${parseInt(parts[1]).toLocaleString('en-IN')}`;
        }
        return range;
    };

    const renderEditDiff = (original: any, changes: any) => {
        if (!changes || !original) return <p className="text-sm text-gray-500 italic mt-2">No change details available.</p>;
        let parsed = changes;
        if (typeof changes === 'string') {
            try { parsed = JSON.parse(changes); } catch { return <p className="text-sm text-gray-500 italic mt-2">Unable to parse changes.</p>; }
        }
        const fieldMap: Record<string, string> = {
            title: 'title', domain: 'job_domain', type: 'job_type', description: 'description',
            modeOfJob: 'mode_of_job', minExperience: 'min_experience', maxExperience: 'max_experience',
            registrationOpeningDate: 'registration_opening_date', registrationClosingDate: 'registration_closing_date',
            numberOfOpenings: 'no_of_openings'
        };
        const skip = [...EXTRA_EDIT_KEYS, 'hiringManager', 'recruiters', 'status', 'isPublished', 'location', 'primaryRecruiterId', 'uiState'];
        const diffs: { field: string; old: any; new: any }[] = [];

        Object.keys(parsed).forEach(key => {
            if (skip.includes(key)) return;
            const newVal = parsed[key];
            if (key === 'salary') {
                if (Number(original.min_salary) !== Number(newVal?.min) || Number(original.max_salary) !== Number(newVal?.max)) {
                    diffs.push({ field: 'Salary Range', old: `\u20B9${(original.min_salary / 100000).toFixed(1)}L - \u20B9${(original.max_salary / 100000).toFixed(1)}L`, new: `\u20B9${(newVal.min / 100000).toFixed(1)}L - \u20B9${(newVal.max / 100000).toFixed(1)}L` });
                }
                return;
            }
            if (key === 'locations' || key === 'skills') {
                const oldArr = Array.isArray(original[key === 'locations' ? 'locations' : 'skills']) ? original[key === 'locations' ? 'locations' : 'skills'] : [];
                const newArr = Array.isArray(newVal) ? newVal : [];
                if (oldArr.sort().join(',') !== newArr.sort().join(',')) {
                    diffs.push({ field: key.charAt(0).toUpperCase() + key.slice(1), old: oldArr.join(', ') || 'None', new: newArr.join(', ') || 'None' });
                }
                return;
            }
            const dbField = fieldMap[key] || key;
            // Stored dates carry a time (2027-02-04T00:00:00); the form sends only the day
            const oldVal = dbField.endsWith('_date') ? String(original[dbField] || '').slice(0, 10) : original[dbField];
            if (String(oldVal || '').trim() !== String(newVal || '').trim() && String(newVal || '').trim() !== '') {
                diffs.push({ field: key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase()).trim(), old: oldVal || 'Not Set', new: newVal });
            }
        });

        diffs.push(...listExtraEdits(original, parsed));

        if (diffs.length === 0) return <p className="text-sm text-gray-500 italic mt-2">No substantive changes detected.</p>;
        return (
            <div className="mt-3 rounded-lg border border-gray-200 overflow-hidden">
                <div className="px-4 py-2 bg-gray-50 border-b border-gray-200">
                    <span className="text-xs font-semibold text-gray-600 uppercase tracking-wider">Requested Changes</span>
                </div>
                <ul className="divide-y divide-gray-100">
                    {diffs.map((d, i) => (
                        <li key={i} className="px-4 py-3 grid grid-cols-12 gap-3 items-center text-sm">
                            <div className="col-span-3 font-medium text-gray-700 capitalize">{d.field}</div>
                            <div className="col-span-9 flex items-center gap-3">
                                <div className="flex-1 bg-red-50 text-red-700 px-2 py-1.5 rounded border border-red-100 line-through truncate text-xs opacity-80">{String(d.old)}</div>
                                <span className="text-gray-400 text-xs flex-shrink-0">→</span>
                                <div className="flex-1 bg-green-50 text-green-700 px-2 py-1.5 rounded border border-green-100 font-medium truncate text-xs">{String(d.new)}</div>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        );
    };

    const statusBadge = (s: string) => {
        const map: Record<string, string> = {
            pending: 'bg-amber-100 text-amber-700',
            approved: 'bg-green-100 text-green-700',
            published: 'bg-green-100 text-green-700',
            rejected: 'bg-red-100 text-red-700',
        };
        const cls = map[s?.toLowerCase()] || 'bg-gray-100 text-gray-600';
        return <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${cls}`}>{s?.charAt(0).toUpperCase() + s?.slice(1)}</span>;
    };

    const displayData = getDisplayData();

    return (
        <div className="flex flex-col h-full bg-gray-50 overflow-hidden">
            {/* Header */}
            <div className="flex-shrink-0 bg-white border-b border-gray-200 pt-6 pb-0 z-10">
                <div className="max-w-5xl mx-auto px-6">
                    <div className="flex justify-between items-start mb-5">
                        <div>
                            <h1 className="text-[24px] font-semibold text-gray-900 mb-1">Approvals</h1>
                            <p className="text-[14px] text-[#6B7280]">
                                {isSubmitter ? 'Track the status of your submissions' : 'Review and manage approval requests'}
                            </p>
                        </div>
                        <DateFilterDropdown onDateRangeChange={(start, end) => setApprovalsDateRange({ start, end })} />
                    </div>

                    {/* Tabs + Filter */}
                    <div className="flex justify-between items-center">
                        <div className="flex gap-6">
                            {['pending', 'approved', 'declined'].map(tab => (
                                <button
                                    key={tab}
                                    onClick={() => setApprovalTab(tab)}
                                    className={`pb-3 px-1 text-sm font-medium border-b-2 transition-colors ${
                                        approvalTab === tab
                                            ? 'border-blue-600 text-blue-600'
                                            : 'border-transparent text-gray-500 hover:text-gray-700'
                                    }`}
                                >
                                    {tab.charAt(0).toUpperCase() + tab.slice(1)}
                                    {tab === 'pending' && pendingApprovals.length > 0 && (
                                        <span className="ml-2 px-1.5 py-0.5 bg-red-100 text-red-600 text-xs rounded-full font-semibold">
                                            {pendingApprovals.length}
                                        </span>
                                    )}
                                </button>
                            ))}
                        </div>

                        <div className="relative pb-3">
                            <button
                                onClick={() => setShowFilterDropdown(!showFilterDropdown)}
                                className="flex items-center gap-2 px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                            >
                                <Filter className="w-3.5 h-3.5" />
                                <span>{approvalFilter === 'all' ? 'All Types' : approvalFilter === 'edits' ? 'Job Edits' : approvalFilter === 'jobs' ? 'Job Approvals' : 'Candidates'}</span>
                                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showFilterDropdown ? 'rotate-180' : ''}`} />
                            </button>
                            {showFilterDropdown && (
                                <>
                                    <div className="fixed inset-0 z-10" onClick={() => setShowFilterDropdown(false)} />
                                    <div className="absolute right-0 mt-1 w-44 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-20">
                                        {getFilterOptions().map(f => (
                                            <button key={f.value} onClick={() => { setApprovalFilter(f.value); setShowFilterDropdown(false); }}
                                                className={`w-full text-left px-4 py-2 text-sm transition-colors ${approvalFilter === f.value ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-700 hover:bg-gray-50'}`}>
                                                {f.label}
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto py-6 px-6">
                <div className="max-w-5xl mx-auto space-y-4">
                    {displayData.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-dashed border-gray-200 text-center">
                            <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                                <Check className="w-6 h-6 text-gray-400" />
                            </div>
                            <p className="text-gray-900 font-medium">
                                {approvalTab === 'pending' ? 'No pending approvals' : approvalTab === 'approved' ? 'No approved items yet' : 'No declined items'}
                            </p>
                            <p className="text-gray-500 text-sm mt-1">
                                {isSubmitter ? 'Your submissions will appear here' : 'Nothing to review right now'}
                            </p>
                        </div>
                    ) : (
                        displayData.map((item, idx) => {
                            const isPending = approvalTab === 'pending';
                            const isEdit = item.approval_type === 'job_edit';
                            const isCandidate = item.approval_type === 'candidate_restriction';
                            // my-approvals returns 'job_posting'; treat it same as job
                            const isJobPosting = !isEdit && !isCandidate;
                            // Normalise title — my-approvals uses job_title, admin view uses title
                            const jobTitle = item.title || item.job_title || 'Untitled Job';
                            // Normalise submitter name
                            const submitterName = item.created_by_name || item.requested_by_name || 'You';
                            // Normalise status for display
                            const itemStatus = item.status === 'Published' ? 'approved' : (item.status || approvalTab);

                            // Color accent per type
                            const accentColor = isEdit ? 'bg-purple-500' : isCandidate ? 'bg-orange-500' : 'bg-blue-500';
                            const borderColor = isEdit ? 'border-purple-200' : isCandidate ? 'border-orange-200' : itemStatus === 'approved' || itemStatus === 'Published' ? 'border-green-200' : itemStatus === 'rejected' ? 'border-red-200' : 'border-gray-200';
                            const iconBg = isEdit ? 'bg-purple-50 text-purple-600' : isCandidate ? 'bg-orange-50 text-orange-600' : itemStatus === 'approved' || itemStatus === 'Published' ? 'bg-green-50 text-green-600' : 'bg-blue-50 text-blue-600';

                            return (
                                <div key={`${item.approval_type || 'job'}-${item.id}-${idx}`}
                                    className={`bg-white rounded-xl border ${borderColor} hover:shadow-md transition-all duration-300 hover:-translate-y-1 relative overflow-hidden`}>
                                    <div className={`absolute top-0 left-0 w-1 h-full ${accentColor} rounded-l-xl`} />

                                    <div className="p-6">
                                        {/* Card Header */}
                                        <div className="flex items-start justify-between gap-4 mb-4">
                                            <div className="flex items-center gap-3">
                                                <div className={`p-2 rounded-lg ${iconBg} flex-shrink-0`}>
                                                    {isEdit ? <Edit3 className="w-5 h-5" /> : isCandidate ? <User className="w-5 h-5" /> : <Briefcase className="w-5 h-5" />}
                                                </div>
                                                <div>
                                                    <h4 className="text-lg font-bold text-gray-900 leading-tight">
                                                        {isEdit ? `Job Edit Request` :
                                                         isCandidate ? `Restricted Candidate` :
                                                         jobTitle}
                                                    </h4>
                                                    <div className="flex items-center gap-2 mt-1">
                                                        {isEdit && (
                                                            <>
                                                                <span className="text-gray-600 text-sm font-medium">Job: {item.job_title || item.title}</span>
                                                                <span className="px-2 py-0.5 bg-purple-100 text-purple-700 text-xs font-medium rounded-full">Job Edit</span>
                                                            </>
                                                        )}
                                                        {isCandidate && <span className="px-2 py-0.5 bg-orange-100 text-orange-800 text-xs font-medium rounded-full">Restriction Request</span>}
                                                        {!isEdit && !isCandidate && statusBadge(itemStatus)}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="text-sm text-gray-500 text-right hidden sm:block">
                                                {isEdit ? (
                                                    <>
                                                        <div>Requested by <span className="font-medium text-gray-900">{item.requested_by_name || 'Unknown'}</span></div>
                                                        <div className="mt-0.5">{new Date(item.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</div>
                                                    </>
                                                ) : (
                                                    <>
                                                        <div>Submitted by <span className="font-medium text-gray-700">{submitterName}</span></div>
                                                        <div className="mt-0.5">{new Date(item.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {/* Job details row */}
                                        {isJobPosting && (
                                            <>
                                                <div className="mb-4">
                                                    <div className="flex flex-wrap gap-2">
                                                        {item.skills && item.skills.slice(0, 3).map((skill: string, i: number) => (
                                                            <span key={i} className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded text-xs">{skill}</span>
                                                        ))}
                                                        {item.skills && item.skills.length > 3 && (
                                                            <span className="px-2 py-0.5 bg-gray-50 text-gray-400 rounded text-xs">+{item.skills.length - 3} more</span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-y-3 gap-x-6 text-sm">
                                                    {item.job_type && (
                                                        <div className="flex items-center text-gray-600">
                                                            <Briefcase className="w-4 h-4 mr-2 text-gray-400" />
                                                            <span className="truncate">{item.job_type}</span>
                                                        </div>
                                                    )}
                                                    {item.salary_range && (
                                                        <div className="flex items-center text-gray-600">
                                                            <span className="truncate">{formatSalary(item.salary_range)}</span>
                                                        </div>
                                                    )}
                                                    {(item.locations || item.location) && (
                                                        <div className="flex items-center text-gray-600">
                                                            <MapPin className="w-4 h-4 mr-2 text-gray-400" />
                                                            <span className="truncate">{Array.isArray(item.locations) ? item.locations.join(', ') : (item.locations || item.location)}</span>
                                                        </div>
                                                    )}
                                                    {item.job_domain && (
                                                        <div className="flex items-center text-gray-600">
                                                            <Building className="w-4 h-4 mr-2 text-gray-400" />
                                                            <span className="truncate">{item.job_domain}</span>
                                                        </div>
                                                    )}
                                                    {item.account_name && (
                                                        <div className="flex items-center text-gray-600">
                                                            <Building className="w-4 h-4 mr-2 text-gray-400" />
                                                            <span className="truncate">Account: {item.account_name}</span>
                                                        </div>
                                                    )}
                                                    {!isSubmitter && (
                                                        <div className="flex items-center text-gray-600">
                                                            <User className="w-4 h-4 mr-2 text-gray-400" />
                                                            <span className="truncate">Posted by {item.created_by_name || 'Unknown'}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            </>
                                        )}

                                        {/* Candidate restriction details */}
                                        {isCandidate && (
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                                                <div className="space-y-3">
                                                    <div className="flex items-center text-sm text-gray-600">
                                                        <User className="w-4 h-4 mr-2 text-gray-400" />
                                                        <span className="font-medium mr-2">Candidate:</span>
                                                        <span className="text-gray-900">{item.candidate_name}</span>
                                                    </div>
                                                    <div className="flex items-center text-sm text-gray-600">
                                                        <User className="w-4 h-4 mr-2 text-gray-400" />
                                                        <span className="font-medium mr-2">Requested By:</span>
                                                        <span className="text-gray-900">{item.requested_by_name}</span>
                                                    </div>
                                                </div>
                                                <div className="space-y-3">
                                                    {item.restriction_reason && (
                                                        <div className="flex items-start text-sm text-gray-600">
                                                            <AlertCircle className="w-4 h-4 mr-2 text-gray-400 mt-0.5" />
                                                            <span className="font-medium mr-2 whitespace-nowrap">Reason:</span>
                                                            <span className="text-gray-900 italic">"{item.restriction_reason}"</span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        {/* Edit diff */}
                                        {isEdit && renderEditDiff(item.original_job || item.original_values_json, item.changes_json)}

                                        {/* Rejection reason */}
                                        {item.rejection_reason && (
                                            <div className="mt-3 p-2.5 bg-red-50 border border-red-100 rounded-lg">
                                                <p className="text-sm text-red-800"><span className="font-medium">Rejection reason:</span> {item.rejection_reason}</p>
                                            </div>
                                        )}

                                        {/* Approved by info */}
                                        {(approvalTab === 'approved' || itemStatus === 'approved' || itemStatus === 'Published') && item.approved_by_name && (
                                            <div className="mt-3 flex items-center gap-1.5 text-xs text-gray-500">
                                                <Check className="w-3.5 h-3.5 text-green-500" />
                                                Approved by <span className="font-medium text-gray-700">{item.approved_by_name}</span>
                                                {item.approved_at && <> on {new Date(item.approved_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</>}
                                            </div>
                                        )}

                                        {/* Action buttons — only for pending + canApprove */}
                                        {isPending && canApprove && (
                                            <div className="mt-6 flex flex-wrap gap-3 justify-end border-t border-gray-100 pt-4">
                                                <button
                                                    onClick={() => handleApprove(item.id, item.approval_type || 'job')}
                                                    className="flex-1 sm:flex-none flex items-center justify-center px-6 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition-colors shadow-sm"
                                                >
                                                    <Check className="w-4 h-4 mr-1.5" /> {isEdit ? 'Approve Changes' : 'Approve'}
                                                </button>
                                                <button
                                                    onClick={() => handleReject(item)}
                                                    className="flex-1 sm:flex-none flex items-center justify-center px-6 py-2 bg-white text-red-600 text-sm font-medium rounded-lg border border-red-200 hover:bg-red-50 transition-colors"
                                                >
                                                    <X className="w-4 h-4 mr-1.5" /> Reject
                                                </button>
                                                {!isCandidate && (
                                                    <button
                                                        onClick={() => navigate(isEdit
                                                            ? `/admin-dashboard/jobs/job-dashboard/${item.job_id}/settings`
                                                            : `/admin-dashboard/jobs/job-dashboard/${item.id}/settings`)}
                                                        className="flex-1 sm:flex-none flex items-center justify-center px-4 py-2 text-gray-600 text-sm font-medium hover:text-blue-600 transition-colors"
                                                    >
                                                        <Eye className="w-4 h-4 mr-1.5" /> View
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            {/* Reject Modal */}
            {showRejectModal && itemToReject && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                                <X className="w-5 h-5 text-red-600" />
                            </div>
                            <div>
                                <h3 className="text-lg font-semibold text-gray-900">Reject Request</h3>
                                <p className="text-sm text-gray-500">
                                    {itemToReject.approval_type === 'job_edit' ? `Edit request for "${itemToReject.job_title || itemToReject.title}"` :
                                     itemToReject.approval_type === 'candidate_restriction' ? `Restriction for ${itemToReject.candidate_name}` :
                                     `Job: "${itemToReject.title}"`}
                                </p>
                            </div>
                        </div>
                        <div className="mb-5">
                            <label className="block text-sm font-medium text-gray-700 mb-1.5">
                                Reason for rejection <span className="text-red-500">*</span>
                            </label>
                            <textarea
                                value={rejectionReason}
                                onChange={e => setRejectionReason(e.target.value)}
                                placeholder="Provide a clear reason..."
                                className="w-full h-24 p-3 border border-gray-300 rounded-lg text-sm resize-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                                autoFocus
                            />
                        </div>
                        <div className="flex justify-end gap-3">
                            <button
                                onClick={() => { setShowRejectModal(false); setItemToReject(null); setRejectionReason(''); }}
                                disabled={submittingRejection}
                                className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleRejectSubmit}
                                disabled={!rejectionReason.trim() || submittingRejection}
                                className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {submittingRejection ? 'Rejecting...' : 'Confirm Reject'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminApprovals;
