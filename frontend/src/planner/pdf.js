const POINTS_PER_MM = 72 / 25.4;
const BEZIER_CIRCLE = 0.5522847498;
const encoder = new TextEncoder();

function fmt(value) {
  return Number(value.toFixed(4)).toString();
}

function color(value, opacity) {
  if (value === undefined || value === null || value === 'none' || value === 'transparent') return null;
  let channels = [15, 23, 42];
  const hex = /^#([\da-f]{6}|[\da-f]{3})$/i.exec(value)?.[1];
  const rgb = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/i.exec(value);
  let alpha = opacity === undefined ? 1 : Number(opacity);
  if (hex) {
    const parts = hex.length === 3 ? Array.from(hex, (character) => character.repeat(2)) : hex.match(/.{2}/g);
    channels = parts.map((part) => Number.parseInt(part, 16));
  } else if (rgb) {
    channels = rgb.slice(1, 4).map(Number);
    if (rgb[4] !== undefined) alpha *= Number(rgb[4]);
  } else if (value === 'white') {
    channels = [255, 255, 255];
  } else if (value === 'black') {
    channels = [0, 0, 0];
  }
  if (alpha <= 0) return null;
  return channels.map((channel) => fmt((channel * alpha + 255 * (1 - alpha)) / 255)).join(' ');
}

function pdfText(value) {
  const punctuation = new Map([
    ['€', 128], ['‚', 130], ['„', 132], ['…', 133], ['†', 134], ['‡', 135],
    ['‘', 145], ['’', 146], ['“', 147], ['”', 148], ['•', 149], ['–', 150], ['—', 151],
    ['−', 45], ['′', 39], ['″', 34], ['→', 62], ['↔', 45],
  ]);
  return '(' + Array.from(String(value ?? ''), (character) => {
    const point = character.codePointAt(0);
    if (character === '(' || character === ')' || character === '\\') return '\\' + character;
    if (point >= 32 && point <= 126) return character;
    if (point >= 160 && point <= 255) return '\\' + point.toString(8).padStart(3, '0');
    const alternate = punctuation.get(character);
    return alternate ? '\\' + alternate.toString(8).padStart(3, '0') : (/\s/.test(character) ? ' ' : '?');
  }).join('') + ')';
}

function estimateTextWidth(value, size) {
  const widths = {
    ' ': 278, i: 222, l: 222, I: 278, j: 222, t: 278, f: 278, '.': 278, ',': 278,
    r: 333, ':': 278, '!': 278, "'": 191, '"': 355, m: 833, w: 722, M: 833, W: 944,
    A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, J: 500,
    K: 667, L: 556, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611,
    U: 722, V: 667, X: 667, Y: 667, Z: 611,
  };
  return size * Array.from(String(value), (character) => widths[character] || 556).reduce((sum, width) => sum + width, 0) / 1000;
}

function textAt(value, x, y, size, { fill = '0.06 0.09 0.16', anchor = 'start' } = {}) {
  let alignedX = x;
  if (anchor === 'middle') alignedX -= estimateTextWidth(value, size) / 2;
  if (anchor === 'end') alignedX -= estimateTextWidth(value, size);
  return fill + ' rg BT /F1 ' + fmt(size) + ' Tf 1 0 0 1 ' + fmt(alignedX) + ' ' + fmt(y)
    + ' Tm ' + pdfText(value) + ' Tj ET\n';
}

function pointList(points) {
  const values = String(points ?? '').trim().split(/[,\s]+/).map(Number);
  if (values.length < 4 || values.length % 2 || values.some((value) => !Number.isFinite(value))) return [];
  return values.filter((_, index) => index % 2 === 0).map((x, index) => [x, values[index * 2 + 1]]);
}

