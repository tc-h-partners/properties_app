"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";

interface HouseholdCardProps {
  totalHouseholds?: number;
}

export default function HouseholdCard({ totalHouseholds = 0 }: HouseholdCardProps) {
  return (
    <Link
      href="/household"
      className="bg-[#F7F9FB] border border-[rgba(14,40,65,0.05)] h-[94px] overflow-clip relative rounded-[14px] flex items-center px-[22px] transition-all hover:border-[rgba(14,40,65,0.14)] hover:shadow-[0px_4px_14px_rgba(14,40,65,0.05)] cursor-pointer group w-full sm:w-[340px] shrink-0"
    >
      {/* Left Content */}
      <div className="flex gap-[16px] items-center z-10">
        {/* Circle Icon Badge */}
        <div className="bg-white border border-[#E5EBF0] shadow-[0px_2px_6px_rgba(14,40,65,0.05)] flex items-center justify-center rounded-full size-[46px] shrink-0">
          <div className="size-[21px] relative shrink-0">
            <Image
              src="/images/dashboard/house-chimney.svg"
              alt=""
              width={21}
              height={21}
              className="size-full object-contain"
            />
          </div>
        </div>

        {/* Text Details */}
        <div className="flex flex-col items-start justify-center gap-1">
          <p className="font-['Poppins',sans-serif] font-semibold text-[#0E2841] text-[18px] leading-tight">
            Household
          </p>
          <p className="font-['Poppins',sans-serif] font-bold text-[#0E2841] text-[18px] leading-none">
            {totalHouseholds}
          </p>
        </div>
      </div>

      {/* Right: Watermark Icon */}
      <div className="absolute right-[14px] bottom-[-6px] w-[76px] h-[76px] pointer-events-none select-none opacity-30">
        <Image
          src="/images/dashboard/family-watermark.svg"
          alt=""
          width={76}
          height={76}
          className="w-[76px] h-[76px] object-contain"
        />
      </div>
    </Link>
  );
}
