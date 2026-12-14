"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  Check,
  ChevronLeft,
  Plus,
  Lock,
} from "lucide-react";

type RentFrequency = "weekly" | "fortnightly" | "monthly";

const RENT_FREQ_SHORT: Record<RentFrequency, string> = {
  weekly: "pw",
  fortnightly: "pf",
  monthly: "pm",
};

function rentToWeekly(amount: number, freq: RentFrequency): number {
  if (!amount || isNaN(amount)) return 0;
  if (freq === "fortnightly") return Number((amount / 2).toFixed(2));
  if (freq === "monthly") return Number(((amount * 12) / 52).toFixed(2));
  return amount;
}

function rentFromWeekly(weeklyAmount: number, freq: RentFrequency): number {
  if (!weeklyAmount || isNaN(weeklyAmount)) return 0;
  if (freq === "fortnightly") return Math.round(weeklyAmount * 2);
  if (freq === "monthly") return Math.round((weeklyAmount * 52) / 12);
  return Math.round(weeklyAmount);
}
import { DeleteIcon, DELETE_ICON_BTN_CLASS } from "@/components/ui/ActionIcons";
import DateInput, { normalizeToDmy } from "@/components/ui/DateInput";
import AddPropertyModal, { NewPropertyFormPayload } from "./AddPropertyModal";
import AddLoanModal, { NewLoanFormPayload } from "./AddLoanModal";
import {
  createPropertyApi,
  createLoanApi,
  updatePropertyApi,
  updateLoanApi,
  updateEntityApi,
  updateHouseholdApi,
  savePropertySnapshotsApi,
  saveLoanSnapshotsApi,
  updateFinDataStatusApi,
  fetchBenchmarksApi,
  fetchSystemSettingsApi,
} from "@/lib/api";

export type FinDataTab =
  | "household-income"
  | "property-data"
  | "loan-data"
  | "market-data";

interface FinancialDataInputProps {
  householdId?: string;
  reviewId?: string;
  dbHousehold?: any;
  onDataChanged?: () => Promise<void> | void;
  year?: string;
  status?: string;
  householdName?: string;
  onBackToWorkspace: () => void;
}

function parseNum(val: any, fallback = 0): number {
  const cleaned = String(val ?? "").replace(/[^0-9.-]/g, "");
  const n = Number(cleaned);
  return isNaN(n) ? fallback : n;
}

