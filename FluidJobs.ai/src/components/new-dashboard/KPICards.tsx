import React from 'react';

/* ─────────────────────────────────────────────────────────────────
   KPI Card Components — Manage Candidates Dashboard
   5 uniquely designed cards, cohesive enterprise SaaS system
─────────────────────────────────────────────────────────────────── */

const styles = `
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 12px;
}

@media (max-width: 1200px) { 
  .kpi-grid { 
    grid-template-columns: repeat(3, 1fr); 
  } 
}

@media (max-width: 768px) { 
  .kpi-grid { 
    grid-template-columns: repeat(2, 1fr); 
  } 
}

@media (max-width: 480px) { 
  .kpi-grid { 
    grid-template-columns: 1fr; 
  } 
}

/* ── Shared card base ── */
.kpi-card {
  background: #ffffff;
  border: 0.5px solid #e5e3dd;
  border-radius: 12px;
  position: relative;
  overflow: hidden;
  cursor: default;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.kpi-card:hover {
  border-color: #b4b2a9;
  box-shadow: 0 2px 12px rgba(0,0,0,0.06);
}

/* ── Shared typography ── */
.kpi-label {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #888780;
}

.kpi-value {
  font-family: 'Courier New', monospace;
  font-size: 30px;
  font-weight: 600;
  color: #2c2c2a;
  line-height: 1;
}

.kpi-delta-up { 
  font-size: 12px; 
  color: #0f6e56; 
  display: flex; 
  align-items: center; 
  gap: 4px; 
}

.kpi-delta-down { 
  font-size: 12px; 
  color: #a32d2d; 
  display: flex; 
  align-items: center; 
  gap: 4px; 
}

.kpi-muted { 
  font-size: 11px; 
  color: #b4b2a9; 
}

/* ════════════════════════════════════
   CARD 1 · Total Candidates
   Bar sparkline + top accent strip
════════════════════════════════════ */
.card-total { 
  padding: 16px; 
}

.card-total::before {
  content: '';
  position: absolute; 
  top: 0; 
  left: 0; 
  right: 0; 
  height: 3px;
  background: #378add;
  border-radius: 12px 12px 0 0;
}

.card-total .icon-wrap {
  width: 32px; 
  height: 32px; 
  border-radius: 8px;
  background: #e6f1fb;
  display: flex; 
  align-items: center; 
  justify-content: center;
  margin-bottom: 12px;
  font-size: 17px; 
  color: #185fa5;
}

.bar-sparkline {
  display: flex; 
  align-items: flex-end; 
  gap: 3px; 
  height: 32px;
  margin-top: 14px;
}

.bar-sparkline-bar {
  flex: 1; 
  border-radius: 2px 2px 0 0;
  background: #b5d4f4;
  position: relative; 
  overflow: visible;
  transition: background 0.15s;
}

.bar-sparkline-bar.active { 
  background: #378add; 
}

.bar-sparkline-bar:hover { 
  background: #185fa5; 
}

.bar-tooltip {
  position: absolute; 
  bottom: calc(100% + 6px); 
  left: 50%; 
  transform: translateX(-50%);
  background: #2c2c2a; 
  color: #fff; 
  border-radius: 5px;
  padding: 3px 7px; 
  font-size: 10px; 
  white-space: nowrap;
  opacity: 0; 
  pointer-events: none; 
  transition: opacity 0.15s;
  font-family: 'Courier New', monospace;
}

.bar-sparkline-bar:hover .bar-tooltip { 
  opacity: 1; 
}

.week-label { 
  font-size: 10px; 
  color: #b4b2a9; 
  margin-top: 4px; 
}

/* ════════════════════════════════════
   CARD 2 · Shortlisted
   Circular arc progress ring
════════════════════════════════════ */
.card-short { 
  padding: 16px; 
}

.card-short-header {
  display: flex; 
  justify-content: space-between; 
  align-items: center;
  margin-bottom: 12px;
}

.status-badge {
  font-size: 10px; 
  font-weight: 500; 
  padding: 2px 8px;
  border-radius: 20px;
  background: #e1f5ee; 
  color: #0f6e56;
}

.ring-wrap { 
  display: flex; 
  align-items: center; 
  gap: 12px; 
}

.ring-svg { 
  flex-shrink: 0; 
}

.ring-track { 
  fill: none; 
  stroke: #e1f5ee; 
  stroke-width: 6; 
}

.ring-fill {
  fill: none; 
  stroke: #1d9e75; 
  stroke-width: 6;
  stroke-linecap: round;
  transform-origin: center;
  transform: rotate(-90deg);
  transition: stroke-dashoffset 1s ease;
}

.ring-text {
  font-family: 'Courier New', monospace;
  font-size: 13px; 
  font-weight: 600; 
  fill: #1d9e75;
  dominant-baseline: middle; 
  text-anchor: middle;
}

.ring-info .value { 
  font-size: 26px; 
  font-weight: 600; 
  color: #2c2c2a; 
  font-family: 'Courier New', monospace; 
}

.ring-info .sub { 
  font-size: 11px; 
  color: #888780; 
  margin-top: 2px; 
}

.ring-info .pct { 
  font-size: 12px; 
  color: #1d9e75; 
  font-weight: 500; 
  margin-top: 6px; 
}

.ring-info .prev { 
  font-size: 11px; 
  color: #b4b2a9; 
}

/* ════════════════════════════════════
   CARD 3 · In Interview
   Activity heatmap grid
════════════════════════════════════ */
.card-interview { 
  padding: 16px; 
}

.live-header { 
  display: flex; 
  align-items: center; 
  gap: 8px; 
  margin-bottom: 14px; 
}

.pulse-dot {
  width: 8px; 
  height: 8px; 
  border-radius: 50%; 
  background: #639922;
  position: relative; 
  flex-shrink: 0;
}

.pulse-dot::after {
  content: '';
  position: absolute; 
  top: -3px; 
  left: -3px;
  width: 14px; 
  height: 14px; 
  border-radius: 50%;
  border: 1.5px solid #639922; 
  opacity: 0;
  animation: pulse-ring 2.2s ease-in-out infinite;
}

@keyframes pulse-ring {
  0%   { transform: scale(1);   opacity: 0.5; }
  70%  { transform: scale(1.6); opacity: 0; }
  100% { transform: scale(1.6); opacity: 0; }
}

/* ════════════════════════════════════
   CARD 4 · Offered
   Split layout + mini trend polyline
════════════════════════════════════ */
.card-offered { 
  padding: 0; 
}

.offered-body { 
  padding: 16px 16px 12px; 
}

.offered-kpis {
  display: flex; 
  justify-content: space-between; 
  align-items: flex-end;
  margin-top: 8px;
}

.offered-rate { 
  text-align: right; 
}

.offered-rate-val {
  font-family: 'Courier New', monospace; 
  font-size: 18px; 
  font-weight: 600;
  color: #1d9e75; 
  line-height: 1;
}

.offered-rate-lbl { 
  font-size: 10px; 
  color: #b4b2a9; 
}

.trend-strip { 
  padding: 0 16px 4px; 
}

.trend-svg { 
  display: block; 
  width: 100%; 
}

.offered-footer {
  display: flex; 
  border-top: 0.5px solid #e5e3dd;
  padding: 0;
}

.footer-stat {
  flex: 1; 
  padding: 10px 0; 
  text-align: center;
  border-right: 0.5px solid #e5e3dd;
}

.footer-stat:last-child { 
  border-right: none; 
}

.footer-stat:hover { 
  background: #f8f7f4; 
}

.fs-val { 
  font-size: 13px; 
  font-weight: 500; 
  color: #2c2c2a; 
}

.fs-lbl { 
  font-size: 10px; 
  color: #b4b2a9; 
}

/* ════════════════════════════════════
   CARD 5 · Rejected
   Heat gradient gauge + segment fill
════════════════════════════════════ */
.card-rejected { 
  padding: 16px; 
}

.rejected-header {
  display: flex; 
  justify-content: space-between; 
  align-items: center;
  margin-bottom: 12px;
}

.icon-pill {
  display: flex; 
  align-items: center; 
  gap: 4px;
  padding: 3px 8px; 
  border-radius: 20px;
  border: 0.5px solid #e5e3dd;
  font-size: 11px; 
  color: #888780;
}

.heat-bar-wrap { 
  margin-top: 14px; 
  position: relative; 
}

.heat-track {
  height: 6px; 
  border-radius: 3px;
  background: linear-gradient(to right, #eaf3de, #c0dd97, #97c459, #f5c4b3, #ed93b1, #e24b4a);
}

.heat-marker {
  position: absolute; 
  top: -3px;
  width: 12px; 
  height: 12px; 
  border-radius: 50%;
  background: #fff; 
  border: 2px solid #888780;
  transform: translateX(-50%);
  transition: left 0.6s ease;
  box-shadow: 0 1px 4px rgba(0,0,0,0.15);
}

.heat-labels {
  display: flex; 
  justify-content: space-between;
  font-size: 10px; 
  color: #b4b2a9; 
  margin-top: 4px;
}

.seg-bar { 
  display: flex; 
  gap: 3px; 
  margin-top: 12px; 
}

.seg-bar-item { 
  height: 4px; 
  border-radius: 2px; 
}

.seg-filled { 
  background: #e24b4a; 
}

.seg-empty { 
  background: #f1efe8; 
}

.seg-footer {
  display: flex; 
  justify-content: space-between;
  font-size: 10px; 
  color: #b4b2a9; 
  margin-top: 5px;
}
`;

