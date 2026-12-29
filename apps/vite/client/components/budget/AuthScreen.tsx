import { useEffect, useRef, useState, type FormEvent } from "react"
import { ArrowRight, Copy, Eye, EyeOff, KeyRound, Mail } from "lucide-react"
import { supabase } from "../../lib/supabase"
import { success } from "../../lib/haptics"

type Mode = "password" | "link"

const redirectUrl = () => window.location.origin + import.meta.env.BASE_URL
const RESEND_SECONDS = 60
const EMAIL_KEY = "auth:email"
const MODE_KEY = "auth:mode"

const read = (k: string) => {
  try { return localStorage.getItem(k) } catch { return null }
}
const write = (k: string, v: string) => {
  try { localStorage.setItem(k, v) } catch { /* private mode: fine */ }
}

/** Turn Supabase auth errors into something actionable. */
function explain(message: string): string {
  const m = message.toLowerCase()
  if (m.includes("invalid login credentials")) return "Email or password doesn't match. Try the email link instead."
  if (m.includes("email not confirmed")) return "Email not confirmed yet. Use the email link, or turn off “Confirm email” in Supabase → Authentication → Sign In / Providers → Email."
  if (m.includes("rate limit") || m.includes("security purposes")) return "Too many emails just now. Wait a minute and try again."
  if (m.includes("expired") || (m.includes("invalid") && m.includes("token"))) return "That code expired or was already used. Send a new link."
  if (m.includes("user not found") || m.includes("signups not allowed")) return "No account exists for that email."
  return message
}

