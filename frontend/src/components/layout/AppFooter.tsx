export function AppFooter() {
  const year = new Date().getFullYear();

  return (
    <footer
      data-slot="app-footer"
      className="mt-8 border-t border-[#E6E0D4] bg-[#FAF8F4] px-6 py-4 print:hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#535C6E]">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block size-1.5 rounded-full bg-[#C29B59]"
          />
          <span className="font-serif font-medium text-[#1E2D6B]">
            Hôtel Makarim Tétouan
          </span>
          <span className="text-[#C29B59]" aria-hidden="true">
            ·
          </span>
          <span>MakarimPMS</span>
        </div>
        <p className="text-[11px] text-[#535C6E] tabular-nums">
          © {year} Hôtel Makarim — Exploitation Palace
        </p>
      </div>
    </footer>
  );
}
