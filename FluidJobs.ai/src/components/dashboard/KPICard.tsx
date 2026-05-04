import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface KPICardProps {
  title: string;
  value: number | string;
  trend?: {
    value: number;
    isPositive?: boolean;
    label?: string;
  };
  visual: React.ReactNode;
  onClick?: () => void;
  className?: string;
}

export const KPICard: React.FC<KPICardProps> = ({
  title,
  value,
  trend,
  visual,
  onClick,
  className = ''
}) => {
  const getTrendColor = () => {
    if (!trend) return 'text-gray-500';
    if (trend.value === 0) return 'text-gray-500';
    return trend.isPositive !== false ? 'text-[#16A34A]' : 'text-[#DC2626]';
  };

  const getTrendIcon = () => {
    if (!trend || trend.value === 0) return <Minus className="w-3 h-3" />;
    return trend.isPositive !== false ? 
      <TrendingUp className="w-3 h-3" /> : 
      <TrendingDown className="w-3 h-3" />;
  };

  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-2xl p-5 shadow-[0_2px_10px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_8px_24px_rgba(0,0,0,0.08)] ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      <div className="flex flex-col h-full">
        {/* Title */}
        <p className="text-[14px] text-[#6B7280] mb-3">{title}</p>
        
        {/* Value and Visual Container */}
        <div className="flex items-end justify-between flex-1">
          <div className="flex flex-col justify-between h-full">
            {/* Main Value */}
            <p className="text-[32px] font-bold text-gray-900 leading-none mb-2">{value}</p>
            
            {/* Trend Indicator */}
            {trend && (
              <div className={`flex items-center gap-1 text-[12px] font-medium ${getTrendColor()}`}>
                {getTrendIcon()}
                <span>
                  {trend.value !== 0 && (trend.isPositive !== false ? '+' : '')}{trend.value}%
                </span>
                {trend.label && <span className="text-gray-400 ml-1">{trend.label}</span>}
              </div>
            )}
          </div>
          
          {/* Visual Component */}
          <div className="flex-shrink-0">
            {visual}
          </div>
        </div>
      </div>
    </div>
  );
};

// Sparkline Component
interface SparklineProps {
  data?: number[];
  color?: string;
  height?: number;
  width?: number;
}

export const Sparkline: React.FC<SparklineProps> = ({
  data = [20, 35, 25, 45, 30, 50, 40, 55, 45, 60, 50, 65, 55, 70],
  color = '#2563EB',
  height = 40,
  width = 80
}) => {
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  
  const points = data.map((value, index) => {
    const x = (index / (data.length - 1)) * width;
    const y = height - ((value - min) / range) * height;
    return `${x},${y}`;
  }).join(' ');

  return (
    <svg width={width} height={height} className="overflow-visible">
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Gradient fill under line */}
      <defs>
        <linearGradient id="sparklineGradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={color} stopOpacity="0.2" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon
        points={`0,${height} ${points} ${width},${height}`}
        fill="url(#sparklineGradient)"
      />
    </svg>
  );
};

// Mini Bar Chart Component
interface MiniBarChartProps {
  data?: number[];
  color?: string;
  height?: number;
}

export const MiniBarChart: React.FC<MiniBarChartProps> = ({
  data = [30, 50, 40, 70, 45, 60],
  color = '#8B5CF6',
  height = 40
}) => {
  const max = Math.max(...data);
  const barWidth = 8;
  const gap = 4;
  const width = data.length * (barWidth + gap) - gap;

  return (
    <svg width={width} height={height}>
      {data.map((value, index) => {
        const barHeight = (value / max) * height;
        const x = index * (barWidth + gap);
        const y = height - barHeight;
        
        return (
          <rect
            key={index}
            x={x}
            y={y}
            width={barWidth}
            height={barHeight}
            fill={color}
            rx="2"
            className="transition-all duration-300"
          />
        );
      })}
    </svg>
  );
};

// Avatar Stack Component
interface AvatarStackProps {
  avatars?: Array<{ name: string; color?: string }>;
  maxVisible?: number;
  size?: number;
}

export const AvatarStack: React.FC<AvatarStackProps> = ({
  avatars = [
    { name: 'John Doe', color: '#3B82F6' },
    { name: 'Jane Smith', color: '#8B5CF6' },
    { name: 'Bob Johnson', color: '#10B981' }
  ],
  maxVisible = 3,
  size = 32
}) => {
  const visibleAvatars = avatars.slice(0, maxVisible);
  const remaining = Math.max(0, avatars.length - maxVisible);
  const overlap = size * 0.3;

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  return (
    <div className="flex items-center" style={{ marginRight: `-${overlap}px` }}>
      {visibleAvatars.map((avatar, index) => (
        <div
          key={index}
          className="rounded-full border-2 border-white flex items-center justify-center text-white font-semibold shadow-sm"
          style={{
            width: size,
            height: size,
            backgroundColor: avatar.color || '#3B82F6',
            fontSize: size * 0.35,
            marginLeft: index > 0 ? `-${overlap}px` : 0,
            zIndex: visibleAvatars.length - index
          }}
        >
          {getInitials(avatar.name)}
        </div>
      ))}
      {remaining > 0 && (
        <div
          className="rounded-full border-2 border-white bg-gray-200 flex items-center justify-center text-gray-600 font-semibold shadow-sm"
          style={{
            width: size,
            height: size,
            fontSize: size * 0.3,
            marginLeft: `-${overlap}px`,
            zIndex: 0
          }}
        >
          +{remaining}
        </div>
      )}
    </div>
  );
};

// Progress Ring Component
interface ProgressRingProps {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  value,
  max = 100,
  size = 48,
  strokeWidth = 5,
  color = '#F59E0B'
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const percentage = Math.min((value / max) * 100, 100);
  const offset = circumference - (percentage / 100) * circumference;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="transform -rotate-90">
        {/* Background circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#F3F4F6"
          strokeWidth={strokeWidth}
        />
        {/* Progress circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
      </svg>
      {/* Center text */}
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-[14px] font-bold text-gray-900">
          {Math.round(percentage)}%
        </span>
      </div>
    </div>
  );
};
