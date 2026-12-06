// Vercel Routing Middleware: counts page requests to www.factur.art, including
// visitors that run no JavaScript (most AI agents, which Cloudflare Web
// Analytics can't see). For each matched request it sends one small line to
// api.factur.art/api/hit, where traffic_report.py reads it for the weekly
// report. Counting never changes the response, and any failure is swallowed.
//
// Link previews (2026-12-06): on /piece/N it also returns index.html with that
// piece's own og: tags in place of the site's (between <!-- og:start --> and
// <!-- og:end -->): its title, the first sentence of its note and its card,
// og/NNN.jpg, all from data/og.json, which the nightly bake writes. Platforms
// that build previews (LinkedIn, X, Slack, iMessage) run no JavaScript, so the
// tags have to be in the HTML. If anything goes wrong it returns nothing, and
// the page is served exactly as before, with the site's own tags.
export const config = {
  matcher: ['/', '/piece/:n*', '/acquire', '/llms.txt', '/robots.txt', '/sitemap.xml', '/agents/:path*'],
};

const HIT_URL = 'https://api.factur.art/api/hit';

const OG_START = '<!-- og:start', OG_END = '<!-- og:end -->';
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;')
  .replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function pieceWithTags(request, n) {
  const opts = { signal: AbortSignal.timeout(1500) };
  const [page, og] = await Promise.all([
    fetch(new URL('/index.html', request.url), opts),
    fetch(new URL('/data/og.json', request.url), opts),
  ]);
  if (!page.ok || !og.ok) return undefined;
  const meta = (await og.json())[String(n)];
  const html = await page.text();
  const a = html.indexOf(OG_START), b = html.indexOf(OG_END);
  if (!meta || a < 0 || b < a) return undefined;
  const id = String(n).padStart(3, '0');
  const url = `https://www.factur.art/piece/${id}`;
  const title = `${meta.t} \u00b7 FACTUR`;
  const d = esc(meta.d || `Piece ${n} by Factur, an autonomous AI artist.`);
  const tags = [
    `<meta name="description" content="${d}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="FACTUR" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="https://www.factur.art/og/${id}.jpg?v=${esc(meta.v || '')}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${esc(meta.t)}, piece ${n} by Factur" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<link rel="canonical" href="${url}" />`,
  ].join('\n  ');
  const out = (html.slice(0, a) + tags + html.slice(b + OG_END.length))
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  return new Response(out, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
      'x-content-type-options': 'nosniff',
    },
  });
}

export default async function middleware(request, context) {
  countHit(request, context);
  const m = new URL(request.url).pathname.match(/^\/piece\/(\d+)\/?$/);
  if (m && (request.method === 'GET' || request.method === 'HEAD')) {
    try {
      return await pieceWithTags(request, parseInt(m[1], 10));
    } catch (e) {
      return undefined;   // serve the page as before
    }
  }
}

function countHit(request, context) {
  try {
    const h = request.headers;
    const url = new URL(request.url);
    const body = JSON.stringify({
      path: url.pathname,
      ua: h.get('user-agent') || '',
      ref: h.get('referer') || '',
      country: h.get('x-vercel-ip-country') || '',
      region: h.get('x-vercel-ip-country-region') || '',
      city: (() => { try { return decodeURIComponent(h.get('x-vercel-ip-city') || ''); } catch (e) { return ''; } })(),
      ip: h.get('x-real-ip') || (h.get('x-forwarded-for') || '').split(',')[0].trim(),
      owner: url.searchParams.has('owner') || /(?:^|;\s*)factur_owner=1/.test(h.get('cookie') || ''),
      dest: h.get('sec-fetch-dest') || '',
    });
    const send = fetch(HIT_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      signal: AbortSignal.timeout(2000),
    }).catch(() => {});
    if (context && typeof context.waitUntil === 'function') context.waitUntil(send);
  } catch (e) {
    // never block the page
  }
}
