import './SongsPanel.css';

// Placeholder for the "Songs" segment of the Songs tab; the song list and
// viewer replace it.
export function SongsPanel() {
  return (
    <section className="songs-panel" data-testid="songs-panel">
      <p className="songs-panel__text">Hier entsteht deine Songsammlung.</p>
    </section>
  );
}
