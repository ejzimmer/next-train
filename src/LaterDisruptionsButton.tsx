import "./LaterDisruptionsButton.css";

interface LaterDisruptionsButtonProps {
  pressed: boolean;
  onToggle: () => void;
}

/** Shows or hides the disruptions starting after the coming week. */
export function LaterDisruptionsButton({ pressed, onToggle }: LaterDisruptionsButtonProps) {
  return (
    <button
      className="icon-button later-disruptions"
      aria-pressed={pressed}
      onClick={onToggle}
      aria-label="Show later disruptions"
      title="Show later disruptions"
    >
      <svg viewBox="0 0 24 24" aria-hidden>
        <rect x={2.5} y={4} width={19} height={17.5} rx={2.5} fill="none" stroke="currentColor" strokeWidth={2} />
        <path d="M2.5 8.5h19M7.5 2v4M16.5 2v4" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
        <mask id="later-disruptions-mark">
          <rect width={24} height={24} fill="#fff" />
          <path d="M12 13.3v2.6" stroke="#000" strokeWidth={1.7} strokeLinecap="round" />
          <circle cx={12} cy={17.7} r={0.9} fill="#000" />
        </mask>
        <path
          d="M12 10.3l5.3 9.2H6.7Z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth={1}
          strokeLinejoin="round"
          mask="url(#later-disruptions-mark)"
        />
      </svg>
    </button>
  );
}
