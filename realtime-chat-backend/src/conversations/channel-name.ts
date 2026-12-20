export const GENERAL_CHANNEL_NAME = 'general';

const CHANNEL_NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N}_-]{0,79}$/u;

export function normalizeChannelName(raw: string) {
  return raw.trim().replace(/^#+/, '').replace(/\s+/g, '-').toLowerCase();
}

export function isValidChannelName(name: string) {
  return CHANNEL_NAME_PATTERN.test(name);
}
