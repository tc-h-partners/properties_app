"use client";

import React from "react";

interface ActionIconProps {
  className?: string;
  size?: number;
}

export const EDIT_ICON_BTN_CLASS =
  "w-[24px] h-[24px] rounded-[8px] bg-[#F5F7F8] hover:bg-[#E6EBF1] text-[#07315B] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#07315B]/30";

export const DELETE_ICON_BTN_CLASS =
  "w-[24px] h-[24px] rounded-[8px] bg-[#F5F7F8] hover:bg-[#FDECEC] text-[#07315B] hover:text-[#DC2626] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/30";

export function EditIcon({ className, size = 12 }: ActionIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="6 6 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="0.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M7.74609 15.4927V16.25H8.50345C9.11658 16.25 9.42314 16.25 9.6988 16.1358C9.97445 16.0217 10.1912 15.8049 10.6248 15.3713L15.5568 10.4393C15.998 9.99806 16.2187 9.77742 16.2431 9.50663C16.2471 9.46186 16.2471 9.41682 16.2431 9.37206C16.2187 9.10127 15.998 8.88062 15.5568 8.43934C15.1155 7.99806 14.8948 7.77742 14.6241 7.75303C14.5793 7.74899 14.5342 7.74899 14.4895 7.75303C14.2187 7.77742 13.998 7.99806 13.5568 8.43934L8.62477 13.3713C8.19123 13.8049 7.97445 14.0217 7.86027 14.2973C7.74609 14.573 7.74609 14.8795 7.74609 15.4927Z" />
      <path d="M12.7461 9.25L14.7461 11.25" />
      <path d="M12.2461 16.25H16.2461" />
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
