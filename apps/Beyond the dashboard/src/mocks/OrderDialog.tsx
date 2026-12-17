import { useState } from 'react';
import { DEMAND } from './StockRunway';

const SUPPLIERS = [
  { name: 'Nordic Gifts BV', lead: 3 },
  { name: 'Decor Direct', lead: 5 },
  { name: 'EuroWare Logistics', lead: 2 },
];

export function OrderDialog({
  region, currentDays, qty, setQty, onCancel, onPlace,
}: {
  region: string;
  currentDays: number;
  qty: number;
  setQty: (q: number) => void;
  onCancel: () => void;
  onPlace: (supplier: string) => void;
}) {
  const [supplier, setSupplier] = useState(SUPPLIERS[0].name);
  const lead = SUPPLIERS.find((s) => s.name === supplier)!.lead;
  const days = qty / DEMAND[region];

  return (
    <div className="fb-scrim" onClick={onCancel}>
      <section className="fb-dialog order-dialog pop" role="dialog" aria-label="Place order" onClick={(e) => e.stopPropagation()}>
        <header>
          <h4>📦 Place order · {region}</h4>
          <button type="button" className="so-close" aria-label="Close" onClick={onCancel}>×</button>
        </header>

        <div className="ord-grid">
          <span>Quantity</span>
          <div className="ord-qty">
            <button type="button" onClick={() => setQty(Math.max(0, qty - 1))}>−</button>
            <b>{qty}k</b> units
            <button type="button" onClick={() => setQty(qty + 1)}>+</button>
          </div>

          <span>Supplier</span>
          <select value={supplier} onChange={(e) => setSupplier(e.target.value)}>
            {SUPPLIERS.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
          </select>

          <span>Delivery</span>
          <b>in {lead} days</b>

          <span>Stock cover</span>
          <b>{currentDays.toFixed(1)}d → <em>{(currentDays + days).toFixed(1)}d</em></b>
        </div>

        <footer>
          <button type="button" className="ghost-btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="so-done" disabled={qty === 0} onClick={() => onPlace(supplier)}>Place order</button>
        </footer>
      </section>
    </div>
  );
}
