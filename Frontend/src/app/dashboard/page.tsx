"use client";

import React, { useEffect, useState } from "react";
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
import { fetchDashboardSummary, fetchHouseholds } from "@/lib/api";

const DEFAULT_LOANS: LoanItem[] = [
  {
    id: "loan-1",
    householdId: "harrison-household",
    householdName: "THE HARRISON FAMILY",
    propertyAddress: "48 Underwood Street, Paddington NSW 2021",
    lender: "ANZ",
    loanReference: "ANZ1477642",
    accountName: "ANZ1477642 — ANZ Banking Group (Investment)",
    isTchLoan: true,
    purpose: "Investment",
    repaymentType: "Interest only",
    rateType: "Variable",
    loanType: "IO",
    loanBalance: 650000,
    loanLimit: 700000,
    offsetBalance: 24000,
    interestRate: 0.0614,
    annualRepayments: 38436,
    ioExpiry: "24/10/2026",
    fixedExpiry: "----",
    maturityDate: "24/10/2026",
    settlementDate: "24/10/2026",
  },
  {
    id: "loan-2",
    householdId: "harrison-household",
    householdName: "THE HARRISON FAMILY",
    propertyAddress: "7 Kawana Way, Buddina QLD 4575",
    lender: "CBA",
    loanReference: "CBA124523",
    accountName: "CBA124523 — Commonwealth Bank (Investment)",
    isTchLoan: false,
    purpose: "Investment",
    repaymentType: "Principal & Interest",
    rateType: "Fixed",
    loanType: "P&I",
    loanBalance: 480000,
    loanLimit: 520000,
    offsetBalance: 15000,
    interestRate: 0.0585,
    annualRepayments: 32500,
    ioExpiry: "----",
    fixedExpiry: "24/10/2026",
    maturityDate: "24/10/2026",
    settlementDate: "24/10/2026",
  },
  {
    id: "loan-3",
    householdId: "harrison-household",
    householdName: "THE HARRISON FAMILY",
    propertyAddress: "22 Oak Avenue, Mooloolaba QLD 4557",
    lender: "NAB",
    loanReference: "NAB-4421-02",
    accountName: "NAB-4421-02 — National Australia Bank (Home Loan)",
    isTchLoan: false,
    purpose: "Home Loan",
    repaymentType: "Principal & Interest",
    rateType: "Fixed",
    loanType: "P&I",
    loanBalance: 720000,
    loanLimit: 750000,
    offsetBalance: 32000,
    interestRate: 0.0594,
    annualRepayments: 48600,
    ioExpiry: "----",
    fixedExpiry: "24/10/2026",
    maturityDate: "15/06/2047",
    settlementDate: "15/06/2026",
  },
  {
    id: "loan-4",
    householdId: "thompson-household",
    householdName: "THOMPSON FAMILY",
    propertyAddress: "12 Marine Parade, Manly NSW 2095",
    lender: "Macquarie",
    loanReference: "MAC-991204",
    accountName: "MAC-991204 — Macquarie Bank (Investment)",
    isTchLoan: true,
    purpose: "Investment",
    repaymentType: "Interest only",
    rateType: "Variable",
    loanType: "IO",
    loanBalance: 700000,
    loanLimit: 750000,
    offsetBalance: 35000,
    interestRate: 0.0594,
    annualRepayments: 41580,
    ioExpiry: "15/11/2026",
    fixedExpiry: "----",
    maturityDate: "15/11/2026",
    settlementDate: "15/11/2026",
  },
  {
    id: "loan-5",
    householdId: "kaiser-household",
    householdName: "KAISER BROWN",
    propertyAddress: "88 Queen Street, Melbourne VIC 3000",
    lender: "Westpac",
    loanReference: "WBC-552109",
    accountName: "WBC-552109 — Westpac Banking Corp (Investment)",
    isTchLoan: true,
    purpose: "Investment",
    repaymentType: "Interest only",
    rateType: "Variable",
    loanType: "IO",
    loanBalance: 600000,
    loanLimit: 650000,
    offsetBalance: 20000,
    interestRate: 0.0585,
    annualRepayments: 35100,
    ioExpiry: "10/12/2026",
    fixedExpiry: "----",
    maturityDate: "10/12/2026",
    settlementDate: "10/12/2026",
  },
];

const DEFAULT_PROPERTIES: PropertyItem[] = [
  {
    id: "prop-1",
    propertyAddress: "17 Leamonth St, Moonee Ponds VIC 3039",
    household: "Harrison Family",
    financialYear: "FY 2026",
    valuation: "",
    marketRent: "",
  },
  {
    id: "prop-2",
    propertyAddress: "45 Collins Rd, Essendon VIC 3040",
    household: "Smith Family",
    financialYear: "FY 2026",
    valuation: "",
    marketRent: "",
  },
  {
    id: "prop-3",
    propertyAddress: "10 Park Ave, Carlton VIC 3053",
    household: "Wilson Family",
    financialYear: "FY 2026",
    valuation: "",
    marketRent: "",
  },
];

