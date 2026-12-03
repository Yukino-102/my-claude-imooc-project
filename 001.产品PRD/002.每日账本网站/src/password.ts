export interface PasswordHash {
  hash: string
  salt: string
  iterations: number
}

export const PASSWORD_ITERATIONS = 100_000
const FALLBACK_ITERATIONS = 20_000
const KEY_LENGTH = 32
const encoder = new TextEncoder()

function hasWebCrypto(): boolean {
  return (
    typeof crypto !== 'undefined' &&
    Boolean(crypto.subtle) &&
    typeof crypto.subtle.importKey === 'function'
  )
}

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes)
    return bytes
  }
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Math.floor(Math.random() * 256)
  }
  return bytes
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index])
  }
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

async function deriveWithWebCrypto(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    key,
    KEY_LENGTH * 8,
  )
  return new Uint8Array(bits)
}

function safeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let index = 0; index < a.length; index += 1) {
    diff |= a[index] ^ b[index]
  }
  return diff === 0
}

export async function hashPassword(
  password: string,
  saltBase64?: string,
  iterations?: number,
): Promise<PasswordHash> {
  const useWebCrypto = hasWebCrypto()
  const rounds = iterations ?? (useWebCrypto ? PASSWORD_ITERATIONS : FALLBACK_ITERATIONS)
  const salt = saltBase64 ? base64ToBytes(saltBase64) : randomBytes(16)
  const derived = useWebCrypto
    ? await deriveWithWebCrypto(password, salt, rounds)
    : pbkdf2(encoder.encode(password), salt, rounds, KEY_LENGTH)
  return {
    hash: bytesToBase64(derived),
    salt: bytesToBase64(salt),
    iterations: rounds,
  }
}

export async function verifyPassword(
  password: string,
  stored: Pick<PasswordHash, 'hash' | 'salt' | 'iterations'>,
): Promise<boolean> {
  const salt = base64ToBytes(stored.salt)
  const expected = base64ToBytes(stored.hash)
  const derived = hasWebCrypto()
    ? await deriveWithWebCrypto(password, salt, stored.iterations)
    : pbkdf2(encoder.encode(password), salt, stored.iterations, KEY_LENGTH)
  return safeEqual(derived, expected)
}

/* ---------- 无 Web Crypto 时的 PBKDF2-SHA256 实现 ---------- */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
  0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
  0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
  0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
  0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits))
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((length, array) => length + array.length, 0)
  const result = new Uint8Array(total)
  let offset = 0
  for (const array of arrays) {
    result.set(array, offset)
    offset += array.length
  }
  return result
}

function sha256(data: Uint8Array): Uint8Array {
  const length = data.length
  const bitLength = length * 8
  const totalLength = ((length + 9 + 63) >>> 6) << 6
  const bytes = new Uint8Array(totalLength)
  bytes.set(data)
  bytes[length] = 0x80

  const view = new DataView(bytes.buffer)
  view.setUint32(totalLength - 8, Math.floor(bitLength / 0x100000000))
  view.setUint32(totalLength - 4, bitLength >>> 0)

  const state = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ])
  const words = new Uint32Array(64)

  for (let offset = 0; offset < totalLength; offset += 64) {
    for (let index = 0; index < 16; index += 1) {
      words[index] = view.getUint32(offset + index * 4)
    }
    for (let index = 16; index < 64; index += 1) {
      const a = words[index - 15]
      const b = words[index - 2]
      const s0 = rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)
      const s1 = rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10)
      words[index] = (words[index - 16] + s0 + words[index - 7] + s1) >>> 0
    }

    let a = state[0]
    let b = state[1]
    let c = state[2]
    let d = state[3]
    let e = state[4]
    let f = state[5]
    let g = state[6]
    let h = state[7]

    for (let index = 0; index < 64; index += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const temp1 = (h + s1 + ch + SHA256_K[index] + words[index]) >>> 0
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (s0 + maj) >>> 0

      h = g
      g = f
      f = e
      e = (d + temp1) >>> 0
      d = c
      c = b
      b = a
      a = (temp1 + temp2) >>> 0
    }

    state[0] = (state[0] + a) >>> 0
    state[1] = (state[1] + b) >>> 0
    state[2] = (state[2] + c) >>> 0
    state[3] = (state[3] + d) >>> 0
    state[4] = (state[4] + e) >>> 0
    state[5] = (state[5] + f) >>> 0
    state[6] = (state[6] + g) >>> 0
    state[7] = (state[7] + h) >>> 0
  }

  const out = new Uint8Array(32)
  const outView = new DataView(out.buffer)
  for (let index = 0; index < 8; index += 1) {
    outView.setUint32(index * 4, state[index])
  }
  return out
}

function hmacSha256(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockSize = 64
  const normalized = key.length > blockSize ? sha256(key) : key
  const padded = new Uint8Array(blockSize)
  padded.set(normalized)

  const inner = new Uint8Array(blockSize)
  const outer = new Uint8Array(blockSize)
  for (let index = 0; index < blockSize; index += 1) {
    inner[index] = padded[index] ^ 0x36
    outer[index] = padded[index] ^ 0x5c
  }

  return sha256(concatBytes(outer, sha256(concatBytes(inner, message))))
}

function pbkdf2(
  password: Uint8Array,
  salt: Uint8Array,
  iterations: number,
  length: number,
): Uint8Array {
  const blockLength = 32
  const blocks = Math.ceil(length / blockLength)
  const derived = new Uint8Array(blocks * blockLength)

  for (let block = 1; block <= blocks; block += 1) {
    const blockIndex = new Uint8Array([
      (block >>> 24) & 0xff,
      (block >>> 16) & 0xff,
      (block >>> 8) & 0xff,
      block & 0xff,
    ])
    let u = hmacSha256(password, concatBytes(salt, blockIndex))
    const t = u.slice()
    for (let round = 1; round < iterations; round += 1) {
      u = hmacSha256(password, u)
      for (let index = 0; index < blockLength; index += 1) {
        t[index] ^= u[index]
      }
    }
    derived.set(t, (block - 1) * blockLength)
  }

  return derived.slice(0, length)
}
