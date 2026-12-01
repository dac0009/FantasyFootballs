import { NavLink } from "react-router-dom";
import { EditableText } from "./Editorial";

/** Everything that used to be its own tab now lives one tap from Records. */
export const RECORDS_HUB = [
  { to: "/records", label: "Record book", note: "Every all-time list" },
  { to: "/season", label: "Standings and stats", note: "This season, every metric" },
  { to: "/seasons", label: "Season archive", note: "Every year since 2019" },
  { to: "/head-to-head", label: "Head to head", note: "Rivalries and series" },
  { to: "/drafts", label: "Drafts", note: "Every pick, every year" },
  { to: "/recaps", label: "Recaps", note: "The league magazine" },
  { to: "/glossary", label: "Glossary", note: "What the numbers mean" },
];

export function RecordsHub() {
  return (
    <nav className="hub-tiles" aria-label="Record book sections">
      {RECORDS_HUB.map(item => (
        <NavLink key={item.to} to={item.to} end className="hub-tile">
          <b><EditableText id={`hub.${item.to.slice(1)}.label`} fallback={item.label} /></b>
          <span><EditableText id={`hub.${item.to.slice(1)}.note`} fallback={item.note} /></span>
        </NavLink>
      ))}
    </nav>
  );
}
