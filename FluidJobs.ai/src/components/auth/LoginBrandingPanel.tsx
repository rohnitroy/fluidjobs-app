import React from 'react';

interface LoginBrandingPanelProps {
    onNavigateHome: () => void;
}

const points = [
    'Matching that reads skills and context, not just keywords',
    'One profile, every role you are a fit for',
    'Built for candidates and hiring teams alike',
];

const LoginBrandingPanel: React.FC<LoginBrandingPanelProps> = ({ onNavigateHome }) => {
    return (
        <div className="hidden md:flex flex-col w-1/2 relative overflow-hidden bg-brand-navy text-white p-12 lg:p-16">
            {/* Soft accent glows */}
            <div className="pointer-events-none absolute -top-32 -right-32 w-[28rem] h-[28rem] rounded-full bg-brand-blue/30 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-40 -left-24 w-[24rem] h-[24rem] rounded-full bg-brand-navy-light blur-3xl" />
            <div
                className="pointer-events-none absolute inset-0 opacity-[0.07]"
                style={{
                    backgroundImage: 'linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)',
                    backgroundSize: '48px 48px',
                }}
            />

            <div className="relative z-10 flex-1 flex flex-col justify-center max-w-md">
                <span className="inline-flex items-center gap-2 text-xs font-medium tracking-wide uppercase text-blue-200/80 mb-6">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-300" />
                    AI-powered hiring
                </span>
                <h1 className="text-4xl lg:text-[2.75rem] font-semibold tracking-tight leading-[1.1] mb-5">
                    Find your next role.
                    <br />
                    Discover your next hire.
                </h1>
                <p className="text-base leading-relaxed text-white/70 mb-10">
                    FluidJobs.ai moves beyond keywords to match exceptional talent with innovative companies. Stop searching. Start matching.
                </p>
                <ul className="space-y-3">
                    {points.map((point) => (
                        <li key={point} className="flex items-start gap-3 text-sm text-white/80">
                            <svg className="mt-0.5 h-4 w-4 flex-none text-blue-300" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                <path fillRule="evenodd" d="M16.704 5.29a1 1 0 010 1.42l-7.5 7.5a1 1 0 01-1.42 0l-3.5-3.5a1 1 0 111.42-1.42L8.5 12.08l6.79-6.79a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                            {point}
                        </li>
                    ))}
                </ul>
            </div>

            <div className="relative z-10 flex items-center justify-between text-sm text-white/60">
                <button type="button" onClick={onNavigateHome} className="hover:text-white transition-colors">
                    fluidjobs.ai
                </button>
                <a href="https://fluid.live/" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
                    Visit Fluid.live →
                </a>
            </div>
        </div>
    );
};

export default LoginBrandingPanel;
