import React, { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { createJobSlug } from '../../../utils/jobSlugUtils'
import './JobCardMobile.css'

interface JobCardMobileProps {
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

const JobCardMobile: React.FC<JobCardMobileProps> = ({ job }) => {
  const navigate = useNavigate()
  const [swipeProgress, setSwipeProgress] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const startX = useRef(0)
  const currentX = useRef(0)

  const handleTouchStart = (e: React.TouchEvent) => {
    setIsDragging(true)
    startX.current = e.touches[0].clientX
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging) return
    currentX.current = e.touches[0].clientX
    const diff = currentX.current - startX.current
    const progress = Math.min(Math.max(diff / 200, 0), 1) // 200px to complete
    setSwipeProgress(progress)
  }

  const handleTouchEnd = () => {
    if (swipeProgress > 0.7) {
      // Navigate if swiped more than 70%
      navigate(`/careers/job/${createJobSlug(job.id, job.title)}`)
    } else {
      // Reset if not swiped enough
      setSwipeProgress(0)
    }
    setIsDragging(false)
  }

  const handleClick = () => {
    navigate(`/careers/job/${createJobSlug(job.id, job.title)}`)
  }

  return (
    <div className="job-card-mobile">
      <div className="job-image-placeholder-mobile">
        {job.image && <img src={job.image} alt={job.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
      </div>
      <div className="job-content-mobile">
        <div className="job-posted-mobile">Posted on: {job.postedDate}</div>
        <h3 className="job-title-mobile">{job.title}</h3>
        <div className="job-details-mobile">
          <div className="job-detail-item-mobile">
            <span className="job-label-mobile">JOB TYPE</span>
            <span className="job-value-mobile">{job.jobType}</span>
          </div>
          <div className="job-detail-item-mobile">
            <span className="job-label-mobile">JOB MODE</span>
            <span className="job-value-mobile">{job.jobMode}</span>
          </div>
          <div className="job-detail-item-mobile">
            <span className="job-label-mobile">LOCATION</span>
            <span className="job-value-mobile">{job.location}</span>
          </div>
          {job.showCtc && job.ctc && (
            <div className="job-detail-item-mobile">
              <span className="job-label-mobile">CTC</span>
              <span className="job-value-mobile">{job.ctc}</span>
            </div>
          )}
        </div>
        
        {/* Swipeable View Opening Button */}
        <div 
          className="swipe-button-container"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onClick={handleClick}
        >
          <div className="swipe-button-track">
            <div 
              className="swipe-button-progress" 
              style={{ width: `${swipeProgress * 100}%` }}
            />
            <div 
              className="swipe-button-thumb"
              style={{ 
                left: `${swipeProgress * (100 - 15)}%`,
                transition: isDragging ? 'none' : 'left 0.3s ease'
              }}
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M8 4L14 10L8 16" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <span className="swipe-button-text">
              {swipeProgress > 0.7 ? 'Release to view' : 'Swipe to view opening'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default JobCardMobile