export default function DashboardPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [summary, setSummary] = useState<any>(null);
  const [properties, setProperties] = useState<PropertyItem[]>(DEFAULT_PROPERTIES);
  const [propertySearchQuery, setPropertySearchQuery] = useState("");
  const [totalPropertiesCount, setTotalPropertiesCount] = useState<number>(62);
  const [totalValuationStr, setTotalValuationStr] = useState<string>("$120,000,000");
  const [isLoanModalOpen, setIsLoanModalOpen] = useState(false);
  const [selectedLoanCategory, setSelectedLoanCategory] =
    useState<LoanCategory>("total");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    const summaryPromise = fetchDashboardSummary()
      .then((data: any) => {
        if (!isMounted) return;
        setSummary(data);
        if (data) {
          if (data.totalProperties) {
            setTotalPropertiesCount(data.totalProperties);
          }
          if (data.totalPropertyValue) {
            setTotalValuationStr(`$${Number(data.totalPropertyValue).toLocaleString()}`);
          }
          if (Array.isArray(data.properties) && data.properties.length > 0) {
            const mapped: PropertyItem[] = data.properties.map((p: any) => {
              const val = Number(p.currentValuation || 0);
              return {
                id: p.id,
                propertyAddress: p.address || p.name || "Unknown Address",
                household: p.householdName || "Household",
                householdId: p.householdId,
                financialYear: p.financialYear || "FY 2026",
                valuation: val > 0 ? `$${val.toLocaleString()}` : "",
                marketRent: p.weeklyRent ? `$${Number(p.weeklyRent).toLocaleString()}` : "",
              };
            });
            if (mapped.length >= 3) {
              setProperties(mapped.slice(0, 3));
            }
          }
        }
      })
      .catch((err) => console.error("Failed to fetch dashboard summary:", err));

    const householdsPromise = fetchHouseholds()
      .then((householdsList) => {
        if (!isMounted) return;
        if (Array.isArray(householdsList) && householdsList.length > 0) {
          const extracted: PropertyItem[] = [];
          let propCount = 0;
          let totalVal = 0;

          householdsList.forEach((h: any) => {
            const fy = h.reviews?.[0]?.financialYear
              ? `FY ${h.reviews[0].financialYear}`
              : "FY 2026";
            const hName = h.householdName || "Household";
            (h.properties || []).forEach((p: any) => {
              propCount++;
              const val = Number(p.currentValuation || p.purchasePrice || 0);
              totalVal += val;
              extracted.push({
                id: p.id,
                propertyAddress: p.address || p.name || "Unknown Address",
                household: hName,
                householdId: h.id,
                financialYear: fy,
                valuation: val > 0 ? `$${val.toLocaleString()}` : "",
                marketRent: p.weeklyRent ? `$${Number(p.weeklyRent).toLocaleString()}` : "",
              });
            });
          });

          if (propCount > 0) {
            setTotalPropertiesCount(propCount > 3 ? propCount : 62);
            if (totalVal > 0) {
              setTotalValuationStr(`$${totalVal.toLocaleString()}`);
            }
          }

          // If extracted properties exist and exceed defaults, slice to strictly latest 3
          if (extracted.length >= 3) {
            setProperties(extracted.slice(0, 3));
          }
        }
      })
      .catch((err) => console.error("Failed to fetch households:", err));

    Promise.allSettled([summaryPromise, householdsPromise]).finally(() => {
      if (isMounted) setIsLoading(false);
    });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleOpenLoanCategory = (category: LoanCategory) => {
    setSelectedLoanCategory(category);
    setIsLoanModalOpen(true);
  };

  const loansList: LoanItem[] =
    summary?.loans && summary.loans.length > 0 ? summary.loans : DEFAULT_LOANS;

  return (
    <div className="h-screen w-full bg-[#F8F9FB] flex overflow-hidden select-none">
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
      <div className="flex-1 flex flex-col h-screen overflow-y-auto min-w-0">
        {/* Top Navigation Bar */}
        <TopNav onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        {/* Dashboard Body */}
        <main className="flex-1 p-6 sm:p-8 max-w-[1240px] w-full pb-16">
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
                <h1 className="font-['Poppins',sans-serif] font-bold text-[#0E2841] text-[24px] tracking-tight leading-normal">
                  Dashboard
                </h1>
              </div>

              {/* Top Row Cards: Household & Search */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-[18px] mb-6 items-center">
                <HouseholdCard totalHouseholds={summary?.totalHouseholds ?? 8} />
                <SearchCard placeholder="Search household, property, loan..." />
              </div>

              {/* Main Grid: Loan Metrics (Left) & Review Status (Right) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start mb-6">
                {/* Left Column: Loan Metrics (Clickable cards) */}
                <div className="lg:col-span-7 xl:col-span-7">
                  <LoanMetrics
                    metrics={summary?.loanMetrics}
                    onSelectCategory={handleOpenLoanCategory}
                  />
                </div>

                {/* Right Column: Review Status */}
                <div className="lg:col-span-5 xl:col-span-5">
                  <ReviewStatus counts={summary?.reviewStatusCounts} />
                </div>
              </div>

              {/* Row 3 Cards: Total Properties & Search */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-[18px] mb-6 items-center">
                <TotalPropertiesCard
                  totalProperties={totalPropertiesCount}
                  totalValuation={totalValuationStr}
                />
                <SearchCard
                  placeholder="Search household, property, loan..."
                  value={propertySearchQuery}
                  onChange={setPropertySearchQuery}
                />
              </div>

              {/* Row 4: Total Properties Table (Only Latest 3) */}
              <TotalPropertiesTable
                totalCount={totalPropertiesCount}
                properties={properties}
                searchQuery={propertySearchQuery}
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
