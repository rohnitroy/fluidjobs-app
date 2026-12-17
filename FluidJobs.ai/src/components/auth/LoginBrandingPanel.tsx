import React from 'react';
import ServerLoader from '../../components/common/ServerLoader';

interface LoginBrandingPanelProps {
    onNavigateHome: () => void;
}

const LoginBrandingPanel: React.FC<LoginBrandingPanelProps> = ({ onNavigateHome }) => {
    return (
        <div className="hidden md:flex flex-col w-1/2 relative items-center justify-center p-12 bg-gradient-to-br from-brand-navy-light to-brand-navy">
            <div className="flex-grow flex flex-col justify-center items-center">
                <div className="mb-12">
                    <ServerLoader />
                </div>
                <div className="max-w-md text-center">
                    <h1 className="text-3xl lg:text-4xl font-semibold tracking-tight leading-tight text-white mb-5">
                        Find Your Next Role.
                        <br />
                        Discover Your Next Hire.
                    </h1>
                    <p className="text-base leading-relaxed text-white/70">FluidJobs.ai moves beyond keywords to match exceptional talent with innovative companies. Stop searching. Start matching.</p>
                </div>
            </div>
            <div className="absolute bottom-8 left-0 right-0 text-center">
                <a href="https://fluid.live/" target="_blank" rel="noopener noreferrer" className="text-white/70 hover:text-white text-sm font-medium transition-colors">
                    Visit Fluid.live →
                </a>
            </div>
        </div>
    );
};

export default LoginBrandingPanel;
