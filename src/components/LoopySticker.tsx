"use client";

import { useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import { IOS_PILL_SPRING } from "@/components/MotionPrimitives";

export type LoopyMood = "wave" | "shy" | "tired" | "angry";

const LOOPY_ORDER: LoopyMood[] = ["wave", "shy", "tired", "angry"];

export const LOOPY_META: Record<
  LoopyMood,
  {
    src: string;
    alt: string;
    quote: string;
    ring: string;
    cardBg: string;
  }
> = {
  wave: {
    src: "/loopy/loopy-wave.png",
    alt: "Loopy vẫy tay",
    quote: "Hế lô! Hôm nay làm việc vui vẻ nha~",
    ring: "ring-pink-200/90",
    cardBg: "bg-pink-50/80 border-pink-200/75 text-[#7a3149]",
  },
  shy: {
    src: "/loopy/loopy-shy.jpg",
    alt: "Loopy ngại qué",
    quote: "Tiền về ví rùi, ngại qué :>>>>",
    ring: "ring-orange-200/90",
    cardBg: "bg-orange-50/75 border-orange-200/75 text-[#7c370b]",
  },
  tired: {
    src: "/loopy/loopy-tired.jpg",
    alt: "Loopy buồn ngủ",
    quote: "Chạy show nhiều quá, nhớ giữ sức khỏe nha...",
    ring: "ring-rose-200/90",
    cardBg: "bg-rose-50/75 border-rose-200/75 text-[#7b283b]",
  },
  angry: {
    src: "/loopy/loopy-angry.jpg",
    alt: "Loopy giỡn mặt hảaaaa",
    quote: "Giỡn mặt hảaaaa, coi chừng trùng lịch đó!",
    ring: "ring-rose-300/90",
    cardBg: "bg-rose-50/90 border-rose-300/75 text-rose-800",
  },
};

interface LoopyStickerProps {
  mood: LoopyMood;
  className?: string;
  sizes?: string;
  floating?: boolean;
}

export function LoopySticker({
  mood,
  className = "h-11 w-11 rounded-2xl",
  sizes = "64px",
  floating = false,
}: LoopyStickerProps) {
  const meta = LOOPY_META[mood];
  return (
    <div
      className={`relative overflow-hidden border-2 border-[#FFFDF9] ring-1 shadow-xs shrink-0 select-none ${meta.ring} ${floating ? "animate-loopy-float" : ""} ${className}`}
    >
      <Image
        src={meta.src}
        alt={meta.alt}
        fill
        sizes={sizes}
        className="object-cover"
      />
    </div>
  );
}

interface LoopyBuddyBarProps {
  defaultMood: LoopyMood;
  defaultQuote: string;
  className?: string;
}

export function LoopyBuddyBar({
  defaultMood,
  defaultQuote,
  className = "",
}: LoopyBuddyBarProps) {
  const [tapOffset, setTapOffset] = useState(0);

  const activeMood: LoopyMood =
    tapOffset === 0
      ? defaultMood
      : LOOPY_ORDER[
          (LOOPY_ORDER.indexOf(defaultMood) + tapOffset) % LOOPY_ORDER.length
        ];

  const activeQuote =
    tapOffset === 0 ? defaultQuote : LOOPY_META[activeMood].quote;

  const meta = LOOPY_META[activeMood];

  return (
    <button
      type="button"
      onClick={() => setTapOffset((prev) => (prev + 1) % LOOPY_ORDER.length)}
      title="Chạm để đổi biểu cảm Loopy"
      className={`w-full text-left flex items-center gap-2.5 rounded-2xl border px-3 py-2 transition ${meta.cardBg} ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeMood}
          initial={{ scale: 0.78, rotate: -6, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          exit={{ scale: 0.78, rotate: 6, opacity: 0 }}
          transition={IOS_PILL_SPRING}
          className="shrink-0"
        >
          <LoopySticker
            mood={activeMood}
            className="h-11 w-11 rounded-2xl"
            sizes="48px"
          />
        </motion.div>
      </AnimatePresence>

      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] font-bold leading-snug">{activeQuote}</p>
        <span className="text-[9.5px] font-semibold opacity-65">
          Chạm vào Loopy để đổi biểu cảm ✨
        </span>
      </div>
    </button>
  );
}
