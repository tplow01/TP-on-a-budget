import { useMemo, useState } from "react"
import { useBudget } from "../hooks/useBudget"
import { useAuth } from "../hooks/useAuth"
import { supabase } from "../lib/supabase"
import { clearLocalBudget, createSupabaseStore } from "../lib/storage"
import { AuthScreen } from "../components/budget/AuthScreen"
import { MfaChallenge } from "../components/budget/MfaChallenge"
import { ProfileSheet } from "../components/budget/ProfileSheet"
import { isOAuthReturn } from "../lib/plaid"
import { useBankLive } from "../hooks/useBankLive"
import { useTrackerData } from "../hooks/useTrackerData"
import { BoardHeader } from "../components/budget/BoardHeader"
import { TabBar, type TabId } from "../components/budget/TabBar"
import { TotalTab } from "../components/tracker/TotalTab"
import { SpendTab } from "../components/tracker/SpendTab"
import { IncomeTab } from "../components/tracker/IncomeTab"
import { BudgetTab } from "../components/weekly/BudgetTab"
import { SaveAlert } from "../components/tracker/SaveAlert"

export default function Index() {
  const auth = useAuth()
  const userId = auth.session?.user.id ?? null
  const store = useMemo(() => (supabase && userId ? createSupabaseStore(supabase, userId) : null), [userId])
  const { state, actions, status } = useBudget(store)
  useBankLive(userId)
  const [tab, setTab] = useState<TabId>("total")
  // Back from an OAuth bank login? Re-open the Profile sheet so Plaid Link can finish.
  const [profileOpen, setProfileOpen] = useState(isOAuthReturn)
  const email = auth.session?.user.email ?? null

  const data = useTrackerData(userId)
  // Nothing to show yet, as opposed to old data we couldn't refresh.
  const noData = data.failed && (data.txs === null || !data.loaded)

  // A month carried from the Total tab, so Income or Spend opens on the same one.
  const [shownMonth, setShownMonth] = useState<string>()
  const go = (t: TabId, month?: string) => {
    setShownMonth(month)
    setTab(t)
    window.scrollTo({ top: 0 })
  }

  if (auth.configured && auth.loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background" data-oid="3f03b2ad40" data-oid-component-root="true" data-oid-callsite-deletable="true" data-oid-callsite-single="true">
        <p className="font-body text-body text-muted-foreground" data-oid="20fc72dc93">Loading…</p>
      </main>
    )
  }

  if (auth.configured && !auth.session) {
    return <AuthScreen />
  }

  if (auth.needsMfa) {
    return (
      <MfaChallenge
        onVerified={() => void auth.refreshAal()}
        onSignOut={() => {
          void auth.signOut().then(() => window.location.reload())
        }}
      />
    )
  }

  const signOut = async () => {
    await auth.signOut()
    clearLocalBudget() // don't leave this account's budget on a shared device
    window.location.reload()
  }

  return (
    <main className="relative min-h-screen bg-background text-foreground" data-oid="542ebac72f" data-oid-component-root="true" data-oid-callsite-deletable="true" data-oid-callsite-single="true">
      <div className="relative mx-auto flex min-h-screen w-full max-w-[480px] flex-col sm:border-x sm:border-line-soft" data-oid="521d31b0ed">
        <BoardHeader profileInitial={email ? email[0] : null} onOpenProfile={() => setProfileOpen(true)} />
        <div className="flex-1 px-ds-md pb-[170px] pt-ds-md">
          {data.failed && !noData ? (
            <div role="status" className="mb-ds-md flex items-center justify-between gap-ds-sm border border-line bg-card px-ds-md py-ds-xs">
              <p className="font-body text-row leading-snug">Couldn't refresh. Showing what we had.</p>
              <button type="button" onClick={data.retry} className="min-h-[44px] shrink-0 font-label text-caption underline underline-offset-4">Retry</button>
            </div>
          ) : null}
          {noData ? (
            <section role="alert" className="space-y-ds-sm border border-line bg-card p-5 text-center">
              <h2 className="card-title">Couldn't load your money</h2>
              <p className="font-body text-row leading-snug text-muted-foreground">Check your connection and try again.</p>
              <button type="button" onClick={data.retry} className="ds-button ds-button-primary min-h-[56px] w-full border border-line">Try again</button>
            </section>
          ) : (
            <>
              {tab === "total" ? <TotalTab data={data} state={state} actions={actions} onOpenProfile={() => setProfileOpen(true)} onShow={go} /> : null}
              {tab === "spend" ? <SpendTab initialMonth={shownMonth} data={data} state={state} actions={actions} onOpenProfile={() => setProfileOpen(true)} /> : null}
              {tab === "income" ? <IncomeTab initialMonth={shownMonth} data={data} state={state} actions={actions} onOpenProfile={() => setProfileOpen(true)} /> : null}
              {tab === "budget" ? <BudgetTab data={data} state={state} actions={actions} status={status} onOpenProfile={() => setProfileOpen(true)} /> : null}
            </>
          )}
        </div>
        <SaveAlert failure={data.relabelFailures[0]} onRetry={(req) => void data.relabel(req)} onDismiss={data.dismissRelabelFailure} />
        <TabBar tab={tab} onChange={(t) => go(t)} />
        <ProfileSheet
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          configured={auth.configured}
          email={email}
          status={status}
          updatedAt={state.updatedAt}
          onSignIn={() => setProfileOpen(false)}
          onSignOut={() => void signOut()}
          onRetry={actions.retrySync}
          onReset={actions.resetAll}
          mfaEnabled={auth.mfaEnabled}
          mfaVerified={auth.mfaVerified}
          onMfaChanged={() => void auth.refreshAal()}
          onDeleted={() => void signOut()}
          state={state}
          txs={data.txs}
          overrides={data.overrides}
          accounts={data.accounts}
          actions={actions}
        />
      </div>
    </main>
  )
}
