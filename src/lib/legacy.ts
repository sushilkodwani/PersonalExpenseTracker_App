import { sha256Hex } from './sha256'

// Fingerprints of two values that used to be written in this public repo's source.
// Only one-way hashes are kept here — the values themselves are no longer in the code.

/**
 * TRANSITION ONLY — remove together with its use in auth.ts once the admin email has been
 * saved in the data repo (Settings → Security shows "Admin email saved in your data repo ✓").
 *
 * Until a phone has written `adminEmail` into settings.json, this is the only way to
 * recognise the admin without that field. It keeps every already-signed-in phone working
 * while the move to the data repo happens.
 */
const LEGACY_ADMIN_EMAIL_SHA256 = 'eb5ad8e6175ed2b4c32eb3cab7daea370f5d1e788b7c0a9635a4c4a2cfa49bcc'

export function isLegacyAdminEmail(normalizedEmail: string): boolean {
  return sha256Hex(normalizedEmail) === LEGACY_ADMIN_EMAIL_SHA256
}

/**
 * KEEP — the old built-in month-lock password was published in this repo's history, so it
 * is treated as compromised for good: the admin is told to replace it, and it can't be
 * chosen again.
 */
const LEAKED_LOCK_PASSWORD_SHA256 = '4e089ce6e047a0f614fe39becebb9445e58e5444936dddd4115c820ce7143a50'

export function isLeakedLockPassword(password: string): boolean {
  return sha256Hex(password.trim()) === LEAKED_LOCK_PASSWORD_SHA256
}
