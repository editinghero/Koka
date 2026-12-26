import { ArrowUpRight, Globe, Smartphone } from "lucide-react";
import { useReveal } from "@/lib/use-reveal";

export function LandingInstallSection() {
  const { ref, visible } = useReveal<HTMLElement>();

  return (
    <section
      id="install"
      ref={ref}
      className={`scroll-mt-20 mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24 koka-reveal ${
        visible ? "koka-reveal-in" : ""
      }`}
    >
      <div className="max-w-2xl">
        <p className="text-xs font-medium text-muted-foreground">Install anywhere</p>
        <h2
          className="font-display mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
          style={{ textWrap: "balance" }}
        >
          Run it in your browser, as a PWA, or on Android
        </h2>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          Choose the instant web app on desktop and iOS, or install the companion Android wrapper for native system polish and battery-friendly alerts.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <article className="glass-card koka-surface-radius koka-card-hover flex flex-col justify-between border border-border p-6 sm:p-8">
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
              <Globe className="h-5 w-5" />
            </div>
            <h3 className="mt-5 font-display text-xl font-semibold text-foreground sm:text-2xl">
              Progressive Web App
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
              Install straight from your browser with no extra download required. Cached fonts, app shell, and lists keep Koka responsive everywhere.
            </p>

            <ul className="mt-6 space-y-2.5 border-t border-border pt-5 text-sm text-foreground/90">
              <li className="flex items-start gap-2.5">
                <span className="font-display text-xs font-semibold tabular-nums text-primary mt-0.5">
                  01.
                </span>
                <span>Desktop: click the install icon in your browser address bar</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-display text-xs font-semibold tabular-nums text-primary mt-0.5">
                  02.
                </span>
                <span>Mobile: open your browser menu and select Add to Home Screen</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-display text-xs font-semibold tabular-nums text-primary mt-0.5">
                  03.
                </span>
                <span>Optional browser desktop notifications for airing episodes</span>
              </li>
            </ul>
          </div>

          <div className="mt-7">
            <a
              href="https://koka.pages.dev"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-surface px-5 text-sm font-medium text-foreground transition-[transform,border-color,background-color] duration-150 hover:border-primary/50 hover:bg-secondary active:scale-[0.98]"
            >
              <span>Visit koka.pages.dev</span>
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </div>
        </article>

        <article className="glass-card koka-surface-radius koka-card-hover flex flex-col justify-between border border-primary/40 p-6 sm:p-8">
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-primary/30 bg-primary/15 text-primary">
              <Smartphone className="h-5 w-5" />
            </div>
            <h3 className="mt-5 font-display text-xl font-semibold text-foreground sm:text-2xl">
              Android companion app
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
              A smooth Android wrapper tuned for daily reading and watching with deeper system integration than a standard web install.
            </p>

            <ul className="mt-6 space-y-2.5 border-t border-border pt-5 text-sm text-foreground/90">
              <li className="flex items-start gap-2.5">
                <span className="font-display text-xs font-semibold tabular-nums text-primary mt-0.5">
                  01.
                </span>
                <span>Status bar automatically matches your active Koka theme</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-display text-xs font-semibold tabular-nums text-primary mt-0.5">
                  02.
                </span>
                <span>Background airing checks every 1.5 hours, paused 1am to 7am</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-display text-xs font-semibold tabular-nums text-primary mt-0.5">
                  03.
                </span>
                <span>Stronger native PIN lock, Material You icon, and layered haptics</span>
              </li>
            </ul>
          </div>

          <div className="mt-7">
            <a
              href="https://github.com/editinghero/Koka/releases/"
              target="_blank"
              rel="noreferrer"
              className="koka-primary-btn inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-[transform,opacity] duration-150 hover:opacity-92 active:scale-[0.98]"
            >
              <span>Latest Android release</span>
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </div>
        </article>
      </div>
    </section>
  );
}
