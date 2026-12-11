import "./LaterDisruptionsButton.css";

interface LaterDisruptionsButtonProps {
  pressed: boolean;
  onToggle: () => void;
}

/** Shows or hides the disruptions starting after the coming week. */
export function LaterDisruptionsButton({ pressed, onToggle }: LaterDisruptionsButtonProps) {
  return (
    <button className="later-disruptions" aria-pressed={pressed} title="Later disruptions" onClick={onToggle}>
      <svg viewBox="0 0 24 24" aria-hidden>
        <rect x={3.5} y={5} width={17} height={15} rx={2} fill="none" stroke="currentColor" strokeWidth={2} />
        <path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
        <path
          d="M10 13l3 2.5-3 2.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
