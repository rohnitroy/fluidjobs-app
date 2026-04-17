import React, { useState, useEffect, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import axios from 'axios';
import { Mail, Check, X, RefreshCw, Clock, CheckCircle, XCircle } from 'lucide-react';
import SuccessModal from '../../../components/SuccessModal';
import ErrorModal from '../../../components/ErrorModal';

interface AdminDashboardContextType {
    jobs: any[];
}

interface InviteLog {
    email_log_id: string;
    recipient_email: string;
    subject: string;
    delivery_status: string;
    sent_at: string;
    sender_email: string;
    candidate_name: string | null;
    candidate_id: string | null;
    sender_name: string | null;
    job_title: string | null;
}

interface AdminSendInviteProps {
    /** Pass jobs directly when used outside of a route outlet (e.g. SuperAdmin inline view) */
    jobsProp?: any[];
}

const AdminSendInvite: React.FC<AdminSendInviteProps> = ({ jobsProp }) => {
    // Support both outlet context (Admin/Recruiter routes) and direct prop (SuperAdmin inline)
    let outletJobs: any[] = [];
    try {
        const ctx = useOutletContext<AdminDashboardContextType>();
        outletJobs = ctx?.jobs || [];
    } catch (_) { /* not in outlet context */ }
    const jobs = jobsProp ?? outletJobs;

    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteName, setInviteName] = useState('');
    const [invitePhone, setInvitePhone] = useState('');
    const [selectedJobId, setSelectedJobId] = useState('');
    const [sendingInvite, setSendingInvite] = useState(false);
    const [showJobDropdown, setShowJobDropdown] = useState(false);

    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [successMessage, setSuccessMessage] = useState({ title: '', message: '' });
    const [showErrorModal, setShowErrorModal] = useState(false);
    const [errorMessage, setErrorMessage] = useState({ title: '', message: '' });

    const [inviteLogs, setInviteLogs] = useState<InviteLog[]>([]);
    const [logsLoading, setLogsLoading] = useState(false);

    const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';
    const getToken = () =>
        sessionStorage.getItem('fluidjobs_token') ||
        localStorage.getItem('superadmin_token') ||
        localStorage.getItem('admin_token') ||
        localStorage.getItem('token') || '';

    const fetchInviteLogs = useCallback(async () => {
        setLogsLoading(true);
        try {
            const res = await axios.get<{ success: boolean; logs: InviteLog[] }>(
                `${API_BASE}/api/candidates/invite-logs`,
                { headers: { Authorization: `Bearer ${getToken()}` } }
            );
            setInviteLogs(res.data.logs || []);
        } catch (e) {
            // non-fatal
        } finally {
            setLogsLoading(false);
        }
    }, [API_BASE]);

    useEffect(() => { fetchInviteLogs(); }, [fetchInviteLogs]);

    const handleSendInvite = async () => {
        if (!inviteEmail || !inviteName || !selectedJobId) {
            setErrorMessage({ title: 'Validation Error', message: 'Please fill in all required fields' });
            setShowErrorModal(true);
            return;
        }

        try {
            setSendingInvite(true);
            await axios.post(`${API_BASE}/api/candidates/send-invite`, {
                email: inviteEmail,
                name: inviteName,
                jobId: selectedJobId
            }, { headers: { Authorization: `Bearer ${getToken()}` } });

            setSuccessMessage({
                title: 'Invitation Sent',
                message: `Job invitation sent to ${inviteEmail}! They will receive a direct link to the job opening.`
            });
            setShowSuccessModal(true);
            setInviteEmail('');
            setInviteName('');
            setInvitePhone('');
            setSelectedJobId('');
            // Refresh logs after sending
            setTimeout(fetchInviteLogs, 1500);
        } catch (error: any) {
            setErrorMessage({ title: 'Error', message: error.response?.data?.error || 'Failed to send invitation' });
            setShowErrorModal(true);
        } finally {
            setSendingInvite(false);
        }
    };

    const statusBadge = (status: string) => {
        if (status === 'sent' || status === 'delivered') {
            return <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-medium"><CheckCircle size={11} />Sent</span>;
        }
        if (status === 'failed') {
            return <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs font-medium"><XCircle size={11} />Failed</span>;
        }
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full text-xs font-medium"><Clock size={11} />Pending</span>;
    };

    return (
        <div className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-shrink-0 bg-white px-8 py-6 border-b border-gray-200 shadow-sm">
                <h1 className="text-3xl font-semibold text-gray-900">Send Invitation</h1>
                <p className="text-gray-600">Invite candidates to apply for job openings</p>
            </div>
            <div className="flex-1 overflow-auto px-8 py-6 space-y-8">
                {/* Send Invite Form */}
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <div className="max-w-md mx-auto">
                        <div className="flex items-center space-x-3 mb-4">
                            <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                                <Mail className="w-5 h-5 text-blue-600" />
                            </div>
                            <h2 className="text-xl font-bold text-gray-900">Send Invitation</h2>
                        </div>

                        <div className="border border-gray-200 rounded-lg p-4 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Email Address *</label>
                                <input
                                    type="email"
                                    value={inviteEmail}
                                    onChange={(e) => setInviteEmail(e.target.value)}
                                    placeholder="Enter email address"
                                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Name *</label>
                                <input
                                    type="text"
                                    value={inviteName}
                                    onChange={(e) => setInviteName(e.target.value)}
                                    placeholder="Enter candidate name"
                                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Phone Number</label>
                                <input
                                    type="tel"
                                    value={invitePhone}
                                    onChange={(e) => setInvitePhone(e.target.value)}
                                    placeholder="Enter phone number"
                                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Job Opening *</label>
                                <div className="relative">
                                    <button
                                        type="button"
                                        onClick={() => setShowJobDropdown(!showJobDropdown)}
                                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white text-gray-900 flex items-center justify-between transition"
                                    >
                                        <span>{selectedJobId ? jobs.find(job => job.job_id.toString() === selectedJobId)?.job_title || 'Select a job opening' : 'Select a job opening'}</span>
                                        <svg className={`w-5 h-5 transition-transform ${showJobDropdown ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                        </svg>
                                    </button>
                                    {showJobDropdown && (
                                        <div className="absolute bottom-full mb-1 w-full bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto z-50">
                                            <div className="p-2">
                                                {jobs.map(job => (
                                                    <div
                                                        key={job.job_id}
                                                        onClick={() => { setSelectedJobId(job.job_id.toString()); setShowJobDropdown(false); }}
                                                        className="px-3 py-2 hover:bg-blue-50 cursor-pointer text-sm rounded-lg text-gray-900 mb-1 transition-colors"
                                                    >
                                                        <div className="font-medium">{job.job_title}</div>
                                                        <div className="text-xs text-gray-500">{job.department} • {job.location}</div>
                                                    </div>
                                                ))}
                                                {jobs.length === 0 && (
                                                    <div className="px-3 py-2 text-sm text-gray-500 text-center">No active jobs found</div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <button
                                onClick={handleSendInvite}
                                disabled={sendingInvite || !inviteEmail || !inviteName || !selectedJobId}
                                className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                            >
                                {sendingInvite ? (
                                    <><div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" /><span>Sending...</span></>
                                ) : (
                                    <><Mail size={20} /><span>Send Invitation</span></>
                                )}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Invitation Tracking Table */}
                <div className="bg-white rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                        <div>
                            <h2 className="text-lg font-semibold text-gray-900">Invitation History</h2>
                            <p className="text-sm text-gray-500">Track all sent candidate invitations</p>
                        </div>
                        <button
                            onClick={fetchInviteLogs}
                            disabled={logsLoading}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 transition"
                        >
                            <RefreshCw size={14} className={logsLoading ? 'animate-spin' : ''} />
                            Refresh
                        </button>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 border-b border-gray-100">
                                <tr>
                                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wide">Candidate</th>
                                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wide">Email</th>
                                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wide">Job Role</th>
                                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wide">Sent By</th>
                                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wide">Date & Time</th>
                                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wide">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {logsLoading ? (
                                    <tr><td colSpan={6} className="text-center py-8 text-gray-400">Loading...</td></tr>
                                ) : inviteLogs.length === 0 ? (
                                    <tr><td colSpan={6} className="text-center py-8 text-gray-400">No invitations sent yet</td></tr>
                                ) : (
                                    inviteLogs.map(log => (
                                        <tr key={log.email_log_id} className="hover:bg-gray-50 transition">
                                            <td className="px-4 py-3 font-medium text-gray-900">
                                                {log.candidate_name || <span className="text-gray-400 italic">Unknown</span>}
                                            </td>
                                            <td className="px-4 py-3 text-gray-600">{log.recipient_email}</td>
                                            <td className="px-4 py-3 text-gray-600">
                                                {log.job_title || <span className="text-gray-400">—</span>}
                                            </td>
                                            <td className="px-4 py-3 text-gray-600">
                                                {log.sender_name || log.sender_email || <span className="text-gray-400">—</span>}
                                            </td>
                                            <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                                                {new Date(log.sent_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                            </td>
                                            <td className="px-4 py-3">{statusBadge(log.delivery_status)}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {showSuccessModal && (
                <SuccessModal isOpen={showSuccessModal} title={successMessage.title} message={successMessage.message} onClose={() => setShowSuccessModal(false)} />
            )}
            {showErrorModal && (
                <ErrorModal isOpen={showErrorModal} title={errorMessage.title} message={errorMessage.message} onClose={() => setShowErrorModal(false)} />
            )}
        </div>
    );
};

export default AdminSendInvite;
