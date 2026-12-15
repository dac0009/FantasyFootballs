import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { useEditorial } from "../../components/Editorial";
import { Loading } from "../../components/primitives";
import { useData, useMeta } from "../../lib/data";
import { resolvedCopy } from "../../lib/editor";
import { dash, firstName, sceneCopy } from "./copy.mjs";
import { LEAGUE_SCENES, LeagueSceneView, leagueSceneAvailable } from "./leagueScenes";
import { Player, type PlayerScene } from "./Player";
import { OWNER_SCENES, ShareScene, type SceneProps } from "./scenes";
import { drawShareCard, saveShareCard } from "./shareCard";
import { LEAGUE_THEME, themeFor, themeStyle } from "./themes";
import type { OwnerWrap, SceneType, WrappedPayload } from "./types";
import { messageKey } from "./messages";
// Fonts ship with the site (no third-party request) and load only with Wrapped.
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource/caveat/500.css";
import "@fontsource/caveat/700.css";
import "./wrapped.css";



const DURATION: Partial<Record<SceneType, number>> = {
  opener: 7500, rollercoaster: 10500, name_game: 9000, time_machine: 9500, streak: 8500,
  heartbreak: 8500, luck: 9000, draft: 9000, bench: 9000, archetype: 8500,
};

/** This season's Wrapped, or last season's while the new one isn't finished. */
function useWrapped() {
  const meta = useMeta();
  const current = meta.state === "ready" ? meta.data.current_season : null;
  const [season, setSeason] = useState<number | null>(null);
  useEffect(() => { if (current) setSeason(current); }, [current]);
  const data = useData<WrappedPayload>(season ? `wrapped/${season}.json` : null);
  useEffect(() => {
    if (data.state === "error" && current && season === current) setSeason(current - 1);
  }, [data.state, current, season]);
  if (meta.state === "error") return { state: "error" as const, error: meta.error };
  return data;
}

export default function WrappedPage() {
  const wrapped = useWrapped();
  if (wrapped.state === "loading") return <Loading what="Wrapped" />;
  if (wrapped.state === "error") {
    return (
      <div className="shell w-empty">
        <h1>Wrapped isn&rsquo;t ready yet.</h1>
        <p>It&rsquo;s built when the last regular-season week is final. Check back after the regular season ends.</p>
        <Link to="/home">Back to the front page</Link>
      </div>
    );
  }
  return (
    <Routes>
      <Route index element={<Hub payload={wrapped.data} />} />
      <Route path="league" element={<LeaguePlayer payload={wrapped.data} />} />
      <Route path=":ownerId" element={<OwnerPlayer payload={wrapped.data} />} />
    </Routes>
  );
}

function Hub({ payload }: { payload: WrappedPayload }) {
  const { member } = useEditorial();
  const mine = member?.owner_id && payload.owners[member.owner_id] ? member.owner_id : null;
  const order = mine ? [mine, ...payload.order.filter((id) => id !== mine)] : payload.order;
  return (
    <div className="w-hub" style={themeStyle(LEAGUE_THEME)}>
      <header className="w-hub-head">
        <h1><span>FFBFFL</span> Wrapped <b>{payload.season}</b></h1>
        <p>The regular season, played back. One tape for the whole league and one for every owner, each cut from their own numbers.</p>
        <Link className="w-button w-button-hot" to="/wrapped/league">Play the league tape</Link>
      </header>
      <ul className="w-tapes" aria-label="Owner wraps">
        {order.map((id, i) => {
          const o = payload.owners[id];
          return (
            <li key={id} style={{ ...themeStyle(themeFor(o.theme)), "--i": i } as CSSProperties}>
              <Link to={`/wrapped/${id}`} className={`w-cassette${id === mine ? " is-mine" : ""}`}>
                <span className="w-cassette-label">
                  <b>{o.team_name}</b>
                  <span>{o.name}{id === mine ? " (you)" : ""}</span>
                </span>
                <span className="w-cassette-window" aria-hidden="true"><i /><i /></span>
                <span className="w-cassette-foot">{dash(o.data.opener?.record ?? "")} · {o.scenes.length} scenes</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function LeaguePlayer({ payload }: { payload: WrappedPayload }) {
  const navigate = useNavigate();
  const scenes: PlayerScene[] = LEAGUE_SCENES.filter((s) => leagueSceneAvailable(s, payload.league)).map((s) => ({
    key: s, label: s, duration: s === "outro" ? null : s === "standings" ? 9500 : 8000,
    render: () => <LeagueSceneView scene={s} payload={payload} />,
  }));
  return <Player scenes={scenes} theme={LEAGUE_THEME} title={`FFBFFL Wrapped ${payload.season}`} onClose={() => navigate("/wrapped")} />;
}

function OwnerPlayer({ payload }: { payload: WrappedPayload }) {
  const { ownerId = "" } = useParams();
  const navigate = useNavigate();
  const { documents, member, pagePreview } = useEditorial();
  const owner = payload.owners[ownerId];
  const doc = documents.find((d) => d.kind === "copy" && d.key === messageKey(payload.season, ownerId));
  const written = resolvedCopy(doc?.body, "").trim();
  const isCommissioner = member?.role === "commissioner";
  const message = written || (isCommissioner && owner ? `(Only you can see this.) No letter for ${firstName(owner.name)} yet. Write one on the Admin page under Wrapped messages and it opens this wrap.` : "");
  const [saving, setSaving] = useState("");

  const scenes = useMemo<PlayerScene[]>(() => {
    if (!owner) return [];
    const list = owner.scenes.filter((s) => (s === "letter" ? !!message : s === "share" || owner.data[s]));
    return list.map((type) => ({
      key: type,
      label: sceneCopy(type, owner.data[type] ?? {}, owner).title || type,
      duration: type === "share" ? null : type === "letter" ? Math.min(20000, 7000 + message.length * 45) : DURATION[type] ?? 8000,
      render: () => {
        if (type === "share") return <ShareScene d={{}} owner={owner} season={payload.season} message={message} saving={saving} onSave={() => void save(owner)} />;
        const View = OWNER_SCENES[type] as (p: SceneProps<typeof type>) => JSX.Element;
        return <View d={owner.data[type] as never} owner={owner} season={payload.season} message={message} />;
      },
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, message, saving, payload.season]);

  async function save(o: OwnerWrap) {
    setSaving("Making your card…");
    try {
      const blob = await drawShareCard(o, payload.season, themeFor(o.theme));
      const how = await saveShareCard(blob, `ffbffl-wrapped-${payload.season}-${o.owner_id}.png`);
      setSaving(how === "downloaded" ? "Saved to downloads" : how === "shared" ? "Shared" : "");
    } catch (error) {
      setSaving((error as Error).message || "Couldn't make the card");
    }
  }

  if (!owner) {
    return (
      <div className="shell w-empty">
        <h1>No wrap for that owner.</h1>
        <p>Wraps are made for the {Object.keys(payload.owners).length} teams in the {payload.season} season.</p>
        <Link to="/wrapped">See all wraps</Link>
      </div>
    );
  }
  const previewing = pagePreview?.kind === "copy" && pagePreview.key === messageKey(payload.season, ownerId);
  return <Player scenes={scenes} theme={themeFor(owner.theme)} title={`${owner.name} · Wrapped ${payload.season}`} onClose={() => navigate("/wrapped")}
    notice={previewing ? "Private preview of your letter. Close Wrapped to publish or discard it." : undefined} />;
}
