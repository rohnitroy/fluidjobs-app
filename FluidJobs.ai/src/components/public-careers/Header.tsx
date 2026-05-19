import React, { useState } from 'react'
import ApplicationModal from './ApplicationModal'
import './Header.css'

const Header: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false)

  return (
    <>
      <header className="header">
        <div className="header-content">
          <a href="https://fluid.live" className="logo">
            <img
              src="/images/Rectange-Logo-1500px-Colored-Transparent.png"
              alt="fluid.live"
              className="logo-image"
            />
          </a>
          <nav className="nav">
            <a href="https://fluid.live/contact" className="nav-link">Contact Us</a>
            <button className="apply-unlisted-btn" onClick={() => setIsModalOpen(true)}>
              Apply For Any Job Not Listed Here
            </button>
          </nav>
        </div>
      </header>
      <ApplicationModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        isGeneralApplication={true}
      />
    </>
  )
}

export default Header
