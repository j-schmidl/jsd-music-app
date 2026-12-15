import { expect, test, type Page } from '@playwright/test';

// The Loopstation tab, driven headless. Chromium's fake mic plays a looping
// 440 Hz sine (see playwright.config.ts), so takes and overdubs capture real
// signal, and the loop's playback is measured on the master output, which the
// loop bar mirrors onto `data-out-level`.

async function openLoopstation(page: Page) {
  await page.goto('/');
  await page.getByTestId('nav-loopstation').click();
  await expect(page.getByTestId('loopstation')).toBeVisible();
  // The mic is open once the live input monitor shows.
  await expect(page.getByTestId('mic-monitor')).toBeVisible();
}

const station = (page: Page) => page.getByTestId('loopstation');

async function outLevel(page: Page): Promise<number> {
  return Number((await page.getByTestId('loop-bar').getAttribute('data-out-level')) ?? '0');
}

/** A free take: press, play for `ms`, press again to close the loop. */
async function recordFreeLoop(page: Page, ms: number) {
  await page.getByTestId('loop-main').click();
  await expect(station(page)).toHaveAttribute('data-status', 'recording');
  await page.waitForTimeout(ms);
  await page.getByTestId('loop-main').click();
  await expect(station(page)).toHaveAttribute('data-status', 'playing');
}

async function expectLoopHeard(page: Page) {
  await expect.poll(() => outLevel(page), { timeout: 8000 }).toBeGreaterThan(0.05);
}

test.describe('loopstation — navigation', () => {
  test('the Loopstation tab replaces the old recorder', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('nav-aufnahme')).toHaveCount(0);
    await expect(page.getByTestId('nav-loopstation')).toHaveText('Loopstation');
    await page.getByTestId('nav-loopstation').click();
    await expect(page.getByTestId('loopstation')).toBeVisible();
    await expect(page.getByTestId('nav-loopstation')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('tuner')).toHaveCount(0);
  });

  test('the nav lists all four tabs', async ({ page }) => {
    await page.goto('/');
    for (const id of ['stimmen', 'metronom', 'loopstation', 'lernen']) {
      await expect(page.getByTestId(`nav-${id}`)).toBeVisible();
    }
  });
});

test.describe('loopstation — free take', () => {
  test('the first take closes the loop, plays back and gets a tempo', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await openLoopstation(page);

    await recordFreeLoop(page, 1600);
    await expect(page.getByTestId('loop-layer')).toHaveCount(1);
    await expectLoopHeard(page);
    await expect(page.getByTestId('loop-info')).toContainText('Schläge');
    await expect(page.getByTestId('loop-bpm')).not.toContainText('–');
    expect(pageErrors).toEqual([]);
  });

  test('an overdub adds a layer and undo takes it away again', async ({ page }) => {
    await openLoopstation(page);
    await recordFreeLoop(page, 1200);

    await page.getByTestId('loop-main').click();
    await expect(station(page)).toHaveAttribute('data-overdub', 'true');
    await expect(page.getByTestId('loop-layer')).toHaveCount(2);
    await page.waitForTimeout(800);
    await page.getByTestId('loop-main').click();
    await expect(station(page)).toHaveAttribute('data-overdub', 'false');

    await page.getByTestId('loop-undo').click();
    await expect(page.getByTestId('loop-layer')).toHaveCount(1);
    await expect(station(page)).toHaveAttribute('data-status', 'playing');
  });

  test('muting the only layer silences the loop', async ({ page }) => {
    await openLoopstation(page);
    await recordFreeLoop(page, 1200);
    await expectLoopHeard(page);

    await page.getByTestId('loop-layer-mute').click();
    await expect.poll(() => outLevel(page), { timeout: 4000 }).toBeLessThan(0.01);
  });

  test('stop pauses the loop and play starts it again', async ({ page }) => {
    await openLoopstation(page);
    await recordFreeLoop(page, 1200);
    await expectLoopHeard(page);

    await page.getByTestId('loop-play').click();
    await expect(station(page)).toHaveAttribute('data-status', 'paused');
    await expect.poll(() => outLevel(page), { timeout: 4000 }).toBeLessThan(0.01);

    await page.getByTestId('loop-play').click();
    await expect(station(page)).toHaveAttribute('data-status', 'playing');
    await expectLoopHeard(page);
  });

  test('a press that is too short keeps the take open', async ({ page }) => {
    await openLoopstation(page);
    await page.getByTestId('loop-main').click();
    await expect(station(page)).toHaveAttribute('data-status', 'recording');
    await page.getByTestId('loop-main').click();
    await expect(page.getByTestId('loop-notice')).toContainText('Zu kurz');
    await expect(station(page)).toHaveAttribute('data-status', 'recording');
  });
});

