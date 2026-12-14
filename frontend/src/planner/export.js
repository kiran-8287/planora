import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DrawingScene, drawingBounds, drawingPrimitives } from '../DrawingScene.jsx';
import { formatLength, itemCenter, roomAtPoint } from './model.ts';
import { createVectorPdf } from './pdf.js';

const PAPER = { a4: [210, 297], letter: [215.9, 279.4], a3: [297, 420] };
const MARGIN = 12;
const HEADER = 26;
const FOOTER = 18;
const PAGE_GAP = 8;
const h = React.createElement;

function selectedFloors(project, options) {
  if (Array.isArray(options.floorIds) && options.floorIds.length) {
    return project.floors.filter((floor) => options.floorIds.includes(floor.id));
  }
  if (options.scope === 'project') return project.floors;
  const active = project.floors.find((floor) => floor.id === (options.floorId || project.activeFloorId));
  return active ? [active] : project.floors.slice(0, 1);
}

function scaleBarWidth(maxLength) {
  const candidates = [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50];
  return candidates.find((length) => length <= maxLength) || 0;
}

function northMarker(angle, pageWidth) {
  if (!Number.isFinite(angle)) return [];
  const radians = (angle % 360) * Math.PI / 180;
  const x = pageWidth - MARGIN - 6;
  const y = MARGIN + 5;
  const dx = Math.sin(radians);
  const dy = -Math.cos(radians);
  const tip = { x: x + dx * 5, y: y + dy * 5 };
  return [
    {
      type: 'line',
      attrs: { x1: x - dx * 4, y1: y - dy * 4, x2: tip.x, y2: tip.y, stroke: '#0f172a', strokeWidth: 0.25 },
    },
    {
      type: 'polygon',
      attrs: {
        points: [
          [tip.x, tip.y], [tip.x - dx * 2.5 - dy, tip.y - dy * 2.5 + dx],
          [tip.x - dx * 2.5 + dy, tip.y - dy * 2.5 - dx],
        ].map((point) => point.join(',')).join(' '),
        fill: '#0f172a',
      },
    },
    { type: 'text', attrs: { x: x - 8, y: y + 1, fontSize: 2.8, textAnchor: 'middle', fill: '#0f172a' }, text: 'N' },
  ];
}

function pagePlan(project, options = {}) {
  const size = PAPER[options.paper] || PAPER.a4;
  const [widthMm, heightMm] = options.orientation === 'portrait' ? size : [...size].reverse();
  const printWidthMm = widthMm - 2 * MARGIN;
  const printHeightMm = heightMm - HEADER - FOOTER;
  const floors = selectedFloors(project, options);
  if (!floors.length) throw new Error('Select at least one floor to export.');
  const setScale = options.scale === 'fit' || options.scale === undefined ? null : Number(options.scale);
  if (setScale !== null && (!Number.isFinite(setScale) || setScale < 1 || setScale > 10000)) {
    throw new Error('Enter a scale denominator between 1 and 10,000.');
  }
  const display = {
    units: project.units,
    showDimensions: options.annotations !== false && options.showDimensions !== false,
    showLabels: options.annotations !== false && options.showLabels !== false,
    showFurniture: options.showFurniture !== false,
    showAreas: options.annotations !== false && options.showAreas === true,
    precision: project.settings?.dimensionPrecision,
  };
  const decorations = options.annotations === false ? [] : northMarker(project.settings?.northAngle, widthMm);
  const date = project.updatedAt ? new Date(project.updatedAt) : null;
  const sheetDate = date && Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : '';
  return floors.map((floor, index) => {
    const raw = drawingBounds(floor, { ...display, padding: 200 });
    const bounds = {
      minX: Number.isFinite(raw?.minX) ? raw.minX : -1000,
      minY: Number.isFinite(raw?.minY) ? raw.minY : -1000,
      width: Number.isFinite(raw?.width) ? Math.max(100, raw.width) : 2000,
      height: Number.isFinite(raw?.height) ? Math.max(100, raw.height) : 2000,
    };
    const fitScale = Math.min(printWidthMm / bounds.width, printHeightMm / bounds.height);
    const scaleMm = setScale ? 1 / setScale : fitScale;
    const drawingWidthMm = bounds.width * scaleMm;
    const drawingHeightMm = bounds.height * scaleMm;
    const scaleBarMm = scaleBarWidth(Math.min(bounds.width / 3, 40 / scaleMm));
    return {
      floor,
      display,
      bounds,
      widthMm,
      heightMm,
      printWidthMm,
      printHeightMm,
      drawingWidthMm,
      drawingHeightMm,
      marginMm: MARGIN,
      headerMm: HEADER,
      scaleMm,
      scaleBarMm,
      scaleBarLabel: formatLength(scaleBarMm, project.units),
      scaleLabel: setScale ? 'Scale 1:' + setScale + ' at 100%' : 'Fit to sheet',
      title: project.name,
      floorName: floor.name,
      pageLabel: ['Sheet ' + (index + 1) + ' of ' + floors.length, sheetDate].filter(Boolean).join('  •  '),
      decorations,
      fits: drawingWidthMm <= printWidthMm + 0.001 && drawingHeightMm <= printHeightMm + 0.001,
    };
  });
}

