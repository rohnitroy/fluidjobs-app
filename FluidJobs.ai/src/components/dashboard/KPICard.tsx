import React from 'react';
import { TrendingUp, TrendingDown, Minus, LucideIcon } from 'lucide-react';
import { AreaChart, Area, ResponsiveContainer, BarChart, Bar, XAxis } from 'recharts';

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
      className={`bg-white rounded-2xl p-5 shadow-sm border border-gray-100 transition-all duration-200 hover:-translate-y-1 hover:shadow-md ${onClick ? 'cursor-pointer' : ''}`}
    >
      {/* Header: Icon + Title */}
      <div className="flex items-center gap-2 mb-4">
        <div className={`w-6 h-6 rounded-lg ${iconBgColor} flex items-center justify-center flex-shrink-0`}>
          <Icon className={`w-3.5 h-3.5 ${iconColor}`} />
        </div>
        <p className="text-[13px] text-[#6B7280] font-medium">{title}</p>
      </div>
      
      {/* Content: Value + Visual */}
      <div className="flex items-center justify-between">
        <div className="flex flex-col">
          {/* Main Value */}
          <p className="text-[32px] font-bold text-gray-900 leading-none mb-2">{value}</p>
          
          {/* Trend Indicator */}
          {trend && (
            <div className={`flex items-center gap-1 text-[12px] font-medium ${getTrendColor()}`}>
              <span>{getTrendSymbol()} {trend.value !== 0 && (trend.isPositive !== false ? '+' : '')}{Math.abs(trend.value)}%</span>
              <span className={getTrendColor()}>{trend.label}</span>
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

// Mini Trend Blocks Component - Vertical bars with arrow
interface MiniTrendBlocksProps {
  color?: string;
  arrowColor?: string;
  showArrow?: boolean;
}

export const MiniTrendBlocks: React.FC<MiniTrendBlocksProps> = ({
  color = '#2563EB',
  arrowColor = '#16A34A',
  showArrow = true
}) => {
  const bars = [
    { height: 12 },
    { height: 18 },
    { height: 24 },
    { height: 30 },
    { height: 36 }
  ];

  return (
    <div className="flex items-end gap-1.5">
      {bars.map((bar, index) => (
        <div
          key={index}
          style={{
            width: '8px',
            height: `${bar.height}px`,
            backgroundColor: color,
            borderRadius: '3px',
            opacity: 0.7 + (index * 0.06)
          }}
        />
      ))}
      {showArrow && (
        <svg 
          width="20" 
          height="20" 
          viewBox="0 0 16 16" 
          fill="none" 
          className="ml-1"
        >
          <path 
            d="M4 12L12 4M12 4H6M12 4V10" 
            stroke={arrowColor} 
            strokeWidth="2" 
            strokeLinecap="round" 
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
};

// Enhanced Sparkline Component - Smooth flowing graph with gradient fill
interface SparklineProps {
  data?: number[];
  color?: string;
  height?: number;
  width?: number;
}

export const Sparkline: React.FC<SparklineProps> = ({
  data = [20, 35, 25, 45, 30, 50, 40, 55, 45, 60, 50, 65, 55, 70],
  color = '#3B82F6',
  height = 40,
  width = 80
}) => {
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  
  const points = data.map((value, index) => {
    const x = (index / (data.length - 1)) * width;
    const y = height - ((value - min) / range) * height;
    return { x, y };
  });

  // Create smooth curve using cubic bezier with proper tension
  const createSmoothPath = (points: Array<{x: number, y: number}>) => {
    if (points.length < 2) return '';
    
    let path = `M ${points[0].x},${points[0].y}`;
    
    // Use cubic bezier curves with tension for smooth flow
    const tension = 0.3; // Controls smoothness (0 = straight lines, 1 = very curvy)
    
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(i - 1, 0)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(i + 2, points.length - 1)];
      
      // Calculate control points with tension
      const cp1x = p1.x + (p2.x - p0.x) * tension;
      const cp1y = p1.y + (p2.y - p0.y) * tension;
      const cp2x = p2.x - (p3.x - p1.x) * tension;
      const cp2y = p2.y - (p3.y - p1.y) * tension;
      
      path += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
    }
    
    return path;
  };

  const linePath = createSmoothPath(points);
  const lastPoint = points[points.length - 1];
  
  // Create area path for gradient fill
  const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;

  return (
    <svg width={width} height={height} className="overflow-visible">
      <defs>
        {/* Gradient definition */}
        <linearGradient id={`gradient-${color}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={color} stopOpacity="0.2" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      
      {/* Gradient fill area */}
      <path
        d={areaPath}
        fill={`url(#gradient-${color})`}
      />
      
      {/* Smooth line path */}
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      
      {/* Endpoint dot */}
      <circle
        cx={lastPoint.x}
        cy={lastPoint.y}
        r={4}
        fill={color}
        className="drop-shadow-md"
      />
    </svg>
  );
};

// Enhanced Mini Bar Chart Component - Gradient bars with larger gaps
interface MiniBarChartProps {
  data?: number[];
  color?: string;
  height?: number;
}

export const MiniBarChart: React.FC<MiniBarChartProps> = ({
  data = [40, 65, 50, 85, 60, 75],
  color = '#8B5CF6',
  height = 40
}) => {
  const max = Math.max(...data);
  const barWidth = 8;
  const gap = 6; // Increased gap for better separation
  const width = data.length * (barWidth + gap) - gap;

  // Helper function to adjust opacity for gradient effect (light to dark)
  const getOpacity = (index: number, total: number) => {
    return 0.4 + (index / (total - 1)) * 0.6; // Range from 0.4 to 1.0
  };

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
            opacity={getOpacity(index, data.length)}
          />
        );
      })}
    </svg>
  );
};

