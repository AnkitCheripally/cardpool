import { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';
import { formatInr } from '../../lib/money';

export function CountUp({ paise, className }: { paise: number; className?: string }) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(paise);
  const prev = useRef(paise);
  useEffect(() => {
    if (reduce) {
      setDisplay(paise);
      prev.current = paise;
      return;
    }
    const controls = animate(prev.current, paise, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(Math.round(v)),
    });
    prev.current = paise;
    return () => controls.stop();
  }, [paise, reduce]);
  return <span className={`tnum ${className ?? ''}`}>{formatInr(display)}</span>;
}