/* ── Shared chevron icons ── */
const ArrowUp = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
    <path d="M6 9V3M3 6l3-3 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

const ArrowDown = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
    <path d="M6 3v6m3-3-3 3-3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

const Minus = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
    <path d="M3 6h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
  </svg>
);

/* ════════════════════════════════════
   CARD 1: Total Candidates
   Top accent + icon + bar sparkline
════════════════════════════════════ */
export function TotalCandidatesCard({ 
  value = 0, 
  weeklyData = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 
  delta = 0 
}: {
  value: number;
  weeklyData?: number[];
  delta?: number;
}) {
  const max = Math.max(...weeklyData, 1);
  
  return (
    <div className="kpi-card card-total">
      <div className="icon-wrap">👥</div>
      <div className="kpi-label">Total Candidates</div>
      <div className="kpi-value" style={{ marginTop: 6, marginBottom: 4 }}>
        {value.toLocaleString()}
      </div>
      <div className="kpi-delta-up">
        <ArrowUp />
        {delta}% vs last month
      </div>
      <div className="bar-sparkline">
        {weeklyData.map((v, i) => (
          <div
            key={i}
            className={`bar-sparkline-bar ${i === weeklyData.length - 1 ? 'active' : ''}`}
            style={{ height: `${(v / max) * 100}%` }}
          >
            <div className="bar-tooltip">Wk {i + 1}: {v}</div>
          </div>
        ))}
      </div>
      <div className="week-label">Last 10 weeks</div>
    </div>
  );
}

