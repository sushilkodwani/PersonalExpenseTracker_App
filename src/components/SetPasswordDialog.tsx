import { useState } from 'react'
import { isLeakedLockPassword } from '../lib/legacy'

/**
 * Creates the month-lock password. There is no built-in default, so the admin chooses one
 * the first time it's needed. It's typed twice — a typo here would make a locked month
 * impossible to unlock.
 */
export function SetPasswordDialog({
  title = 'Set a month-lock password',
  confirmLabel = 'Save',
  onSave,
  onCancel,
}: {
  title?: string
  confirmLabel?: string
  onSave: (password: string) => void
  onCancel: () => void
}) {
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)

  function submit() {
    const pw = next.trim()
    if (pw.length < 4) {
      setError('Use at least 4 characters.')
      return
    }
    if (isLeakedLockPassword(pw)) {
      setError('That password was published in the app’s old public code. Choose a different one.')
      return
    }
    if (pw !== confirm.trim()) {
      setError('The two passwords don’t match.')
      return
    }
    onSave(pw)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/40 sm:items-center sm:justify-center" onClick={onCancel}>
      <div
        className="w-full rounded-t-2xl bg-white p-4 pb-6 dark:bg-slate-900 sm:max-w-sm sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-1 text-lg font-semibold">{title}</h3>
        <p className="mb-3 text-sm muted">Asked for whenever a locked month is unlocked. It’s saved in your data repo.</p>
        <div className="flex flex-col gap-3">
          <label className="text-sm font-medium">
            New password
            <input
              className="input mt-1"
              type="password"
              autoComplete="new-password"
              value={next}
              autoFocus
              onChange={(e) => setNext(e.target.value)}
            />
          </label>
          <label className="text-sm font-medium">
            Confirm password
            <input
              className="input mt-1"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
            />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="mt-1 flex gap-2">
            <button className="btn-primary flex-1" disabled={!next || !confirm} onClick={submit}>
              {confirmLabel}
            </button>
            <button className="btn-secondary flex-1" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
