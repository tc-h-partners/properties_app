"use client";

import React, { useState } from "react";
import Image from "next/image";
import { LoanCategory } from "./LoanListModal";

interface LoanMetricsProps {
  metrics?: {
    totalLoan: number;
    tchLoans: number;
    tchPortfolioPct: number;
    nonTchLoans: number;
    nonTchPortfolioPct: number;
    fixedExpiryAmount: number;
    fixedExpiryLender: string;
    ioExpiryAmount: number;
    ioExpiryCount: number;
    settlementDateAmount?: number;
    settlementDateCount?: number;
    settlementDateNearest?: string;
  };
  onSelectCategory?: (category: LoanCategory) => void;
}

function formatCurrency(val?: number) {
  const num = Number(val || 0);
  return `$${num.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;
}

export default function LoanMetrics({
  metrics,
  onSelectCategory,
}: LoanMetricsProps) {
  const [selectedCategory, setSelectedCategory] = useState<LoanCategory>("total");

  const totalLoan = metrics?.totalLoan ?? 0;
  const tchLoans = metrics?.tchLoans ?? 0;
  const tchPct = metrics?.tchPortfolioPct ?? 0;
  const nonTchLoans = metrics?.nonTchLoans ?? 0;
  const nonTchPct = metrics?.nonTchPortfolioPct ?? 0;
  const fixedExpiryAmount = metrics?.fixedExpiryAmount ?? 0;
  const fixedExpiryLender = metrics?.fixedExpiryLender || "None in window";
  const ioExpiryAmount = metrics?.ioExpiryAmount ?? 0;
  const ioExpiryCount = metrics?.ioExpiryCount ?? 0;
  const settlementDateAmount = metrics?.settlementDateAmount ?? 0;
  const settlementDateCount = metrics?.settlementDateCount ?? 0;
  const settlementDateNearest = metrics?.settlementDateNearest || "----";

  const handleSelect = (category: LoanCategory) => {
    setSelectedCategory(category);
    onSelectCategory?.(category);
  };

  const getCardClasses = (category: LoanCategory) => {
    const isActive = selectedCategory === category;
    return [
      "relative rounded-[12px] px-4 py-4 flex items-center gap-[15px] transition-all duration-150 cursor-pointer group active:scale-[0.99]",
      isActive
        ? "bg-[#EBF4FF] border border-[#5B9BD5] shadow-[0px_2px_10px_rgba(59,130,246,0.08)]"
        : "bg-[#F7F9FB] border border-transparent hover:bg-[#EBF4FF]/60 hover:border-[#93C5FD]",
    ].join(" ");
  };

  return (
    <div className="bg-white rounded-[16px] p-6 shadow-[0px_8px_28px_rgba(14,40,65,0.06)] border border-[#F1F5F9] select-none">
      {/* Title */}
      <div className="flex items-center justify-between">
        <h2 className="font-['Poppins',sans-serif] font-semibold text-[#0E2841] text-[18px] tracking-[-0.3px]">
          Loan Metrics
        </h2>
      </div>

      {/* Top Divider */}
      <div className="h-[1px] w-full bg-[#EEF2F6] my-4" />

      {/* Row 1: Total Loan & TC&H Loans */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Card 1: Total Loan */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => handleSelect("total")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleSelect("total");
            }
          }}
          className={getCardClasses("total")}
          title="Click to view all loan facilities"
        >
          <div className="bg-white border border-[#E5EBF0] shadow-[0px_2px_6px_rgba(14,40,65,0.05)] rounded-full size-[46px] flex items-center justify-center shrink-0">
            <Image
              src="/images/dashboard/loan.svg"
              alt=""
              width={22}
              height={22}
              className="size-[22px] object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-['Poppins',sans-serif] font-medium text-[#0E2841] text-[14.5px] leading-tight truncate">
              Total Loan
            </p>
            <p className="font-['Poppins',sans-serif] font-extrabold text-[#0E2841] text-[15px] mt-1.5 leading-none">
              {formatCurrency(totalLoan)}
            </p>
            <div className="h-[1px] w-[110px] max-w-full bg-[#DCE4EC] my-2" />
            <p className="font-['Poppins',sans-serif] font-normal text-[#64748B] text-[12.5px] leading-none truncate">
              100% of Debt
            </p>
          </div>
        </div>

        {/* Card 2: TC&H Loans */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => handleSelect("tch")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleSelect("tch");
            }
          }}
          className={getCardClasses("tch")}
          title="Click to view TC&H loan facilities"
        >
          <div className="bg-white border border-[#E5EBF0] shadow-[0px_2px_6px_rgba(14,40,65,0.05)] rounded-full size-[46px] flex items-center justify-center shrink-0">
            <Image
              src="/images/dashboard/loan.svg"
              alt=""
              width={22}
              height={22}
              className="size-[22px] object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-['Poppins',sans-serif] font-medium text-[#0E2841] text-[14.5px] leading-tight truncate">
              TC&amp;H Loans
            </p>
            <p className="font-['Poppins',sans-serif] font-extrabold text-[#0E2841] text-[15px] mt-1.5 leading-none">
              {formatCurrency(tchLoans)}
            </p>
            <div className="h-[1px] w-[110px] max-w-full bg-[#DCE4EC] my-2" />
            <p className="font-['Poppins',sans-serif] font-normal text-[#64748B] text-[12.5px] leading-none truncate">
              {tchPct}% Portfolio
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: Household Loans (Not TC&H) & Loans Settlement Date */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-3.5">
        {/* Card 3: Household Loans (Not TC&H) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => handleSelect("non-tch")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleSelect("non-tch");
            }
          }}
          className={getCardClasses("non-tch")}
          title="Click to view external non-TC&H household loans"
        >
          <div className="bg-white border border-[#E5EBF0] shadow-[0px_2px_6px_rgba(14,40,65,0.05)] rounded-full size-[46px] flex items-center justify-center shrink-0">
            <Image
              src="/images/dashboard/mortgage.svg"
              alt=""
              width={22}
              height={22}
              className="size-[22px] object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-['Poppins',sans-serif] font-medium text-[#0E2841] text-[14.5px] leading-tight truncate">
              Household Loans(Not TC&amp;H)
            </p>
            <p className="font-['Poppins',sans-serif] font-extrabold text-[#0E2841] text-[15px] mt-1.5 leading-none">
              {formatCurrency(nonTchLoans)}
            </p>
            <div className="h-[1px] w-[110px] max-w-full bg-[#DCE4EC] my-2" />
            <p className="font-['Poppins',sans-serif] font-normal text-[#64748B] text-[12.5px] leading-none truncate">
              {nonTchPct}% Portfolio
            </p>
          </div>
        </div>

        {/* Card 4: Loans Settlement Date */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => handleSelect("settlement")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleSelect("settlement");
            }
          }}
          className={getCardClasses("settlement")}
          title="Click to view loans by settlement & maturity dates"
        >
          <div className="bg-white border border-[#E5EBF0] shadow-[0px_2px_6px_rgba(14,40,65,0.05)] rounded-full size-[46px] flex items-center justify-center shrink-0">
            <img
              src="/images/dashboard/calendar.png"
              alt=""
              aria-hidden="true"
              className="size-[20px] object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-['Poppins',sans-serif] font-medium text-[#0E2841] text-[14.5px] leading-tight truncate">
              Loans Settlement Date
            </p>
            <p className="font-['Poppins',sans-serif] font-extrabold text-[#0E2841] text-[15px] mt-1.5 leading-none">
              {formatCurrency(settlementDateAmount)}
            </p>
            <div className="h-[1px] w-[110px] max-w-full bg-[#DCE4EC] my-2" />
            <p className="font-['Poppins',sans-serif] font-normal text-[#64748B] text-[12.5px] leading-none truncate">
              {settlementDateCount} in portfolio · {settlementDateNearest}
            </p>
          </div>
        </div>
      </div>

      {/* Middle Divider */}
      <div className="h-[1px] w-full bg-[#EEF2F6] my-4" />

      {/* Row 3: Fixed Rate Expiry & IO Expiry */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Card 5: Fixed Rate Expiry */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => handleSelect("fixed-expiry")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleSelect("fixed-expiry");
            }
          }}
          className={getCardClasses("fixed-expiry")}
          title="Click to view loans with fixed rate expiring in 6 months"
        >
          <div className="bg-white border border-[#E5EBF0] shadow-[0px_2px_6px_rgba(14,40,65,0.05)] rounded-full size-[46px] flex items-center justify-center shrink-0">
            <Image
              src="/images/dashboard/timer.svg"
              alt=""
              width={22}
              height={22}
              className="size-[22px] object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-['Poppins',sans-serif] font-medium text-[#0E2841] text-[14.5px] leading-tight truncate">
              Fixed Rate Expiry (6 months)
            </p>
            <p className="font-['Poppins',sans-serif] font-extrabold text-[#0E2841] text-[15px] mt-1.5 leading-none">
              {formatCurrency(fixedExpiryAmount)}
            </p>
            <div className="h-[1px] w-[150px] max-w-full bg-[#DCE4EC] my-2" />
            <p className="font-['Poppins',sans-serif] font-normal text-[#64748B] text-[12.5px] leading-none truncate">
              {fixedExpiryLender}
            </p>
          </div>
        </div>

        {/* Card 6: IO Expiry */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => handleSelect("io-expiry")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleSelect("io-expiry");
            }
          }}
          className={getCardClasses("io-expiry")}
          title="Click to view loans with interest-only expiring in 6 months"
        >
          <div className="bg-white border border-[#E5EBF0] shadow-[0px_2px_6px_rgba(14,40,65,0.05)] rounded-full size-[46px] flex items-center justify-center shrink-0">
            <Image
              src="/images/dashboard/gauge.svg"
              alt=""
              width={22}
              height={22}
              className="size-[22px] object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-['Poppins',sans-serif] font-medium text-[#0E2841] text-[14.5px] leading-tight truncate">
              IO Expiry (6 months)
            </p>
            <p className="font-['Poppins',sans-serif] font-extrabold text-[#0E2841] text-[15px] mt-1.5 leading-none">
              {formatCurrency(ioExpiryAmount)}
            </p>
            <div className="h-[1px] w-[110px] max-w-full bg-[#DCE4EC] my-2" />
            <p className="font-['Poppins',sans-serif] font-normal text-[#64748B] text-[12.5px] leading-none truncate">
              {ioExpiryCount} in immediate 6-mo window
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
