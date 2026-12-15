import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// Songs → "Songs": song list, editor and song view. Only the public-domain
// fixtures of tests/fixtures/songs are pasted; the browser context starts
// clean, so every test seeds through the editor.

const fixture = (name: string) =>
  readFileSync(new URL(`../fixtures/songs/${name}`, import.meta.url), 'utf8');

const GRACE = fixture('amazing-grace.txt');
const GRACE_CHO = fixture('amazing-grace.cho');
const KEIN = fixture('kein-schoener-land.txt');

async function openSongs(page: Page) {
  await page.goto('/');
  await page.getByTestId('nav-songs').click();
  await expect(page.getByTestId('song-list')).toBeVisible();
}

async function addSong(page: Page, title: string, text: string) {
  await page.getByTestId('song-new').click();
  await page.getByTestId('song-title').fill(title);
  await page.getByTestId('song-text').fill(text);
  await page.getByTestId('song-save').click();
  await expect(page.getByTestId('song-view')).toBeVisible();
}

const strip = (page: Page) => page.getByTestId('strip-chord');
const stripTexts = async (page: Page) => (await strip(page).allTextContents()).map((t) => t.trim());

test.describe('Songs — list and editor', () => {
  test('an empty list explains how to add a song, and the editor needs a title', async ({
    page,
  }) => {
    await openSongs(page);
    await expect(page.getByTestId('songs-segment-songs')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('song-empty')).toContainText('Neues Lied');

    await page.getByTestId('song-new').click();
    await expect(page.getByTestId('song-save')).toBeDisabled();
    await page.getByTestId('song-title').fill('Amazing Grace');
    await expect(page.getByTestId('song-save')).toBeEnabled();
    await page.getByTestId('song-cancel').click();
    await expect(page.getByTestId('song-empty')).toBeVisible();
  });

  test('the editor shows what was detected and a live preview', async ({ page }) => {
    await openSongs(page);
    await page.getByTestId('song-new').click();
    await page.getByTestId('song-text').fill(GRACE);
    await expect(page.getByTestId('song-info')).toHaveText(
      'Erkannt: Akkorde über dem Text · englische Notation · 5 Akkorde',
    );
    await expect(
      page.getByTestId('song-preview').getByTestId('song-chord-row').first(),
    ).toBeVisible();
    await expect(page.getByTestId('song-preview')).toContainText(
      'Amazing grace, how sweet the sound',
    );
    // the preview is plain text: no chord buttons in the editor
    await expect(page.getByTestId('song-chord')).toHaveCount(0);

    await page.getByTestId('song-text').fill(GRACE_CHO);
    await expect(page.getByTestId('song-info')).toContainText('ChordPro');
    // forcing the other format is respected: ChordPro brackets are no chord rows
    await page.getByTestId('song-format').selectOption('chords-over-lyrics');
    await expect(page.getByTestId('song-info')).toHaveText(
      'Erkannt: keine Akkorde · englische Notation',
    );
  });

  test('paste a chords-over-lyrics sheet: the chords stand above the lyrics', async ({ page }) => {
    await openSongs(page);
    await addSong(page, 'Amazing Grace', GRACE);
    await expect(page.getByTestId('song-view-title')).toHaveText('Amazing Grace');

    const chord = page.getByTestId('song-chord').first();
    const lyric = page.getByText('Amazing grace, how sweet the sound');
    const chordBox = await chord.boundingBox();
    const lyricBox = await lyric.boundingBox();
    expect(chordBox!.y).toBeLessThan(lyricBox!.y);
    // "G" sits over the "m" of Amazing (column 1): left of the lyric's own x + 3 characters
    expect(chordBox!.x + chordBox!.width / 2).toBeLessThan(lyricBox!.x + 60);
    await expect(page.getByText('Verse 1', { exact: true })).toBeVisible();
  });

  test('a ChordPro song can be added and read', async ({ page }) => {
    await openSongs(page);
    await addSong(page, '', GRACE_CHO); // title comes from {title: ...}
    await expect(page.getByTestId('song-view-title')).toHaveText('Amazing Grace');
    await expect(page.getByText('John Newton')).toBeVisible();
    expect(await stripTexts(page)).toEqual(['G', 'G7', 'C', 'Em', 'D']);
  });

  test('a song can be edited and deleted after a confirmation', async ({ page }) => {
    await openSongs(page);
    await addSong(page, 'Entwurf', GRACE);
    await page.getByTestId('song-edit').click();
    await page.getByTestId('song-title').fill('Amazing Grace (A)');
    await page.getByTestId('song-save').click();
    await expect(page.getByTestId('song-view-title')).toHaveText('Amazing Grace (A)');

    await page.getByTestId('song-back').click();
    await expect(page.getByTestId('song-item')).toHaveCount(1);
    await expect(page.getByTestId('song-item')).toContainText('Amazing Grace (A)');

    await page.getByTestId('song-delete').click();
    await page.getByTestId('song-delete-cancel').click();
    await expect(page.getByTestId('song-item')).toHaveCount(1);
    await page.getByTestId('song-delete').click();
    await page.getByTestId('song-delete-confirm').click();
    await expect(page.getByTestId('song-item')).toHaveCount(0);
    await expect(page.getByTestId('song-empty')).toBeVisible();
  });

  test('the list is sorted by title', async ({ page }) => {
    await openSongs(page);
    await addSong(page, 'Zebra', GRACE);
    await page.getByTestId('song-back').click();
    await page.getByTestId('song-new').click();
    await page.getByTestId('song-title').fill('Apfel');
    await page.getByTestId('song-text').fill(GRACE_CHO);
    await page.getByTestId('song-save').click();
    await page.getByTestId('song-back').click();
    await expect(page.locator('.song-list__title')).toHaveText(['Apfel', 'Zebra']);
  });
});

