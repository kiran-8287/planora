import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('create a measured room, place furniture, save, and reopen it', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Project name').fill('Browser check');
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await expect(page.locator('.project-name')).toContainText('Browser check');

  const mobile = page.viewportSize().width <= 700;
  await page.locator('.tool-button').filter({ hasText: 'Room' }).click();
  if (mobile) await page.getByRole('button', { name: 'Toggle properties' }).click();
  const roomForm = page.locator('.right-panel form');
  await roomForm.getByLabel('Room name').fill('Measured room');
  await roomForm.getByLabel('Width').fill('4');
  await roomForm.getByLabel('Depth').fill('3');
  await roomForm.getByRole('button', { name: 'Add room' }).click();
  if (mobile) await page.getByRole('button', { name: 'Toggle library and floors' }).click();
  await expect(page.getByRole('button', { name: 'Measured room', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Measured room', exact: true }).click();
  if (mobile) await page.getByRole('button', { name: 'Toggle properties' }).click();
  await expect(page.getByText('12.00 m²')).toBeVisible();

  if (mobile) await page.getByRole('button', { name: 'Toggle library and floors' }).click();
  await page.getByRole('searchbox', { name: 'Search furniture' }).fill('Bed');
  await page.locator('.catalog-tile').first().click();
  if (mobile) await page.getByRole('button', { name: 'Toggle properties' }).click();
  const placement = page.locator('.right-panel form');
  await placement.getByLabel('X').fill('0');
  await placement.getByLabel('Y').fill('0');
  await placement.getByRole('button', { name: 'Place object' }).click();
  await page.locator('.tool-button').filter({ hasText: 'Select' }).click();
  await expect(page.locator('.floor-summary div').filter({ hasText: 'Objects' }).locator('dd')).toHaveText('1');
  if (mobile) await page.getByRole('button', { name: 'Toggle properties' }).click();
  await expect(page.locator('.save-state')).toHaveClass(/saved/, { timeout: 10_000 });

  await page.reload();
  await expect(page.locator('.project-name')).toContainText('Browser check');
  if (mobile) await page.getByRole('button', { name: 'Toggle library and floors' }).click();
  await expect(page.getByRole('button', { name: 'Measured room', exact: true })).toBeVisible();
  if (mobile) await page.getByRole('button', { name: 'Toggle properties' }).click();
  await expect(page.locator('.floor-summary div').filter({ hasText: 'Objects' }).locator('dd')).toHaveText('1');
  if (!mobile) {
    const itemGeometry = await page.locator('[data-plan-kind="item"]').evaluateAll(nodes => nodes.map(node => node.outerHTML));
    await page.locator('.tool-button').filter({ hasText: 'Measure' }).click();
    const canvas = await page.getByRole('img', { name: 'Ground floor' }).boundingBox();
    await page.mouse.click(canvas.x + canvas.width * 0.45, canvas.y + canvas.height * 0.45);
    await page.mouse.click(canvas.x + canvas.width * 0.55, canvas.y + canvas.height * 0.45);
    await expect(page.locator('.plan-canvas-readout')).toContainText('m');
    expect(await page.locator('[data-plan-kind="item"]').evaluateAll(nodes => nodes.map(node => node.outerHTML))).toEqual(itemGeometry);
    await page.locator('.tool-button').filter({ hasText: 'Select' }).click();
  }
  expect(errors).toEqual([]);
  if (!mobile) await page.screenshot({ path: testInfo.outputPath('planora-editor-expected.png') });
  await page.getByRole('button', { name: 'Planora projects' }).click();
  await expect(page.getByRole('button', { name: 'Browser check', exact: true })).toBeVisible();
  await expect(page.locator('.project-preview-drawing')).toBeVisible();
  const projectSearch = page.getByRole('searchbox', { name: 'Search projects' });
  await projectSearch.fill('no matching project');
  await expect(page.getByText('No projects match: no matching project')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page.getByRole('button', { name: 'Browser check', exact: true })).toBeVisible();
  if (!mobile) {
    const dismiss = page.getByRole('button', { name: 'Dismiss message' });
    if (await dismiss.count()) await dismiss.click();
    await page.evaluate(() => document.activeElement?.blur());
    await page.screenshot({ path: testInfo.outputPath('planora-home-saved-expected.png') });
  }
});

test('the editor fits its viewport and keeps drawing controls available', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.locator('.project-empty')).toBeVisible();
  if (page.viewportSize().width <= 700) {
    await page.screenshot({ path: testInfo.outputPath('planora-home-mobile-expected.png') });
  } else {
    await page.screenshot({ path: testInfo.outputPath('planora-home-expected.png') });
  }
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create project' }).click();
  await expect(page.locator('.drawing-region')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await expect(page.locator('.tool-button').filter({ hasText: 'Wall' })).toBeAttached();
  if (page.viewportSize().width <= 700) {
    await page.screenshot({ path: testInfo.outputPath('planora-mobile-expected.png') });
  }
});

test('surfaces browser storage failures instead of reporting a successful save', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      configurable: true,
      value: { open() { throw new DOMException('Storage denied', 'SecurityError'); } },
    });
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('could not access this browser');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create project' }).click();
  await expect(page.locator('.save-state')).toHaveClass(/error/);
  await expect(page.locator('.save-state')).toContainText('Save failed');
});

