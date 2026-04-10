import React, { useState, useRef, useEffect } from 'react';
import { X, Link, FileText, Clock, Send, AlertCircle, Check, ChevronDown, Search } from 'lucide-react';
import { useNotification } from '../../contexts/NotificationContext';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

// Predefined Mettl assessments
const PREDEFINED_ASSESSMENTS = [
  { name: 'Compulsory Screening',          link: 'https://tests.mettl.com/authenticateKey/5zzhsjd8n4' },
  { name: 'HR Screening',                  link: 'https://tests.mettl.com/authenticateKey/61jjlcuq68' },
  { name: 'HR Manager',                    link: 'https://tests.mettl.com/authenticateKey/79pxim4kqo' },
  { name: 'Accounting',                    link: 'https://tests.mettl.com/authenticateKey/5isjidd534' },
  { name: 'QA Manual',                     link: 'https://tests.mettl.com/authenticateKey/8dte2nm7sw' },
  { name: 'QA Automation with Selenium',   link: 'https://tests.mettl.com/authenticateKey/7y08x8awow' },
  { name: 'Python Developer',              link: 'https://tests.mettl.com/authenticateKey/8tkxtgsc1s' },
  { name: 'Java Backend',                  link: 'https://tests.mettl.com/authenticateKey/5jxyf04xs0' },
  { name: 'Frontend Developer',            link: 'https://tests.mettl.com/authenticateKey/2j912scyyo' },
  { name: 'Leadership Assessment',         link: 'https://tests.mettl.com/authenticateKey/4e69samolc' },
];

interface TestLinkSchedulerProps {
  isOpen: boolean;
  onClose: () => void;
  candidate: {
    id: string;
    name: string;
    email: string;
    phone?: string;
  };
  jobTitle: string;
  jobId: string;
  onSendSuccess?: () => void;
}

