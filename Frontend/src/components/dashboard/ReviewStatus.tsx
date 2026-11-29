"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { CalendarDays, ChevronDown, ChevronRight } from "lucide-react";

interface ReviewStatusProps {
  counts?: {
    totalHouseholds: number;
    completed: number;
    inProgress: number;
    notStarted: number;
  };
}

export default function ReviewStatus({ counts }: ReviewStatusProps) {
  const statusItems = [
    {
      title: "Total Households",
      value: String(counts?.totalHouseholds ?? 8),
      subtitle: "Total managed client accounts",
      icon: "/images/dashboard/house-chimney.svg",
      lineWidth: "w-[234px]",
      href: "/household",
      hasChevron: false,
    },
    {
      title: "Completed",
      value: String(counts?.completed ?? 6),
      subtitle: "Reviews signed off & delivered",
      icon: "/images/dashboard/thumbs-up.svg",
      lineWidth: "w-[234px]",
      href: "/household?tab=Completed",
      hasChevron: true,
    },
    {
      title: "In Progress",
      value: String(counts?.inProgress ?? 6),
      subtitle: "Under active adviser review",
      icon: "/images/dashboard/sync.svg",
      lineWidth: "w-[177px]",
      href: "/household?tab=In+Progress",
      hasChevron: true,
    },
    {
      title: "Not Started",
      value: String(counts?.notStarted ?? 6),
      subtitle: "Awaiting data intake & onboarding",
      icon: "/images/dashboard/discover.svg",
      lineWidth: "w-[177px]",
      href: "/household",
      hasChevron: true,
    },
  ];

  return (
    <div className="bg-white rounded-[12px] p-6 shadow-[0px_11px_9px_rgba(0,0,0,0.04)] select-none">
      {/* Title & FY Dropdown */}
      <div className="flex items-center justify-between">
        <h2 className="font-['Poppins',sans-serif] font-semibold text-[#0E2841] text-[20px] tracking-[-0.64px]">
          Review Status
        </h2>
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E2E8F0] text-[13px] text-[#4B5563] font-medium bg-white hover:bg-gray-50 cursor-pointer">
          <CalendarDays className="w-4 h-4 text-[#8C9BA8]" />
          <span>FY 2026</span>
          <ChevronDown className="w-3.5 h-3.5 text-[#8C9BA8]" />
        </div>
      </div>

      {/* Top Divider */}
      <div className="h-[1px] w-full bg-[#E2E8F0] my-4" />

      {/* 4 Status Cards */}
      <div className="space-y-3.5">
        {statusItems.map((item) => (
          <Link
            key={item.title}
            href={item.href}
            className="bg-[#F6F9FB] rounded-[12px] h-[86px] px-5 flex items-center justify-between transition-all hover:border hover:border-[#CBD5E1] block cursor-pointer group"
          >
            <div className="flex items-center gap-[18px]">
              <div className="bg-white border border-[#DCE4E8] shadow-[0px_4px_2px_rgba(0,0,0,0.05)] rounded-full size-[50px] flex items-center justify-center p-[5px] shrink-0">
                <Image
                  src={item.icon}
                  alt=""
                  width={24}
                  height={24}
                  className="size-[24px] object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-['Poppins',sans-serif] font-medium text-[#8B8585] text-[15px] sm:text-[16px] leading-tight">
                    {item.title}
                  </p>
                  <p className="font-['Poppins',sans-serif] font-extrabold text-[#8B8585] text-[14px]">
                    {item.value}
                  </p>
                </div>
                <div
                  className={`h-[1px] ${item.lineWidth} max-w-full bg-[#CBD5E1] my-1.5`}
                />
                <p className="font-['Poppins',sans-serif] font-normal text-[#8B8585] text-[13px] sm:text-[14px] leading-none truncate">
                  {item.subtitle}
                </p>
              </div>
            </div>

            {item.hasChevron && (
              <ChevronRight className="w-4 h-4 text-[#8C9BA8] group-hover:text-[#0E2841] transition-colors shrink-0" />
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
