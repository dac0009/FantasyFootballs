import type { ReactNode } from "react";

/** The spinning-sunburst poster header used on the homepage. */
export function PosterHero({ kicker, title, children }: { kicker?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <header className="poster-hero">
      <svg className="poster-burst" viewBox="-500 -500 1000 1000" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
        {Array.from({ length: 24 }, (_, i) => (
          <path key={i} d="M0 0 L-70 -760 L70 -760 Z" transform={`rotate(${i * 15})`} fill={i % 2 ? "#8b1a1a" : "#a3262a"} />
        ))}
      </svg>
      <div className="poster-flag" aria-hidden="true" />
      <div className="poster-hero-inner">
        {kicker ? <p className="poster-kicker">{kicker}</p> : null}
        <h1>{title}</h1>
        {children}
      </div>
    </header>
  );
}

/** Smaller opener for inner pages: kicker, poster headline, optional intro. */
export function PageOpener({ kicker, title, children }: { kicker?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="page-opener">
      {kicker ? <p className="section-kicker">{kicker}</p> : null}
      <h1>{title}</h1>
      {children}
    </div>
  );
}
