import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

async function openFile(page: import('@playwright/test').Page, text: string) {
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press(`${mod}+o`);
  await (await chooser).setFiles({ name: 'note.md', mimeType: 'text/markdown', buffer: Buffer.from(text) });
  await expect(page.locator('#name')).toHaveText('note.md');
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeFocused();
});

test('starts ready to type', async ({ page }) => {
  await page.keyboard.type('hello');
  await expect(page.locator('.cm-content')).toContainText('hello');
  await expect(page.locator('#name')).toHaveText('• Untitled');
});

test('renders markdown and math, and shows source at the cursor', async ({ page }) => {
  await openFile(page, 'intro\n\n# Title\n\n**bold** and $x^2$\n\n$$\n\\int_0^1 x\n$$\n\n- [ ] task\n\nend');
  const content = page.locator('.cm-content');
  await expect(content.locator('.katex')).toHaveCount(2);
  await expect(content.locator('.cm-h1')).toHaveText('Title');
  await expect(content).not.toContainText('**');
  await expect(content.locator('.cm-task')).toHaveCount(1);

  await content.locator('.cm-h1').click();
  await expect(content.locator('.cm-h1')).toHaveText('# Title');

  await content.locator('.cm-math-block').click();
  await expect(content).toContainText('\\int_0^1 x');
});

test('arrow keys enter block math', async ({ page }) => {
  await openFile(page, 'above\n$$\ny\n$$\nbelow');
  await expect(page.locator('.cm-math-block')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.cm-content')).toContainText('$$');
});

test('saving an untouched file gives back the same bytes', async ({ page }) => {
  const original = '\uFEFF# Title\r\n\r\nmixed\nendings  \r\n';
  await openFile(page, original);
  const download = page.waitForEvent('download');
  await page.keyboard.press(`${mod}+s`);
  expect(await readFile(await (await download).path())).toEqual(Buffer.from(original));
});

test('source view shows the raw text', async ({ page }) => {
  await openFile(page, 'a\n\n**b** $c$');
  await page.keyboard.press(`${mod}+Alt+/`);
  await expect(page.locator('.cm-content')).toContainText('**b** $c$');
  await expect(page.locator('#mode')).toHaveText('Source');
});

test('stays responsive in a 10,000 line document', async ({ page }) => {
  const block = '## Heading\n\nSome **bold**, *italic* and $a_i$ text.\n\n$$\nx^2\n$$\n\n- item\n\n';
  await openFile(page, block.repeat(1000));
  await expect(page.locator('.katex').first()).toBeVisible();
  await page.waitForTimeout(1500); // let background parsing finish

  const timings = await page.evaluate(async () => {
    const content = document.querySelector('.cm-content') as HTMLElement;
    content.focus();
    const times: number[] = [];
    for (let i = 0; i < 40; i++) {
      const start = performance.now();
      document.execCommand('insertText', false, 'x');
      content.getBoundingClientRect();
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
      times.push(performance.now() - start);
    }
    return times.sort((a, b) => a - b);
  });
  const median = timings[20];
  console.log(`keystroke to frame: median ${median.toFixed(1)} ms, worst ${timings[39].toFixed(1)} ms`);
  // Shared CI machines are slower and noisier.
  expect(median).toBeLessThan(process.env.CI ? 100 : 50);
});

test('notes open in a Notecard, edited in place', async ({ page }) => {
  await openFile(page, 'Euler[^e] wrote this.\n\n[^e]: Leonhard **Euler**, see $e^{i\\pi}$.\n');
  const content = page.locator('.cm-content');
  await expect(content).not.toContainText('Leonhard');
  await expect(page.locator('.milo-note')).toHaveText('1');
  await page.locator('.milo-note').hover();
  const card = page.locator('.milo-notecard');
  await expect(card).toContainText('Leonhard Euler');
  await expect(card.locator('strong')).toHaveText('Euler');
  await expect(card.locator('.katex')).toHaveCount(1);
  await expect(card).not.toContainText('Edit');

  // Clicking the note edits it; Enter saves and returns to just after the marker.
  await card.locator('.milo-notecard-body').click();
  const input = card.getByRole('textbox');
  await expect(input).toHaveValue('Leonhard **Euler**, see $e^{i\\pi}$.');
  await page.keyboard.press('End');
  await page.keyboard.type(' Swiss.');
  await page.keyboard.press('Enter');
  await expect(card).toHaveCount(0);
  await page.keyboard.type('!');
  await page.keyboard.press(`${mod}+Alt+/`);
  await expect(content).toContainText('Euler[^e]! wrote this.');
  await expect(content).toContainText('[^e]: Leonhard **Euler**, see $e^{i\\pi}$. Swiss.');
});

test('a new note is written where you are', async ({ page }) => {
  await page.keyboard.type('Milo');
  await page.keyboard.press(`${mod}+Alt+f`);
  const input = page.locator('.milo-notecard').getByRole('textbox');
  await expect(input).toBeFocused();
  await page.keyboard.type('a note');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('second line');
  await page.keyboard.press('Enter');
  await page.keyboard.type(' writes.');
  await expect(page.locator('.cm-content')).not.toContainText('a note');
  await page.locator('.milo-note').hover();
  await expect(page.locator('.milo-notecard')).toContainText('a note');
  await page.keyboard.press(`${mod}+Alt+/`);
  await expect(page.locator('.cm-content')).toContainText('Milo[^1] writes.');
  await expect(page.locator('.cm-content')).toContainText('[^1]: a note    second line');
});

test('cancelling or emptying a new note removes it, and Backspace deletes one whole', async ({ page }) => {
  await page.keyboard.type('A');
  await page.keyboard.press(`${mod}+Alt+f`);
  await page.keyboard.type('draft');
  await page.keyboard.press('Escape');
  await page.keyboard.type('B');
  await expect(page.locator('.cm-content')).toHaveText('AB');

  await page.keyboard.press(`${mod}+Alt+f`);
  await page.keyboard.press('Enter');
  await expect(page.locator('.cm-content')).toHaveText('AB');

  await page.keyboard.press(`${mod}+Alt+f`);
  await page.keyboard.type('kept');
  await page.keyboard.press('Enter');
  await expect(page.locator('.milo-note')).toHaveCount(1);
  await page.keyboard.press('Backspace');
  await expect(page.locator('.milo-note')).toHaveCount(0);
  await expect(page.locator('.cm-content')).toHaveText('AB');
});
