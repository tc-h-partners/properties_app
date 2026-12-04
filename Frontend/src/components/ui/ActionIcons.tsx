"use client";

import React from "react";

interface ActionIconProps {
  className?: string;
  size?: number;
}

export const EDIT_ICON_BTN_CLASS =
  "w-[24px] h-[24px] rounded-[6px] bg-[#F3F4F6] hover:bg-[#E6EBF1] text-[#0E3A66] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E3A66]/30";

export const DELETE_ICON_BTN_CLASS =
  "w-[24px] h-[24px] rounded-[6px] bg-[#F3F4F6] hover:bg-[#FDECEC] text-[#0E3A66] hover:text-[#DC2626] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/30";

export function EditIcon({ className, size = 14 }: ActionIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M15.2 4.3a1.9 1.9 0 0 1 2.7 0l1.8 1.8a1.9 1.9 0 0 1 0 2.7L9.4 19.1 4.5 20l.9-4.9L15.2 4.3Z" />
      <path d="M13.6 5.9l4.5 4.5" />
      <path d="M12.5 20h7" />
    </svg>
  );
}

export function DeleteIcon({ className, size = 14 }: ActionIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3.5 6.5h17" />
      <path d="M9.5 6.5V4.8c0-.7.5-1.3 1.2-1.3h2.6c.7 0 1.2.6 1.2 1.3v1.7" />
      <path d="M5.8 6.5l.9 12.2c.1 1 .9 1.8 1.9 1.8h6.8c1 0 1.8-.8 1.9-1.8l.9-12.2" />
      <path d="M10 11.5h4" />
      <path d="M10 15h4" />
    </svg>
  );
}
