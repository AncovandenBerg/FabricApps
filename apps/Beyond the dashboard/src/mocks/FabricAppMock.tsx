import { useState, type ReactNode } from 'react';
import { FabricIqPanel } from './FabricIqPanel';
import { AdminCenter, FAILURE_COUNT } from './AdminCenter';
import { FeedbackPanel, INITIAL_ENTRIES, feedbackStats, type Entry } from './FeedbackPanel';
import { DEMAND, StockRunway } from './StockRunway';
import { OrderDialog } from './OrderDialog';
import { REGIONS as REG } from './data';
import { AdminSlideout } from './AdminSlideout';
import { INITIAL_INFO, type TileInfo } from './tileInfo';
import { FORECAST, MONTHS, REGIONS, SALES, linePoints, regionKpis } from './data';

export type Enhancements = [boolean, boolean, boolean];

function FlipTile({
  id, info, enabled, admin, flipped, onFlip, onEdit, className = '', big = false, note, children,
}: {
  id: string; info: TileInfo; enabled: boolean; admin: boolean; flipped: boolean;
  onFlip: () => void; onEdit: () => void;
  className?: string; big?: boolean; note?: string; children: ReactNode;
}) {
  const isFlipped = enabled && flipped;
  const gear = (
    <button type="button" className="info-btn gear pop" aria-label={`Edit ${info.title} metadata`} onClick={onEdit}>⚙</button>
  );
  return (
    <div className={`flip ${big ? 'big' : ''} ${isFlipped ? 'is-flipped' : ''}`} data-tile={id}>
      <div className="flip-inner">
        <div className={`face front ${className}`}>
          {children}
          {enabled && admin && gear}
          {enabled && (
            <button type="button" className="info-btn pop" aria-label={`About ${info.title}`} onClick={onFlip}>i</button>
          )}
        </div>
        <div className="face back">
          {admin && gear}
          <button type="button" className="info-btn" aria-label="Back" onClick={onFlip}>i</button>
          <h5>{info.title}</h5>
          <p>{info.what}</p>
          {big ? (
            <>
              {info.sources.map((src) => <p key={src}><span>Source</span> {src}</p>)}
              <p><span>Owner</span> <b>{info.owner}</b></p>
            </>
          ) : (
            <>
              <p className="one"><span className="trunc">🗄 {info.sources[0] ?? '—'}</span>{info.sources.length > 1 && <b className="more">+{info.sources.length - 1}</b>}</p>
              <p className="one">👤 <b>{info.owner}</b></p>
              {note && <p className="note">{note}</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const PIE_REGIONS = ['North', 'South', 'West'] as const;
const PIE_COLORS = ['#d4a017', '#4fb286', '#c1272d'];

// Orders share per region, taken from the region factors (they sum to 1).
function OrdersPie({ region }: { region: string }) {
  const R = 48;
  let angle = -Math.PI / 2;
  const slices = PIE_REGIONS.map((name, i) => {
    const share = REGIONS[name].factor;
    const a0 = angle;
    angle += share * 2 * Math.PI;
    const pt = (a: number) => `${50 + R * Math.cos(a)} ${50 + R * Math.sin(a)}`;
    const d = `M50 50 L${pt(a0)} A${R} ${R} 0 ${share > 0.5 ? 1 : 0} 1 ${pt(angle)} Z`;
    const dim = region !== 'All' && region !== name;
    return { name, share, d, color: PIE_COLORS[i], dim };
  });
  return (
    <div className="pie-row">
      <svg className="pie" viewBox="0 0 100 100" aria-label="Pie chart of orders by region">
        {slices.map((sl) => (
          <path key={sl.name} d={sl.d} fill={sl.color} stroke="#17382b" strokeWidth="2" opacity={sl.dim ? 0.3 : 1} />
        ))}
      </svg>
      <ul className="pie-legend">
        {slices.map((sl) => (
          <li key={sl.name} style={{ opacity: sl.dim ? 0.4 : 1 }}>
            <i style={{ background: sl.color }} /> {sl.name} <b>{Math.round(sl.share * 100)}%</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FabricAppMock({ on, admin, onRole }: { on: Enhancements; admin: boolean; onRole: (admin: boolean) => void }) {
  const [interactive, insight, act] = on;
  const [region, setRegion] = useState('All');
  const [month, setMonth] = useState<number | null>(null);
  const [fbOpen, setFbOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[]>(INITIAL_ENTRIES);
  const fb = feedbackStats(entries);
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const flip = (id: string) => setFlipped((f) => ({ ...f, [id]: !f[id] }));
  const [view, setView] = useState<'sales' | 'runway'>('sales');
  const [qty, setQty] = useState(0);
  const [reached, setReached] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [ordered, setOrdered] = useState<Record<string, number>>({});
  const [toast, setToast] = useState('');
  const changeRegion = (r: string) => {
    setRegion(r);
    setQty(0);
    setReached(false);
  };
  const lane = region === 'All' ? 'North' : region;
  const showRunway = interactive && view === 'runway';
  const [info, setInfo] = useState<Record<string, TileInfo>>(INITIAL_INFO);
  const [editing, setEditing] = useState<string | null>(null);
  const edit = (id: string) => {
    setEditing(id);
    setFlipped((f) => ({ ...f, [id]: true })); // show the backside so edits are visible
  };
  const patch = (id: string, p: Partial<TileInfo>) => setInfo((all) => ({ ...all, [id]: { ...all[id], ...p } }));
  const open = admin && insight && editing !== null ? editing : null;

  const kpis = regionKpis(region);
  const max = Math.max(...SALES);
  const scale = 115 / max;
  const lowStock = REGIONS[region].stockDays < 13;
  const selected = month === null ? null : `${MONTHS[month]}: €${Math.round(SALES[month] * REGIONS[region].factor)}k`;

  return (
    <div className="mock fab">
      <div className="fab-top">
        <b>🎄 Sales & Inventory Planner</b>
        <div className="role" role="group" aria-label="Role">
          <button type="button" className={admin ? '' : 'on'} onClick={() => onRole(false)}>User</button>
          <button type="button" className={admin ? 'on' : ''} onClick={() => onRole(true)}>Admin</button>
        </div>
        <span className="avatar">AB</span>
      </div>
      <div className="fab-body">
        {interactive && (
          <div className="chips pop">
            {Object.keys(REGIONS).map((r) => (
              <button
                key={r}
                type="button"
                className={r === region ? 'on' : ''}
                onClick={() => changeRegion(r)}
              >
                {r}
              </button>
            ))}
          </div>
        )}
        <div className="kpis">
          {kpis.map((k, i) => {
            const warn = insight && i === 2 && lowStock;
            const id = ['revenue', 'orders', 'stock'][i];
            return (
              <FlipTile
                key={k.label}
                id={id}
                info={info[id]}
                admin={admin}
                onEdit={() => edit(id)}
                enabled={insight}
                flipped={!!flipped[id]}
                onFlip={() => flip(id)}
                className={`kpi ${warn ? 'warn' : ''} ${id === 'orders' ? 'kpi-pie' : ''}`}
                note={id === 'orders' ? 'Yes, this is an evil pie chart' : undefined}
              >
                <small>{k.label}</small>
                {id === 'orders' ? (
                  <OrdersPie region={region} />
                ) : (
                  <>
                    <strong>{k.value}</strong>
                    <span>{warn ? '⚠ below target' : k.delta}</span>
                  </>
                )}
              </FlipTile>
            );
          })}
        </div>
        <div className={`fab-row ${insight || act ? '' : 'solo'}`}>
          <FlipTile id="chart" info={info.chart} admin={admin} onEdit={() => edit('chart')} big enabled={insight} flipped={!!flipped.chart} onFlip={() => flip('chart')} className="chart">
            <div className="chart-head">
              <small>{showRunway ? 'Stock runway' : (selected ?? (insight ? 'Sales vs forecast' : 'Sales by month'))}</small>
              {interactive && (
                <div className="seg pop">
                  <button type="button" className={showRunway ? '' : 'on'} onClick={() => setView('sales')}>Sales</button>
                  <button type="button" className={showRunway ? 'on' : ''} onClick={() => setView('runway')}>Stock runway</button>
                </div>
              )}
            </div>
            {showRunway ? (
              <StockRunway
                region={region}
                setRegion={changeRegion}
                qty={qty}
                setQty={setQty}
                ordered={ordered}
                reached={reached}
                onReach={(need) => { setQty(need); setReached(true); }}
                onOrder={() => setOrdering(true)}
              />
            ) : (
              <>
            <svg viewBox="0 0 300 150" preserveAspectRatio="none">
              {SALES.map((v, i) => (
                <rect
                  key={i}
                  className={interactive ? 'bar' : ''}
                  x={10 + i * 47}
                  y={140 - v * scale}
                  width={32}
                  height={v * scale}
                  fill={i === month ? '#ffe08a' : '#d4a017'}
                  onClick={() => interactive && setMonth(i === month ? null : i)}
                />
              ))}
              {insight && (
                <polyline
                  className="pop"
                  points={linePoints(FORECAST.map((v) => v * scale), 290, 130, 115)}
                  transform="translate(5 5)"
                  fill="none"
                  stroke="#e8f5e9"
                  strokeWidth="3"
                  strokeDasharray="6 4"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>
            <div className="months">{MONTHS.map((m) => <span key={m}>{m}</span>)}</div>
              </>
            )}
          </FlipTile>
          {(insight || act) && (
            <div className="fab-side">
              {insight && <FabricIqPanel />}
              {act && (
                <button
                  key={admin ? 'admin' : 'user'}
                  type="button"
                  className={`fb-btn pop ${admin ? 'admin' : ''}`}
                  onClick={() => setFbOpen(true)}
                >
                  <span>{admin ? '⚙ Admin center' : '💬 Give feedback'}</span>
                  <small>
                    {admin
                      ? `★ ${fb.avg.toFixed(1)} · ${FAILURE_COUNT} failures this week`
                      : `★ ${fb.avg.toFixed(1)} · ${fb.total} reviews`}
                  </small>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {ordering && (
        <OrderDialog
          region={lane}
          currentDays={REG[lane].stockDays + (ordered[lane] ?? 0)}
          qty={qty}
          setQty={setQty}
          onCancel={() => setOrdering(false)}
          onPlace={(supplier) => {
            const days = qty / DEMAND[lane];
            setOrdered((o) => ({ ...o, [lane]: (o[lane] ?? 0) + days }));
            setToast(`✓ Order placed: ${qty}k units for ${lane} · ${supplier}`);
            window.setTimeout(() => setToast(''), 3500);
            setOrdering(false);
            setReached(false);
            setQty(0);
          }}
        />
      )}
      {toast && <div className="toast pop">{toast}</div>}
      {act && fbOpen && admin && <AdminCenter entries={entries} onClose={() => setFbOpen(false)} />}
      {act && fbOpen && !admin && (
        <FeedbackPanel entries={entries} onSubmit={(e) => setEntries((l) => [e, ...l])} onClose={() => setFbOpen(false)} />
      )}
      {open && <AdminSlideout key={open} info={info[open]} onChange={(p) => patch(open, p)} onClose={() => setEditing(null)} />}
    </div>
  );
}
