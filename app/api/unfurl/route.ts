// Reads a link's page title and preview image so a link card can show them
export async function GET(req: Request) {
  const url = new URL(req.url).searchParams.get("url") ?? "";
  if (!/^https?:\/\//i.test(url)) return Response.json({});
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; SupaSwapBot/1.0)" },
      signal: AbortSignal.timeout(4000),
      redirect: "follow",
    });
    const html = (await res.text()).slice(0, 200_000);
    const meta = (p: string) =>
      html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]*content=["']([^"']+)`, "i"))?.[1] ??
      html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${p}["']`, "i"))?.[1];
    const title = meta("og:title") ?? html.match(/<title[^>]*>([^<]+)/i)?.[1];
    let image = meta("og:image") ?? meta("twitter:image");
    if (image && !/^https?:/i.test(image)) image = new URL(image, url).toString();
    const clean = (s?: string) =>
      s?.replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').trim().slice(0, 120);
    return Response.json({ title: clean(title), image: image?.slice(0, 800) });
  } catch {
    return Response.json({});
  }
}
