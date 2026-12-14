"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";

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
    return ["All FY", ...base];
  }, [availableFinancialYears]);

  const [selectedFy, setSelectedFy] = useState<string>("All FY");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedFy !== "All FY" && !yearOptions.includes(selectedFy)) {
      setSelectedFy("All FY");
    }
  }, [yearOptions, selectedFy]);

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
    if (selectedFy !== "All FY" && reviewStatusByYear?.[selectedFy]) {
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
    if (selectedFy && selectedFy !== "All FY") {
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
    <div className="bg-white rounded-[12px] px-[20px] pt-[18px] pb-[16px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] border border-[#F1F5F9] w-full min-h-[480px] select-none">
      {/* Title & FY Dropdown */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-section-heading leading-none">
          Review Status
        </h2>

        <div className="relative shrink-0" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            className="w-[129px] h-[40px] flex items-center justify-between gap-1.5 px-3 rounded-[10px] border-[0.8px] border-[#A9B6CA] text-[14px] text-[#515C67] font-normal bg-[#F9FBFF] hover:bg-[#F1F6FF] cursor-pointer transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              <img
                src="/images/dashboard/calendar.png"
                alt=""
                aria-hidden="true"
                className="w-4 h-4 object-contain shrink-0"
              />
              <span className="truncate">{selectedFy}</span>
            </span>
            <img
              src="/images/ui/dropdown-chevron.svg"
              alt=""
              aria-hidden="true"
              width={12}
              height={7}
              className={`w-[12px] h-[7px] shrink-0 object-contain transition-transform ${
                dropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {dropdownOpen && (
            <div className="absolute right-0 mt-1.5 w-[129px] bg-white border border-[#E2E8F0] rounded-[10px] shadow-[0px_10px_24px_rgba(14,40,65,0.12)] py-1 z-30">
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

      {/* Header Divider */}
      <div className="h-[1px] w-full bg-[#EEF2F6] mt-3.5 mb-4" />

      {/* 4 Status Cards */}
      <div className="space-y-[14px]">
        {statusItems.map((item) => (
          <Link
            key={item.title}
            href={item.href}
            className="bg-[#F7F9FB] border border-[#E6EDF4] hover:bg-gradient-to-r hover:from-[#E7F1FE] hover:to-[#CCE2FD] hover:border-[#9AC2EE] hover:shadow-[0px_4px_14px_rgba(59,130,246,0.10)] rounded-[10px] px-[14px] py-[14px] flex items-center justify-between gap-2 transition-all duration-200 cursor-pointer group"
          >
            <div className="flex items-center gap-[14px] min-w-0 flex-1">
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
                <p className="text-metric-label">
                  {item.title}
                </p>
                <p className="text-metric-value mt-1">
                  {item.value}
                </p>
                <div className="h-[1px] w-full max-w-[205px] bg-[#E5EBF0] my-2" />
                <p className="text-metric-subtitle">
                  {item.subtitle}
                </p>
              </div>
            </div>

            {item.hasChevron && (
              <Image
                src="/images/dashboard/open-status.svg"
                alt=""
                aria-hidden="true"
                width={20}
                height={20}
                className="w-[20px] h-[20px] object-contain shrink-0 group-hover:translate-x-0.5 transition-transform"
              />
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