/* ════════════════════════════════════
   CARD 2: Shortlisted
   Circular arc progress ring
════════════════════════════════════ */
export function ShortlistedCard({ 
  value = 0, 
  total = 0, 
  delta = 0, 
  prevValue = 0 
}: {
  value: number;
  total: number;
  delta?: number;
  prevValue?: number;
}) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  const R = 25;
  const circ = 2 * Math.PI * R;
  const offset = circ - (pct / 100) * circ;
  
  return (
    <div className="kpi-card card-short">
      <div className="card-short-header">
        <div className="kpi-label">Shortlisted</div>
        <div className="status-badge">Active</div>
      </div>
      <div className="ring-wrap">
        <svg className="ring-svg" width="62" height="62" viewBox="0 0 62 62">
          <circle className="ring-track" cx="31" cy="31" r={R} />
          <circle
            className="ring-fill"
            cx="31" cy="31" r={R}
            strokeDasharray={circ}
            strokeDashoffset={offset}
          />
          <text className="ring-text" x="31" y="32">{pct}%</text>
        </svg>
        <div className="ring-info">
          <div className="value">{value}</div>
          <div className="sub">of {total} total</div>
          {delta === 0 ? (
            <div className="pct" style={{ color: '#888780' }}>
              <Minus /> No change
            </div>
          ) : delta > 0 ? (
            <div className="pct">
              <ArrowUp /> +{delta}% growth
            </div>
          ) : (
            <div className="pct" style={{ color: '#a32d2d' }}>
              <ArrowDown /> {delta}% drop
            </div>
          )}
          <div className="prev">Was {prevValue} prior period</div>
        </div>
      </div>
    </div>
  );
}

