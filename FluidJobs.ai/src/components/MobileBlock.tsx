import React from 'react';

const MobileBlock: React.FC = () => (
  <div style={{
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
    padding: '2rem',
    textAlign: 'center',
    fontFamily: 'sans-serif',
  }}>
    {/* Icon */}
    <div style={{ fontSize: '4rem', marginBottom: '1.5rem' }}>💻</div>

    <h1 style={{
      color: '#f8fafc',
      fontSize: '1.5rem',
      fontWeight: 700,
      marginBottom: '0.75rem',
      lineHeight: 1.3,
    }}>
      Please use a laptop or PC
    </h1>

    <p style={{
      color: '#94a3b8',
      fontSize: '1rem',
      maxWidth: '280px',
      lineHeight: 1.6,
      margin: 0,
    }}>
      FluidJobs.ai is designed for desktop use. Open this link on a laptop or PC for the best experience.
    </p>
  </div>
);

export default MobileBlock;
