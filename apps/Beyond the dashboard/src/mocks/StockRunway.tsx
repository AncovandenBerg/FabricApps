import { REGIONS, regionKpis } from './data';

const LANES = ['North', 'South', 'West'];
const TARGET = 14;
const SCALE = 28; // days shown across the track
// Fictional daily demand per region (k units / day)
export const DEMAND: Record<string, number> = { North: 4.4, South: 3.9, West: 2.7 };

export function needToTarget(region: string, ordered = 0) {
  const gap = TARGET - REGIONS[region].stockDays - ordered;
  return gap > 0 ? Math.ceil(gap * DEMAND[region]) : 0;
}

export function StockRunway({
  region, setRegion, qty, setQty, ordered, reached, onReach, onOrder,
}: {
  region: string;
  setRegion: (r: string) => void;
  qty: number;
  setQty: (q: number) => void;
  ordered: Record<string, number>;
  reached: boolean;
  onReach: (need: number) => void;
  onOrder: () => void;
}) {
  const selected = region === 'All' ? 'North' : region;
  const extra = qty / DEMAND[selected];

  return (
    <div className="runway">
      <div className="lanes">
        {LANES.map((r) => {
          const stock = REGIONS[r].stockDays;
          const inc = ordered[r] ?? 0;
          const add = r === selected ? extra : 0;
          const total = stock + inc + add;
          const ok = total >= TARGET;
          const [rev, ord] = regionKpis(r);
          return (
            <button
              type="button"
              key={r}
              className={`lane ${r === selected ? 'sel' : ''}`}
              onClick={() => setRegion(r)}
            >
              <span className="lane-name">
                <b>{r}</b>
                <small>{rev.value} · {ord.value}</small>
              </span>
              <span className="track">
                <i className={`fill ${ok ? 'ok' : 'low'}`} style={{ width: `${(stock / SCALE) * 100}%` }} />
                {inc > 0 && (
                  <i className="inc" style={{ left: `${(stock / SCALE) * 100}%`, width: `${(inc / SCALE) * 100}%` }} title="Ordered, on its way" />
                )}
                {add > 0 && (
                  <i className="ext" style={{ left: `${((stock + inc) / SCALE) * 100}%`, width: `${(add / SCALE) * 100}%` }} />
                )}
                <i className="target" style={{ left: `${(TARGET / SCALE) * 100}%` }} />
              </span>
              <span className={`lane-days ${ok ? 'ok' : 'low'}`}>
                {total.toFixed(1)}d
              </span>
            </button>
          );
        })}
        <span className="target-label" style={{ left: `calc(var(--lane-left) + (100% - var(--lane-left) - var(--lane-right)) * ${TARGET / SCALE})` }}>
          14-day target
        </span>
      </div>
      <div className="whatif">
        <span>What if we reorder for <b>{selected}</b>?</span>
        <input
          type="range"
          min={0}
          max={40}
          value={qty}
          aria-label="Reorder quantity"
          onChange={(e) => setQty(Number(e.target.value))}
          onPointerUp={(e) => e.currentTarget.blur()}
        />
        <span className="whatif-out"><b>{qty}k</b> units → <b>+{extra.toFixed(1)}</b> days</span>
        <button type="button" onClick={() => onReach(needToTarget(selected, ordered[selected] ?? 0))}>Reach target</button>
        {reached && qty > 0 && <button type="button" className="order-btn pop" onClick={onOrder}>Order?</button>}
      </div>
    </div>
  );
}
