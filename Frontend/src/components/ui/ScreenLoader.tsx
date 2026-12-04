"use client";

import React from "react";

interface ScreenLoaderProps {
  label?: string;
  sublabel?: string;
  variant?: "full" | "content" | "inline";
  className?: string;
}

export default function ScreenLoader({
  label = "Loading...",
  sublabel,
  variant = "content",
  className = "",
}: ScreenLoaderProps) {
  const containerClasses =
    variant === "full"
      ? "min-h-screen w-full bg-[#F8F9FB] flex flex-col items-center justify-center p-6"
      : variant === "inline"
      ? "w-full py-12 flex flex-col items-center justify-center"
      : "w-full min-h-[60vh] flex flex-col items-center justify-center p-6";

  const spinnerSize = variant === "inline" ? "w-9 h-9" : "w-12 h-12";
  const innerDotSize = variant === "inline" ? "w-2 h-2" : "w-2.5 h-2.5";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`${containerClasses} ${className}`}
    >
      <div className="flex flex-col items-center gap-4 bg-white/90 border border-[#E6EDF2] rounded-[16px] px-8 py-7 shadow-[0px_8px_24px_rgba(14,40,65,0.06)]">
        {/* Dual-ring Navy Spinner */}
        <div className={`relative ${spinnerSize} flex items-center justify-center`}>
          <span className="absolute inset-0 rounded-full border-[3px] border-[#E2E8F0]" />
          <span className="absolute inset-0 rounded-full border-[3px] border-transparent border-t-[#0E2841] border-r-[#07315B] animate-spin" />
          <span
            className={`${innerDotSize} rounded-full bg-[#0E2841]/80 animate-pulse`}
          />
        </div>

        {/* Contextual Text */}
        <div className="flex flex-col items-center text-center gap-1">
          <p className="font-['Poppins',sans-serif] font-semibold text-[#0E2841] text-[14.5px] tracking-[-0.2px]">
            {label}
          </p>
          {sublabel && (
            <p className="font-['Poppins',sans-serif] font-normal text-[#64748B] text-[12.5px] max-w-[280px] leading-relaxed">
              {sublabel}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
