import { expect, type Page, test } from '@playwright/test';

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

async function openFile(page: Page, text: string) {
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press(`${mod}+o`);
  await (await chooser).setFiles({ name: 'note.md', mimeType: 'text/markdown', buffer: Buffer.from(text) });
  await expect(page.locator('#name')).toHaveText('note.md');
}

const content = (page: Page) => page.locator('.cm-content');
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Keyboard shortcuts' });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(content(page)).toBeFocused();
});

test('a shortcut can be changed, and stays changed', async ({ page }) => {
  await page.keyboard.press(`${mod}+/`);
  await dialog(page).getByRole('button', { name: /^Bold:/ }).click();
  await page.keyboard.press('j');
  await expect(dialog(page).getByRole('status')).toContainText('to that key');
  await page.keyboard.press(`${mod}+j`);
  await expect(dialog(page).getByRole('button', { name: /^Bold:/ })).toHaveText(/J$/);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();

  await page.keyboard.press(`${mod}+b`);
  await expect(content(page)).not.toContainText('**');
  await page.keyboard.press(`${mod}+j`);
  await expect(content(page)).toContainText('****');

  await page.reload();
  await expect(content(page)).toBeFocused();
  await page.keyboard.press(`${mod}+j`);
  await expect(content(page)).toContainText('****');

  await page.keyboard.press(`${mod}+/`);
  await dialog(page).getByRole('button', { name: 'Reset Bold' }).click();
  await page.keyboard.press('Escape');
  await page.keyboard.press(`${mod}+a`);
  await page.keyboard.press('Backspace');
  await page.keyboard.press(`${mod}+b`);
  await expect(content(page)).toContainText('****');
});

test('keys in use are only taken over on request, and Esc or ⌫ cancel or remove', async ({ page }) => {
  await page.keyboard.press(`${mod}+/`);
  const italic = dialog(page).getByRole('button', { name: /^Italic:/ });
  const bold = dialog(page).getByRole('button', { name: /^Bold:/ });
  await italic.click();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeVisible();
  await expect(italic).toHaveText(/I$/);

  await italic.click();
  await page.keyboard.press(`${mod}+b`);
  await expect(dialog(page).getByRole('status')).toContainText('is used by “Bold”');
  await expect(italic).toHaveText(/I$/);
  await dialog(page).getByRole('button', { name: 'Use it here' }).click();
  await expect(italic).toHaveText(/B$/);
  await expect(bold).toHaveText('None');

  // The panel's own shortcut can move too.
  await dialog(page).getByRole('button', { name: /^Keyboard shortcuts:/ }).click();
  await page.keyboard.press(`${mod}+Shift+k`);
  await page.keyboard.press(`${mod}+Shift+k`);
  await expect(dialog(page)).toBeHidden();
  await page.keyboard.press(`${mod}+Shift+k`);
  await expect(dialog(page)).toBeVisible();

  await dialog(page).getByRole('button', { name: /^Undo:/ }).click();
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Escape');
  await page.keyboard.type('kept');
  await page.keyboard.press(`${mod}+z`);
  await expect(content(page)).toHaveText('kept');

  await page.keyboard.press(`${mod}+Shift+k`);
  await dialog(page).getByRole('button', { name: 'Reset all' }).click();
  await expect(bold).toHaveText(/B$/);
  await expect(italic).toHaveText(/I$/);
});

test('the outline shows the sections, follows along and jumps', async ({ page }) => {
  const outline = page.locator('.milo-outline');
  await expect(outline).toBeHidden();
  const filler = '\n\n' + 'Some text.\n\n'.repeat(40);
  await openFile(page, `# One${filler}## Two **b**${filler}### Three${filler}# Four${filler}`);
  await expect(outline.locator('.milo-outline-rail span')).toHaveCount(4);
  await outline.hover();
  const items = outline.locator('.milo-outline-list button');
  await expect(items).toHaveText(['One', 'Two b', 'Three', 'Four']);
  await expect(items.nth(0)).toHaveAttribute('aria-current', 'location');

  await items.nth(2).click();
  await expect(outline.locator('.milo-outline-list')).toBeHidden();
  await expect(content(page)).toBeFocused();
  await expect(page.locator('.cm-h3')).toBeInViewport();
  await expect(outline.locator('.milo-outline-rail span').nth(2)).toHaveClass('milo-outline-current');

  await page.locator('.cm-scroller').evaluate((el) => (el.scrollTop = 0));
  await expect(outline.locator('.milo-outline-rail span').nth(0)).toHaveClass('milo-outline-current');

  await page.keyboard.press(`${mod}+Home`);
  await page.keyboard.press(`${mod}+ArrowUp`);
  await page.keyboard.type('# New\n');
  await expect(outline.locator('.milo-outline-rail span')).toHaveCount(5);

  await page.keyboard.press(`${mod}+Comma`);
  const customize = page.getByRole('dialog', { name: 'Customize' });
  await customize.locator('.milo-row', { hasText: 'Outline' }).getByRole('radio', { name: 'Hidden' }).click();
  await expect(outline).toBeHidden();
});
