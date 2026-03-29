import React, { useState, useEffect } from 'react'
import JobCard from './JobCard'
import './JobGrid.css'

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

const JobGrid: React.FC = () => {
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
            const minSalary = (job.minSalary || job.min_salary) ? ((job.minSalary || job.min_salary) / 100000).toFixed(1) : null
            const maxSalary = (job.maxSalary || job.max_salary) ? ((job.maxSalary || job.max_salary) / 100000).toFixed(1) : null
            const ctc = minSalary ? (maxSalary ? `INR ${minSalary}LPA - INR ${maxSalary}LPA` : `INR ${minSalary}LPA+`) : null

            const rawLocations = job.locations || job.location
            const location = Array.isArray(rawLocations)
              ? rawLocations.join(', ')
              : typeof rawLocations === 'string'
                ? rawLocations.replace(/[{}"]/g, '').split(',').map((l: string) => l.trim()).filter(Boolean).join(', ')
                : ''

            const rawDate = job.postedDate || job.created_at || '';
            const parsedDate = rawDate ? new Date(rawDate) : null;
            const formattedDate = parsedDate && !isNaN(parsedDate.getTime())
              ? parsedDate.toLocaleDateString('en-GB') // DD/MM/YYYY
              : '';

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
        setError('Failed to load job openings. Please try again later.')
      } finally {
        setLoading(false)
      }
    }

    fetchPublishedJobs()

    // Re-fetch when tab becomes visible (handles status changes from admin)
    const handleVisibility = () => {
      if (!document.hidden) fetchPublishedJobs()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [])

  if (loading) {
    return (
      <div className="job-grid-container">
        <div className="job-grid-hero">
          <h1>Open Positions</h1>
          <p>We're hiring at FluidLive — join a team building the future of work.</p>
        </div>
        <div className="job-grid-loading">
          <div className="spinner" />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="job-grid-container">
        <div className="job-grid-hero">
          <h1>Open Positions</h1>
          <p>We're hiring at FluidLive — join a team building the future of work.</p>
        </div>
        <div className="job-grid-empty">
          <p>{error}</p>
        </div>
      </div>
    )
  }

  if (jobs.length === 0) {
    return (
      <div className="job-grid-container">
        <div className="job-grid-hero">
          <h1>Open Positions</h1>
          <p>We're hiring at FluidLive — join a team building the future of work.</p>
        </div>
        <div className="job-grid-empty">
          <p>No job openings available at the moment. Check back soon!</p>
        </div>
      </div>
    )
  }

  return (
    <div className="job-grid-container">
      <div className="job-grid-hero">
        <h1>Open Positions</h1>
        <p>We're hiring at FluidLive — join a team building the future of work.</p>
      </div>
      <div className="job-grid">
        {jobs.map(job => (
          <JobCard key={job.id} job={job} />
        ))}
      </div>
    </div>
  )
}

export default JobGrid
