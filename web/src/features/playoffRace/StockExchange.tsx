import { useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { movers } from "./raceEngine";
import { vehicleFor } from "./vehicles";
import type { RaceModel } from "./useRaceModel";

/** Vehicle paint, nudged lighter where it would vanish on the dark board. */
function ink(ownerId: string): string {
  const body = vehicleFor(ownerId).body;
  const n = parseInt(body.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (lum > 90) return body;
  const k = 0.55;
  return `rgb(${Math.round(r + (255 - r) * k)}, ${Math.round(g + (255 - g) * k)}, ${Math.round(b + (255 - b) * k)})`;
}

export default function StockExchange({ model, focusId, onFocus }: { model: RaceModel; focusId: string | null; onFocus: (id: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const series = model.stock;
  const ids = model.teams.map(t => t.ownerId);
  if (series.length < 2) return <p className="pr-empty">The exchange opens after Week 2.</p>;
  const last = series[series.length - 1];
  const m = movers(series, ids, 3);
  const span = Math.min(3, series.length - 1);
  const riser = m[0], faller = m[m.length - 1];
  const name = (id: string) => model.byId.get(id)?.name ?? id;
  const tag = (id: string) => model.byId.get(id)?.tag ?? id;
  const underpriced = model.teams.map(t => ({ id: t.ownerId, gap: (t.standing.all_play_win_pct ?? 0) - (t.standing.win_pct ?? 0), s: t.standing }))
    .sort((a, b) => b.gap - a.gap).slice(0, 3);
  const lucky = model.teams.filter(t => t.standing.schedule_luck != null).sort((a, b) => (b.standing.schedule_luck ?? 0) - (a.standing.schedule_luck ?? 0)).slice(0, 3);
  const active = hover ?? focusId;
  const ticker = [...ids].sort((a, b) => (last[b] ?? 0) - (last[a] ?? 0)).map(id => {
    const ch = m.find(x => x.ownerId === id)?.change ?? 0;
    return { id, price: last[id], ch };
  });
  const lo = Math.floor(Math.min(...series.flatMap(p => ids.map(id => p[id]))) / 5) * 5;
  const hi = Math.ceil(Math.max(...series.flatMap(p => ids.map(id => p[id]))) / 5) * 5;

  return (
    <div className="pr-exchange">
      <div className="pr-ticker" aria-hidden="true">
        <div className="pr-ticker-track">
          {[0, 1].map(k => <span key={k}>{ticker.map(t => <span key={t.id} className="pr-tick-item">{tag(t.id)} {t.price.toFixed(1)} <b className={t.ch > 0 ? "up" : t.ch < 0 ? "down" : ""}>{t.ch > 0 ? "▲" : t.ch < 0 ? "▼" : "■"}{Math.abs(t.ch).toFixed(1)}</b></span>)}</span>)}
        </div>
      </div>
      <div className="pr-board">
        <div className="pr-board-chart">
          <ResponsiveContainer width="100%" height={360}>
            <LineChart data={series} margin={{ top: 12, right: 18, bottom: 20, left: 0 }}>
              <CartesianGrid stroke="#4a4232" strokeDasharray="2 5" />
              <XAxis dataKey="week" stroke="#c9a24a" tick={{ fill: "#e8c872", fontSize: 11 }} tickLine={false}
                label={{ value: "After week", position: "insideBottom", offset: -12, fill: "#e8c872", fontSize: 11 }} />
              <YAxis domain={[lo, hi]} stroke="#c9a24a" tick={{ fill: "#e8c872", fontSize: 11 }} tickLine={false} width={44} />
              <ReferenceLine y={100} stroke="#f6efdf" strokeDasharray="6 4" label={{ value: "PAR 100", fill: "#f6efdf", fontSize: 10, position: "insideTopLeft" }} />
              <Tooltip contentStyle={{ background: "#1d1b17", border: "1px solid #c9a24a", color: "#f6efdf", fontSize: 12 }}
                labelFormatter={w => `After week ${w}`} formatter={(v: number, id: string) => [v.toFixed(1), name(id)]}
                itemSorter={item => -(item.value as number)} />
              {ids.map(id => (
                <Line key={id} dataKey={id} name={id} type="monotone" dot={false} isAnimationActive={false}
                  stroke={ink(id)} strokeWidth={active === id ? 4 : 2} strokeOpacity={active && active !== id ? 0.18 : 0.95} />
              ))}
            </LineChart>
          </ResponsiveContainer>
          <div className="pr-board-legend" role="group" aria-label="Highlight a team">
            {ids.map(id => (
              <button key={id} type="button" aria-pressed={focusId === id} onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(id)} onBlur={() => setHover(null)} onClick={() => onFocus(id)}>
                <i style={{ background: ink(id) }} />{tag(id)} {last[id].toFixed(1)}
              </button>
            ))}
          </div>
        </div>
        <div className="pr-board-notes">
          <div><h4>Biggest {span}-week riser</h4><p><b>{name(riser.ownerId)}</b> ▲{riser.change.toFixed(1)} to {last[riser.ownerId].toFixed(1)}</p></div>
          <div><h4>Biggest {span}-week faller</h4><p><b>{name(faller.ownerId)}</b> ▼{Math.abs(faller.change).toFixed(1)} to {last[faller.ownerId].toFixed(1)}</p></div>
          <div><h4>Better than their record</h4><ul>{underpriced.map(u => <li key={u.id}><b>{name(u.id)}</b>: all-play {u.s.all_play_record} vs actual {u.s.record}</li>)}</ul></div>
          <div><h4>Schedule-luck darlings</h4><ul>{lucky.map(t => <li key={t.ownerId}><b>{t.name}</b>: {(t.standing.schedule_luck ?? 0) > 0 ? "+" : ""}{t.standing.schedule_luck?.toFixed(2)} wins vs. an average schedule</li>)}</ul></div>
        </div>
      </div>
      <p className="pr-note pr-exchange-def"><b>Share price</b> = 100 × a team's total points so far ÷ the league-average total so far (regular season). 100 is exactly average; 112 means 12% more points than average. It is this page's own index, not an official league stat. "Better than their record" compares all-play win % with actual win %; schedule luck is the site's published actual-minus-expected wins.</p>
    </div>
  );
}