function paintPrimitive(primitive, projectPoint, factor) {
  const attrs = primitive.attrs;
  if (!attrs) return '';
  const coord = (x, y) => projectPoint(Number(x), Number(y)).map(fmt).join(' ');
  const fill = color(attrs.fill, attrs.fillOpacity ?? attrs.opacity);
  const stroke = color(attrs.stroke, attrs.strokeOpacity ?? attrs.opacity);
  if (primitive.type === 'text') {
    const [x, y] = projectPoint(Number(attrs.x), Number(attrs.y));
    const fontSize = Number.parseFloat(attrs.fontSize ?? 100) * factor;
    if (!Number.isFinite(x + y + fontSize) || fontSize <= 0) return '';
    const baseline = attrs.dominantBaseline === 'middle' || attrs.dominantBaseline === 'central' ? y - fontSize * 0.32 : y;
    return textAt(primitive.text, x, baseline, fontSize, { fill: fill || undefined, anchor: attrs.textAnchor });
  }
  if (!fill && !stroke) return '';
  let commands = 'q ';
  if (fill) commands += fill + ' rg ';
  if (stroke) {
    commands += stroke + ' RG ' + fmt(Math.max(0.15, Number(attrs.strokeWidth ?? 1) * factor)) + ' w ';
    const joins = { miter: 0, round: 1, bevel: 2 };
    const caps = { butt: 0, round: 1, square: 2 };
    commands += (joins[attrs.strokeLinejoin] ?? 1) + ' j ' + (caps[attrs.strokeLinecap] ?? 1) + ' J ';
    if (attrs.strokeDasharray) {
      const dash = String(attrs.strokeDasharray).split(/[,\s]+/).map(Number).filter((value) => value > 0);
      if (dash.length) commands += '[' + dash.map((value) => fmt(value * factor)).join(' ') + '] 0 d ';
    }
  }
  if (primitive.type === 'line') {
    commands += coord(attrs.x1, attrs.y1) + ' m ' + coord(attrs.x2, attrs.y2) + ' l ';
  } else if (primitive.type === 'polygon' || primitive.type === 'polyline') {
    const points = pointList(attrs.points);
    if (!points.length) return '';
    commands += points.map(([x, y], index) => coord(x, y) + (index ? ' l ' : ' m ')).join('');
    if (primitive.type === 'polygon') commands += 'h ';
  } else if (primitive.type === 'circle') {
    const x = Number(attrs.cx);
    const y = Number(attrs.cy);
    const radius = Number(attrs.r);
    if (!Number.isFinite(x + y + radius) || radius <= 0) return '';
    const control = radius * BEZIER_CIRCLE;
    commands += coord(x + radius, y) + ' m '
      + coord(x + radius, y + control) + ' ' + coord(x + control, y + radius) + ' ' + coord(x, y + radius) + ' c '
      + coord(x - control, y + radius) + ' ' + coord(x - radius, y + control) + ' ' + coord(x - radius, y) + ' c '
      + coord(x - radius, y - control) + ' ' + coord(x - control, y - radius) + ' ' + coord(x, y - radius) + ' c '
      + coord(x + control, y - radius) + ' ' + coord(x + radius, y - control) + ' ' + coord(x + radius, y) + ' c h ';
  } else {
    return '';
  }
  return commands + (stroke && fill ? 'B' : stroke ? 'S' : 'f') + ' Q\n';
}

