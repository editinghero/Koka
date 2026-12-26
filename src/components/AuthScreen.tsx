import { useState } from "react";
import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { KokaMark } from "@/components/KokaMark";
import { getAuthConfig, signIn, signUp } from "@/lib/auth.functions";
import { boot } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export function AuthScreen({
  initialTab = "signin",
  onBack,
  onSuccess,
}: {
  initialTab?: "signin" | "signup";
  onBack?: () => void;
  onSuccess?: () => void;
} = {}) {
  const [tab, setTab] = useState<"signin" | "signup">(initialTab);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  const { data: config } = useQuery({
    queryKey: ["auth-config"],
    queryFn: () => getAuthConfig(),
    staleTime: 60_000,
  });
  const signupsOpen = config?.signupsAllowed ?? true;
  const mode = signupsOpen ? tab : "signin";
  const isSignup = mode === "signup";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (isSignup) {
        await signUp({ data: { email, name, password } });
      } else {
        await signIn({ data: { email, password } });
      }
      await boot(true);
      toast.success(isSignup ? "Account created" : "Welcome back");
      onSuccess?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh w-full items-center justify-center overflow-x-hidden bg-background px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-10">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="koka-auth-orb absolute -top-28 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl lg:top-1/4 lg:left-1/4 lg:h-96 lg:w-96" />
        <div className="koka-auth-orb-alt absolute -bottom-28 right-1/4 h-72 w-72 rounded-full bg-primary/8 blur-3xl" />
      </div>

      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="fixed top-4 left-4 z-20 inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-surface/85 px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:top-6 sm:left-6"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>
      ) : null}

      <div className="relative z-10 grid w-full max-w-sm grid-cols-1 items-center gap-6 lg:max-w-4xl lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-12">
        <div className="koka-auth-enter flex flex-col items-center text-center lg:items-start lg:text-left">
          <KokaMark size={52} className="text-primary lg:hidden" />
          <KokaMark size={64} className="hidden text-primary lg:block" />

          <h1 className="font-display mt-4 text-3xl font-semibold tracking-tight text-foreground lg:mt-6 lg:text-5xl">
            Koka
          </h1>
          <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted-foreground lg:mt-3 lg:max-w-sm lg:text-base">
            Your anime & manga workspace, synced to your account.
          </p>

          <div className="mt-6 hidden items-center gap-2.5 lg:flex">
            <span className="rounded-lg border border-border/80 bg-surface/70 px-3 py-1.5 text-xs font-medium text-muted-foreground glass-card">
              AniList sync
            </span>
            <span className="rounded-lg border border-border/80 bg-surface/70 px-3 py-1.5 text-xs font-medium text-muted-foreground glass-card">
              News digest
            </span>
            <span className="rounded-lg border border-border/80 bg-surface/70 px-3 py-1.5 text-xs font-medium text-muted-foreground glass-card">
              Markdown notes
            </span>
          </div>
        </div>

        <div className="koka-auth-enter-delayed w-full">
          <div className="panel glass-card overflow-hidden rounded-2xl border border-border/80 p-5 shadow-[var(--shadow-soft)] sm:p-6">
            {signupsOpen ? (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="relative mb-5 grid grid-cols-2 rounded-full border border-border/80 bg-surface/80 p-1"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-primary shadow-[var(--shadow-soft)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                    isSignup ? "translate-x-full" : "translate-x-0",
                  )}
                />
                {(["signin", "signup"] as const).map((t) => {
                  const active = tab === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTab(t)}
                      className={cn(
                        "relative z-10 rounded-full px-3 py-2 text-xs font-medium transition-colors duration-200 active:scale-95 sm:text-sm",
                        active
                          ? "text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t === "signin" ? "Sign in" : "Create account"}
                    </button>
                  );
                })}
              </div>
            ) : null}

            <form onSubmit={submit} className="space-y-4">
              <div
                className={cn(
                  "grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  isSignup
                    ? "grid-rows-[1fr] opacity-100"
                    : "grid-rows-[0fr] opacity-0",
                )}
              >
                <div className="overflow-hidden">
                  <div className={cn("space-y-2 pb-1", !isSignup && "pointer-events-none")}>
                    <Label htmlFor="auth-name">Name</Label>
                    <Input
                      id="auth-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                      autoComplete="name"
                      tabIndex={isSignup ? 0 : -1}
                      required={isSignup}
                      className="h-11 rounded-xl"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="auth-email">Email</Label>
                <Input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  inputMode="email"
                  required
                  className="h-11 rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="auth-password">Password</Label>
                <div className="relative">
                  <Input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    autoComplete={isSignup ? "new-password" : "current-password"}
                    required
                    minLength={isSignup ? 8 : undefined}
                    className="h-11 rounded-xl pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                className="h-11 w-full rounded-xl text-sm font-medium shadow-[var(--shadow-soft)] transition-[transform,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-[var(--shadow-lift)] active:scale-[0.98]"
                disabled={busy}
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>{isSignup ? "Create account" : "Sign in"}</span>
              </Button>

              {!signupsOpen ? (
                <p className="pt-1 text-center text-xs text-muted-foreground">
                  Sign-ups are closed on this instance.
                </p>
              ) : null}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
