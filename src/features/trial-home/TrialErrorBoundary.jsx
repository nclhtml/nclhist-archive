import React from 'react';

const RELOAD_KEY = 'trialHome.chunkReload';

// Inline styles: the room's own stylesheet may be what failed to load.
const STYLE = {
  root: { position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', padding: 20, background: '#14100a', color: '#f4e4b8', fontFamily: 'system-ui, sans-serif' },
  card: { width: 'min(420px, 100%)', display: 'grid', gap: 10, padding: 20, borderRadius: 14, border: '1px solid rgba(255,207,64,0.5)', background: '#221a0e' },
  pre: { margin: 0, padding: 10, maxHeight: 160, overflow: 'auto', borderRadius: 8, background: '#000', color: '#ffb4a8', fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' },
  actions: { display: 'flex', gap: 8, flexWrap: 'wrap' },
  button: { flex: 1, padding: '10px 12px', borderRadius: 10, border: '1px solid #ffcf40', background: '#4a3610', color: '#fff4cf', fontWeight: 700, cursor: 'pointer' }
};

// A page left open across a new build asks for chunk files that no longer exist.
function isChunkError(error) {
  return /dynamically imported module|Importing a module script failed|Failed to fetch|error loading dynamically|ChunkLoadError/i
    .test(String(error?.message || error));
}

// Keeps a failing trial room from blanking the whole app and shows what went wrong.
export default class TrialErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Trial room crashed:', error, info?.componentStack);
    if (!isChunkError(error)) return;
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last > 30000) {
      sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
      window.location.reload();
    }
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div style={STYLE.root} role="alert">
        <div style={STYLE.card}>
          <h2 style={{ margin: 0 }}>This room could not open</h2>
          <p style={{ margin: 0 }}>Something went wrong while loading this trial room.</p>
          <pre style={STYLE.pre}>{String(error?.message || error)}</pre>
          <div style={STYLE.actions}>
            <button type="button" style={STYLE.button} onClick={() => window.location.assign('/trial-home')}>Back to the war room</button>
            <button type="button" style={STYLE.button} onClick={() => window.location.reload()}>Reload</button>
          </div>
        </div>
      </div>
    );
  }
}
