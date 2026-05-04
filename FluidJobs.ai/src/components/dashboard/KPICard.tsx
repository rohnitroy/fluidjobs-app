import React from 'react';
import { TrendingUp, TrendingDown, Minus, LucideIcon } from 'lucide-react';

interface KPICardProps {
  title: string;
  value: number | string;
  icon: LucideIcon;
  iconColor: string;
  iconBgColor: string;
  trend?: {
    value: number;
    isPositive?: boolean;
    label?: string;
  };
  visual: React.ReactNode;
  onClick?: () => void;
  bgColor?: string;
}

export const KPICard: React.FC<KPICardProps> = ({
  title,
  value,
  icon: Icon,
  iconColor,
  iconBgColor,
  trend,
  visual,
  onClick,
  bgColor = 'bg-white'
}) => {
  const getTrendColor = () => {
    if (!trend) return 'text-gray-500';
    if (trend.value === 0) return 'text-gray-400';
    return trend.isPositive !== false ? 'text-[#10B981]' : 'text-[#EF4444]';
  };

  const getTrendSymbol = () => {
    if (!trend || trend.value === 0) return '—';
    return trend.isPositive !== false ? '↑' : '↓';
  };

  return (
    <div
      onClick={onClick}
      className={`${bgColor} rounded-2xl p-4 shadow-sm border border-gray-100 transition-all duration-200 hover:-translate-y-1 hover:shadow-md ${onClick ? 'cursor-pointer' : ''}`}
    >
      {/* Header: Icon + Title */}
      <div className="flex items-center gap-2 mb-3">
        <div className={`w-5 h-5 rounded-md ${iconBgColor} flex items-center justify-center flex-shrink-0`}>
          <Icon className={`w-3 h-3 ${iconColor}`} />
        </div>
        <p className="text-[13px] text-[#6B7280] font-medium">{title}</p>
      </div>
      
      {/* Content: Value + Visual */}
      <div className="flex items-center justify-between">
        <div className="flex flex-col">
          {/* Main Value */}
          <p className="text-[28px] font-bold text-gray-900 leading-none mb-1">{value}</p>
          
          {/* Trend Indicator */}
          {trend && (
            <div className={`flex items-center gap-1 text-[11px] font-medium ${getTrendColor()}`}>
              <span>{getTrendSymbol()} {trend.value !== 0 && (trend.isPositive !== false ? '+' : '')}{trend.value}%</span>
              {trend.label && <span className="text-gray-400">{trend.label}</span>}
            </div>
          )}
        </div>
        
        {/* Visual Component */}
        <div className="flex-shrink-0">
          {visual}
        </div>
      </div>
    </div>
  );
};

// Enhanced Sparkline Component with dots
interface SparklineProps {
  data?: number[];
  color?: string;
  height?: number;
  width?: number;
}

export const Sparkline: React.FC<SparklineProps> = ({
  data = [20, 35, 25, 45, 30, 50, 40, 55, 45, 60, 50, 65, 55, 70],
  color = '#3B82F6',
  height = 32,
  width = 70
}) => {
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  
  const points = data.map((value, index) => {
    const x = (index / (data.length - 1)) * width;
    const y = height - ((value - min) / range) * height;
    return { x, y };
  });

  const pathData = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x},${p.y}`).join(' ');

  return (
    <svg width={width} height={height} className="overflow-visible">
      {/* Line path */}
      <path
        d={pathData}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Dots at each point */}
      {points.map((point, index) => (
        <circle
          key={index}
          cx={point.x}
          cy={point.y}
          r={index === points.length - 1 ? 3 : 1.5}
          fill={color}
          className={index === points.length - 1 ? 'animate-pulse' : ''}
        />
      ))}
    </svg>
  );
};

// Enhanced Mini Bar Chart Component
interface MiniBarChartProps {
  data?: number[];
  color?: string;
  height?: number;
}

export const MiniBarChart: React.FC<MiniBarChartProps> = ({
  data = [35, 55, 45, 75, 50, 65],
  color = '#8B5CF6',
  height = 32
}) => {
  const max = Math.max(...data);
  const barWidth = 6;
  const gap = 3;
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
            rx="1.5"
            opacity={0.9}
          />
        );
      })}
    </svg>
  );
};

// Enhanced Avatar Stack Component with real images
interface AvatarStackProps {
  avatars?: Array<{ name: string; image?: string; color?: string }>;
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
  size = 28
}) => {
  const visibleAvatars = avatars.slice(0, maxVisible);
  const remaining = Math.max(0, avatars.length - maxVisible);
  const overlap = size * 0.25;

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
            fontSize: size * 0.4,
            marginLeft: index > 0 ? `-${overlap}px` : 0,
            zIndex: visibleAvatars.length - index,
            backgroundImage: avatar.image ? `url(${avatar.image})` : undefined,
            backgroundSize: 'cover',
            backgroundPosition: 'center'
          }}
        >
          {!avatar.image && getInitials(avatar.name)}
        </div>
      ))}
      {remaining > 0 && (
        <div
          className="rounded-full border-2 border-white bg-gray-100 flex items-center justify-center text-gray-600 font-semibold shadow-sm"
          style={{
            width: size,
            height: size,
            fontSize: size * 0.35,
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

// Enhanced Progress Ring Component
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
  size = 52,
  strokeWidth = 6,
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
        <span className="text-[16px] font-bold text-gray-900">
          {Math.round(percentage)}%
        </span>
      </div>
    </div>
  );
};