test('home and editor pass automated WCAG 2.1 AA checks', async ({ page }) => {
  await page.goto('/');
  const home = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(home.violations).toEqual([]);

  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create project' }).click();
  await expect(page.locator('.drawing-region')).toBeVisible();
  const editor = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(editor.violations).toEqual([]);
});

test('rooms and wall segments can be dragged from the drawing surface', async ({ page }) => {
  test.skip(page.viewportSize().width <= 700, 'desktop drag behavior is covered by the desktop project');
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create project' }).click();
  await page.locator('.tool-button').filter({ hasText: 'Room' }).click();
  const form = page.locator('.right-panel form');
  await form.getByLabel('Width').fill('4');
  await form.getByLabel('Depth').fill('3');
  await form.getByRole('button', { name: 'Add room' }).click();
  await page.locator('.tool-button').filter({ hasText: 'Select' }).click();

  const room = page.locator('[data-plan-kind="room"]').first();
  const roomBefore = await room.getAttribute('points');
  const roomBox = await room.boundingBox();
  const roomStart = { x: roomBox.x + roomBox.width * 0.65, y: roomBox.y + roomBox.height * 0.65 };
  await page.mouse.move(roomStart.x, roomStart.y);
  await page.mouse.down();
  await page.mouse.move(roomStart.x + 48, roomStart.y + 32, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => room.getAttribute('points')).not.toBe(roomBefore);

  const wall = page.locator('[data-plan-kind="wall"]').first();
  const wallBefore = await wall.getAttribute('points');
  const wallBox = await wall.boundingBox();
  await page.mouse.move(wallBox.x + wallBox.width / 2, wallBox.y + wallBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(wallBox.x + wallBox.width / 2 + 36, wallBox.y + wallBox.height / 2 + 24, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => wall.getAttribute('points')).not.toBe(wallBefore);
});

test('room labels and placed text can be moved independently', async ({ page }) => {
  test.skip(page.viewportSize().width <= 700, 'text placement drag is covered by desktop input controls');
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create project' }).click();
  await page.locator('.tool-button').filter({ hasText: 'Room' }).click();
  const roomForm = page.locator('.right-panel form');
  await roomForm.getByLabel('Room name').fill('Living room');
  await roomForm.getByLabel('Width').fill('4');
  await roomForm.getByLabel('Depth').fill('3');
  await roomForm.getByRole('button', { name: 'Add room' }).click();
  await page.locator('.tool-button').filter({ hasText: 'Select' }).click();

  const shape = page.locator('[data-plan-kind="room"]:not([data-plan-part])').first();
  const shapeBefore = await shape.getAttribute('points');
  const roomLabel = page.locator('[data-plan-kind="room"][data-plan-part="label"]').first();
  const labelBefore = await roomLabel.getAttribute('x');
  const labelBox = await roomLabel.boundingBox();
  await page.mouse.move(labelBox.x + labelBox.width / 2, labelBox.y + labelBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(labelBox.x + labelBox.width / 2 + 42, labelBox.y + labelBox.height / 2 + 28, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => roomLabel.getAttribute('x')).not.toBe(labelBefore);
  expect(await shape.getAttribute('points')).toBe(shapeBefore);

  await page.locator('.tool-button').filter({ hasText: 'Text' }).click();
  const canvas = await page.getByRole('img', { name: 'Ground floor' }).boundingBox();
  await page.mouse.click(canvas.x + canvas.width * 0.7, canvas.y + canvas.height * 0.7);
  const text = page.locator('[data-plan-kind="text"]').first();
  await expect(text).toBeVisible();
  const textBefore = await text.getAttribute('x');
  const textBox = await text.boundingBox();
  await page.mouse.move(textBox.x + 5, textBox.y + textBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(textBox.x + 45, textBox.y + textBox.height / 2 + 25, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => text.getAttribute('x')).not.toBe(textBefore);

  const textField = page.locator('.right-panel').getByLabel('Text', { exact: true });
  await textField.fill('Entry note');
  await textField.press('Enter');
  await expect(text).toContainText('Entry note');
});
