import { useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { useApp } from '../store/AppContext'

/**
 * Shown when the app can't open the saved GitHub connection at startup — usually no
 * internet, or GitHub having a bad moment. The saved connection (repo, token, email) is
 * kept, so the way out is simply to try again; the app also retries by itself when the
 * phone comes back online. Starting over is the user's own explicit choice.
 */
export function LoadErrorScreen() {
  const { loadError, retryLoad, disconnect } = useApp()
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 p-6">
      <div className="text-center">
        <div className="text-4xl">📡</div>
        <h1 className="mt-2 text-xl font-bold">Can’t open your data</h1>
        <p className="mt-2 text-sm muted">{loadError}</p>
        <p className="mt-2 text-sm muted">
          Your saved connection is kept and nothing is lost. The app tries again by itself when you’re back online.
        </p>
      </div>

      <div className="card flex flex-col gap-3 p-4">
        <button className="btn-primary" onClick={() => void retryLoad()}>
          Try again
        </button>
        <button className="text-sm text-red-500" onClick={() => setConfirmDisconnect(true)}>
          Disconnect storage instead
        </button>
      </div>

      {confirmDisconnect && (
        <ConfirmDialog
          message="Disconnect storage? Your data stays in the repo, but the app will return to setup and you'll enter the details again."
          confirmLabel="Disconnect"
          danger
          onConfirm={disconnect}
          onCancel={() => setConfirmDisconnect(false)}
        />
      )}
    </div>
  )
}
