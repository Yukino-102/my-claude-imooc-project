/**
 * 登录失败冷却（内存实现，与 PRD 一致）：
 * - 连续失败 5 次：冷却 60 秒
 * - 连续失败 10 次：冷却 5 分钟
 *
 * 单进程内存版适合本地/单机开发。部署多实例时应换成 Redis。
 */
const attempts = new Map();

const WINDOW_MS = 15 * 60 * 1000;
const FIRST_BLOCK_AT = 5;
const SECOND_BLOCK_AT = 10;
const FIRST_BLOCK_MS = 60 * 1000;
const SECOND_BLOCK_MS = 5 * 60 * 1000;

function now() {
  return Date.now();
}

function cleanup(key, record) {
  if (record && now() - record.firstAt > WINDOW_MS && record.blockedUntil <= now()) {
    attempts.delete(key);
  }
}

/**
 * 返回剩余冷却秒数；0 表示未被冷却。
 */
export function blockedSeconds(key) {
  const record = attempts.get(key);
  if (!record) return 0;
  cleanup(key, record);
  const remain = record.blockedUntil - now();
  return remain > 0 ? Math.ceil(remain / 1000) : 0;
}

/**
 * 记录一次失败；返回本次失败后的冷却秒数（0 表示还不冷却）。
 */
export function recordFailure(key) {
  const current = attempts.get(key) || { count: 0, firstAt: now(), blockedUntil: 0 };
  if (now() - current.firstAt > WINDOW_MS) {
    current.count = 0;
    current.firstAt = now();
    current.blockedUntil = 0;
  }
  current.count += 1;

  if (current.count >= SECOND_BLOCK_AT) {
    current.blockedUntil = now() + SECOND_BLOCK_MS;
  } else if (current.count >= FIRST_BLOCK_AT) {
    current.blockedUntil = now() + FIRST_BLOCK_MS;
  }

  attempts.set(key, current);
  const remain = current.blockedUntil - now();
  return remain > 0 ? Math.ceil(remain / 1000) : 0;
}

export function clearFailures(key) {
  attempts.delete(key);
}
