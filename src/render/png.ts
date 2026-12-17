import { Resvg } from '@resvg/resvg-js';
import { join } from 'node:path';
import { ROOT } from '../paths.js';

export async function png(svg: string): Promise<Buffer> {
  return new Resvg(svg, {
    font: { fontFiles: [join(ROOT, 'assets', 'NotoSans-Regular.ttf')], loadSystemFonts: false, defaultFontFamily: 'Noto Sans' },
    fitTo: { mode: 'original' }
  }).render().asPng();
}
