export const GoalRing = ({
  ratio,
  size = 52,
  stroke = 5,
}: {
  ratio: number
  size?: number
  stroke?: number
}): React.JSX.Element => {
  const clamped = Math.max(0, Math.min(1, ratio))
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const done = ratio >= 1
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        className="text-border"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - clamped)}
        style={{ stroke: done ? '#34D399' : 'hsl(var(--primary))' }}
        className="transition-[stroke-dashoffset] duration-500 ease-out"
      />
    </svg>
  )
}
