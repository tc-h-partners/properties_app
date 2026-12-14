"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  fetchHouseholds,
  getActiveHouseholdInfo,
  setActiveHouseholdInfo,
} from "@/lib/api";

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  activeSubItemLabel?: string;
}

export default function Sidebar({
  isOpen = true,
  onClose,
  activeSubItemLabel,
}: SidebarProps) {
  const pathname = usePathname();
  const isHouseholdActive =
    pathname.startsWith("/household") || pathname.startsWith("/review");
  const isDashboardActive = pathname === "/dashboard";
  const isSettingsActive = pathname.startsWith("/settings");

  const [householdOpen, setHouseholdOpen] = useState(true);
  const [activeHousehold, setActiveHousehold] = useState<{
    id: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    const syncActive = () => {
      const stored = getActiveHouseholdInfo();
      if (stored) {
        setActiveHousehold(stored);
      }
    };
    syncActive();
    window.addEventListener("cfo-household-changed", syncActive);

    fetchHouseholds()
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          const current = getActiveHouseholdInfo();
          const matched = current
            ? list.find((h) => h.id === current.id) || list[0]
            : list[0];
          setActiveHousehold({
            id: matched.id,
            name: matched.householdName,
          });
          if (!current) {
            setActiveHouseholdInfo(matched.id, matched.householdName);
          }
        }
      })
      .catch(() => {});

    return () => {
      window.removeEventListener("cfo-household-changed", syncActive);
    };
  }, []);

  const displayHouseholdName = activeHousehold?.name || "Households";
  const subLabel =
    activeSubItemLabel ||
    (pathname.startsWith("/review")
      ? `${displayHouseholdName} -\nReview Workspace`
      : displayHouseholdName);

  const subHref = activeHousehold?.id
    ? `/household/${activeHousehold.id}`
    : "/household";

  return (
    <aside
      className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[230px] lg:w-[clamp(210px,16vw,260px)] bg-[#0E2841] shadow-[1px_0px_0px_0px_#DEE1EB] text-white flex flex-col justify-between py-[27px] px-[clamp(16px,1.5vw,22px)] transition-transform duration-200 select-none shrink-0 overflow-y-auto ${
        isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
      }`}
    >
      {/* Top Section: Logo & Navigation */}
      <div className="flex flex-col gap-[42px]">
        {/* Top Logo */}
        <div className="flex items-center justify-center">
          <Link href="/dashboard" className="block w-full max-w-[176px]">
            <img
              src="/images/logo-cfo.svg"
              alt="Property Investor CFO"
              width={176}
              height={37}
              className="w-full h-auto max-h-[37px] opacity-100 object-contain"
            />
          </Link>
        </div>

        {/* Navigation Items */}
        <nav className="flex flex-col gap-4">
          {/* Dashboard Item */}
          <Link
            href="/dashboard"
            onClick={onClose}
            className={`flex items-center gap-[14px] px-[12px] py-[11px] rounded-[8px] w-full transition-colors ${
              isDashboardActive
                ? "bg-[rgba(255,255,255,0.1)] text-white"
                : "text-white/90 hover:text-white hover:bg-white/5"
            }`}
          >
            <img
              src="/images/sidebar/dashboard.svg"
              alt=""
              className="w-[24px] h-[24px] shrink-0 object-contain"
            />
            <span className="font-[family-name:var(--font-inter),'Inter',sans-serif] font-medium text-[15px] xl:text-[16px] leading-[1.4] tracking-normal text-white whitespace-nowrap">
              Dashboard
            </span>
          </Link>

          {/* Household Dropdown Item */}
          <div className="flex flex-col">
            <div
              className={`flex items-center justify-between px-[12px] py-[11px] rounded-[8px] w-full cursor-pointer transition-colors ${
                isHouseholdActive
                  ? "bg-[rgba(255,255,255,0.1)] text-white"
                  : "text-white/90 hover:text-white hover:bg-white/5"
              }`}
            >
              <Link
                href="/household"
                onClick={onClose}
                className="flex items-center gap-[14px] flex-1 min-w-0"
              >
                <img
                  src="/images/sidebar/household.svg"
                  alt=""
                  className="w-[24px] h-[24px] shrink-0 object-contain"
                />
                <span className="font-[family-name:var(--font-inter),'Inter',sans-serif] font-medium text-[15px] xl:text-[16px] leading-[1.4] tracking-normal text-white whitespace-nowrap">
                  Household
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setHouseholdOpen(!householdOpen)}
                className="p-0.5 cursor-pointer shrink-0"
                aria-label="Toggle household submenu"
              >
                <img
                  src="/images/sidebar/chevron-down.svg"
                  alt=""
                  className={`w-[17px] h-[17px] object-contain transition-transform duration-200 ${
                    householdOpen ? "rotate-0" : "-rotate-90"
                  }`}
                />
              </button>
            </div>

            {/* Nested Sub-item: Active Household from DB */}
            {householdOpen && activeHousehold && (
              <div className="mt-3 pl-[11px]">
                <Link
                  href={subHref}
                  onClick={onClose}
                  className="bg-[rgba(255,255,255,0.2)] hover:bg-[rgba(255,255,255,0.28)] flex items-center gap-[10px] min-h-[58px] px-[14px] py-[10px] rounded-[12px] w-full transition-colors"
                >
                  <img
                    src="/images/sidebar/users-group.svg"
                    alt=""
                    className="w-[24px] h-[24px] shrink-0 object-contain"
                  />
                  <span className="font-[family-name:var(--font-inter),'Inter',sans-serif] font-medium text-[12px] leading-[1.4] tracking-normal text-white whitespace-pre-line">
                    {subLabel}
                  </span>
                </Link>
              </div>
            )}
          </div>

          {/* System Settings Item */}
          <Link
            href="/settings"
            onClick={onClose}
            className={`flex items-center gap-[14px] px-[12px] py-[11px] rounded-[8px] w-full transition-colors ${
              isSettingsActive
                ? "bg-[rgba(255,255,255,0.1)] text-white"
                : "text-white/90 hover:text-white hover:bg-white/5"
            }`}
          >
            <img
              src="/images/sidebar/settings.svg"
              alt=""
              className="w-[24px] h-[24px] shrink-0 object-contain"
            />
            <span className="font-[family-name:var(--font-inter),'Inter',sans-serif] font-medium text-[15px] xl:text-[16px] leading-[1.4] tracking-normal text-white whitespace-nowrap">
              System Settings
            </span>
          </Link>
        </nav>
      </div>

      {/* Bottom Section: tc&h Partners Logo */}
      <div className="pt-6 flex flex-col items-center">
        <img
          src="/images/logo-tch-partners.svg"
          alt="tc&h Partners"
          width={117}
          height={70}
          className="w-[116.67px] h-[70px] opacity-100 object-contain"
        />
      </div>
    </aside>
  );
}
