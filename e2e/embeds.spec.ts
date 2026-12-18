import { expect, type Page, test } from '@playwright/test';

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEUlEQVR42mNk+M+AAowYqCgBALUOBP1GiZY7AAAAAElFTkSuQmCC',
  'base64',
);

type Upload = { name: string; mimeType: string; buffer: Buffer };
const text = (name: string, body: string): Upload => ({ name, mimeType: 'text/plain', buffer: Buffer.from(body) });

async function openFiles(page: Page, files: Upload[]) {
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press(`${mod}+o`);
  await (await chooser).setFiles(files);
  await expect(page.locator('#name')).toHaveText(files[0].name);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeFocused();
});

test('images, notes, code and other files embed in place', async ({ page }) => {
  await openFiles(page, [
    text(
      'note.md',
      'Start\n\n![A square](img/square.png)\n\n![](other.md)\n\n![](tool.py)\n\n![Paper](paper.pdf)\n\n![](missing.png)\n\nEnd',
    ),
    { name: 'square.png', mimeType: 'image/png', buffer: PNG },
    text('other.md', 'The **other** note.'),
    text('tool.py', 'def hello():\n    return 1\n'),
    { name: 'paper.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
  ]);
  const content = page.locator('.cm-content');

  const image = content.locator('.milo-embed-image img');
  await expect(image).toHaveAttribute('alt', 'A square');
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(4);

  const note = content.locator('.milo-embed-note');
  await expect(note.locator('.milo-embed-body strong')).toHaveText('other');
  await expect(content.locator('.milo-embed-code pre')).toContainText('def hello():');
  await expect(content.locator('.milo-embed-pdf')).toContainText('Paper');
  await expect(content.locator('.milo-embed-pdf button')).toHaveText('Open');
  await expect(content.locator('.milo-embed-missing')).toHaveText("Can't find missing.png.");
  await expect(content).not.toContainText('![');

  // The source comes back at the cursor, with the image still shown under it.
  await content.getByText('Start').click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(content).toContainText('![A square](img/square.png)');
  await expect(image).toBeVisible();

  // Open on an embedded note opens it in Milo.
  await note.getByRole('button', { name: 'Open' }).click();
  await expect(page.locator('#name')).toHaveText('other.md');
  await expect(content).toContainText('The other note.');
});

test('fenced code is highlighted', async ({ page }) => {
  await openFiles(page, [text('code.md', 'Intro\n\n```js\nconst answer = 42; // why\n```\n')]);
  const block = page.locator('.cm-codeblock');
  await expect(block.locator('.tok-keyword').first()).toHaveText('const');
  await expect(block.locator('.tok-number')).toHaveText('42');
  await expect(block.locator('.tok-comment')).toHaveText('// why');
});

test('web images load directly', async ({ page }) => {
  const dataUrl = `data:image/png;base64,${PNG.toString('base64')}`;
  await openFiles(page, [text('web.md', `Intro\n\n![dot](${dataUrl})\n`)]);
  await expect(page.locator('.milo-embed-image img')).toHaveAttribute('src', dataUrl);
});
