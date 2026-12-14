/**
 * Meta API host + version configuration — single source of truth.
 *
 * Facebook Graph (Facebook Login, Pages, Instagram via Facebook Login) and
 * Instagram Graph (Instagram API with Instagram Login) share the Graph API
 * version. Threads has its own versioning and host.
 *
 * Changing META_GRAPH_API_VERSION affects every Facebook/Instagram call.
 * Never hardcode a version elsewhere — import from this file.
 *
 * Faz 00.1 (14 Dec 2026): v21.0 → v25.0. Per the Graph API changelog
 * (versions table, read 2026-12-14): v21.0 expires 2027-01-21; v25.0 released
 * 2026-02-18, available until 2028-07-29. Changelogs v22.0–v25.0 (and the
 * "all versions" items of v26/v27, Instagram Platform and Messenger changelogs)
 * list no breaking change for the endpoints this codebase calls. See
 * docs/social-studio/reports/PHASE-00.1.md.
 */
export const META_GRAPH_API_VERSION = 'v25.0'

/** graph.facebook.com — Facebook Login, Pages API, Instagram API with Facebook Login. */
export const FACEBOOK_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_API_VERSION}`

/** facebook.com OAuth dialog (Facebook Login). */
export const FACEBOOK_OAUTH_DIALOG_BASE = `https://www.facebook.com/${META_GRAPH_API_VERSION}/dialog/oauth`

/** graph.instagram.com — Instagram API with Instagram Login only. */
export const INSTAGRAM_LOGIN_GRAPH_BASE = `https://graph.instagram.com/${META_GRAPH_API_VERSION}`

/** Threads API — separate version line. */
export const THREADS_API_VERSION = 'v1.0'
export const THREADS_GRAPH_BASE = `https://graph.threads.net/${THREADS_API_VERSION}`

// ── OAuth endpoints (connection flows) — per current Meta docs ──────────────
/** Instagram API with Instagram Login (Instagram App ID, not the Meta App ID). */
export const INSTAGRAM_OAUTH_AUTHORIZE_URL = 'https://www.instagram.com/oauth/authorize'
export const INSTAGRAM_OAUTH_TOKEN_URL = 'https://api.instagram.com/oauth/access_token'
/** Long-lived exchange is unversioned on graph.instagram.com. */
export const INSTAGRAM_LONG_LIVED_TOKEN_URL = 'https://graph.instagram.com/access_token'

/** Threads (Threads App ID). Docs: authorize on threads.com, code exchange on graph.threads.com,
 *  long-lived exchange on graph.threads.net. */
export const THREADS_OAUTH_AUTHORIZE_URL = 'https://threads.com/oauth/authorize'
export const THREADS_OAUTH_TOKEN_URL = 'https://graph.threads.com/oauth/access_token'
export const THREADS_LONG_LIVED_TOKEN_URL = 'https://graph.threads.net/access_token'

/** Long-lived token refresh (official; token ≥ 24 h old and unexpired → valid 60 days from refresh). */
export const INSTAGRAM_REFRESH_TOKEN_URL = 'https://graph.instagram.com/refresh_access_token'
export const THREADS_REFRESH_TOKEN_URL = 'https://graph.threads.net/refresh_access_token'

// ── Google / YouTube (Data API v3) ────────────────────────────────────────────
/** YouTube Data API v3 (REST). */
export const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3'
/** Resumable media upload endpoint for videos.insert. */
export const YOUTUBE_UPLOAD_URL = 'https://www.googleapis.com/upload/youtube/v3/videos'
export const GOOGLE_OAUTH_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
export const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token'
export const GOOGLE_OAUTH_REVOKE_URL = 'https://oauth2.googleapis.com/revoke'

/** TikTok Login Kit (web) + Content Posting API (open.tiktokapis.com v2). */
export const TIKTOK_OAUTH_AUTHORIZE_URL = 'https://www.tiktok.com/v2/auth/authorize/'
export const TIKTOK_API_BASE = 'https://open.tiktokapis.com/v2'
export const TIKTOK_OAUTH_TOKEN_URL = `${TIKTOK_API_BASE}/oauth/token/`
export const TIKTOK_OAUTH_REVOKE_URL = `${TIKTOK_API_BASE}/oauth/revoke/`
