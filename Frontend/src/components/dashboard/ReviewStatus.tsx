"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

interface ReviewCounts {
  totalHouseholds: number;
  completed: number;
  inProgress: number;
  notStarted: number;
}

interface ReviewStatusProps {
  counts?: ReviewCounts;
  reviewStatusByYear?: Record<string, ReviewCounts>;
  availableFinancialYears?: string[];
}

export default function ReviewStatus({
  counts,
  reviewStatusByYear,
  availableFinancialYears,
}: ReviewStatusProps) {
  const yearOptions = useMemo(() => {
    const base =
      availableFinancialYears && availableFinancialYears.length > 0
        ? availableFinancialYears
        : ["FY 2026", "FY 2025", "FY 2024"];
    return ["All FYs", ...base];
  }, [availableFinancialYears]);

  const defaultYear = useMemo(() => {
    if (availableFinancialYears?.includes("FY 2026")) return "FY 2026";
    if (availableFinancialYears && availableFinancialYears.length > 0) {
      return availableFinancialYears[0];
    }
    return "FY 2026";
  }, [availableFinancialYears]);

  const [selectedFy, setSelectedFy] = useState<string>(defaultYear);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedFy !== "All FYs" && !yearOptions.includes(selectedFy)) {
      setSelectedFy(defaultYear);
    }
  }, [yearOptions, defaultYear, selectedFy]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const activeCounts: ReviewCounts = useMemo(() => {
    if (selectedFy !== "All FYs" && reviewStatusByYear?.[selectedFy]) {
      return reviewStatusByYear[selectedFy];
    }
    return (
      counts ?? {
        totalHouseholds: 0,
        completed: 0,
        inProgress: 0,
        notStarted: 0,
      }
    );
  }, [selectedFy, reviewStatusByYear, counts]);

  const buildHref = (tab?: string) => {
    const params = new URLSearchParams();
    if (tab) params.set("tab", tab);
    if (selectedFy && selectedFy !== "All FYs") {
      params.set("fy", selectedFy);
    }
    const qs = params.toString();
    return qs ? `/household?${qs}` : "/household";
  };

  const statusItems = [
    {
      title: "Total Households",
      value: String(activeCounts.totalHouseholds),
      subtitle: "Total managed client accounts",
      icon: "/images/dashboard/house-chimney.svg",
      href: buildHref(),
      hasChevron: false,
    },
    {
      title: "Completed",
      value: String(activeCounts.completed),
      subtitle: "Reviews signed off & delivered",
      icon: "/images/dashboard/thumbs-up.svg",
      href: buildHref("Completed"),
      hasChevron: true,
    },
    {
      title: "In Progress",
      value: String(activeCounts.inProgress),
      subtitle: "Under active adviser review",
      icon: "/images/dashboard/sync.svg",
      href: buildHref("In Progress"),
      hasChevron: true,
    },
    {
      title: "Not Started",
      value: String(activeCounts.notStarted),
      subtitle: "Awaiting data intake & onboarding",
      icon: "/images/dashboard/discover.svg",
      href: buildHref("Not Started"),
      hasChevron: true,
    },
  ];

  return (
    <div className="bg-white rounded-[16px] p-6 shadow-[0px_8px_28px_rgba(14,40,65,0.06)] border border-[#F1F5F9] select-none">
      {/* Title & FY Dropdown */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-['Poppins',sans-serif] font-semibold text-[#0E2841] text-[18px] tracking-[-0.3px]">
          Review Status
        </h2>

        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#D8E0E8] text-[13px] text-[#0E2841] font-medium bg-white hover:bg-[#F8FAFC] cursor-pointer transition-colors"
          >
            <img
              src="/images/dashboard/calendar.png"
              alt=""
              aria-hidden="true"
              className="w-4 h-4 object-contain shrink-0"
            />
            <span>{selectedFy}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#0E2841]/70 transition-transform ${
                dropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {dropdownOpen && (
            <div className="absolute right-0 mt-1.5 w-[132px] bg-white border border-[#E2E8F0] rounded-[10px] shadow-[0px_10px_24px_rgba(14,40,65,0.12)] py-1 z-30">
              {yearOptions.map((fy) => (
                <button
                  key={fy}
                  type="button"
                  onClick={() => {
                    setSelectedFy(fy);
                    setDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-[13px] font-['Poppins',sans-serif] transition-colors cursor-pointer ${
                    selectedFy === fy
                      ? "bg-[#EBF4FF] text-[#0E2841] font-semibold"
                      : "text-[#475569] hover:bg-[#F8FAFC]"
                  }`}
                >
                  {fy}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 4 Status Cards */}
      <div className="space-y-3 mt-5">
        {statusItems.map((item) => (
          <Link
            key={item.title}
            href={item.href}
            className="bg-[#F7F9FB] border border-[#E6EDF4] hover:bg-gradient-to-r hover:from-[#E7F1FE] hover:to-[#CCE2FD] hover:border-[#9AC2EE] hover:shadow-[0px_4px_14px_rgba(59,130,246,0.10)] rounded-[12px] px-4 py-3.5 flex items-center justify-between gap-3 transition-all duration-200 cursor-pointer group"
          >
            <div className="flex items-center gap-[15px] min-w-0 flex-1">
              <div className="bg-white border border-[#E5EBF0] shadow-[0px_2px_6px_rgba(14,40,65,0.05)] rounded-full size-[46px] flex items-center justify-center shrink-0">
                <Image
                  src={item.icon}
                  alt=""
                  width={22}
                  height={22}
                  className="size-[22px] object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-['Poppins',sans-serif] font-medium text-[#0E2841] text-[14.5px] leading-tight truncate">
                  {item.title}
                </p>
                <p className="font-['Poppins',sans-serif] font-extrabold text-[#0E2841] text-[14px] mt-1 leading-none">
                  {item.value}
                </p>
                <div className="h-[1px] w-full max-w-[205px] bg-[#DCE4EC] my-1.5" />
                <p className="font-['Poppins',sans-serif] font-normal text-[#64748B] text-[12px] leading-tight truncate">
                  {item.subtitle}
                </p>
              </div>
            </div>

            {item.hasChevron && (
              <img
                src="/images/dashboard/chevron-right.png"
                alt=""
                aria-hidden="true"
                className="w-[7px] h-[12px] object-contain shrink-0 opacity-85 group-hover:translate-x-0.5 transition-transform"
              />
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
