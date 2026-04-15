import React, { useState, useEffect, useRef } from 'react';
import { X, Check, AlertCircle, ChevronDown, Clock, User, FileText, AlertTriangle } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const TZ_LABEL = TZ.includes('Calcutta') || TZ.includes('Kolkata') ? 'IST' : (TZ.split('/').pop()?.replace('_', ' ') || TZ);
const DURATION_LABELS: Record<string, string> = { '30': '30 min', '45': '45 min', '60': '1 hour', '90': '1.5 hours', '120': '2 hours' };

// ΓöÇΓöÇ Icons ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
const GoogleMeetIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 flex-shrink-0" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M22 7.5L17 12l5 4.5V7.5z" fill="#00832D"/>
    <path d="M2 8.5C2 7.4 2.9 6.5 4 6.5h9v11H4c-1.1 0-2-.9-2-2v-7z" fill="#0066DA"/>
    <path d="M13 6.5h4l5 5-5 5h-4V6.5z" fill="#E94235"/>
    <path d="M2 12.5h11v5.5H4c-1.1 0-2-.9-2-2v-3.5z" fill="#2684FC"/>
    <path d="M13 6.5v5.5H2V8.5c0-1.1.9-2 2-2h9z" fill="#00AC47"/>
    <path d="M13 12h4l1 1-1 1h-4v-2z" fill="#FFBA00"/>
  </svg>
);

const GoogleCalendarIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 flex-shrink-0" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="3" y="4" width="18" height="17" rx="2" fill="#fff" stroke="#E5E7EB"/>
    <rect x="3" y="4" width="18" height="5" rx="2" fill="#4285F4"/>
    <rect x="3" y="7" width="18" height="2" fill="#4285F4"/>
    <path d="M8 3v3M16 3v3" stroke="#4285F4" strokeWidth="1.5" strokeLinecap="round"/>
    <rect x="7" y="13" width="4" height="4" rx="0.5" fill="#EA4335"/>
    <path d="M13 14h3M13 17h3" stroke="#5F6368" strokeWidth="1" strokeLinecap="round"/>
  </svg>
);

