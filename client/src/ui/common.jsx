import { COLORS } from '../../../shared/constants.js';
import { sfx, unlockAudio } from '../lib/audio.js';

const LOGO_COLORS = ['#ff3d8b', '#ffd21f', '#36b5ff', '#6fdc3c', '#9b5cff', '#ff8a1f'];

export function Logo({ size = 'big' }) {
  const word = (w, off) => (
    <div className="row">
      {[...w].map((ch, i) => (
        <span key={i} style={{ color: LOGO_COLORS[(i + off) % LOGO_COLORS.length], animationDelay: `${(i + off) * 0.11}s`, transform: `rotate(${((i * 7 + off * 3) % 9) - 4}deg)` }}>{ch}</span>
      ))}
    </div>
  );
  return <div className={`logo ${size}`}>{word('CHAOS', 0)}{word('RACE', 5)}</div>;
}

export function Btn({ children, onClick, className = '', sound = 'click', ...rest }) {
  return (
    <button
      className={`btn ${className}`}
      onMouseEnter={() => sfx('hover')}
      onClick={(e) => { unlockAudio(); sfx(sound); onClick?.(e); }}
      {...rest}
    >{children}</button>
  );
}

export const hexOf = (id) => COLORS.find((c) => c.id === id)?.hex || '#ff5fa2';

export function Swatch({ color, size = 30 }) {
  return <div className="swatch" style={{ background: hexOf(color), width: size, height: size }} />;
}

export function Toggle({ on, onChange }) {
  return <button className={`toggle ${on ? 'on' : ''}`} onClick={() => { sfx('click'); onChange(!on); }} aria-pressed={on} />;
}