/* ════════════════════════════════════
   CARD 3: In Interview
   Pulse indicator + activity heatmap
════════════════════════════════════ */
const HEAT_COLORS = ['#e5e3d8', '#c0dd97', '#97c459', '#639922'];

export function InInterviewCard({ 
  value = 0, 
  heatData = [1,2,1,3,2,0,1,0,2,0,0,0,1,0,0,0,0,0,0,0] 
}: {
  value: number;
  heatData?: number[];
}) {
  const activePct = value > 0 ? 100 : 0;
  
  return (
    <div className="kpi-card card-interview">
      <div className="live-header">
        <div className="pulse-dot" />
        <div className="kpi-label">In Interview</div>
      </div>
      <div className="kpi-value">{value}</div>
      <div style={{ display:'flex', alignItems:'center', gap:6, marginTop:4, marginBottom:0 }}>
        <span className="kpi-muted">{activePct}% in active process</span>
        <span className="kpi-muted">· {value > 0 ? 'pipeline active' : 'pipeline idle'}</span>
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(10, 1fr)', gap:'3px', marginTop:'12px' }}>
        {heatData.map((level, i) => (
          <div
            key={i}
            title={`Activity level: ${level}`}
            style={{ 
              height:'12px', 
              borderRadius:'2px', 
              background: HEAT_COLORS[level], 
              transition:'transform 0.1s', 
              cursor:'default' 
            }}
            onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.3)'}
            onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
          />
        ))}
      </div>
      <div style={{ fontSize:'10px', color:'#b4b2a9', marginTop:'6px' }}>
        Interview activity heatmap
      </div>
    </div>
  );
}

/* ════════════════════════════════════
   CARD 4: Offered
   Split value + rate + trend line + 3-col footer
════════════════════════════════════ */
export function OfferedCard({ 
  value = 0, 
  offerRate = 0, 
  trendPoints = [28,26,24,22,20,22,18,16,20,18,28], 
  thisWeek = 0, 
  accepted = 0, 
  avgDays = null 
}: {
  value: number;
  offerRate: number;
  trendPoints?: number[];
  thisWeek?: number;
  accepted?: number;
  avgDays?: number | null;
}) {
  const W = 200, H = 36;
  const xs = trendPoints.map((_, i) => (i / (trendPoints.length - 1)) * W);
  const yMin = Math.min(...trendPoints);
  const yMax = Math.max(...trendPoints);
  const ys = trendPoints.map(p => H - ((p - yMin) / (yMax - yMin + 1)) * (H - 6) - 3);
  const pts = xs.map((x, i) => `${x},${ys[i]}`).join(' ');
  
  return (
    <div className="kpi-card card-offered">
      <div className="offered-body">
        <div className="kpi-label">Offered</div>
        <div className="offered-kpis">
          <div className="kpi-value">{value}</div>
          <div className="offered-rate">
            <div className="offered-rate-val">{offerRate}%</div>
            <div className="offered-rate-lbl">offer rate</div>
          </div>
        </div>
      </div>
      <div className="trend-strip">
        <svg className="trend-svg" viewBox={`0 0 ${W} ${H}`} height={H} preserveAspectRatio="none">
          <polyline
            points={pts}
            fill="none" 
            stroke="#b5d4f4" 
            strokeWidth="1.5"
            strokeLinecap="round" 
            strokeLinejoin="round"
          />
          <circle cx={xs[xs.length-1]} cy={ys[ys.length-1]} r="3" fill="#378add" />
        </svg>
      </div>
      <div className="offered-footer">
        <div className="footer-stat">
          <div className="fs-val">{thisWeek}</div>
          <div className="fs-lbl">This week</div>
        </div>
        <div className="footer-stat">
          <div className="fs-val">{accepted}</div>
          <div className="fs-lbl">Accepted</div>
        </div>
        <div className="footer-stat">
          <div className="fs-val">{avgDays !== null ? avgDays : '—'}</div>
          <div className="fs-lbl">Avg. days</div>
        </div>
      </div>
    </div>
  );
}

