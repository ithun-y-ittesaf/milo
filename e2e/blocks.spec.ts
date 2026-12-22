import { expect, type Page, test } from '@playwright/test';

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

async function openFile(page: Page, text: string) {
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press(`${mod}+o`);
  await (await chooser).setFiles({ name: 'note.md', mimeType: 'text/markdown', buffer: Buffer.from(text) });
  await expect(page.locator('#name')).toHaveText('note.md');
}

async function source(page: Page) {
  await page.keyboard.press(`${mod}+Alt+/`);
  // innerText shows a trailing empty line as one more line break.
  const text = (await page.locator('.cm-content').innerText()).trimEnd();
  await page.keyboard.press(`${mod}+Alt+/`);
  return text;
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeFocused();
});

test('tables are centered LaTeX-style, and colons or the setting change alignment', async ({ page }) => {
  await openFile(page, 'above\n\n| a | b | c |\n| --- | :-- | --: |\n| 1 | **2** | $x$ |\n\nbelow');
  const table = page.locator('.milo-table');
  await expect(table).toBeVisible();
  await expect(table.locator('th')).toHaveText(['a', 'b', 'c']);
  await expect(table.locator('strong')).toHaveText('2');
  await expect(table.locator('.katex')).toHaveCount(1);

  const cells = table.locator('td');
  await expect(cells.nth(0)).toHaveCSS('text-align', 'center');
  await expect(cells.nth(1)).toHaveCSS('text-align', 'left');
  await expect(cells.nth(2)).toHaveCSS('text-align', 'right');
  // Centered on the page, with a rule above.
  const box = (await table.boundingBox())!;
  const page_ = (await page.locator('.cm-content').boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - (page_.x + page_.width / 2))).toBeLessThan(4);
  await expect(table).toHaveCSS('border-top-style', 'solid');

  await page.keyboard.press(`${mod}+Comma`);
  const dialog = page.getByRole('dialog', { name: 'Customize' });
  await dialog.locator('.milo-row', { hasText: 'Columns' }).getByRole('radio', { name: 'Left' }).click();
  await page.keyboard.press('Escape');
  await expect(cells.nth(0)).toHaveCSS('text-align', 'left');
  await expect(cells.nth(2)).toHaveCSS('text-align', 'right');
});

test('a click on a table cell edits that cell, and Tab moves between cells', async ({ page }) => {
  await openFile(page, 'top\n\n| a | b |\n| --- | --- |\n| one | two |\n');
  await page.locator('.milo-table td', { hasText: 'one' }).click();
  await page.keyboard.type('!');
  await page.keyboard.press('Tab');
  await page.keyboard.type('2');
  await page.keyboard.press('Tab');
  await page.keyboard.type('new');
  // While editing, the table drawn under the source takes clicks too.
  await page.locator('.cm-rendered-below th', { hasText: 'a' }).click();
  await page.keyboard.type('A');
  expect(await source(page)).toBe('top\n\n| aA | b |\n| --- | --- |\n| one! | 2 |\n| new |  |');
});

test('columns are added and deleted with shortcuts, or with the strip beside the table', async ({ page }) => {
  await openFile(page, 'top\n\n| a | b |\n| --- | --- |\n| one | two |\n');
  await page.locator('.milo-table td', { hasText: 'one' }).click();
  await page.keyboard.press(`${mod}+Alt+ArrowRight`);
  await page.keyboard.type('mid');
  await page.keyboard.press(`${mod}+Alt+ArrowLeft`);
  await page.keyboard.type('x');
  await page.keyboard.press(`${mod}+Alt+Backspace`);
  expect(await source(page)).toBe('top\n\n| a | mid | b |\n| --- | --- | --- |\n| one |  | two |');

  // While editing, then with the cursor elsewhere.
  await page.locator('.milo-table').hover();
  await page.getByRole('button', { name: 'Add a column' }).click();
  await page.keyboard.type('c');
  await page.locator('.cm-line', { hasText: 'top' }).click();
  await expect(page.locator('.cm-rendered-below')).toHaveCount(0);
  await page.locator('.milo-table').hover();
  await page.getByRole('button', { name: 'Add a column' }).click();
  await page.keyboard.type('d');
  expect(await source(page)).toBe(
    'top\n\n| a | mid | b | c | d |\n| --- | --- | --- | --- | --- |\n| one |  | two |  |  |',
  );
  await page.keyboard.press(`${mod}+z`);
  await page.keyboard.press(`${mod}+z`);
  await expect(page.locator('.milo-table th')).toHaveText(['a', 'mid', 'b', 'c']);
});

test('the slash menu inserts blocks', async ({ page }) => {
  await page.keyboard.type('Intro\n');
  await page.keyboard.type('/');
  const menu = page.locator('.milo-slash');
  await expect(menu).toBeVisible();
  await expect(menu).toContainText('Heading 1');
  await page.keyboard.type('tab');
  await expect(menu.locator('li')).toHaveCount(1);
  await expect(menu.locator('li').first()).toHaveText(/Table/);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Name');
  expect(await source(page)).toBe('Intro\n\n| Name |  |\n| --- | --- |\n|  |  |');

  await page.keyboard.press(`${mod}+a`);
  await page.keyboard.press('Backspace');
  await page.keyboard.type('/math');
  await expect(menu.locator('li').first()).toHaveText(/Math block/);
  await page.keyboard.press('Enter');
  await page.keyboard.type('x^2');
  expect(await source(page)).toBe('$$\nx^2\n$$');
  await expect(page.locator('.cm-math-block .katex')).toBeVisible();

  // A slash inside a word or code is just a slash.
  await page.keyboard.press(`${mod}+a`);
  await page.keyboard.type('a/b `c /d`');
  await expect(menu).toHaveCount(0);
});

test('Enter after an opening fence or $$ closes the block', async ({ page }) => {
  await page.keyboard.type('```js');
  await page.keyboard.press('Enter');
  await page.keyboard.type('let a');
  expect(await source(page)).toBe('```js\nlet a\n```');
});

test('inline math shows its result while you type it', async ({ page }) => {
  await page.keyboard.type('Energy $E=mc^2$');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.cm-float-preview .katex')).toBeVisible();
  await page.keyboard.press('End');
  await page.keyboard.type(' done');
  await expect(page.locator('.cm-float-preview')).toHaveCount(0);
});

test('callouts and code blocks are drawn as boxes', async ({ page }) => {
  await openFile(page, 'top\n\n> [!warning] Careful\n> Hot **coffee**.\n\n> plain\n\n```py\nprint(1)\n```\n\nend');
  const callout = page.locator('.milo-callout');
  await expect(callout).toHaveCount(1);
  await expect(callout).toHaveAttribute('data-family', 'warning');
  await expect(callout.locator('.milo-callout-label')).toHaveText('Careful');
  await expect(callout.locator('strong')).toHaveText('coffee');
  await expect(page.locator('.cm-content')).not.toContainText('[!warning]');
  await expect(page.locator('.cm-codeblock-language')).toHaveText('py');
  await expect(page.locator('.cm-content')).not.toContainText('```');
});

test('⌘/ opens and closes keyboard shortcuts', async ({ page }) => {
  await page.keyboard.press(`${mod}+/`);
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Source view');
  await expect(dialog).toContainText('Next table cell');
  await page.keyboard.type('note');
  await expect(dialog).toContainText('Add a note');
  await expect(dialog).not.toContainText('Bold');
  await page.keyboard.press(`${mod}+/`);
  await expect(dialog).toBeHidden();
  await expect(page.locator('.cm-content')).toBeFocused();
});
