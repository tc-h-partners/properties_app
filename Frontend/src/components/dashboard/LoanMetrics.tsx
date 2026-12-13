"use client";

import React from "react";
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
    onSelectCategory?.(category);
  };

  const getCardClasses = () => {
    return [
      "relative rounded-[12px] px-[20px] py-[15px] min-h-[96px] flex items-center gap-[15px] transition-all duration-200 cursor-pointer group active:scale-[0.99]",
      "bg-[#F6F9FB] border border-transparent",
      "hover:bg-gradient-to-r hover:from-[#E7F1FE] hover:to-[#CCE2FD] hover:border-[#9AC2EE] hover:shadow-[0px_4px_14px_rgba(59,130,246,0.10)]",
    ].join(" ");
  };

  return (
    <div className="bg-white rounded-[16px] p-6 shadow-[0px_8px_28px_rgba(14,40,65,0.06)] border border-[#F1F5F9] select-none">
      {/* Title */}
      <div className="flex items-center justify-between">
        <h2 className="text-section-heading">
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
          className={getCardClasses()}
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
            <p className="text-metric-label truncate">
              Total Loan
            </p>
            <p className="text-metric-value mt-1">
              {formatCurrency(totalLoan)}
            </p>
            <div className="h-[1px] w-[110px] max-w-full bg-[#DCE4EC] my-2" />
            <p className="text-metric-subtitle truncate">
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
          className={getCardClasses()}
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
            <p className="text-metric-label truncate">
              TC&amp;H Loans
            </p>
            <p className="text-metric-value mt-1">
              {formatCurrency(tchLoans)}
            </p>
            <div className="h-[1px] w-[110px] max-w-full bg-[#DCE4EC] my-2" />
            <p className="text-metric-subtitle truncate">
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
          className={getCardClasses()}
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
            <p className="text-metric-label truncate">
              Household Loans(Not TC&amp;H)
            </p>
            <p className="text-metric-value mt-1">
              {formatCurrency(nonTchLoans)}
            </p>
            <div className="h-[1px] w-[110px] max-w-full bg-[#DCE4EC] my-2" />
            <p className="text-metric-subtitle truncate">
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
          className={getCardClasses()}
          title="Click to view loans by settlement & maturity dates"
        >
          <div className="bg-white border border-[#E5EBF0] shadow-[0px_2px_6px_rgba(14,40,65,0.05)] rounded-full size-[46px] flex items-center justify-center shrink-0">
            <Image
              src="/images/dashboard/settlement-calendar.svg"
              alt=""
              width={22}
              height={22}
              className="size-[22px] object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-metric-label truncate">
              Loans Settlement Date
            </p>
            <p className="text-metric-value mt-1">
              {formatCurrency(settlementDateAmount)}
            </p>
            <div className="h-[1px] w-[110px] max-w-full bg-[#DCE4EC] my-2" />
            <p className="text-metric-subtitle truncate">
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
          className={getCardClasses()}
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
            <p className="text-metric-label truncate">
              Fixed Rate Expiry (6 months)
            </p>
            <p className="text-metric-value mt-1">
              {formatCurrency(fixedExpiryAmount)}
            </p>
            <div className="h-[1px] w-[150px] max-w-full bg-[#DCE4EC] my-2" />
            <p className="text-metric-subtitle truncate">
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
          className={getCardClasses()}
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
            <p className="text-metric-label truncate">
              IO Expiry (6 months)
            </p>
            <p className="text-metric-value mt-1">
              {formatCurrency(ioExpiryAmount)}
            </p>
            <div className="h-[1px] w-[110px] max-w-full bg-[#DCE4EC] my-2" />
            <p className="text-metric-subtitle truncate">
              {ioExpiryCount} in immediate 6-mo window
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
