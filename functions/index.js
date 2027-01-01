// Redirect sub-domain root "/" to the main-site category page on duelfolk.com.
// Exact route "/" only: /games/*, /b/*, /api/* and language sub-paths (e.g. /zh/) are unaffected.
const SUPPORTED_LANGS = new Set(["en", "zh", "zh-hant", "ja", "ko", "es", "fr", "de", "pt"]);

export function onRequest({ request, next }) {
  const url = new URL(request.url);
  // Non-production Pages preview domains (*.boardduel-web.pages.dev) serve the real homepage;
  // production custom domain (board.duelfolk.com) keeps the exact 301 below unchanged.
  if (url.hostname.endsWith(".boardduel-web.pages.dev")) return next();
  const lang = (url.searchParams.get("lang") || "").trim().toLowerCase();
  const prefix = lang && lang !== "en" && SUPPORTED_LANGS.has(lang) ? `/${lang}` : "";
  return new Response(null, {
    status: 301,
    headers: {
      Location: `https://duelfolk.com${prefix}/board/`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
