import React from 'react';
import { PolarAngleAxis, PolarGrid, Radar, RadarChart } from 'recharts';
import { Sparkles } from 'lucide-react';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "../ui/chart";

interface SkillsRadarChartProps {
  skills: string[];
  maxSkills?: number;
}

const chartConfig = {
  proficiency: {
    label: "Proficiency",
    color: "#6366f1",
  },
  match: {
    label: "Job Match",
    color: "#10b981",
  },
} satisfies ChartConfig;

const SkillsRadarChart: React.FC<SkillsRadarChartProps> = ({ skills, maxSkills = 6 }) => {
  // Take top skills and create chart data
  const topSkills = skills.slice(0, maxSkills);
  
  // Generate proficiency scores (in real app, this would come from AI analysis)
  const chartData = topSkills.map((skill, index) => ({
    skill: skill.length > 12 ? skill.substring(0, 12) + '...' : skill,
    fullSkill: skill,
    proficiency: 70 + Math.random() * 30, // Mock data: 70-100 range
    match: 65 + Math.random() * 35, // Mock data: 65-100 range
  }));

  // If no skills, show placeholder
  if (chartData.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[220px] text-gray-400">
        <Sparkles className="w-8 h-8 mb-2 opacity-50" />
        <p className="text-xs">No skills data available</p>
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Chart Title */}
      <div className="flex items-center gap-2 mb-3">
        <Sparkles className="w-4 h-4 text-indigo-600" />
        <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wide">
          Top Skills Match
        </h4>
      </div>

      {/* Radar Chart */}
      <ChartContainer
        config={chartConfig}
        className="mx-auto aspect-auto h-[220px] w-full"
      >
        {/* ponytail: full-width box + 70% radius keeps side labels inside the SVG */}
        <RadarChart data={chartData} outerRadius="70%">
          <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
          {/* @ts-ignore - Recharts type compatibility issue */}
          <PolarAngleAxis 
            dataKey="skill" 
            tick={{ 
              fill: '#6b7280', 
              fontSize: 10,
              fontWeight: 500
            }}
          />
          <PolarGrid 
            stroke="#e5e7eb" 
            strokeWidth={1}
          />
          
          {/* Proficiency Level */}
          {/* @ts-ignore - Recharts type compatibility issue */}
          <Radar
            name="proficiency"
            dataKey="proficiency"
            stroke="var(--color-proficiency)"
            fill="var(--color-proficiency)"
            fillOpacity={0.25}
            strokeWidth={2}
          />
          
          {/* Match Score */}
          {/* @ts-ignore - Recharts type compatibility issue */}
          <Radar
            name="match"
            dataKey="match"
            stroke="var(--color-match)"
            fill="var(--color-match)"
            fillOpacity={0.25}
            strokeWidth={2}
            dot={{
              r: 4,
              fill: 'var(--color-match)',
              strokeWidth: 2,
              stroke: '#fff'
            }}
          />
        </RadarChart>
      </ChartContainer>

      {/* Legend */}
      <div className="flex items-center justify-center gap-4 mt-3">
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-full bg-indigo-500/30 border-2 border-indigo-500"></div>
          <span className="text-[10px] font-medium text-gray-600">Proficiency</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-full bg-green-500/30 border-2 border-green-500"></div>
          <span className="text-[10px] font-medium text-gray-600">Job Match</span>
        </div>
      </div>

      {/* Skills List Below Chart */}
      <div className="mt-4 pt-3 border-t border-gray-100">
        <p className="text-[9px] font-semibold text-gray-500 mb-2 uppercase tracking-wider">
          Analyzed Skills
        </p>
        <div className="flex flex-wrap gap-1.5">
          {topSkills.map((skill, idx) => (
            <span
              key={idx}
              className="px-2 py-1 bg-indigo-50 text-indigo-700 text-[9px] font-medium rounded border border-indigo-200"
              title={skill}
            >
              {skill.length > 15 ? skill.substring(0, 15) + '...' : skill}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

export default SkillsRadarChart;
