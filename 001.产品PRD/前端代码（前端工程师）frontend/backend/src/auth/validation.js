const USERNAME_RE = /^[A-Za-z][A-Za-z0-9_]{3,19}$/;

export function normalizeUsername(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** 返回错误文案；null 表示通过。 */
export function validateUsername(username) {
  if (!username) return '请输入用户名';
  if (!USERNAME_RE.test(username)) {
    return '用户名需为 4–20 位，以字母开头，可包含字母、数字和下划线';
  }
  return null;
}

/** 返回错误文案；null 表示通过。 */
export function validatePassword(password, username = '') {
  if (typeof password !== 'string' || !password) return '请输入密码';
  if (password.length < 8 || password.length > 20) {
    return '密码需为 8–20 位，且同时包含字母和数字';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return '密码需为 8–20 位，且同时包含字母和数字';
  }
  if (/\s/.test(password)) return '密码不能包含空格';
  if (username && password.toLowerCase() === username.toLowerCase()) {
    return '密码不能与用户名相同';
  }
  return null;
}