test.describe('Songs — song view', () => {
  test('tapping a chord opens the diagram sheet; it pages and plays', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openSongs(page);
    await addSong(page, 'Amazing Grace', GRACE);

    await page.getByTestId('song-chord').filter({ hasText: /^C$/ }).first().click();
    await expect(page.getByTestId('chord-sheet')).toBeVisible();
    await expect(page.getByTestId('chord-sheet-title')).toHaveText('C');
    await expect(page.getByTestId('chord-sheet-diagram').locator('svg')).toBeVisible();
    await expect(page.getByTestId('chord-sheet-pager')).toContainText('1 /');
    await page.getByTestId('chord-sheet-next').click();
    await expect(page.getByTestId('chord-sheet-pager')).toContainText('2 /');
    await page.getByTestId('chord-sheet-play').click();
    await page.waitForTimeout(300);

    await page.getByTestId('chord-sheet-close').click();
    await expect(page.getByTestId('chord-sheet')).toHaveCount(0);

    // a chord from the strip opens the same sheet
    await strip(page).first().click();
    await expect(page.getByTestId('chord-sheet-title')).toHaveText('G');
    await page.getByTestId('chord-sheet-backdrop').click({ position: { x: 5, y: 5 } });
    await expect(page.getByTestId('chord-sheet')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('transpose +2 changes the chord names, and the settings survive a reload', async ({
    page,
  }) => {
    await openSongs(page);
    await addSong(page, 'Amazing Grace', GRACE);
    expect(await stripTexts(page)).toEqual(['G', 'C', 'G7', 'Em', 'D']);

    await page.getByTestId('transpose-plus').click();
    await page.getByTestId('transpose-plus').click();
    await expect(page.getByTestId('transpose-value')).toHaveText('+2');
    expect(await stripTexts(page)).toEqual(['A', 'D', 'A7', 'F#m', 'E']);
    await expect(page.getByTestId('song-chord').first()).toHaveText('A');

    // capo 2 cancels the transposition in the shapes, and is labelled
    await page.getByTestId('song-more-toggle').click();
    await page.getByTestId('capo-plus').click();
    await page.getByTestId('capo-plus').click();
    await expect(page.getByTestId('song-capo-label')).toHaveText('Capo 2');
    expect(await stripTexts(page)).toEqual(['G', 'C', 'G7', 'Em', 'D']);
    await page.getByTestId('font-plus').click();

    await page.reload();
    await page.getByTestId('nav-songs').click();
    await expect(page.getByTestId('song-item')).toHaveCount(1);
    await page.getByTestId('song-open').click();
    await expect(page.getByTestId('transpose-value')).toHaveText('+2');
    await expect(page.getByTestId('song-capo-label')).toHaveText('Capo 2');
    await expect(page.getByTestId('song-sheet')).toHaveCSS('font-size', '15px');
  });

  test('a German sheet keeps H and opens the right diagram', async ({ page }) => {
    await openSongs(page);
    await addSong(page, 'Kein schöner Land', KEIN);
    await expect(page.getByTestId('song-view-title')).toHaveText('Kein schöner Land');
    const chords = await stripTexts(page);
    expect(chords).toContain('Hm');
    expect(chords).not.toContain('Bm');

    await strip(page).filter({ hasText: /^Hm$/ }).click();
    await expect(page.getByTestId('chord-sheet-title')).toHaveText('Hm');
    await expect(page.getByTestId('chord-sheet-diagram').locator('svg')).toBeVisible();
    // the diagram is B minor: the label names the chord the library found
    await expect(page.getByTestId('chord-sheet-diagram').locator('svg')).toHaveAttribute(
      'aria-label',
      /Hm/,
    );
  });

  test('auto-scroll moves the page and pauses', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 560 });
    await openSongs(page);
    await addSong(page, 'Lang', `${GRACE}\n\n${GRACE}\n\n${GRACE}`);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(900);
    // fastest level
    await page.getByTestId('song-more-toggle').click();
    for (let i = 0; i < 8; i++) await page.getByTestId('speed-plus').click();
    await page.getByTestId('song-more-toggle').click();

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByTestId('scroll-toggle').click();
    await expect(page.getByTestId('scroll-toggle')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(20);

    await page.getByTestId('scroll-toggle').click();
    await expect(page.getByTestId('scroll-toggle')).toHaveAttribute('aria-pressed', 'false');
    const stopped = await page.evaluate(() => window.scrollY);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.scrollY)).toBe(stopped);
  });

  test('the tab bar stays reachable at the end of a long song', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 560 });
    await openSongs(page);
    await addSong(page, 'Lang', `${GRACE}\n\n${GRACE}\n\n${GRACE}`);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const nav = await page.getByTestId('nav-stimmen').boundingBox();
    const bar = await page.getByTestId('song-toolbar').boundingBox();
    expect(nav!.y + nav!.height).toBeLessThanOrEqual(bar!.y + 1);
    await page.getByTestId('nav-stimmen').click();
    await expect(page.getByTestId('nav-stimmen')).toHaveAttribute('aria-current', 'page');
  });
});

