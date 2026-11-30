"use client";

import { motion } from "motion/react";
import { CalendarDays, Plus, Wallet } from "lucide-react";
import { IOS_PILL_SPRING } from "@/components/MotionPrimitives";
import { formatCurrencyCompact } from "@/lib/job-meta";

interface MobileBottomBarProps {
  activeTab: "schedule" | "income";
  onChangeTab: (tab: "schedule" | "income") => void;
  weekIncomeTotal: number;
  onQuickAdd: () => void;
  isQuickAddOpen?: boolean;
  isHydrated: boolean;
}

export function MobileBottomBar({
  activeTab,
  onChangeTab,
  weekIncomeTotal,
  onQuickAdd,
  isQuickAddOpen = false,
  isHydrated,
}: MobileBottomBarProps) {
  return (
    <div className="lg:hidden">
      {/* Floating Circular Orange Quick Add (+) */}
      <motion.button
        type="button"
        onClick={onQuickAdd}
        whileTap={{ scale: 0.88 }}
        transition={IOS_PILL_SPRING}
        aria-label="Thêm lịch hoặc ca làm"
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#FF7A00] text-white shadow-lg shadow-orange-500/30 hover:bg-orange-600 border-2 border-[#FFFDF9]"
      >
        <motion.span
          animate={{ rotate: isQuickAddOpen ? 45 : 0 }}
          transition={IOS_PILL_SPRING}
          className="flex items-center justify-center"
        >
          <Plus className="h-6 w-6 stroke-[2.75]" />
        </motion.span>
      </motion.button>

      {/* Bottom Navigation Bar with Sliding Active Pill */}
      <nav
        aria-label="Điều hướng điện thoại"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-orange-200/70 bg-[#FFFDF9]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-2 gap-1.5 px-3 py-2">
          <button
            type="button"
            onClick={() => onChangeTab("schedule")}
            className={`relative flex items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-bold transition-colors ${
              activeTab === "schedule"
                ? "text-[#FFFDF9]"
                : "text-[#231F20]/70 hover:bg-orange-50"
            }`}
          >
            {activeTab === "schedule" && (
              <motion.span
                layoutId="mobile-bottom-nav-pill"
                transition={IOS_PILL_SPRING}
                className="absolute inset-0 rounded-2xl bg-[#231F20]"
              />
            )}
            <CalendarDays className="relative z-10 h-4 w-4" />
            <span className="relative z-10">Lịch trình</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab("income")}
            className={`relative flex items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-bold transition-colors ${
              activeTab === "income"
                ? "text-[#FFFDF9]"
                : "text-[#231F20]/70 hover:bg-orange-50"
            }`}
          >
            {activeTab === "income" && (
              <motion.span
                layoutId="mobile-bottom-nav-pill"
                transition={IOS_PILL_SPRING}
                className="absolute inset-0 rounded-2xl bg-[#231F20]"
              />
            )}
            <Wallet className="relative z-10 h-4 w-4" />
            <span className="relative z-10">Lương &amp; Jobs</span>
            {isHydrated && weekIncomeTotal > 0 && (
              <span
                className={`relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums transition-colors ${
                  activeTab === "income"
                    ? "bg-[#FF7A00] text-white"
                    : "bg-[#ECF7E4] text-[#276723] border border-[#C3E5AE]"
                }`}
              >
                {formatCurrencyCompact(weekIncomeTotal)}
              </span>
            )}
          </button>
        </div>
      </nav>
    </div>
  );
}
