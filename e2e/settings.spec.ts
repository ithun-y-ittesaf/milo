import { expect, type Page, test } from '@playwright/test';

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

async function openFile(page: Page, text: string) {
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press(`${mod}+o`);
  await (await chooser).setFiles({ name: 'note.md', mimeType: 'text/markdown', buffer: Buffer.from(text) });
  await expect(page.locator('#name')).toHaveText('note.md');
}

const panel = (page: Page) => page.getByRole('dialog', { name: 'Customize' });
const row = (page: Page, label: string) => panel(page).locator('.milo-row', { hasText: label });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeFocused();
});

test('opens with the shortcut and the button, and changes apply live', async ({ page }) => {
  await page.keyboard.press(`${mod}+Comma`);
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(page.locator('.cm-content')).toBeFocused();

  await page.getByRole('button', { name: 'Customize' }).click();
  await row(page, 'Theme').getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(27, 26, 24)');

  await row(page, 'Text size').locator('input').fill('21');
  await expect(page.locator('.cm-editor')).toHaveCSS('font-size', '21px');

  await row(page, 'Font').getByRole('radio', { name: 'Mono' }).click();
  await expect(page.locator('.cm-scroller')).toHaveCSS('font-family', /monospace/);

  await row(page, 'Accent').getByRole('radio', { name: '#b5523b' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-appearance-theme', 'dark');
  await expect(page.locator('.cm-editor')).toHaveCSS('font-size', '21px');
  await expect(page.locator('html')).toHaveCSS('--accent', /#b5523b/i);
});

test('looks can be applied, saved and deleted', async ({ page }) => {
  await page.getByRole('button', { name: 'Customize' }).click();
  await panel(page).getByRole('button', { name: 'Typewriter' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-appearance-font', 'mono');
  await expect(panel(page).getByRole('button', { name: 'Typewriter' })).toHaveAttribute('aria-pressed', 'true');

  await row(page, 'Line width').locator('input').fill('60');
  await panel(page).getByPlaceholder('Name this look').fill('Wide mono');
  await panel(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(panel(page).getByRole('button', { name: 'Wide mono', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await panel(page).getByRole('button', { name: 'Milo', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-appearance-font', 'serif');
  await page.reload();
  await page.getByRole('button', { name: 'Customize' }).click();
  await panel(page).getByRole('button', { name: 'Wide mono', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-appearance-width', '60');
  await panel(page).getByRole('button', { name: 'Delete Wide mono' }).click();
  await expect(panel(page).getByRole('button', { name: 'Wide mono', exact: true })).toHaveCount(0);

  await panel(page).getByPlaceholder('Name this look').fill('Night');
  await panel(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(panel(page).locator('.milo-settings-error')).toContainText('built-in');
});

test('note markers and opening on click', async ({ page }) => {
  await openFile(page, 'Word[^1] here.\n\n[^1]: The note.\n');
  await page.keyboard.press(`${mod}+Comma`);
  await row(page, 'Marker').getByRole('radio', { name: 'ⓘ' }).click();
  await row(page, 'Open note').getByRole('radio', { name: 'On click' }).click();
  await page.keyboard.press('Escape');

  const note = page.locator('.milo-note');
  await expect(note.locator('.milo-note-number')).toBeHidden();
  await expect(note).toHaveAttribute('aria-label', 'Note 1');

  await note.hover();
  await page.waitForTimeout(300);
  await expect(page.locator('.milo-notecard')).toHaveCount(0);
  await note.click();
  await expect(page.locator('.milo-notecard')).toContainText('The note.');
  await expect(page.locator('.cm-content')).not.toContainText('[^1]');
  await page.mouse.move(5, 300);
  await page.waitForTimeout(300);
  await expect(page.locator('.milo-notecard')).toBeVisible();
  await page.mouse.click(5, 300);
  await expect(page.locator('.milo-notecard')).toHaveCount(0);
});

test('note text stays hidden while writing below it, unless shown at the cursor', async ({ page }) => {
  const content = page.locator('.cm-content');
  await page.keyboard.type('Milo');
  await page.keyboard.press(`${mod}+Alt+f`);
  await page.keyboard.type('a note');
  await page.keyboard.press('Enter');
  await page.keyboard.type(' writes.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Next line.');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press(`${mod}+ArrowDown`);
  await page.keyboard.press('Delete');
  await page.keyboard.type('!');
  await expect(content).not.toContainText('a note');
  await page.keyboard.press(`${mod}+Alt+/`);
  await expect(content).toHaveText('Milo[^1] writes.Next line.![^1]: a note');
  await expect(page.locator('.cm-line')).toHaveText(['Milo[^1] writes.', 'Next line.!', '', '[^1]: a note']);
  await page.keyboard.press(`${mod}+Alt+/`);

  await page.keyboard.press(`${mod}+Comma`);
  await row(page, 'Note text').getByRole('radio', { name: 'Shown at the cursor' }).click();
  await page.keyboard.press('Escape');
  await page.keyboard.press(`${mod}+ArrowDown`);
  await expect(content).toContainText('[^1]: a note');
});
