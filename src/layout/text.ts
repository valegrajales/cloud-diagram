import { create, type Font } from 'fontkit';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from '../paths.js';

let loaded: Promise<{ font: Font; bytes: Buffer }> | undefined;
export async function fontAsset(): Promise<{ font: Font; bytes: Buffer }> {
  return loaded ??= readFile(join(ROOT, 'assets', 'NotoSans-Regular.ttf')).then(bytes => ({
    font: create(bytes) as Font, bytes
  }));
}
export function measure(font: Font, text: string, size: number): number {
  return font.layout(text).glyphs.reduce((sum, glyph) => sum + glyph.advanceWidth, 0) * size / font.unitsPerEm;
}
export function wrap(font: Font, text: string, size: number, width: number): string[] {
  const result: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (measure(font, word, size) > width) {
      if (line) { result.push(line); line = ''; }
      let part = '';
      for (const char of word) {
        if (part && measure(font, part + char, size) > width) { result.push(part); part = ''; }
        part += char;
      }
      line = part;
    } else if (line && measure(font, `${line} ${word}`, size) > width) {
      result.push(line); line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) result.push(line);
  return result;
}
export const snap = (value: number): number => Math.ceil(value / 16) * 16;
