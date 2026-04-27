import React, { useState, useEffect } from 'react'
import JobCardMobile from './JobCardMobile'
import './JobGridMobile.css'

interface Job {
  id: number
  postedDate: string
  title: string
  jobType: string
  jobMode: string
  location: string
  ctc: string
  showCtc: boolean
  image?: string
}

const DEFAULT_JOB_IMAGE = 'https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?w=400&h=250&fit=crop'

const API_BASE_URL = (process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000') + '/api'

const JobGridMobile: React.FC = () => {
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [heroImage, setHeroImage] = useState<string>('')

  useEffect(() => {
    // Use a static hero image to avoid CORS issues
    const heroImages = [
      'https://images.unsplash.com/photo-1497366216548-37526070297c?w=800&h=300&fit=crop',
      'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=800&h=300&fit=crop',
      'https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=800&h=300&fit=crop'
    ]
    const randomImage = heroImages[Math.floor(Math.random() * heroImages.length)]
    setHeroImage(randomImage)
  }, [])

  useEffect(() => {
    const fetchPublishedJobs = async () => {
      try {
        setLoading(true)
        const response = await fetch(`${API_BASE_URL}/jobs-enhanced/published`)
        const data = await response.json()

        if (data.success && data.jobs) {
          const formatted: Job[] = data.jobs.map((job: any) => {
            const minSalary = (job.minSalary || job.min_salary) ? ((job.minSalary || job.min_salary) / 100000).toFixed(1) : null
            const maxSalary = (job.maxSalary || job.max_salary) ? ((job.maxSalary || job.max_salary) / 100000).toFixed(1) : null
            const ctc = minSalary ? (maxSalary ? `INR ${minSalary}LPA - INR ${maxSalary}LPA` : `INR ${minSalary}LPA+`) : ''

            const rawLocations = job.locations || job.location
            const location = Array.isArray(rawLocations)
              ? rawLocations.join(', ')
              : typeof rawLocations === 'string'
                ? rawLocations.replace(/[{}"]/g, '').split(',').map((l: string) => l.trim()).filter(Boolean).join(', ')
                : 'Not Specified'

            const rawDate = job.postedDate || job.created_at || ''
            const parsedDate = rawDate ? new Date(rawDate) : null
            const formattedDate = parsedDate && !isNaN(parsedDate.getTime())
              ? parsedDate.toLocaleDateString('en-GB')
              : new Date().toLocaleDateString('en-GB')

            return {
              id: job.id || job.job_id,
              postedDate: formattedDate,
              title: job.job_title || job.title,
              jobType: job.workplace || job.job_type || 'Full-Time',
              jobMode: job.modeOfJob || job.mode_of_job || 'On-site',
              location: location || 'Not Specified',
              ctc: ctc || '',
              showCtc: job.showSalaryToCandidate === true || job.show_salary_to_candidate === true,
              image: job.selectedImage || job.selected_image || DEFAULT_JOB_IMAGE
            }
          })
          setJobs(formatted)
        }
      } catch (err) {
        console.error('Error fetching published jobs:', err)
        setError('Failed to load job openings.')
      } finally {
        setLoading(false)
      }
    }

    fetchPublishedJobs()

    // Re-fetch when job status changes (dispatched from JobSettings)
    const handleJobStatusChange = () => {
      console.log('Job status changed, refreshing published jobs...')
      fetchPublishedJobs()
    }
    window.addEventListener('jobStatusChanged', handleJobStatusChange)

    return () => {
      window.removeEventListener('jobStatusChanged', handleJobStatusChange)
    }
  }, [])

  if (loading) {
    return (
      <div className="job-grid-loading-mobile">
        <div className="branded-loader-mobile">
          <div className="loader-logo-mobile">FluidJobs.ai</div>
          <div className="loader-progress-mobile">
            <div className="loader-progress-bar-mobile"></div>
          </div>
        </div>
      </div>
    )
  }

  if (error || jobs.length === 0) {
    return (
      <div className="job-grid-mobile" style={{ textAlign: 'center', padding: '40px 20px', color: '#6b7280' }}>
        <p>{error || 'No job openings available at the moment.'}</p>
      </div>
    )
  }

  return (
    <>
      {/* Simplified Hero Section - Mobile */}
      <div className="careers-hero-mobile">
        <div className="hero-background-mobile">
          {heroImage && (
            <img 
              src={heroImage}
              alt="Office workspace"
              className="hero-image-mobile"
              loading="eager"
            />
          )}
          <div className="hero-overlay-mobile"></div>
        </div>
        <div className="hero-content-mobile">
          <h1 className="hero-title-simple-mobile">JOIN FLUID.LIVE</h1>
        </div>
      </div>

      <div className="job-grid-mobile">
        {jobs.map(job => (
          <JobCardMobile key={job.id} job={job} />
        ))}
      </div>
    </>
  )
}

export default JobGridMobile