function sheetContent(page) {
  const point = (mm) => mm * POINTS_PER_MM;
  const pageWidth = point(page.widthMm);
  const pageHeight = point(page.heightMm);
  const drawingScale = point(page.scaleMm);
  const centerX = point(page.marginMm) + (point(page.printWidthMm) - page.bounds.width * drawingScale) / 2;
  const centerY = point(page.headerMm) + (point(page.printHeightMm) - page.bounds.height * drawingScale) / 2;
  const position = (x, y) => [
    centerX + (x - page.bounds.minX) * drawingScale,
    pageHeight - centerY - (y - page.bounds.minY) * drawingScale,
  ];
  const margin = point(page.marginMm);
  const titleBaseline = pageHeight - point(page.marginMm + 3);
  const footerBaseline = point(page.marginMm - 1);
  let commands = textAt(page.title, margin, titleBaseline, 13);
  commands += textAt(page.floorName, margin, titleBaseline - 13, 8);
  commands += textAt(page.viewLabel || '2D plan', pageWidth - margin, titleBaseline - 13, 8, { anchor: 'end' });
  commands += textAt(page.scaleLabel, pageWidth - margin, footerBaseline, 8, { anchor: 'end' });
  commands += textAt(page.pageLabel, margin, footerBaseline, 8);
  const scaleLine = page.scaleBarMm > 0 ? page.scaleBarMm * drawingScale : 0;
  if (scaleLine > 0) {
    const start = pageWidth / 2 - scaleLine / 2;
    const end = start + scaleLine;
    const y = footerBaseline + 4;
    commands += 'q 0.06 0.09 0.16 RG 0.7 w ' + fmt(start) + ' ' + fmt(y) + ' m ' + fmt(end) + ' ' + fmt(y) + ' l S '
      + fmt(start) + ' ' + fmt(y - 2) + ' m ' + fmt(start) + ' ' + fmt(y + 2) + ' l S '
      + fmt(end) + ' ' + fmt(y - 2) + ' m ' + fmt(end) + ' ' + fmt(y + 2) + ' l S Q\n';
    commands += textAt(page.scaleBarLabel, pageWidth / 2, y - 10, 7, { anchor: 'middle' });
  }
  const sheetPosition = (x, y) => [point(x), pageHeight - point(y)];
  for (const decoration of page.decorations || []) {
    commands += paintPrimitive(decoration, sheetPosition, POINTS_PER_MM);
  }
  if (page.image) {
    const imageX = point(page.image.x);
    const imageY = pageHeight - point(page.image.y + page.image.heightMm);
    const imageWidth = point(page.image.widthMm);
    const imageHeight = point(page.image.heightMm);
    commands += 'q ' + fmt(imageWidth) + ' 0 0 ' + fmt(imageHeight) + ' ' + fmt(imageX) + ' ' + fmt(imageY) + ' cm /Im0 Do Q\n';
  }
  for (const primitive of page.primitives) commands += paintPrimitive(primitive, position, drawingScale);
  return commands;
}

function bytes(value) {
  return typeof value === 'string' ? encoder.encode(value) : value;
}

function joinBytes(parts) {
  const output = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function imageObject(image) {
  const header = encoder.encode('<< /Type /XObject /Subtype /Image /Width ' + image.width
    + ' /Height ' + image.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '
    + image.data.length + ' >>\nstream\n');
  return joinBytes([header, image.data, encoder.encode('\nendstream')]);
}

export function createVectorPdf(pages) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  const pageIds = [];
  for (const page of pages) {
    const pageId = objects.length + 1;
    const contentId = pageId + 1;
    const imageId = page.image ? pageId + 2 : null;
    pageIds.push(pageId);
    const width = fmt(page.widthMm * POINTS_PER_MM);
    const height = fmt(page.heightMm * POINTS_PER_MM);
    const stream = sheetContent(page);
    const resources = imageId
      ? '/Resources << /Font << /F1 3 0 R >> /XObject << /Im0 ' + imageId + ' 0 R >> >>'
      : '/Resources << /Font << /F1 3 0 R >> >>';
    objects.push('', '');
    objects[pageId - 1] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + width + ' ' + height + '] '
      + resources + ' /Contents ' + contentId + ' 0 R >>';
    objects[contentId - 1] = encoder.encode('<< /Length ' + encoder.encode(stream).length + ' >>\nstream\n' + stream + 'endstream');
    if (page.image) objects.push(imageObject(page.image));
  }
  objects[1] = '<< /Type /Pages /Kids [' + pageIds.map((id) => id + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>';
  const chunks = [encoder.encode('%PDF-1.4\n')];
  const offsets = [0];
  let byteLength = chunks[0].length;
  for (const [index, object] of objects.entries()) {
    offsets.push(byteLength);
    const chunk = joinBytes([
      encoder.encode((index + 1) + ' 0 obj\n'),
      bytes(object),
      encoder.encode('\nendobj\n'),
    ]);
    chunks.push(chunk);
    byteLength += chunk.length;
  }
  chunks.push(encoder.encode('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n'
    + offsets.slice(1).map((offset) => String(offset).padStart(10, '0') + ' 00000 n \n').join('')
    + 'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + byteLength + '\n%%EOF\n'));
  return joinBytes(chunks);
}
