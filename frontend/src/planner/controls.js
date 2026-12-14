export const tools = [
  { id: 'select', title: 'Select', key: 'V', hint: 'Select an object to edit its properties.' },
  { id: 'pan', title: 'Pan', key: 'H', hint: 'Drag to move around the plan.' },
  { id: 'wall', title: 'Wall', key: 'W', hint: 'Pick a start and end point, or enter exact coordinates.' },
  { id: 'room', title: 'Room', key: 'B', hint: 'Pick opposite corners or enter the room size.' },
  { id: 'door', title: 'Door', key: 'D', hint: 'Choose the point on a wall for the center of the door.' },
  { id: 'window', title: 'Window', key: 'N', hint: 'Choose the point on a wall for the center of the window.' },
  { id: 'measure', title: 'Measure', key: 'M', hint: 'Pick two points to measure without changing the plan.' },
  { id: 'dimension', title: 'Dimension', key: 'T', hint: 'Pick two points to add a dimension to the drawing.' },
  { id: 'text', title: 'Text', key: 'X', hint: 'Click the plan to add a text note, then edit it in Properties.' },
];

export const toolShortcuts = new Map(tools.map(tool => [tool.key.toLowerCase(), tool.id]));

export const currencies = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD', 'AED'];

export function moneyFormatter(currency) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency });
  } catch {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });
  }
}

export function currencyScale(currency) {
  return 10 ** moneyFormatter(currency).resolvedOptions().maximumFractionDigits;
}

export function formatMoney(minor, currency) {
  return moneyFormatter(currency).format(minor / currencyScale(currency));
}

export function roomItems(floor, roomId, roomAtPoint) {
  return floor.items.filter(item => {
    if (item.roomId) return item.roomId === roomId;
    return roomAtPoint(floor, { x: item.x + item.width / 2, y: item.y + item.depth / 2 })?.id === roomId;
  });
}