const TestLinkScheduler: React.FC<TestLinkSchedulerProps> = ({
  isOpen,
  onClose,
  candidate,
  jobTitle,
  jobId,
  onSendSuccess
}) => {
  const { addNotification } = useNotification();
  const [formData, setFormData] = useState({
    testName: '',
    testLink: '',
    instructions: '',
    deadline: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Assessment picker state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const pickerRef = useRef<HTMLDivElement>(null);

  // Close picker on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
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
    if (!formData.testLink.trim()) {
      setError('Please enter the assessment link.');
      return;
    }
    try {
      new URL(formData.testLink.trim());
    } catch {
      setError('Please enter a valid URL (e.g. https://...)');
      return;
    }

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
          // Set deadline to EOD 23:59:59 of selected date
          deadline: formData.deadline
            ? new Date(`${formData.deadline}T23:59:59`).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
            : undefined
        })
      });

      const data = await res.json();

      if (data.success) {
        setSuccess(true);
        addNotification(`Assessment link sent to ${candidate.email}`, 'success');
        setTimeout(() => {
          onSendSuccess?.();
          onClose();
        }, 2000);
      } else {
        setError(data.error || 'Failed to send assessment email.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full mx-4 max-h-[90vh] flex flex-col">

        {/* Header */}
        <div className="bg-gradient-to-r from-violet-600 to-purple-600 px-6 py-4 flex items-center justify-between rounded-t-2xl flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center">
              <FileText className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">Send Assessment</h3>
              <p className="text-xs text-purple-200">{candidate.name} · {candidate.email}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-white/70 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success state */}
        {success ? (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
              <Check className="w-8 h-8 text-green-600" />
            </div>
            <h4 className="text-lg font-bold text-gray-900 mb-2">Assessment Sent!</h4>
            <p className="text-sm text-gray-500">Email delivered to <strong>{candidate.email}</strong> via your connected Google account.</p>
          </div>
        ) : (
          <>
            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">

              {/* Candidate info pill */}
              <div className="bg-purple-50 border border-purple-100 rounded-xl p-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-purple-200 flex items-center justify-center text-sm font-bold text-purple-700 flex-shrink-0">
                  {candidate.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">{candidate.name}</p>
                  <p className="text-xs text-gray-500 truncate">{candidate.email}</p>
                </div>
                <span className="ml-auto text-xs font-medium px-2 py-1 bg-purple-100 text-purple-700 rounded-lg flex-shrink-0">Assessment Stage</span>
              </div>

              {/* Assessment Picker */}
              <div ref={pickerRef} className="relative">
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Select Predefined Assessment
                </label>
                <button
                  type="button"
                  onClick={() => { setPickerOpen(v => !v); setPickerSearch(''); }}
                  className="w-full flex items-center justify-between px-3 py-2.5 border border-gray-300 rounded-lg text-sm bg-white hover:border-purple-400 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all"
                >
                  <span className={formData.testName ? 'text-gray-900' : 'text-gray-400'}>
                    {formData.testName || 'Choose an assessment…'}
                  </span>
                  <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${pickerOpen ? 'rotate-180' : ''}`} />
                </button>

                {pickerOpen && (
                  <div className="absolute z-20 top-full mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">
                    {/* Search */}
                    <div className="p-2 border-b border-gray-100">
                      <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                        <input
                          autoFocus
                          type="text"
                          value={pickerSearch}
                          onChange={e => setPickerSearch(e.target.value)}
                          placeholder="Search assessments…"
                          className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-400 focus:border-purple-400 outline-none"
                        />
                      </div>
                    </div>
                    {/* Options */}
                    <div className="max-h-48 overflow-y-auto">
                      {filteredAssessments.length === 0 ? (
                        <p className="text-xs text-gray-400 text-center py-4">No assessments found</p>
                      ) : (
                        filteredAssessments.map(a => (
                          <button
                            key={a.name}
                            type="button"
                            onClick={() => selectAssessment(a)}
                            className={`w-full text-left px-3 py-2.5 text-sm hover:bg-purple-50 transition-colors flex items-center justify-between group ${
                              formData.testName === a.name ? 'bg-purple-50 text-purple-700 font-medium' : 'text-gray-800'
                            }`}
                          >
                            <span>{a.name}</span>
                            {formData.testName === a.name && (
                              <Check className="w-3.5 h-3.5 text-purple-600 flex-shrink-0" />
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Test Name */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Assessment Name
                </label>
                <input
                  type="text"
                  name="testName"
                  value={formData.testName}
                  onChange={handleChange}
                  placeholder="e.g. React Technical Test, Case Study..."
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all"
                />
              </div>

              {/* Test Link */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Assessment Link <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Link className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="url"
                    name="testLink"
                    value={formData.testLink}
                    onChange={handleChange}
                    placeholder="https://..."
                    autoFocus
                    className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all"
                  />
                </div>
              </div>

              {/* Deadline */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  <Clock className="inline w-3.5 h-3.5 mr-1 text-gray-400" />
                  Deadline Date (optional) — auto-set to end of day
                </label>
                <input
                  type="date"
                  name="deadline"
                  value={formData.deadline}
                  onChange={handleChange}
                  min={new Date().toISOString().slice(0, 10)}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all bg-white cursor-pointer"
                  style={{ colorScheme: 'light' }}
                />
                {formData.deadline && (
                  <p className="text-[11px] text-gray-400 mt-1">
                    Deadline will be set to {new Date(`${formData.deadline}T23:59:59`).toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })} at 11:59 PM
                  </p>
                )}
              </div>

              {/* Instructions */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Instructions (optional)
                </label>
                <textarea
                  name="instructions"
                  value={formData.instructions}
                  onChange={handleChange}
                  rows={3}
                  placeholder="Any specific instructions for the candidate..."
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none resize-none transition-all"
                />
              </div>

              {/* Error */}
              {error && (
                <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}

              {/* Info note */}
              <p className="text-xs text-gray-400 flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Sent from your connected Google account
              </p>
            </div>

            {/* Footer */}
            <div className="bg-gray-50 px-6 py-4 flex justify-end gap-2 border-t border-gray-200 rounded-b-2xl flex-shrink-0">
              <button
                onClick={onClose}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 font-medium text-sm transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSend}
                disabled={loading || !formData.testLink.trim()}
                className="px-5 py-2 bg-violet-600 text-white rounded-lg hover:bg-violet-700 font-medium text-sm transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {loading ? 'Sending...' : 'Send Assessment'}
              </button>
            </div>
          </>
        )}
      </div>
  );
};

export default TestLinkScheduler;
