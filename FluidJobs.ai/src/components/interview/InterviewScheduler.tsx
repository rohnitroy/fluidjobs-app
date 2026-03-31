import React, { useState, useEffect } from 'react';
import { Calendar, Clock, Video, Mail, User, X, Check, AlertCircle } from 'lucide-react';
import './InterviewScheduler.css';

interface InterviewSchedulerProps {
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
  interviewStage: string;
  onScheduleSuccess?: () => void;
}

interface TimeSlot {
  hour: number;
  minute: number;
  label: string;
}

const InterviewScheduler: React.FC<InterviewSchedulerProps> = ({
  isOpen,
  onClose,
  candidate,
  jobTitle,
  jobId,
  interviewStage,
  onScheduleSuccess
}) => {
  const [formData, setFormData] = useState({
    date: '',
    time: '',
    duration: '60',
    interviewerEmail: '',
    interviewerName: '',
    meetingTitle: `${interviewStage} - ${candidate.name}`,
    additionalNotes: '',
    sendCalendarInvite: true,
    createMeetLink: true
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [interviewers, setInterviewers] = useState<any[]>([]);
  const [showInterviewerDropdown, setShowInterviewerDropdown] = useState(false);

  // Generate time slots (9 AM to 6 PM in 30-minute intervals)
  const timeSlots: TimeSlot[] = [];
  for (let hour = 9; hour <= 18; hour++) {
    for (let minute = 0; minute < 60; minute += 30) {
      if (hour === 18 && minute > 0) break; // Stop at 6:00 PM
      const period = hour >= 12 ? 'PM' : 'AM';
      const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
      const label = `${displayHour}:${minute.toString().padStart(2, '0')} ${period}`;
      timeSlots.push({ hour, minute, label });
    }
  }

  const durations = [
    { value: '30', label: '30 minutes' },
    { value: '45', label: '45 minutes' },
    { value: '60', label: '1 hour' },
    { value: '90', label: '1.5 hours' },
    { value: '120', label: '2 hours' }
  ];

  // Get minimum date (today)
  const getMinDate = () => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  };

  // Fetch interviewers/team members
  useEffect(() => {
    if (isOpen) {
      fetchInterviewers();
    }
  }, [isOpen, jobId]);

  const fetchInterviewers = async () => {
    try {
      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token');
      const response = await fetch(
        `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/auth/account-users/${jobId}`,
        {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {}
        }
      );

      if (response.ok) {
        const data = await response.json();
        setInterviewers(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching interviewers:', err);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      setFormData(prev => ({ ...prev, [name]: (e.target as HTMLInputElement).checked }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleInterviewerSelect = (interviewer: any) => {
    setFormData(prev => ({
      ...prev,
      interviewerEmail: interviewer.email,
      interviewerName: interviewer.name
    }));
    setShowInterviewerDropdown(false);
  };

  // When user types directly in the interviewer field, treat it as email if it contains @
  const handleInterviewerInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setFormData(prev => ({
      ...prev,
      interviewerName: val,
      // If it looks like an email, also set interviewerEmail so validation passes
      interviewerEmail: val.includes('@') ? val : prev.interviewerEmail
    }));
    setShowInterviewerDropdown(true);
  };

  const validateForm = (): boolean => {
    if (!formData.date) {
      setError('Please select a date');
      return false;
    }
    if (!formData.time) {
      setError('Please select a time');
      return false;
    }
    if (!formData.interviewerEmail) {
      setError('Please select an interviewer');
      return false;
    }
    if (!formData.meetingTitle.trim()) {
      setError('Please enter a meeting title');
      return false;
    }
    return true;
  };

  const handleSchedule = async () => {
    setError(null);

    if (!validateForm()) {
      return;
    }

    setLoading(true);

    try {
      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token');

      // Combine date and time
      const [hour, minute] = formData.time.split(':').map(Number);
      const startDateTime = new Date(formData.date);
      startDateTime.setHours(hour, minute, 0, 0);

      const endDateTime = new Date(startDateTime);
      endDateTime.setMinutes(endDateTime.getMinutes() + parseInt(formData.duration));

      const payload = {
        candidateId: candidate.id,
        candidateName: candidate.name,
        candidateEmail: candidate.email,
        jobId,
        jobTitle,
        interviewStage,
        interviewerEmail: formData.interviewerEmail,
        interviewerName: formData.interviewerName,
        startDateTime: startDateTime.toISOString(),
        endDateTime: endDateTime.toISOString(),
        duration: parseInt(formData.duration),
        meetingTitle: formData.meetingTitle,
        additionalNotes: formData.additionalNotes,
        sendCalendarInvite: formData.sendCalendarInvite,
        createMeetLink: formData.createMeetLink
      };

      const response = await fetch(
        `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/interviews/schedule`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to schedule interview');
      }

      const result = await response.json();

      setSuccess(true);
      setTimeout(() => {
        onScheduleSuccess?.();
        onClose();
        resetForm();
      }, 2000);

    } catch (err) {
      console.error('Error scheduling interview:', err);
      setError(err instanceof Error ? err.message : 'Failed to schedule interview. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      date: '',
      time: '',
      duration: '60',
      interviewerEmail: '',
      interviewerName: '',
      meetingTitle: `${interviewStage} - ${candidate.name}`,
      additionalNotes: '',
      sendCalendarInvite: true,
      createMeetLink: true
    });
    setError(null);
    setSuccess(false);
  };

  const handleClose = () => {
    if (!loading) {
      resetForm();
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="interview-scheduler-overlay">
      <div className="interview-scheduler-modal">
        {/* Header */}
        <div className="scheduler-header">
          <div className="header-content">
            <Calendar className="header-icon" />
            <div>
              <h2>Schedule Interview</h2>
              <p>{interviewStage} for {candidate.name}</p>
            </div>
          </div>
          <button
            className="close-button"
            onClick={handleClose}
            disabled={loading}
          >
            <X size={20} />
          </button>
        </div>

        {/* Success Message */}
        {success && (
          <div className="success-banner">
            <Check size={20} />
            <span>Interview scheduled successfully! Calendar invite sent.</span>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="error-banner">
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <div className="scheduler-form">
          {/* Candidate Info */}
          <div className="info-section">
            <div className="info-item">
              <User size={16} />
              <div>
                <span className="info-label">Candidate</span>
                <span className="info-value">{candidate.name}</span>
              </div>
            </div>
            <div className="info-item">
              <Mail size={16} />
              <div>
                <span className="info-label">Email</span>
                <span className="info-value">{candidate.email}</span>
              </div>
            </div>
          </div>

          {/* Date & Time */}
          <div className="form-row">
            <div className="form-group">
              <label>
                <Calendar size={16} />
                Interview Date
              </label>
              <input
                type="date"
                name="date"
                value={formData.date}
                onChange={handleInputChange}
                min={getMinDate()}
                className="form-input"
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label>
                <Clock size={16} />
                Time
              </label>
              <select
                name="time"
                value={formData.time}
                onChange={handleInputChange}
                className="form-input"
                disabled={loading}
              >
                <option value="">Select time</option>
                {timeSlots.map(slot => (
                  <option key={`${slot.hour}:${slot.minute}`} value={`${slot.hour}:${slot.minute}`}>
                    {slot.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Duration */}
          <div className="form-group">
            <label>
              <Clock size={16} />
              Duration
            </label>
            <select
              name="duration"
              value={formData.duration}
              onChange={handleInputChange}
              className="form-input"
              disabled={loading}
            >
              {durations.map(d => (
                <option key={d.value} value={d.value}>{d.label}</option>
              ))}
            </select>
          </div>

          {/* Interviewer */}
          <div className="form-group">
            <label>
              <User size={16} />
              Interviewer
            </label>
            <div className="interviewer-selector">
              <input
                type="text"
                value={formData.interviewerName || formData.interviewerEmail}
                onChange={handleInterviewerInputChange}
                onFocus={() => setShowInterviewerDropdown(true)}
                placeholder="Select or type interviewer email"
                className="form-input"
                disabled={loading}
              />
              {showInterviewerDropdown && interviewers.length > 0 && (
                <div className="interviewer-dropdown">
                  {interviewers
                    .filter(i => 
                      i.name.toLowerCase().includes(formData.interviewerName.toLowerCase()) ||
                      i.email.toLowerCase().includes(formData.interviewerName.toLowerCase())
                    )
                    .map(interviewer => (
                      <div
                        key={interviewer.id}
                        className="interviewer-option"
                        onClick={() => handleInterviewerSelect(interviewer)}
                      >
                        <div className="interviewer-name">{interviewer.name}</div>
                        <div className="interviewer-email">{interviewer.email}</div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* Meeting Title */}
          <div className="form-group">
            <label>Meeting Title</label>
            <input
              type="text"
              name="meetingTitle"
              value={formData.meetingTitle}
              onChange={handleInputChange}
              className="form-input"
              disabled={loading}
            />
          </div>

          {/* Additional Notes */}
          <div className="form-group">
            <label>Additional Notes (Optional)</label>
            <textarea
              name="additionalNotes"
              value={formData.additionalNotes}
              onChange={handleInputChange}
              rows={3}
              placeholder="Any special instructions or preparation notes for the candidate..."
              className="form-textarea"
              disabled={loading}
            />
          </div>

          {/* Options */}
          <div className="options-section">
            <label className="checkbox-label">
              <input
                type="checkbox"
                name="createMeetLink"
                checked={formData.createMeetLink}
                onChange={handleInputChange}
                disabled={loading}
              />
              <Video size={16} />
              <span>Create Google Meet link</span>
            </label>

            <label className="checkbox-label">
              <input
                type="checkbox"
                name="sendCalendarInvite"
                checked={formData.sendCalendarInvite}
                onChange={handleInputChange}
                disabled={loading}
              />
              <Mail size={16} />
              <span>Send calendar invite to candidate</span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="scheduler-footer">
          <button
            className="btn btn-secondary"
            onClick={handleClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={handleSchedule}
            disabled={loading || success}
          >
            {loading ? (
              <>
                <div className="btn-spinner"></div>
                Scheduling...
              </>
            ) : success ? (
              <>
                <Check size={16} />
                Scheduled
              </>
            ) : (
              <>
                <Calendar size={16} />
                Schedule Interview
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default InterviewScheduler;
