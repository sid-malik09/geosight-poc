'use client';

const TIER_CONFIG = {
  HIGH: { bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300' },
  MEDIUM: { bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-300' },
  LOW: { bg: 'bg-red-100', text: 'text-red-800', border: 'border-red-300' },
};

interface ConfidenceBadgeProps {
  tier: 'HIGH' | 'MEDIUM' | 'LOW';
  score: number;
}

export default function ConfidenceBadge({ tier, score }: ConfidenceBadgeProps) {
  const config = TIER_CONFIG[tier];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold border ${config.bg} ${config.text} ${config.border}`}
    >
      <span
        className={`w-2 h-2 rounded-full ${
          tier === 'HIGH'
            ? 'bg-emerald-500'
            : tier === 'MEDIUM'
            ? 'bg-amber-500'
            : 'bg-red-500'
        }`}
      />
      {tier} — {score.toFixed(2)}
    </span>
  );
}
