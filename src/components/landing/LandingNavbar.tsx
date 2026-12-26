import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { KokaMark } from "@/components/KokaMark";

type NavbarProps = {
  onOpenAuth: (mode: "signin" | "signup") => void;
  signedIn?: boolean;
  onOpenApp?: () => void;
};

const NAV_LINKS = [
  { href: "#screens", label: "Screens" },
  { href: "#preview", label: "Features" },
  { href: "#themes", label: "Themes" },
  { href: "#install", label: "Install" },
  { href: "#faq", label: "FAQ" },
];

export function LandingNavbar({ onOpenAuth, signedIn = false, onOpenApp }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 18);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="pointer-events-none fixed top-3 right-0 left-0 z-40 px-3 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header
          className={`pointer-events-auto glass-floating flex h-12 items-center justify-between gap-8 rounded-full border px-2.5 transition-[border-color,box-shadow,background-color] duration-200 md:h-[3.25rem] md:px-3.5 ${
            scrolled
              ? "border-border shadow-[var(--shadow-lift)]"
              : "border-border/80 shadow-[var(--shadow-soft)]"
          }`}
        >
          <a
            href="#top"
            className="group inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full py-1 pl-2 pr-2 font-display text-base font-semibold tracking-tight text-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:text-lg"
          >
            <KokaMark size={25} className="text-primary" />
            <span>Koka</span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex lg:gap-7"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => (signedIn && onOpenApp ? onOpenApp() : onOpenAuth("signin"))}
              className="koka-primary-btn hidden h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-[transform,opacity] duration-150 hover:opacity-92 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background md:inline-flex"
            >
              {signedIn ? "Open app" : "Sign in"}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-panel"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-border/90 bg-surface/85 text-foreground transition-colors hover:bg-secondary md:hidden"
            >
              <Menu
                className={`h-4 w-4 transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  menuOpen ? "scale-75 rotate-90 opacity-0" : "scale-100 rotate-0 opacity-100"
                }`}
              />
              <X
                className={`absolute h-4 w-4 transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  menuOpen ? "scale-100 rotate-0 opacity-100" : "scale-75 -rotate-90 opacity-0"
                }`}
              />
            </button>
          </div>
        </header>

        <div
          id="mobile-nav-panel"
          data-open={menuOpen}
          aria-hidden={!menuOpen}
          className="koka-mobile-menu mt-2.5 md:hidden"
        >
          <div className="koka-mobile-menu-inner">
            <div className="koka-mobile-menu-panel glass-floating rounded-3xl border border-border p-2.5 shadow-[var(--shadow-lift)]">
              <nav aria-label="Mobile navigation" className="flex flex-col gap-0.5">
                {NAV_LINKS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    tabIndex={menuOpen ? 0 : -1}
                    onClick={() => setMenuOpen(false)}
                    className="flex h-11 items-center rounded-2xl px-4 text-sm font-medium text-foreground transition-colors hover:bg-secondary/80"
                  >
                    {item.label}
                  </a>
                ))}
                <button
                  type="button"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={() => {
                    setMenuOpen(false);
                    if (signedIn && onOpenApp) {
                      onOpenApp();
                    } else {
                      onOpenAuth("signin");
                    }
                  }}
                  className="koka-primary-btn mt-1.5 inline-flex h-11 w-full items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-92"
                >
                  {signedIn ? "Open app" : "Sign in"}
                </button>
              </nav>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
