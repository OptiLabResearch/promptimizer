const canonical = "https://promptimizer.optiqo.dev";

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if ((url.hostname === "promptoptimizer.optiqo.dev" || url.hostname === "prompt-optimizer-5wr.pages.dev") &&
      (request.method === "GET" || request.method === "HEAD") && !url.pathname.startsWith("/api/")) {
    return Response.redirect(canonical + url.pathname + url.search, 308);
  }

  const response = await next();
  const token = env.WEB_ANALYTICS_BEACON_TOKEN;
  if (request.method !== "GET" || url.origin !== canonical || url.pathname !== "/" ||
      response.status !== 200 || !response.headers.get("content-type")?.startsWith("text/html") ||
      typeof token !== "string" || !/^[a-f0-9]{32}$/i.test(token)) {
    return response;
  }

  // This public site identifier belongs only to Promptimizer's manual RUM site.
  return new HTMLRewriter().on("head", {
    element(head) {
      head.append(`<meta name="cloudflare-rum-site" content="${token}">`, { html: true });
    },
  }).transform(response);
}
