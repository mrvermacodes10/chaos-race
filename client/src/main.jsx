import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/lilita-one/400.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import './styles.css';
import App from './App.jsx';

class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) { console.error('CHAOS RACE crashed:', err, info); }
  render() {
    if (!this.state.err) return this.props.children;
    const webgl = /webgl|context/i.test(String(this.state.err));
    return (
      <div className="loading"><div className="inner">
        <div style={{ fontSize: 48 }}>😵</div>
        <div>{webgl ? 'Your browser could not start 3D graphics (WebGL).' : 'Something went wrong.'}</div>
        <div className="tip">{webgl ? 'Try enabling hardware acceleration, updating your browser, or using Chrome/Edge/Firefox.' : String(this.state.err.message || this.state.err)}</div>
        <button className="btn yellow" onClick={() => location.reload()}>Reload</button>
      </div></div>
    );
  }
}

createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>);