// ΓöÇΓöÇ Custom Dropdown ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
interface DropdownOption { value: string; label: string; sub?: string; }
interface CustomDropdownProps {
  value: string; options: DropdownOption[]; onChange: (v: string) => void;
  placeholder: string; disabled?: boolean; icon?: React.ReactNode;
}
const CustomDropdown: React.FC<CustomDropdownProps> = ({ value, options, onChange, placeholder, disabled, icon }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find(o => o.value === value);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button type="button" disabled={disabled}
        onClick={() => !disabled && setOpen(!open)}
        className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 bg-white border rounded-xl text-sm transition-all ${open ? 'border-blue-500 ring-2 ring-blue-100' : 'border-gray-200 hover:border-gray-300'} ${disabled ? 'opacity-50 cursor-not-allowed bg-gray-50' : 'cursor-pointer'}`}
      >
        {icon && <span className="text-gray-400 flex-shrink-0">{icon}</span>}
        <span className={`flex-1 text-left truncate ${selected ? 'text-gray-900 font-medium' : 'text-gray-400'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute z-50 w-full mt-1.5 bg-white border border-gray-200 rounded-xl shadow-xl max-h-52 overflow-y-auto">
          {options.map(opt => (
            <button key={opt.value} type="button"
              onClick={() => { onChange(opt.value); setOpen(false); }}
              className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between hover:bg-blue-50 transition-colors ${value === opt.value ? 'bg-blue-50 text-blue-700' : 'text-gray-700'}`}
            >
              <div>
                <div className="text-sm font-medium">{opt.label}</div>
                {opt.sub && <div className="text-xs text-gray-400 mt-0.5">{opt.sub}</div>}
              </div>
              {value === opt.value && <Check className="w-4 h-4 text-blue-600 flex-shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ΓöÇΓöÇ Interviewer Combobox ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
interface InterviewerComboboxProps {
  value: string; name: string; interviewers: any[];
  onSelect: (email: string, name: string) => void;
  onType: (val: string) => void; disabled?: boolean;
}
const InterviewerCombobox: React.FC<InterviewerComboboxProps> = ({ value, name, interviewers, onSelect, onType, disabled }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const filtered = interviewers.filter(i =>
    i.name?.toLowerCase().includes(value.toLowerCase()) ||
    i.email?.toLowerCase().includes(value.toLowerCase())
  );

  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <div className={`flex items-center gap-2.5 px-3.5 py-2.5 bg-white border rounded-xl transition-all ${open ? 'border-blue-500 ring-2 ring-blue-100' : 'border-gray-200'}`}>
        <User className="w-4 h-4 text-gray-400 flex-shrink-0" />
        <input
          type="text"
          value={name || value}
          onChange={e => { onType(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Select or type email..."
          disabled={disabled}
          className="flex-1 text-sm outline-none bg-transparent text-gray-900 placeholder-gray-400"
        />
        {(name || value) && !disabled && (
          <button type="button" onClick={() => { onSelect('', ''); setOpen(false); }} className="text-gray-300 hover:text-gray-500">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {open && filtered.length > 0 && (
        <div className="absolute z-50 w-full mt-1.5 bg-white border border-gray-200 rounded-xl shadow-xl max-h-48 overflow-y-auto">
          {filtered.map(i => (
            <button key={i.id || i.email} type="button"
              onClick={() => { onSelect(i.email, i.name); setOpen(false); }}
              className="w-full px-3.5 py-2.5 text-left hover:bg-blue-50 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-blue-100 flex items-center justify-center text-xs font-bold text-blue-700 flex-shrink-0">
                  {i.name?.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="text-sm font-medium text-gray-900">{i.name}</div>
                  <div className="text-xs text-gray-400">{i.email}</div>
                </div>
                {i.role && <span className="ml-auto text-[10px] font-semibold px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded">{i.role}</span>}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ΓöÇΓöÇ Main Component ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
interface InterviewSchedulerProps {
  isOpen: boolean; onClose: () => void;
  candidate: { id: string; name: string; email: string; phone?: string; };
  jobTitle: string; jobId: string; interviewStage: string;
  onScheduleSuccess?: () => void;
}

const InterviewScheduler: React.FC<InterviewSchedulerProps> = ({
  isOpen, onClose, candidate, jobTitle, jobId, interviewStage, onScheduleSuccess
}) => {
  const [form, setForm] = useState({
    date: '', time: '', duration: '60',
    interviewerEmail: '', interviewerName: '',
    meetingTitle: ` - `,
    notes: '', sendCalendarInvite: true, createMeetLink: true
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ meetLink?: string } | null>(null);
  const [interviewers, setInterviewers] = useState<any[]>([]);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);
  const [checkingSlot, setCheckingSlot] = useState(false);
  const [bookedSlots, setBookedSlots] = useState<Set<string>>(new Set());

  const timeOptions: DropdownOption[] = [];
  for (let h = 8; h <= 20; h++) {
    for (const m of [0, 30]) {
      if (h === 20 && m > 0) break;
      const period = h >= 12 ? 'PM' : 'AM';
      const dh = h > 12 ? h - 12 : h === 0 ? 12 : h;
      const slotKey = `${h}:${m.toString().padStart(2,'0')}`;
      const isBooked = bookedSlots.has(slotKey);
      timeOptions.push({
        value: slotKey,
        label: `${dh}:${m.toString().padStart(2,'0')} ${period}`,
        sub: (form.date && form.interviewerEmail) ? (isBooked ? '≡ƒö┤ Booked' : '≡ƒƒó Available') : undefined
      });
    }
  }

  const durationOptions: DropdownOption[] = [
    { value: '30', label: '30 minutes' }, { value: '45', label: '45 minutes' },
    { value: '60', label: '1 hour' }, { value: '90', label: '1.5 hours' },
    { value: '120', label: '2 hours' }
  ];

  useEffect(() => {
    if (isOpen) { fetchInterviewers(); setError(null); setSuccess(null); setConflictWarning(null); }
  }, [isOpen, jobId]);

  // Check slot availability when date/time/interviewer changes
  useEffect(() => {
    if (form.date && form.time && form.interviewerEmail) checkSlotAvailability();
  }, [form.date, form.time, form.duration, form.interviewerEmail]);

  // Fetch all booked slots for the day when date or interviewer changes
  useEffect(() => {
    if (form.date && form.interviewerEmail) fetchBookedSlots(form.date, form.interviewerEmail);
    else setBookedSlots(new Set());
  }, [form.date, form.interviewerEmail]);

  const fetchInterviewers = async () => {
    try {
      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
      const res = await fetch(`${BACKEND_URL}/api/auth/account-users/${jobId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) { const d = await res.json(); setInterviewers(Array.isArray(d) ? d : []); }
    } catch {}
  };

  const fetchBookedSlots = async (date: string, interviewerEmail: string) => {
    if (!date || !interviewerEmail) { setBookedSlots(new Set()); return; }
    try {
      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
      const dayStart = new Date(date + 'T00:00:00').toISOString();
      const dayEnd = new Date(date + 'T23:59:59').toISOString();
      const res = await fetch(`${BACKEND_URL}/api/interviews/booked-slots?interviewerEmail=${encodeURIComponent(interviewerEmail)}&date=${date}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const d = await res.json();
        const slots = new Set<string>((d.slots || []).map((s: string) => {
          const dt = new Date(s);
          return `${dt.getHours()}:${dt.getMinutes().toString().padStart(2,'0')}`;
        }));
        setBookedSlots(slots);
      }
    } catch { setBookedSlots(new Set()); }
  };

  const checkSlotAvailability = async () => {
    if (!form.date || !form.time || !form.interviewerEmail) return;
    setCheckingSlot(true);
    setConflictWarning(null);
    try {
      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
      const [h, m] = form.time.split(':').map(Number);
      const start = new Date(form.date); start.setHours(h, m, 0, 0);
      const end = new Date(start); end.setMinutes(end.getMinutes() + parseInt(form.duration));

      const res = await fetch(`${BACKEND_URL}/api/interviews/check-availability`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ interviewerEmail: form.interviewerEmail, startDateTime: start.toISOString(), endDateTime: end.toISOString() })
      });
      if (res.ok) {
        const d = await res.json();
        if (!d.available) setConflictWarning(`ΓÜá∩╕Å ${form.interviewerName || form.interviewerEmail} already has an interview at this time.`);
      }
    } catch {} finally { setCheckingSlot(false); }
  };

  const handleSchedule = async () => {
    setError(null);
    if (!form.date) { setError('Please select a date'); return; }
    if (!form.time) { setError('Please select a time'); return; }
    if (!form.interviewerEmail) { setError('Please select an interviewer'); return; }

    setLoading(true);
    try {
      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
      const [h, m] = form.time.split(':').map(Number);
      const start = new Date(form.date); start.setHours(h, m, 0, 0);
      const end = new Date(start); end.setMinutes(end.getMinutes() + parseInt(form.duration));

      const res = await fetch(`${BACKEND_URL}/api/interviews/schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          candidateId: candidate.id, candidateName: candidate.name, candidateEmail: candidate.email,
          jobId, jobTitle, interviewStage,
          interviewerEmail: form.interviewerEmail, interviewerName: form.interviewerName,
          startDateTime: start.toISOString(), endDateTime: end.toISOString(),
          duration: parseInt(form.duration), meetingTitle: form.meetingTitle,
          additionalNotes: form.notes, sendCalendarInvite: form.sendCalendarInvite, createMeetLink: form.createMeetLink
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to schedule interview');

      setSuccess({ meetLink: data.interview?.meetLink });
      setTimeout(() => { onScheduleSuccess?.(); onClose(); }, 3000);
    } catch (e: any) {
      setError(e.message || 'Failed to schedule interview');
    } finally { setLoading(false); }
  };

  const today = new Date().toISOString().split('T')[0];
  const inp = 'w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all disabled:opacity-50';
  if (!isOpen) return null;


  return (
    <div className="w-full h-full flex flex-col bg-white">
      <div className="flex-shrink-0 border-b border-gray-100 px-6 py-3 flex items-center gap-3 bg-white">
        <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center flex-shrink-0"><GoogleCalendarIcon /></div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-900 leading-tight">Schedule Interview</p>
          <p className="text-xs text-gray-400 truncate">{interviewStage} &middot; {jobTitle}</p>
        </div>
        <span className="text-[11px] font-semibold px-2.5 py-1 bg-blue-50 text-blue-600 rounded-full border border-blue-100 flex-shrink-0">{interviewStage}</span>
        <button onClick={onClose} disabled={loading} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0"><X className="w-4 h-4" /></button>
      </div>
      {success ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center px-8">
          <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center"><Check className="w-7 h-7 text-green-600" /></div>
          <div>
            <h3 className="text-base font-semibold text-gray-900 mb-1">Interview Scheduled</h3>
            <p className="text-sm text-gray-500 mb-3">Calendar invites sent to candidate and interviewer.</p>
            {success.meetLink && (<a href={success.meetLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-4 py-2 bg-teal-600 text-white rounded-lg text-sm font-semibold hover:bg-teal-700 transition-colors"><GoogleMeetIcon />Join Google Meet</a>)}
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto px-6 py-5">
            <div className="space-y-4">
              <div className="flex items-center gap-3 px-3 py-2.5 bg-gray-50 rounded-lg border border-gray-100">
                <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-sm font-bold text-blue-700 flex-shrink-0">{candidate.name.charAt(0).toUpperCase()}</div>
                <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-gray-900 truncate">{candidate.name}</p><p className="text-xs text-gray-400 truncate">{candidate.email}</p></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-xs font-medium text-gray-500 mb-1.5">Date *</label><input type="date" value={form.date} min={today} onChange={e => setForm(p => ({ ...p, date: e.target.value }))} disabled={loading} className={inp} /></div>
                <div><label className="block text-xs font-medium text-gray-500 mb-1.5">Time * <span className="font-normal text-gray-400">({TZ_LABEL})</span></label><CustomDropdown value={form.time} options={timeOptions} onChange={v => setForm(p => ({ ...p, time: v }))} placeholder="Select time" disabled={loading} icon={<Clock className="w-4 h-4" />} /></div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1.5">Duration</label>
                <div className="flex gap-2 flex-wrap">
                  {[{v:'30',l:'30 min'},{v:'45',l:'45 min'},{v:'60',l:'1 hr'},{v:'90',l:'1.5 hr'},{v:'120',l:'2 hr'}].map(d => (<button key={d.v} type="button" disabled={loading} onClick={() => setForm(p => ({ ...p, duration: d.v }))} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all disabled:opacity-50 ${form.duration === d.v ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300 hover:text-blue-600'}`}>{d.l}</button>))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1.5">Interviewer *</label>
                <InterviewerCombobox value={form.interviewerEmail} name={form.interviewerName} interviewers={interviewers} onSelect={(email, name) => setForm(p => ({ ...p, interviewerEmail: email, interviewerName: name }))} onType={val => setForm(p => ({ ...p, interviewerName: val, interviewerEmail: val.includes('@') ? val : p.interviewerEmail }))} disabled={loading} />
                {checkingSlot && (<p className="text-xs text-gray-400 mt-1.5 flex items-center gap-1"><span className="w-3 h-3 border border-gray-300 border-t-blue-500 rounded-full animate-spin inline-block" />Checking availability...</p>)}
                {conflictWarning && !checkingSlot && (<div className="mt-1.5 flex items-start gap-1.5 p-2.5 bg-amber-50 border border-amber-200 rounded-lg"><AlertTriangle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0 mt-0.5" /><p className="text-xs text-amber-700">{conflictWarning}</p></div>)}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-xs font-medium text-gray-500 mb-1.5">Meeting Title</label><input type="text" value={form.meetingTitle} onChange={e => setForm(p => ({ ...p, meetingTitle: e.target.value }))} disabled={loading} className={inp} /></div>
                <div><label className="block text-xs font-medium text-gray-500 mb-1.5">Notes <span className="font-normal text-gray-400">(optional)</span></label><textarea value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} rows={2} disabled={loading} placeholder="Topics to evaluate, key skills to assess..." className={inp + ' resize-none'} /></div>
              </div>
              <div className="flex gap-4 px-3 py-2.5 bg-gray-50 rounded-lg border border-gray-100">
                <label className="flex items-center gap-2 cursor-pointer flex-1"><input type="checkbox" checked={form.createMeetLink} onChange={e => setForm(p => ({ ...p, createMeetLink: e.target.checked }))} disabled={loading} className="w-4 h-4 rounded accent-blue-600" /><GoogleMeetIcon /><span className="text-xs font-medium text-gray-700">Google Meet link</span></label>
                <label className="flex items-center gap-2 cursor-pointer flex-1"><input type="checkbox" checked={form.sendCalendarInvite} onChange={e => setForm(p => ({ ...p, sendCalendarInvite: e.target.checked }))} disabled={loading} className="w-4 h-4 rounded accent-blue-600" /><GoogleCalendarIcon /><span className="text-xs font-medium text-gray-700">Calendar invite</span></label>
              </div>
              {(form.date || form.time || form.interviewerName) && (
                <div className="px-3 py-3 bg-blue-50 border border-blue-100 rounded-lg">
                  <p className="text-[10px] font-bold text-blue-500 uppercase tracking-wider mb-2">Summary</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-700">
                    <span className="text-gray-400">Candidate</span><span className="font-medium truncate">{candidate.name}</span>
                    <span className="text-gray-400">Round</span><span className="font-medium">{interviewStage}</span>
                    {form.date && (<><span className="text-gray-400">Date</span><span className="font-medium">{new Date(form.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span></>)}
                    {form.time && (<><span className="text-gray-400">Time</span><span className="font-medium">{timeOptions.find(t => t.value === form.time)?.label} {TZ_LABEL}</span></>)}
                    <span className="text-gray-400">Duration</span><span className="font-medium">{DURATION_LABELS[form.duration] || form.duration + ' min'}</span>
                    {form.interviewerName && (<><span className="text-gray-400">Interviewer</span><span className="font-medium truncate">{form.interviewerName}</span></>)}
                  </div>
                </div>
              )}
              <p className="text-xs text-gray-400 flex items-center gap-1.5"><FileText className="w-3.5 h-3.5 flex-shrink-0" />Invitation sent from your connected Google account.</p>
              {error && (<div className="flex items-start gap-2 px-3 py-2.5 bg-red-50 border border-red-200 rounded-lg"><AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" /><p className="text-sm text-red-700">{error}</p></div>)}
            </div>
          </div>
          <div className="flex-shrink-0 border-t border-gray-100 px-6 py-3 flex items-center justify-between bg-white">
            <button onClick={onClose} disabled={loading} className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors disabled:opacity-50">Cancel</button>
            <button onClick={handleSchedule} disabled={loading || !form.date || !form.time || !form.interviewerEmail} className="px-5 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center gap-2">{loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <GoogleCalendarIcon />}{loading ? 'Scheduling...' : 'Schedule & Send Invite'}</button>
          </div>
        </>
      )}
    </div>
  );
};



export default InterviewScheduler;
