import { decryptValue, encryptValue } from "./crypto.server";
import { envVar } from "./runtime.server";

const ANILIST_AUTHORIZE_URL = "https://anilist.co/api/v2/oauth/authorize";
const ANILIST_TOKEN_URL = "https://anilist.co/api/v2/oauth/token";
const ANILIST_GRAPHQL_URL = "https://graphql.anilist.co";

const STATE_COOKIE = "koka_al_oauth_state";
const TOKEN_COOKIE = "koka_al_oauth_token";
const STATE_TTL_MS = 10 * 60 * 1000;
const TOKEN_TTL_SEC = 60 * 60 * 24 * 30;

function hex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

function randomHex(byteLength = 32): string {
  return hex(crypto.getRandomValues(new Uint8Array(byteLength)));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function isSecureRequest(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0]?.trim() === "https";
  return new URL(request.url).protocol === "https:";
}

function resolveOrigin(request: Request): string {
  const configured = envVar("APP_URL");
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  const url = new URL(request.url);
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    url.protocol.replace(/:$/, "");
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host") ||
    url.host;
  return `${proto}://${host}`;
}

function getRedirectUri(request: Request): string {
  return `${resolveOrigin(request)}/auth/anilist/callback`;
}

function buildCookie(
  name: string,
  value: string,
  options: {
    maxAge: number;
    path: string;
    secure: boolean;
  },
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path}`,
    `Max-Age=${options.maxAge}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (options.secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

function isOriginAllowed(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const expected = resolveOrigin(request);
  if (origin === expected) return true;
  try {
    const reqOrigin = new URL(request.url).origin;
    return origin === reqOrigin;
  } catch {
    return false;
  }
}

async function createState(): Promise<{ state: string; cookieValue: string }> {
  const state = randomHex(24);
  const payload = JSON.stringify({
    state,
    expiresAt: Date.now() + STATE_TTL_MS,
  });
  const cookieValue = await encodeTokenCookie(payload);
  return { state, cookieValue };
}

async function consumeState(
  state: string | null,
  rawCookie: string | undefined,
): Promise<boolean> {
  if (!state || !rawCookie) return false;
  try {
    const decoded = await decodeTokenCookie(rawCookie);
    if (!decoded) return false;
    const parsed = JSON.parse(decoded) as {
      state?: unknown;
      expiresAt?: unknown;
    };
    if (
      typeof parsed.state !== "string" ||
      typeof parsed.expiresAt !== "number"
    ) {
      return false;
    }
    if (parsed.expiresAt <= Date.now()) return false;
    return safeEqual(parsed.state, state);
  } catch {
    return false;
  }
}

async function encodeTokenCookie(token: string): Promise<string> {
  const hasKey = Boolean(
    envVar("KOKA_ENCRYPTION_KEY") ?? envVar("KURO_ENCRYPTION_KEY"),
  );
  if (hasKey) {
    return await encryptValue(token);
  }
  return token;
}

async function decodeTokenCookie(
  raw: string | undefined,
): Promise<string | null> {
  if (!raw) return null;
  if (raw.startsWith("enc:")) {
    const plain = await decryptValue(raw);
    return plain || null;
  }
  return raw;
}

function callbackHtml(payload: Record<string, unknown>, message: string): string {
  const safePayload = JSON.stringify(payload).replace(/</g, "\\u003c");
  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>AniList OAuth</title></head>
  <body style="font-family:system-ui,sans-serif;background:#141414;color:#f4f4f5;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0">
    <p>${message}</p>
    <script>
      (function () {
        var msg = ${safePayload};
        if (msg && msg.type === "ANILIST_OAUTH_ERROR" && msg.error) {
          try {
            window.sessionStorage.setItem("koka:al_oauth_error", String(msg.error));
          } catch (e) {}
        }
        if (window.opener) {
          try {
            window.opener.postMessage(msg, window.location.origin);
          } catch (e) {}
          window.close();
          setTimeout(function () {
            if (!window.closed) window.location.replace("/import");
          }, 400);
        } else {
          window.location.replace("/import");
        }
      })();
    </script>
  </body>
</html>`;
}

function implicitCallbackHtml(): string {
  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>AniList OAuth</title></head>
  <body style="font-family:system-ui,sans-serif;background:#141414;color:#f4f4f5;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0">
    <p id="status">Completing AniList sign-in...</p>
    <script>
      (function () {
        var hash = window.location.hash ? window.location.hash.slice(1) : "";
        var hashParams = new URLSearchParams(hash);
        var queryParams = new URLSearchParams(window.location.search || "");
        var token = hashParams.get("access_token");
        var expiresIn = Number(hashParams.get("expires_in") || 0);
        var err =
          hashParams.get("error_description") ||
          hashParams.get("error") ||
          queryParams.get("error_description") ||
          queryParams.get("error");
        try {
          window.history.replaceState(null, "", window.location.pathname);
        } catch (e) {}
        if (token) {
          try {
            window.localStorage.setItem("koka:al_oauth_token", token);
            window.sessionStorage.removeItem("koka:al_oauth_error");
          } catch (e) {}
        } else if (err) {
          try {
            window.sessionStorage.setItem("koka:al_oauth_error", err);
          } catch (e) {}
        }
        var msg = token
          ? { type: "ANILIST_OAUTH_TOKEN", accessToken: token, expiresIn: expiresIn }
          : { type: "ANILIST_OAUTH_ERROR", error: err || "No authorization token received" };
        if (window.opener) {
          try {
            window.opener.postMessage(msg, window.location.origin);
          } catch (e) {}
          window.close();
          setTimeout(function () {
            if (!window.closed) window.location.replace("/import");
          }, 400);
        } else {
          window.location.replace("/import");
        }
      })();
    </script>
  </body>
</html>`;
}

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

async function fetchAniListViewer(token: string) {
  const res = await fetch(ANILIST_GRAPHQL_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "user-agent": "Koka/1.0 (+https://koka.pages.dev)",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      query: `query {
        Viewer {
          id
          name
          avatar { medium large }
          options { displayAdultContent }
          mediaListOptions { scoreFormat }
        }
      }`,
    }),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    data?: {
      Viewer?: {
        id: number;
        name: string;
        avatar?: { medium?: string | null; large?: string | null } | null;
        options?: { displayAdultContent?: boolean | null } | null;
        mediaListOptions?: { scoreFormat?: string | null } | null;
      };
    };
  };
  const v = json.data?.Viewer;
  if (!v) return null;
  return {
    id: v.id,
    name: v.name,
    avatar: v.avatar?.large ?? v.avatar?.medium ?? null,
    displayAdultContent: Boolean(v.options?.displayAdultContent),
    scoreFormat: v.mediaListOptions?.scoreFormat ?? "POINT_10_DECIMAL",
  };
}

