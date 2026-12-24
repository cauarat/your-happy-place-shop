/**
 * Prints the product titles that still have no recording, in blocks to paste
 * into a text-to-speech tool by hand.
 *
 *     npm run -s voice:titles            # every block
 *     npm run -s voice:titles -- 1       # the first one alone
 *
 * The order is the catalogue's, and it is what matches a recording back to its
 * products when the audio is cut up — so a block is recorded exactly as printed.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { productLine, titleCue } from "../src/lib/voiceLines";

const BLOCK_CHARACTERS = 2000;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const catalog = JSON.parse(readFileSync(join(ROOT, "src/data/catalog.json"), "utf8")) as {
  designer: string;
  name: string;
}[];

const lines = new Map<string, string>();
for (const { designer, name } of catalog) {
  const cue = titleCue(designer, name);
  if (!cue || lines.has(cue)) continue;
  if (existsSync(join(ROOT, `public/audio/assistant/titles/${cue}.mp3`))) continue;
  lines.set(cue, `${productLine(designer, name)}.`);
}

const blocks: string[][] = [[]];
let size = 0;
for (const line of lines.values()) {
  if (size + line.length > BLOCK_CHARACTERS) {
    blocks.push([]);
    size = 0;
  }
  blocks[blocks.length - 1].push(line);
  size += line.length + 1;
}

const only = Number(process.argv[2]);
blocks.forEach((block, i) => {
  if (only && only !== i + 1) return;
  console.log(`# ${i + 1}/${blocks.length} — ${block.length} titles\n${block.join("\n")}\n`);
});
