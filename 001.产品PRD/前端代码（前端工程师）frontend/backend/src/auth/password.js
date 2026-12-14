import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { config } from '../config.js';

const pbkdf2Async = promisify(crypto.pbkdf2);

export const PASSWORD_ALGO = 'pbkdf2-sha256';
export const SALT_BYTES = 16;
export const KEY_BYTES = 32;

/** 生成 16 字节随机盐（Base64）。 */
export function generateSalt() {
  return crypto.randomBytes(SALT_BYTES).toString('base64');
}

/**
 * PBKDF2-SHA256 派生密码哈希。
 * 只存算法、迭代次数、盐和派生结果，不存明文。
 */
export async function hashPassword(
  password,
  salt = generateSalt(),
  iterations = config.session.pbkdf2Iterations,
) {
  if (iterations < 100000) {
    throw new Error('PBKDF2 迭代次数不得低于 100000');
  }
  const derived = await pbkdf2Async(password, salt, iterations, KEY_BYTES, 'sha256');
  return {
    hash: derived.toString('base64'),
    salt,
    algo: PASSWORD_ALGO,
    iterations,
  };
}

/**
 * 校验密码。使用 timingSafeEqual，避免逐字节比较泄露信息。
 */
export async function verifyPassword(password, user) {
  if (!user?.password_hash || !user?.password_salt) return false;
  if ((user.password_algo || PASSWORD_ALGO) !== PASSWORD_ALGO) return false;

  const iterations = Number(user.password_iterations) || 100000;
  const derived = await pbkdf2Async(
    password,
    user.password_salt,
    iterations,
    KEY_BYTES,
    'sha256',
  );
  const expected = Buffer.from(user.password_hash, 'base64');
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}

/**
 * 登录成功后判断是否需要透明升级哈希。
 */
export function needsRehash(user) {
  if ((user.password_algo || PASSWORD_ALGO) !== PASSWORD_ALGO) return true;
  return Number(user.password_iterations || 0) < config.session.pbkdf2Iterations;
}
