import { figureFor } from './gender';
import { look, SKIN } from './people';

/**
 * The photo on an ID card: head and shoulders, drawn like the figure that
 * walks into the office. Decorative, so it carries no title: the name sits in
 * text beside it.
 */
export function Portrait({ name, seed }: { name: string; seed: string }) {
  const { coat, hair } = look(seed);
  const woman = figureFor(name) === 'female';
  return (
    <svg viewBox="0 0 100 120" aria-hidden="true" className="h-full w-full">
      <rect width="100" height="120" fill="#8a9aa6" />
      <rect y="84" width="100" height="36" fill="#7a8a96" />
      {woman && <rect x="29" y="34" width="42" height="64" rx="19" fill={hair} />}
      <path d="M8 120 Q10 92 36 86 L64 86 Q90 92 92 120 Z" fill={coat} />
      <polygon points="41,86 59,86 50,106" fill="#e9e1c8" />
      {!woman && <polygon points="48,92 52,92 54,114 46,114" fill="#8a2a1e" />}
      <rect x="44" y="74" width="12" height="14" fill={SKIN} />
      <ellipse cx="50" cy="58" rx="17" ry="20" fill={SKIN} />
      <path
        d={
          woman
            ? 'M32 56 Q30 34 50 34 Q70 34 68 56 Q62 44 50 44 Q38 44 32 56Z'
            : 'M33 54 Q31 36 50 36 Q69 36 67 54 Q61 45 50 45 Q39 45 33 54Z'
        }
        fill={hair}
      />
      <circle cx="43" cy="59" r="1.9" fill="#2a2218" />
      <circle cx="57" cy="59" r="1.9" fill="#2a2218" />
      <rect x="46" y="70" width="8" height="1.8" fill={woman ? '#a03a3a' : '#6a3a2a'} />
    </svg>
  );
}