function fmtMoney(val: any): string {
  const n = parseNum(val, 0);
  return `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;
}

function cleanMoneyInput(val: string): string {
  if (!val) return "";
  // Strip invalid characters but keep $, digits, commas, periods
  let cleaned = val.replace(/[^0-9$,.]/g, "");
  if (cleaned === "$") return "$";
  // Strip leading zeros before a non-zero digit: e.g. "$05" -> "$5", "05" -> "5"
  cleaned = cleaned.replace(/^\$0+([1-9])/, "$$$1").replace(/^0+([1-9])/, "$1");
  if (cleaned === "$0$" || cleaned === "0$") return "$";
  return cleaned;
}

function cleanPercentInput(val: string): string {
  if (!val) return "";
  let cleaned = val.replace(/[^0-9.]/g, "");
  const parts = cleaned.split(".");
  if (parts.length > 2) {
    cleaned = `${parts[0]}.${parts.slice(1).join("")}`;
  }
  cleaned = cleaned.replace(/^0+([1-9])/, "$1");
  return cleaned;
}

function formatPercentInput(val: string): string {
  const cleaned = cleanPercentInput(val);
  if (!cleaned) return "";
  const trimmed = cleaned.endsWith(".") ? cleaned.slice(0, -1) : cleaned;
  return trimmed ? `${trimmed}%` : "";
}

function formatSavedDateTime(d?: any): string {
  if (!d) return "";
  const date = new Date(d);
  if (isNaN(date.getTime())) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const yr = String(date.getFullYear()).slice(-2);
  let hours = date.getHours();
  const mins = date.getMinutes();
  const ampm = hours >= 12 ? "pm" : "am";
  hours = hours % 12;
  hours = hours ? hours : 12;
  const minsStr = mins > 0 ? `:${String(mins).padStart(2, "0")}` : "";
  return `${day}/${month}/${yr} @ ${hours}${minsStr}${ampm}`;
}

export interface PropertyExpenseItem {
  id: string;
  name: string;
  category: string;
  amount: string;
  placeholder?: string;
  hasAsterisk?: boolean;
  fieldKey?: string;
  isFullWidth?: boolean;
  isCustom?: boolean;
}

export const STANDARD_EXPENSE_CATEGORIES = [
  "Property Management",
  "Property Operating Costs",
  "Government & Statutory Charges",
  "Finance Cost",
];

export const EXPENSE_CATEGORIES_CONFIG = [
  {
    key: "Property Management",
    title: "1. Property Management $",
    items: [
      {
        id: "exp-mgmt-commissions",
        name: "Management commissions",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "propertyManagementFees",
      },
      {
        id: "exp-letting-fees",
        name: "Letting fees",
        placeholder: "$840",
        hasAsterisk: true,
        fieldKey: "lettingFees",
      },
      {
        id: "exp-lease-renewal",
        name: "Lease renewal charges",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "leaseRenewalCharges",
      },
      {
        id: "exp-marketing",
        name: "Marketing",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "marketing",
      },
      {
        id: "exp-routine-inspections",
        name: "Routine inspection costs",
        placeholder: "$840",
        hasAsterisk: true,
        fieldKey: "routineInspectionCosts",
      },
    ],
  },
  {
    key: "Property Operating Costs",
    title: "2. Property Operating Costs",
    items: [
      {
        id: "exp-council-rates",
        name: "Council rates",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "councilRates",
      },
      {
        id: "exp-insurance",
        name: "Landlord / building insurance",
        placeholder: "$840",
        hasAsterisk: true,
        fieldKey: "insurance",
      },
      {
        id: "exp-pest-control",
        name: "Pest control",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "pestControl",
      },
      {
        id: "exp-strata-levies",
        name: "Strata levies",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "strataFees",
      },
      {
        id: "exp-water-charges",
        name: "Water charges",
        placeholder: "$840",
        hasAsterisk: true,
        fieldKey: "waterRates",
      },
      {
        id: "exp-repairs-maintenance",
        name: "Repairs & maintenance",
        placeholder: "$840",
        hasAsterisk: true,
        fieldKey: "repairsMaintenance",
      },
      {
        id: "exp-operating-costs-add-total",
        name: "Add Total $",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "operatingCostsAddTotal",
      },
    ],
  },
  {
    key: "Government & Statutory Charges",
    title: "3. Government & Statutory Charges",
    items: [
      {
        id: "exp-land-tax",
        name: "State land tax notices",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "landTax",
      },
      {
        id: "exp-statutory-levies",
        name: "Statutory municipal levies",
        placeholder: "$840",
        hasAsterisk: true,
        fieldKey: "statutoryMunicipalLevies",
      },
      {
        id: "exp-annual-compliance",
        name: "Annual regulatory compliance inspection",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "annualComplianceInspection",
      },
      {
        id: "exp-statutory-charges-add-total",
        name: "Add Total $",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "statutoryChargesAddTotal",
      },
    ],
  },
  {
    key: "Finance Cost",
    title: "4. Finance Cost",
    items: [
      {
        id: "exp-bank-mortgage-interest",
        name: "Bank mortgage interest",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "bankMortgageInterest",
      },
      {
        id: "exp-annual-package-fees",
        name: "Annual package fees",
        placeholder: "$840",
        hasAsterisk: true,
        fieldKey: "annualPackageFees",
      },
      {
        id: "exp-debt-service-charges",
        name: "Ongoing debt service charges",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "debtServiceCharges",
      },
      {
        id: "exp-net-taxable-rental-income",
        name: "Net Taxable Rental Income",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "netTaxableRentalIncome",
      },
      {
        id: "exp-other-expenses",
        name: "Other expenses",
        placeholder: "$840",
        hasAsterisk: true,
        fieldKey: "otherExpenses",
      },
      {
        id: "exp-net-rent-tax-return",
        name: "Net Rent (per tax Return)",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "netRentTaxReturn",
      },
      {
        id: "exp-finance-cost-add-total",
        name: "Add Total $",
        placeholder: "$780",
        hasAsterisk: false,
        fieldKey: "financeCostAddTotal",
      },
      {
        id: "exp-depreciation",
        name: "Depreciation",
        placeholder: "Depreciation.....",
        hasAsterisk: false,
        fieldKey: "depreciationNonCash",
        isFullWidth: true,
      },
    ],
  },
];

// Centrally governed property expense items (sorted A–Z)
export const DEFAULT_EXPENSE_ITEMS: PropertyExpenseItem[] = [
  {
    id: "exp-agent-fees",
    name: "Agent Fees",
    category: "Property Management",
    amount: "",
    placeholder: "$ Enter amount",
    fieldKey: "propertyManagementFees",
  },
  {
    id: "exp-council-rates",
    name: "Council Rates",
    category: "Property Operating Costs",
    amount: "",
    placeholder: "$ Enter amount",
    fieldKey: "councilRates",
  },
  {
    id: "exp-depreciation",
    name: "Depreciation",
    category: "Property Operating Costs",
    amount: "",
    placeholder: "$ Enter amount",
    fieldKey: "depreciationNonCash",
  },
  {
    id: "exp-insurance",
    name: "Insurance",
    category: "Property Operating Costs",
    amount: "",
    placeholder: "$ Enter amount",
    fieldKey: "insurance",
  },
  {
    id: "exp-interest",
    name: "Interest",
    category: "Finance Cost",
    amount: "",
    placeholder: "$ Enter amount",
    fieldKey: "bankMortgageInterest",
  },
  {
    id: "exp-land-tax",
    name: "Land Tax",
    category: "Government & Statutory Charges",
    amount: "",
    placeholder: "$ Enter amount",
    fieldKey: "landTax",
  },
  {
    id: "exp-other",
    name: "Other",
    category: "Property Operating Costs",
    amount: "",
    placeholder: "$ Enter amount",
    fieldKey: "otherExpenses",
  },
  {
    id: "exp-pest-control",
    name: "Pest Control",
    category: "Property Operating Costs",
    amount: "",
    placeholder: "$ Enter amount",
    fieldKey: "pestControl",
  },
  {
    id: "exp-repairs",
    name: "Repairs",
    category: "Property Operating Costs",
    amount: "",
    placeholder: "$ Enter amount",
    fieldKey: "repairsMaintenance",
  },
  {
    id: "exp-water",
    name: "Water",
    category: "Property Operating Costs",
    amount: "",
    placeholder: "$ Enter amount",
    fieldKey: "waterRates",
  },
];

// Small dark solid dropdown arrow matching Figma's `arrow-down` in table headers
function TableSortArrow() {
  return (
    <img
      src="/images/household/Vector.png"
      alt=""
      aria-hidden="true"
      width={7}
      height={4}
      className="w-[7px] h-[4px] shrink-0 object-contain"
    />
  );
}

export default function FinancialDataInput({
  householdId = "",
  reviewId = "",
  dbHousehold,
  onDataChanged,
  year = "",
  status = "Not Started",
  householdName = "",
  onBackToWorkspace,
}: FinancialDataInputProps) {
  const [activeTab, setActiveTab] = useState<FinDataTab>("household-income");

  // Navigation mode for Property, Loan, and Market data (list vs detail)
  const [propertyViewMode, setPropertyViewMode] = useState<"detail" | "list">("list");
  const [loanViewMode, setLoanViewMode] = useState<"detail" | "list">("list");
  const [marketViewMode, setMarketViewMode] = useState<"detail" | "list">("list");
  const [selectedMarketPropertyId, setSelectedMarketPropertyId] = useState("");
  const [marketRowsByProperty, setMarketRowsByProperty] = useState<
    Record<
      string,
      {
        id: string;
        category: string;
        metric: string;
        purchaseDate: string;
        fyValue: string;
        assessmentDate: string;
      }[]
    >
  >({});
  const [updatedMarketPropertyIds, setUpdatedMarketPropertyIds] = useState<
    Record<string, boolean>
  >({});
  const [isAddingMarketRow, setIsAddingMarketRow] = useState(false);
  const [newMarketMetric, setNewMarketMetric] = useState("");
  const [newMarketValue, setNewMarketValue] = useState("");
  const [newMarketDate, setNewMarketDate] = useState("");

  // Modals for adding property/loan from Fin Data Input
  const [isPropertyModalOpen, setIsPropertyModalOpen] = useState(false);
  const [isLoanModalOpen, setIsLoanModalOpen] = useState(false);

  // Property selection & dropdown state (populated from DB)
  const [properties, setProperties] = useState<any[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState("");
  const [isPropertyDropdownOpen, setIsPropertyDropdownOpen] = useState(false);

  // Loan selection & dropdown state (populated from DB)
  const [loans, setLoans] = useState<any[]>([]);
  const [selectedLoanId, setSelectedLoanId] = useState("");
  const [isLoanDropdownOpen, setIsLoanDropdownOpen] = useState(false);
  const [savingMsg, setSavingMsg] = useState("");

  const activeReview = useMemo(() => {
    if (!dbHousehold || !Array.isArray(dbHousehold.reviews)) return null;
    return (
      dbHousehold.reviews.find((r: any) => r.id === reviewId) ||
      dbHousehold.reviews[0] ||
      null
    );
  }, [dbHousehold, reviewId]);

  const effectiveReviewId = reviewId || activeReview?.id || "";

  const selectedProperty =
    properties.find((p) => p.id === selectedPropertyId) ||
    properties[0] || {
      id: "",
      address: "No Property Added Yet",
      listName: "No Property Added Yet",
      purpose: "Investment",
      type: "House",
      listType: "House",
      eofyValuation: "$0",
      reviewValuation: "$0",
      rentWeekly: "$0/wk",
      marketRentWeekly: "$0",
      status: "Not Started",
    };

  const selectedLoan =
    loans.find((l) => l.id === selectedLoanId) ||
    loans[0] || {
      id: "",
      facilityId: "N/A",
      title: "No Loan Added Yet",
      lender: "-",
      purpose: "Investment",
      repayment: "Interest only",
      rateType: "Variable",
      ioExpiry: "----",
      fixedExpiry: "----",
      maturity: "----",
      security1: "-",
      eofyBalance: "",
      reviewBalance: "",
      marketRate: "N/A",
      interestEofy: "",
      interestReview: "",
      interestMarket: "",
      offsetEofy: "",
      offsetReview: "",
      status: "Not Started",
    };

  // =========================================================================
  // TAB 1: Household Income State (loaded from DB)
  // =========================================================================
  const [salaryRows, setSalaryRows] = useState<
    {
      id: string;
      client: string;
      entity: string;
      salary: string;
      taxRate: string;
      superAmount: string;
    }[]
  >([]);

  const [creditCardLimit, setCreditCardLimit] = useState("");
  const [householdExpenditure, setHouseholdExpenditure] = useState("");
  const [monthlyPayments, setMonthlyPayments] = useState("");
  const [otherLiabilities, setOtherLiabilities] = useState("");
  const [cash, setCash] = useState("");
  const [borrowingCapacity, setBorrowingCapacity] = useState("");
  const router = useRouter();
  const [systemBenchmarks, setSystemBenchmarks] = useState<any[]>([]);

  // Focus helper: clears default zero strings on click so user types without backspacing, or selects all text
  const handleMoneyFocus = (
    e: React.FocusEvent<HTMLInputElement>,
    val: string,
    setter: (v: string) => void
  ) => {
    if (val === "$0" || val === "0" || val === "$") {
      setter("");
    } else {
      e.target.select();
    }
  };

  useEffect(() => {
    fetchSystemSettingsApi()
      .then((res) => {
        if (res && Array.isArray(res.benchmarks)) {
          setSystemBenchmarks(res.benchmarks);
        }
      })
      .catch(() => {});
  }, [activeTab]);

  // Sync state from dbHousehold whenever dbHousehold loads or updates
  useEffect(() => {
    if (!dbHousehold) return;

    // 1. Entities -> salaryRows
    const dbEntities = Array.isArray(dbHousehold.entities)
      ? dbHousehold.entities
      : [];
    setSalaryRows(
      dbEntities.map((e: any) => {
        const rateNum = Number(e.marginalTaxRate ?? 0);
        const pct =
          rateNum > 0
            ? rateNum <= 1
              ? `${Math.round(rateNum * 100)}%`
              : `${Math.round(rateNum)}%`
            : "";
        const salaryNum = parseNum(e.annualSalary, 0);
        const superNum = parseNum(e.superBalance, 0);
        return {
          id: e.id,
          client: e.name,
          entity: e.displayType || e.type || "Individual",
          salary: salaryNum > 0 ? fmtMoney(salaryNum) : "",
          taxRate: pct,
          superAmount: superNum > 0 ? fmtMoney(superNum) : "",
        };
      })
    );

    const expNum = parseNum(dbHousehold.householdExpenditure, 0);
    setHouseholdExpenditure(expNum > 0 ? fmtMoney(expNum) : "");

    const ccNum = parseNum(dbHousehold.creditCardLimit, 0);
    setCreditCardLimit(ccNum > 0 ? fmtMoney(ccNum) : "");

    const liabNum = parseNum(dbHousehold.otherLiabilities, 0);
    setOtherLiabilities(liabNum > 0 ? fmtMoney(liabNum) : "");

    const payNum = parseNum(dbHousehold.monthlyPayments, 0);
    setMonthlyPayments(payNum > 0 ? fmtMoney(payNum) : "");

    const borrowNum = parseNum(dbHousehold.borrowingCapacity, 0);
    setBorrowingCapacity(borrowNum > 0 ? fmtMoney(borrowNum) : "");

    const cashNum = parseNum(dbHousehold.cashSavings, 0);
    setCash(cashNum > 0 ? fmtMoney(cashNum) : "");

    // 2. Properties
    const propSnaps = Array.isArray(activeReview?.propertySnapshots)
      ? activeReview.propertySnapshots
      : [];
    const mappedProps = (dbHousehold.properties || []).map((p: any) => {
      const eofySnap =
        propSnaps.find(
          (s: any) => s.propertyId === p.id && s.snapshotPoint === "EOFY"
        ) ||
        (p.snapshots || []).find((s: any) => s.snapshotPoint === "EOFY");
      const revSnap =
        propSnaps.find(
          (s: any) => s.propertyId === p.id && s.snapshotPoint === "REVIEW_DATE"
        ) ||
        (p.snapshots || []).find((s: any) => s.snapshotPoint === "REVIEW_DATE");

      const purpose =
        p.purposeDisplay ||
        (p.type === "OWNER_OCCUPIED" ? "Owner-Occupied" : "Investment");
      const isOO = p.type === "OWNER_OCCUPIED";
      const wkRent = revSnap
        ? Number(revSnap.weeklyRent)
        : Number(p.weeklyRent || 0);

      const rawPurchaseDate = p.purchaseDateStr
        ? p.purchaseDateStr
        : p.purchaseDate
        ? (() => {
            const d = new Date(p.purchaseDate);
            if (isNaN(d.getTime())) return "";
            return `${String(d.getDate()).padStart(2, "0")}/${String(
              d.getMonth() + 1
            ).padStart(2, "0")}/${d.getFullYear()}`;
          })()
        : "";

      return {
        id: p.id,
        address: p.address,
        listName: p.name || p.address,
        purchaseDate: rawPurchaseDate,
        purpose,
        type: p.propertyCategory || "House",
        listType: p.propertyCategory || "House",
        eofyValuation: fmtMoney(
          eofySnap ? eofySnap.valuation : p.purchasePrice
        ),
        reviewValuation: fmtMoney(
          revSnap ? revSnap.valuation : p.currentValuation || p.purchasePrice
        ),
        rentWeekly: isOO ? "----" : `$${wkRent}/wk`,
        marketRentWeekly: isOO
          ? "----"
          : fmtMoney(revSnap?.marketWeeklyRent || wkRent),
        status: (
          revSnap?.detailsJson?.userCompleted ||
          revSnap?.status === "Completed" ||
          revSnap?.status === "COMPLETED"
            ? "Completed"
            : revSnap?.status === "In Progress" || revSnap?.status === "IN_PROGRESS"
            ? "In Progress"
            : "Not Started"
        ) as "Completed" | "In Progress" | "Not Started",
        rawProperty: p,
        eofySnap,
        revSnap,
      };
    });
    setProperties(mappedProps);
    if (
      mappedProps.length > 0 &&
      (!selectedPropertyId ||
        !mappedProps.some((mp: any) => mp.id === selectedPropertyId))
    ) {
      setSelectedPropertyId(mappedProps[0].id);
    }

    // 3. Loans
    const loanSnaps = Array.isArray(activeReview?.loanSnapshots)
      ? activeReview.loanSnapshots
      : [];
    const mappedLoans: any[] = [];
    for (const p of dbHousehold.properties || []) {
      for (const l of p.loans || []) {
        const eofySnap =
          loanSnaps.find(
            (s: any) => s.loanId === l.id && s.snapshotPoint === "EOFY"
          ) ||
          (l.snapshots || []).find((s: any) => s.snapshotPoint === "EOFY");
        const revSnap =
          loanSnaps.find(
            (s: any) => s.loanId === l.id && s.snapshotPoint === "REVIEW_DATE"
          ) ||
          (l.snapshots || []).find((s: any) => s.snapshotPoint === "REVIEW_DATE");

        const ref = l.loanReference || l.accountName || l.id.slice(0, 8);
        const eofyRate = eofySnap?.interestRate ? Number(eofySnap.interestRate) : 0;
        const revRate = revSnap?.interestRate ? Number(revSnap.interestRate) : 0;
        const mktRate = revSnap?.marketRate ? Number(revSnap.marketRate) : 0;

        const eofyBal = parseNum(eofySnap?.loanBalance, 0);
        const revBal = parseNum(revSnap?.loanBalance, 0);
        const eofyOffset = parseNum(eofySnap?.offsetBalance, 0);
        const revOffset = parseNum(revSnap?.offsetBalance, 0);

        mappedLoans.push({
          id: l.id,
          facilityId: ref,
          title: l.accountName || `${ref} — ${l.lender} (${l.purpose || "Investment"})`,
          lender: l.lender,
          isTchLoan:
            l.isTchLoan === false ||
            String(l.isTchLoan ?? "").toLowerCase() === "no"
              ? "no"
              : "yes",
          purpose: l.purpose || "Investment",
          repayment: l.repaymentType || l.loanType || "Interest only",
          rateType: l.rateType || "Variable",
          ioExpiry:
            l.ioExpiry && l.ioExpiry !== "----" && l.ioExpiry !== "-"
              ? l.ioExpiry
              : "N/A",
          fixedExpiry:
            l.fixedExpiry && l.fixedExpiry !== "----" && l.fixedExpiry !== "-"
              ? l.fixedExpiry
              : "N/A",
          maturity: l.maturityDate || "----",
          security1: l.security1 || p.address,
          eofyBalance: eofyBal > 0 ? fmtMoney(eofyBal) : "",
          reviewBalance: revBal > 0 ? fmtMoney(revBal) : "",
          marketRate: "N/A",
          interestEofy: eofyRate > 0 ? `${((eofyRate <= 1 ? eofyRate * 100 : eofyRate)).toFixed(2)}%` : "",
          interestReview: revRate > 0 ? `${((revRate <= 1 ? revRate * 100 : revRate)).toFixed(2)}%` : "",
          interestMarket: mktRate > 0 ? `${((mktRate <= 1 ? mktRate * 100 : mktRate)).toFixed(2)}%` : "",
          offsetEofy: eofyOffset > 0 ? fmtMoney(eofyOffset) : "",
          offsetReview: revOffset > 0 ? fmtMoney(revOffset) : "",
          status: (
            revSnap?.status === "Completed" ||
            revSnap?.status === "COMPLETED" ||
            revSnap?.detailsJson?.userCompleted
              ? "Completed"
              : revSnap?.status === "In Progress" || revSnap?.status === "IN_PROGRESS"
              ? "In progress"
              : "Not Started"
          ) as "Completed" | "In progress" | "Not Started",
          isClosed: Boolean(l.isClosed),
          closedDate: l.closedDate || "",
          rawLoan: l,
          eofySnap,
          revSnap,
        });
      }
    }
    setLoans(mappedLoans);
    if (
      mappedLoans.length > 0 &&
      (!selectedLoanId ||
        !mappedLoans.some((ml: any) => ml.id === selectedLoanId))
    ) {
      setSelectedLoanId(mappedLoans[0].id);
    }
  }, [dbHousehold, activeReview]);

  // =========================================================================
  // TAB 2: Property Data State (Figma Frame 630:5992)
  // =========================================================================
  const [soldDate, setSoldDate] = useState("");
  const [eofyValuation, setEofyValuation] = useState("");
  const [eofyRent, setEofyRent] = useState("");
  const [eofyMarketRent, setEofyMarketRent] = useState("");
  const [reviewValuation, setReviewValuation] = useState("");
  const [reviewRent, setReviewRent] = useState("");
  const [reviewMarketRent, setReviewMarketRent] = useState("");
  const [rentFrequency, setRentFrequency] = useState<RentFrequency>("weekly");
  const [grossRent, setGrossRent] = useState("");
  const [weeksRented, setWeeksRented] = useState("");

  // =========================================================================
  // Property Expense Classification Reference Guide States
  // =========================================================================
  const [expenseItems, setExpenseItems] = useState<PropertyExpenseItem[]>(() =>
    DEFAULT_EXPENSE_ITEMS.map((item) => ({
      ...item,
      amount: "",
    }))
  );
  const [allExpenseCategories, setAllExpenseCategories] = useState<string[]>(
    STANDARD_EXPENSE_CATEGORIES
  );
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [newExpenseName, setNewExpenseName] = useState("");
  const [newExpenseCategory, setNewExpenseCategory] = useState("Property Management");
  const [newExpenseAmount, setNewExpenseAmount] = useState("");
  const [isCustomCategoryActive, setIsCustomCategoryActive] = useState(false);
  const [customCategoryInput, setCustomCategoryInput] = useState("");

  const [selectedPropertyStatus, setSelectedPropertyStatus] = useState<string>("Not Started");
  const [propertySavedAt, setPropertySavedAt] = useState<string | Date | null>(null);
  const [expenseSortDir, setExpenseSortDir] = useState<"asc" | "desc">("asc");

  // Sorted expense items (default A–Z)
  const sortedExpenseItems = useMemo(() => {
    return [...expenseItems].sort((a, b) =>
      expenseSortDir === "asc"
        ? a.name.localeCompare(b.name)
        : b.name.localeCompare(a.name)
    );
  }, [expenseItems, expenseSortDir]);

  // Total Property Outgoings / Expenses (Dynamic sum of all active expense items)
  const totalExpensesSum = useMemo(() => {
    return expenseItems.reduce((acc, curr) => acc + parseNum(curr.amount, 0), 0);
  }, [expenseItems]);

  const handleExpenseCategoryChange = (id: string, newCat: string) => {
    if (newCat === "__ADD_NEW__") {
      const customCat = window.prompt("Enter new expense category name:");
      if (customCat && customCat.trim()) {
        const trimmed = customCat.trim();
        if (!allExpenseCategories.includes(trimmed)) {
          setAllExpenseCategories((prev) => [...prev, trimmed]);
        }
        setExpenseItems((prev) =>
          prev.map((i) => (i.id === id ? { ...i, category: trimmed } : i))
        );
      }
      return;
    }
    setExpenseItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, category: newCat } : i))
    );
  };

  const handleExpenseAmountChange = (id: string, rawVal: string) => {
    const cleaned = cleanMoneyInput(rawVal);
    setExpenseItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, amount: cleaned } : i))
    );
  };

  const handleExpenseAmountBlur = (id: string, currentVal: string) => {
    if (!currentVal) return;
    const num = parseNum(currentVal, 0);
    if (num > 0) {
      setExpenseItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, amount: fmtMoney(num) } : i))
      );
    }
  };

  const handleExpenseAmountFocus = (
    e: React.FocusEvent<HTMLInputElement>,
    id: string,
    currentVal: string
  ) => {
    if (currentVal === "$0" || currentVal === "0" || currentVal === "$") {
      setExpenseItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, amount: "" } : i))
      );
    } else {
      e.target.select();
    }
  };

  const handleDeleteExpenseItem = (id: string) => {
    setExpenseItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleAddExpenseItem = () => {
    const finalName = newExpenseName.trim();
    if (!finalName) return;
    const finalCat = isCustomCategoryActive
      ? customCategoryInput.trim() || "Property Management"
      : newExpenseCategory;

    if (finalCat && !allExpenseCategories.includes(finalCat)) {
      setAllExpenseCategories((prev) => [...prev, finalCat]);
    }

    const newItem = {
      id: `custom-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      name: finalName,
      category: finalCat,
      amount: newExpenseAmount ? cleanMoneyInput(newExpenseAmount) : "",
      isCustom: true,
    };

    setExpenseItems((prev) => {
      const updated = [...prev, newItem];
      return updated.sort((a, b) => a.name.localeCompare(b.name));
    });

    setNewExpenseName("");
    setNewExpenseCategory("Property Management");
    setNewExpenseAmount("");
    setIsCustomCategoryActive(false);
    setCustomCategoryInput("");
    setIsAddingExpense(false);
  };

  // =========================================================================
  // TAB 3: Loan Data State (Figma Frame 625:6863)
  // =========================================================================
  const [loanStatus, setLoanStatus] = useState<string>("Not Started");
  const [loanSavedAt, setLoanSavedAt] = useState<string | Date | null>(null);
  const [isLoanClosed, setIsLoanClosed] = useState(false);
  const [loanClosedDate, setLoanClosedDate] = useState("");
  const [loanBalanceEofy, setLoanBalanceEofy] = useState("");
  const [loanBalanceReview, setLoanBalanceReview] = useState("");
  const [interestRateEofy, setInterestRateEofy] = useState("");
  const [interestRateReview, setInterestRateReview] = useState("");
  const [interestRateMarket, setInterestRateMarket] = useState("");
  const [offsetEofy, setOffsetEofy] = useState("");
  const [offsetReview, setOffsetReview] = useState("");

  // Populate Property Detail form inputs whenever selectedProperty changes
  useEffect(() => {
    if (!selectedProperty || !selectedProperty.id) return;
    const eofy = selectedProperty.eofySnap;
    const rev = selectedProperty.revSnap;
    const raw = selectedProperty.rawProperty;

    const savedExp = rev?.detailsJson || {};
    const savedFreq: RentFrequency =
      savedExp?.rentFrequency === "fortnightly" ||
      savedExp?.rentFrequency === "monthly"
        ? savedExp.rentFrequency
        : "weekly";
    setRentFrequency(savedFreq);

    setSoldDate(normalizeToDmy(raw?.soldDate || ""));
    const eofyValNum = parseNum(eofy ? eofy.valuation : raw?.purchasePrice, 0);
    setEofyValuation(eofyValNum > 0 ? fmtMoney(eofyValNum) : "");

    const eofyRentNum = parseNum(eofy ? eofy.weeklyRent : raw?.weeklyRent, 0);
    setEofyRent(
      eofyRentNum > 0 ? fmtMoney(rentFromWeekly(eofyRentNum, savedFreq)) : ""
    );

    const eofyMktRentNum = parseNum(eofy?.marketWeeklyRent, 0);
    setEofyMarketRent(
      eofyMktRentNum > 0
        ? fmtMoney(rentFromWeekly(eofyMktRentNum, savedFreq))
        : ""
    );

    const revValNum = parseNum(
      rev ? rev.valuation : raw?.currentValuation ?? raw?.purchasePrice,
      0
    );
    setReviewValuation(revValNum > 0 ? fmtMoney(revValNum) : "");

    const revRentNum = parseNum(rev ? rev.weeklyRent : raw?.weeklyRent, 0);
    setReviewRent(
      revRentNum > 0 ? fmtMoney(rentFromWeekly(revRentNum, savedFreq)) : ""
    );

    const revMktRentNum = parseNum(rev?.marketWeeklyRent, 0);
    setReviewMarketRent(
      revMktRentNum > 0
        ? fmtMoney(rentFromWeekly(revMktRentNum, savedFreq))
        : ""
    );

    const grossRentNum = parseNum(
      rev ? rev.annualGrossRent : raw?.weeklyRent ? raw?.weeklyRent * 52 : 0,
      0
    );
    const hasBeenSaved =
      Boolean(savedExp?.savedAt) ||
      rev?.status === "In Progress" ||
      rev?.status === "IN_PROGRESS" ||
      rev?.status === "Completed" ||
      rev?.status === "COMPLETED";

    setGrossRent(grossRentNum > 0 ? fmtMoney(grossRentNum) : "");
    setWeeksRented(
      hasBeenSaved &&
        rev?.vacancyWeeks !== undefined &&
        rev?.vacancyWeeks !== null
        ? String(52 - Number(rev.vacancyWeeks))
        : ""
    );

    // Load Expense Classification field values from DB or detailsJson
    const isUserCompleted = Boolean(
      savedExp?.userCompleted ||
        rev?.status === "Completed" ||
        rev?.status === "COMPLETED"
    );
    const propStatus = isUserCompleted
      ? "Completed"
      : rev?.status === "In Progress" || rev?.status === "IN_PROGRESS"
      ? "In Progress"
      : "Not Started";
    setSelectedPropertyStatus(propStatus);
    setPropertySavedAt(savedExp?.savedAt || rev?.updatedAt || raw?.updatedAt || null);

    const findSavedValue = (defItem: PropertyExpenseItem) => {
      if (!hasBeenSaved) return "";
      // 1. Check savedExp.expenseItems array
      if (Array.isArray(savedExp.expenseItems)) {
        const found = savedExp.expenseItems.find(
          (i: any) =>
            i.id === defItem.id ||
            (defItem.fieldKey && i.fieldKey === defItem.fieldKey) ||
            (i.name && i.name.toLowerCase() === defItem.name.toLowerCase() && i.category === defItem.category) ||
            (i.name && i.name.toLowerCase() === defItem.name.toLowerCase())
        );
        if (found && found.amount) return found.amount;
      }
      // 2. Check snapshot columns or detailsJson by fieldKey
      if (defItem.fieldKey) {
        if (rev && rev[defItem.fieldKey] !== undefined && rev[defItem.fieldKey] !== null) {
          const n = parseNum(rev[defItem.fieldKey], 0);
          if (n > 0) return fmtMoney(n);
        }
        if (savedExp[defItem.fieldKey] !== undefined && savedExp[defItem.fieldKey] !== null) {
          const n = parseNum(savedExp[defItem.fieldKey], 0);
          if (n > 0) return fmtMoney(n);
        }
      }
      return "";
    };

    const loadedDefaults = DEFAULT_EXPENSE_ITEMS.map((item) => ({
      ...item,
      amount: findSavedValue(item),
    }));

    setExpenseItems(loadedDefaults);

    if (Array.isArray(savedExp.expenseItems) && savedExp.expenseItems.length > 0) {
      const savedCats = savedExp.expenseItems
        .map((i: any) => i.category)
        .filter(Boolean);
      setAllExpenseCategories((prev) =>
        Array.from(new Set([...STANDARD_EXPENSE_CATEGORIES, ...savedCats]))
      );
    }
  }, [selectedProperty?.id]);

  // Populate Loan Detail form inputs whenever selectedLoan changes
  useEffect(() => {
    if (!selectedLoan || !selectedLoan.id) return;
    const rev = selectedLoan.revSnap;
    const raw = selectedLoan.rawLoan;
    setIsLoanClosed(Boolean(selectedLoan.isClosed));
    setLoanClosedDate(normalizeToDmy(selectedLoan.closedDate || ""));
    setLoanStatus(selectedLoan.status || rev?.status || "Not Started");
    setLoanSavedAt(rev?.updatedAt || raw?.updatedAt || null);

    setLoanBalanceEofy(selectedLoan.eofyBalance || "");
    setLoanBalanceReview(selectedLoan.reviewBalance || "");
    setInterestRateEofy(selectedLoan.interestEofy || "");
    setInterestRateReview(selectedLoan.interestReview || "");
    setInterestRateMarket(selectedLoan.interestMarket || "");
    setOffsetEofy(selectedLoan.offsetEofy || "");
    setOffsetReview(selectedLoan.offsetReview || "");
  }, [selectedLoan?.id]);

  const combinedSalaryTotal = useMemo(() => {
    return salaryRows.reduce((sum, r) => sum + parseNum(r.salary, 0), 0);
  }, [salaryRows]);

  const totalSuperSum = useMemo(() => {
    return salaryRows.reduce((sum, r) => sum + parseNum(r.superAmount, 0), 0);
  }, [salaryRows]);

  const handleSaveHouseholdIncome = async () => {
    if (!householdId) return;
    setSavingMsg("Saving household income to database...");
    try {
      await Promise.all([
        updateHouseholdApi(householdId, {
          householdExpenditure: parseNum(householdExpenditure, 0),
          creditCardLimit: parseNum(creditCardLimit, 0),
          otherLiabilities: parseNum(otherLiabilities, 0),
          monthlyPayments: parseNum(monthlyPayments, 0),
          borrowingCapacity: parseNum(borrowingCapacity, 0),
          cashSavings: parseNum(cash, 0),
        }),
        ...salaryRows.map((row) => {
          const rawRate = parseNum(row.taxRate, 0);
          const rateDecimal = rawRate > 1 ? rawRate / 100 : rawRate;
          return updateEntityApi(householdId, row.id, {
            annualSalary: parseNum(row.salary, 0),
            marginalTaxRate: rateDecimal,
            superBalance: parseNum(row.superAmount, 0),
          });
        }),
      ]);
      await onDataChanged?.();
      setSavingMsg("Saved to database!");
      setTimeout(() => setSavingMsg(""), 2000);
    } catch (err) {
      console.error("Failed to save household income:", err);
      setSavingMsg("Error saving data");
    }
  };

  const computeAllUnderlyingCompleted = (overrides?: {
    propertyId?: string;
    propertyStatus?: string;
    loanId?: string;
    loanStatus?: string;
    marketUpdatedPropertyId?: string;
  }) => {
    const hasItems = properties.length > 0 || loans.length > 0;
    if (!hasItems) return false;

    const allPropsCompleted = properties.every((p) => {
      if (
        overrides?.propertyId &&
        p.id === overrides.propertyId &&
        overrides.propertyStatus !== undefined
      ) {
        return overrides.propertyStatus === "Completed";
      }
      return p.status === "Completed";
    });

    const allMarketUpdated = properties.every((p) => {
      if (
        overrides?.marketUpdatedPropertyId &&
        p.id === overrides.marketUpdatedPropertyId
      ) {
        return true;
      }
      return Boolean(
        updatedMarketPropertyIds[p.id] ||
          p.revSnap?.detailsJson?.marketDataUpdated
      );
    });

    const allLoansCompleted = loans.every((l) => {
      if (
        overrides?.loanId &&
        l.id === overrides.loanId &&
        overrides.loanStatus !== undefined
      ) {
        return overrides.loanStatus === "Completed";
      }
      return l.status === "Completed";
    });

    return allPropsCompleted && allMarketUpdated && allLoansCompleted;
  };

  const effectiveFinDataStatus = useMemo(() => {
    if (activeReview?.tchReviewStatus === "COMPLETED") return "Completed";
    if (properties.length > 0 || loans.length > 0) {
      return computeAllUnderlyingCompleted() ? "Completed" : "In Progress";
    }
    return status;
  }, [activeReview?.tchReviewStatus, properties, loans, updatedMarketPropertyIds, status]);

  const handleSavePropertySnapshots = async (markCompleted = false) => {
    if (!selectedProperty?.id || !effectiveReviewId) {
      if (markCompleted) setPropertyViewMode("list");
      return;
    }
    setSavingMsg("Saving property data to database...");
    try {
      if (householdId && soldDate !== (selectedProperty.rawProperty?.soldDate || "")) {
        await updatePropertyApi(householdId, selectedProperty.id, { soldDate });
      }
      const findAmt = (fieldKeyOrName: string) => {
        const item = expenseItems.find(
          (i) =>
            i.fieldKey === fieldKeyOrName ||
            i.name.toLowerCase() === fieldKeyOrName.toLowerCase()
        );
        return item ? parseNum(item.amount, 0) : 0;
      };

      const councilRatesNum = findAmt("councilRates");
      const waterChargesNum = findAmt("waterRates");
      const insuranceNum = findAmt("insurance");
      const mgmtCommissionsNum = findAmt("propertyManagementFees");
      const repairsMaintenanceNum = findAmt("repairsMaintenance");
      const landTaxNum = findAmt("landTax");
      const strataLeviesNum = findAmt("strataFees");
      const otherExpensesNum = findAmt("otherExpenses");
      const depreciationNum = findAmt("depreciationNonCash");

      const newPropertyStatus = markCompleted ? "Completed" : "In Progress";
      const now = new Date();
      const eofyWeeklyRent = rentToWeekly(parseNum(eofyRent, 0), rentFrequency);
      const eofyWeeklyMarketRent = rentToWeekly(
        parseNum(eofyMarketRent, 0),
        rentFrequency
      );
      const reviewWeeklyRent = rentToWeekly(
        parseNum(reviewRent, 0),
        rentFrequency
      );
      const reviewWeeklyMarketRent = rentToWeekly(
        parseNum(reviewMarketRent, 0),
        rentFrequency
      );

      const savedDetails = {
        ...(selectedProperty.revSnap?.detailsJson || {}),
        expenseItems,
        totalExpensesSum,
        rentFrequency,
        userCompleted: markCompleted,
        savedAt: now.toISOString(),
      };

      await savePropertySnapshotsApi(effectiveReviewId, [
        {
          propertyId: selectedProperty.id,
          snapshotPoint: "EOFY",
          valuation: parseNum(eofyValuation, 0),
          weeklyRent: eofyWeeklyRent,
          marketWeeklyRent: eofyWeeklyMarketRent,
          annualGrossRent: Math.round(eofyWeeklyRent * 52),
          status: newPropertyStatus,
          detailsJson: savedDetails,
        },
        {
          propertyId: selectedProperty.id,
          snapshotPoint: "REVIEW_DATE",
          valuation: parseNum(reviewValuation, 0),
          weeklyRent: reviewWeeklyRent,
          marketWeeklyRent: reviewWeeklyMarketRent,
          annualGrossRent: parseNum(grossRent, Math.round(reviewWeeklyRent * 52)),
          councilRates: councilRatesNum,
          waterRates: waterChargesNum,
          insurance: insuranceNum,
          propertyManagementFees: mgmtCommissionsNum,
          repairsMaintenance: repairsMaintenanceNum,
          landTax: landTaxNum,
          strataFees: strataLeviesNum,
          otherExpenses: otherExpensesNum,
          depreciationNonCash: depreciationNum,
          status: newPropertyStatus,
          detailsJson: savedDetails,
        },
      ]);

      setSelectedPropertyStatus(newPropertyStatus);
      setPropertySavedAt(now);

      const allCompleted = computeAllUnderlyingCompleted({
        propertyId: selectedProperty.id,
        propertyStatus: newPropertyStatus,
      });
      await updateFinDataStatusApi(
        effectiveReviewId,
        allCompleted ? "COMPLETED" : "IN_PROGRESS"
      );
      await onDataChanged?.();
      setSavingMsg("Saved to database!");
      setTimeout(() => setSavingMsg(""), 2000);
      if (markCompleted) {
        setPropertyViewMode("list");
      }
    } catch (err) {
      console.error("Failed to save property snapshots:", err);
      setSavingMsg("Failed to save property data");
    }
  };

  const handleSaveLoanSnapshots = async (markCompleted = false) => {
    if (!selectedLoan?.id || !effectiveReviewId) {
      if (markCompleted) setLoanViewMode("list");
      return;
    }
    setSavingMsg("Saving loan data to database...");
    const newStatus = markCompleted ? "Completed" : "In Progress";
    const now = new Date();
    try {
      if (householdId) {
        await updateLoanApi(householdId, selectedLoan.id, {
          isClosed: isLoanClosed,
          closedDate: loanClosedDate,
        });
      }
      const savedDetails = {
        ...(selectedLoan.revSnap?.detailsJson || {}),
        userCompleted: markCompleted,
        userSaved: true,
        savedAt: now.toISOString(),
      };

      await saveLoanSnapshotsApi(effectiveReviewId, [
        {
          loanId: selectedLoan.id,
          snapshotPoint: "EOFY",
          loanBalance: parseNum(loanBalanceEofy, 0),
          offsetBalance: parseNum(offsetEofy, 0),
          interestRate: parseNum(interestRateEofy, 0),
          marketRate: parseNum(interestRateMarket, 0),
          status: newStatus,
          detailsJson: savedDetails,
        },
        {
          loanId: selectedLoan.id,
          snapshotPoint: "REVIEW_DATE",
          loanBalance: parseNum(loanBalanceReview, 0),
          offsetBalance: parseNum(offsetReview, 0),
          interestRate: parseNum(interestRateReview, 0),
          marketRate: parseNum(interestRateMarket, 0),
          status: newStatus,
          detailsJson: savedDetails,
        },
      ]);

      setLoanStatus(newStatus);
      setLoanSavedAt(now);

      const allCompleted = computeAllUnderlyingCompleted({
        loanId: selectedLoan.id,
        loanStatus: newStatus,
      });
      await updateFinDataStatusApi(
        effectiveReviewId,
        allCompleted ? "COMPLETED" : "IN_PROGRESS"
      );
      await onDataChanged?.();
      setSavingMsg("Saved to database!");
      setTimeout(() => setSavingMsg(""), 2000);
      if (markCompleted) {
        setLoanViewMode("list");
      }
    } catch (err) {
      console.error("Failed to save loan snapshots:", err);
      setSavingMsg("Failed to save loan data");
    }
  };

  const getMarketRowsForProperty = (prop: any) => {
    if (!prop?.id) return [];
    if (marketRowsByProperty[prop.id]) {
      return marketRowsByProperty[prop.id];
    }
    const savedRows = prop.revSnap?.detailsJson?.marketDataRows;
    if (Array.isArray(savedRows) && savedRows.length > 0) {
      return savedRows;
    }
    const postcode = prop.rawProperty?.postcode || "4064";
    const propTypeLabel =
      (prop.type || "House").toLowerCase().includes("unit") ||
      (prop.type || "House").toLowerCase().includes("apart")
        ? "Unit Yield"
        : "House Yield";
    const pDate = prop.purchaseDate || "15/06/2017";
    const assessDate = `30/06/${year}`;
    return [
      {
        id: `${prop.id}-suburb-1`,
        category: "Property / Suburb",
        metric: `${postcode} – ${propTypeLabel}`,
        purchaseDate: pDate,
        fyValue: "4.5%",
        assessmentDate: assessDate,
      },
      {
        id: `${prop.id}-suburb-2`,
        category: "Property / Suburb",
        metric: `${postcode} – Suburb Growth`,
        purchaseDate: pDate,
        fyValue: "4.5%",
        assessmentDate: assessDate,
      },
    ];
  };

  const handleSaveMarketPropertyData = async (prop: any) => {
    if (!prop?.id) {
      setMarketViewMode("list");
      return;
    }
    const rowsToSave = getMarketRowsForProperty(prop);
    setUpdatedMarketPropertyIds((prev) => ({ ...prev, [prop.id]: true }));
    if (!effectiveReviewId) {
      setSavingMsg("Saved!");
      setTimeout(() => setSavingMsg(""), 2000);
      setMarketViewMode("list");
      return;
    }
    setSavingMsg("Saving market data...");
    try {
      const existingRev = prop.revSnap || {};
      const existingDetails = existingRev.detailsJson || {};
      await savePropertySnapshotsApi(effectiveReviewId, [
        {
          propertyId: prop.id,
          snapshotPoint: "REVIEW_DATE",
          valuation: parseNum(
            existingRev.valuation ?? prop.rawProperty?.currentValuation ?? prop.rawProperty?.purchasePrice,
            0
          ),
          weeklyRent: parseNum(existingRev.weeklyRent ?? prop.rawProperty?.weeklyRent, 0),
          marketWeeklyRent: parseNum(existingRev.marketWeeklyRent, 0),
          annualGrossRent: parseNum(existingRev.annualGrossRent, 0),
          status: existingRev.status || "In Progress",
          detailsJson: {
            ...existingDetails,
            marketDataRows: rowsToSave,
            marketDataUpdated: true,
          },
        },
      ]);
      const allCompleted = computeAllUnderlyingCompleted({
        marketUpdatedPropertyId: prop.id,
      });
      await updateFinDataStatusApi(
        effectiveReviewId,
        allCompleted ? "COMPLETED" : "IN_PROGRESS"
      );
      await onDataChanged?.();
      setSavingMsg("Saved to database!");
      setTimeout(() => setSavingMsg(""), 2000);
      setMarketViewMode("list");
    } catch (err) {
      console.error("Failed to save property market data:", err);
      setSavingMsg("Failed to save market data");
    }
  };

  // Helper Input matching Figma Property Data input boxes (h-[48px] bg-[#F7F8FA] border-[#D8E0E8])
  const isOwnerOccupied = useMemo(() => {
    if (!selectedProperty) return false;
    const rawType = String(selectedProperty.rawProperty?.type || "").toUpperCase();
    const purposeStr = String(selectedProperty.purpose || "").toLowerCase();
    return (
      rawType === "OWNER_OCCUPIED" ||
      purposeStr.includes("owner") ||
      purposeStr.includes("ppor") ||
      purposeStr === "oo"
    );
  }, [selectedProperty]);

  const handleRentFrequencyChange = (nextFreq: RentFrequency) => {
    if (nextFreq === rentFrequency) return;
    const convertStr = (val: string) => {
      const n = parseNum(val, 0);
      if (n <= 0) return val;
      const weekly = rentToWeekly(n, rentFrequency);
      return fmtMoney(rentFromWeekly(weekly, nextFreq));
    };
    setEofyRent((prev) => convertStr(prev));
    setEofyMarketRent((prev) => convertStr(prev));
    setReviewRent((prev) => convertStr(prev));
    setReviewMarketRent((prev) => convertStr(prev));
    setRentFrequency(nextFreq);
  };

  const renderPropertyField = (
    label: string,
    value: string,
    onChange: (val: string) => void,
    required: boolean = false,
    placeholder: string = "$ Enter amount",
    disabled: boolean = false,
    disabledTitle?: string,
    whiteBg: boolean = false
  ) => (
    <div>
      <label className="flex items-center gap-1.5 font-['Poppins',sans-serif] font-medium text-[15px] leading-none tracking-normal text-[#1A1C1E] mb-[10px]">
        <span>
          {label} {required && <span className="text-[#BCBCBC] ml-0.5">*</span>}
        </span>
        {disabled && (
          <Lock
            className="w-3.5 h-3.5 text-[#94A3B8] shrink-0"
            aria-label={disabledTitle || "Locked"}
          />
        )}
      </label>
      <input
        type="text"
        value={value}
        disabled={disabled}
        readOnly={disabled}
        title={disabled ? disabledTitle || "Locked for Owner Occupied property" : undefined}
        onFocus={(e) => {
          if (disabled) return;
          if (value === "$0" || value === "0") {
            onChange("");
          } else {
            e.target.select();
          }
        }}
        onChange={(e) => {
          if (disabled) return;
          onChange(cleanMoneyInput(e.target.value));
        }}
        placeholder={disabled ? "N/A (Owner Occ)" : placeholder}
        className={`w-full h-[48px] px-[12px] py-[10px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-none tracking-normal transition-colors ${
          disabled
            ? "bg-[#EEF1F5] border-[1.19px] border-[#E2E8F0] text-[#94A3B8] placeholder:text-[#94A3B8] cursor-not-allowed"
            : `${whiteBg ? "bg-white" : "bg-[#F9F9F9]"} border-[1.19px] border-[#DEDEDE] text-[#423B3B] placeholder:text-[#BCBCBC] focus:bg-white focus:outline-none focus:border-[#0E2841]`
        }`}
      />
    </div>
  );

  // Determine whether the 4 pill tabs should be shown
  // In Figma Frames 630:5992 & 625:6863 (Detail views of single Property/Loan), pill tabs are hidden.
  // In Frames 513:9950, 740:7771, 741:9632, 741:10664, pill tabs are displayed.
  const showPillTabs =
    activeTab === "household-income" ||
    activeTab === "market-data" ||
    (activeTab === "property-data" && propertyViewMode === "list") ||
    (activeTab === "loan-data" && loanViewMode === "list");

  return (
    <div className="w-full select-none animate-in fade-in-50 duration-200 font-['Poppins',sans-serif]">
      {/* ========================================================================= */}
      {/* Dynamic Breadcrumbs matching Figma Frames 513:9950, 630:5992, 625:6863    */}
      {/* ========================================================================= */}
      <div className="mb-2.5">
        {activeTab === "household-income" && (
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="flex items-center gap-1.5 font-['Inter',sans-serif] font-medium text-[14px] leading-[20px] tracking-[-0.006em] text-[#8B8585] hover:text-[#0E2841] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 stroke-[1.8]" />
            <span>Back to Household Hub - Review Workspace</span>
          </button>
        )}

        {activeTab === "property-data" && (
          <>
            {propertyViewMode === "detail" ? (
              <button
                type="button"
                onClick={() => setPropertyViewMode("list")}
                className="flex items-center gap-1.5 font-[family-name:var(--font-inter)] font-medium text-[14px] leading-[20px] tracking-[-0.006em] text-[#1A1C1E] hover:text-[#0E2841] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 stroke-[1.8]" />
                <span>BACK to Fin Data Input - Property Data.</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onBackToWorkspace}
                className="flex items-center gap-1.5 font-['Inter',sans-serif] font-medium text-[14px] leading-[20px] tracking-[-0.006em] text-[#8B8585] hover:text-[#0E2841] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 stroke-[1.8]" />
                <span>Back to Household Hub - Review Workspace</span>
              </button>
            )}
          </>
        )}

        {activeTab === "loan-data" && (
          <>
            {loanViewMode === "detail" ? (
              <button
                type="button"
                onClick={() => setLoanViewMode("list")}
                className="flex items-center gap-1.5 font-['Inter',sans-serif] font-medium text-[14px] leading-[20px] tracking-[-0.006em] text-[#8B8585] hover:text-[#0E2841] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 stroke-[1.8]" />
                <span>Back to Loan Data</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onBackToWorkspace}
                className="flex items-center gap-1.5 font-['Inter',sans-serif] font-medium text-[14px] leading-[20px] tracking-[-0.006em] text-[#8B8585] hover:text-[#0E2841] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 stroke-[1.8]" />
                <span>Back to Household Hub</span>
              </button>
            )}
          </>
        )}

        {activeTab === "market-data" && (
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="flex items-center gap-1.5 font-['Inter',sans-serif] font-medium text-[14px] leading-[20px] tracking-[-0.006em] text-[#8B8585] hover:text-[#0E2841] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 stroke-[1.8]" />
            <span>Back to Household Hub</span>
          </button>
        )}
      </div>

      {/* ========================================================================= */}
      {/* Main Title matching Figma (Poppins 700, 18px, 140%, -2%, #0E2841)         */}
      {/* ========================================================================= */}
      <div className="mb-5">
        <h1 className="font-['Poppins',sans-serif] font-bold text-[18px] leading-[140%] tracking-[-0.02em] text-[#0E2841]">
          <span>Financial data input,</span>{" "}
          <span>{householdName} &nbsp;-- {year}</span>{" "}
          {activeTab === "property-data" && propertyViewMode === "detail" ? (
            <span
              className={
                selectedPropertyStatus === "Completed"
                  ? "text-[#1F6B04] font-bold"
                  : selectedPropertyStatus === "In Progress"
                  ? "text-[#C66900] font-bold"
                  : "text-[#8C9BA8] font-bold"
              }
            >
              {propertySavedAt && selectedPropertyStatus !== "Not Started"
                ? `${selectedPropertyStatus} – Saved ${formatSavedDateTime(propertySavedAt)}`
                : selectedPropertyStatus}
            </span>
          ) : activeTab === "loan-data" && loanViewMode === "detail" ? (
            <span
              className={
                loanStatus === "Completed"
                  ? "text-[#071E36] font-bold"
                  : loanStatus === "In progress" || loanStatus === "In Progress"
                  ? "text-[#C66900] font-bold"
                  : "text-[#8C9BA8] font-bold"
              }
            >
              {loanSavedAt && loanStatus !== "Not Started"
                ? `${
                    loanStatus === "In progress" ? "In Progress" : loanStatus
                  } – Saved ${formatSavedDateTime(loanSavedAt)}`
                : loanStatus === "In progress"
                ? "In Progress"
                : loanStatus}
            </span>
          ) : (
            <span
              className={
                effectiveFinDataStatus === "Completed"
                  ? "text-[#18794E] font-bold"
                  : "text-[#C66900] font-bold"
              }
            >
              {effectiveFinDataStatus}
            </span>
          )}
        </h1>
      </div>

      {/* ========================================================================= */}
      {/* 4 Pill Sub-tabs (Figma Views component 515:10725 / 740:7800 / 741:11006)  */}
      {/* ========================================================================= */}
      {showPillTabs && (
        <div className="views-tab-bar mb-[29px]">
          {[
            { id: "household-income" as FinDataTab, label: "Household Income" },
            { id: "property-data" as FinDataTab, label: "Property Data" },
            { id: "loan-data" as FinDataTab, label: "Loan Data" },
            { id: "market-data" as FinDataTab, label: "Market Data" },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === "property-data") setPropertyViewMode("list");
                  if (tab.id === "loan-data") setLoanViewMode("list");
                  if (tab.id === "market-data") {
                    setMarketViewMode("list");
                    setIsAddingMarketRow(false);
                  }
                }}
                className={isActive ? "views-tab-item-active" : "views-tab-item"}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: Household Income (Figma Frame 513:9950 & Reference Screenshot)      */}
      {/* ========================================================================= */}
      {activeTab === "household-income" && (
        <div className="space-y-6">
          <div>
            {/* Section Heading matching Figma Frame 617:5699 */}
            <div className="mb-6">
              <h2 className="font-['Poppins',sans-serif] font-bold text-[18px] leading-[190%] tracking-[-0.02em] text-[#0E2841]">
                1. Household Income &amp; Liquidity
              </h2>
              <p className="font-['Poppins',sans-serif] font-medium text-[12px] leading-[190%] tracking-[-0.02em] text-[#0E2841]">
                Annual earned remuneration, superannuation, and distributions for
                household entities{year ? ` in FY${year}` : ""}
              </p>
            </div>

            {/* Remuneration Table (Figma Frame 617:5704) */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr>
                    <th className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize w-[22%]">
                      <div className="flex items-center gap-2 cursor-pointer">
                        <span>Client</span>
                        <TableSortArrow />
                      </div>
                    </th>
                    <th className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize w-[22%]">
                      <div className="flex items-center gap-2 cursor-pointer">
                        <span>Entity</span>
                        <TableSortArrow />
                      </div>
                    </th>
                    <th className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize w-[21%]">
                      <div className="flex items-center gap-2 cursor-pointer">
                        <span>Salary ($)</span>
                        <TableSortArrow />
                      </div>
                    </th>
                    <th className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize w-[21%]">
                      <div className="flex items-center gap-2 cursor-pointer">
                        <span>Marginal Tax Rate</span>
                        <TableSortArrow />
                      </div>
                    </th>
                    <th className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize w-[14%]">
                      <div className="flex items-center gap-2 cursor-pointer">
                        <span>Super Balance</span>
                        <TableSortArrow />
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {salaryRows.map((row) => (
                    <tr key={row.id} className="h-[60px]">
                      <td className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                        {row.client}
                      </td>
                      <td className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                        {row.entity}
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="text"
                          value={row.salary}
                          onFocus={(e) => {
                            if (row.salary === "$0" || row.salary === "0") {
                              setSalaryRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, salary: "" } : r
                                )
                              );
                            } else {
                              e.target.select();
                            }
                          }}
                          onChange={(e) => {
                            const val = cleanMoneyInput(e.target.value);
                            setSalaryRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, salary: val } : r
                              )
                            );
                          }}
                          placeholder="$ Enter amount"
                          className="h-[40px] px-3 bg-[#F9F9F9] border-[0.82px] border-[#DEDEDE] rounded-[8.28px] font-['Poppins',sans-serif] font-medium text-[12px] leading-[100%] tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] w-[134px] focus:bg-white focus:outline-none focus:border-[#0E2841] transition-colors"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="text"
                          value={row.taxRate}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSalaryRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, taxRate: val } : r
                              )
                            );
                          }}
                          placeholder="Enter %"
                          className="h-[40px] px-3 bg-[#F9F9F9] border-[0.82px] border-[#DEDEDE] rounded-[8.28px] font-['Poppins',sans-serif] font-medium text-[12px] leading-[100%] tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] w-[110px] focus:bg-white focus:outline-none focus:border-[#0E2841] transition-colors"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="text"
                          value={row.superAmount}
                          onFocus={(e) => {
                            if (row.superAmount === "$0" || row.superAmount === "0") {
                              setSalaryRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, superAmount: "" } : r
                                )
                              );
                            } else {
                              e.target.select();
                            }
                          }}
                          onChange={(e) => {
                            const val = cleanMoneyInput(e.target.value);
                            setSalaryRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, superAmount: val } : r
                              )
                            );
                          }}
                          placeholder="$ Enter amount"
                          className="h-[40px] px-3 bg-[#F9F9F9] border-[0.82px] border-[#DEDEDE] rounded-[8.28px] font-['Poppins',sans-serif] font-medium text-[12px] leading-[100%] tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] w-[136px] focus:bg-white focus:outline-none focus:border-[#0E2841] transition-colors"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Line 93 & Total Row */}
            <div className="mt-4 pt-5 border-t border-[#EDEDF0] grid grid-cols-1 sm:grid-cols-12 items-center gap-4">
              <div className="sm:col-span-5 font-['Poppins',sans-serif] font-bold text-[18px] leading-[190%] tracking-[-0.02em] text-[#0E2841]">
                Total
              </div>
              <div className="sm:col-span-4 font-['Poppins',sans-serif] font-bold text-[14px] leading-[190%] tracking-[-0.02em] text-[#1A1C1E]">
                Combined Salary: {fmtMoney(combinedSalaryTotal)}
              </div>
              <div className="sm:col-span-3 font-['Poppins',sans-serif] font-bold text-[14px] leading-[190%] tracking-[-0.02em] text-[#1A1C1E] sm:text-right pr-2">
                Total Super: {fmtMoney(totalSuperSum)}
              </div>
            </div>

            {/* Inner Card 2: Combined Salary & Liquidity (Figma Frame 2147240856) */}
            <div className="mt-7 bg-[#F9F9F9] rounded-[12px] pt-[24px] pr-[32px] pb-[30px] pl-[32px] border-[1.19px] border-[#DEDEDE] flex flex-col gap-[19px]">
              <h3 className="font-['Poppins',sans-serif] font-bold text-[20px] leading-[100%] tracking-[-0.02em] text-[#0E2841]">
                Combined Salary: {fmtMoney(combinedSalaryTotal)}
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-[43px] gap-y-[19px]">
                {/* Row 1 Left: Household Expenditure (Figma 651:2516) */}
                <div className="flex flex-col gap-[9.55px]">
                  <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-normal text-[#1A1C1E]">
                    Household Expenditure
                  </label>
                  <input
                    type="text"
                    value={householdExpenditure}
                    onFocus={(e) =>
                      handleMoneyFocus(e, householdExpenditure, setHouseholdExpenditure)
                    }
                    onClick={() => {
                      if (householdExpenditure === "$0" || householdExpenditure === "0") {
                        setHouseholdExpenditure("");
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "$" && (householdExpenditure === "$0" || householdExpenditure === "0")) {
                        e.preventDefault();
                        setHouseholdExpenditure("$");
                      }
                    }}
                    onChange={(e) =>
                      setHouseholdExpenditure(cleanMoneyInput(e.target.value))
                    }
                    placeholder="$ Enter amount"
                    className="w-full h-[48px] py-[10px] px-[12px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] focus:bg-white focus:outline-none focus:border-[#0E2841] transition-colors"
                  />
                </div>

                {/* Row 1 Right: Credit Card Limit (Figma 619:5956) */}
                <div className="flex flex-col gap-[9.55px]">
                  <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-normal text-[#1A1C1E]">
                    Credit Card Limit
                  </label>
                  <input
                    type="text"
                    value={creditCardLimit}
                    onFocus={(e) =>
                      handleMoneyFocus(e, creditCardLimit, setCreditCardLimit)
                    }
                    onClick={() => {
                      if (creditCardLimit === "$0" || creditCardLimit === "0") {
                        setCreditCardLimit("");
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "$" && (creditCardLimit === "$0" || creditCardLimit === "0")) {
                        e.preventDefault();
                        setCreditCardLimit("$");
                      }
                    }}
                    onChange={(e) =>
                      setCreditCardLimit(cleanMoneyInput(e.target.value))
                    }
                    placeholder="$ Enter amount"
                    className="w-full h-[48px] py-[10px] px-[12px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] focus:bg-white focus:outline-none focus:border-[#0E2841] transition-colors"
                  />
                </div>

                {/* Row 2 Left: Other Liabilities (Figma 799:9562) */}
                <div className="flex flex-col gap-[9.55px]">
                  <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-normal text-[#1A1C1E]">
                    Other Liabilities
                  </label>
                  <input
                    type="text"
                    value={otherLiabilities}
                    onFocus={(e) =>
                      handleMoneyFocus(e, otherLiabilities, setOtherLiabilities)
                    }
                    onClick={() => {
                      if (otherLiabilities === "$0" || otherLiabilities === "0") {
                        setOtherLiabilities("");
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "$" && (otherLiabilities === "$0" || otherLiabilities === "0")) {
                        e.preventDefault();
                        setOtherLiabilities("$");
                      }
                    }}
                    onChange={(e) =>
                      setOtherLiabilities(cleanMoneyInput(e.target.value))
                    }
                    placeholder="$ Enter amount"
                    className="w-full h-[48px] py-[10px] px-[12px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] focus:bg-white focus:outline-none focus:border-[#0E2841] transition-colors"
                  />
                </div>

                {/* Row 2 Right: Monthly Payments (Figma 799:9553) */}
                <div className="flex flex-col gap-[9.55px]">
                  <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-normal text-[#1A1C1E]">
                    Monthly Payments
                  </label>
                  <input
                    type="text"
                    value={monthlyPayments}
                    onFocus={(e) =>
                      handleMoneyFocus(e, monthlyPayments, setMonthlyPayments)
                    }
                    onClick={() => {
                      if (monthlyPayments === "$0" || monthlyPayments === "0") {
                        setMonthlyPayments("");
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "$" && (monthlyPayments === "$0" || monthlyPayments === "0")) {
                        e.preventDefault();
                        setMonthlyPayments("$");
                      }
                    }}
                    onChange={(e) =>
                      setMonthlyPayments(cleanMoneyInput(e.target.value))
                    }
                    placeholder="$ Enter amount"
                    className="w-full h-[48px] py-[10px] px-[12px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] focus:bg-white focus:outline-none focus:border-[#0E2841] transition-colors"
                  />
                </div>

                {/* Row 3 Left: Borrowing Capacity (Figma 799:9581) */}
                <div className="flex flex-col gap-[9.55px]">
                  <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-normal text-[#1A1C1E]">
                    Borrowing Capacity
                  </label>
                  <input
                    type="text"
                    value={borrowingCapacity}
                    onFocus={(e) =>
                      handleMoneyFocus(e, borrowingCapacity, setBorrowingCapacity)
                    }
                    onClick={() => {
                      if (borrowingCapacity === "$0" || borrowingCapacity === "0") {
                        setBorrowingCapacity("");
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "$" && (borrowingCapacity === "$0" || borrowingCapacity === "0")) {
                        e.preventDefault();
                        setBorrowingCapacity("$");
                      }
                    }}
                    onChange={(e) =>
                      setBorrowingCapacity(cleanMoneyInput(e.target.value))
                    }
                    placeholder="$ Enter amount"
                    className="w-full h-[48px] py-[10px] px-[12px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] focus:bg-white focus:outline-none focus:border-[#0E2841] transition-colors"
                  />
                </div>

                {/* Row 3 Right: Cash (Figma 799:9572) */}
                <div className="flex flex-col gap-[9.55px]">
                  <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-normal text-[#1A1C1E]">
                    Cash
                  </label>
                  <input
                    type="text"
                    value={cash}
                    onFocus={(e) => handleMoneyFocus(e, cash, setCash)}
                    onClick={() => {
                      if (cash === "$0" || cash === "0") {
                        setCash("");
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "$" && (cash === "$0" || cash === "0")) {
                        e.preventDefault();
                        setCash("$");
                      }
                    }}
                    onChange={(e) => setCash(cleanMoneyInput(e.target.value))}
                    placeholder="$ Enter amount"
                    className="w-full h-[48px] py-[10px] px-[12px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] focus:bg-white focus:outline-none focus:border-[#0E2841] transition-colors"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom-right Actions matching Figma Frame 2147240850 */}
          <div className="flex flex-wrap items-center justify-end gap-3">
            {savingMsg && (
              <span className="font-['Poppins',sans-serif] text-[13px] text-[#18794E] font-medium">
                {savingMsg}
              </span>
            )}
            <button
              type="button"
              onClick={handleSaveHouseholdIncome}
              className="h-[40px] px-5 rounded-[8px] border border-[#0E2841] bg-white hover:bg-[#EFF3F7] font-['Poppins',sans-serif] font-medium text-[14px] leading-[100%] tracking-normal text-[#0E2841] text-center inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              Save Income &amp; Liquidity
            </button>
            <button
              type="button"
              onClick={async () => {
                await handleSaveHouseholdIncome();
                setActiveTab("property-data");
                setPropertyViewMode("list");
              }}
              className="h-[40px] min-w-[216px] px-5 rounded-[8px] bg-[#0E2841] hover:bg-[#163859] font-['Poppins',sans-serif] font-medium text-[14px] leading-[100%] tracking-normal text-white text-center inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              Proceed to Property Data
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: Property Data (Figma Frame 630:5992 & Frame 740:7771)              */}
      {/* ========================================================================= */}
      {activeTab === "property-data" && (
        <>
          {/* Detail View (Figma Frame 630:5992) */}
          {propertyViewMode === "detail" ? (
            <div className="space-y-6">
              {/* Card 1: Property Header Card (Figma 630:6045, height=175) */}
              <div className="bg-white rounded-[12px] px-7 py-8 min-h-[175px] flex items-center shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] border-b-[3px] border-[#EDEDF0]">
                <div className="w-full flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  {/* Left: Property Title + Single-line Address */}
                  <div className="min-w-0">
                    <div className="font-['Poppins',sans-serif] text-[18px] font-bold leading-[1.9] tracking-[-0.02em] text-[#0E2841] mb-1">
                      Property
                    </div>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setIsPropertyDropdownOpen(!isPropertyDropdownOpen)
                        }
                        className="text-left hover:opacity-80 transition-opacity cursor-pointer"
                      >
                        <h2 className="text-[18px] font-bold text-[#1A1C1E] whitespace-nowrap">
                          {selectedProperty.address} ({selectedProperty.purpose})
                        </h2>
                      </button>

                      {isPropertyDropdownOpen && (
                        <div className="absolute left-0 top-full mt-2 w-[380px] bg-white rounded-xl shadow-xl border border-gray-100 p-2 z-30">
                          <div className="text-[11px] font-semibold text-[#8C9BA8] px-3 py-1.5 uppercase">
                            Select Property
                          </div>
                          {properties.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setSelectedPropertyId(p.id);
                                setIsPropertyDropdownOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-lg text-[13px] flex items-center justify-between transition-colors cursor-pointer ${
                                p.id === selectedProperty.id
                                  ? "bg-[#071E36] text-white font-medium"
                                  : "text-[#1A1C1E] hover:bg-gray-50"
                              }`}
                            >
                              <span className="truncate">{p.address}</span>
                              <span className="text-[11px] ml-2 opacity-80 shrink-0">
                                {p.type}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Stacked Status/Purpose/Type column + Sold Date input (Figma 630:6447) */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-8 lg:gap-12 shrink-0">
                    <div className="font-[family-name:var(--font-gantari)] font-medium text-[14px] leading-[20px] tracking-normal text-[#1A1C1E] space-y-0.5">
                      <div>
                        <span>Status: </span>
                        <span
                          className={`font-bold ${
                            selectedProperty.status === "Completed"
                              ? "text-[#1F6B04]"
                              : "text-[#C66900]"
                          }`}
                        >
                          {selectedProperty.status}
                        </span>
                      </div>
                      <div>
                        <span>Purpose: </span>
                        <span>{selectedProperty.purpose}</span>
                      </div>
                      <div>
                        <span>Type: </span>
                        <span>{selectedProperty.type}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3.5">
                      <span className="font-['Poppins',sans-serif] text-[14px] font-medium leading-[20px] tracking-normal text-[#1A1C1E] whitespace-nowrap">
                        Sold Date
                      </span>
                      <DateInput
                        value={soldDate}
                        onChange={setSoldDate}
                        placeholder="dd-mm-yyyy"
                        className="h-[48px] w-[152px] pl-[10px] !pr-[36px] !bg-[#F9FBFF] !border-[0.8px] !border-[#A9B6CA] rounded-[10px] font-['Poppins',sans-serif] font-medium text-[14px] leading-[20px] tracking-normal text-[#1A1C1E] placeholder:!text-[#A0A0A0] ![background-image:url('/images/ui/calendar-03-dark.svg')] ![background-size:18px_20px] focus:outline-none focus:!border-[#0E2841] transition-colors"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Cards 2 & 3: Two Comparison Cards (Figma 630:6473 & 630:6568) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                {/* Left Card: Valuation & Rents */}
                <div className="bg-white rounded-[12px] p-6 sm:p-7 shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] border-b-[3px] border-[#EDEDF0]">
                  <div className="pb-4 border-b border-[#BCBCBC]/[0.28] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="font-['Poppins',sans-serif] text-[18px] font-bold leading-[1.9] tracking-[-0.02em] text-[#0E2841]">
                        Valuation &amp; Rents
                      </h3>
                      {isOwnerOccupied && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F1F5F9] text-[#64748B] border border-[#E2E8F0]">
                          <Lock className="w-3 h-3" />
                          Rent Locked (Owner Occ)
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-5">
                    <p className="font-['Poppins',sans-serif] font-bold text-[16px] leading-none tracking-normal text-[#1A1C1E] mb-3">
                      EOFY Data
                    </p>
                    {renderPropertyField(
                      "Valuation ($)",
                      eofyValuation,
                      setEofyValuation,
                      false,
                      "$840000",
                      false,
                      undefined,
                      true
                    )}
                  </div>

                  {/* Rent Period Dropdown inside card (Figma) */}
                  <div className="mt-5">
                    <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-none tracking-normal text-[#1A1C1E] mb-[10px]">
                      Rent Period
                    </label>
                    <div className="relative">
                      <select
                        value={rentFrequency}
                        disabled={isOwnerOccupied}
                        onChange={(e) =>
                          handleRentFrequencyChange(
                            e.target.value as RentFrequency
                          )
                        }
                        aria-label="Rent Period"
                        className={`w-full h-[48px] pl-[12px] pr-[36px] py-[10px] rounded-[12px] border-[1.19px] font-['Poppins',sans-serif] font-medium text-[15px] leading-none tracking-normal appearance-none ![background-image:none] transition-colors ${
                          isOwnerOccupied
                            ? "bg-[#EEF1F5] border-[#E2E8F0] text-[#94A3B8] cursor-not-allowed"
                            : "bg-[#F9F9F9] border-[#DEDEDE] text-[#423B3B] hover:border-[#0E2841] cursor-pointer focus:outline-none focus:bg-white focus:border-[#0E2841]"
                        }`}
                      >
                        <option value="weekly">Per Week</option>
                        <option value="fortnightly">Per Fortnight</option>
                        <option value="monthly">Per Month</option>
                      </select>
                      <img
                        src="/images/ui/select-chevron-muted.svg"
                        alt=""
                        aria-hidden="true"
                        width={15}
                        height={8}
                        className="w-[15px] h-[8px] absolute right-[14px] top-1/2 -translate-y-1/2 pointer-events-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-5 mt-5">
                    {renderPropertyField(
                      `Rent (${RENT_FREQ_SHORT[rentFrequency]}) ($)`,
                      eofyRent,
                      setEofyRent,
                      false,
                      "Enter rent amount",
                      isOwnerOccupied,
                      "Rent editing is locked for Owner Occupied properties"
                    )}
                    {renderPropertyField(
                      `Market Rent (${RENT_FREQ_SHORT[rentFrequency]}) ($)`,
                      eofyMarketRent,
                      setEofyMarketRent,
                      !isOwnerOccupied,
                      "Enter market rent",
                      isOwnerOccupied,
                      "Rent editing is locked for Owner Occupied properties"
                    )}
                  </div>
                </div>

                {/* Right Card: Review Date Data */}
                <div className="bg-white rounded-[12px] p-6 sm:p-7 shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] border-b-[3px] border-[#EDEDF0]">
                  <div className="pb-4 border-b border-[#BCBCBC]/[0.28] flex items-center justify-between gap-2">
                    <h3 className="font-['Poppins',sans-serif] text-[18px] font-bold leading-[1.9] tracking-[-0.02em] text-[#1A1C1E]">
                      Review Date Data
                    </h3>
                    <span className="font-['Poppins',sans-serif] text-[12px] font-medium leading-[1.9] tracking-[-0.02em] text-[#1A1C1E]">
                      Current Review Comparison
                    </span>
                  </div>

                  <div className="mt-5">
                    {renderPropertyField(
                      "Valuation ($)",
                      reviewValuation,
                      setReviewValuation,
                      false,
                      "$840000"
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-5 mt-5">
                    {renderPropertyField(
                      `Rent (${RENT_FREQ_SHORT[rentFrequency]}) ($)`,
                      reviewRent,
                      setReviewRent,
                      false,
                      "Enter rent amount",
                      isOwnerOccupied,
                      "Rent editing is locked for Owner Occupied properties"
                    )}
                    {renderPropertyField(
                      `Market Rent (${RENT_FREQ_SHORT[rentFrequency]}) ($)`,
                      reviewMarketRent,
                      setReviewMarketRent,
                      !isOwnerOccupied,
                      "Enter market rent",
                      isOwnerOccupied,
                      "Rent editing is locked for Owner Occupied properties"
                    )}
                  </div>
                </div>
              </div>

              {/* Card 4: Tax Return Summary & Expenses (Figma Frame 632:6724 - Separate Card!) */}
              <div className="bg-white rounded-[12px] p-6 sm:p-7 shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] border-b-[3px] border-[#EDEDF0]">
                <div className="flex items-center justify-between border-b border-[#BCBCBC]/[0.28] pb-4">
                  <h3 className="font-['Poppins',sans-serif] text-[18px] font-bold leading-[1.9] tracking-[-0.02em] text-[#1A1C1E]">
                    Tax Return Summary &amp; Expenses
                  </h3>
                  <div className="text-left leading-[18px] font-['Poppins',sans-serif]">
                    <div className="text-[12px] font-medium text-[#1A1C1E]">
                      Total Outgoings
                    </div>
                    <div className="text-[12px] font-semibold text-[#1A1C1E]">
                      {fmtMoney(totalExpensesSum)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-5">
                  {renderPropertyField(
                    "Gross Rent (Item 21)",
                    grossRent,
                    setGrossRent,
                    false,
                    "$ Enter amount"
                  )}
                  {renderPropertyField(
                    "weeks rented",
                    weeksRented,
                    setWeeksRented,
                    false,
                    "Enter weeks"
                  )}
                </div>
              </div>

              {/* Card 5: Tax Return Summary & Expenses Table */}
              <div className="bg-white rounded-[12px] p-6 sm:p-8 shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] border-b-[3px] border-[#EDEDF0]">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#BCBCBC]/[0.28] pb-5 mb-5">
                  <div>
                    <h3 className="font-['Poppins',sans-serif] text-[18px] font-bold leading-[1.9] tracking-[-0.02em] text-[#0E2841]">
                      Tax Return Summary &amp; Expenses
                    </h3>
                    <p className="font-['Poppins',sans-serif] text-[18px] font-normal leading-[1.9] tracking-[-0.02em] text-[#0E2841]">
                      Expense items and categories are centrally governed in System Settings (sorted A–Z)
                    </p>
                  </div>
                  <div className="text-left sm:text-left shrink-0 sm:min-w-[177px]">
                    <div className="font-['Poppins',sans-serif] text-[18px] font-bold leading-[1.9] tracking-[-0.02em] text-[#0E2841]">
                      Total Outgoings
                    </div>
                    <div className="font-['Poppins',sans-serif] text-[18px] font-bold leading-[1.9] tracking-[-0.02em] text-[#0E2841]">
                      {fmtMoney(totalExpensesSum)}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[680px]">
                    <thead>
                      <tr>
                        <th className="py-3 pr-4 font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-[#ACB5BB] w-[34%]">
                          <button
                            type="button"
                            onClick={() =>
                              setExpenseSortDir((prev) =>
                                prev === "asc" ? "desc" : "asc"
                              )
                            }
                            className="inline-flex items-center gap-2 cursor-pointer hover:text-[#0E2841] transition-colors"
                          >
                            <span>Expense Item</span>
                            <span
                              className={`inline-flex transition-transform ${
                                expenseSortDir === "desc" ? "rotate-180" : ""
                              }`}
                            >
                              <TableSortArrow />
                            </span>
                          </button>
                        </th>
                        <th className="py-3 px-4 font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-[#ACB5BB] w-[38%]">
                          Category
                        </th>
                        <th className="py-3 pl-4 font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-[#ACB5BB] w-[28%]">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedExpenseItems.map((item) => (
                        <tr key={item.id} className="h-[60px]">
                          <td className="py-2 pr-4 font-['Poppins',sans-serif] font-medium text-[12px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E]">
                            {item.name}
                          </td>
                          <td className="py-2 px-4 font-['Poppins',sans-serif] font-medium text-[12px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E]">
                            {item.category}
                          </td>
                          <td className="py-2 pl-4">
                            <input
                              type="text"
                              value={item.amount}
                              onFocus={(e) =>
                                handleExpenseAmountFocus(e, item.id, item.amount)
                              }
                              onChange={(e) =>
                                handleExpenseAmountChange(item.id, e.target.value)
                              }
                              onBlur={(e) =>
                                handleExpenseAmountBlur(item.id, e.target.value)
                              }
                              placeholder={item.placeholder || "$ Enter amount"}
                              className="w-full max-w-[261px] h-[48px] px-[12px] py-[10px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-none tracking-normal text-[#423B3B] placeholder:text-[#BCBCBC] focus:bg-white focus:outline-none focus:border-[#0E2841] transition-colors"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Action Buttons matching design (Back on far left, Save & Completed on far right) */}
              <div className="flex items-center justify-between pt-4">
                <button
                  type="button"
                  onClick={() => setPropertyViewMode("list")}
                  className="h-[40px] px-7 rounded-[8px] bg-[#07315B] hover:bg-[#0E2841] text-white font-['Poppins',sans-serif] font-medium text-[14px] leading-none tracking-normal text-center transition-colors cursor-pointer shadow-xs"
                >
                  Back
                </button>
                <div className="flex items-center gap-3">
                  {savingMsg && (
                    <span className="text-[13px] text-[#1F6B04] font-medium">
                      {savingMsg}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSavePropertySnapshots(false)}
                    className="h-[40px] px-7 rounded-[8px] bg-[#07315B] hover:bg-[#0E2841] text-white font-['Poppins',sans-serif] font-medium text-[14px] leading-none tracking-normal text-center transition-colors cursor-pointer shadow-xs"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSavePropertySnapshots(true)}
                    className="h-[40px] px-6 rounded-[8px] bg-[#07315B] hover:bg-[#0E2841] text-white font-['Poppins',sans-serif] font-medium text-[14px] leading-none tracking-normal text-center transition-colors cursor-pointer shadow-xs"
                  >
                    Completed
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* List View (Figma Frame 740:7771 - Property Data select single property) */
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-['Poppins',sans-serif] font-bold text-[18px] leading-[190%] tracking-[-0.02em] text-[#0E2841]">
                    Property Data
                  </h2>
                  <p className="font-['Poppins',sans-serif] font-medium text-[12px] leading-[190%] tracking-[-0.02em] text-[#0E2841]">
                    Valuations, weekly rent, and expenses{year ? ` for FY${year}` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsPropertyModalOpen(true)}
                  className="bg-[#0E2841] hover:bg-[#163859] text-white h-[40px] px-[18px] rounded-[8px] font-['Poppins',sans-serif] font-medium text-[14px] leading-[100%] flex items-center gap-[8px] transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.2]" />
                  <span>ADD NEW PROPERTY</span>
                </button>
              </div>

              <div className="bg-white rounded-[12px] py-[16px] pl-[10px] pr-[16px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[850px]">
                  <thead>
                    <tr>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Property Name</span>
                          <TableSortArrow />
                        </div>
                      </th>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Type</span>
                          <TableSortArrow />
                        </div>
                      </th>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Purpose</span>
                          <TableSortArrow />
                        </div>
                      </th>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Rent</span>
                          <TableSortArrow />
                        </div>
                      </th>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Review Valuation</span>
                          <TableSortArrow />
                        </div>
                      </th>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Status</span>
                          <TableSortArrow />
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {properties.map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => {
                          setSelectedPropertyId(p.id);
                          setPropertyViewMode("detail");
                        }}
                        className="hover:bg-[#FBFBFC] cursor-pointer transition-colors h-[60px]"
                      >
                        <td className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {p.listName || p.address}
                        </td>
                        <td className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {p.listType || p.type}
                        </td>
                        <td className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {p.purpose}
                        </td>
                        <td className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {p.rentWeekly}
                        </td>
                        <td className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {p.reviewValuation}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`underline font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] capitalize ${
                              p.status === "Completed"
                                ? "text-[#1F6B04]"
                                : "text-[#C66900]"
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: Loan Data (Figma Frame 625:6863 & Frame 741:9632)                  */}
      {/* ========================================================================= */}
      {activeTab === "loan-data" && (
        <>
          {/* Detail View (Figma Frame 625:6863 - Matches Reference Screenshot) */}
          {loanViewMode === "detail" ? (
            <div className="space-y-6">
              {/* Card 1: Top Loan Header Card (Figma 625:6980) */}
              <div className="bg-white rounded-[12px] py-[16px] pl-[16px] pr-[20px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-['Poppins',sans-serif] font-bold text-[18px] leading-[190%] tracking-[-0.02em] text-[#0E2841]">
                      Loan Reference
                    </div>
                    <div className="relative mt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setIsLoanDropdownOpen(!isLoanDropdownOpen)
                        }
                        className="text-left hover:opacity-80 transition-opacity cursor-pointer"
                      >
                        <h2 className="font-['Poppins',sans-serif] font-bold text-[18px] leading-[190%] tracking-[-0.02em] text-[#0E2841] capitalize">
                          {selectedLoan.title}
                        </h2>
                      </button>

                      {isLoanDropdownOpen && (
                        <div className="absolute left-0 top-full mt-2 w-[400px] bg-white rounded-xl shadow-xl border border-gray-100 p-2 z-30">
                          <div className="text-[11px] font-semibold text-[#8C9BA8] px-3 py-1.5 uppercase">
                            Select Loan Facility
                          </div>
                          {loans.map((l) => (
                            <button
                              key={l.id}
                              type="button"
                              onClick={() => {
                                setSelectedLoanId(l.id);
                                setIsLoanDropdownOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-lg text-[13px] flex items-center justify-between transition-colors cursor-pointer ${
                                l.id === selectedLoan.id
                                  ? "bg-[#0E2841] text-white font-medium"
                                  : "text-[#1A1C1E] hover:bg-gray-50"
                              }`}
                            >
                              <span className="truncate">{l.title}</span>
                              <span className="text-[11px] ml-2 opacity-80 shrink-0">
                                {l.facilityId}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col sm:items-end gap-1 shrink-0">
                    <span className="font-['Gantari',sans-serif] font-medium text-[14px] leading-[20px] tracking-normal text-[#8B8585] whitespace-nowrap">
                      Facility ID: {selectedLoan.facilityId}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 2: Facility Master Specification (Figma Frame 48096540) */}
              <div className="bg-white rounded-[12px] py-[16px] pl-[16px] pr-[20px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="font-['Poppins',sans-serif] font-bold text-[18px] leading-[190%] tracking-[-0.02em] text-[#0E2841]">
                    Facility Master Specification
                  </h3>

                  <div className="flex items-center gap-[14px]">
                    <div
                      onClick={() => setIsLoanClosed(!isLoanClosed)}
                      className="flex items-center gap-2.5 cursor-pointer select-none"
                    >
                      <button
                        type="button"
                        aria-label="Toggle loan closed"
                        className={`w-[16px] h-[16px] rounded-[4px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          isLoanClosed
                            ? "bg-[#1A1C1E] border-[#1A1C1E] text-white"
                            : "border-[#D1D5DB] bg-white"
                        }`}
                      >
                        {isLoanClosed && (
                          <Check className="w-3 h-3 stroke-[3]" />
                        )}
                      </button>
                      <span className="font-['Poppins',sans-serif] font-medium text-[14px] leading-[20px] tracking-normal text-[#1A1C1E] whitespace-nowrap">
                        Loan closed:
                      </span>
                    </div>

                    <DateInput
                      value={loanClosedDate}
                      onChange={setLoanClosedDate}
                      placeholder="dd-mm-yyyy"
                      className="h-[44px] w-[156px] py-[10px] pl-[12px] !pr-[36px] !bg-white !border !border-[#EBEBEB] rounded-[10px] font-['Poppins',sans-serif] font-medium text-[14px] leading-[20px] tracking-normal text-[#1A1C1E] placeholder:!text-[#1A1C1E] shadow-[0px_1px_2px_rgba(10,13,20,0.03)] ![background-image:url('/images/ui/calendar-03-dark.svg')] ![background-size:18px_18px] focus:outline-none focus:!border-[#0E2841] transition-colors"
                    />
                  </div>
                </div>

                {/* Specification Table (Figma 625:7113) */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[820px]">
                    <thead>
                      <tr>
                        <th className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] whitespace-nowrap">
                          <div className="flex items-center gap-1.5 cursor-pointer">
                            <span>Lender</span>
                            <TableSortArrow />
                          </div>
                        </th>
                        <th className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] whitespace-nowrap">
                          <div className="flex items-center gap-1.5 cursor-pointer">
                            <span>TC&amp;H Loan</span>
                            <TableSortArrow />
                          </div>
                        </th>
                        <th className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] whitespace-nowrap">
                          <div className="flex items-center gap-1.5 cursor-pointer">
                            <span>Purpose</span>
                            <TableSortArrow />
                          </div>
                        </th>
                        <th className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] whitespace-nowrap">
                          <div className="flex items-center gap-1.5 cursor-pointer">
                            <span>Repayment</span>
                            <TableSortArrow />
                          </div>
                        </th>
                        <th className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] whitespace-nowrap">
                          <div className="flex items-center gap-1.5 cursor-pointer">
                            <span>Rate Type</span>
                            <TableSortArrow />
                          </div>
                        </th>
                        <th className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] whitespace-nowrap">
                          <div className="flex items-center gap-1.5 cursor-pointer">
                            <span>IO Expiry</span>
                            <TableSortArrow />
                          </div>
                        </th>
                        <th className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] whitespace-nowrap">
                          <div className="flex items-center gap-1.5 cursor-pointer">
                            <span>Fixed Expiry</span>
                            <TableSortArrow />
                          </div>
                        </th>
                        <th className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] whitespace-nowrap">
                          <div className="flex items-center gap-1.5 cursor-pointer">
                            <span>Maturity</span>
                            <TableSortArrow />
                          </div>
                        </th>
                        <th className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] whitespace-nowrap">
                          <div className="flex items-center gap-1.5 cursor-pointer">
                            <span>Security 1</span>
                            <TableSortArrow />
                          </div>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E] whitespace-nowrap">
                          {selectedLoan.lender}
                        </td>
                        <td className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {selectedLoan.isTchLoan ?? "yes"}
                        </td>
                        <td className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E] whitespace-nowrap">
                          {selectedLoan.purpose}
                        </td>
                        <td className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E] max-w-[115px]">
                          {selectedLoan.repayment}
                        </td>
                        <td className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {selectedLoan.rateType}
                        </td>
                        <td className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {!selectedLoan.ioExpiry ||
                          selectedLoan.ioExpiry === "----" ||
                          selectedLoan.ioExpiry === "-"
                            ? "N/A"
                            : selectedLoan.ioExpiry}
                        </td>
                        <td className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {!selectedLoan.fixedExpiry ||
                          selectedLoan.fixedExpiry === "----" ||
                          selectedLoan.fixedExpiry === "-"
                            ? "N/A"
                            : selectedLoan.fixedExpiry}
                        </td>
                        <td className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E] whitespace-nowrap">
                          {selectedLoan.maturity}
                        </td>
                        <td className="py-3.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E] max-w-[175px]">
                          <div className="line-clamp-2" title={selectedLoan.security1}>
                            {selectedLoan.security1}
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Card 3: Annual Financial Metrics (Figma Frame 48096541) */}
              <div className="bg-white rounded-[12px] py-[16px] pl-[16px] pr-[20px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] space-y-5">
                <div>
                  <h3 className="font-['Poppins',sans-serif] font-bold text-[18px] leading-[190%] tracking-[-0.02em] text-[#0E2841]">
                    Annual Financial Metrics
                  </h3>
                  <p className="font-['Poppins',sans-serif] font-medium text-[12px] leading-[190%] tracking-[-0.02em] text-[#0E2841]">
                    Input EOFY values, review date status, and market benchmark
                    comparison
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[680px]">
                    <thead>
                      <tr>
                        <th className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] w-[30%] whitespace-nowrap">
                          <div className="flex items-center gap-1.5 cursor-pointer">
                            <span>Description</span>
                            <TableSortArrow />
                          </div>
                        </th>
                        <th className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] w-[26%] whitespace-nowrap">
                          <div className="flex items-center gap-1.5 cursor-pointer">
                            <span>EOFY</span>
                            <TableSortArrow />
                          </div>
                        </th>
                        <th className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] w-[28%] whitespace-nowrap">
                          <div className="flex items-center gap-1.5 cursor-pointer">
                            <span>REVIEW DATE</span>
                            <TableSortArrow />
                          </div>
                        </th>
                        <th className="py-2.5 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] w-[16%] whitespace-nowrap">
                          <div className="flex items-center gap-1.5 cursor-pointer">
                            <span>CURRENT MARKET RATE</span>
                            <TableSortArrow />
                          </div>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="h-[52px]">
                        <td className="py-3 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          Loan Balance
                        </td>
                        <td className="py-3 px-2">
                          <input
                            type="text"
                            value={loanBalanceEofy}
                            placeholder="$ Enter amount"
                            onFocus={(e) => {
                              if (loanBalanceEofy === "$0" || loanBalanceEofy === "0") {
                                setLoanBalanceEofy("");
                              } else {
                                e.target.select();
                              }
                            }}
                            onChange={(e) => setLoanBalanceEofy(cleanMoneyInput(e.target.value))}
                            className="bg-transparent font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E] placeholder:text-[#BCBCBC] w-[150px] px-0 focus:bg-[#F9F9F9] focus:px-2 py-1.5 rounded-[6px] border border-transparent hover:border-[#DEDEDE] focus:border-[#0E2841] focus:outline-none transition-all"
                          />
                        </td>
                        <td className="py-3 px-2">
                          <input
                            type="text"
                            value={loanBalanceReview}
                            placeholder="$ Enter amount"
                            onFocus={(e) => {
                              if (loanBalanceReview === "$0" || loanBalanceReview === "0") {
                                setLoanBalanceReview("");
                              } else {
                                e.target.select();
                              }
                            }}
                            onChange={(e) => setLoanBalanceReview(cleanMoneyInput(e.target.value))}
                            className="bg-transparent font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E] placeholder:text-[#BCBCBC] w-[150px] px-0 focus:bg-[#F9F9F9] focus:px-2 py-1.5 rounded-[6px] border border-transparent hover:border-[#DEDEDE] focus:border-[#0E2841] focus:outline-none transition-all"
                          />
                        </td>
                        <td className="py-3 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          N/A
                        </td>
                      </tr>

                      <tr className="h-[52px]">
                        <td className="py-3 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          Interest rate
                        </td>
                        <td className="py-3 px-2">
                          <div className="relative inline-flex items-center w-[130px] group">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={interestRateEofy}
                              placeholder="0.00%"
                              onFocus={(e) => {
                                const raw = cleanPercentInput(interestRateEofy);
                                if (raw === "0" || raw === "0.00") {
                                  setInterestRateEofy("");
                                } else {
                                  setInterestRateEofy(raw);
                                  requestAnimationFrame(() => e.target.select());
                                }
                              }}
                              onChange={(e) =>
                                setInterestRateEofy(cleanPercentInput(e.target.value))
                              }
                              onBlur={() =>
                                setInterestRateEofy((prev) => formatPercentInput(prev))
                              }
                              className="bg-transparent font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E] placeholder:text-[#BCBCBC] w-full px-0 focus:bg-[#F9F9F9] focus:pl-2 focus:pr-6 py-1.5 rounded-[6px] border border-transparent hover:border-[#DEDEDE] focus:border-[#0E2841] focus:outline-none transition-all"
                            />
                            <span className="pointer-events-none absolute right-2 text-[14px] text-[#8C9BA8] opacity-0 group-focus-within:opacity-100 transition-opacity">
                              %
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-2">
                          <div className="relative inline-flex items-center w-[130px] group">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={interestRateReview}
                              placeholder="0.00%"
                              onFocus={(e) => {
                                const raw = cleanPercentInput(interestRateReview);
                                if (raw === "0" || raw === "0.00") {
                                  setInterestRateReview("");
                                } else {
                                  setInterestRateReview(raw);
                                  requestAnimationFrame(() => e.target.select());
                                }
                              }}
                              onChange={(e) =>
                                setInterestRateReview(cleanPercentInput(e.target.value))
                              }
                              onBlur={() =>
                                setInterestRateReview((prev) => formatPercentInput(prev))
                              }
                              className="bg-transparent font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E] placeholder:text-[#BCBCBC] w-full px-0 focus:bg-[#F9F9F9] focus:pl-2 focus:pr-6 py-1.5 rounded-[6px] border border-transparent hover:border-[#DEDEDE] focus:border-[#0E2841] focus:outline-none transition-all"
                            />
                            <span className="pointer-events-none absolute right-2 text-[14px] text-[#8C9BA8] opacity-0 group-focus-within:opacity-100 transition-opacity">
                              %
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-2">
                          <div className="relative inline-flex items-center w-[130px] group">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={interestRateMarket}
                              placeholder="0.00%"
                              onFocus={(e) => {
                                const raw = cleanPercentInput(interestRateMarket);
                                if (raw === "0" || raw === "0.00") {
                                  setInterestRateMarket("");
                                } else {
                                  setInterestRateMarket(raw);
                                  requestAnimationFrame(() => e.target.select());
                                }
                              }}
                              onChange={(e) =>
                                setInterestRateMarket(cleanPercentInput(e.target.value))
                              }
                              onBlur={() =>
                                setInterestRateMarket((prev) => formatPercentInput(prev))
                              }
                              className="bg-transparent font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E] placeholder:text-[#BCBCBC] w-full px-0 focus:bg-[#F9F9F9] focus:pl-2 focus:pr-6 py-1.5 rounded-[6px] border border-transparent hover:border-[#DEDEDE] focus:border-[#0E2841] focus:outline-none transition-all"
                            />
                            <span className="pointer-events-none absolute right-2 text-[14px] text-[#8C9BA8] opacity-0 group-focus-within:opacity-100 transition-opacity">
                              %
                            </span>
                          </div>
                        </td>
                      </tr>

                      <tr className="h-[52px]">
                        <td className="py-3 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          Offset Cash
                        </td>
                        <td className="py-3 px-2">
                          <input
                            type="text"
                            value={offsetEofy}
                            placeholder="$ Enter amount"
                            onFocus={(e) => {
                              if (offsetEofy === "$0" || offsetEofy === "0") {
                                setOffsetEofy("");
                              } else {
                                e.target.select();
                              }
                            }}
                            onChange={(e) => setOffsetEofy(cleanMoneyInput(e.target.value))}
                            className="bg-transparent font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E] placeholder:text-[#BCBCBC] w-[150px] px-0 focus:bg-[#F9F9F9] focus:px-2 py-1.5 rounded-[6px] border border-transparent hover:border-[#DEDEDE] focus:border-[#0E2841] focus:outline-none transition-all"
                          />
                        </td>
                        <td className="py-3 px-2">
                          <input
                            type="text"
                            value={offsetReview}
                            placeholder="$ Enter amount"
                            onFocus={(e) => {
                              if (offsetReview === "$0" || offsetReview === "0") {
                                setOffsetReview("");
                              } else {
                                e.target.select();
                              }
                            }}
                            onChange={(e) => setOffsetReview(cleanMoneyInput(e.target.value))}
                            className="bg-transparent font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E] placeholder:text-[#BCBCBC] w-[150px] px-0 focus:bg-[#F9F9F9] focus:px-2 py-1.5 rounded-[6px] border border-transparent hover:border-[#DEDEDE] focus:border-[#0E2841] focus:outline-none transition-all"
                          />
                        </td>
                        <td className="py-3 px-2 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          N/A
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Action Buttons matching Figma 633:10098 (All 3 solid navy: Back on far left, Save & Completed on far right) */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setLoanViewMode("list")}
                  className="h-[40px] min-w-[82px] px-6 rounded-[8px] bg-[#0E2841] hover:bg-[#163859] font-['Poppins',sans-serif] font-medium text-[14px] leading-[100%] tracking-normal text-white transition-colors cursor-pointer"
                >
                  Back
                </button>
                <div className="flex items-center gap-4">
                  {savingMsg && (
                    <span className="font-['Poppins',sans-serif] text-[13px] text-[#18794E] font-medium">
                      {savingMsg}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSaveLoanSnapshots(false)}
                    className="h-[40px] min-w-[78px] px-5 rounded-[8px] bg-[#0E2841] hover:bg-[#163859] font-['Poppins',sans-serif] font-medium text-[14px] leading-[100%] tracking-normal text-white transition-colors cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveLoanSnapshots(true)}
                    className="h-[40px] min-w-[116px] px-6 rounded-[8px] bg-[#0E2841] hover:bg-[#163859] font-['Poppins',sans-serif] font-medium text-[14px] leading-[100%] tracking-normal text-white transition-colors cursor-pointer"
                  >
                    Completed
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* List View (Figma Frame 741:9632 - Property Data Loan Data list) */
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-['Poppins',sans-serif] font-bold text-[18px] leading-[190%] tracking-[-0.02em] text-[#0E2841]">
                    Loan Data
                  </h2>
                  <p className="font-['Poppins',sans-serif] font-medium text-[12px] leading-[190%] tracking-[-0.02em] text-[#0E2841]">
                    EOFY vs review balances, interest pricing, and offset cash
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsLoanModalOpen(true)}
                  className="bg-[#0E2841] hover:bg-[#163859] text-white h-[40px] px-[18px] rounded-[8px] font-['Poppins',sans-serif] font-medium text-[14px] leading-[100%] flex items-center gap-[8px] transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.2]" />
                  <span>Add New Loan</span>
                </button>
              </div>

              <div className="bg-white rounded-[12px] py-[16px] pl-[10px] pr-[16px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[950px]">
                  <thead>
                    <tr>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Lender</span>
                          <TableSortArrow />
                        </div>
                      </th>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Loan Reference</span>
                          <TableSortArrow />
                        </div>
                      </th>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Purpose</span>
                          <TableSortArrow />
                        </div>
                      </th>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Interest Rate</span>
                          <TableSortArrow />
                        </div>
                      </th>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Repayment</span>
                          <TableSortArrow />
                        </div>
                      </th>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Offset</span>
                          <TableSortArrow />
                        </div>
                      </th>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Review Balance</span>
                          <TableSortArrow />
                        </div>
                      </th>
                      <th className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#ACB5BB] capitalize">
                        <div className="flex items-center gap-1.5">
                          <span>Status</span>
                          <TableSortArrow />
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {loans.map((l) => (
                      <tr
                        key={l.id}
                        onClick={() => {
                          setSelectedLoanId(l.id);
                          setLoanViewMode("detail");
                        }}
                        className="hover:bg-[#FBFBFC] cursor-pointer transition-colors h-[60px]"
                      >
                        <td className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {l.lender}
                        </td>
                        <td className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {l.facilityId}
                        </td>
                        <td className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {l.purpose}
                        </td>
                        <td className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {l.interestReview}
                        </td>
                        <td className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {l.repayment}
                        </td>
                        <td className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {l.offsetReview}
                        </td>
                        <td className="py-3.5 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                          {l.reviewBalance}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`underline font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] capitalize ${
                              l.status === "Completed"
                                ? "text-[#1F6B04]"
                                : "text-[#C66900]"
                            }`}
                          >
                            {l.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: Market Data (Figma Frames 1167:4424 & 1167:4941)                   */}
      {/* ========================================================================= */}
      {activeTab === "market-data" && (
        <>
          {marketViewMode === "list" ? (
            <div className="space-y-5">
              {/* Top Heading above card (Figma 1167:4820) */}
              <div className="py-[4px]">
                <h2 className="font-['Poppins',sans-serif] font-bold text-[18px] leading-[190%] tracking-[-0.02em] text-[#0E2841]">
                  Market Data
                </h2>
                <p className="font-['Poppins',sans-serif] font-medium text-[12px] leading-[190%] tracking-[-0.02em] text-[#0E2841]">
                  Economic and market benchmark rates applied to advisory models
                  {year ? ` for FY${year}` : ""}
                </p>
              </div>

              {/* Property/ Suburb data Card (Figma Frame 1410109128) */}
              <div className="bg-white rounded-[12px] py-[16px] px-[20px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] max-w-[804px] w-full">
                <h3 className="font-['Poppins',sans-serif] font-bold text-[18px] leading-[190%] tracking-[-0.02em] text-[#0E2841] mb-4">
                  Property/ Suburb data
                </h3>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="h-[52px]">
                        <th className="py-[12px] px-[10px] font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-left text-[#ACB5BB] capitalize">
                          Property
                        </th>
                        <th className="py-[12px] px-[10px] font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-left text-[#ACB5BB] capitalize w-[155px]">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {properties.length === 0 ? (
                        <tr className="h-[60px]">
                          <td
                            colSpan={2}
                            className="py-[16px] px-[10px] font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-[#8B8585]"
                          >
                            No properties added to this household yet.
                          </td>
                        </tr>
                      ) : (
                        properties.map((p) => {
                          const postcode = String(
                            p.rawProperty?.postcode || ""
                          ).trim();
                          const rawAddr = String(p.address || "").trim();
                          let addrPrefix = rawAddr;
                          let addrPostcode = postcode;
                          if (postcode && rawAddr.endsWith(postcode)) {
                            addrPrefix = rawAddr
                              .slice(0, rawAddr.length - postcode.length)
                              .trim();
                          } else if (!postcode) {
                            const trailingCode = rawAddr.match(/^(.*?)(\d{4})$/);
                            if (trailingCode) {
                              addrPrefix = trailingCode[1].trim();
                              addrPostcode = trailingCode[2];
                            }
                          }
                          const isUpdated = Boolean(
                            updatedMarketPropertyIds[p.id] ||
                              p.revSnap?.detailsJson?.marketDataUpdated
                          );

                          return (
                            <tr
                              key={p.id}
                              onClick={() => {
                                setSelectedMarketPropertyId(p.id);
                                setIsAddingMarketRow(false);
                                setMarketViewMode("detail");
                              }}
                              className="h-[60px] hover:bg-[#FBFBFC] transition-colors cursor-pointer"
                            >
                              <td className="py-[16px] px-[10px] font-['Poppins',sans-serif] text-[14px] leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                                <span className="font-medium">{addrPrefix}</span>
                                {addrPostcode ? (
                                  <>
                                    {" "}
                                    <span className="font-semibold">
                                      {addrPostcode}
                                    </span>
                                  </>
                                ) : null}
                              </td>
                              <td className="py-[16px] px-[10px]">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedMarketPropertyId(p.id);
                                    setIsAddingMarketRow(false);
                                    setMarketViewMode("detail");
                                  }}
                                  className={`inline-flex items-center justify-center h-[27px] w-[119px] px-[12px] py-[6px] rounded-[18px] font-['Poppins',sans-serif] font-medium text-[12px] leading-[140%] tracking-[-0.02em] text-center transition-opacity hover:opacity-85 cursor-pointer ${
                                    isUpdated
                                      ? "bg-[#DEF3E9] text-[#2D6A4F]"
                                      : "bg-[#A89A2D]/[0.39] text-[#AC8E18]"
                                  }`}
                                >
                                  {isUpdated ? "Updated" : "Update"}
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            (() => {
              const activeMarketProp =
                properties.find((p) => p.id === selectedMarketPropertyId) ||
                properties[0];
              const rawProp = activeMarketProp?.rawProperty || {};
              const propPostcode = rawProp.postcode || "4575";
              const propType = activeMarketProp?.type || "House";
              const propBeds = rawProp.beds ?? 3;
              const propBaths = rawProp.baths ?? 2;
              const propArea = rawProp.landSize || rawProp.livingArea || "1200";
              const propCars = rawProp.cars ?? 3;
              const propPurchaseDate =
                activeMarketProp?.purchaseDate || "15/06/2017";
              const shortFy = `FY${String(year).slice(-2)}`;

              const includedGlobalBenchmarks = systemBenchmarks.filter(
                (bm: any) => bm.includeInMarketData
              );
              const globalRows =
                includedGlobalBenchmarks.length > 0
                  ? includedGlobalBenchmarks.map((bm: any) => {
                      const hvs = Array.isArray(bm.historicalValues)
                        ? bm.historicalValues
                        : [];
                      const latestHv =
                        hvs.length > 0 ? hvs[hvs.length - 1] : null;
                      const rawDate = latestHv?.date || `30/06/${year}`;
                      const formattedDate = String(rawDate).replace(
                        /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
                        (_, d, m, y) =>
                          `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`
                      );
                      return {
                        id: `global-${bm.id}`,
                        category: "Global",
                        metric: bm.measure || "ASX 200",
                        purchaseDate: propPurchaseDate,
                        fyValue: "Pulled from Global Benchmark",
                        assessmentDate: formattedDate,
                      };
                    })
                  : [
                      {
                        id: "global-default-asx200",
                        category: "Global",
                        metric: "ASX 200",
                        purchaseDate: propPurchaseDate,
                        fyValue: "Pulled from Global Benchmark",
                        assessmentDate: `30/06/${year}`,
                      },
                    ];

              const propertySuburbRows =
                getMarketRowsForProperty(activeMarketProp);

              const updateSuburbRowField = (
                rowId: string,
                field: "metric" | "fyValue" | "assessmentDate",
                val: string
              ) => {
                if (!activeMarketProp?.id) return;
                const current = getMarketRowsForProperty(activeMarketProp);
                setMarketRowsByProperty((prev) => ({
                  ...prev,
                  [activeMarketProp.id]: current.map((r) =>
                    r.id === rowId ? { ...r, [field]: val } : r
                  ),
                }));
              };

              const handleAddSuburbRow = () => {
                if (!activeMarketProp?.id || !newMarketMetric.trim()) return;
                const current = getMarketRowsForProperty(activeMarketProp);
                setMarketRowsByProperty((prev) => ({
                  ...prev,
                  [activeMarketProp.id]: [
                    ...current,
                    {
                      id: `custom-bm-${Date.now()}`,
                      category: "Property / Suburb",
                      metric: newMarketMetric.trim(),
                      purchaseDate: propPurchaseDate,
                      fyValue: newMarketValue.trim() || "4.5%",
                      assessmentDate: newMarketDate.trim() || `30/06/${year}`,
                    },
                  ],
                }));
                setNewMarketMetric("");
                setNewMarketValue("");
                setNewMarketDate("");
                setIsAddingMarketRow(false);
              };

              return (
                <div className="space-y-6 max-w-[1166px] w-full">
                  {/* Card 1: Property Summary Banner (Figma Frame 48096540) */}
                  <div className="bg-white rounded-[12px] px-[24px] py-[28px] min-h-[163px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    <div className="flex items-center gap-[18px] min-w-0">
                      <div className="w-[88px] h-[88px] rounded-[1px] overflow-hidden shrink-0 bg-[#F4F5F7]">
                        <img
                          src="/images/review/4898a.png"
                          alt={activeMarketProp?.address || "Property"}
                          className="w-[88px] h-[88px] object-cover"
                        />
                      </div>

                      <div className="flex flex-col gap-[8px] min-w-0">
                        <h2 className="font-['Poppins',sans-serif] text-[18px] font-bold text-[#0E2841] leading-[1.35] tracking-[-0.02em] capitalize">
                          {activeMarketProp?.address || "Selected Property"}
                        </h2>
                        <div className="flex items-center gap-[6px] font-['Poppins',sans-serif] text-[12px] font-semibold text-[#1A1C1E] leading-[1.35] tracking-[-0.02em] capitalize">
                          <span>{propType}</span>
                          <span>| Post Code {propPostcode}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-[28px] gap-y-2 pt-0.5">
                          {/* Bedrooms */}
                          <div className="flex flex-col gap-[4px]">
                            <div className="flex items-center gap-[7px]">
                              <img
                                src="/images/household/bedrooms-icon.svg"
                                alt=""
                                width={20}
                                height={20}
                                className="shrink-0"
                              />
                              <span className="font-['Poppins',sans-serif] text-[14px] font-semibold leading-[16.4px] tracking-normal text-[#1A1C1E]">
                                {propBeds}
                              </span>
                            </div>
                            <span className="font-['Gantari',sans-serif] text-[11.48px] font-medium leading-[16.4px] tracking-normal text-[#1A1C1E]">
                              Bedrooms
                            </span>
                          </div>

                          {/* Bathrooms */}
                          <div className="flex flex-col gap-[4px]">
                            <div className="flex items-center gap-[7px]">
                              <img
                                src="/images/household/bathrooms-icon.svg"
                                alt=""
                                width={20}
                                height={20}
                                className="shrink-0"
                              />
                              <span className="font-['Poppins',sans-serif] text-[14px] font-semibold leading-[16.4px] tracking-normal text-[#1A1C1E]">
                                {propBaths}
                              </span>
                            </div>
                            <span className="font-['Gantari',sans-serif] text-[11.48px] font-medium leading-[16.4px] tracking-normal text-[#1A1C1E]">
                              Bathrooms
                            </span>
                          </div>

                          {/* Total area */}
                          <div className="flex flex-col gap-[4px]">
                            <div className="flex items-center gap-[7px]">
                              <span className="w-[20px] h-[20px] inline-flex items-center justify-center shrink-0">
                                <img
                                  src="/images/household/total-area-icon.svg"
                                  alt=""
                                  width={17}
                                  height={17}
                                  className="shrink-0"
                                />
                              </span>
                              <span className="font-['Poppins',sans-serif] text-[14px] font-semibold leading-[16.4px] tracking-normal text-[#1A1C1E]">
                                {propArea}
                              </span>
                            </div>
                            <span className="font-['Gantari',sans-serif] text-[11.48px] font-medium leading-[16.4px] tracking-normal text-[#1A1C1E]">
                              Total area
                            </span>
                          </div>

                          {/* Garages */}
                          <div className="flex flex-col gap-[4px]">
                            <div className="flex items-center gap-[7px]">
                              <span className="w-[20px] h-[20px] inline-flex items-center justify-center shrink-0">
                                <img
                                  src="/images/household/garages-icon.svg"
                                  alt=""
                                  width={18}
                                  height={18}
                                  className="shrink-0"
                                />
                              </span>
                              <span className="font-['Poppins',sans-serif] text-[14px] font-semibold leading-[16.4px] tracking-normal text-[#1A1C1E]">
                                {propCars}
                              </span>
                            </div>
                            <span className="font-['Gantari',sans-serif] text-[11.48px] font-medium leading-[16.4px] tracking-normal text-[#1A1C1E]">
                              Garages
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setNewMarketMetric(`${propPostcode} – `);
                        setNewMarketValue("");
                        setNewMarketDate(`30/06/${year}`);
                        setIsAddingMarketRow(true);
                      }}
                      className="inline-flex items-center justify-center gap-[12px] bg-[#0E2841] hover:bg-[#163656] text-white h-[40px] px-[15px] rounded-[8px] font-['Poppins',sans-serif] text-[14px] font-medium leading-none tracking-normal text-center whitespace-nowrap transition-colors cursor-pointer shrink-0 self-start lg:self-center"
                    >
                      + Add property/suburb benchmark data
                    </button>
                  </div>

                  {/* Card 2: Market Data Table (Figma Frame 1410109128) */}
                  <div className="bg-white rounded-[12px] px-[20px] py-[20px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] space-y-5">
                    <div className="space-y-[2px]">
                      <h3 className="font-['Poppins',sans-serif] text-[18px] font-bold text-[#0E2841] leading-[1.35] tracking-[-0.02em]">
                        Market Data
                      </h3>
                      <p className="font-['Poppins',sans-serif] text-[12px] font-medium text-[#0E2841] leading-[1.45] tracking-[-0.02em]">
                        Economic and market benchmark rates applied to advisory
                        models for FY{year}
                      </p>
                    </div>

                    {isAddingMarketRow && (
                      <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[10px] p-4 flex flex-wrap items-end gap-3">
                        <div className="flex-1 min-w-[200px]">
                          <label className="block text-[12px] font-medium text-[#475569] mb-1">
                            Metric
                          </label>
                          <input
                            type="text"
                            value={newMarketMetric}
                            onChange={(e) => setNewMarketMetric(e.target.value)}
                            placeholder={`e.g. ${propPostcode} – House Yield`}
                            className="w-full h-[38px] px-3 bg-white border border-[#D8E0E8] rounded-[6px] text-[13px] text-[#1A1C1E] focus:outline-none focus:border-[#0E2841]"
                          />
                        </div>
                        <div className="w-[140px]">
                          <label className="block text-[12px] font-medium text-[#475569] mb-1">
                            {shortFy} Value
                          </label>
                          <input
                            type="text"
                            value={newMarketValue}
                            onChange={(e) => setNewMarketValue(e.target.value)}
                            placeholder="e.g. 4.5%"
                            className="w-full h-[38px] px-3 bg-white border border-[#D8E0E8] rounded-[6px] text-[13px] text-[#1A1C1E] focus:outline-none focus:border-[#0E2841]"
                          />
                        </div>
                        <div className="w-[150px]">
                          <label className="block text-[12px] font-medium text-[#475569] mb-1">
                            Assessment Date
                          </label>
                          <input
                            type="text"
                            value={newMarketDate}
                            onChange={(e) => setNewMarketDate(e.target.value)}
                            placeholder={`30/06/${year}`}
                            className="w-full h-[38px] px-3 bg-white border border-[#D8E0E8] rounded-[6px] text-[13px] text-[#1A1C1E] focus:outline-none focus:border-[#0E2841]"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleAddSuburbRow}
                            className="h-[38px] px-4 rounded-[6px] bg-[#0E2841] hover:bg-[#163656] text-white text-[13px] font-medium cursor-pointer"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsAddingMarketRow(false)}
                            className="h-[38px] px-3 rounded-[6px] border border-[#CBD5E1] bg-white hover:bg-gray-50 text-[#475569] text-[13px] font-medium cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[780px]">
                        <thead>
                          <tr className="h-[52px]">
                            <th className="py-[12px] pl-0 pr-[12px] font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-left text-[#ACB5BB] whitespace-nowrap">
                              Category
                            </th>
                            <th className="py-[12px] px-[12px] font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-left text-[#ACB5BB] whitespace-nowrap">
                              Metric
                            </th>
                            <th className="py-[12px] px-[12px] font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-left text-[#ACB5BB] whitespace-nowrap">
                              Purchase Date
                            </th>
                            <th className="py-[12px] px-[12px] font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-left text-[#ACB5BB] whitespace-nowrap">
                              {shortFy}
                            </th>
                            <th className="py-[12px] pl-[12px] pr-0 font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-left text-[#ACB5BB] whitespace-nowrap">
                              Assessment Dates
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {globalRows.map((row) => (
                            <tr key={row.id} className="h-[52px]">
                              <td className="py-[12px] pl-0 pr-[12px] font-['Poppins',sans-serif] text-[14px] font-medium leading-[140%] text-[#1A1C1E] tracking-[-0.02em] whitespace-nowrap">
                                {row.category}
                              </td>
                              <td className="py-[12px] px-[12px] font-['Poppins',sans-serif] text-[14px] font-medium leading-[140%] text-[#1A1C1E] tracking-[-0.02em] whitespace-nowrap">
                                {row.metric}
                              </td>
                              <td className="py-[12px] px-[12px] font-['Poppins',sans-serif] text-[14px] font-medium leading-[140%] text-[#1A1C1E] tracking-[-0.02em] whitespace-nowrap">
                                {row.purchaseDate}
                              </td>
                              <td className="py-[12px] px-[12px] font-['Poppins',sans-serif] text-[14px] font-medium leading-[140%] text-[#1A1C1E] tracking-[-0.02em] whitespace-nowrap">
                                {row.fyValue}
                              </td>
                              <td className="py-[12px] pl-[12px] pr-0 font-['Poppins',sans-serif] text-[14px] font-medium leading-[140%] text-[#1A1C1E] tracking-[-0.02em] whitespace-nowrap">
                                {row.assessmentDate}
                              </td>
                            </tr>
                          ))}

                          {propertySuburbRows.map((row) => (
                            <tr key={row.id} className="h-[52px]">
                              <td className="py-[12px] pl-0 pr-[12px] font-['Poppins',sans-serif] text-[14px] font-medium leading-[140%] text-[#1A1C1E] tracking-[-0.02em] whitespace-nowrap">
                                {row.category}
                              </td>
                              <td className="py-[12px] px-[12px]">
                                <input
                                  type="text"
                                  value={row.metric}
                                  onChange={(e) =>
                                    updateSuburbRowField(
                                      row.id,
                                      "metric",
                                      e.target.value
                                    )
                                  }
                                  className="font-['Poppins',sans-serif] bg-transparent text-[14px] font-medium leading-[140%] text-[#1A1C1E] tracking-[-0.02em] w-[210px] px-0 focus:bg-[#F7F8FA] focus:px-2 py-1 rounded-[6px] border border-transparent hover:border-[#D8E0E8] focus:border-[#0E2841] focus:outline-none transition-all"
                                />
                              </td>
                              <td className="py-[12px] px-[12px] font-['Poppins',sans-serif] text-[14px] font-medium leading-[140%] text-[#1A1C1E] tracking-[-0.02em] whitespace-nowrap">
                                {row.purchaseDate}
                              </td>
                              <td className="py-[12px] px-[12px]">
                                <input
                                  type="text"
                                  value={row.fyValue}
                                  onChange={(e) =>
                                    updateSuburbRowField(
                                      row.id,
                                      "fyValue",
                                      e.target.value
                                    )
                                  }
                                  className="font-['Poppins',sans-serif] bg-transparent text-[14px] font-medium leading-[140%] text-[#1A1C1E] tracking-[-0.02em] w-[140px] px-0 focus:bg-[#F7F8FA] focus:px-2 py-1 rounded-[6px] border border-transparent hover:border-[#D8E0E8] focus:border-[#0E2841] focus:outline-none transition-all"
                                />
                              </td>
                              <td className="py-[12px] pl-[12px] pr-0">
                                <input
                                  type="text"
                                  value={row.assessmentDate}
                                  onChange={(e) =>
                                    updateSuburbRowField(
                                      row.id,
                                      "assessmentDate",
                                      e.target.value
                                    )
                                  }
                                  className="font-['Poppins',sans-serif] bg-transparent text-[14px] font-medium leading-[140%] text-[#1A1C1E] tracking-[-0.02em] w-[120px] px-0 focus:bg-[#F7F8FA] focus:px-2 py-1 rounded-[6px] border border-transparent hover:border-[#D8E0E8] focus:border-[#0E2841] focus:outline-none transition-all"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Bottom Action Buttons (Figma 1168:5406 & 1168:5401) */}
                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingMarketRow(false);
                        setMarketViewMode("list");
                      }}
                      className="inline-flex items-center justify-center bg-[#0E2841] hover:bg-[#163656] text-white h-[40px] px-[15px] min-w-[68px] rounded-[8px] font-['Poppins',sans-serif] text-[14px] font-medium leading-none tracking-normal transition-colors cursor-pointer"
                    >
                      Back
                    </button>

                    <div className="flex items-center gap-4">
                      {savingMsg && (
                        <span className="text-[13px] text-[#18794E] font-medium">
                          {savingMsg}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleSaveMarketPropertyData(activeMarketProp)
                        }
                        className="inline-flex items-center justify-center bg-[#0E2841] hover:bg-[#163656] text-white h-[40px] px-[15px] rounded-[8px] font-['Poppins',sans-serif] text-[14px] font-medium leading-none tracking-normal transition-colors cursor-pointer"
                      >
                        Save changes
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()
          )}
        </>
      )}

      {/* Add Property Modal from List view */}
      <AddPropertyModal
        isOpen={isPropertyModalOpen}
        onClose={() => setIsPropertyModalOpen(false)}
        availableEntities={
          Array.isArray(dbHousehold?.entities)
            ? dbHousehold.entities.map((e: any) => ({
                id: e.id,
                name: e.name,
                type: e.displayType || e.type,
              }))
            : []
        }
        onAddProperty={async (newP: NewPropertyFormPayload) => {
          if (householdId) {
            const fullAddress =
              newP.address.includes(newP.state) ||
              newP.address.includes(newP.postcode)
                ? newP.address
                : `${newP.address}, ${newP.state} ${newP.postcode}`;
            await createPropertyApi(householdId, {
              name: fullAddress,
              address: fullAddress,
              state: newP.state,
              postcode: newP.postcode,
              propertyCategory: newP.type,
              purposeDisplay: newP.purpose,
              type: newP.purpose,
              purchaseDateStr: newP.purchaseDate,
              purchasePrice: parseNum(newP.purchasePrice, 0),
              acquisitionCosts: parseNum(newP.purchaseCosts, 0),
              currentValuation: parseNum(newP.purchasePrice, 0),
              weeklyRent: parseNum(newP.rentWeekly, 0),
              landSize: newP.landSize,
              beds: newP.beds,
              baths: newP.baths,
              cars: newP.cars,
              owner1: newP.owner1,
              owner1Pct: newP.owner1Pct,
              owner2: newP.owner2,
              owner2Pct: newP.owner2Pct,
              ownersJson: {
                livingArea: newP.livingArea,
                additionalPersons: newP.additionalPersons,
              },
            });
            await onDataChanged?.();
          }
        }}
      />

      {/* Add Loan Modal from List view */}
      <AddLoanModal
        isOpen={isLoanModalOpen}
        onClose={() => setIsLoanModalOpen(false)}
        availableProperties={properties.map((p) => p.address)}
        onAddLoan={async (newL: NewLoanFormPayload) => {
          if (householdId) {
            await createLoanApi(householdId, {
              lender: newL.lender,
              loanReference: newL.loanReference,
              isTchLoan: newL.isTchLoan,
              purpose: newL.purpose,
              repaymentType: newL.repaymentType,
              rateType: newL.loanType,
              ioExpiry: newL.ioExpiry,
              fixedExpiry: newL.fixedExpiry,
              maturityDate: newL.maturityDate,
              security1: newL.security1,
              security2: newL.security2,
              security3: newL.security3,
              loanBalance: parseNum(newL.balance, 0),
              offsetBalance: parseNum(newL.offsetBalance, 0),
              interestRate: parseNum(newL.rate, 0),
            });
            await onDataChanged?.();
          }
        }}
      />
    </div>
  );
}