export function previewExport(project, options = {}) {
  const pages = pagePlan(project, options);
  return {
    widthMm: pages[0].widthMm,
    heightMm: pages[0].heightMm,
    fits: pages.every((page) => page.fits),
    pages: pages.map(({ floor, fits, drawingHeightMm, drawingWidthMm }) => ({
      floorId: floor.id,
      name: floor.name,
      fits,
      drawingWidthMm,
      drawingHeightMm,
    })),
  };
}

function sheetSvg(page, index) {
  const x = page.marginMm + (page.printWidthMm - page.drawingWidthMm) / 2;
  const y = page.headerMm + (page.printHeightMm - page.drawingHeightMm) / 2;
  const scaleLine = page.scaleBarMm * page.scaleMm;
  const scaleStart = page.widthMm / 2 - scaleLine / 2;
  const scaleEnd = page.widthMm / 2 + scaleLine / 2;
  const scaleY = page.heightMm - page.marginMm - 2;
  return h('g', { key: page.floor.id, transform: 'translate(0 ' + index * (page.heightMm + PAGE_GAP) + ')' },
    h('rect', { x: 0, y: 0, width: page.widthMm, height: page.heightMm, fill: '#fff' }),
    h('text', { x: page.marginMm, y: page.marginMm + 3, fontSize: 4.6, fontWeight: 600 }, page.title),
    h('text', { x: page.marginMm, y: page.marginMm + 7.5, fontSize: 2.9 }, page.floorName),
    page.decorations.map(({ type, attrs, text }, key) => h(type, { ...attrs, key }, text)),
    h('g', { transform: 'translate(' + x + ' ' + y + ') scale(' + page.scaleMm + ') translate(' + -page.bounds.minX + ' ' + -page.bounds.minY + ')' },
      h(DrawingScene, { floor: page.floor, ...page.display })),
    h('text', { x: page.marginMm, y: page.heightMm - page.marginMm + 1, fontSize: 2.8 }, page.pageLabel),
    h('text', { x: page.widthMm - page.marginMm, y: page.heightMm - page.marginMm + 1, fontSize: 2.8, textAnchor: 'end' }, page.scaleLabel),
    scaleLine > 0 && h('g', null,
      h('path', { d: 'M' + scaleStart + ' ' + scaleY + ' H' + scaleEnd
        + ' M' + scaleStart + ' ' + (scaleY - 0.6) + ' v1.2 M' + scaleEnd + ' ' + (scaleY - 0.6) + ' v1.2',
        stroke: '#0f172a', strokeWidth: 0.25, fill: 'none' }),
      h('text', { x: page.widthMm / 2, y: scaleY + 3.5, textAnchor: 'middle', fontSize: 2.5 }, page.scaleBarLabel)));
}

function svgDocument(pages) {
  const widthMm = pages[0].widthMm;
  const heightMm = pages.length * (pages[0].heightMm + PAGE_GAP) - PAGE_GAP;
  const svg = renderToStaticMarkup(h('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    width: widthMm + 'mm',
    height: heightMm + 'mm',
    viewBox: '0 0 ' + widthMm + ' ' + heightMm,
    role: 'img',
    fontFamily: 'Arial, sans-serif',
    fill: '#0f172a',
  }, h('title', null, pages[0].title), pages.map(sheetSvg)));
  return { svg, widthMm, heightMm };
}

