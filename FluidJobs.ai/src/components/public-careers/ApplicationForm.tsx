import React, { useState, useCallback, useRef, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import CustomSelect from './CustomSelect'
import CountryCodePicker from './CountryCodePicker'
import { jobService } from '../../services/jobService'
import { locationService } from '../../services/locationService'
import SuccessToast from '../SuccessToast'
import './ApplicationForm.css'

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

// Validation helpers
const validateEmail = (email: string): string => {
  if (!email) return 'Email is required';
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!re.test(email)) return 'Please enter a valid email address (e.g. name@example.com)';
  return '';
};

const validatePhone = (phone: string): string => {
  if (!phone) return 'Phone number is required';
  const digits = phone.replace(/\D/g, '');
  if (digits.length !== 10) return 'Phone number must be exactly 10 digits';
  // Reject obviously fake numbers: all same digit, sequential
  if (/^(\d)\1{9}$/.test(digits)) return 'Please enter a valid phone number';
  if (digits === '1234567890' || digits === '0987654321') return 'Please enter a valid phone number';
  return '';
};

const validateCTC = (ctc: string): string => {
  if (!ctc) return '';
  const digits = ctc.replace(/[^0-9]/g, '');
  if (!digits) return 'CTC must be a valid number';
  const num = parseInt(digits, 10);
  if (num <= 0) return 'CTC must be greater than 0';
  if (num > 999999999) return 'CTC value seems too high';
  return '';
};

// Format number as Indian currency (e.g. 350000 → 3,50,000)
const formatIndianCurrency = (value: string): string => {
  const digits = value.replace(/[^0-9]/g, '');
  if (!digits) return '';
  const num = parseInt(digits, 10);
  return num.toLocaleString('en-IN');
};

const parseIndianCurrency = (value: string): string => value.replace(/[^0-9]/g, '');

interface RejectionWarning {
  candidateName: string;
  email: string;
  phone: string;
  rejectedAt: string;
  remainingDays: number;
  message: string;
}

interface ApplicationFormProps {
  onClose: () => void
  isGeneralApplication?: boolean
}