/* ════════════════════════════════════
   CARD 5: Rejected
   Heat gradient gauge + segment bar
════════════════════════════════════ */
export function RejectedCard({ 
  value = 0, 
  total = 0, 
  delta = 0 
}: {
  value: number;
  total: number;
  delta?: number;
}) {
  const pct = total > 0 ? value / total : 0;
  const markerPct = Math.min(Math.max(pct * 100, 4), 96);
  const filled = Math.round(pct * 20);
  
  return (
    <div className="kpi-card card-rejected">
      <div className="rejected-header">
        <div className="kpi-label">Rejected</div>
        <div className="icon-pill">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M2 4h8M4 2l-2 2 2 2M5 8h5M7 7l2 1-2 1" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Filter rate
        </div>
      </div>
      <div className="kpi-value">{value}</div>
      <div style={{ marginTop:4, marginBottom:0, display:'flex', alignItems:'center', gap:4 }}>
        {delta > 0 ? (
          <>
            <div style={{color:'#a32d2d'}}><ArrowDown /></div>
            <span style={{fontSize:12,color:'#a32d2d'}}>+{delta}% not selected</span>
          </>
        ) : (
          <>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M3 6h6" stroke="#0f6e56" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
            <span style={{fontSize:12,color:'#888780'}}>0% not selected</span>
          </>
        )}
      </div>
      <div className="heat-bar-wrap">
        <div className="heat-track" />
        <div className="heat-marker" style={{ left: `${markerPct}%` }} />
      </div>
      <div className="heat-labels">
        <span>Low</span>
        <span>Medium</span>
        <span>High</span>
      </div>
      <div className="seg-bar">
        {Array.from({ length: 20 }, (_, i) => (
          <div 
            key={i} 
            className={`seg-bar-item ${i < filled ? 'seg-filled' : 'seg-empty'}`} 
            style={{ flex: 1 }} 
          />
        ))}
      </div>
      <div className="seg-footer">
        <span>{value} rejected</span>
        <span>{total - value} active</span>
      </div>
    </div>
  );
}

/* ════════════════════════════════════
   KPI GRID — Composed Dashboard Row
════════════════════════════════════ */
export interface KPIData {
  totalCandidates: number;
  shortlisted: number;
  inInterview: number;
  offered: number;
  rejected: number;
  weeklyTrend?: number[];
  delta?: number;
  shortlistedDelta?: number;
  shortlistedPrev?: number;
  offerRate?: number;
  rejectedDelta?: number;
}

export function KPIGrid({ data }: { data: KPIData }) {
  const {
    totalCandidates = 0,
    shortlisted = 0,
    inInterview = 0,
    offered = 0,
    rejected = 0,
    weeklyTrend = [0, 0, 0, 0, 0, 0, 0, 0, 0, totalCandidates],
    delta = 0,
    shortlistedDelta = 0,
    shortlistedPrev = 0,
    offerRate = totalCandidates > 0 ? Math.round((offered / totalCandidates) * 100) : 0,
    rejectedDelta = 0,
  } = data;
  
  return (
    <>
      <style>{styles}</style>
      <div className="kpi-grid">
        <TotalCandidatesCard 
          value={totalCandidates} 
          weeklyData={weeklyTrend}
          delta={delta}
        />
        <ShortlistedCard 
          value={shortlisted} 
          total={totalCandidates}
          delta={shortlistedDelta}
          prevValue={shortlistedPrev}
        />
        <InInterviewCard 
          value={inInterview} 
        />
        <OfferedCard 
          value={offered} 
          offerRate={offerRate}
          thisWeek={0}
          accepted={0}
          avgDays={null}
        />
        <RejectedCard 
          value={rejected} 
          total={totalCandidates}
          delta={rejectedDelta}
        />
      </div>
    </>
  );
}
