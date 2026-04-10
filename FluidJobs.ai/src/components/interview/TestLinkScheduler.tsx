import React, { useState, useRef, useEffect } from 'react';
import { X, Link, FileText, Clock, Send, AlertCircle, Check, ChevronDown, Search } from 'lucide-react';
import { useNotification } from '../../contexts/NotificationContext';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

const PREDEFINED_ASSESSMENTS = [
  { name: 'Compulsory Screening',        link: 'https://tests.mettl.com/authenticateKey/5zzhsjd8n4' },
  { name: 'HR Screening',                link: 'https://tests.mettl.com/authenticateKey/61jjlcuq68' },
  { name: 'HR Manager',                  link: 'https://tests.mettl.com/authenticateKey/79pxim4kqo' },
  { name: 'Accounting',                  link: 'https://tests.mettl.com/authenticateKey/5isjidd534' },
  { name: 'QA Manual',                   link: 'https://tests.mettl.com/authenticateKey/8dte2nm7sw' },
  { name: 'QA Automation with Selenium', link: 'https://tests.mettl.com/authenticateKey/7y08x8awow' },
  { name: 'Python Developer',            link: 'https://tests.mettl.com/authenticateKey/8tkxtgsc1s' },
  { name: 'Java Backend',                link: 'https://tests.mettl.com/authenticateKey/5jxyf04xs0' },
  { name: 'Frontend Developer',          link: 'https://tests.mettl.com/authenticateKey/2j912scyyo' },
  { name: 'Leadership Assessment',       link: 'https://tests.mettl.com/authenticateKey/4e69samolc' },
];

interface TestLinkSchedulerProps {
  isOpen: boolean;
  onClose: () => void;
  candidate: { id: string; name: string; email: string; phone?: string };
  jobTitle: string;
  jobId: string;
  onSendSuccess?: () => void;
}