async function pngImage(document, dpi) {
  const ratio = dpi / 25.4;
  const width = Math.max(1, Math.round(document.widthMm * ratio));
  const height = Math.max(1, Math.round(document.heightMm * ratio));
  if (width > 16384 || height > 16384 || width * height > 40_000_000) {
    throw new Error('This PNG would be too large. Select fewer floors or choose a lower resolution.');
  }
  const canvas = window.document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('PNG export is unavailable in this browser.');
  const url = URL.createObjectURL(new Blob([document.svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('The floor drawing could not be rasterized.'));
      image.src = url;
    });
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('The PNG could not be encoded.')), 'image/png');
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function csvCell(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^\s*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function lineAmount(minorUnits, decimals) {
  if (typeof minorUnits !== 'bigint' && !Number.isSafeInteger(minorUnits)) return '';
  const digits = String(minorUnits).padStart(decimals + 1, '0');
  return decimals ? digits.slice(0, -decimals) + '.' + digits.slice(-decimals) : digits;
}

export function buildCostCsv(project, options = {}) {
  const currency = project.currency || 'USD';
  const decimals = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
  const rows = [['Floor', 'Room', 'Item', 'Quantity', 'Currency', 'Unit cost', 'Subtotal', 'Pricing']];
  let total = 0n;
  let unpriced = 0;
  for (const floor of selectedFloors(project, options)) {
    for (const item of floor.items) {
      const room = item.roomId === undefined
        ? roomAtPoint(floor, itemCenter(item))
        : floor.rooms.find((candidate) => candidate.id === item.roomId);
      const amount = lineAmount(item.costMinor, decimals);
      if (amount === '') unpriced += 1;
      else total += BigInt(item.costMinor);
      rows.push([floor.name, room?.name || 'Unassigned', item.name || item.type, 1, currency, amount, amount, amount === '' ? 'Unpriced' : 'Priced']);
    }
  }
  rows.push(['', '', 'Total', rows.length - 1, currency, '', lineAmount(total, decimals), unpriced ? unpriced + ' unpriced' : 'All items priced']);
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

function download(blob, filename) {
  const anchor = window.document.createElement('a');
  const url = URL.createObjectURL(blob);
  anchor.href = url;
  anchor.download = filename;
  window.document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function safeName(name) {
  return name.trim().replace(/[^\p{L}\p{N}_.-]+/gu, '-').replace(/^[.-]+|[.-]+$/g, '').slice(0, 100) || 'planora-project';
}

export async function exportProject(project, options = {}) {
  const format = options.format || 'pdf';
  if (!['pdf', 'svg', 'png', 'csv', 'json'].includes(format)) throw new Error('Choose a supported export format.');
  const filename = safeName(project.name) + (format === 'json' ? '.planora.json' : '.' + format);
  let blob;
  if (format === 'json') {
    const bundle = { format: 'planora-project', project, exportedAt: new Date().toISOString() };
    blob = new Blob([JSON.stringify(bundle, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
  } else if (format === 'csv') {
    blob = new Blob([buildCostCsv(project, options)], { type: 'text/csv;charset=utf-8' });
  } else {
    const pages = pagePlan(project, options);
    const overflow = pages.find((page) => !page.fits);
    if (overflow) {
      throw new Error(overflow.floorName + ' does not fit on this sheet at the selected scale. Choose a larger sheet or Fit to sheet.');
    }
    if (format === 'pdf') {
      const pdf = createVectorPdf(pages.map((page) => ({
        ...page,
        primitives: drawingPrimitives(page.floor, page.display),
      })));
      blob = new Blob([pdf], { type: 'application/pdf' });
    } else {
      const document = svgDocument(pages);
      blob = format === 'svg'
        ? new Blob([document.svg], { type: 'image/svg+xml;charset=utf-8' })
        : await pngImage(document, Math.max(72, Math.min(600, Number(options.pngDpi) || 144)));
    }
  }
  if (options.download !== false) download(blob, filename);
  return { filename, format, blob };
}
