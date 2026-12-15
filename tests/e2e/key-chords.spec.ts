import { expect, test, type Page } from '@playwright/test';

async function openKeyChords(page: Page) {
  await page.goto('/');
  await page.getByTestId('nav-lernen').click();
  await page.getByTestId('lernen-tile-key-chords').click();
  await expect(page.getByTestId('key-chords')).toBeVisible();
}

async function chordNames(page: Page): Promise<string[]> {
  const names: string[] = [];
  for (let degree = 1; degree <= 7; degree++) {
    names.push((await page.getByTestId(`chord-row-${degree}`).getAttribute('data-name')) ?? '');
  }
  return names;
}

test.describe('Lernen — Akkorde nach Tonart', () => {
  test('the Lernen menu lists the explainer and opens it', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('nav-lernen').click();
    await expect(page.getByTestId('lernen-tile-key-chords')).toContainText('Akkorde nach Tonart');
    await page.getByTestId('lernen-tile-key-chords').click();
    await expect(page.getByTestId('key-chords')).toBeVisible();
  });

  test('starts in C-Dur with the seven chords numbered 1–7', async ({ page }) => {
    await openKeyChords(page);
    await expect(page.getByTestId('key-title')).toHaveText('C-Dur');
    await expect(page.getByTestId('key-scale')).toHaveText('C D E F G A B');
    expect(await chordNames(page)).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
    await expect(page.getByTestId('chord-row-5')).toContainText('V');
    await expect(page.getByTestId('chord-row-5')).toContainText('Dominante');
    await expect(page.getByTestId('key-pattern')).toContainText('Dur – Moll – Moll – Dur');
    await expect(page.getByTestId('key-pattern')).toContainText('Warum nur bis 7?');
  });

  test('picking another tonic respells the chords for that key', async ({ page }) => {
    await openKeyChords(page);
    await page.getByTestId('key-tonic-G').click();
    await expect(page.getByTestId('key-title')).toHaveText('G-Dur');
    expect(await chordNames(page)).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim']);
    await expect(page.getByTestId('chord-row-5')).toContainText('D F# A');
  });

  test('Moll keeps the tonic and shows the minor-key chords', async ({ page }) => {
    await openKeyChords(page);
    await page.getByTestId('key-mode-minor').click();
    await expect(page.getByTestId('key-mode-minor')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('key-title')).toHaveText('C-Moll');
    expect(await chordNames(page)).toEqual(['Cm', 'Ddim', 'Eb', 'Fm', 'Gm', 'Ab', 'Bb']);
    await expect(page.getByTestId('key-pattern')).toContainText('Eb-Dur');
  });

  test('typical progressions are spelled out in the current key', async ({ page }) => {
    await openKeyChords(page);
    await expect(page.getByTestId('progression-1')).toContainText('C – G – Am – F');
    await expect(page.getByTestId('progression-1')).toContainText('I – V – vi – IV');
    await page.getByTestId('key-tonic-D').click();
    await expect(page.getByTestId('progression-1')).toContainText('D – A – Bm – G');
  });

  test('tapping a chord highlights it and the choice survives a reload', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openKeyChords(page);
    await page.getByTestId('key-tonic-A').click();
    await page.getByTestId('chord-row-4').click();
    await expect(page.getByTestId('chord-row-4')).toHaveClass(/key-chords__row--active/);

    await page.reload();
    await page.getByTestId('nav-lernen').click();
    await page.getByTestId('lernen-tile-key-chords').click();
    await expect(page.getByTestId('key-title')).toHaveText('A-Dur');
    expect(errors).toEqual([]);
  });

  test('the toggle switches between Dreiklänge, Septakkorde and sus', async ({ page }) => {
    await openKeyChords(page);
    await expect(page.getByTestId('key-variant-triads')).toHaveAttribute('aria-checked', 'true');

    await page.getByTestId('key-variant-sevenths').click();
    await expect(page.getByTestId('key-variant-sevenths')).toHaveAttribute('aria-checked', 'true');
    expect(await chordNames(page)).toEqual(['Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7b5']);
    await expect(page.getByTestId('chord-row-5')).toContainText('V7');
    await expect(page.getByTestId('chord-row-5')).toContainText('G B D F');
    await expect(page.getByTestId('chord-row-7')).toContainText('viiø7');

    await page.getByTestId('key-variant-sus').click();
    const sus = page.getByTestId('key-chord-list').locator('[data-name]');
    await expect(sus).toHaveCount(10);
    await expect(page.getByTestId('chord-row-3-sus4')).toHaveAttribute('data-name', 'Esus4');
    await expect(page.getByTestId('chord-row-3-sus2')).toHaveCount(0);
    await expect(page.getByTestId('chord-row-4-sus2')).toHaveAttribute('data-name', 'Fsus2');
    await expect(page.getByTestId('chord-row-4-sus4')).toHaveCount(0);
    await expect(page.getByTestId('key-sus-missing')).toContainText('Stufe 7 (B)');

    // The key follows the variant: E major in sevenths.
    await page.getByTestId('key-variant-sevenths').click();
    await page.getByTestId('key-tonic-E').click();
    expect(await chordNames(page)).toEqual([
      'Emaj7',
      'F#m7',
      'G#m7',
      'Amaj7',
      'B7',
      'C#m7',
      'D#m7b5',
    ]);

    await page.getByTestId('key-variant-triads').click();
    expect(await chordNames(page)).toEqual(['E', 'F#m', 'G#m', 'A', 'B', 'C#m', 'D#dim']);
  });

  test('the chosen variant survives a reload', async ({ page }) => {
    await openKeyChords(page);
    await page.getByTestId('key-variant-sevenths').click();
    await page.reload();
    await page.getByTestId('nav-lernen').click();
    await page.getByTestId('lernen-tile-key-chords').click();
    await expect(page.getByTestId('key-variant-sevenths')).toHaveAttribute('aria-checked', 'true');
    expect(await chordNames(page)).toEqual(['Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7b5']);
  });

  test('old stored settings without a variant open with Dreiklänge', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'musik-keychords-settings',
        JSON.stringify({ mode: 'minor', tonic: 'A' }),
      );
    });
    await openKeyChords(page);
    await expect(page.getByTestId('key-title')).toHaveText('A-Moll');
    await expect(page.getByTestId('key-variant-triads')).toHaveAttribute('aria-checked', 'true');
    expect(await chordNames(page)).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G']);
  });

  test('every toggle option is at least 44px high', async ({ page }) => {
    await openKeyChords(page);
    for (const id of ['triads', 'sevenths', 'sus']) {
      const box = await page.getByTestId(`key-variant-${id}`).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    }
  });
});