const TestLinkScheduler: React.FC<TestLinkSchedulerProps> = ({
  isOpen, onClose, candidate, jobTitle, jobId, onSendSuccess,
}) => {
  const { addNotification } = useNotification();
  const [formData, setFormData] = useState({ testName: '', testLink: '', instructions: '', deadline: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setPickerOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const filteredAssessments = PREDEFINED_ASSESSMENTS.filter(a =>
    a.name.toLowerCase().includes(pickerSearch.toLowerCase())
  );

  const selectAssessment = (a: { name: string; link: string }) => {
    setFormData(prev => ({ ...prev, testName: a.name, testLink: a.link }));
    setPickerOpen(false);
    setPickerSearch('');
    if (error) setError(null);
  };

  if (!isOpen) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (error) setError(null);
  };

  const handleSend = async () => {
    if (!formData.testLink.trim()) { setError('Please enter the assessment link.'); return; }
    try { new URL(formData.testLink.trim()); } catch { setError('Please enter a valid URL (e.g. https://...)'); return; }
    setLoading(true);
    setError(null);
    try {
      const token =
        sessionStorage.getItem('fluidjobs_token') ||
        localStorage.getItem('superadmin_token') ||
        localStorage.getItem('token');
      const res = await fetch(`${BACKEND_URL}/api/interviews/send-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          candidateId: candidate.id,
          candidateName: candidate.name,
          candidateEmail: candidate.email,
          jobTitle,
          jobId,
          testLink: formData.testLink.trim(),
          testName: formData.testName.trim() || 'Online Assessment',
          instructions: formData.instructions.trim(),
          deadline: formData.deadline
            ? new Date(`${formData.deadline}T23:59:59`).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
            : undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccess(true);
        addNotification(`Assessment link sent to ${candidate.email}`, 'success');
        setTimeout(() => { onSendSuccess?.(); onClose(); }, 2000);
      } else {
        setError(data.error || 'Failed to send assessment email.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // ─── Shared input class ───────────────────────────────────────────────────
  const inputCls = 'w-full px-3.5 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-violet-400 focus:border-violet-400 outline-none transition-all bg-white';

  return (
    <div className="w-full h-full flex flex-col bg-gray-50">

      {/* Header */}
      <div className="flex-shrink-0 bg-white border-b border-gray-200 px-8 py-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-violet-100 flex items-center justify-center">
            <FileText className="w-5 h-5 text-violet-600" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900 leading-tight">Send Assessment</h2>
            <p className="text-xs text-gray-400 mt-0.5">{candidate.name} &middot; {candidate.email}</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Success */}
      {success ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center px-8">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
            <Check className="w-8 h-8 text-green-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 mb-1">Assessment Sent!</h3>
            <p className="text-sm text-gray-500">
              Email delivered to <span className="font-medium text-gray-700">{candidate.email}</span> via your connected Google account.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Scrollable body */}
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-2xl mx-auto px-8 py-8 space-y-5">

              {/* Candidate card */}
              <div className="bg-white rounded-xl border border-gray-200 px-5 py-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-violet-600 text-white flex items-center justify-center font-semibold text-sm flex-shrink-0">
                  {candidate.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-900 truncate">{candidate.name}</p>
                  <p className="text-xs text-gray-400 truncate mt-0.5">{candidate.email}</p>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 bg-violet-50 text-violet-600 rounded-full border border-violet-100 flex-shrink-0">
                  Assessment Stage
                </span>
              </div>

              {/* Section 1 — Template */}
              <div className="bg-white rounded-xl border border-gray-200 px-5 py-5">
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-3">Assessment Template</p>
                <div ref={pickerRef} className="relative">
                  <button
                    type="button"
                    onClick={() => { setPickerOpen(v => !v); setPickerSearch(''); }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 border border-gray-300 rounded-lg text-sm bg-white hover:border-violet-400 focus:ring-2 focus:ring-violet-400 focus:border-violet-400 outline-none transition-all"
                  >
                    <span className={formData.testName ? 'text-gray-900 font-medium' : 'text-gray-400'}>
                      {formData.testName || 'Select assessment template'}
                    </span>
                    <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform flex-shrink-0 ${pickerOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {pickerOpen && (
                    <div className="absolute z-30 top-full mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden">
                      <div className="p-2.5 border-b border-gray-100">
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                          <input
                            autoFocus
                            type="text"
                            value={pickerSearch}
                            onChange={e => setPickerSearch(e.target.value)}
                            placeholder="Search assessments..."
                            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-violet-400 focus:border-violet-400 outline-none"
                          />
                        </div>
                      </div>
                      <div className="max-h-52 overflow-y-auto">
                        {filteredAssessments.length === 0 ? (
                          <p className="text-xs text-gray-400 text-center py-5">No assessments found</p>
                        ) : filteredAssessments.map(a => (
                          <button
                            key={a.name}
                            type="button"
                            onClick={() => selectAssessment(a)}
                            className={`w-full text-left px-4 py-3 text-sm flex items-center justify-between transition-colors ${
                              formData.testName === a.name
                                ? 'bg-violet-50 text-violet-700 font-medium'
                                : 'text-gray-700 hover:bg-gray-50'
                            }`}
                          >
                            <span>{a.name}</span>
                            {formData.testName === a.name && <Check className="w-3.5 h-3.5 text-violet-600 flex-shrink-0" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 2 — Name + Deadline */}
              <div className="bg-white rounded-xl border border-gray-200 px-5 py-5">
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-4">Details</p>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1.5">Assessment Name</label>
                    <input
                      type="text"
                      name="testName"
                      value={formData.testName}
                      onChange={handleChange}
                      placeholder="e.g. React Technical Test"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1.5 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-gray-400" />
                      Deadline Date <span className="text-gray-400 font-normal">(optional)</span>
                    </label>
                    <input
                      type="date"
                      name="deadline"
                      value={formData.deadline}
                      onChange={handleChange}
                      min={new Date().toISOString().slice(0, 10)}
                      className={inputCls + ' cursor-pointer'}
                      style={{ colorScheme: 'light' }}
                    />
                    {formData.deadline && (
                      <p className="text-[11px] text-gray-400 mt-1.5">
                        Due {new Date(`${formData.deadline}T23:59:59`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} &middot; 11:59 PM
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Section 3 — Link */}
              <div className="bg-white rounded-xl border border-gray-200 px-5 py-5">
                <label className="block text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-3">
                  Assessment Link <span className="text-red-400 normal-case font-normal">*</span>
                </label>
                <div className="relative">
                  <Link className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="url"
                    name="testLink"
                    value={formData.testLink}
                    onChange={handleChange}
                    placeholder="https://tests.mettl.com/authenticateKey/..."
                    className={inputCls + ' pl-10'}
                  />
                </div>
              </div>

              {/* Section 4 — Instructions */}
              <div className="bg-white rounded-xl border border-gray-200 px-5 py-5">
                <label className="block text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-3">
                  Instructions <span className="text-gray-400 normal-case font-normal">(optional)</span>
                </label>
                <textarea
                  name="instructions"
                  value={formData.instructions}
                  onChange={handleChange}
                  rows={4}
                  placeholder="Any specific instructions for the candidate — time limit, tools allowed, etc."
                  className={inputCls + ' resize-none'}
                />
              </div>

              {/* Error */}
              {error && (
                <div className="flex items-start gap-2.5 px-4 py-3 bg-red-50 border border-red-200 rounded-xl">
                  <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}

              {/* Sender note */}
              <p className="text-xs text-gray-400 flex items-center gap-1.5 pb-2">
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Sent from your connected Google account
              </p>
            </div>
          </div>

          {/* Footer */}
          <div className="flex-shrink-0 bg-white border-t border-gray-200 px-8 py-4 flex items-center justify-between">
            <button
              onClick={onClose}
              className="px-5 py-2.5 text-sm font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSend}
              disabled={loading || !formData.testLink.trim()}
              className="px-6 py-2.5 bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {loading
                ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                : <Send className="w-4 h-4" />}
              {loading ? 'Sending...' : 'Send Assessment'}
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default TestLinkScheduler;
