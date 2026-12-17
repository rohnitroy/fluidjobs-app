import React from 'react';
import LoginBrandingPanel from '../../components/auth/LoginBrandingPanel';
import LoginSignUpForm from '../../components/auth/LoginSignUpForm';

interface LoginPageProps {
    onNavigateHome: () => void;
    onNavigateToDashboard?: () => void;
    onNavigateToAdminDashboard?: () => void;
    onNavigateToComingSoon?: () => void;
    onNavigateToRegistrationSuccess?: () => void;
}

const LoginPage: React.FC<LoginPageProps> = ({ onNavigateHome, onNavigateToDashboard, onNavigateToAdminDashboard, onNavigateToComingSoon, onNavigateToRegistrationSuccess }) => {
    return (
        <div className="login-page-body antialiased min-h-screen bg-slate-100 flex items-center justify-center p-4 md:p-8">
            <div className="flex w-full max-w-6xl min-h-[640px] rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-[0_20px_60px_-20px_rgba(11,27,58,0.25)]">
                <LoginSignUpForm onNavigateToDashboard={onNavigateToDashboard} onNavigateToComingSoon={onNavigateToComingSoon} onNavigateToRegistrationSuccess={onNavigateToRegistrationSuccess} />
                <LoginBrandingPanel onNavigateHome={onNavigateHome} />
            </div>
        </div>
    );
};

export default LoginPage;