export async function handleAniListOAuthRequest(
  request: Request,
): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const clientId = (envVar("ANILIST_CLIENT_ID") ?? "").trim();
  const clientSecret = (envVar("ANILIST_CLIENT_SECRET") ?? "").trim();
  const serverConfigured = Boolean(clientId);
  const codeGrantConfigured = Boolean(clientId && clientSecret);
  const secure = isSecureRequest(request);

  if (path === "/api/anilist/status" && request.method === "GET") {
    const cookies = parseCookies(request.headers.get("cookie"));
    const token = await decodeTokenCookie(cookies[TOKEN_COOKIE]);
    const redirectUri = getRedirectUri(request);
    if (!token) {
      return jsonResponse({
        connected: false,
        serverConfigured,
        clientId: clientId || null,
        redirectUri,
        viewer: null,
      });
    }
    const viewer = await fetchAniListViewer(token).catch(() => null);
    if (!viewer) {
      return jsonResponse({
        connected: false,
        serverConfigured,
        clientId: clientId || null,
        redirectUri,
        viewer: null,
      });
    }
    return jsonResponse({
      connected: true,
      serverConfigured,
      clientId: clientId || null,
      redirectUri,
      viewer,
    });
  }

  if (path === "/api/anilist/auth-url" && request.method === "GET") {
    const redirectUri = getRedirectUri(request);
    if (!codeGrantConfigured) {
      return jsonResponse(
        {
          error:
            "Server AniList OAuth credentials are not configured. Set ANILIST_CLIENT_ID and ANILIST_CLIENT_SECRET, or connect with your AniList Client ID.",
          serverConfigured: false,
          redirectUri,
        },
        400,
      );
    }
    const { state, cookieValue } = await createState();
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      state,
    });
    const headers = new Headers({
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    });
    headers.append(
      "set-cookie",
      buildCookie(STATE_COOKIE, cookieValue, {
        maxAge: 600,
        path: "/auth/anilist/callback",
        secure,
      }),
    );
    return new Response(
      JSON.stringify({
        url: `${ANILIST_AUTHORIZE_URL}?${params.toString()}`,
        redirectUri,
      }),
      { status: 200, headers },
    );
  }

  if (
    (path === "/auth/anilist/callback" || path === "/auth/anilist/callback/") &&
    request.method === "GET"
  ) {
    const error =
      url.searchParams.get("error_description") || url.searchParams.get("error");
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");

    if (!code && !error && !state) {
      return new Response(implicitCallbackHtml(), {
        status: 200,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
        },
      });
    }

    const cookies = parseCookies(request.headers.get("cookie"));
    const clearState = buildCookie(STATE_COOKIE, "", {
      maxAge: 0,
      path: "/auth/anilist/callback",
      secure,
    });

    if (error || !code || !(await consumeState(state, cookies[STATE_COOKIE]))) {
      const headers = new Headers({
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      });
      headers.append("set-cookie", clearState);
      return new Response(
        callbackHtml(
          {
            type: "ANILIST_OAUTH_ERROR",
            error: error || "Invalid or expired OAuth state",
          },
          "Authentication failed. You can close this window.",
        ),
        { status: 400, headers },
      );
    }

    try {
      const tokenRes = await fetch(ANILIST_TOKEN_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          "user-agent": "Koka/1.0 (+https://koka.pages.dev)",
        },
        body: JSON.stringify({
          grant_type: "authorization_code",
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: getRedirectUri(request),
          code,
        }),
      });

      const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        error?: string;
        message?: string;
      };

      if (!tokenRes.ok || !tokenJson.access_token) {
        throw new Error(
          tokenJson.message ||
            tokenJson.error ||
            `Token exchange failed (HTTP ${tokenRes.status})`,
        );
      }

      const encoded = await encodeTokenCookie(tokenJson.access_token);
      const headers = new Headers({
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      });
      headers.append("set-cookie", clearState);
      headers.append(
        "set-cookie",
        buildCookie(TOKEN_COOKIE, encoded, {
          maxAge: TOKEN_TTL_SEC,
          path: "/",
          secure,
        }),
      );
      return new Response(
        callbackHtml(
          { type: "ANILIST_OAUTH_SUCCESS" },
          "AniList connected. Closing window...",
        ),
        { status: 200, headers },
      );
    } catch (err) {
      const headers = new Headers({
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      });
      headers.append("set-cookie", clearState);
      return new Response(
        callbackHtml(
          {
            type: "ANILIST_OAUTH_ERROR",
            error:
              err instanceof Error ? err.message : "AniList token exchange failed",
          },
          "Authentication failed. You can close this window.",
        ),
        { status: 500, headers },
      );
    }
  }

  if (path === "/api/anilist/logout" && request.method === "POST") {
    if (!isOriginAllowed(request)) {
      return jsonResponse({ error: "Forbidden origin" }, 403);
    }
    const headers = new Headers({
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    });
    headers.append(
      "set-cookie",
      buildCookie(TOKEN_COOKIE, "", {
        maxAge: 0,
        path: "/",
        secure,
      }),
    );
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }

  if (path === "/api/anilist/graphql" && request.method === "POST") {
    if (!isOriginAllowed(request)) {
      return jsonResponse({ error: "Forbidden origin" }, 403);
    }
    const cookies = parseCookies(request.headers.get("cookie"));
    const token = await decodeTokenCookie(cookies[TOKEN_COOKIE]);
    if (!token) {
      return jsonResponse({ error: "AniList session not connected" }, 401);
    }

    const body = (await request.json().catch(() => null)) as {
      query?: string;
      variables?: Record<string, unknown>;
    } | null;

    if (!body?.query) {
      return jsonResponse({ error: "Missing GraphQL query" }, 400);
    }

    try {
      const upstream = await fetch(ANILIST_GRAPHQL_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          "user-agent": "Koka/1.0 (+https://koka.pages.dev)",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          query: body.query,
          variables: body.variables ?? {},
        }),
      });

      const payload = (await upstream.json().catch(() => ({}))) as {
        data?: unknown;
        errors?: { message: string; status?: number }[];
      };

      const rateLimit = {
        limit: Number(upstream.headers.get("x-ratelimit-limit")) || null,
        remaining:
          upstream.headers.get("x-ratelimit-remaining") !== null
            ? Number(upstream.headers.get("x-ratelimit-remaining"))
            : null,
        resetAt: Number(upstream.headers.get("x-ratelimit-reset")) || null,
        retryAfter: Number(upstream.headers.get("retry-after")) || null,
      };

      return jsonResponse(
        {
          status: upstream.status,
          data: payload.data ?? null,
          errors: payload.errors ?? null,
          rateLimit,
        },
        upstream.status === 429 ? 429 : upstream.ok ? 200 : upstream.status,
      );
    } catch (err) {
      return jsonResponse(
        {
          error:
            err instanceof Error ? err.message : "Failed to reach AniList API",
        },
        500,
      );
    }
  }

  return null;
}
