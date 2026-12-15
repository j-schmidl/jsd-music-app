import { expect, test, type Page } from '@playwright/test';

const NAV_IDS = [
  'nav-stimmen',
  'nav-metronom',
  'nav-loopstation',
  'nav-lernen',
  'nav-songs',
] as const;

async function openGriffe(page: Page) {
  await page.goto('/');
  await page.getByTestId('nav-songs').click();
  await page.getByTestId('songs-segment-griffe').click();
  await expect(page.getByTestId('chord-library')).toBeVisible();
}

test.describe('Songs — Griffe', () => {
  test('Stimmen stays the landing tab and nav-songs opens the Songs tab on the song list', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByTestId('nav-stimmen')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('songs-tab')).toHaveCount(0);

    await page.getByTestId('nav-songs').click();
    await expect(page.getByTestId('nav-songs')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('songs-segment-songs')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('song-list')).toBeVisible();
    await expect(page.getByTestId('chord-library')).toHaveCount(0);

    await page.getByTestId('songs-segment-griffe').click();
    await expect(page.getByTestId('chord-library')).toBeVisible();
    await expect(
      page.getByText('Griffdaten: chords-db von David Rubert (MIT-Lizenz)'),
    ).toBeVisible();
  });

  test('F major shows a diagram with a barre and the pager moves on', async ({ page }) => {
    await openGriffe(page);
    await page.getByTestId('chord-root-F').click();
    await page.getByTestId('chord-suffix-major').click();

    await expect(page.getByTestId('chord-heading')).toHaveText('F');
    const diagram = page.getByTestId('chord-diagram');
    await expect(diagram.locator('svg.chord-diagram')).toBeVisible();
    // The first F voicing is the full barre chord.
    await expect(diagram.locator('.chord-diagram__barre')).toHaveCount(1);

    const label = () => diagram.locator('svg').getAttribute('aria-label');
    const first = await label();
    await expect(page.getByTestId('chord-pager')).toHaveText(/^1 \/ \d+$/);
    await page.getByTestId('chord-next').click();
    await expect(page.getByTestId('chord-pager')).toHaveText(/^2 \/ \d+$/);
    expect(await label()).not.toBe(first);
    await page.getByTestId('chord-prev').click();
    await expect(page.getByTestId('chord-pager')).toHaveText(/^1 \/ \d+$/);
  });

  test('hides the type chip that has no voicing for the root, and says so when it is typed', async ({
    page,
  }) => {
    await openGriffe(page);
    await expect(page.getByTestId('chord-suffix-7b5')).toBeVisible();
    await expect(page.getByTestId('chord-suffix-alt')).toHaveCount(0);
    await page.getByTestId('chord-root-F#').click();
    await expect(page.getByTestId('chord-suffix-alt')).toHaveCount(0);

    await page.getByTestId('chord-search').fill('C7alt');
    await expect(page.getByTestId('chord-message')).toHaveText(
      'Für C7alt gibt es keinen geprüften Griff.',
    );
    await expect(page.getByTestId('chord-diagram')).toHaveCount(0);
  });

  test('searching F#m7 selects root and type', async ({ page }) => {
    await openGriffe(page);
    await page.getByTestId('chord-search').fill('F#m7');
    await expect(page.getByTestId('chord-heading')).toHaveText('F#m7');
    await expect(page.getByTestId('chord-root-F#')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('chord-suffix-m7')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('chord-diagram').locator('svg')).toBeVisible();
  });

  test('searching H7 reads the German B', async ({ page }) => {
    await openGriffe(page);
    await page.getByTestId('chord-search').fill('H7');
    await expect(page.getByTestId('chord-heading')).toHaveText('B7');
    await expect(page.getByTestId('chord-root-B')).toHaveAttribute('aria-pressed', 'true');
  });

  test('searching C/G shows the exact slash voicing without a hint', async ({ page }) => {
    await openGriffe(page);
    await page.getByTestId('chord-search').fill('C/G');
    await expect(page.getByTestId('chord-heading')).toHaveText('C/G');
    await expect(page.getByTestId('chord-diagram').locator('svg')).toBeVisible();
    await expect(page.getByTestId('chord-hint')).toHaveCount(0);
  });

  test('a slash chord the database lacks (Am7/G) shows the base chord and a bass hint', async ({
    page,
  }) => {
    await openGriffe(page);
    await page.getByTestId('chord-search').fill('Am7/G');
    await expect(page.getByTestId('chord-hint')).toContainText('Bass: G');
    await expect(page.getByTestId('chord-diagram').locator('svg')).toBeVisible();
  });

  test('searching Xyz shows the message and no diagram', async ({ page }) => {
    await openGriffe(page);
    await page.getByTestId('chord-search').fill('Xyz');
    await page.getByTestId('chord-search').press('Enter');
    await expect(page.getByTestId('chord-message')).toContainText('kein Akkordsymbol');
    await expect(page.getByTestId('chord-diagram')).toHaveCount(0);
  });

  test('Anhören strums without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openGriffe(page);
    await page.getByTestId('chord-root-F').click();
    await expect(page.getByTestId('chord-play')).toBeVisible();
    await page.getByTestId('chord-play').click();
    await page.waitForTimeout(400);
    expect(errors).toEqual([]);
  });

  test('the Songs segment shows the song list and the segment survives a reload', async ({
    page,
  }) => {
    await openGriffe(page);
    await page.getByTestId('songs-segment-songs').click();
    await expect(page.getByTestId('songs-panel')).toBeVisible();
    await expect(page.getByTestId('chord-library')).toHaveCount(0);

    await page.reload();
    await page.getByTestId('nav-songs').click();
    await expect(page.getByTestId('songs-segment-songs')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('songs-panel')).toBeVisible();

    await page.getByTestId('songs-segment-griffe').click();
    await page.reload();
    await page.getByTestId('nav-songs').click();
    await expect(page.getByTestId('chord-library')).toBeVisible();
  });

  for (const width of [320, 375]) {
    test(`all five nav buttons are at least 44 px wide at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto('/');
      for (const id of NAV_IDS) {
        const box = await page.getByTestId(id).boundingBox();
        expect(box, id).not.toBeNull();
        expect(box!.width, id).toBeGreaterThanOrEqual(44);
        expect(box!.height, id).toBeGreaterThanOrEqual(44);
      }
      // No label spills out of its button and the page does not scroll sideways.
      const overflow = await page.evaluate(() => ({
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        labels: [...document.querySelectorAll('.bottom-nav__tab')].filter(
          (el) => el.scrollWidth > el.clientWidth,
        ).length,
      }));
      expect(overflow).toEqual({ page: 0, labels: 0 });
    });
  }
});
