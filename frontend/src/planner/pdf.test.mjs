import test from 'node:test';
import assert from 'node:assert/strict';
import { createVectorPdf } from './pdf.js';

function sampleSheet(overrides = {}) {
  return {
    widthMm: 297,
    heightMm: 210,
    marginMm: 12,
    headerMm: 26,
    printWidthMm: 273,
    printHeightMm: 166,
    scaleMm: 1 / 50,
    bounds: { minX: 0, minY: 0, width: 2000, height: 1500 },
    title: 'Room (with window)',
    floorName: 'Ground floor',
    pageLabel: 'Sheet 1 of 1',
    scaleLabel: 'Scale 1:50 at 100%',
    primitives: [{
      type: 'line', attrs: { x1: 0, y1: 0, x2: 2000, y2: 0, stroke: '#334155', strokeWidth: 12 },
    }],
    ...overrides,
  };
}

test('vector PDF preserves physical sheet dimensions and prints 2 m as 40 mm at 1:50', () => {
  const text = new TextDecoder().decode(createVectorPdf([sampleSheet()]));
  assert.match(text, /\/MediaBox \[0 0 841\.8898 595\.2756\]/);
  assert.ok(text.includes('(Room \\(with window\\))'));
  assert.ok(text.includes('(Scale 1:50 at 100%)'));
  const match = /([\d.]+) ([\d.]+) m ([\d.]+) ([\d.]+) l S/.exec(text);
  assert.ok(match, 'drawing line remains a PDF vector');
  const printedMm = (Number(match[3]) - Number(match[1])) * 25.4 / 72;
  assert.ok(Math.abs(printedMm - 40) < 0.001);
  assert.equal(match[2], match[4]);
});

test('vector PDF emits complete page and cross-reference sections for several floors', () => {
  const pages = [sampleSheet(), sampleSheet({ floorName: 'Upper floor', pageLabel: 'Sheet 2 of 2' })];
  const text = new TextDecoder().decode(createVectorPdf(pages));
  assert.match(text, /\/Kids \[4 0 R 6 0 R\] \/Count 2/);
  assert.ok(text.includes('(Upper floor)'));
  const offset = Number(/startxref\n(\d+)/.exec(text)[1]);
  assert.equal(text.slice(offset, offset + 4), 'xref');
});

test('PDF pages can embed a raster isometric view alongside vector plan pages', () => {
  const image = {
    data: Uint8Array.from([0xff, 0xd8, 0x00, 0xff, 0xd9]),
    width: 2,
    height: 2,
    x: 12,
    y: 26,
    widthMm: 273,
    heightMm: 166,
  };
  const pdf = createVectorPdf([
    sampleSheet(),
    sampleSheet({ viewLabel: 'Isometric cutaway', primitives: [], image }),
  ]);
  const text = Array.from(pdf, byte => String.fromCharCode(byte)).join('');
  assert.match(text, /\/Kids \[4 0 R 6 0 R\] \/Count 2/);
  assert.match(text, /\/Subtype \/Image \/Width 2 \/Height 2/);
  assert.match(text, /\/Filter \/DCTDecode/);
  assert.ok(text.includes('/Im0 Do'));
  const offset = Number(/startxref\n(\d+)/.exec(text)[1]);
  assert.equal(text.slice(offset, offset + 4), 'xref');
});
