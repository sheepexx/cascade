import { describe, expect, it } from "vitest";
import { makeDifficulty, makeRedPoint } from "../types";
import { chartFile, readChartFile, type SharedMapData } from "./sharedMap";

const data: SharedMapData = {
  meta: { title: "Song", artist: "Artist", creator: "Mapper" },
  timingPoints: [makeRedPoint(0, 180)],
  difficulties: [{ ...makeDifficulty("Hard", 4), notes: [{ id: "n1", column: 2, startTime: 1000 }] }],
};

describe("published chart files", () => {
  it("round-trips a chart through its gzip file", async () => {
    const file = await chartFile(data);
    expect(file.name).toBe("chart.json.gz");
    expect(file.blob.size).toBeGreaterThan(0);
    const read = await readChartFile(`owner/slug/${file.name}`, new Response(file.blob));
    expect(read).toEqual(data);
  });

  it("reads a plain chart file", async () => {
    const read = await readChartFile("owner/slug/chart.json", new Response(JSON.stringify(data)));
    expect(read).toEqual(data);
  });

  it("refuses a missing or unreadable file, so the page falls back to the database", async () => {
    await expect(readChartFile("owner/slug/chart.json", new Response("nope", { status: 404 }))).rejects.toThrow();
    await expect(readChartFile("owner/slug/chart.json", new Response("{\"meta\":1}"))).rejects.toThrow();
  });
});
