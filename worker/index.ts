interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

const APEX_HOST = "intikepri.com";
const WWW_HOST = "www.intikepri.com";
const APEX_ORIGIN = `https://${APEX_HOST}`;

function normalizeHostname(hostname: string): string {
  return hostname.replace(/\.+$/, "").toLowerCase();
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (normalizeHostname(url.hostname) === WWW_HOST) {
      const target = new URL(url.pathname + url.search, APEX_ORIGIN);
      return Response.redirect(target.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