test.describe('Songs — export and import', () => {
  test('export, delete everything, import: same count, and a second import adds nothing', async ({
    page,
  }, testInfo) => {
    await openSongs(page);
    await addSong(page, 'Amazing Grace', GRACE);
    await page.getByTestId('transpose-plus').click();
    await page.getByTestId('song-back').click();
    await page.getByTestId('song-new').click();
    await page.getByTestId('song-title').fill('Kein schöner Land');
    await page.getByTestId('song-text').fill(KEIN);
    await page.getByTestId('song-save').click();
    await page.getByTestId('song-back').click();
    await expect(page.getByTestId('song-item')).toHaveCount(2);

    const download = page.waitForEvent('download');
    await page.getByTestId('song-export').click();
    const file = testInfo.outputPath('songs.json');
    const dl = await download;
    expect(dl.suggestedFilename()).toBe('songs.json');
    await dl.saveAs(file);

    for (let i = 0; i < 2; i++) {
      await page.getByTestId('song-delete').first().click();
      await page.getByTestId('song-delete-confirm').click();
    }
    await expect(page.getByTestId('song-empty')).toBeVisible();

    await page.getByTestId('song-import-file').setInputFiles(file);
    await expect(page.getByTestId('song-message')).toHaveText('2 Lieder importiert');
    await expect(page.getByTestId('song-item')).toHaveCount(2);

    await page.getByTestId('song-import-file').setInputFiles(file);
    await expect(page.getByTestId('song-message')).toHaveText(
      '0 Lieder importiert, 2 schon vorhanden',
    );
    await expect(page.getByTestId('song-item')).toHaveCount(2);

    // the settings came back with the song
    await page.getByTestId('song-open').first().click();
    await expect(page.getByTestId('transpose-value')).toHaveText('+1');
  });

  test('a file that is no songbook is refused with a message', async ({ page }, testInfo) => {
    await openSongs(page);
    const file = testInfo.outputPath('bad.json');
    (await import('node:fs')).writeFileSync(file, '{"hello": 1}');
    await page.getByTestId('song-import-file').setInputFiles(file);
    await expect(page.getByTestId('song-error')).toContainText('keine gültige Songsammlung');
  });
});

test.describe('Songs — mobile targets', () => {
  test('every control is at least 44 px at 375 px and nothing overflows sideways', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await openSongs(page);
    const big = async (ids: string[]) => {
      for (const id of ids) {
        for (const el of await page.getByTestId(id).all()) {
          const box = await el.boundingBox();
          expect(box, id).not.toBeNull();
          expect(box!.width, `${id} width`).toBeGreaterThanOrEqual(44);
          expect(box!.height, `${id} height`).toBeGreaterThanOrEqual(44);
        }
      }
    };
    await big(['song-new', 'song-export', 'song-import']);
    await page.getByTestId('song-new').click();
    await big(['song-title', 'song-artist', 'song-format', 'song-notation', 'song-cancel']);
    await page.getByTestId('song-title').fill('Amazing Grace');
    await page.getByTestId('song-text').fill(GRACE);
    await big(['song-save']);
    await page.getByTestId('song-save').click();
    await expect(page.getByTestId('song-view')).toBeVisible();

    await big(['song-back', 'song-edit', 'strip-chord', 'song-chord']);
    await big(['transpose-minus', 'transpose-plus', 'scroll-toggle', 'song-more-toggle']);
    await page.getByTestId('song-more-toggle').click();
    await big(['capo-minus', 'capo-plus', 'speed-minus', 'speed-plus', 'font-minus', 'font-plus']);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);

    await page.getByTestId('song-chord').first().click();
    await big(['chord-sheet-close', 'chord-sheet-play', 'chord-sheet-prev', 'chord-sheet-next']);
    await page.getByTestId('chord-sheet-close').click();

    await page.getByTestId('song-back').click();
    await big(['song-open', 'song-delete']);
  });
});
