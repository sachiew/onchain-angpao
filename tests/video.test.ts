import { describe, expect, it } from "vitest";
import { embedUrl, joinMessage, parseStart, parseYouTube, splitMessage } from "../app/lib/video";
import { byteLength } from "../app/lib/themes";

describe("parseYouTubeId", () => {
  it.each([
    ["https://youtu.be/b4SRZurGg1c?list=RDb4SRZurGg1c", "b4SRZurGg1c"],
    ["https://www.youtube.com/watch?v=E8gmARGvPlI&list=RDE8gmARGvPlI", "E8gmARGvPlI"],
    ["youtube.com/shorts/E8gmARGvPlI", "E8gmARGvPlI"],
    ["https://m.youtube.com/watch?v=b4SRZurGg1c", "b4SRZurGg1c"],
    ["https://music.youtube.com/watch?v=b4SRZurGg1c", "b4SRZurGg1c"],
    ["https://www.youtube.com/embed/b4SRZurGg1c", "b4SRZurGg1c"],
    ["b4SRZurGg1c", "b4SRZurGg1c"],
  ])("%s", (input, id) => expect(parseYouTube(input)?.id).toBe(id));

  it.each(["", "hello", "https://vimeo.com/123", "https://youtube.com/watch?v=short", "https://evil.com/watch?v=b4SRZurGg1c"])(
    "rejects %s",
    (input) => expect(parseYouTube(input)).toBeNull(),
  );
});

describe("message round-trip", () => {
  it("joins and splits", () => {
    const raw = joinMessage("恭喜发财！🍊", { id: "b4SRZurGg1c", start: 0 });
    expect(raw).toBe("恭喜发财！🍊 youtu.be/b4SRZurGg1c");
    expect(byteLength(raw) - byteLength("恭喜发财！🍊")).toBe(21);
    expect(splitMessage(raw)).toEqual({ greeting: "恭喜发财！🍊", video: { id: "b4SRZurGg1c", start: 0 } });
  });
  it("leaves plain greetings alone", () => {
    expect(joinMessage("Hi", null)).toBe("Hi");
    expect(splitMessage("Huat ah!")).toEqual({ greeting: "Huat ah!", video: null });
  });
  it("accepts a pasted link at the end (old clients)", () => {
    expect(splitMessage("Merry Xmas https://youtu.be/E8gmARGvPlI")).toEqual({ greeting: "Merry Xmas", video: { id: "E8gmARGvPlI", start: 0 } });
  });
});

describe("embedUrl", () => {
  it("starts Andy Lau at 0:13, others from the top", () => {
    expect(embedUrl("b4SRZurGg1c", { autoplay: true })).toContain("start=13");
    expect(embedUrl("E8gmARGvPlI")).not.toContain("start=");
  });
});

describe("start time (t=)", () => {
  it.each([
    ["https://youtu.be/Wb8Tq_HD4E8?t=5", 5],
    ["https://youtu.be/Wb8Tq_HD4E8?si=abc&t=95s", 95],
    ["https://www.youtube.com/watch?v=Wb8Tq_HD4E8&t=1m30s", 90],
    ["https://www.youtube.com/watch?v=Wb8Tq_HD4E8#t=1h2m3s", 3723],
    ["https://www.youtube.com/embed/Wb8Tq_HD4E8?start=42", 42],
    ["https://youtu.be/Wb8Tq_HD4E8", 0],
    ["https://youtu.be/Wb8Tq_HD4E8?t=junk", 0],
  ])("%s → %ds", (input, start) => expect(parseYouTube(input)).toEqual({ id: "Wb8Tq_HD4E8", start }));

  it("parses YouTube time formats", () => {
    expect(parseStart("5")).toBe(5);
    expect(parseStart("2m")).toBe(120);
    expect(parseStart("")).toBe(0);
    expect(parseStart(null)).toBe(0);
  });

  it("round-trips through the onchain message", () => {
    const raw = joinMessage("Huat ah!", { id: "Wb8Tq_HD4E8", start: 5 });
    expect(raw).toBe("Huat ah! youtu.be/Wb8Tq_HD4E8?t=5");
    expect(splitMessage(raw)).toEqual({ greeting: "Huat ah!", video: { id: "Wb8Tq_HD4E8", start: 5 } });
  });

  it("the link's t= wins over a video's default start", () => {
    expect(embedUrl("b4SRZurGg1c", { start: 60 })).toContain("start=60");
    expect(embedUrl("Wb8Tq_HD4E8", { start: 5 })).toContain("start=5");
  });
});
