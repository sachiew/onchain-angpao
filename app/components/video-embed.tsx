"use client";

import { motion, useReducedMotion } from "motion/react";
import { embedUrl } from "../lib/video";

/** 16:9 YouTube embed. `autoplay` only plays with sound right after a tap (browser policy). */
export function VideoEmbed({
  videoId,
  start = 0,
  autoplay = false,
  title = "YouTube video",
  className = "",
}: {
  videoId: string;
  /** Seconds to start from (YouTube's `t=`); 0 = the video's default. */
  start?: number;
  autoplay?: boolean;
  title?: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={`${videoId}@${start}`}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className={`overflow-hidden rounded-2xl border border-border bg-black shadow-xl ${className}`}
    >
      <iframe
        src={embedUrl(videoId, { autoplay, start })}
        title={title}
        className="aspect-video w-full"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        loading={autoplay ? "eager" : "lazy"}
      />
    </motion.div>
  );
}
