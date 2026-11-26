import { useRef, useState, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";

function fmt(ms: number) {
  if (!ms || ms < 0) return "0:00";
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

type Props = {
  position: number;
  duration: number;
  onSeek: (ms: number) => void;
};

export default function SeekBar({ position, duration, onSeek }: Props) {
  const barRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hover, setHover] = useState(false);
  const [hoverPct, setHoverPct] = useState<number | null>(null);

  const playPct = duration ? Math.min(100, (position / duration) * 100) : 0;

  const pctFromClientX = useCallback((clientX: number) => {
    const bar = barRef.current; if (!bar) return 0;
    const r = bar.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width));
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDragging(true);
    const p = pctFromClientX(e.clientX);
    setHoverPct(p * 100);
    onSeek(p * duration);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = pctFromClientX(e.clientX);
    setHoverPct(p * 100);
    if (dragging) onSeek(p * duration);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    (e.target as Element).releasePointerCapture?.(e.pointerId);
    setDragging(false);
  };

  const showBubble = (dragging || hover) && duration > 0 && hoverPct !== null;
  const bubblePct = dragging || hover ? (hoverPct ?? playPct) : playPct;
  const bubbleMs = (bubblePct / 100) * duration;

  return (
    <div className="np-bar">
      <span className="np-time">{fmt(position)}</span>
      <div
        className={"seek-slider" + (dragging ? " dragging" : "") + (hover ? " hover" : "")}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => { setHover(false); setHoverPct(null); }}
      >
        <div
          ref={barRef}
          className="seek-bar"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
        >
          <motion.div
            className="seek-fill"
            animate={{ width: `${playPct}%` }}
            transition={dragging ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36, mass: 0.6 }}
          />
          <AnimatePresence>
            {showBubble && (
              <motion.div
                key="bubble"
                className="seek-bubble"
                style={{ left: `${bubblePct}%` }}
                initial={{ opacity: 0, y: 4, x: "-50%" }}
                animate={{ opacity: 1, y: 0, x: "-50%" }}
                exit={{ opacity: 0, y: 4, x: "-50%" }}
                transition={{ duration: 0.18, ease: [0.22, 0.61, 0.36, 1] }}
              >
                {fmt(bubbleMs)}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <span className="np-time">{fmt(duration)}</span>
    </div>
  );
}