const ApplicationForm: React.FC<ApplicationFormProps> = ({ onClose, isGeneralApplication = false }) => {
  const { id: routeJobId } = useParams()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [rejectionWarning, setRejectionWarning] = useState<RejectionWarning | null>(null)
  const [countryCode, setCountryCode] = useState('+91')
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; phone?: string }>({})
  const [cityInput, setCityInput] = useState('')
  const [showCitySuggestions, setShowCitySuggestions] = useState(false)
  const [citySuggestions, setCitySuggestions] = useState<string[]>([])
  const [loadingCities, setLoadingCities] = useState(false)
  const [currentStep, setCurrentStep] = useState(1)
  const [slideDirection, setSlideDirection] = useState<'left' | 'right'>('right')
  const [showSuccessToast, setShowSuccessToast] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const cityRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (cityRef.current && !cityRef.current.contains(e.target as Node)) setShowCitySuggestions(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // Load city suggestions when user types
  useEffect(() => {
    if (!cityInput || cityInput.length < 1) {
      setCitySuggestions([])
      return
    }

    const loadCities = async () => {
      setLoadingCities(true)
      try {
        const suggestions = await locationService.searchLocations(cityInput)
        setCitySuggestions(suggestions.slice(0, 10))
      } catch (error) {
        console.error('Error loading city suggestions:', error)
        setCitySuggestions([])
      } finally {
        setLoadingCities(false)
      }
    }

    const timer = setTimeout(loadCities, 300)
    return () => clearTimeout(timer)
  }, [cityInput])

  const goToStep = (step: number) => {
    if (step < currentStep) {
      setSlideDirection('left')
    } else {
      setSlideDirection('right')
    }
    setCurrentStep(step)
  }

  const handleNext = () => {
    // Validate current step before moving to next
    if (currentStep === 1) {
      // Step 1: Personal Information validation
      if (!formData.fullName.trim()) {
        alert('Please enter your full name');
        return;
      }
      if (!formData.phone.trim()) {
        alert('Please enter your phone number');
        return;
      }
      const phoneErr = validatePhone(formData.phone);
      if (phoneErr) {
        setFieldErrors(prev => ({ ...prev, phone: phoneErr }));
        alert(phoneErr);
        return;
      }
      if (!formData.email.trim()) {
        alert('Please enter your email address');
        return;
      }
      const emailErr = validateEmail(formData.email);
      if (emailErr) {
        setFieldErrors(prev => ({ ...prev, email: emailErr }));
        alert(emailErr);
        return;
      }
      if (!formData.gender) {
        alert('Please select your gender');
        return;
      }
      if (!formData.maritalStatus) {
        alert('Please select your marital status');
        return;
      }
    } else if (currentStep === 2) {
      // Step 2: Experience Details validation
      if (isGeneralApplication && !formData.jobProfile.trim()) {
        alert('Please enter the job profile you are applying for');
        return;
      }
      if (!formData.experience) {
        alert('Please enter your work experience');
        return;
      }
      if (!formData.currentlyWorking) {
        alert('Please select if you are currently working');
        return;
      }
      
      // Conditional validation based on currently working status
      if (formData.currentlyWorking === 'yes') {
        if (!formData.currentCompany.trim()) {
          alert('Please enter your current company name');
          return;
        }
        if (!formData.noticePeriod) {
          alert('Please select your notice period');
          return;
        }
        if (!formData.currentCTC.trim()) {
          alert('Please enter your current CTC');
          return;
        }
      } else if (formData.currentlyWorking === 'no') {
        if (!formData.lastCompany.trim()) {
          alert('Please enter your last company name');
          return;
        }
        if (!formData.joiningDate) {
          alert('Please select your earliest joining date');
          return;
        }
        if (!formData.lastCTC.trim()) {
          alert('Please enter your last CTC');
          return;
        }
      }
      
      if (!formData.expectedCTC.trim()) {
        alert('Please enter your expected CTC');
        return;
      }
    }
    
    // If all validations pass, move to next step
    if (currentStep < 3) {
      setSlideDirection('right')
      setCurrentStep(currentStep + 1)
    }
  }

  const handlePrevious = () => {
    if (currentStep > 1) {
      setSlideDirection('left')
      setCurrentStep(currentStep - 1)
    }
  }

  const [formData, setFormData] = useState({
    fullName: '',
    phone: '',
    email: '',
    gender: '',
    maritalStatus: '',
    linkedinUrl: '',
    jobProfile: '',
    experience: '',
    currentlyWorking: '',
    expectedCTC: '',
    currentCity: '',
    workMode: '',
    cv: null as File | null,
    currentCompany: '',
    noticePeriod: '',
    currentCTC: '',
    lastCompany: '',
    joiningDate: '',
    lastCTC: ''
  })

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement> | { target: { name: string; value: string } }) => {
    const { name, value } = e.target
    // Strip non-digits and cap at 10 for phone field
    const sanitized = name === 'phone' ? value.replace(/\D/g, '').slice(0, 10) : value
    setFormData(prev => ({ ...prev, [name]: sanitized }))
    if (name === 'email' || name === 'phone') {
      setFieldErrors(prev => ({ ...prev, [name]: '' }))
    }
  }

  const handleCTCChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    const formatted = formatIndianCurrency(value)
    setFormData(prev => ({ ...prev, [name]: formatted }))
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const maxSize = 10 * 1024 * 1024; // 10MB
      
      if (file.size > maxSize) {
        alert('File size must be less than 10MB. Your file is ' + (file.size / (1024 * 1024)).toFixed(2) + 'MB');
        e.target.value = '';
        return;
      }
      
      const validTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
      if (!validTypes.includes(file.type)) {
        alert('Only PDF, DOC, and DOCX files are allowed');
        e.target.value = '';
        return;
      }
      
      setFormData(prev => ({ ...prev, cv: file }))
    }
  }

  const checkRejectionStatus = useCallback(async (email: string, phone: string) => {
    if (!routeJobId || isGeneralApplication) return;
    if (!email && !phone) return;
    try {
      const res = await fetch(`${BACKEND_URL}/api/job-applications/check-rejected`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: routeJobId, email, phone })
      });
      const data = await res.json();
      if (data.isRejected) {
        setRejectionWarning(data);
      } else {
        setRejectionWarning(null);
      }
    } catch (err) {
      console.warn('[checkRejectionStatus] Error:', err);
      // Fail silently but don't block submission
    }
  }, [routeJobId, isGeneralApplication]);

  const handleEmailBlur = () => {
    const err = validateEmail(formData.email);
    setFieldErrors(prev => ({ ...prev, email: err }));
    if (!err) checkRejectionStatus(formData.email, `${countryCode}${formData.phone}`);
  };

  const handlePhoneBlur = () => {
    const err = validatePhone(formData.phone);
    setFieldErrors(prev => ({ ...prev, phone: err }));
    if (!err) checkRejectionStatus(formData.email, `${countryCode}${formData.phone}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validate Step 3 fields before submission
    if (!formData.currentCity.trim()) {
      alert('Please enter your current city');
      return;
    }
    if (!formData.workMode) {
      alert('Please select your work mode');
      return;
    }
    if (!formData.cv) {
      alert('Please upload your CV');
      return;
    }

    // Run all validations before submit
    const emailErr = validateEmail(formData.email);
    const phoneErr = validatePhone(formData.phone);
    const currentCTCErr = formData.currentlyWorking === 'yes' ? validateCTC(formData.currentCTC) : '';
    const lastCTCErr = formData.currentlyWorking === 'no' ? validateCTC(formData.lastCTC) : '';
    const expectedCTCErr = validateCTC(formData.expectedCTC);
    
    setFieldErrors({ email: emailErr, phone: phoneErr });
    
    if (emailErr) {
      alert(emailErr);
      return;
    }
    if (phoneErr) {
      alert(phoneErr);
      return;
    }
    if (currentCTCErr) {
      alert('Current CTC: ' + currentCTCErr);
      return;
    }
    if (lastCTCErr) {
      alert('Last CTC: ' + lastCTCErr);
      return;
    }
    if (expectedCTCErr) {
      alert('Expected CTC: ' + expectedCTCErr);
      return;
    }

    // Check rejection status one more time before submission
    if (routeJobId && !isGeneralApplication) {
      const fullPhone = `${countryCode}${formData.phone.replace(/\s/g, '')}`;
      await checkRejectionStatus(formData.email, fullPhone);
    }

    if (rejectionWarning) {
      alert(`Cannot submit: ${rejectionWarning.message}`)
      return
    }

    setIsSubmitting(true)
    try {
      // Combine country code + phone number for storage
      const fullPhone = `${countryCode}${formData.phone.replace(/\s/g, '')}`;
      const response = await jobService.publicApply(routeJobId, {
        ...formData,
        phone: fullPhone,
        currentCTC: parseIndianCurrency(formData.currentCTC),
        lastCTC: parseIndianCurrency(formData.lastCTC),
        expectedCTC: parseIndianCurrency(formData.expectedCTC),
      })

      if (response.success) {
        setSuccessMessage('Your application has been submitted successfully! We will review your profile and get in touch.')
        setShowSuccessToast(true)
        // Close form after toast auto-dismisses (5 seconds)
        setTimeout(() => {
          onClose()
        }, 5000)
      } else {
        alert(response.message || 'Failed to submit application. Please try again.')
      }
    } catch (err) {
      console.error('Submission error:', err)
      alert('An error occurred while submitting your application. Please check your connection and try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const genderOptions = [
    { value: 'male', label: 'Male' },
    { value: 'female', label: 'Female' },
    { value: 'other', label: 'Other' }
  ]

  const maritalStatusOptions = [
    { value: 'single', label: 'Single' },
    { value: 'married', label: 'Married' }
  ]

  const noticePeriodOptions = [
    { value: 'immediate', label: 'Immediate' },
    { value: '15-days', label: '15 Days' },
    { value: '1-month', label: '1 Month' },
    { value: '2-months', label: '2 Months' },
    { value: '3-months', label: '3 Months' }
  ]

  const workModeOptions = [
    { value: 'work-from-office', label: 'Work from Office' },
    { value: 'work-from-home', label: 'Work from Home' },
    { value: 'hybrid', label: 'Hybrid' }
  ]

  const selectedCountry = undefined; // unused — CountryCodePicker handles display

  return (
    <>
      {/* Success Toast */}
      {showSuccessToast && (
        <SuccessToast
          message={successMessage}
          onClose={() => setShowSuccessToast(false)}
          duration={5000}
        />
      )}
      
      <div className="application-form-container">
      {/* 3-Step Progress Indicator */}
      <div className="form-progress">
        <div 
          className={`progress-step ${currentStep >= 1 ? 'active' : ''} ${currentStep > 1 ? 'completed' : ''}`}
          onClick={() => goToStep(1)}
          style={{ cursor: 'pointer' }}
        >
          <div className="progress-dot">{currentStep > 1 ? '✓' : '1'}</div>
          <span className="progress-label">Personal Information</span>
        </div>
        <div className={`progress-connector ${currentStep > 1 ? 'completed' : ''}`}></div>
        <div 
          className={`progress-step ${currentStep >= 2 ? 'active' : ''} ${currentStep > 2 ? 'completed' : ''}`}
          onClick={() => currentStep > 1 && goToStep(2)}
          style={{ cursor: currentStep > 1 ? 'pointer' : 'not-allowed', opacity: currentStep > 1 ? 1 : 0.5 }}
        >
          <div className="progress-dot">{currentStep > 2 ? '✓' : '2'}</div>
          <span className="progress-label">Experience Details</span>
        </div>
        <div className={`progress-connector ${currentStep > 2 ? 'completed' : ''}`}></div>
        <div 
          className={`progress-step ${currentStep >= 3 ? 'active' : ''}`}
          onClick={() => currentStep > 2 && goToStep(3)}
          style={{ cursor: currentStep > 2 ? 'pointer' : 'not-allowed', opacity: currentStep > 2 ? 1 : 0.5 }}
        >
          <div className="progress-dot">3</div>
          <span className="progress-label">Workability Assessment</span>
        </div>
      </div>

      {/* Rejection warning banner */}
      {rejectionWarning && (
        <div style={{
          background: '#fef2f2',
          border: '1px solid #fca5a5',
          borderRadius: '8px',
          padding: '12px 16px',
          marginBottom: '16px',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '10px'
        }}>
          <span style={{ fontSize: '18px', flexShrink: 0 }}>⚠️</span>
          <div>
            <p style={{ fontWeight: 600, color: '#dc2626', margin: '0 0 4px 0', fontSize: '14px' }}>
              Candidate Previously Rejected
            </p>
            <p style={{ color: '#7f1d1d', margin: 0, fontSize: '13px', lineHeight: '1.5' }}>
              <strong>{rejectionWarning.candidateName}</strong> ({rejectionWarning.email || rejectionWarning.phone}) was rejected for this position and is in a 6-month cooldown period.
              <br />
              <strong>{rejectionWarning.remainingDays} day(s)</strong> remaining before re-application is allowed.
            </p>
          </div>
        </div>
      )}

      <form className="application-form" onSubmit={handleSubmit}>
        <div className={`form-step-container slide-${slideDirection}`} key={currentStep}>
          {/* Step 1: Personal Information */}
          {currentStep === 1 && (
            <div className="form-section">
              <h3 className="form-section-title">1. Personal Information</h3>
              <div className="form-grid">
            <div className="form-group">
              <label htmlFor="fullName">Full Name *</label>
              <input
                type="text"
                id="fullName"
                name="fullName"
                value={formData.fullName}
                onChange={handleChange}
                required
                placeholder="Enter your full name"
              />
            </div>

            {/* Phone with country code */}
            <div className="form-group">
              <label htmlFor="phone">Phone No *</label>
              <div className={`phone-input-wrapper${fieldErrors.phone ? ' has-error' : ''}`}>
                <CountryCodePicker
                  value={countryCode}
                  onChange={setCountryCode}
                  hasError={!!fieldErrors.phone}
                />
                <input
                  type="tel"
                  id="phone"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  onBlur={handlePhoneBlur}
                  required
                  placeholder="10-digit number"
                  maxLength={10}
                />
              </div>
              {fieldErrors.phone && <span className="field-error">{fieldErrors.phone}</span>}
            </div>

            {/* Email with validation */}
            <div className="form-group">
              <label htmlFor="email">Email *</label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                onBlur={handleEmailBlur}
                required
                placeholder="Enter your email"
                className={fieldErrors.email ? 'input-error' : ''}
              />
              {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="gender">Gender *</label>
              <CustomSelect
                id="gender"
                name="gender"
                value={formData.gender}
                onChange={handleChange}
                options={genderOptions}
                placeholder="Select Gender"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="maritalStatus">Marital Status *</label>
              <CustomSelect
                id="maritalStatus"
                name="maritalStatus"
                value={formData.maritalStatus}
                onChange={handleChange}
                options={maritalStatusOptions}
                placeholder="Select Status"
                required
              />
            </div>
            <div className="form-group form-group-full">
              <label htmlFor="linkedinUrl">LinkedIn Profile URL</label>
              <input
                type="url"
                id="linkedinUrl"
                name="linkedinUrl"
                value={formData.linkedinUrl}
                onChange={handleChange}
                placeholder="https://www.linkedin.com/in/your-profile"
                className="linkedin-input"
              />
            </div>
          </div>
            </div>
          )}

          {/* Step 2: Experience Details */}
          {currentStep === 2 && (
            <div className="form-section">
              <h3 className="form-section-title">2. Experience Details</h3>
              <div className="form-grid">
            {isGeneralApplication && (
              <div className="form-group form-group-full">
                <label htmlFor="jobProfile">Job Profile Applying for? *</label>
                <input
                  type="text"
                  id="jobProfile"
                  name="jobProfile"
                  value={formData.jobProfile}
                  onChange={handleChange}
                  required
                  placeholder="Enter the job profile you're applying for"
                />
              </div>
            )}
            <div className="form-group">
              <label htmlFor="experience">Your total work experience relevant to the profile applied for? (in years) *</label>
              <input
                type="number"
                id="experience"
                name="experience"
                value={formData.experience}
                onChange={handleChange}
                required
                placeholder="e.g. 3"
                min="0"
                step="0.5"
              />
            </div>
            <div className="form-group">
              <label htmlFor="currentlyWorking">Are you currently working anywhere? *</label>
              <div className="radio-group">
                <label className="radio-option">
                  <input type="radio" name="currentlyWorking" value="yes" checked={formData.currentlyWorking === 'yes'} onChange={handleChange} required />
                  <span>Yes</span>
                </label>
                <label className="radio-option">
                  <input type="radio" name="currentlyWorking" value="no" checked={formData.currentlyWorking === 'no'} onChange={handleChange} required />
                  <span>No</span>
                </label>
              </div>
            </div>

            {formData.currentlyWorking === 'yes' && (
              <>
                <div className="form-group">
                  <label htmlFor="currentCompany">What is the name of your current company or organisation? *</label>
                  <input type="text" id="currentCompany" name="currentCompany" value={formData.currentCompany} onChange={handleChange} required placeholder="Enter your current company name" />
                </div>
                <div className="form-group">
                  <label htmlFor="noticePeriod">What is your notice period with the current organisation? *</label>
                  <CustomSelect id="noticePeriod" name="noticePeriod" value={formData.noticePeriod} onChange={handleChange} options={noticePeriodOptions} placeholder="Select Notice Period" required />
                </div>
                <div className="form-group form-group-full">
                  <label htmlFor="currentCTC">What is your current Annual CTC package? *</label>
                  <input type="text" id="currentCTC" name="currentCTC" value={formData.currentCTC} onChange={handleCTCChange} required placeholder="Full value CTC per year in INR e.g. 3,50,000 | Do not write 3.5" />
                </div>
              </>
            )}

            {formData.currentlyWorking === 'no' && (
              <>
                <div className="form-group form-group-full">
                  <label htmlFor="lastCompany">What is the name of your last company or organisation? *</label>
                  <input type="text" id="lastCompany" name="lastCompany" value={formData.lastCompany} onChange={handleChange} required placeholder="Enter your last company name" />
                </div>
                <div className="form-group form-group-full">
                  <label htmlFor="joiningDate">Earliest Date by which you can join Fluid.Live? (if you are selected through interview process) *</label>
                  <input type="date" id="joiningDate" name="joiningDate" value={formData.joiningDate} onChange={handleChange} required />
                </div>
                <div className="form-group form-group-full">
                  <label htmlFor="lastCTC">What was your Annual CTC package in last job? *</label>
                  <input type="text" id="lastCTC" name="lastCTC" value={formData.lastCTC} onChange={handleCTCChange} required placeholder="Full value CTC per year in INR e.g. 3,50,000 | Do not write 3.5" />
                </div>
              </>
            )}

            <div className="form-group form-group-full">
              <label htmlFor="expectedCTC">What is your expected Annual CTC package in new job? *</label>
              <input type="text" id="expectedCTC" name="expectedCTC" value={formData.expectedCTC} onChange={handleCTCChange} required placeholder="Full value CTC per year in INR e.g. 3,50,000 | Do not write 3.5" />
            </div>
          </div>
            </div>
          )}

          {/* Step 3: Workability Assessment */}
          {currentStep === 3 && (
            <div className="form-section">
              <h3 className="form-section-title">3. Workability Assessment</h3>
              <div className="form-grid">
            <div className="form-group">
              <label htmlFor="currentCity">Which city are you currently in? *</label>
              <div ref={cityRef} style={{ position: 'relative' }}>
                <input
                  type="text"
                  id="currentCity"
                  name="currentCity"
                  value={formData.currentCity}
                  onChange={(e) => {
                    const val = e.target.value
                    setFormData(prev => ({ ...prev, currentCity: val }))
                    setCityInput(val)
                    setShowCitySuggestions(true)
                  }}
                  onFocus={() => setShowCitySuggestions(true)}
                  required
                  placeholder="Enter your current city"
                  autoComplete="off"
                />
                {showCitySuggestions && cityInput && (
                  <div style={{
                    position: 'absolute', zIndex: 50, width: '100%', background: '#fff',
                    border: '1px solid #d1d5db', borderRadius: '6px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                    maxHeight: '200px', overflowY: 'auto', marginTop: '2px'
                  }}>
                    {loadingCities ? (
                      <div style={{ padding: '8px 12px', textAlign: 'center', color: '#9ca3af', fontSize: '14px' }}>
                        Loading cities...
                      </div>
                    ) : citySuggestions.length === 0 ? (
                      <div style={{ padding: '8px 12px', textAlign: 'center', color: '#9ca3af', fontSize: '14px' }}>
                        No cities found
                      </div>
                    ) : (
                      citySuggestions.map(city => (
                        <div
                          key={city}
                          onMouseDown={() => {
                            setFormData(prev => ({ ...prev, currentCity: city }))
                            setCityInput(city)
                            setShowCitySuggestions(false)
                          }}
                          style={{ padding: '8px 12px', cursor: 'pointer', fontSize: '14px' }}
                          onMouseEnter={e => (e.currentTarget.style.background = '#f3f4f6')}
                          onMouseLeave={e => (e.currentTarget.style.background = '#fff')}
                        >
                          {city}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="workMode">Your Work Mode in your current job/last job *</label>
              <CustomSelect id="workMode" name="workMode" value={formData.workMode} onChange={handleChange} options={workModeOptions} placeholder="Select Work Mode" required />
            </div>
            <div className="form-group form-group-full">
              <label htmlFor="cv">Please Upload Your CV *</label>
              <input type="file" id="cv" name="cv" onChange={handleFileChange} required accept=".pdf,.doc,.docx" className="file-input" />
              {formData.cv && <span className="file-name">{formData.cv.name}</span>}
            </div>
          </div>
            </div>
          )}
        </div>

        {/* Navigation Buttons */}
        <div className="form-navigation">
          {currentStep > 1 && (
            <button type="button" className="nav-button prev-button" onClick={handlePrevious}>
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 16L6 10L12 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Previous
            </button>
          )}
          {currentStep < 3 ? (
            <button type="button" className="nav-button next-button" onClick={handleNext}>
              Next
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M8 4L14 10L8 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ) : (
            <button type="submit" className="nav-button submit-button" disabled={isSubmitting || !!rejectionWarning}>
              {isSubmitting ? 'Submitting...' : 'Submit Application'}
            </button>
          )}
        </div>

        <div className="form-actions-mobile">
          <button type="button" className="cancel-button" onClick={onClose} disabled={isSubmitting}>Cancel</button>
        </div>
      </form>
    </div>
    </>
  )
}

export default ApplicationForm