const fieldClass = "ds-input min-h-[56px] w-full rounded-lg border border-line bg-card px-ds-md font-body text-[17px]"
const primaryBtn = "ds-button ds-button-primary min-h-[60px] w-full border border-line"

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>(() => (read(MODE_KEY) === "link" ? "link" : "password"))
  const [email, setEmail] = useState(() => read(EMAIL_KEY) ?? "")
  const [password, setPassword] = useState("")
  const [showPw, setShowPw] = useState(false)
  const [code, setCode] = useState("")
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pwRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => window.clearTimeout(t)
  }, [cooldown])

  // Land the cursor on the first empty thing you need to type.
  useEffect(() => {
    if (sentTo) return
    ;(email && mode === "password" ? pwRef : emailRef).current?.focus()
  }, [mode, sentTo]) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (m: Mode) => {
    setMode(m)
    setError(null)
    write(MODE_KEY, m)
  }

  const run = async (fn: () => Promise<{ error: { message: string } | null }>) => {
    setBusy(true)
    setError(null)
    const { error } = await fn()
    setBusy(false)
    if (error) setError(explain(error.message))
    else write(EMAIL_KEY, email.trim())
    return !error
  }

  const sendLink = async () => {
    const to = email.trim()
    const ok = await run(() => supabase!.auth.signInWithOtp({ email: to, options: { shouldCreateUser: false, emailRedirectTo: redirectUrl() } }))
    if (ok) {
      setSentTo(to)
      setCode("")
      setCooldown(RESEND_SECONDS)
      success()
    }
  }

  const verify = (token: string) => run(() => supabase!.auth.verifyOtp({ email: (sentTo ?? email).trim(), token, type: "email" }))
  const signIn = () => run(() => supabase!.auth.signInWithPassword({ email: email.trim(), password }))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (mode === "password") void signIn()
    else if (sentTo) void verify(code.trim())
    else void sendLink()
  }

  const onCode = (v: string) => {
    const digits = v.replace(/\D/g, "").slice(0, 8)
    setCode(digits)
    if (digits.length === 6 && !busy) void verify(digits) // 6 digits is the full code; no extra tap
  }

  return (
    <main className="relative min-h-screen bg-background text-foreground">
      <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col justify-center px-ds-md pb-[56px] pt-[calc(env(safe-area-inset-top)+48px)]">
        <section className="rounded-lg border border-line bg-card">
          <div aria-hidden="true" className="deed-band bg-primary" />
          <div className="px-5 pt-5 text-center">
            <h1 className="font-heading text-heading font-extrabold uppercase">Sign in</h1>
            <p className="font-body text-caption text-muted-foreground">Collect your budget</p>
          </div>

          <form onSubmit={submit} className="space-y-ds-md p-5">
            <label className="ds-field">
              <span className="ds-field-label">Email</span>
              <input
                ref={emailRef}
                type="email"
                inputMode="email"
                autoComplete="username email"
                autoCapitalize="none"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={fieldClass}
              />
            </label>

            {mode === "password" ? (
              <>
                <label className="ds-field">
                  <span className="ds-field-label">Password</span>
                  <span className="relative block">
                    <input
                      ref={pwRef}
                      type={showPw ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`${fieldClass} pr-[56px]`}
                    />
                    <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 grid w-[52px] place-items-center">
                      {showPw ? <EyeOff className="size-5" strokeWidth={2.5} /> : <Eye className="size-5" strokeWidth={2.5} />}
                    </button>
                  </span>
                </label>
                <button type="submit" disabled={busy || !email || !password} className={primaryBtn}>
                  <KeyRound className="size-5" strokeWidth={2.5} />
                  {busy ? "Signing in…" : "Sign in"}
                </button>
              </>
            ) : sentTo ? (
              <>
                <div className="space-y-ds-xs">
                  <p className="font-label text-label">Check your email</p>
                  <p className="font-body text-[14px] leading-snug">Tap the link sent to {sentTo}, or type the 6-digit code. It signs in on the last digit.</p>
                </div>
                <label className="ds-field">
                  <span className="ds-field-label">Code from email</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    maxLength={8}
                    value={code}
                    onChange={(e) => onCode(e.target.value)}
                    placeholder="123456"
                    className="ds-input min-h-[56px] w-full rounded-lg border border-line bg-card px-ds-md font-body text-[22px] tracking-[0.3em]"
                  />
                </label>
                <button type="submit" disabled={busy || code.length < 6} className={primaryBtn}>
                  <ArrowRight className="size-5" strokeWidth={2.5} />
                  {busy ? "Checking…" : "Sign in"}
                </button>
                <button type="button" disabled={busy || cooldown > 0} onClick={() => void sendLink()} className="ds-button ds-button-secondary min-h-[52px] w-full border border-line">
                  <Mail className="size-5" strokeWidth={2.5} />
                  {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend link"}
                </button>
              </>
            ) : (
              <button type="submit" disabled={busy || !email.includes("@")} className={primaryBtn}>
                <Mail className="size-5" strokeWidth={2.5} />
                {busy ? "Sending…" : "Email me a sign-in link"}
              </button>
            )}

            {error ? <p role="alert" className="rounded-lg bg-primary px-ds-sm py-ds-xs font-body text-[14px] text-primary-foreground">{error}</p> : null}

            <button type="button" onClick={() => { setSentTo(null); pick(mode === "password" ? "link" : "password") }} className="min-h-[44px] w-full font-label text-[12px] underline underline-offset-4">
              {mode === "password" ? "Use an email link instead" : "Use my password instead"}
            </button>
          </form>

          <details className="mx-5 mb-ds-sm border-t border-line-soft pt-ds-sm">
            <summary className="min-h-[44px] cursor-pointer content-center font-label text-[12px]">Link not arriving?</summary>
            <div className="space-y-ds-xs pt-ds-xs">
              <p className="font-body text-[14px] leading-snug">
                In Supabase, add <code className="font-body font-bold">{"{{ .Token }}"}</code> to Authentication → Email Templates → Magic Link, and add this address under Authentication → URL Configuration:
              </p>
              <button type="button" onClick={() => void navigator.clipboard?.writeText(redirectUrl())} className="flex min-h-[44px] w-full items-center gap-ds-xs rounded-lg border border-line px-ds-sm text-left">
                <code className="min-w-0 flex-1 break-all font-body text-caption">{redirectUrl()}</code>
                <Copy className="size-4 shrink-0" strokeWidth={2.5} />
              </button>
            </div>
          </details>
        </section>
      </div>
    </main>
  )
}
