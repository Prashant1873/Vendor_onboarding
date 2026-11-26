"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { RunEvent } from "@/lib/run-events";

// Magic UI Animated List's keyed entry transition, driven by the saved event feed.
export function AnimatedRunEvents({ events }: { events: RunEvent[] }) {
  const reducedMotion = useReducedMotion();
  const [snapshot, setSnapshot] = useState(() => ({
    events,
    seen: new Set(events.map(({ id }) => id)),
    incoming: new Set<string>(),
  }));
  if (events !== snapshot.events) {
    setSnapshot({
      events,
      seen: new Set([...snapshot.seen, ...events.map(({ id }) => id)]),
      incoming: new Set(events.filter(({ id }) => !snapshot.seen.has(id)).map(({ id }) => id)),
    });
  }
  return (
    <ol className="recent-events">
      {events.slice(-4).map(({ id, label, outcome }) => (
        <motion.li key={id} data-event-id={id}
          initial={!reducedMotion && snapshot.incoming.has(id) ? { opacity: 0, y: 6 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}>
          <strong>{label}</strong>
          <span>{outcome.replaceAll("-", " ")}</span>
        </motion.li>
      ))}
    </ol>
  );
}
