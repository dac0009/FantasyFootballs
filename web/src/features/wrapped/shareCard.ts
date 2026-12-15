import { ARCHETYPES, dash, num, ordinal } from "./copy.mjs";
import type { Theme } from "./themes";
import type { OwnerWrap } from "./types";

const W = 1080, H = 1350;
const DISPLAY = '"Bricolage Grotesque Variable", "Inter", system-ui, sans-serif';
const HAND = '"Caveat", "Bricolage Grotesque Variable", cursive';

function fit(ctx: CanvasRenderingContext2D, text: string, weight: number, max: number, start: number, family = DISPLAY): number {
  let size = start;
  do { ctx.font = `${weight} ${size}px ${family}`; size -= 4; } while (ctx.measureText(text).width > max && size > 24);
  return size + 4;
}

/** Draws the owner's summary card as a PNG (1080 x 1350, a good size for group chats). */
export async function drawShareCard(owner: OwnerWrap, season: number, theme: Theme): Promise<Blob> {
  try {
    await Promise.all([
      document.fonts.load(`800 120px "Bricolage Grotesque Variable"`),
      document.fonts.load(`700 60px "Caveat"`),
    ]);
  } catch { /* fall back to system fonts */ }
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't draw images.");
  const o = owner.data.opener!;
  const mvp = owner.data.mvp?.mvp;
  const best = owner.data.rollercoaster?.best;
  const arch = ARCHETYPES[owner.archetype.key] ?? ARCHETYPES.grinder;

  ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, W, H);
  // paper card
  const pad = 70;
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.rotate(-0.012); ctx.translate(-W / 2, -H / 2);
  ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(pad + 14, pad + 22, W - pad * 2, H - pad * 2);
  ctx.fillStyle = theme.paper; ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);
  ctx.restore();

  const left = pad + 70, right = W - pad - 70, inner = right - left;
  ctx.fillStyle = theme.paperInk; ctx.textBaseline = "alphabetic";
  ctx.font = `600 34px ${DISPLAY}`;
  ctx.fillText(`FFBFFL Wrapped ${season}`, left, pad + 110);

  fit(ctx, owner.team_name, 800, inner, 92);
  ctx.fillText(owner.team_name, left, pad + 230);
  ctx.font = `700 58px ${HAND}`; ctx.fillStyle = theme.paperInk;
  ctx.fillText(owner.name, left, pad + 300);

  ctx.fillStyle = theme.bg;
  ctx.font = `800 260px ${DISPLAY}`;
  ctx.fillText(dash(o.record), left - 8, pad + 560);

  const rows: [string, string][] = [
    ["Finish", o.made_playoffs ? `Seed ${o.seed}` : `${ordinal(o.seed)} place`],
    ["Points", num(o.points_for)],
  ];
  if (mvp) rows.push(["MVP", mvp.name]);
  if (best) rows.push(["Best week", `${num(best.score)}, Week ${best.week}`]);
  let y = pad + 680;
  for (const [label, value] of rows) {
    ctx.fillStyle = theme.paperInk; ctx.globalAlpha = 0.6; ctx.font = `500 36px ${DISPLAY}`;
    ctx.fillText(label, left, y);
    ctx.globalAlpha = 1; fit(ctx, value, 700, inner - 260, 48);
    ctx.fillText(value, left + 260, y);
    ctx.fillStyle = theme.paperInk; ctx.globalAlpha = 0.18; ctx.fillRect(left, y + 26, inner, 3); ctx.globalAlpha = 1;
    y += 84;
  }

  // archetype band
  const bandY = H - pad - 210;
  ctx.fillStyle = theme.hot; ctx.fillRect(pad, bandY, W - pad * 2, 140);
  ctx.fillStyle = theme.paperInk;
  fit(ctx, arch.label, 800, inner, 76);
  ctx.fillText(arch.label, left, bandY + 96);
  ctx.font = `600 30px ${DISPLAY}`; ctx.globalAlpha = 0.75;
  ctx.fillText("dac0009.github.io/FantasyFootballs/wrapped", left, H - pad - 26);
  ctx.globalAlpha = 1;

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the image."))), "image/png"));
}

/** Opens the phone's share sheet with the image, or downloads it. Returns what happened. */
export async function saveShareCard(blob: Blob, filename: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], filename, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: "FFBFFL Wrapped" }); return "shared"; }
    catch (error) { if ((error as Error).name === "AbortError") return "cancelled"; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}
