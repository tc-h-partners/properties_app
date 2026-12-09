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
      className="bg-[#F7F9FB] border border-[rgba(14,40,65,0.05)] h-[94px] overflow-clip relative rounded-[14px] flex items-center px-[22px] transition-all duration-200 hover:bg-gradient-to-r hover:from-[#E7F1FE] hover:to-[#CCE2FD] hover:border-[#9AC2EE] hover:shadow-[0px_4px_14px_rgba(59,130,246,0.10)] cursor-pointer group w-full"
    >
      {/* Left Content */}
      <div className="flex gap-[16px] items-center z-10 min-w-0 pr-[68px]">
        {/* Circle Icon Badge */}
        <div className="bg-white border border-[#E5EBF0]/80 shadow-[0px_4px_12px_rgba(14,40,65,0.08)] flex items-center justify-center rounded-full size-[48px] shrink-0">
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
        <div className="flex flex-col items-start justify-center gap-1 min-w-0">
          <p className="font-['Poppins',sans-serif] font-semibold text-[#0E2841] text-[15.5px] leading-tight whitespace-nowrap">
            Household
          </p>
          <p className="font-['Poppins',sans-serif] font-extrabold text-[#0E2841] text-[20px] leading-none whitespace-nowrap">
            {totalHouseholds}
          </p>
        </div>
      </div>

      {/* Right: Watermark Icon */}
      <div className="absolute right-[4px] bottom-0 w-[66px] h-[63px] pointer-events-none select-none opacity-45">
        <Image
          src="/images/dashboard/household-watermark.svg"
          alt=""
          width={66}
          height={63}
          className="w-[66px] h-[63px] object-contain"
        />
      </div>
    </Link>
  );
}
