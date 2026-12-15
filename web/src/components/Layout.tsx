import { EditableText, EditorToolbar } from "./Editorial";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { generatedAt } from "../lib/format";
import { RECORDS_HUB } from "./RecordsHub";
import type { Meta } from "../lib/types";

// Five tabs. Everything else is one tap further: linked from these pages
// (Records is the hub for the archive) and listed in the footer.
interface NavItem {
  to: string;
  label: string;
  end?: boolean;
}

const NAV: NavItem[] = [
  { to: "/home", label: "Home", end: true },
  { to: "/playoff-race", label: "Playoff Race" },
  { to: "/records", label: "Records" },
  { to: "/owners", label: "Owners" },
  { to: "/fourteen", label: "Fourteen and Fantasy" },
];

const MORE: NavItem[] = [
  { to: "/wrapped", label: "Wrapped" },
  { to: "/recaps", label: "Recaps" },
  { to: "/season", label: "Standings and stats" },
  { to: "/seasons", label: "Season archive" },
  { to: "/head-to-head", label: "Head to head" },
  { to: "/drafts", label: "Drafts" },
  { to: "/glossary", label: "Glossary" },
];

export function Layout({ meta, children }: { meta: Meta | null; children: ReactNode }) {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  // Records is the hub for the archive pages, so its tab stays lit there.
  const inSection = (to: string) => to === "/records" &&
    RECORDS_HUB.some(h => h.to !== "/records" && (location.pathname === h.to || location.pathname.startsWith(`${h.to}/`)));

  useEffect(() => {
    setMenuOpen(false);
    const frame = window.requestAnimationFrame(() => {
      const anchor = location.hash ? document.getElementById(location.hash.slice(1)) : null;
      if (anchor) anchor.scrollIntoView({ block: "start" });
      else window.scrollTo(0, 0);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, location.hash, meta]);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-header" style={{ paddingTop: "var(--safe-top)" }}>
        <div className="shell publication-folio">
          <span><EditableText id="masthead.folio" fallback="Fantasy football"/></span>
          <span>{meta ? `Est. ${meta.seasons[0]} · ${meta.seasons.length} seasons` : "League archive"} · <EditableText id="masthead.motto" fallback="No refunds"/></span>
        </div>
        <div className="shell masthead">
          <Link to="/home" className="nameplate" aria-label={`${meta?.league.short_name ?? "League"} home`}>
            <span className="nameplate-badge">{meta?.league.short_name ?? "League"}</span>
            <span className="nameplate-title"><EditableText id="masthead.title" fallback="The Record"/></span>
          </Link>
          <nav aria-label="Primary" className="main-nav">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end}
                className={({ isActive }) => `nav-item${isActive || inSection(item.to) ? " nav-item-active" : ""}`}>
                <EditableText id={`nav.${item.to.slice(1)}`} fallback={item.label}/>
              </NavLink>
            ))}
          </nav>
          <button type="button" className="pill nav-toggle" aria-expanded={menuOpen} aria-controls="mobile-nav"
            onClick={() => setMenuOpen((open) => !open)}>
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
        <div className="checker-stripe" aria-hidden="true" />
        {menuOpen ? (
          <nav id="mobile-nav" aria-label="Primary" className="shell mobile-nav">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end}
                className={({ isActive }) => `nav-item${isActive ? " nav-item-active" : ""}`}>
                <EditableText id={`nav.${item.to.slice(1)}`} fallback={item.label}/>
              </NavLink>
            ))}
            <span className="mobile-nav-more">More</span>
            {MORE.map((item) => (
              <NavLink key={item.to} to={item.to}
                className={({ isActive }) => `nav-item nav-item-quiet${isActive ? " nav-item-active" : ""}`}>
                {item.label}
              </NavLink>
            ))}
          </nav>
        ) : null}
      </header>

      {meta?.source === "sample" ? (
        <div className="shell" style={{ paddingTop: "1rem" }}>
          <p className="notice">
            This site is showing a generated sample league, not real results. Add{" "}
            <code>SWID</code> and <code>ESPN_S2</code> as repository secrets and run the{" "}
            <strong>Refresh ESPN data</strong> workflow to replace it.
          </p>
        </div>
      ) : null}

      <EditorToolbar/>
      <main id="main">{children}</main>

      <footer className="site-footer">
        <div className="checker-stripe" aria-hidden="true" />
        <div className="shell site-footer-inner">
          <div>
            <p className="site-footer-name">{meta?.league.short_name ?? "League"} <EditableText id="masthead.title" fallback="The Record"/></p>
            <p><EditableText id="footer.tagline" fallback="The official record book. Facts from ESPN, opinions from the commissioner."/></p>
            <p className="site-footer-meta">
              {meta ? `${meta.seasons[0]}\u2013${meta.seasons[meta.seasons.length - 1]} · ${meta.source === "espn" ? "ESPN data" : "Sample data"}, updated ${generatedAt(meta.generated_at, meta.league.timezone)}` : ""}
            </p>
          </div>
          <nav aria-label="More pages" className="site-footer-links">
            {[...NAV, ...MORE].map((item) => (
              <Link key={item.to} to={item.to}>{item.label}</Link>
            ))}
          </nav>
        </div>
      </footer>

    </>
  );
}
