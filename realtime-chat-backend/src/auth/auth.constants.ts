export const JWT_SECRET_ENV_KEY = 'JWT_ACCESS_KEY';

// Chỉ dùng khi quên khai báo .env, đừng deploy kiểu này.
export const JWT_FALLBACK_SECRET = 'dev-secret-hay-doi-truoc-khi-deploy';

export const JWT_EXPIRES_IN = '15m';

export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// Token đã thu hồi bị đưa lại trong khoảng này = hai tab đổi cùng lúc; quá khoảng này coi là bị đánh cắp.
export const REFRESH_REUSE_GRACE_MS = 10_000;

export const AUTH_THROTTLE_TTL_MS = 60_000;
export const AUTH_THROTTLE_LIMIT = 10;
