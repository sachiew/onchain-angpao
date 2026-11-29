/**
 * Optional YouTube video attached to an angpao.
 *
 * No program change: the video rides in the onchain greeting as a trailing
 * ` youtu.be/<id>` (21 bytes), plus `?t=<seconds>` when it starts mid-video, so it
 * still reads as a real link in explorers and old clients. The UI splits it back
 * out with `splitMessage`.
 */

const ID = /^[\w-]{11}$/;
const SUFFIX = /\s*(?:https?:\/\/)?youtu\.be\/([\w-]{11})(?:\?t=(\d{1,5}))?\s*$/;

export type Video = { id: string; start: number };

/** YouTube's `t` / `start` value → seconds: "5", "5s", "1m30s", "1h2m3s". 0 when absent or unreadable. */
export function parseStart(raw: string | null): number {
  if (!raw) return 0;
  if (/^\d+$/.test(raw)) return Number(raw);
  const m = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m || !(m[1] || m[2] || m[3])) return 0;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/** Video from a YouTube URL (watch, youtu.be, shorts, embed, live, music) or a bare ID, with its `t=` start. */
export function parseYouTube(input: string): Video | null {
  const s = input.trim();
  if (!s) return null;
  if (ID.test(s)) return { id: s, start: 0 };
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const [, first, second] = url.pathname.split("/");
    id = first === "watch" ? url.searchParams.get("v") : ["shorts", "embed", "live", "v"].includes(first) ? second : null;
  }
  if (!id || !ID.test(id)) return null;
  // Desktop "Share → Start at" also puts it in the #t= fragment on some links.
  const hashT = new URLSearchParams(url.hash.slice(1)).get("t");
  const start = parseStart(url.searchParams.get("t") ?? url.searchParams.get("start") ?? hashT);
  return { id, start: Math.min(start, 99_999) };
}

/** Greeting + optional video → the string stored onchain. */
export function joinMessage(greeting: string, video: Video | null): string {
  if (!video) return greeting;
  return `${greeting.trimEnd()} youtu.be/${video.id}${video.start ? `?t=${video.start}` : ""}`;
}

/** Onchain string → greeting shown to people + optional video. */
export function splitMessage(message: string): { greeting: string; video: Video | null } {
  const m = message.match(SUFFIX);
  if (!m) return { greeting: message, video: null };
  return { greeting: message.slice(0, m.index).trimEnd(), video: { id: m[1], start: Number(m[2] ?? 0) } };
}

/** Default start times (seconds) for known videos when the link has no `t=`, e.g. to skip an intro. */
const START_AT: Record<string, number> = {
  b4SRZurGg1c: 13, // Andy Lau · Gong Xi Fa Cai: straight to the song
};

/** Privacy-enhanced embed URL (no cookies until the viewer plays). */
export function embedUrl(videoId: string, { autoplay = false, start = 0 } = {}): string {
  const q = new URLSearchParams({ rel: "0", playsinline: "1", modestbranding: "1" });
  if (autoplay) q.set("autoplay", "1");
  const from = start || START_AT[videoId];
  if (from) q.set("start", String(from));
  return `https://www.youtube-nocookie.com/embed/${videoId}?${q}`;
}

/** Suggested videos for themes (by theme key). */
export const THEME_VIDEOS: Record<string, { id: string; title: string }> = {
  cny: { id: "b4SRZurGg1c", title: "Andy Lau · Gong Xi Fa Cai 恭喜发财" },
  christmas: { id: "E8gmARGvPlI", title: "Wham! · Last Christmas" },
};
