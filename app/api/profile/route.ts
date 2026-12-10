// Turns one pasted link into card details (name, photo, bio) where the site allows it
type Out = { kind: string; handle?: string; name?: string; avatar?: string; bio?: string; site?: string };

const titleCase = (s: string) =>
  s.replace(/[-_.]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();

async function page(url: string) {
  const res = await fetch(url, {
    headers: { "user-agent": "Mozilla/5.0 (compatible; SupaSwapBot/1.0)" },
    signal: AbortSignal.timeout(4000),
  });
  const html = (await res.text()).slice(0, 200_000);
  const meta = (p: string) =>
    html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]*content=["']([^"']+)`, "i"))?.[1] ??
    html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${p}["']`, "i"))?.[1];
  const dec = (s?: string) => s?.replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').trim();
  let image = meta("og:image");
  if (image && !/^https?:/i.test(image)) image = new URL(image, url).toString();
  return {
    title: dec(meta("og:site_name") ?? meta("og:title") ?? html.match(/<title[^>]*>([^<]+)/i)?.[1]),
    desc: dec(meta("og:description") ?? meta("description")),
    image,
  };
}

export async function GET(req: Request) {
  let raw = (new URL(req.url).searchParams.get("url") ?? "").trim();
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return Response.json({ kind: "none" });
  }
  const host = u.hostname.replace(/^www\./, "");
  const seg = u.pathname.split("/").filter(Boolean);
  const out: Out = { kind: "web", site: u.toString() };
  try {
    if (host.endsWith("github.com") && seg[0] && seg[1]) {
      out.kind = "github";
      out.handle = seg[0];
      const g = await fetch(`https://api.github.com/repos/${encodeURIComponent(seg[0])}/${encodeURIComponent(seg[1])}`, {
        headers: { "user-agent": "SupaSwap" },
        signal: AbortSignal.timeout(4000),
      }).then((r) => (r.ok ? r.json() : null));
      out.name = g?.name || seg[1];
      out.avatar = g?.owner?.avatar_url;
      out.bio = g?.description ?? undefined;
      out.site = g?.homepage || u.toString();
    } else if (host.endsWith("github.com") && seg[0]) {
      out.kind = "github";
      out.handle = seg[0];
      const g = await fetch(`https://api.github.com/users/${encodeURIComponent(seg[0])}`, {
        headers: { "user-agent": "SupaSwap" },
        signal: AbortSignal.timeout(4000),
      }).then((r) => (r.ok ? r.json() : null));
      out.name = g?.name || seg[0];
      out.avatar = g?.avatar_url;
      out.bio = g?.bio ?? undefined;
      if (g?.blog) out.site = /^https?:/.test(g.blog) ? g.blog : `https://${g.blog}`;
      else delete out.site;
    } else if (host.endsWith("linkedin.com") && seg[0] === "in" && seg[1]) {
      out.kind = "linkedin";
      out.handle = seg[1];
      out.name = titleCase(seg[1].replace(/-?[0-9a-f]{6,}$/i, "").replace(/-\d+$/, ""));
      delete out.site;
    } else if (/(instagram\.com|x\.com|twitter\.com|tiktok\.com)$/.test(host) && seg[0]) {
      out.kind = host.startsWith("instagram") ? "instagram" : host.startsWith("tiktok") ? "tiktok" : "x";
      out.handle = seg[0].replace(/^@/, "");
      out.name = titleCase(out.handle);
      delete out.site;
    } else {
      const p = await page(u.toString());
      out.name = p.title?.split(/[|\-–·]/)[0].trim().slice(0, 40);
      out.avatar = p.image;
      out.bio = p.desc;
    }
  } catch {}
  if (out.bio) out.bio = out.bio.slice(0, 90);
  return Response.json(out);
}
