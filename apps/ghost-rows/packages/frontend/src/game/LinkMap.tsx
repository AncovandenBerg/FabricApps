import type { Card, Link } from './useGame';

/**
 * The evidence cards as a map: one dot per card on a ring, one line per
 * connection the player wrote. Cards with many lines sit at the hub of the
 * story, which is the visual answer to "what ties my findings together".
 */
export function LinkMap({ cards, links }: { cards: Card[]; links: Link[] }) {
  if (cards.length === 0) return null;
  const size = 320;
  const centre = size / 2;
  const radius = cards.length === 1 ? 0 : 118;
  const point = (index: number) => {
    const angle = (index / cards.length) * Math.PI * 2 - Math.PI / 2;
    return { x: centre + radius * Math.cos(angle), y: centre + radius * Math.sin(angle) };
  };
  const position = new Map(cards.map((card, index) => [card.id, point(index)]));
  const degree = new Map<string, number>();
  for (const link of links) {
    degree.set(link.fromCardId, (degree.get(link.fromCardId) ?? 0) + 1);
    degree.set(link.toCardId, (degree.get(link.toCardId) ?? 0) + 1);
  }

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`${cards.length} cards and ${links.length} connections`}
      className="mx-auto w-full max-w-[420px]"
    >
      {links.map((link) => {
        const a = position.get(link.fromCardId);
        const b = position.get(link.toCardId);
        if (!a || !b) return null;
        return (
          <g key={link.id}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--color-primary)" strokeWidth="1.5" />
            <text
              x={(a.x + b.x) / 2}
              y={(a.y + b.y) / 2}
              textAnchor="middle"
              fontSize="9"
              fill="var(--color-foreground)"
              stroke="var(--color-card)"
              strokeWidth="3"
              paintOrder="stroke"
            >
              {link.label.slice(0, 22)}
            </text>
          </g>
        );
      })}
      {cards.map((card, index) => {
        const p = position.get(card.id)!;
        const hub = (degree.get(card.id) ?? 0) >= 2;
        return (
          <g key={card.id}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hub ? 11 : 8}
              fill={hub ? 'var(--color-primary)' : 'var(--color-card)'}
              stroke="var(--color-primary)"
              strokeWidth="2"
            />
            <text x={p.x} y={p.y + 3} textAnchor="middle" fontSize="9" fill={hub ? 'var(--color-primary-foreground)' : 'var(--color-foreground)'}>
              {index + 1}
            </text>
            <title>{card.title}</title>
          </g>
        );
      })}
    </svg>
  );
}
