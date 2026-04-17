import React, { useState, useEffect, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import axios from 'axios';
import { Mail, RefreshCw, Clock, CheckCircle, XCircle, Send, User, Phone, Briefcase, ChevronDown } from 'lucide-react';

interface AdminDashboardContextType { jobs: any[]; }
interface InviteLog {
  email_log_id: string;
  recipient_email: string;
  subject: string;
  delivery_status: string;
  sent_at: string;
  sender_email: string;
  candidate_name: string | null;
  sender_name: string | null;
  job_title: string | null;
}
interface AdminSendInviteProps { jobsProp?: any[]; }

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';
const getToken = () =>
  sessionStorage.getItem('fluidjobs_token') ||
  localStorage.getItem('superadmin_token') ||
  localStorage.getItem('admin_token') ||
  localStorage.getItem('token') || '';

const AdminSendInvite: React.FC<AdminSendInviteProps> = ({ jobsProp }) => {
  let outletJobs: any[] = [];
  try { const ctx = useOutletContext<AdminDashboardContextType>(); outletJobs = ctx?.jobs || []; } catch (_) {}
  const jobs = jobsProp ?? outletJobs;

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [jobId, setJobId] = useState('');
  const [sending, setSending] = useState(false);
  const [jobOpen, setJobOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [logs, setLogs] = useState<InviteLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const showToast = (msg: string, ok: boolean) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const res = await axios.get<{ success: boolean; logs: InviteLog[] }>(
        `${API_BASE}/api/candidates/invite-logs`,
        { headers: { Authorization: `Bearer ${getToken()}` } }
      );
      setLogs(res.data.logs || []);
    } catch (_) {}
    setLogsLoading(false);
  }, []);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  const handleSend = async () => {
    if (!email || !name || !jobId) { showToast('Please fill in all required fields', false); return; }
    setSending(true);
    try {
      await axios.post(`${API_BASE}/api/candidates/send-invite`,
        { email, name, jobId },
        { headers: { Authorization: `Bearer ${getToken()}` } }
      );
      showToast(`Invitation sent to ${name}!`, true);
      setEmail(''); setName(''); setPhone(''); setJobId('');
      setTimeout(fetchLogs, 1200);
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to send invitation', false);
    }
    setSending(false);
  };

  const selectedJob = jobs.find(j => j.job_id?.toString() === jobId);

  const statusBadge = (s: string) => {
    if (s === 'sent' || s === 'delivered')
      return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"><CheckCircle size={11} />Sent</span>;
    if (s === 'failed')
      return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-600 border border-red-200"><XCircle size={11} />Failed</span>;
    return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200"><Clock size={11} />Pending</span>;
  };

  const initials = (n: string) => n.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

  return (
    <div className="flex flex-col flex-1 overflow-hidden bg-gray-50">
      {/* Header */}
      <div className="flex-shrink-0 bg-white px-8 py-5 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center">
            <Mail className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Send Invitation</h1>
            <p className="text-sm text-gray-500">Invite candidates to apply for open positions</p>
          </div>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className={`fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg text-sm font-medium border animate-slide-in
          ${toast.ok ? 'bg-white border-emerald-200 text-emerald-800' : 'bg-white border-red-200 text-red-700'}`}>
          {toast.ok ? <CheckCircle size={16} className="text-emerald-500" /> : <XCircle size={16} className="text-red-500" />}
          {toast.msg}
        </div>
      )}

      <div className="flex-1 overflow-auto">
        <div className="max-w-7xl mx-auto px-6 py-6">
          {/* Two-column layout */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

            {/* LEFT — Invite Form (2 cols) */}
            <div className="lg:col-span-2">
              <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-blue-50 to-indigo-50">
                  <h2 className="text-sm font-semibold text-blue-900">New Invitation</h2>
                  <p className="text-xs text-blue-600 mt-0.5">Fill in the details below</p>
                </div>
                <div className="p-6 space-y-4">
                  {/* Email */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1.5">Email Address *</label>
                    <div className="relative">
                      <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="email" value={email} onChange={e => setEmail(e.target.value)}
                        placeholder="candidate@email.com"
                        className="w-full pl-9 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-gray-50 focus:bg-white transition"
                      />
                    </div>
                  </div>

                  {/* Name */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1.5">Full Name *</label>
                    <div className="relative">
                      <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="text" value={name} onChange={e => setName(e.target.value)}
                        placeholder="Candidate full name"
                        className="w-full pl-9 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-gray-50 focus:bg-white transition"
                      />
                    </div>
                  </div>

                  {/* Phone */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1.5">Phone <span className="text-gray-400 font-normal normal-case">(optional)</span></label>
                    <div className="relative">
                      <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="tel" value={phone} onChange={e => setPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full pl-9 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-gray-50 focus:bg-white transition"
                      />
                    </div>
                  </div>

                  {/* Job */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1.5">Job Opening *</label>
                    <div className="relative">
                      <Briefcase size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                      <button
                        type="button" onClick={() => setJobOpen(v => !v)}
                        className="w-full pl-9 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50 hover:bg-white text-left flex items-center justify-between focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                      >
                        <span className={selectedJob ? 'text-gray-900' : 'text-gray-400'}>
                          {selectedJob ? selectedJob.job_title : 'Select a position'}
                        </span>
                        <ChevronDown size={15} className={`text-gray-400 transition-transform ${jobOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {jobOpen && (
                        <div className="absolute top-full mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-xl z-50 max-h-52 overflow-y-auto">
                          {jobs.length === 0
                            ? <div className="px-4 py-3 text-sm text-gray-400 text-center">No active jobs</div>
                            : jobs.map(j => (
                              <button key={j.job_id} type="button"
                                onClick={() => { setJobId(j.job_id.toString()); setJobOpen(false); }}
                                className={`w-full text-left px-4 py-2.5 text-sm hover:bg-blue-50 transition ${jobId === j.job_id?.toString() ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-800'}`}
                              >
                                <div className="font-medium">{j.job_title}</div>
                                {j.department && <div className="text-xs text-gray-400">{j.department}</div>}
                              </button>
                            ))
                          }
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Send Button */}
                  <button
                    onClick={handleSend}
                    disabled={sending || !email || !name || !jobId}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-blue-600 text-white rounded-xl font-semibold text-sm hover:bg-blue-700 active:scale-[0.98] transition disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                  >
                    {sending
                      ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /><span>Sending...</span></>
                      : <><Send size={15} /><span>Send Invitation</span></>
                    }
                  </button>
                </div>
              </div>

              {/* Stats strip */}
              <div className="mt-4 grid grid-cols-3 gap-3">
                {[
                  { label: 'Total Sent', val: logs.length, color: 'text-blue-600' },
                  { label: 'Delivered', val: logs.filter(l => l.delivery_status === 'sent' || l.delivery_status === 'delivered').length, color: 'text-emerald-600' },
                  { label: 'Pending', val: logs.filter(l => l.delivery_status === 'pending').length, color: 'text-amber-600' },
                ].map(s => (
                  <div key={s.label} className="bg-white rounded-xl border border-gray-200 p-3 text-center shadow-sm">
                    <div className={`text-2xl font-bold ${s.color}`}>{s.val}</div>
                    <div className="text-xs text-gray-500 mt-0.5">{s.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* RIGHT — Invitation History (3 cols) */}
            <div className="lg:col-span-3">
              <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden h-full flex flex-col">
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                  <div>
                    <h2 className="text-sm font-semibold text-gray-900">Invitation History</h2>
                    <p className="text-xs text-gray-400 mt-0.5">{logs.length} invitation{logs.length !== 1 ? 's' : ''} sent</p>
                  </div>
                  <button onClick={fetchLogs} disabled={logsLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 transition">
                    <RefreshCw size={12} className={logsLoading ? 'animate-spin' : ''} />
                    Refresh
                  </button>
                </div>

                <div className="flex-1 overflow-auto">
                  {logsLoading ? (
                    <div className="flex items-center justify-center h-40 text-gray-400 text-sm">Loading...</div>
                  ) : logs.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-40 text-gray-400">
                      <Mail size={32} className="mb-2 opacity-30" />
                      <p className="text-sm">No invitations sent yet</p>
                    </div>
                  ) : (
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-gray-50 border-b border-gray-100">
                        <tr>
                          <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Candidate</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Job Role</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Sent By</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Date</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {logs.map(log => (
                          <tr key={log.email_log_id} className="hover:bg-gray-50 transition">
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-xs font-bold text-blue-700 flex-shrink-0">
                                  {log.candidate_name ? initials(log.candidate_name) : '?'}
                                </div>
                                <div>
                                  <div className="font-medium text-gray-900 text-sm">
                                    {log.candidate_name || <span className="text-gray-400 italic font-normal">Unknown</span>}
                                  </div>
                                  <div className="text-xs text-gray-400">{log.recipient_email}</div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              {log.job_title
                                ? <span className="inline-block px-2.5 py-1 bg-blue-50 text-blue-700 rounded-lg text-xs font-medium">{log.job_title}</span>
                                : <span className="text-gray-300">—</span>}
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-600">
                              {log.sender_name || <span className="text-gray-300">—</span>}
                            </td>
                            <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                              {new Date(log.sent_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                            </td>
                            <td className="px-4 py-3">{statusBadge(log.delivery_status)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminSendInvite;