test.describe('loopstation — fixed bars', () => {
  test('counts in, records exactly one bar and ends by itself', async ({ page }) => {
    await openLoopstation(page);
    await page.getByTestId('loop-mode-fixed').click();
    await page.getByTestId('loop-bars-1').click();
    await expect(page.getByTestId('loop-info')).toContainText('1 Takt · 4 Schläge · 2,4 s');

    await page.getByTestId('loop-main').click();
    await expect(station(page)).toHaveAttribute('data-status', 'countin');
    await expect(page.getByTestId('loop-countin')).toHaveText(/^[1-4]$/);
    await expect(station(page)).toHaveAttribute('data-status', 'recording', { timeout: 5000 });
    await expect(station(page)).toHaveAttribute('data-status', 'playing', { timeout: 5000 });
    await expect(page.getByTestId('loop-bpm')).toHaveText(/^100/);
    await expectLoopHeard(page);
  });

  test('the mode cannot change while a loop exists', async ({ page }) => {
    await openLoopstation(page);
    await recordFreeLoop(page, 1000);
    await expect(page.getByTestId('loop-mode-fixed')).toBeDisabled();
    page.on('dialog', (d) => void d.accept());
    await page.getByTestId('loop-reset').click();
    await expect(station(page)).toHaveAttribute('data-status', 'empty');
    await expect(page.getByTestId('loop-mode-fixed')).toBeEnabled();
  });
});

test.describe('loopstation — tempo afterwards', () => {
  test('½× and 2× count the beats anew, −/+ stretch the loop', async ({ page }) => {
    await openLoopstation(page);
    await page.getByTestId('loop-mode-fixed').click();
    await page.getByTestId('loop-bars-1').click();
    await page.getByTestId('loop-main').click();
    await expect(station(page)).toHaveAttribute('data-status', 'playing', { timeout: 10000 });
    // The Ausklang has to finish before the tempo can change.
    await expect(station(page)).toHaveAttribute('data-ringing', 'false', { timeout: 5000 });

    await page.getByTestId('loop-double').click();
    await expect(page.getByTestId('loop-bpm')).toHaveText(/^200/);
    await expect(page.getByTestId('loop-info')).toContainText('8 Schläge');
    await page.getByTestId('loop-half').click();
    await expect(page.getByTestId('loop-bpm')).toHaveText(/^100/);

    for (let i = 0; i < 10; i++) await page.getByTestId('loop-bpm-up').click();
    await expect(page.getByTestId('loop-bpm')).toHaveText(/^110/);
    await expect(page.getByTestId('loop-info')).toContainText('2,2 s', { timeout: 5000 });
    await expect(page.getByTestId('loop-info')).not.toContainText('angepasst');
    await expectLoopHeard(page);
  });
});

test.describe('loopstation — saving', () => {
  test('a saved loop survives a reload, loads and plays again', async ({ page }) => {
    await openLoopstation(page);
    await recordFreeLoop(page, 1200);
    await expect(station(page)).toHaveAttribute('data-ringing', 'false', { timeout: 5000 });

    await page.getByTestId('loop-save-name').fill('Testloop');
    await page.getByTestId('loop-save').click();
    await expect(page.getByTestId('saved-loop')).toHaveCount(1);
    await expect(page.getByTestId('saved-loop')).toContainText('Testloop');

    await page.reload();
    await page.getByTestId('nav-loopstation').click();
    await expect(page.getByTestId('saved-loop')).toHaveCount(1);
    await page.getByTestId('saved-loop-load').click();
    await expect(station(page)).toHaveAttribute('data-status', 'paused');
    await expect(page.getByTestId('loop-layer')).toHaveCount(1);
    await page.getByTestId('loop-play').click();
    await expectLoopHeard(page);

    page.on('dialog', (d) => void d.accept());
    await page.getByTestId('saved-loop-delete').click();
    await expect(page.getByTestId('saved-loop')).toHaveCount(0);
  });
});

