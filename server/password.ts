// Passwort-Hashing mit scrypt (in Node.js eingebaut, speicherhart gegen GPU-Angriffe)
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const N = 16384 // CPU-/Speicheraufwand
const R = 8
const P = 1
const KEY_LENGTH = 64

export const PASSWORD_MIN = 10
export const PASSWORD_MAX = 200

function derive(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, KEY_LENGTH, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  )
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await derive(password, salt, N, R, P)
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`
}

/** Prüft ein Passwort gegen einen gespeicherten Hash (zeitkonstanter Vergleich). */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, hash] = stored.split('$')
  if (algo !== 'scrypt' || !salt || !hash) return false
  const expected = Buffer.from(hash, 'base64')
  const key = await derive(password, Buffer.from(salt, 'base64'), Number(n), Number(r), Number(p))
  return key.length === expected.length && timingSafeEqual(key, expected)
}

/**
 * Fester Hash, gegen den geprüft wird, wenn es Konto oder Passwort nicht gibt –
 * damit die Antwortzeit nicht verrät, ob eine E-Mail-Adresse existiert.
 */
export const DUMMY_HASH = await hashPassword(randomBytes(16).toString('hex'))

export function passwordProblem(password: unknown): string | null {
  if (typeof password !== 'string') return 'Bitte ein Passwort angeben.'
  if (password.length < PASSWORD_MIN) {
    return `Das Passwort muss mindestens ${PASSWORD_MIN} Zeichen haben.`
  }
  if (password.length > PASSWORD_MAX) {
    return `Das Passwort darf höchstens ${PASSWORD_MAX} Zeichen haben.`
  }
  return null
}
