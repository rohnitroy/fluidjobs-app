import React, { useState } from 'react'
import ApplicationModal from '../ApplicationModal'
import './HeaderMobile.css'

const HeaderMobile: React.FC = () => {
  const [menuOpen, setMenuOpen] = useState(false)
  const [isModalOpen, setIsModalOpen] = useState(false)

  const handleApplyClick = () => {
    setMenuOpen(false)
    setIsModalOpen(true)
  }

  return (
    <>
      <header className="header-mobile">
        <div className="header-mobile-content">
          <a href="https://fluid.live" className="logo-mobile">
            <img src="/images/Rectange-Logo-1500px-Colored-Transparent.png" alt="fluid.live" className="logo-image-mobile" />
          </a>
          <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)}>
            <span></span>
            <span></span>
            <span></span>
          </button>
        </div>
        {menuOpen && (
          <nav className="nav-mobile">
            <a href="https://fluid.live" className="nav-link-mobile">Home</a>
            <a href="https://fluid.live/contact" className="nav-link-mobile">Contact Us</a>
            <button className="apply-unlisted-btn-mobile" onClick={handleApplyClick}>
              Apply For Any Job Not Listed Here
            </button>
          </nav>
        )}
      </header>
      <ApplicationModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        isGeneralApplication={true}
      />
    </>
  )
}

export default HeaderMobile
