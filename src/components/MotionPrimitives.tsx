"use client";

import { useEffect, useState, type ReactNode } from "react";
import { motion } from "motion/react";

export const IOS_EASE = [0.22, 1, 0.36, 1] as const;

export const IOS_PILL_SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 36,
  mass: 0.7,
};

export const IOS_SHEET_SPRING = {
  type: "spring" as const,
  stiffness: 390,
  damping: 35,
  mass: 0.85,
};

export const IOS_VIEW_TRANSITION = {
  duration: 0.22,
  ease: IOS_EASE,
};

interface ModalSheetProps {
  onClose: () => void;
  zIndexClass?: string;
  panelClassName?: string;
  children: ReactNode;
}

/**
 * Native iOS-style bottom sheet on mobile (slides smoothly up/down)
 * and crisp scale-fade dialog on desktop, designed for use inside <AnimatePresence>.
 */
export function ModalSheet({
  onClose,
  zIndexClass = "z-50",
  panelClassName = "max-w-md max-h-[92dvh]",
  children,
}: ModalSheetProps) {
  const [isMobile] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth < 640 : true
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center bg-[#231F20]/40 backdrop-blur-[3px] p-0 sm:p-4`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={
          isMobile
            ? { y: "100%", opacity: 0.92 }
            : { opacity: 0, y: 18, scale: 0.96 }
        }
        animate={
          isMobile
            ? { y: 0, opacity: 1 }
            : { opacity: 1, y: 0, scale: 1 }
        }
        exit={
          isMobile
            ? { y: "100%", opacity: 0.85 }
            : { opacity: 0, y: 12, scale: 0.97 }
        }
        transition={
          isMobile
            ? IOS_SHEET_SPRING
            : { duration: 0.2, ease: IOS_EASE }
        }
        className={`w-full ${panelClassName} flex flex-col rounded-t-3xl sm:rounded-3xl border border-orange-200/70 bg-[#FFFDF9] shadow-2xl overflow-hidden will-change-transform`}
      >
        {/* Subtle iOS Sheet Grabber Handle (mobile only) */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0">
          <span className="h-1 w-9 rounded-full bg-orange-200/90" />
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}