test.describe('loopstation — leaving the tab', () => {
  test('the loop is kept while the tuner has the mic', async ({ page }) => {
    await openLoopstation(page);
    await recordFreeLoop(page, 1000);

    await page.getByTestId('nav-stimmen').click();
    await expect(page.getByTestId('tuner')).toBeVisible();
    await page.getByTestId('nav-loopstation').click();
    await expect(station(page)).toHaveAttribute('data-status', 'paused');
    await expect(page.getByTestId('loop-layer')).toHaveCount(1);
    await page.getByTestId('loop-play').click();
    await expectLoopHeard(page);
  });
});

// Counts the mic streams the page opens. `delayMs` answers each request late,
// like a phone that takes a moment to open its mic.
async function trackMics(page: Page, delayMs = 0) {
  await page.addInitScript((delay) => {
    const media = navigator.mediaDevices;
    const open = media.getUserMedia.bind(media);
    const mics = { pending: 0, streams: [] as MediaStream[] };
    Object.assign(window, { __mics: mics });
    media.getUserMedia = async (constraints) => {
      mics.pending++;
      try {
        await new Promise((resolve) => setTimeout(resolve, delay));
        const stream = await open(constraints);
        mics.streams.push(stream);
        return stream;
      } finally {
        mics.pending--;
      }
    };
  }, delayMs);
}

/** Streams opened so far and tracks still live, or null while a request is pending. */
function mics(page: Page): Promise<{ opened: number; live: number } | null> {
  return page.evaluate(() => {
    const m = (window as unknown as { __mics: { pending: number; streams: MediaStream[] } }).__mics;
    if (m.pending > 0) return null;
    const tracks = m.streams.flatMap((s) => s.getAudioTracks());
    return {
      opened: m.streams.length,
      live: tracks.filter((t) => t.readyState === 'live').length,
    };
  });
}

const liveMics = async (page: Page) => (await mics(page))?.live;

test.describe('loopstation — microphone', () => {
  test('the tuner lets go of a mic that opens only after the tab changed', async ({ page }) => {
    // Leaving Stimmen while its mic is still opening must not leave a second
    // stream next to the Loopstation's: on iOS it can take the mic mid-take.
    await trackMics(page, 1000);
    await page.goto('/');
    await page.getByTestId('nav-loopstation').click();
    await expect(page.getByTestId('mic-monitor')).toBeVisible();
    await expect.poll(() => liveMics(page)).toBe(1);

    await page.getByTestId('nav-stimmen').click();
    await page.getByTestId('nav-loopstation').click();
    await expect.poll(() => liveMics(page)).toBe(1);
    await expect(page.getByTestId('mic-monitor')).toBeVisible();
  });

  test('a mic the Loopstation cannot record from is closed again', async ({ page }) => {
    await trackMics(page);
    // As if the capture module could not load (old browser, blocked file).
    await page.addInitScript(() => {
      AudioWorklet.prototype.addModule = () => Promise.reject(new Error('Modul blockiert'));
    });
    await page.goto('/');
    await expect(page.getByTestId('tuner')).toHaveAttribute(
      'data-state',
      /listening|detected|in-tune/,
    );
    await page.getByTestId('nav-loopstation').click();
    await expect(station(page).getByRole('alert')).toContainText('Modul blockiert');
    await expect.poll(() => liveMics(page)).toBe(0);

    // Every press on record asks for the mic again; none of them may stay open.
    const before = (await mics(page))!.opened;
    await page.getByTestId('loop-main').click();
    await expect.poll(async () => (await mics(page))?.opened).toBe(before + 1);
    await expect.poll(() => liveMics(page)).toBe(0);
  });
});
