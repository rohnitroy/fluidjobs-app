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
  image?: string
}

const DEFAULT_JOB_IMAGE = 'https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?w=400&h=250&fit=crop'

const API_BASE_URL = (process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000') + '/api'

const JobGridMobile: React.FC = () => {
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchPublishedJobs = async () => {
      try {
        setLoading(true)
        const response = await fetch(`${API_BASE_URL}/jobs-enhanced/published`)
        const data = await response.json()

        if (data.success && data.jobs) {
          const formatted: Job[] = data.jobs.map((job: any) => {
            const minSalary = job.min_salary ? (job.min_salary / 100000).toFixed(1) : null
            const maxSalary = job.max_salary ? (job.max_salary / 100000).toFixed(1) : null
            const ctc = minSalary && maxSalary ? `Rs.${minSalary}L-Rs.${maxSalary}L` : 'Not Specified'

            return {
              id: job.id || job.job_id,
              postedDate: job.created_at
                ? new Date(job.created_at).toLocaleDateString('en-GB')
                : new Date().toLocaleDateString('en-GB'),
              title: job.job_title || job.title,
              jobType: job.workplace || job.job_type || 'Full-Time',
              jobMode: job.mode_of_job || 'On-site',
              location: Array.isArray(job.locations)
                ? job.locations.join(', ')
                : typeof job.locations === 'string'
                  ? job.locations.replace(/[{}"]/g, '').split(',').map((l: string) => l.trim()).join(', ')
                  : 'Remote',
              ctc,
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
      {/* Modern Hero Section - Mobile */}
      <div className="careers-hero-mobile">
        <div className="hero-background-mobile">
          <img 
            src="https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=800&h=400&fit=crop" 
            alt="Join our team"
            className="hero-image-mobile"
          />
          <div className="hero-overlay-mobile"></div>
        </div>
        <div className="hero-content-mobile">
          <h1 className="hero-title-mobile">Join Our Team</h1>
          <p className="hero-subtitle-mobile">Build the future with FluidJobs.ai</p>
          <div className="hero-badge-mobile">
            <span className="badge-number">{jobs.length}+</span>
            <span className="badge-text">Open Positions</span>
          </div>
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
