export const MONTHS = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const SALES = [62, 71, 58, 80, 95, 118];
export const FORECAST = [60, 68, 64, 76, 90, 104];
export const KPIS = [
  { label: 'Revenue', value: '€4.2M', delta: '+8%' },
  { label: 'Orders', value: '18.4K', delta: '+5%' },
  { label: 'Stock cover', value: '12 days', delta: '-3d' },
];

export function linePoints(values: number[], w: number, h: number, max = 130) {
  return values
    .map((v, i) => `${(i / (values.length - 1)) * w},${h - (v / max) * h}`)
    .join(' ');
}

export const REGIONS: Record<string, { factor: number; stockDays: number }> = {
  All: { factor: 1, stockDays: 12 },
  North: { factor: 0.4, stockDays: 9 },
  South: { factor: 0.35, stockDays: 16 },
  West: { factor: 0.25, stockDays: 14 },
};

export function regionKpis(region: string) {
  const { factor, stockDays } = REGIONS[region];
  return [
    { label: 'Revenue', value: `€${(4.2 * factor).toFixed(1)}M`, delta: '+8%' },
    { label: 'Orders', value: `${(18.4 * factor).toFixed(1)}K`, delta: '+5%' },
    { label: 'Stock cover', value: `${stockDays} days`, delta: '-3d' },
  ];
}
