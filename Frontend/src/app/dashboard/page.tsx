"use client";

import React, { useEffect, useState, useCallback } from "react";
import Sidebar from "@/components/dashboard/Sidebar";
import TopNav from "@/components/dashboard/TopNav";
import HouseholdCard from "@/components/dashboard/HouseholdCard";
import SearchCard from "@/components/dashboard/SearchCard";
import LoanMetrics from "@/components/dashboard/LoanMetrics";
import ReviewStatus from "@/components/dashboard/ReviewStatus";
import TotalPropertiesCard from "@/components/dashboard/TotalPropertiesCard";
import TotalPropertiesTable, {
  PropertyItem,
} from "@/components/dashboard/TotalPropertiesTable";
import LoanListModal, {
  LoanCategory,
  LoanItem,
} from "@/components/dashboard/LoanListModal";
import ScreenLoader from "@/components/ui/ScreenLoader";
import { fetchDashboardSummary } from "@/lib/api";

function parseCurrencyToNumber(val?: string): number {
  if (!val) return 0;
  const cleaned = val.replace(/[^0-9.]/g, "");
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

export default function DashboardPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [summary, setSummary] = useState<any>(null);
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [propertySearchQuery, setPropertySearchQuery] = useState("");
  const [totalPropertiesCount, setTotalPropertiesCount] = useState<number>(0);
  const [totalValuationStr, setTotalValuationStr] = useState<string>("$0");
  const [isLoanModalOpen, setIsLoanModalOpen] = useState(false);
  const [selectedLoanCategory, setSelectedLoanCategory] =
    useState<LoanCategory>("total");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    fetchDashboardSummary()
      .then((data: any) => {
        if (!isMounted || !data) return;
        setSummary(data);

        const propCount =
          typeof data.totalProperties === "number"
            ? data.totalProperties
            : Array.isArray(data.properties)
            ? data.properties.length
            : 0;
        setTotalPropertiesCount(propCount);

        const totalVal = Number(data.totalPropertyValue || 0);
        setTotalValuationStr(
          `$${Math.round(totalVal).toLocaleString("en-AU")}`
        );

        if (Array.isArray(data.properties)) {
          const mapped: PropertyItem[] = data.properties.map((p: any) => {
            const val = Number(p.currentValuation || 0);
            const rent = Number(p.weeklyRent || 0);
            return {
              id: p.id,
              propertyAddress: p.address || p.name || "Unknown Address",
              household: p.householdName || "Household",
              householdId: p.householdId,
              financialYear: p.financialYear || "FY 2026",
              valuation:
                val > 0 ? `$${Math.round(val).toLocaleString("en-AU")}` : "",
              marketRent:
                rent > 0 ? `$${Math.round(rent).toLocaleString("en-AU")}` : "",
            };
          });
          setProperties(mapped);
        }
      })
      .catch((err) => console.error("Failed to fetch dashboard summary:", err))
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handlePropertiesChange = useCallback((updatedRows: PropertyItem[]) => {
    setProperties(updatedRows);
    const totalVal = updatedRows.reduce(
      (sum, row) => sum + parseCurrencyToNumber(row.valuation),
      0
    );
    setTotalValuationStr(`$${Math.round(totalVal).toLocaleString("en-AU")}`);
  }, []);

  const handleOpenLoanCategory = (category: LoanCategory) => {
    setSelectedLoanCategory(category);
    setIsLoanModalOpen(true);
  };

  const loansList: LoanItem[] = Array.isArray(summary?.loans)
    ? summary.loans
    : [];

  return (
    <div className="h-screen w-full bg-white flex overflow-hidden select-none">
      {/* Sidebar */}
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Backdrop for mobile */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
        />
      )}

      {/* Main Content Area - scrollable with sticky header */}
      <div className="flex-1 flex flex-col h-screen overflow-y-auto min-w-0 bg-white">
        {/* Top Navigation Bar */}
        <TopNav onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        {/* Dashboard Body */}
        <main className="flex-1 px-6 sm:px-8 py-6 max-w-[1240px] w-full pb-16">
          {isLoading ? (
            <ScreenLoader
              variant="content"
              label="Loading Dashboard"
              sublabel="Fetching portfolio summary, loan metrics, and properties..."
            />
          ) : (
            <>
              {/* Page Heading */}
              <div className="mb-5">
                <h1 className="text-page-title">
                  Dashboard
                </h1>
              </div>

              {/* Top Row: Household Card + Total Properties Card + Search */}
              <div className="grid grid-cols-1 lg:grid-cols-12 xl:grid-cols-[1fr_407px] gap-6 items-center mb-7">
                <div className="lg:col-span-7 xl:col-span-1 grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <HouseholdCard totalHouseholds={summary?.totalHouseholds ?? 0} />
                  <TotalPropertiesCard
                    totalProperties={totalPropertiesCount}
                    totalValuation={totalValuationStr}
                  />
                </div>
                <div className="lg:col-span-5 xl:col-span-1 flex items-center">
                  <SearchCard
                    placeholder="Search household, property, loan..."
                    value={propertySearchQuery}
                    onChange={setPropertySearchQuery}
                  />
                </div>
              </div>

              {/* Main Grid: Loan Metrics (Left) & Review Status (Right) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 xl:grid-cols-[1fr_407px] gap-6 items-start mb-8">
                {/* Left Column: Loan Metrics (Clickable cards) */}
                <div className="lg:col-span-7 xl:col-span-1">
                  <LoanMetrics
                    metrics={summary?.loanMetrics}
                    onSelectCategory={handleOpenLoanCategory}
                  />
                </div>

                {/* Right Column: Review Status */}
                <div className="lg:col-span-5 xl:col-span-1">
                  <ReviewStatus
                    counts={summary?.reviewStatusCounts}
                    reviewStatusByYear={summary?.reviewStatusByYear}
                    availableFinancialYears={summary?.availableFinancialYears}
                  />
                </div>
              </div>

              {/* Row 3: Total Properties Table */}
              <TotalPropertiesTable
                totalCount={totalPropertiesCount}
                properties={properties}
                availableFinancialYears={summary?.availableFinancialYears}
                searchQuery={propertySearchQuery}
                onPropertiesChange={handlePropertiesChange}
              />
            </>
          )}
        </main>
      </div>

      {/* Full Interactive Loan Facilities Modal */}
      <LoanListModal
        isOpen={isLoanModalOpen}
        onClose={() => setIsLoanModalOpen(false)}
        initialCategory={selectedLoanCategory}
        loans={loansList}
      />
    </div>
  );
}
