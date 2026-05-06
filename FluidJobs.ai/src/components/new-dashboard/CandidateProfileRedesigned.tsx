import React, { useState, useEffect, useMemo } from 'react';
import { ArrowLeft, Mail, Phone, MapPin, Linkedin, Edit2, X, Briefcase, DollarSign, User, Calendar, Clock } from 'lucide-react';
import { Candidate } from './types';
import { CandidateService } from '../../services/candidateService';

interface CandidateProfileRedesignedProps {
  candidate: Candidate;
  onBack: () => void;
  onStageUpdate?: (candidateId: string, newStage: string) => void;
  onCandidateUpdate?: (updatedCandidate: Candidate) => void;
  onDirtyChange?: (isDirty: boolean) => void;
  jobId?: string;
  jobStages?: { name: string; order?: number }[];
}

type EditSection = 'contact' | 'experience' | 'compensation' | 'personal' | 'employment' | 'skills' | null;

const CandidateProfileRedesigned: React.FC<CandidateProfileRedesignedProps> = ({
  candidate,
  onBack,
  onStageUpdate,
  onCandidateUpdate,
  onDirtyChange,
  jobId,
  jobStages
}) => {
  const [displayCandidate, setDisplayCandidate] = useState<Candidate>(candidate);
  const [editedCandidate, setEditedCandidate] = useState<Candidate>(candidate);
  const [activeEditSection, setActiveEditSection] = useState<EditSection>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Sync with prop changes
  useEffect(() => {
    setDisplayCandidate(candidate);
    setEditedCandidate(candidate);
  }, [candidate]);

  // Track dirty state
  useEffect(() => {
    if (!onDirtyChange) return;
    const isDirty = activeEditSection !== null && JSON.stringify(displayCandidate) !== JSON.stringify(editedCandidate);
    onDirtyChange(isDirty);
  }, [activeEditSection, displayCandidate, editedCandidate, onDirtyChange]);

  const handleEditClick = (section: EditSection) => {
    setActiveEditSection(section);
    setEditedCandidate({ ...displayCandidate });
  };

  const handleCloseDrawer = () => {
    setActiveEditSection(null);
    setEditedCandidate({ ...displayCandidate });
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      const result = await CandidateService.saveCandidate(editedCandidate);
      
      if (result.success) {
        const finalCandidate = result.candidate || editedCandidate;
        setDisplayCandidate(finalCandidate);
        setEditedCandidate(finalCandidate);
        setActiveEditSection(null);
        
        if (onCandidateUpdate) {
          onCandidateUpdate(finalCandidate);
        }
      } else {
        alert('Failed to save: ' + result.error);
      }
    } catch (error) {
      console.error('Save error:', error);
      alert('Failed to save candidate');
    } finally {
      setIsSaving(false);
    }
  };

  const handleInputChange = (field: keyof Candidate, value: any) => {
    setEditedCandidate(prev => ({ ...prev, [field]: value }));
  };

  const handleNestedInputChange = (parent: keyof Candidate, field: string, value: any) => {
    setEditedCandidate(prev => ({
      ...prev,
      [parent]: { ...(prev[parent] as any), [field]: value }
    }));
  };

  // Format candidate meta info
  const candidateMeta = useMemo(() => {
    const parts = [];
    if (displayCandidate.jobTitle) parts.push(displayCandidate.jobTitle);
    if (displayCandidate.experience) parts.push(displayCandidate.experience);
    if (displayCandidate.currentCompany) parts.push(displayCandidate.currentCompany);
    if (displayCandidate.location) parts.push(displayCandidate.location);
    if (displayCandidate.appliedDate) {
      const date = new Date(displayCandidate.appliedDate);
      parts.push(`Applied ${date.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}`);
    }
    return parts.join(' • ');
  }, [displayCandidate]);

  // Get initials for avatar
  const initials = displayCandidate.name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="h-full bg-[#F8FAFC] flex relative">
      {/* LEFT PANEL - Candidate Details View (Full width when drawer closed, 68% when open) */}
      <div 
        className={`flex-1 overflow-y-auto transition-all duration-300 ${
          activeEditSection ? 'mr-[420px]' : ''
        }`}
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-gray-200 px-6 py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={onBack}
                className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="text-sm font-medium">Back</span>
              </button>

              {/* Avatar Circle */}
              <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
                <span className="text-blue-600 font-bold text-lg">{initials}</span>
              </div>

              {/* Name and Meta */}
              <div>
                <h1 className="text-xl font-bold text-gray-900">{displayCandidate.name}</h1>
                <p className="text-sm text-gray-500 mt-0.5">{candidateMeta}</p>
              </div>
            </div>

            {/* Edit Profile Button */}
            <button
              onClick={() => handleEditClick('contact')}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
            >
              <Edit2 className="w-4 h-4" />
              Edit Profile
            </button>
          </div>
        </div>

        {/* Content Cards */}
        <div className="p-6 space-y-5">
          {/* Contact Information Card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-[13px] font-bold uppercase tracking-wider text-gray-500">
                Contact Information
              </h2>
              <button
                onClick={() => handleEditClick('contact')}
                className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <Edit2 className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-700">{displayCandidate.email}</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-700">{displayCandidate.phone}</span>
              </div>
              <div className="flex items-center gap-3">
                <MapPin className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-700">{displayCandidate.location}</span>
              </div>
              {displayCandidate.linkedinUrl && (
                <div className="flex items-center gap-3">
                  <Linkedin className="w-4 h-4 text-gray-400" />
                  <a
                    href={displayCandidate.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-blue-600 hover:underline"
                  >
                    LinkedIn Profile
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Job Profile Card (for general applications) */}
          {displayCandidate.jobProfile && (
            <div className="bg-white rounded-2xl border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-[13px] font-bold uppercase tracking-wider text-gray-500">
                  Job Profile
                </h2>
                <button
                  onClick={() => handleEditClick('experience')}
                  className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <Edit2 className="w-4 h-4 text-gray-400" />
                </button>
              </div>
              <div className="text-sm text-gray-700">
                <span className="font-medium">{displayCandidate.jobProfile}</span>
              </div>
            </div>
          )}

          {/* Experience Card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-[13px] font-bold uppercase tracking-wider text-gray-500">
                Experience
              </h2>
              <button
                onClick={() => handleEditClick('experience')}
                className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <Edit2 className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-gray-700">
                <Briefcase className="w-4 h-4 text-gray-400" />
                <span>{displayCandidate.experience || '0 Years'}</span>
              </div>
              {displayCandidate.currentCompany && (
                <div>
                  <p className="text-xs text-gray-500 mb-1">Current Company</p>
                  <p className="text-sm text-gray-700">{displayCandidate.currentCompany}</p>
                </div>
              )}
              {displayCandidate.lastCompany && (
                <div>
                  <p className="text-xs text-gray-500 mb-1">Last Company</p>
                  <p className="text-sm text-gray-700">{displayCandidate.lastCompany}</p>
                </div>
              )}
            </div>
          </div>

          {/* Compensation Card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-[13px] font-bold uppercase tracking-wider text-gray-500">
                Compensation
              </h2>
              <button
                onClick={() => handleEditClick('compensation')}
                className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <Edit2 className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <DollarSign className="w-4 h-4 text-gray-400" />
                  <span>₹{displayCandidate.ctc?.current || 0}</span>
                  <span className="text-gray-400">→</span>
                  <span className="font-semibold">₹{displayCandidate.ctc?.expected || 0}L</span>
                </div>
                {displayCandidate.noticePeriod && (
                  <span className="px-3 py-1 bg-green-50 text-green-700 rounded-full text-xs font-medium">
                    {displayCandidate.noticePeriod}
                  </span>
                )}
              </div>
              {displayCandidate.lastCTC && (
                <div>
                  <p className="text-xs text-gray-500 mb-1">Last CTC</p>
                  <p className="text-sm text-gray-700">₹{displayCandidate.lastCTC}</p>
                </div>
              )}
            </div>
          </div>

          {/* Personal Details Card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-[13px] font-bold uppercase tracking-wider text-gray-500">
                Personal Details
              </h2>
              <button
                onClick={() => handleEditClick('personal')}
                className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <Edit2 className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-gray-500 mb-1">Gender</p>
                <p className="text-sm text-gray-700">{displayCandidate.gender || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 mb-1">Marital Status</p>
                <p className="text-sm text-gray-700">{displayCandidate.maritalStatus || '—'}</p>
              </div>
              {displayCandidate.workMode && (
                <div>
                  <p className="text-xs text-gray-500 mb-1">Work Mode</p>
                  <p className="text-sm text-gray-700">{displayCandidate.workMode}</p>
                </div>
              )}
            </div>
          </div>

          {/* Employment Status Card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-[13px] font-bold uppercase tracking-wider text-gray-500">
                Employment Status
              </h2>
              <button
                onClick={() => handleEditClick('employment')}
                className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <Edit2 className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <p className="text-xs text-gray-500 mb-1">Currently Working</p>
                <p className="text-sm text-gray-700">{displayCandidate.currentlyWorking || displayCandidate.currentlyEmployed || '—'}</p>
              </div>
              {displayCandidate.lastWorkingDay && (
                <div>
                  <p className="text-xs text-gray-500 mb-1">Last Working Day</p>
                  <p className="text-sm text-gray-700">{new Date(displayCandidate.lastWorkingDay).toLocaleDateString()}</p>
                </div>
              )}
              {displayCandidate.joiningDate && (
                <div>
                  <p className="text-xs text-gray-500 mb-1">Earliest Joining Date</p>
                  <p className="text-sm text-gray-700">{new Date(displayCandidate.joiningDate).toLocaleDateString()}</p>
                </div>
              )}
            </div>
          </div>

          {/* Skills Card */}
          {displayCandidate.skills && displayCandidate.skills.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-[13px] font-bold uppercase tracking-wider text-gray-500">
                  Key Skills
                </h2>
                <button
                  onClick={() => handleEditClick('skills')}
                  className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <Edit2 className="w-4 h-4 text-gray-400" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {displayCandidate.skills.map((skill, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-full text-xs font-medium"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT PANEL - Editable Drawer (32%) - Hidden by default, slides in when editing */}
      {activeEditSection && (
        <>
          {/* Overlay backdrop */}
          <div 
            className="fixed inset-0 bg-black/20 z-40 transition-opacity duration-300"
            onClick={handleCloseDrawer}
          />
          
          {/* Drawer */}
          <div
            className="fixed right-0 top-0 h-full bg-white border-l border-gray-200 shadow-2xl overflow-y-auto z-50 animate-in slide-in-from-right duration-300"
            style={{ width: '420px' }}
          >
          {/* Drawer Header */}
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-5 z-10">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Edit Candidate Details</h2>
                <p className="text-sm text-gray-500 mt-0.5">Make changes to candidate information</p>
              </div>
              <button
                onClick={handleCloseDrawer}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
          </div>

          {/* Drawer Content - Two Column Layout */}
          <div className="flex h-[calc(100vh-140px)]">
            {/* Left Navigation Menu */}
            <div className="w-48 border-r border-gray-200 py-4 px-3">
              <nav className="space-y-1">
                <button
                  onClick={() => setActiveEditSection('contact')}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    activeEditSection === 'contact'
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  Contact Info
                </button>
                <button
                  onClick={() => setActiveEditSection('experience')}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    activeEditSection === 'experience'
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  Experience
                </button>
                <button
                  onClick={() => setActiveEditSection('compensation')}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    activeEditSection === 'compensation'
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  Compensation
                </button>
                <button
                  onClick={() => setActiveEditSection('personal')}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    activeEditSection === 'personal'
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  Personal Details
                </button>
                <button
                  onClick={() => setActiveEditSection('employment')}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    activeEditSection === 'employment'
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  Employment
                </button>
                <button
                  onClick={() => setActiveEditSection('skills')}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    activeEditSection === 'skills'
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  Skills
                </button>
              </nav>
            </div>

            {/* Right Form Content */}
            <div className="flex-1 overflow-y-auto p-6">
              {/* Contact Info Section */}
              {activeEditSection === 'contact' && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-gray-700 mb-4">Contact Information</h3>
                
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Email</label>
                  <input
                    type="email"
                    value={editedCandidate.email}
                    onChange={(e) => handleInputChange('email', e.target.value)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Phone</label>
                  <input
                    type="tel"
                    value={editedCandidate.phone}
                    onChange={(e) => handleInputChange('phone', e.target.value)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Location</label>
                  <input
                    type="text"
                    value={editedCandidate.location}
                    onChange={(e) => handleInputChange('location', e.target.value)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">LinkedIn Profile</label>
                  <input
                    type="url"
                    value={editedCandidate.linkedinUrl || ''}
                    onChange={(e) => handleInputChange('linkedinUrl', e.target.value)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                    placeholder="https://linkedin.com/in/..."
                  />
                </div>
              </div>
            )}

            {/* Experience Section */}
            {activeEditSection === 'experience' && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-gray-700 mb-4">Experience</h3>
                
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Job Profile (if general application)</label>
                  <input
                    type="text"
                    value={editedCandidate.jobProfile || ''}
                    onChange={(e) => handleInputChange('jobProfile', e.target.value)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                    placeholder="e.g., Software Engineer"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Total Experience</label>
                  <input
                    type="text"
                    value={editedCandidate.experience}
                    onChange={(e) => handleInputChange('experience', e.target.value)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                    placeholder="e.g., 2 Years"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Current Company</label>
                  <input
                    type="text"
                    value={editedCandidate.currentCompany || ''}
                    onChange={(e) => handleInputChange('currentCompany', e.target.value)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Last Company</label>
                  <input
                    type="text"
                    value={editedCandidate.lastCompany || ''}
                    onChange={(e) => handleInputChange('lastCompany', e.target.value)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                    placeholder="For non-working candidates"
                  />
                </div>
              </div>
            )}

            {/* Compensation Section */}
            {activeEditSection === 'compensation' && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-gray-700 mb-4">Compensation</h3>
                
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Current CTC (₹)</label>
                  <input
                    type="number"
                    value={editedCandidate.ctc?.current || 0}
                    onChange={(e) => handleNestedInputChange('ctc', 'current', parseFloat(e.target.value) || 0)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Expected CTC (₹L)</label>
                  <input
                    type="number"
                    value={editedCandidate.ctc?.expected || 0}
                    onChange={(e) => handleNestedInputChange('ctc', 'expected', parseFloat(e.target.value) || 0)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Last CTC (₹)</label>
                  <input
                    type="text"
                    value={editedCandidate.lastCTC || ''}
                    onChange={(e) => handleInputChange('lastCTC', e.target.value)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                    placeholder="For non-working candidates"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Notice Period</label>
                  <select
                    value={editedCandidate.noticePeriod}
                    onChange={(e) => handleInputChange('noticePeriod', e.target.value)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  >
                    <option value="Immediate">Immediate</option>
                    <option value="15 Days">15 Days</option>
                    <option value="1 Month">1 Month</option>
                    <option value="2 Months">2 Months</option>
                    <option value="3 Months">3 Months</option>
                  </select>
                </div>
              </div>
            )}

            {/* Personal Details Section */}
            {activeEditSection === 'personal' && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-gray-700 mb-4">Personal Details</h3>
                
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Gender</label>
                  <select
                    value={editedCandidate.gender || ''}
                    onChange={(e) => handleInputChange('gender', e.target.value)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  >
                    <option value="">Select Gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Marital Status</label>
                  <select
                    value={editedCandidate.maritalStatus || ''}
                    onChange={(e) => handleInputChange('maritalStatus', e.target.value)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  >
                    <option value="">Select Status</option>
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Work Mode</label>
                  <select
                    value={editedCandidate.workMode || ''}
                    onChange={(e) => handleInputChange('workMode', e.target.value)}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  >
                    <option value="">Select Mode</option>
                    <option value="Work from Office">Work from Office</option>
                    <option value="Work from Home">Work from Home</option>
                    <option value="Hybrid">Hybrid</option>
                  </select>
                </div>
              </div>
            )}

            {/* Employment Status Section */}
            {activeEditSection === 'employment' && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-gray-700 mb-4">Employment Status</h3>
                
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Currently Working</label>
                  <select
                    value={editedCandidate.currentlyWorking || editedCandidate.currentlyEmployed || ''}
                    onChange={(e) => {
                      handleInputChange('currentlyWorking', e.target.value);
                      handleInputChange('currentlyEmployed', e.target.value);
                    }}
                    className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  >
                    <option value="">Select Status</option>
                    <option value="Yes">Yes</option>
                    <option value="yes">Yes</option>
                    <option value="No">No</option>
                    <option value="no">No</option>
                  </select>
                </div>

                {(editedCandidate.currentlyWorking === 'Yes' || editedCandidate.currentlyWorking === 'yes') && (
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-2">Last Working Day</label>
                    <input
                      type="date"
                      value={editedCandidate.lastWorkingDay || ''}
                      onChange={(e) => handleInputChange('lastWorkingDay', e.target.value)}
                      className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                    />
                  </div>
                )}

                {(editedCandidate.currentlyWorking === 'No' || editedCandidate.currentlyWorking === 'no') && (
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-2">Earliest Joining Date</label>
                    <input
                      type="date"
                      value={editedCandidate.joiningDate || ''}
                      onChange={(e) => handleInputChange('joiningDate', e.target.value)}
                      className="w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Skills Section */}
            {activeEditSection === 'skills' && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-gray-700 mb-4">Key Skills</h3>
                
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">Skills (comma-separated)</label>
                  <textarea
                    value={(editedCandidate.skills || []).join(', ')}
                    onChange={(e) => handleInputChange('skills', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                    className="w-full h-24 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm resize-none"
                    placeholder="React, JavaScript, Node.js"
                  />
                </div>
              </div>
            )}
            </div>
          </div>

          {/* Drawer Footer */}
          <div className="sticky bottom-0 bg-white border-t border-gray-200 px-6 py-4 flex gap-3">
            <button
              onClick={handleCloseDrawer}
              className="flex-1 h-11 px-4 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="flex-1 h-11 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
        </>
      )}
    </div>
  );
};

export default CandidateProfileRedesigned;
