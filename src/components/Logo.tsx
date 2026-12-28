import { Link } from 'react-router-dom';

interface LogoProps {
  variant?: 'light' | 'dark';
  to?: string;
  compact?: boolean;
  markOnly?: boolean;
}

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 530 530"
      className="logo-mark"
      aria-hidden="true"
      focusable="false"
    >
      
      <path d="M100 80 C42 72 18 88 18 124 C18 192 66 250 146 274 L165 236 C102 218 65 174 63 126 C62 105 78 98 108 106 Z"
            fill="#ffc43a" stroke="#6b1d17" strokeWidth="10" strokeLinejoin="round"/>
      <path d="M430 80 C488 72 512 88 512 124 C512 192 464 250 384 274 L365 236 C428 218 465 174 467 126 C468 105 452 98 422 106 Z"
            fill="#ffc43a" stroke="#6b1d17" strokeWidth="10" strokeLinejoin="round"/>
      <path d="M58 111 C60 157 82 200 119 225" fill="none" stroke="#fff4c2" strokeWidth="9" strokeLinecap="round" opacity="0.85"/>
      <path d="M472 111 C470 157 448 200 411 225" fill="none" stroke="#fff4c2" strokeWidth="9" strokeLinecap="round" opacity="0.85"/>

      
      <path d="M112 62 H418 C418 186 366 279 265 313 C164 279 112 186 112 62 Z"
            fill="#ffbe2f" stroke="#6b1d17" strokeWidth="10" strokeLinejoin="round"/>
      <path d="M354 66 C374 152 342 239 280 298 C372 265 417 184 417 62 Z" fill="#ef971b" opacity="0.55"/>
      
      <path d="M134 100 C128 148 137 194 161 232" fill="none" stroke="#fff4c2" strokeWidth="13" strokeLinecap="round"/>
      <path d="M156 256 C172 278 195 294 221 303" fill="none" stroke="#ffffff" strokeWidth="9" strokeLinecap="round" opacity="0.82"/>
      <path d="M139 94 C136 103 135 112 135 121" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity="0.9"/>

      
      <rect x="99" y="9" width="332" height="57" rx="22" fill="#ffd44d" stroke="#6b1d17" strokeWidth="10"/>
      <path d="M128 24 C186 18 304 18 368 23" fill="none" stroke="#fff4c2" strokeWidth="8" strokeLinecap="round" opacity="0.85"/>

      
      <path d="M265.0 107.0 L282.0 151.5 L329.7 154.0 L292.6 184.0 L305.0 230.0 L265.0 204.0 L225.0 230.0 L237.4 184.0 L200.3 154.0 L248.0 151.5 Z" fill="#ffe27a" stroke="#7a2418" strokeWidth="8" strokeLinejoin="round"/>
      <path d="M265 175 L265 120 L298 169 L265 175 Z" fill="#fff3a8" opacity="0.8"/>
      <path d="M265 175 L315 191 L278 216 L265 175 Z" fill="#f5aa20" opacity="0.65"/>

      
      <path d="M234 307 H296 V374 H234 Z" fill="#ffbe2f" stroke="#6b1d17" strokeWidth="10" strokeLinejoin="round"/>
      <path d="M248 322 V357" fill="none" stroke="#fff4c2" strokeWidth="8" strokeLinecap="round" opacity="0.85"/>
      <path d="M215 312 C230 302 300 302 315 312 L305 334 H225 Z" fill="#f2a11e" stroke="#6b1d17" strokeWidth="9" strokeLinejoin="round"/>

      
      <path d="M154 378 H376 C392 378 402 390 402 406 V478 H128 V406 C128 390 138 378 154 378 Z"
            fill="#d37a2e" stroke="#6b1d17" strokeWidth="10" strokeLinejoin="round"/>
      <path d="M169 398 H362 V468 H169 Z" fill="#b65f28" stroke="#8a3c1d" strokeWidth="5" strokeLinejoin="round"/>
      <path d="M180 410 V456" fill="none" stroke="#fff4c2" strokeWidth="8" strokeLinecap="round" opacity="0.55"/>
      <path d="M215 410 H330" fill="none" stroke="#e4a36b" strokeWidth="6" strokeLinecap="round" opacity="0.55"/>
      <rect x="86" y="470" width="358" height="45" rx="20" fill="#db8737" stroke="#6b1d17" strokeWidth="10"/>
      <path d="M119 483 C186 478 320 478 383 483" fill="none" stroke="#fff4c2" strokeWidth="7" strokeLinecap="round" opacity="0.65"/>
    </svg>
  );
}

export function Logo({ variant = 'light', to = '/', compact = false, markOnly = false }: LogoProps) {
  return (
    <Link
      to={to}
      className={`logo logo--${variant}${compact ? ' logo--compact' : ''}${markOnly ? ' logo--mark-only' : ''}`}
      aria-label="Family Awards 2026, ir al inicio"
    >
      <LogoMark size={compact ? 34 : 40} />
      {!markOnly ? (
        <span className="logo__text">
          <span className="logo__word">
            Family <em>Awards</em>
          </span>
          <span className="logo__year">2026</span>
        </span>
      ) : null}
    </Link>
  );
}
