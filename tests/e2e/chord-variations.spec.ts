import { expect, test, type Page } from '@playwright/test';
import { BUILD_STEPS, IN_KEY_POOL, OUT_OF_KEY_POOL } from '../../src/lib/chordVariations';

// Piano testids: white keys are piano-key-<note>-<whiteIndex> (C D E F G A B C ...).
const KEY_ID: Record<string, string> = {
  C: 'piano-key-C-0',
  D: 'piano-key-D-1',
  E: 'piano-key-E-2',
  F: 'piano-key-F-3',
  G: 'piano-key-G-4',
  A: 'piano-key-A-5',
  B: 'piano-key-B-6',
  // Upper C, so chords that run past B (D F A C) are reachable in one pass.
  'C-up': 'piano-key-C-7',
};

async function open(page: Page) {
  await page.goto('/');
  await page.getByTestId('nav-lernen').click();
  await page.getByTestId('lernen-tile-chord-variations').click();
  await expect(page.getByTestId('variations')).toHaveAttribute('data-phase', 'build');
}

async function tap(page: Page, note: string, root: string) {
  // Notes below the root sit an octave up on the keyboard; the toggle is by pitch.
  const id = note === 'C' && root !== 'C' ? KEY_ID['C-up'] : KEY_ID[note];
  // Click low on the key: the black keys overlay its upper half.
  await page.getByTestId(id).click({ position: { x: 10, y: 140 } });
}

// Moves the selection from `from` to `to` by tapping the notes that differ.
async function setSelection(page: Page, root: string, from: string[], to: string[]) {
  for (const n of [
    ...from.filter((x) => !to.includes(x)),
    ...to.filter((x) => !from.includes(x)),
  ]) {
    await tap(page, n, root);
  }
}

test.describe('Lernen — Akkord-Varianten', () => {
  test('the Lernen menu lists the game and opens step 1', async ({ page }) => {
    await open(page);
    await expect(page.getByTestId('variations-progress')).toHaveText('Schritt 1 von 7');
    await expect(page.getByTestId('variations-count')).toContainText('Gewählt: nichts');
  });

  test('a wrong attempt is flagged and the solution shows from the 2nd one', async ({ page }) => {
    await open(page);
    await tap(page, 'D', 'D');
    await page.getByTestId('variations-check').click();
    await expect(page.getByTestId('variations-feedback')).toHaveAttribute('data-result', 'wrong');
    await expect(page.getByTestId('variations-feedback')).not.toContainText('Lösung');
    await page.getByTestId('variations-check').click();
    await expect(page.getByTestId('variations-feedback')).toContainText('Lösung: D – F – A.');
  });

  test('a black key gets its own hint', async ({ page }) => {
    await open(page);
    await page.getByTestId('piano-key-D#-1').click();
    await page.getByTestId('variations-check').click();
    await expect(page.getByTestId('variations-feedback')).toContainText(
      'Schwarze Tasten gehören nicht zu C-Dur.',
    );
    await expect(page.getByTestId('variations-count')).toContainText('schwarz');
  });

  test('plays all 7 build steps, the 6-round quiz and restarts', async ({ page }) => {
    await open(page);

    for (let i = 0; i < BUILD_STEPS.length; i++) {
      const step = BUILD_STEPS[i];
      await expect(page.getByTestId('variations-progress')).toHaveText(`Schritt ${i + 1} von 7`);
      await setSelection(page, step.root, step.start, step.target);
      await page.getByTestId('variations-check').click();
      await expect(page.getByTestId('variations-feedback')).toHaveAttribute('data-result', 'right');
      await expect(page.getByTestId('variations-feedback')).toHaveText(step.success);
      if (step.start.length > 0) await expect(page.getByTestId('variations-compare')).toBeVisible();
      await page.getByTestId('variations-next').click();
    }

    await expect(page.getByTestId('variations')).toHaveAttribute('data-phase', 'quiz');
    for (let round = 1; round <= 6; round++) {
      await expect(page.getByTestId('variations-progress')).toHaveText(`Quiz ${round} von 6`);
      const name = (await page.getByTestId('variations-quiz-chord').textContent()) ?? '';
      const inKey = IN_KEY_POOL.some((c) => c.name === name);
      expect(inKey || OUT_OF_KEY_POOL.some((c) => c.name === name)).toBe(true);
      await page.getByTestId(inKey ? 'variations-answer-in' : 'variations-answer-out').click();
      await expect(page.getByTestId('variations-quiz-explain')).toHaveAttribute(
        'data-result',
        'right',
      );
      await page.getByTestId('variations-quiz-next').click();
    }

    await expect(page.getByTestId('variations')).toHaveAttribute('data-phase', 'done');
    await expect(page.getByTestId('variations-score')).toContainText('6 von 6');
    await expect(page.getByTestId('variations-recap')).toContainText('Merksatz');

    await page.getByTestId('variations-restart-quiz').click();
    await expect(page.getByTestId('variations')).toHaveAttribute('data-phase', 'quiz');
    await expect(page.getByTestId('variations-progress')).toHaveText('Quiz 1 von 6');

    await page.getByTestId('variations-answer-in').click();
    await page.getByTestId('variations-quiz-explain').waitFor();
    await page.getByTestId('variations-quiz-next').click();
    // Leave the quiz mid-way via the menu and come back: state starts fresh.
    await page.getByTestId('lernen-back').click();
    await page.getByTestId('lernen-tile-chord-variations').click();
    await expect(page.getByTestId('variations-progress')).toHaveText('Schritt 1 von 7');
  });

  test('"Von vorn" returns to step 1', async ({ page }) => {
    await open(page);
    for (const step of BUILD_STEPS) {
      await setSelection(page, step.root, step.start, step.target);
      await page.getByTestId('variations-check').click();
      await page.getByTestId('variations-next').click();
    }
    for (let round = 0; round < 6; round++) {
      await page.getByTestId('variations-answer-in').click();
      await page.getByTestId('variations-quiz-next').click();
    }
    await expect(page.getByTestId('variations')).toHaveAttribute('data-phase', 'done');
    await page.getByTestId('variations-restart').click();
    await expect(page.getByTestId('variations')).toHaveAttribute('data-phase', 'build');
    await expect(page.getByTestId('variations-progress')).toHaveText('Schritt 1 von 7');
  });

  test('a wrong quiz answer reads "Nicht ganz." and shows the explanation', async ({ page }) => {
    await open(page);
    for (const step of BUILD_STEPS) {
      await setSelection(page, step.root, step.start, step.target);
      await page.getByTestId('variations-check').click();
      await page.getByTestId('variations-next').click();
    }
    const name = (await page.getByTestId('variations-quiz-chord').textContent()) ?? '';
    const inKey = IN_KEY_POOL.some((c) => c.name === name);
    await page.getByTestId(inKey ? 'variations-answer-out' : 'variations-answer-in').click();
    const explain = page.getByTestId('variations-quiz-explain');
    await expect(explain).toHaveAttribute('data-result', 'wrong');
    await expect(explain).toContainText('Nicht ganz.');
    await expect(explain).toContainText(`${name} =`);
  });
});
