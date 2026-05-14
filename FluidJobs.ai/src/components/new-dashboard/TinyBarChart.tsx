import React from 'react';
import { BarChart, Bar } from 'recharts';

interface TinyBarChartProps {
  values: number[];
  color?: string;
}

const TinyBarChart: React.FC<TinyBarChartProps> = ({ values, color = '#8884d8' }) => {
  // Transform values array into recharts data format
  const data = values.map((value, index) => ({
    name: `Item ${index + 1}`,
    uv: value,
  }));

  return (
    <BarChart
      width={300}
      height={48}
      data={data}
      style={{ width: '100%', maxWidth: '300px', maxHeight: '48px' }}
    >
      <Bar dataKey="uv" fill={color} />
    </BarChart>
  );
};

export default TinyBarChart;
