/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { describeGitHubError, GitHubApiError, verifyRepoAccess, type CommitInfo } from '../lib/github'
import type { ExpenseItem, Ledger, Month, Person, Settings } from '../types'
import { PEOPLE } from '../types'
import { type AccessRole, clearSavedEmail, getSavedEmail, resolveRole } from '../lib/auth'
import { carryItems } from '../lib/compute'
import { defaultSettings, normalizeSettings } from '../lib/defaults'
import { emptyLedger } from '../lib/ledger'
import { uuid } from '../lib/uuid'
import {
  ConflictError,
  createStore,
  loadStoreConfig,
  saveStoreConfig,
  clearStoreConfig,
  type DataStore,
  type StoreConfig,
} from '../lib/store'

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

export interface Conflict {
  kind: 'month'
  monthId: string
  remote: Month
  local: Month
}

interface AppState {
  ready: boolean
  storeKind: 'local' | 'github' | null
  settings: Settings | null
  ledger: Ledger | null
  monthIds: string[]
  months: Record<string, Month>
  saveState: SaveState
  error: string | null
  conflict: Conflict | null
  supportsHistory: boolean
  /** Access role for the email saved on this device, re-resolved from settings on every load. */
  role: AccessRole | null
  currentUserEmail: string | null
  /** True for 'admin' and 'edit' roles — local-only storage is always 'admin' (single device). */
  canEdit: boolean
  isAdmin: boolean
  configure: (cfg: StoreConfig) => Promise<void>
  disconnect: () => void
  updateSettings: (next: Settings) => void
  updateLedger: (next: Ledger) => void
  loadMonth: (monthId: string) => Promise<Month | null>
  loadAllMonths: () => Promise<void>
  createMonth: (monthId: string, salaries: Record<Person, number>) => Promise<Month>
  updateMonth: (next: Month) => void
  deleteMonth: (monthId: string) => Promise<void>
  resolveConflict: (choice: 'mine' | 'remote') => Promise<void>
  monthHistory: (monthId: string) => Promise<CommitInfo[]>
  monthAtCommit: (monthId: string, sha: string) => Promise<Month | null>
  restoreMonth: (month: Month) => Promise<void>
  importBackup: (settings: Settings, months: Record<string, Month>) => Promise<void>
  /** Sends any debounced saves immediately and waits for all saves; false if any failed. */
  flushSaves: () => Promise<boolean>
  /** GitHub rejected the token (401) — expired or replaced. */
  tokenExpired: boolean
  /** Why the saved connection couldn't be opened at startup (e.g. no internet); the connection is kept. */
  loadError: string | null
  /** Try the saved connection again. */
  retryLoad: () => Promise<void>
  /** Verify and store a new GitHub token for this device, then resume / retry saves. */
  replaceToken: (token: string) => Promise<void>
  clearError: () => void
}

const Ctx = createContext<AppState | null>(null)

export function useApp(): AppState {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useApp outside provider')
  return ctx
}

const SAVE_DEBOUNCE_MS = 1200

