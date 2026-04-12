"use client";

import { useLocale } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { useState, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import Flag from "react-world-flags";

const LOCALES: { code: string; country: string; label: string }[] = [
  { code: "en", country: "GB", label: "English" },
  { code: "ja", country: "JP", label: "日本語" },
  { code: "ko", country: "KR", label: "한국어" },
  { code: "es", country: "ES", label: "Español" },
  { code: "fr", country: "FR", label: "Français" },
];

export default function LocaleSwitcher() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const current = LOCALES.find((l) => l.code === locale) ?? LOCALES[0];

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function switchLocale(next: string) {
    router.replace(pathname, { locale: next });
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Flag code={current.country} className="h-4 w-5 rounded-sm object-cover" />
        <span>{current.label}</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute right-0 top-full z-50 mt-1 min-w-[140px] overflow-hidden rounded-md border border-border bg-background shadow-md"
        >
          {LOCALES.filter((l) => (routing.locales as readonly string[]).includes(l.code)).map((l) => (
            <li key={l.code} role="option" aria-selected={l.code === locale}>
              <button
                onClick={() => switchLocale(l.code)}
                className={`flex w-full items-center gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-muted ${
                  l.code === locale ? "font-semibold text-foreground" : "text-muted-foreground"
                }`}
              >
                <Flag code={l.country} className="h-4 w-5 rounded-sm object-cover" />
                <span>{l.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
