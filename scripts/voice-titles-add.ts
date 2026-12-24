/**
 * Files the clips scripts/split-voice.py cut, under the names the site looks for.
 *
 *     npx vite-node scripts/voice-titles-add.ts block.txt out/
 *
 * `block.txt` is the block the recording was made from; its line order is what
 * says which clip is which.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { titleCue } from "../src/lib/voiceLines";

const AUDIO = join(dirname(fileURLToPath(import.meta.url)), "../public/audio/assistant");
const [blockFile, clipsDir] = process.argv.slice(2);

const lines = readFileSync(blockFile, "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"));
const clips = lines.map((_, i) => join(clipsDir, `${String(i + 1).padStart(3, "0")}.mp3`));
const missing = clips.filter((c) => !existsSync(c));
if (missing.length || existsSync(join(clipsDir, `${String(lines.length + 1).padStart(3, "0")}.mp3`))) {
  throw new Error(`${lines.length} lines do not match the clips in ${clipsDir}`);
}

const manifestPath = join(AUDIO, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
mkdirSync(join(AUDIO, "titles"), { recursive: true });
lines.forEach((text, i) => {
  // The printed line already carries the brand.
  const cue = titleCue("", text);
  copyFileSync(clips[i], join(AUDIO, "titles", `${cue}.mp3`));
  manifest[`titles/${cue}`] = { text, source: "manual" };
});
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(`${lines.length} titles added`);