export function AppProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<DataStore | null>(null)
  const [ready, setReady] = useState(false)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [ledger, setLedger] = useState<Ledger | null>(null)
  const [monthIds, setMonthIds] = useState<string[]>([])
  const [months, setMonths] = useState<Record<string, Month>>({})
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [error, setError] = useState<string | null>(null)
  const [conflict, setConflict] = useState<Conflict | null>(null)
  const [tokenExpired, setTokenExpired] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  // Kept in a ref so persist() always writes the newest version of a month,
  // even when several edits land inside one debounce window.
  const pendingMonths = useRef<Record<string, Month>>({})

  // Local-only storage is single-device by definition, so there's no one else
  // to restrict — only GitHub-synced storage re-checks the saved email's role
  // against the freshly-loaded settings, every time the app starts.
  const currentUserEmail = store?.kind === 'github' ? getSavedEmail() : null
  const role: AccessRole | null = !store ? null : store.kind === 'local' ? 'admin' : resolveRole(currentUserEmail ?? '', settings)
  const canEdit = role === 'admin' || role === 'edit'
  const isAdmin = role === 'admin'

  /**
   * `claimAdminEmail` is passed only by first-time setup. If the repo has no settings yet,
   * that person becomes the admin — nothing in the app's code names an admin. Restoring a
   * saved connection at startup never claims anything.
   */
  const initFromStore = useCallback(async (s: DataStore, claimAdminEmail?: string | null) => {
    const loaded = await s.loadSettings()
    let effective: Settings
    if (loaded) {
      effective = normalizeSettings(loaded)
      // Persist newly-introduced fields (e.g. the month-lock password moving out
      // of the code) so the store becomes the single source of truth.
      if (JSON.stringify(effective) !== JSON.stringify(loaded)) {
        await s.saveSettings(effective, true)
      }
    } else {
      effective = { ...defaultSettings(), ...(claimAdminEmail ? { adminEmail: claimAdminEmail.trim().toLowerCase() } : {}) }
      await s.saveSettings(effective)
    }
    const loadedLedger = await s.loadLedger()
    const effectiveLedger = loadedLedger ?? emptyLedger()
    if (!loadedLedger) await s.saveLedger(effectiveLedger)

    const ids = await s.listMonths()
    setSettings(effective)
    setLedger(effectiveLedger)
    setMonthIds(ids)
    setMonths({})
    setStore(s)
  }, [])

  /**
   * Connect with the saved details. Nothing that goes wrong here deletes them: no
   * connection, a GitHub outage or the hourly limit are all temporary, and a rejected
   * token is fixed by entering a new one. Leaving for the connect screen is always the
   * user's own choice (Disconnect storage).
   */
  const loadSaved = useCallback(async () => {
    const cfg = loadStoreConfig()
    if (!cfg) {
      setReady(true)
      return
    }
    setLoadError(null)
    try {
      await initFromStore(createStore(cfg))
    } catch (e) {
      if (e instanceof GitHubApiError && e.status === 401) setTokenExpired(true)
      else setLoadError(describeGitHubError(e))
    } finally {
      setReady(true)
    }
  }, [initFromStore])

  // Restore the saved connection on first mount.
  useEffect(() => {
    void loadSaved()
  }, [loadSaved])

  const retryLoad = useCallback(async () => {
    setReady(false) // shows "Loading…" so the tap visibly does something
    await loadSaved()
  }, [loadSaved])

  // Try again by itself the moment the phone is back online.
  useEffect(() => {
    if (!loadError) return
    const onOnline = () => void retryLoad()
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [loadError, retryLoad])

  const configure = useCallback(
    async (cfg: StoreConfig) => {
      // SetupScreen saves the email just before calling this, so it's the one to claim with.
      await initFromStore(createStore(cfg), cfg.kind === 'github' ? getSavedEmail() : null)
      saveStoreConfig(cfg)
    },
    [initFromStore],
  )

  const disconnect = useCallback(() => {
    clearStoreConfig()
    clearSavedEmail()
    // Leave any "couldn't connect" / "new token needed" screen behind with the connection.
    setLoadError(null)
    setTokenExpired(false)
    setStore(null)
    setSettings(null)
    setLedger(null)
    setMonthIds([])
    setMonths({})
  }, [])

  // Debounced saves waiting to run, and saves currently in flight — tracked so
  // flushSaves() can push everything out before the page reloads.
  const queuedSaves = useRef<Record<string, () => Promise<void>>>({})
  const inFlight = useRef(new Set<Promise<boolean>>())

  /** Runs the queued save for `key` now. Resolves false if it failed. */
  const runSave = useCallback((key: string): Promise<boolean> => {
    clearTimeout(saveTimers.current[key])
    const fn = queuedSaves.current[key]
    delete queuedSaves.current[key]
    if (!fn) return Promise.resolve(true)

    const run = (async () => {
      setSaveState('saving')
      try {
        await fn()
        setSaveState('saved')
        setTimeout(() => setSaveState((s) => (s === 'saved' ? 'idle' : s)), 1500)
        return true
      } catch (e) {
        if (e instanceof ConflictError) {
          const monthId = key.startsWith('month.') ? key.slice('month.'.length) : ''
          const local = pendingMonths.current[monthId]
          if (monthId && local) {
            setConflict({ kind: 'month', monthId, remote: e.remote as Month, local })
            setSaveState('idle')
            return false
          }
        }
        if (e instanceof GitHubApiError && e.status === 401) {
          // Keep the edit queued (no timer) so it's sent once a new token is in.
          queuedSaves.current[key] ??= fn
          setTokenExpired(true)
          setSaveState('error')
          setError('Save failed — the access token expired or was changed. Enter the new token to sync your changes.')
          return false
        }
        setSaveState('error')
        setError(`Save failed: ${(e as Error).message}`)
        return false
      }
    })()
    inFlight.current.add(run)
    void run.finally(() => inFlight.current.delete(run))
    return run
  }, [])

  const persist = useCallback(
    (key: string, fn: () => Promise<void>) => {
      clearTimeout(saveTimers.current[key])
      queuedSaves.current[key] = fn
      saveTimers.current[key] = setTimeout(() => void runSave(key), SAVE_DEBOUNCE_MS)
    },
    [runSave],
  )

  const flushSaves = useCallback(async (): Promise<boolean> => {
    const queued = Object.keys(queuedSaves.current).map(runSave)
    const results = await Promise.all([...queued, ...inFlight.current])
    return results.every(Boolean)
  }, [runSave])

  const replaceToken = useCallback(
    async (token: string) => {
      const cfg = loadStoreConfig()
      if (cfg?.kind !== 'github') throw new Error('Only GitHub storage uses an access token.')
      const next = { ...cfg, token: token.trim() }
      await verifyRepoAccess(next) // throws a readable error for a bad token / repo
      saveStoreConfig(next)
      setTokenExpired(false)
      setError(null)
      if (store?.setToken) {
        // Mid-session: keep everything in memory and send edits that failed.
        store.setToken(next.token)
        await flushSaves()
      } else {
        // Startup failed with the old token: load everything with the new one.
        await initFromStore(createStore(next))
      }
    },
    [store, flushSaves, initFromStore],
  )

  const updateSettings = useCallback(
    (next: Settings) => {
      if (!canEdit) return
      setSettings(next)
      if (store) persist('settings', () => store.saveSettings(next, true))
    },
    [store, persist, canEdit],
  )

  const updateLedger = useCallback(
    (next: Ledger) => {
      if (!canEdit) return
      setLedger(next)
      if (store) persist('ledger', () => store.saveLedger(next, true))
    },
    [store, persist, canEdit],
  )

  const loadMonth = useCallback(
    async (monthId: string): Promise<Month | null> => {
      if (months[monthId]) return months[monthId]
      if (!store) return null
      const m = await store.loadMonth(monthId)
      if (m) setMonths((prev) => (prev[monthId] ? prev : { ...prev, [monthId]: m }))
      return m
    },
    [store, months],
  )

  const loadAllMonths = useCallback(async () => {
    if (!store) return
    const missing = monthIds.filter((id) => !months[id])
    if (missing.length === 0) return
    const loaded = await Promise.all(missing.map(async (id) => [id, await store.loadMonth(id)] as const))
    setMonths((prev) => {
      const next = { ...prev }
      for (const [id, m] of loaded) if (m && !next[id]) next[id] = m
      return next
    })
  }, [store, monthIds, months])

  const createMonth = useCallback(
    async (monthId: string, salaries: Record<Person, number>): Promise<Month> => {
      if (!store || !settings) throw new Error('Not configured')
      if (!canEdit) throw new Error('View-only access — you cannot create months.')

      const templateSections = (p: Person) =>
        settings.sections
          .filter((s) => s.defaultInTemplate && (s.owner === p || s.owner === 'shared'))
          .map((s) => ({ sectionId: s.id, items: [] as ExpenseItem[] }))

      const month: Month = {
        id: monthId,
        people: {
          sush: { salary: salaries.sush, sections: templateSections('sush') },
          khush: { salary: salaries.khush, sections: templateSections('khush') },
        },
      }

      const sectionFor = (person: Person, sectionId: string) => {
        let target = month.people[person].sections.find((s) => s.sectionId === sectionId)
        if (!target) {
          target = { sectionId, items: [] }
          month.people[person].sections.push(target)
        }
        return target
      }

      // Fixed monthly expenses (rent, EMIs, maid) come in pre-filled and unpaid.
      for (const rec of settings.recurring ?? []) {
        if (!rec.active) continue
        sectionFor(rec.person, rec.sectionId).items.push({
          id: uuid(),
          name: rec.name,
          amount: rec.amount,
          categoryId: rec.categoryId,
          paid: false,
          isTransfer: false,
          carryToNextMonth: false,
        })
      }

      // Carry forward unpaid flagged items from the latest month before this one.
      const prevId = [...monthIds].sort().reverse().find((id) => id < monthId)
      if (prevId) {
        const prev = months[prevId] ?? (await store.loadMonth(prevId))
        if (prev) {
          for (const p of PEOPLE) {
            for (const { sectionId, item } of carryItems(prev.people[p])) {
              sectionFor(p, sectionId).items.push({
                ...item,
                id: uuid(),
                paid: false,
                carryToNextMonth: false,
              })
            }
          }
        }
      }

      await store.saveMonth(month)
      setMonths((prev) => ({ ...prev, [monthId]: month }))
      setMonthIds((prev) => (prev.includes(monthId) ? prev : [...prev, monthId].sort()))
      return month
    },
    [store, settings, monthIds, months, canEdit],
  )

  const updateMonth = useCallback(
    (next: Month) => {
      if (!canEdit) return
      setMonths((prev) => ({ ...prev, [next.id]: next }))
      pendingMonths.current[next.id] = next
      if (store) persist(`month.${next.id}`, () => store.saveMonth(pendingMonths.current[next.id] ?? next))
    },
    [store, persist, canEdit],
  )

  const deleteMonth = useCallback(
    async (monthId: string) => {
      if (!store || !canEdit) return
      // Cancel any in-flight debounced save so it can't recreate the file.
      clearTimeout(saveTimers.current[`month.${monthId}`])
      delete queuedSaves.current[`month.${monthId}`]
      delete pendingMonths.current[monthId]

      await store.deleteMonth(monthId)
      setMonths((prev) => {
        const next = { ...prev }
        delete next[monthId]
        return next
      })
      setMonthIds((prev) => prev.filter((id) => id !== monthId))
    },
    [store, canEdit],
  )

  const resolveConflict = useCallback(
    async (choice: 'mine' | 'remote') => {
      if (!store || !conflict || !canEdit) return
      if (choice === 'remote') {
        setMonths((prev) => ({ ...prev, [conflict.monthId]: conflict.remote }))
        pendingMonths.current[conflict.monthId] = conflict.remote
      } else {
        await store.saveMonth(conflict.local, true)
      }
      setConflict(null)
    },
    [store, conflict, canEdit],
  )

  const monthHistory = useCallback(
    async (monthId: string) => (store ? store.monthHistory(monthId) : []),
    [store],
  )

  const monthAtCommit = useCallback(
    async (monthId: string, sha: string) => (store ? store.monthAtCommit(monthId, sha) : null),
    [store],
  )

  const restoreMonth = useCallback(
    async (month: Month) => {
      if (!store || !canEdit) return
      await store.saveMonth(month, true)
      setMonths((prev) => ({ ...prev, [month.id]: month }))
      pendingMonths.current[month.id] = month
    },
    [store, canEdit],
  )

  const importBackup = useCallback(
    async (nextSettings: Settings, nextMonths: Record<string, Month>) => {
      if (!store || !isAdmin) return
      // A restore must never change who the admin is, nor quietly bring back an old
      // month-lock password from an out-of-date backup.
      const normalized = normalizeSettings({
        ...nextSettings,
        adminEmail: settings?.adminEmail ?? nextSettings.adminEmail,
        monthLockPassword: settings?.monthLockPassword ?? nextSettings.monthLockPassword,
      })
      await store.saveSettings(normalized, true)
      for (const month of Object.values(nextMonths)) {
        await store.saveMonth(month, true)
      }
      setSettings(normalized)
      setMonths(nextMonths)
      setMonthIds(Object.keys(nextMonths).sort())
    },
    [store, isAdmin, settings],
  )

  // Move the admin's identity into the data repo. Only the admin's own phone does this, once:
  // after it, the data repo — not the app's code — says who the admin is.
  useEffect(() => {
    if (store?.kind !== 'github' || !settings || role !== 'admin' || settings.adminEmail || !currentUserEmail) return
    updateSettings({ ...settings, adminEmail: currentUserEmail.trim().toLowerCase() })
  }, [store, settings, role, currentUserEmail, updateSettings])

  return (
    <Ctx.Provider
      value={{
        ready,
        storeKind: store?.kind ?? null,
        settings,
        ledger,
        monthIds,
        months,
        saveState,
        error,
        conflict,
        supportsHistory: store?.supportsHistory() ?? false,
        role,
        currentUserEmail,
        canEdit,
        isAdmin,
        configure,
        disconnect,
        updateSettings,
        updateLedger,
        loadMonth,
        loadAllMonths,
        createMonth,
        updateMonth,
        deleteMonth,
        resolveConflict,
        monthHistory,
        monthAtCommit,
        restoreMonth,
        importBackup,
        flushSaves,
        tokenExpired,
        loadError,
        retryLoad,
        replaceToken,
        clearError: () => setError(null),
      }}
    >
      {children}
    </Ctx.Provider>
  )
}
