import { useRef, useState, useEffect, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";

type Props = { value: number; onChange: (v: number) => void };

export default function VolumeSlider({ value, onChange }: Props) {
  const barRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hover, setHover] = useState(false);

  const pct = Math.round(value * 100);

  const setFromClientX = useCallback((clientX: number) => {
    const bar = barRef.current; if (!bar) return;
    const r = bar.getBoundingClientRect();
    const v = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    onChange(v);
  }, [onChange]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDragging(true);
    setFromClientX(e.clientX);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setFromClientX(e.clientX);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    (e.target as Element).releasePointerCapture?.(e.pointerId);
    setDragging(false);
  };

  useEffect(() => {
    if (!dragging) return;
    const stop = () => setDragging(false);
    window.addEventListener("pointerup", stop);
    return () => window.removeEventListener("pointerup", stop);
  }, [dragging]);

  const showBubble = dragging || hover;

  return (
    <div
      className={"vol-slider" + (dragging ? " dragging" : "") + (hover ? " hover" : "")}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      <div
        ref={barRef}
        className="vol-bar"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <motion.div
          className="vol-fill"
          animate={{ width: `${pct}%` }}
          transition={dragging ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36, mass: 0.6 }}
        />
        <AnimatePresence>
          {showBubble && (
            <motion.div
              key="bubble"
              className="vol-bubble"
              style={{ left: `${pct}%` }}
              initial={{ opacity: 0, y: 4, x: "-50%" }}
              animate={{ opacity: 1, y: 0, x: "-50%" }}
              exit={{ opacity: 0, y: 4, x: "-50%" }}
              transition={{ duration: 0.18, ease: [0.22, 0.61, 0.36, 1] }}
            >
              {pct}%
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
