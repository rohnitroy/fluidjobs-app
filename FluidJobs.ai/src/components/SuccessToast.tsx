import React, { useEffect } from 'react';
import './SuccessToast.css';

interface SuccessToastProps {
  message: string;
  onClose: () => void;
  duration?: number; // milliseconds, default 5000
}

const SuccessToast: React.FC<SuccessToastProps> = ({ message, onClose, duration = 5000 }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose]);

  return (
    <div className="success-toast-overlay">
      <div className="success-toast">
        <div className="success-toast-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="12" cy="12" r="10" fill="#10b981" />
            <path d="M8 12L11 15L16 9" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="success-toast-content">
          <h3 className="success-toast-title">Success!</h3>
          <p className="success-toast-message">{message}</p>
        </div>
        <button className="success-toast-close" onClick={onClose} aria-label="Close">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M15 5L5 15M5 5L15 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export default SuccessToast;
