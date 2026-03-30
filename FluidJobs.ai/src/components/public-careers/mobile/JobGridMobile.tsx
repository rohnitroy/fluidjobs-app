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
  const [heroImage, setHeroImage] = useState<string>('')

  useEffect(() => {
    // Fetch random office/workspace image from Unsplash
    const fetchHeroImage = async () => {
      try {
        const topics = ['office', 'workspace', 'coworking', 'business', 'desk']
        const randomTopic = topics[Math.floor(Math.random() * topics.length)]
        const response = await fetch(
          `https://source.unsplash.com/800x300/?${randomTopic},professional`
        )
        setHeroImage(response.url)
      } catch (err) {
        setHeroImage('https://images.unsplash.com/photo-1497366216548-37526070297c?w=800&h=300&fit=crop')
      }
    }

    fetchHeroImage()
  }, [])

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
