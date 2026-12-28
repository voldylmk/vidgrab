const site = "https://vidgrab-byvlm.pages.dev";
const backend = "https://vidgrab-api-t9o7.onrender.com";
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    const path = url.pathname.slice(4);
    const origin = request.headers.get("Origin");
    const source = request.headers.get("Sec-Fetch-Site");
    const report = path === "/report/prepare";
    if (url.origin !== site || (origin && origin !== site) || (source && !["same-origin","none"].includes(source)))
      return new Response(null,{status:403});
    if (report ? (request.method !== "POST" || origin !== site || !request.headers.get("Content-Type")?.startsWith("application/json")) :
        (request.method !== "GET" || !["/health","/info","/download"].includes(path)))
      return new Response(null,{status:404});
    const headers = new Headers({"Accept-Encoding":"identity"});
    if (report) {
      headers.set("Origin",site);
      headers.set("Content-Type","application/json");
    }
    const upstream = await fetch(backend + path + url.search, {
      method:request.method, headers, body:report ? request.body : undefined,
      redirect:"manual", cf:{cacheEverything:false,cacheTtl:0}
    });
    const out = new Headers({"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'"});
    for (const name of ["Content-Type","Content-Length","Content-Disposition","Retry-After","Content-Encoding"]) {
      if(upstream.headers.has(name)) out.set(name,upstream.headers.get(name));
    }
    return new Response(upstream.body,{status:upstream.status,headers:out});
  }
};