// Enhanced Avatar Stack Component with +N indicator
interface AvatarStackProps {
  avatars?: Array<{ name: string; image?: string; color?: string }>;
  maxVisible?: number;
  size?: number;
  extraCount?: number;
}

export const AvatarStack: React.FC<AvatarStackProps> = ({
  avatars = [
    { name: 'John Doe', color: '#3B82F6' },
    { name: 'Jane Smith', color: '#8B5CF6' },
    { name: 'Bob Johnson', color: '#10B981' }
  ],
  maxVisible = 3,
  size = 32,
  extraCount = 11
}) => {
  const visibleAvatars = avatars.slice(0, maxVisible);
  const overlap = size * 0.35;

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
      {extraCount > 0 && (
        <div
          className="rounded-full border-2 border-white bg-gray-100 flex items-center justify-center text-gray-700 font-semibold shadow-sm"
          style={{
            width: size,
            height: size,
            fontSize: size * 0.35,
            marginLeft: `-${overlap}px`,
            zIndex: 0
          }}
        >
          +{extraCount}
        </div>
      )}
    </div>
  );
};

// Enhanced Progress Ring Component - Thicker donut style with visible dot indicator
interface ProgressRingProps {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  showDot?: boolean;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  value,
  max = 100,
  size = 60,
  strokeWidth = 10,
  color = '#F59E0B',
  showDot = true
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const percentage = Math.min((value / max) * 100, 100);
  const offset = circumference - (percentage / 100) * circumference;
  
  // Calculate dot position - for 0%, position at 12 o'clock (top)
  // Since SVG is rotated -90deg, we need to add 90 to compensate
  const angle = percentage === 0 ? 0 : (percentage / 100) * 360;
  const dotX = size / 2 + radius * Math.cos((angle * Math.PI) / 180);
  const dotY = size / 2 + radius * Math.sin((angle * Math.PI) / 180);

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
        {/* Dot indicator - always visible */}
        {showDot && (
          <circle
            cx={dotX}
            cy={dotY}
            r={5}
            fill={color}
            stroke="white"
            strokeWidth={2}
            className="drop-shadow-lg"
          />
        )}
      </svg>
      {/* Center text */}
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-[18px] font-bold text-gray-900">
          {Math.round(percentage)}%
        </span>
      </div>
    </div>
  );
};

// Tiny Step Area Chart Component - Compact step area chart for KPI cards
interface TinyAreaChartProps {
  data?: Array<{ value: number }>;
  color?: string;
  height?: number;
  width?: number;
}

export const TinyAreaChart: React.FC<TinyAreaChartProps> = ({
  data = [
    { value: 4000 },
    { value: 3000 },
    { value: 2000 },
    { value: 2780 },
    { value: 1890 },
    { value: 2390 },
    { value: 3490 },
  ],
  color = '#3B82F6',
  height = 70,
  width = 120
}) => {
  return (
    <ResponsiveContainer width={width} height={height}>
      <AreaChart
        data={data}
        margin={{ top: 8, right: 5, left: 5, bottom: 8 }}
      >
        <defs>
          <linearGradient id={`stepAreaGradient-${color}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={color} stopOpacity={0.5} />
            <stop offset="95%" stopColor={color} stopOpacity={0.05} />
          </linearGradient>
        </defs>
        <Area
          type="step"
          dataKey="value"
          stroke={color}
          strokeWidth={2.5}
          fill={`url(#stepAreaGradient-${color})`}
          fillOpacity={0.6}
          isAnimationActive={true}
          animationDuration={800}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
};

// Tiny Multiple Bar Chart Component - Compact multiple bar chart for KPI cards
interface TinyMultipleBarChartProps {
  data?: Array<{ primary: number; secondary: number }>;
  primaryColor?: string;
  secondaryColor?: string;
  height?: number;
  width?: number;
}

export const TinyMultipleBarChart: React.FC<TinyMultipleBarChartProps> = ({
  data = [
    { primary: 186, secondary: 80 },
    { primary: 305, secondary: 200 },
    { primary: 237, secondary: 120 },
    { primary: 73, secondary: 190 },
    { primary: 209, secondary: 130 },
    { primary: 214, secondary: 140 },
  ],
  primaryColor = '#8B5CF6',
  secondaryColor = '#A78BFA',
  height = 70,
  width = 120
}) => {
  return (
    <ResponsiveContainer width={width} height={height}>
      <BarChart
        data={data}
        margin={{ top: 8, right: 5, left: 5, bottom: 8 }}
      >
        <XAxis hide />
        <Bar 
          dataKey="primary" 
          fill={primaryColor} 
          radius={[4, 4, 0, 0]}
          isAnimationActive={true}
          animationDuration={800}
        />
        <Bar 
          dataKey="secondary" 
          fill={secondaryColor} 
          radius={[4, 4, 0, 0]}
          isAnimationActive={true}
          animationDuration={800}
        />
      </BarChart>
    </ResponsiveContainer>
  );
};
