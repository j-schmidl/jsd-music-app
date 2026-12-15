import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BM_BARRE2, C_HIGH, C_OPEN, F_BARRE, F_CAPO_MUTED } from '../lib/chordDiagram.fixtures';
import ChordDiagram from './ChordDiagram';
import type { ChordDiagramVoicing } from '../lib/chordDiagram';

const count = (html: string, cls: string) =>
  (html.match(new RegExp(`class="${cls}[" ]`, 'g')) ?? []).length;

function render(v: ChordDiagramVoicing, name?: string, size?: 'sm' | 'lg') {
  return renderToStaticMarkup(<ChordDiagram voicing={v} name={name} size={size} />);
}

describe('ChordDiagram', () => {
  it('draws open C: 3 dots, 2 open, 1 muted, nut, no barre', () => {
    const html = render(C_OPEN, 'C');
    expect(count(html, 'chord-diagram__dot')).toBe(3);
    expect(count(html, 'chord-diagram__open')).toBe(2);
    expect(count(html, 'chord-diagram__mute')).toBe(1);
    expect(count(html, 'chord-diagram__barre')).toBe(0);
    expect(count(html, 'chord-diagram__nut')).toBe(1);
    expect(count(html, 'chord-diagram__basefret')).toBe(0);
    expect(count(html, 'chord-diagram__string')).toBe(6);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="C: A-Saite 3. Bund Ringfinger;');
  });

  it('draws the F barre as one bar with dots only for the other fingers', () => {
    const html = render(F_BARRE, 'F');
    expect(count(html, 'chord-diagram__barre')).toBe(1);
    expect(count(html, 'chord-diagram__dot')).toBe(3);
    expect(html).toContain('aria-label="F: Barré im 1. Bund');
  });

  it('shows a base-fret label instead of the nut in a high position', () => {
    const html = render(C_HIGH, 'C');
    expect(count(html, 'chord-diagram__nut')).toBe(0);
    expect(count(html, 'chord-diagram__basefret')).toBe(1);
    expect(html).toContain('>5fr<');
    expect(count(html, 'chord-diagram__mute')).toBe(2);
    expect(count(html, 'chord-diagram__barre')).toBe(1);
    expect(count(html, 'chord-diagram__dot')).toBe(1);
  });

  it('draws the capo bar only across the fretted strings', () => {
    const html = render(F_CAPO_MUTED, 'F');
    expect(count(html, 'chord-diagram__barre')).toBe(1);
    expect(count(html, 'chord-diagram__mute')).toBe(1);
    expect(count(html, 'chord-diagram__dot')).toBe(3);
    expect(html).toContain('>3fr<');
    // barre rect: x of string 1 (38) minus the dot radius, width 10 + 2 * radius
    expect(html).toMatch(/class="chord-diagram__barre" x="33.4"[^>]*width="19.2"/);
  });

  it('draws a barre at fret 2 with the nut', () => {
    const html = render(BM_BARRE2, 'Bm');
    expect(count(html, 'chord-diagram__barre')).toBe(1);
    expect(count(html, 'chord-diagram__nut')).toBe(1);
    expect(count(html, 'chord-diagram__dot')).toBe(3);
  });

  it('applies the size class and puts the finger numbers in the dots', () => {
    expect(render(C_OPEN, 'C', 'sm')).toContain('chord-diagram chord-diagram--sm');
    expect(render(C_OPEN, 'C')).toContain('chord-diagram--lg');
    expect(render(C_OPEN)).toContain('<text x="38" y="52.5"');
  });
});
