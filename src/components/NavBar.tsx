"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Clock, Layers, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Timeline Theater", icon: Clock },
  { href: "/scorecard", label: "Scorecard", icon: BarChart3 },
  { href: "/builder", label: "Builder", icon: Layers },
] as const;

export function NavBar() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-[#1B2C35] bg-[#081014]/92 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="focus-ring flex items-center gap-2.5 min-w-0 whitespace-nowrap shrink-0 rounded-lg py-1"
        >
          <span
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#0F1A20] border border-[#243843] shadow-[inset_0_1px_0_rgba(241,245,249,0.08)] shrink-0"
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" className="w-4.5 h-4.5" fill="none">
              <path
                d="M4 17H20"
                stroke="#243843"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M4 8H11"
                stroke="#8FA8B5"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                d="M9.5 12.5H20"
                stroke="#14B8A6"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="11" cy="8" r="2" fill="#F43F5E" />
              <circle cx="9.5" cy="12.5" r="2" fill="#14B8A6" />
              <circle cx="20" cy="12.5" r="2" fill="#38BDF8" />
            </svg>
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-[#F1F5F9]">
            membench
          </span>
          <span className="hidden xl:inline-block text-xs text-[#8FA8B5] border-l border-[#243843] pl-2.5 whitespace-nowrap">
            90-Day Agent Memory Lab
          </span>
        </Link>

        {/* Desktop navigation */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1.5">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`focus-ring inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg px-3.5 py-2 text-sm font-medium transition-all active:scale-[0.98] ${
                  active
                    ? "bg-[#14B8A6]/15 text-[#5EEAD4] border border-[#14B8A6]/45"
                    : "text-[#C4D5DE] hover:text-[#F1F5F9] hover:bg-[#16242C] border border-transparent"
                }`}
                aria-current={active ? "page" : undefined}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </nav>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="focus-ring md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#243843] bg-[#0F1A20] text-[#F1F5F9] shrink-0 whitespace-nowrap cursor-pointer"
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-panel"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
        >
          {menuOpen ? (
            <X className="w-5 h-5" aria-hidden="true" />
          ) : (
            <Menu className="w-5 h-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mobile navigation panel */}
      {menuOpen && (
        <nav
          id="mobile-nav-panel"
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[#1B2C35] bg-[#0F1A20] px-3 py-2.5 flex flex-col gap-1.5"
        >
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className={`focus-ring inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 rounded-lg px-3.5 py-2.5 text-sm font-medium min-h-[44px] ${
                  active
                    ? "bg-[#14B8A6]/15 text-[#5EEAD4] border border-[#14B8A6]/45"
                    : "text-[#C4D5DE] hover:bg-[#16242C] border border-transparent"
                }`}
                aria-current={active ? "page" : undefined}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
