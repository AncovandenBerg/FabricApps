export type TileInfo = { title: string; what: string; sources: string[]; owner: string };

// Fictional metadata shown on the tile backsides (editable in admin mode)
export const INITIAL_INFO: Record<string, TileInfo> = {
  revenue: { title: 'Revenue', what: 'Net invoiced sales, excl. VAT', sources: ['ERP → Lakehouse · daily 06:00'], owner: 'Sophie de Vries · Sales Finance' },
  orders: { title: 'Orders', what: 'Confirmed orders, incl. web shop', sources: ['Order system · hourly'], owner: 'Mark Jansen · Sales Ops' },
  stock: { title: 'Stock cover', what: 'Stock ÷ daily demand. Target ≥ 14 days', sources: ['Warehouse system · daily'], owner: 'Lena Bakker · Supply Chain' },
  chart: { title: 'Sales vs forecast', what: 'Monthly sales against the ML demand forecast', sources: ['Fabric ML model · weekly retrain'], owner: 'Tom Visser · Data Science' },
};

export const PEOPLE = [
  'Sophie de Vries · Sales Finance',
  'Mark Jansen · Sales Ops',
  'Lena Bakker · Supply Chain',
  'Tom Visser · Data Science',
  'Anco van den Berg · Data & AI',
];
