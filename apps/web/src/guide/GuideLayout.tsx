import React from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BRAND, HOME, QUEUE, SOURCE_PIN } from './content';
import './guide-tokens.css';
import './guide.css';

export const GUIDE_BASE = '/guide';

export const GUIDE_NAV: Array<{ to: string; label: string; end?: boolean }> = [
  { to: GUIDE_BASE, label: 'Home', end: true },
  { to: `${GUIDE_BASE}/how`, label: 'How it works' },
  { to: `${GUIDE_BASE}/evidence`, label: 'Evidence' },
  { to: `${GUIDE_BASE}/queue`, label: QUEUE.nav },
  { to: `${GUIDE_BASE}/deck`, label: 'Deck' },
];

/** Shell for the /guide routes: skip link, header, footer. Scoped by the .guide root class. */
export const GuideLayout: React.FC = () => {
  const [open, setOpen] = React.useState(false);
  const location = useLocation();
  React.useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className="guide" data-testid="guide-root">
      <a className="skip" href="#guide-main">
        Skip to content
      </a>
      <header className="hd dk">
        <div className="wrap">
          <Link className="brand" to={GUIDE_BASE}>
            {BRAND.toUpperCase()}
          </Link>
          <button
            className="menu-btn"
            type="button"
            aria-expanded={open}
            aria-controls="guide-nav"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? 'Close' : 'Menu'}
          </button>
          <nav aria-label="Primary">
            <ul className={`nav${open ? ' open' : ''}`} id="guide-nav">
              {GUIDE_NAV.map((n) => (
                <li key={n.to}>
                  <NavLink to={n.to} end={n.end}>
                    {n.label}
                  </NavLink>
                </li>
              ))}
              <li>
                <Link to="/">Lumen Studio</Link>
              </li>
            </ul>
          </nav>
        </div>
      </header>
      <main id="guide-main" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="ft dk">
        <div className="wrap">
          <div>
            <p className="eyebrow">{BRAND} · scale model</p>
            <p style={{ margin: '8px 0 0', maxWidth: '52ch' }}>{HOME.footer}</p>
            <p className="mono" style={{ margin: '8px 0 0', fontSize: 13 }}>
              Numbers pinned to {SOURCE_PIN}; the bundle queue reads the live API.
            </p>
          </div>
          <nav aria-label="Footer">
            <ul>
              {GUIDE_NAV.map((n) => (
                <li key={n.to}>
                  <Link to={n.to}>{n.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
};

/** Two-part headline: plain lead-in, then the italic turn. */
export const Split: React.FC<{ parts: readonly [string, string] | readonly string[] }> = ({ parts }) => (
  <>
    {parts[0]} <em>{parts[1]}</em>
  </>
);
