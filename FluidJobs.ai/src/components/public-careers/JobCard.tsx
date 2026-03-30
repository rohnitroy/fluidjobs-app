import React from 'react'
import { Link } from 'react-router-dom'
import { createJobSlug } from '../../utils/jobSlugUtils'
import './JobCard.css'

interface JobCardProps {
  job: {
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
}

const DEFAULT_IMAGE = 'https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?w=400&h=250&fit=crop'

const JobCard: React.FC<JobCardProps> = ({ job }) => {
  return (
    <div className="job-card">
      <div className="job-image-placeholder">
        <img
          src={job.image || DEFAULT_IMAGE}
          alt={job.title}
          onError={(e) => { (e.target as HTMLImageElement).src = DEFAULT_IMAGE }}
          loading="lazy"
        />
      </div>
      <div className="job-content">
        <div className="job-posted">Posted on: {job.postedDate}</div>
        <h3 className="job-title">{job.title}</h3>
        <div className="job-details">
          <div className="job-detail-row">
            <span className="job-label">JOB TYPE</span>
            <span className="job-value">{job.jobType}</span>
            <span className="job-label">JOB MODE</span>
            <span className="job-value">{job.jobMode}</span>
          </div>
          <div className="job-detail-row">
            <span className="job-label">LOCATION</span>
            <span className="job-value">{job.location}</span>
            {job.showCtc && (
              <>
                <span className="job-label">CTC</span>
                <span className="job-value">{job.ctc}</span>
              </>
            )}
          </div>
        </div>
        <Link to={`/careers/job/${createJobSlug(job.id, job.title)}`} className="view-opening-link">View the opening</Link>
      </div>
    </div>
  )
}

export default JobCard
