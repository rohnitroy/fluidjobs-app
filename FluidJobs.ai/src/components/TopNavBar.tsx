import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ChevronDown,
  User,
  Bookmark
} from 'lucide-react';
import { useAuth } from '../contexts/AuthProvider';
import { useProfile } from '../contexts/ProfileContext';

const TopNavBar: React.FC = () => {
  const { user, logout } = useAuth();
  const { profileData } = useProfile();
  const navigate = useNavigate();
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  
  // Force re-render when user or profile changes
  const userKey = user ? `${user.id}-${user.email}-${profileData.fullName}` : 'no-user';


  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="h-[60px] bg-white border-b border-gray-200 flex items-center justify-between px-6">
      {/* Left - Logo Section */}
      <div 
        className="flex items-center space-x-3 w-[260px] cursor-pointer hover:opacity-80 transition-opacity"
        onClick={() => {
          if (user?.role === 'Admin') {
            navigate('/company-dashboard');
          } else {
            navigate('/candidate-dashboard');
          }
        }}
        title="Go to Dashboard"
      >
        <img 
          src="/images/FLuid Live Icon light theme.png" 
          alt="FluidJobs.ai Logo" 
          className="w-8 h-8 object-contain"
          style={{ background: 'transparent', mixBlendMode: 'multiply' }}
        />
        <span className="font-bold text-xl tracking-wide" style={{ color: 'rgba(66, 133, 244, 1)', fontFamily: "'Inter', 'Segoe UI', sans-serif", letterSpacing: '0.01em' }}>fluidjobs.ai</span>
      </div>



      {/* Right - Icons and Profile */}
      <div className="flex items-center space-x-4">
        {/* Saved Jobs Icon - Only show for candidates */}
        {user?.role === 'Candidate' && (
          <button
            onClick={() => navigate('/saved-jobs')}
            className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
            title="Saved Jobs"
          >
            <Bookmark className="h-5 w-5" />
          </button>
        )}


        {/* User Profile Dropdown */}
        <div className="relative" key={userKey}>
          <button
            onClick={() => setIsProfileDropdownOpen(!isProfileDropdownOpen)}
            className="flex items-center gap-2.5 bg-[#F0F2F5] rounded-full py-1.5 pl-1.5 pr-4 hover:bg-gray-200 transition-colors shadow-sm"
          >
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center text-white overflow-hidden">
              {(profileData.profileImageThumb || profileData.profileImage) ? (
                <img 
                  src={(profileData.profileImageThumb || profileData.profileImage) as string} 
                  alt="Profile" 
                  className="w-full h-full object-cover" 
                  style={{ imageRendering: '-webkit-optimize-contrast' }}
                />
              ) : (
                <User className="w-5 h-5" />
              )}
            </div>
            <span className="text-sm font-medium text-gray-900">{profileData.fullName || user?.name || 'User'}</span>
            <ChevronDown className={`w-4 h-4 text-gray-600 transition-transform ${isProfileDropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          {/* Dropdown Menu */}
          {isProfileDropdownOpen && (
            <>
              <div 
                className="fixed inset-0 z-10" 
                onClick={() => setIsProfileDropdownOpen(false)}
              />
              <div className="absolute right-0 mt-2.5 w-[200px] bg-white rounded-lg shadow-xl py-2.5 z-20">
                <button
                  onClick={() => {
                    navigate('/profile');
                    setIsProfileDropdownOpen(false);
                  }}
                  className="w-full px-5 py-3 text-left text-base text-gray-900 hover:bg-[#F0F2F5] transition-colors"
                >
                  Profile
                </button>
                <button
                  onClick={() => {
                    navigate('/change-password');
                    setIsProfileDropdownOpen(false);
                  }}
                  className="w-full px-5 py-3 text-left text-base text-gray-900 hover:bg-[#F0F2F5] transition-colors"
                >
                  Change Password
                </button>
                <button
                  onClick={handleLogout}
                  className="w-full px-5 py-3 text-left text-base text-gray-900 hover:bg-[#F0F2F5] transition-colors"
                >
                  Logout
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default TopNavBar;
