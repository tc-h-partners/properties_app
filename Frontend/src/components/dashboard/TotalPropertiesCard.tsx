"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";

interface TotalPropertiesCardProps {
  totalProperties?: number;
  totalValuation?: string;
}

export default function TotalPropertiesCard({
  totalProperties = 62,
  totalValuation = "$120,000,000",
}: TotalPropertiesCardProps) {
  return (
    <Link
      href="/household"
      className="bg-[#F7F9FB] border border-[rgba(0,0,0,0.05)] h-[100px] overflow-clip relative rounded-[16px] flex items-center px-[25px] transition-all hover:border-[rgba(0,0,0,0.12)] cursor-pointer block group"
    >
      {/* Left Content */}
      <div className="flex gap-[16px] items-center z-10">
        {/* Circle Icon Badge */}
        <div className="bg-white border border-[#DCE4E8] shadow-[0px_2px_4px_rgba(0,0,0,0.04)] flex items-center justify-center p-[5px] rounded-full size-[48px] shrink-0">
          <div className="size-[22px] relative shrink-0">
            <Image
              src="/images/dashboard/house-chimney.svg"
              alt=""
              width={22}
              height={22}
              className="size-full object-contain"
            />
          </div>
        </div>

        {/* Text Details */}
        <div className="flex flex-col h-[46px] items-start justify-between">
          <p className="font-['Poppins',sans-serif] font-semibold text-[#1E1E1E] text-[18px] leading-tight">
            Total Properties ({totalProperties})
          </p>
          <p className="font-['Poppins',sans-serif] font-bold text-[#0E2841] text-[22px] leading-none">
            {totalValuation}
          </p>
        </div>
      </div>

      {/* Right: Watermark Icon */}
      <div className="absolute right-[20px] top-[14px] w-[80px] h-[80px] pointer-events-none select-none opacity-35">
        <Image
          src="/images/dashboard/family-watermark.svg"
          alt=""
          width={80}
          height={80}
          className="w-[80px] h-[80px] object-contain"
        />
      </div>
    </Link>
  );
}
