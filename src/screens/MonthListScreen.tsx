import { useEffect, useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { SwipeRow } from '../components/SwipeRow'
import { fmt, monthLabel, monthSalary, monthSpend, monthStatus, type MonthStatus } from '../lib/compute'
import { useApp } from '../store/AppContext'

/** Card colours for the three states: open (white), locked (amber), settled (green). */
const CARD_STYLES: Record<MonthStatus, { card: string; content: string; active: string }> = {
  open: {
    card: 'card',
    content: 'bg-white dark:bg-slate-900',
    active: 'active:bg-slate-50 dark:active:bg-slate-800',
  },
  locked: {
    card: 'card ring-1 ring-amber-200 dark:ring-amber-900/60',
    content: 'bg-amber-50 dark:bg-amber-950/30',
    active: 'active:bg-amber-100 dark:active:bg-amber-900/40',
  },
  settled: {
    card: 'card ring-1 ring-emerald-300 dark:ring-emerald-800',
    content: 'bg-emerald-50 dark:bg-emerald-950/40',
    active: 'active:bg-emerald-100 dark:active:bg-emerald-900/40',
  },
}

export function MonthListScreen({
  onSelect,
  onCreateNew,
}: {
  onSelect: (monthId: string) => void
  onCreateNew: () => void
}) {
  const { monthIds, months, loadAllMonths, deleteMonth, canEdit } = useApp()
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const sortedIds = [...monthIds].sort().reverse()

  useEffect(() => {
    void loadAllMonths()
  }, [loadAllMonths])

  if (monthIds.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 p-10 text-center">
        <div className="text-5xl">🗓️</div>
        <p className="muted">
          {canEdit
            ? 'No months yet. Start your first month — enter the salaries and your template sections will be created automatically.'
            : 'No months yet.'}
        </p>
        {canEdit && (
          <button className="btn-primary" onClick={onCreateNew}>
            Start first month
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 p-4 pb-24">
      {canEdit && <p className="px-1 text-xs muted">Swipe a month left to delete it.</p>}

      {sortedIds.map((id) => {
        const m = months[id]
        if (!m) {
          return (
            <div key={id} className="card p-4 text-sm muted">
              {monthLabel(id)} — loading…
            </div>
          )
        }
        const salary = monthSalary(m)
        const spend = monthSpend(m)
        const save = salary - spend
        const pct = salary > 0 ? Math.min(100, (spend / salary) * 100) : 0
        const status = monthStatus(m)
        const style = CARD_STYLES[status]
        return (
          // Locked (and settled) months can't be swiped away — unlock first, which is the
          // whole point of locking a finalized month.
          <SwipeRow
            key={id}
            className={style.card}
            contentClassName={style.content}
            disabled={m.locked || !canEdit}
            onDelete={() => setPendingDelete(id)}
          >
            <button
              className={`w-full p-4 text-left ${style.active}`}
              onClick={() => onSelect(id)}
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5 font-semibold">
                    {monthLabel(id)}
                    {status === 'locked' && <span className="text-xs font-medium text-amber-600">🔒 Locked</span>}
                    {status === 'settled' && <span className="text-xs font-medium text-emerald-600">✅ Settled</span>}
                  </div>
                  <div className="text-xs muted">
                    Salary {fmt(salary)} · Spent {fmt(spend)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs muted">Saved</div>
                  <div className={`font-semibold ${save >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{fmt(save)}</div>
                </div>
              </div>
              {salary > 0 && (
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className={`h-full ${spend > salary ? 'bg-red-500' : 'bg-indigo-500'}`} style={{ width: `${pct}%` }} />
                </div>
              )}
            </button>
          </SwipeRow>
        )
      })}

      {pendingDelete && (
        <ConfirmDialog
          title={`Delete ${monthLabel(pendingDelete)}?`}
          message={`Every expense recorded in ${monthLabel(
            pendingDelete,
          )} is removed. If you're synced to GitHub the file is deleted, but the commit history still holds it.`}
          confirmLabel={busy ? 'Deleting…' : 'Delete month'}
          danger
          onConfirm={async () => {
            setBusy(true)
            try {
              await deleteMonth(pendingDelete)
            } finally {
              setBusy(false)
              setPendingDelete(null)
            }
          }}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  )
}
