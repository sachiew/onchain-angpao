"use client";

import { useState } from "react";
import { OpenEnvelope } from "./open-envelope";
import { Reveal } from "./reveal";
import { VideoEmbed } from "./video-embed";
import { getTheme } from "../lib/themes";
import { THEME_VIDEOS } from "../lib/video";
import { useT } from "../lib/i18n";
import { luckyEightCents } from "../lib/split";

const VARIANTS = {
  cny: { theme: getTheme(0), video: THEME_VIDEOS.cny },
  xmas: { theme: getTheme(3), video: THEME_VIDEOS.christmas },
} as const;
type Variant = keyof typeof VARIANTS;

/** Landing-page demo: tap the $88 angpao → confetti, a lucky amount with an 8, and the theme's song. */
export function TryLuck() {
  const t = useT();
  const [variant, setVariant] = useState<Variant>("cny");
  const [cents, setCents] = useState<number | null>(null);
  const [roll, setRoll] = useState(0);
  const { theme, video } = VARIANTS[variant];
  const open = cents !== null;

  const tryLuck = () => {
    setCents(luckyEightCents());
    setRoll((r) => r + 1);
  };
  const pick = (v: Variant) => {
    setVariant(v);
    setCents(null);
  };
  const seg = (active: boolean) =>
    `flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${active ? "bg-background shadow-sm" : "text-muted hover:text-foreground"}`;

  return (
    <div className="mx-auto w-full max-w-sm space-y-4">
      <OpenEnvelope
        key={variant}
        theme={theme}
        open={open}
        onOpen={tryLuck}
        closedLabel="$88.00"
        subLabel={`${t.common.packets(8)} · ${t.common.lucky}`}
        message={variant === "cny" ? t.home.demoCnyMsg : t.home.demoXmasMsg}
        canOpen
        tapHint={t.home.demoHint}
      >
        <Reveal key={roll} theme={theme} primary={`$${((cents ?? 0) / 100).toFixed(2)}`} celebrate />
        <button
          onClick={tryLuck}
          className="mx-auto block rounded-full bg-white/90 px-4 py-1.5 text-sm font-bold text-black transition active:scale-95"
        >
          {t.home.demoAgain}
        </button>
      </OpenEnvelope>

      {open && <VideoEmbed videoId={video.id} autoplay title={video.title} />}
      {open && <p className="text-center text-xs text-muted">{t.home.demoNote}</p>}

      <div className="flex rounded-xl bg-accent p-1" role="group">
        <button className={seg(variant === "cny")} aria-pressed={variant === "cny"} onClick={() => pick("cny")}>
          {t.home.demoCny}
        </button>
        <button className={seg(variant === "xmas")} aria-pressed={variant === "xmas"} onClick={() => pick("xmas")}>
          {t.home.demoXmas}
        </button>
      </div>
    </div>
  );
}
