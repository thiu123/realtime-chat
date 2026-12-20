/**
 * Các hằng số dùng chung cho phần xác thực.
 * Gom về một chỗ để nơi KÝ token (AuthModule) và nơi KIỂM TRA token (JwtStrategy)
 * không bao giờ dùng nhầm hai khoá bí mật khác nhau.
 */

/** Tên biến trong file .env chứa khoá bí mật để ký JWT. */
export const JWT_SECRET_ENV_KEY = 'JWT_ACCESS_KEY';

/** Khoá dự phòng khi quên khai báo .env - chỉ dùng lúc học, đừng deploy kiểu này. */
export const JWT_FALLBACK_SECRET = 'dev-secret-hay-doi-truoc-khi-deploy';

/**
 * Access token sống ngắn (15 phút): lỡ bị lộ thì kẻ xấu dùng được rất ít thời gian.
 * Hết hạn thì client đổi bằng refresh token (xem AuthService.refresh).
 */
export const JWT_EXPIRES_IN = '15m';

/** Refresh token sống 30 ngày, và được xoay vòng: mỗi lần dùng là đổi sang token mới. */
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Refresh token đã dùng rồi mà bị đưa lại: nếu ngay sau khi nó vừa bị thu hồi (trong
 * khoảng này) thì coi là hai tab cùng đổi một lúc, chỉ từ chối. Quá khoảng này thì nghi
 * token bị đánh cắp và thu hồi toàn bộ phiên của người đó.
 */
export const REFRESH_REUSE_GRACE_MS = 10_000;

/** Chống dò mật khẩu: mỗi IP chỉ được gọi signup/login tối đa 10 lần trong 1 phút. */
export const AUTH_THROTTLE_TTL_MS = 60_000;
export const AUTH_THROTTLE_LIMIT = 10;
