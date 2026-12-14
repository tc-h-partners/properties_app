"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Plus,
  ArrowUp,
  ArrowDown,
  Star,
  UserCheck,
} from "lucide-react";
import {
  EditIcon,
  DeleteIcon,
  EDIT_ICON_BTN_CLASS,
  DELETE_ICON_BTN_CLASS,
} from "@/components/ui/ActionIcons";
import Sidebar from "@/components/dashboard/Sidebar";
import TopNav from "@/components/dashboard/TopNav";
import ScreenLoader from "@/components/ui/ScreenLoader";
import {
  fetchSystemSettingsApi,
  saveSystemSettingsApi,
  createBenchmarkApi,
  AdvisorItem,
  DEFAULT_ADVISORS,
  getCachedAdvisors,
  setCachedAdvisors,
  DropdownOptionsSettings,
  DEFAULT_DROPDOWN_SETTINGS,
  getCachedDropdownSettings,
  setCachedDropdownSettings,
  FutureOutlookGlobalAssumptions,
  FutureOutlookSliderRangeItem,
  FutureOutlookOtherAssumptionItem,
  DEFAULT_FUTURE_OUTLOOK_ASSUMPTIONS,
  getCachedFutureOutlookAssumptions,
  setCachedFutureOutlookAssumptions,
  ComplianceSettings,
  getCachedComplianceSettings,
  setCachedComplianceSettings,
} from "@/lib/api";

export interface HistoricalValueItem {
  id: string;
  date: string;
  fy: string;
  value: string;
}

export interface BenchmarkMeasureItem {
  id: string;
  measure: string;
  equity: string;
  category: string;
  picfoMetrics: string[];
  includeInMarketData: boolean;
  latestFy: string;
  historicalValues: HistoricalValueItem[];
}

export interface PicfoMetricItem {
  id: string;
  metric: string;
  equity: string;
  formula: string;
  category: string;
}

const DEFAULT_BENCHMARKS: BenchmarkMeasureItem[] = [
  {
    id: "bm-1",
    measure: "ASX 200 Accumulation Index",
    equity: "S&P/ASX 200 total\nreinvested dividends.",
    category: "Equities",
    picfoMetrics: ["Total Property Return"],
    includeInMarketData: true,
    latestFy: "2026",
    historicalValues: [
      { id: "hv-1", date: "30/6/2024", fy: "2024", value: "20,160" },
      { id: "hv-2", date: "30/6/2025", fy: "2025", value: "21,450" },
      { id: "hv-3", date: "30/6/2026", fy: "2026", value: "22,521" },
    ],
  },
  {
    id: "bm-2",
    measure: "Unit / Apartment Yield",
    equity: "Median gross rental\nunits and apartments.",
    category: "Property Yield",
    picfoMetrics: ["Gross Rental Yield"],
    includeInMarketData: false,
    latestFy: "2026",
    historicalValues: [
      { id: "hv-2-1", date: "30/6/2024", fy: "2024", value: "4.50%" },
      { id: "hv-2-2", date: "30/6/2025", fy: "2025", value: "4.65%" },
      { id: "hv-2-3", date: "30/6/2026", fy: "2026", value: "4.80%" },
    ],
  },
  {
    id: "bm-3",
    measure: "House Yield",
    equity: "Median gross rental residential\nstandalone houses.",
    category: "Property Yield",
    picfoMetrics: ["Gross Rental Yield"],
    includeInMarketData: true,
    latestFy: "2026",
    historicalValues: [
      { id: "hv-3-1", date: "30/6/2026", fy: "2026", value: "4.20%" },
    ],
  },
];

const DEFAULT_SLIDER_RANGES: FutureOutlookSliderRangeItem[] = [
  { id: "sr-1", label: "Home Value Growth", low: "-10%", high: "+10%" },
  { id: "sr-2", label: "Extra Loan Repayments", low: "0", high: "10,000" },
  { id: "sr-3", label: "Downsizer Price", low: "$500,000", high: "$5,000,000" },
  { id: "sr-4", label: "Inv Prop Growth", low: "-10%", high: "+10%" },
  { id: "sr-5", label: "Extra Loan Repayments", low: "0", high: "10,000" },
  { id: "sr-6", label: "Additional Investment", low: "0", high: "2,000,000" },
  { id: "sr-7", label: "Super Cap Growth", low: "-10%", high: "+10%" },
  { id: "sr-8", label: "Extra Contribution", low: "0", high: "10,000" },
  { id: "sr-9", label: "Lump sum investment", low: "0", high: "2,000,000" },
  { id: "sr-10", label: "Retirement Income Goal", low: "$50,000", high: "$300,000" },
  { id: "sr-11", label: "Years Until Retirement", low: "0", high: "50" },
];

const DEFAULT_OTHER_ASSUMPTIONS: FutureOutlookOtherAssumptionItem[] = [
  { id: "oa-1", label: "Income return on Assets", value: "5%" },
  { id: "oa-2", label: "Tax on Super Income", value: "0%" },
  { id: "oa-3", label: "CGT Discount Super", value: "100%" },
  { id: "oa-4", label: "CGT Discount (Inv)", value: "50%" },
  { id: "oa-5", label: "CGT Discount (OO)", value: "100%" },
  { id: "oa-6", label: "CGT Indexation Method Date", value: "13 May 2026" },
];

const DEFAULT_PICFO_METRICS: PicfoMetricItem[] = [
  {
    id: "pm-1",
    metric: "Gross Rental Yield",
    equity:
      "Measures the gross rental income generated\nrelative to the current property value, before expenses.",
    formula: "Annual Gross Rental Income ÷ Current\nProperty Value × 100",
    category: "Property Yield",
  },
  {
    id: "pm-2",
    metric: "Net Rental Yield",
    equity:
      "Measures the rental return after property operating\nexpenses, but before interest and depreciation.",
    formula:
      "(Annual Gross Rental Income – Operating\nExpenses) ÷ Current Property Value × 100",
    category: "Property Yield",
  },
  {
    id: "pm-3",
    metric: "Leveraged Cash ROE",
    equity:
      "Measures the cash return generated by the equity\ncurrently invested in the property, after interest costs.",
    formula:
      "(Net Property Income – Interest Expense) ÷\nCurrent Property Equity × 100",
    category: "Cash Return",
  },
  {
    id: "pm-4",
    metric: "Property Capital Growth (CAGR)",
    equity:
      "Measures the annualised capital appreciation of\nthe property over its holding period, excluding rental income.",
    formula:
      "((Current Property Value ÷ Purchase\nPrice)^(1 ÷ Years Held) - 1) × 100",
    category: "Capital Growth",
  },
  {
    id: "pm-5",
    metric: "Total Property Return",
    equity:
      "Measures the combined annual return from rental\nincome and capital growth.",
    formula: "Annual Capital Growth (%) + Net Rental Yield\n(%)",
    category: "Total Return",
  },
];

function computeLatestFy(historicalValues: HistoricalValueItem[]): string {
  if (!Array.isArray(historicalValues) || historicalValues.length === 0) {
    return "";
  }
  const years: number[] = [];
  for (const hv of historicalValues) {
    const fyMatch = String(hv.fy || "").match(/\d{4}/);
    if (fyMatch) {
      years.push(Number(fyMatch[0]));
      continue;
    }
    const dateMatch = String(hv.date || "").match(/(\d{4})$/);
    if (dateMatch) {
      years.push(Number(dateMatch[1]));
    }
  }
  if (years.length === 0) {
    return historicalValues[historicalValues.length - 1]?.fy || "";
  }
  return String(Math.max(...years));
}

function CircleCrossCloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Close modal"
      className="absolute top-[15px] right-[17px] w-[39px] h-[39px] rounded-full flex items-center justify-center hover:opacity-85 transition-opacity cursor-pointer shrink-0"
    >
      <img
        src="/images/ui/modal-close.svg"
        alt="Close"
        width={36}
        height={36}
        className="w-full h-full object-contain"
      />
    </button>
  );
}

function ColumnHeader({
  label,
  showArrow = true,
  multiline = false,
}: {
  label: string;
  showArrow?: boolean;
  multiline?: boolean;
}) {
  return (
    <div className="flex items-center gap-[9px] min-h-[60px] py-[12px]">
      <span
        className={`font-['Poppins',sans-serif] font-medium text-[#acb5bb] text-[14px] leading-[140%] tracking-[-0.02em] text-left ${multiline ? "whitespace-pre-line" : "whitespace-nowrap"
          }`}
      >
        {label}
      </span>
      {showArrow && (
        <img
          src="/images/household/Vector.png"
          alt=""
          aria-hidden="true"
          width={7}
          height={4}
          className="w-[7px] h-[4px] shrink-0 object-contain"
        />
      )}
    </div>
  );
}

export default function SettingsPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const tabsScrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollTabsLeft, setCanScrollTabsLeft] = useState(false);
  const [canScrollTabsRight, setCanScrollTabsRight] = useState(false);

  const updateTabsScrollState = useCallback(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    setCanScrollTabsLeft(el.scrollLeft > 4);
    setCanScrollTabsRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateTabsScrollState();
    window.addEventListener("resize", updateTabsScrollState);
    return () => window.removeEventListener("resize", updateTabsScrollState);
  }, [updateTabsScrollState]);

  const [activeTab, setActiveTab] = useState<
    | "annual"
    | "associations"
    | "metrics"
    | "assumptions"
    | "compliance"
    | "dropdowns"
    | "advisors"
  >("annual");

  const [benchmarks, setBenchmarks] =
    useState<BenchmarkMeasureItem[]>(DEFAULT_BENCHMARKS);
  const [picfoMetrics, setPicfoMetrics] = useState<PicfoMetricItem[]>(
    DEFAULT_PICFO_METRICS
  );
  const [advisors, setAdvisors] = useState<AdvisorItem[]>(getCachedAdvisors());
  const [dropdownSettings, setDropdownSettings] =
    useState<DropdownOptionsSettings>(getCachedDropdownSettings());
  const [assumptionsInput, setAssumptionsInput] =
    useState<FutureOutlookGlobalAssumptions>(
      getCachedFutureOutlookAssumptions()
    );
  const [sliderRanges, setSliderRanges] = useState<
    FutureOutlookSliderRangeItem[]
  >(() => {
    const cached = getCachedFutureOutlookAssumptions();
    return Array.isArray(cached.sliderRanges) && cached.sliderRanges.length > 0
      ? cached.sliderRanges
      : DEFAULT_SLIDER_RANGES;
  });
  const [otherAssumptions, setOtherAssumptions] = useState<
    FutureOutlookOtherAssumptionItem[]
  >(() => {
    const cached = getCachedFutureOutlookAssumptions();
    return Array.isArray(cached.otherAssumptions) &&
      cached.otherAssumptions.length > 0
      ? cached.otherAssumptions
      : DEFAULT_OTHER_ASSUMPTIONS;
  });
  const [assumptionsSaveMsg, setAssumptionsSaveMsg] = useState("");
  const [complianceSettings, setComplianceSettings] =
    useState<ComplianceSettings>(() => getCachedComplianceSettings());
  const complianceVersion = complianceSettings.version;
  const complianceTitle = complianceSettings.title;
  const complianceDisclaimer = complianceSettings.disclaimer;
  const complianceNotice = complianceSettings.notice;
  const complianceFooterNote = complianceSettings.footerNote;
  const setComplianceVersion = (version: string) =>
    setComplianceSettings((prev) => ({ ...prev, version }));
  const setComplianceTitle = (title: string) =>
    setComplianceSettings((prev) => ({ ...prev, title }));
  const setComplianceDisclaimer = (disclaimer: string) =>
    setComplianceSettings((prev) => ({ ...prev, disclaimer }));
  const setComplianceNotice = (notice: string) =>
    setComplianceSettings((prev) => ({ ...prev, notice }));
  const setComplianceFooterNote = (footerNote: string) =>
    setComplianceSettings((prev) => ({ ...prev, footerNote }));
  const [isEditingCompliance, setIsEditingCompliance] = useState(false);
  const [complianceSaveMsg, setComplianceSaveMsg] = useState("");

  // Dropdown Selections inline add & edit states
  const [addingDropdownKey, setAddingDropdownKey] = useState<string | null>(
    null
  );
  const [newDropdownValue, setNewDropdownValue] = useState("");
  const [editingDropdownItem, setEditingDropdownItem] = useState<{
    key: keyof DropdownOptionsSettings;
    index: number;
    value: string;
  } | null>(null);

  // Dropdown state in Tab 1 table
  const [openMetricSelectRowId, setOpenMetricSelectRowId] = useState<
    string | null
  >(null);

  // Actions menu state in Tab 3 table
  const [openActionMetricId, setOpenActionMetricId] = useState<string | null>(
    null
  );

  // Modal 1: Add Benchmark Association (940:8818)
  const [showAddBenchmarkModal, setShowAddBenchmarkModal] = useState(false);
  const [bmMeasureName, setBmMeasureName] = useState("");
  const [bmDefinition, setBmDefinition] = useState("");
  const [bmCategory, setBmCategory] = useState("Property Yield");
  const [bmSelectedMetrics, setBmSelectedMetrics] = useState<string[]>([
    "Gross Rental Yield",
  ]);
  const [bmMultiDropdownOpen, setBmMultiDropdownOpen] = useState(false);

  // Modal 2: Annual Historical Values (Single Unified Modal)
  const [activeHistoryBenchmarkId, setActiveHistoryBenchmarkId] = useState<
    string | null
  >(null);
  const [editingHistoryItemId, setEditingHistoryItemId] = useState<
    string | null
  >(null);
  const [editingHistoryDate, setEditingHistoryDate] = useState("");
  const [editingHistoryFy, setEditingHistoryFy] = useState("");
  const [editingHistoryValue, setEditingHistoryValue] = useState("");

  // Inline Add New FY row in Modal 2 (replaces Modal 3)
  const [isAddingFy, setIsAddingFy] = useState(false);
  const [newFyDate, setNewFyDate] = useState("");
  const [newFyLabel, setNewFyLabel] = useState("");
  const [newFyValue, setNewFyValue] = useState("");

  // Modal 4: Add / Edit PICFO Metric (940:8892)
  const [showAddMetricModal, setShowAddMetricModal] = useState(false);
  const [editingMetricId, setEditingMetricId] = useState<string | null>(null);
  const [metricNameInput, setMetricNameInput] = useState("");
  const [metricDefInput, setMetricDefInput] = useState("");
  const [metricFormulaInput, setMetricFormulaInput] = useState("");
  const [metricCategoryInput, setMetricCategoryInput] =
    useState("Property Yield");

  // Modal 5: Add / Edit Advisor
  const [showAddAdvisorModal, setShowAddAdvisorModal] = useState(false);
  const [editingAdvisor, setEditingAdvisor] = useState<AdvisorItem | null>(null);
  const [advisorNameInput, setAdvisorNameInput] = useState("");
  const [advisorRoleInput, setAdvisorRoleInput] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const loadSettings = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchSystemSettingsApi();
      if (data) {
        if (Array.isArray(data.benchmarks) && data.benchmarks.length > 0) {
          const cleanedBenchmarks = data.benchmarks.map((b: BenchmarkMeasureItem) => {
            const cleanedHvs = (b.historicalValues || []).filter(
              (hv) => !(hv.date === "30/6/2027" && hv.value === "20,160")
            );
            return {
              ...b,
              historicalValues: cleanedHvs,
              latestFy: computeLatestFy(cleanedHvs),
            };
          });
          setBenchmarks(cleanedBenchmarks);
        }
        if (Array.isArray(data.picfoMetrics) && data.picfoMetrics.length > 0) {
          setPicfoMetrics(data.picfoMetrics);
        }
        if (Array.isArray(data.advisors) && data.advisors.length > 0) {
          setAdvisors(data.advisors);
          setCachedAdvisors(data.advisors);
        }
        if (data.dropdowns) {
          setDropdownSettings(data.dropdowns);
          setCachedDropdownSettings(data.dropdowns);
        }
        if (data.futureOutlookAssumptions) {
          setAssumptionsInput(data.futureOutlookAssumptions);
          setCachedFutureOutlookAssumptions(data.futureOutlookAssumptions);
          if (
            Array.isArray(data.futureOutlookAssumptions.sliderRanges) &&
            data.futureOutlookAssumptions.sliderRanges.length > 0
          ) {
            setSliderRanges(data.futureOutlookAssumptions.sliderRanges);
          }
          if (
            Array.isArray(data.futureOutlookAssumptions.otherAssumptions) &&
            data.futureOutlookAssumptions.otherAssumptions.length > 0
          ) {
            setOtherAssumptions(data.futureOutlookAssumptions.otherAssumptions);
          }
        }
        if (data.compliance) {
          setComplianceSettings(data.compliance);
          setCachedComplianceSettings(data.compliance);
        }
      }
    } catch (err) {
      console.error("Failed to fetch system settings from DB:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab");
      if (
        tabParam === "advisors" ||
        tabParam === "annual" ||
        tabParam === "metrics" ||
        tabParam === "associations" ||
        tabParam === "dropdowns" ||
        tabParam === "assumptions" ||
        tabParam === "compliance"
      ) {
        setActiveTab(tabParam as any);
      }
    }
    loadSettings();
  }, [loadSettings]);

  const persistSettings = async (
    nextBenchmarks: BenchmarkMeasureItem[],
    nextMetrics: PicfoMetricItem[],
    nextAdvisors?: AdvisorItem[],
    nextDropdowns?: DropdownOptionsSettings,
    nextAssumptions?: FutureOutlookGlobalAssumptions,
    nextCompliance?: ComplianceSettings
  ) => {
    const normalizedBenchmarks = nextBenchmarks.map((b) => ({
      ...b,
      latestFy: computeLatestFy(b.historicalValues || []),
    }));
    setBenchmarks(normalizedBenchmarks);
    setPicfoMetrics(nextMetrics);
    const updatedAdvisors = nextAdvisors || advisors;
    if (nextAdvisors) {
      setAdvisors(nextAdvisors);
      setCachedAdvisors(nextAdvisors);
    }
    const updatedDropdowns = nextDropdowns || dropdownSettings;
    if (nextDropdowns) {
      setDropdownSettings(nextDropdowns);
      setCachedDropdownSettings(nextDropdowns);
    }
    const updatedAssumptions = nextAssumptions || assumptionsInput;
    if (nextAssumptions) {
      setAssumptionsInput(nextAssumptions);
      setCachedFutureOutlookAssumptions(nextAssumptions);
    }
    const updatedCompliance = nextCompliance || complianceSettings;
    if (nextCompliance) {
      setComplianceSettings(nextCompliance);
      setCachedComplianceSettings(nextCompliance);
    }
    try {
      await saveSystemSettingsApi({
        benchmarks: normalizedBenchmarks,
        picfoMetrics: nextMetrics,
        advisors: updatedAdvisors,
        dropdowns: updatedDropdowns,
        futureOutlookAssumptions: updatedAssumptions,
        compliance: updatedCompliance,
      });
    } catch (err) {
      console.error("Failed to persist system settings:", err);
    }
  };

  const handleSaveFutureOutlookAssumptions = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const incomeRetRow = otherAssumptions.find((r) =>
      r.label.toLowerCase().includes("income return")
    );
    const indexDateRow = otherAssumptions.find((r) =>
      r.label.toLowerCase().includes("indexation")
    );
    const parsedIncomeRet = incomeRetRow
      ? parseFloat(incomeRetRow.value.replace(/[^0-9.\-]/g, ""))
      : NaN;

    const mergedAssumptions: FutureOutlookGlobalAssumptions = {
      ...assumptionsInput,
      investmentReturn: Number.isFinite(parsedIncomeRet)
        ? parsedIncomeRet
        : assumptionsInput.investmentReturn,
      taxReformDate: indexDateRow?.value?.trim() || assumptionsInput.taxReformDate,
      sliderRanges,
      otherAssumptions,
    };

    await persistSettings(
      benchmarks,
      picfoMetrics,
      advisors,
      dropdownSettings,
      mergedAssumptions
    );
    setAssumptionsSaveMsg("Future Outlook settings saved successfully!");
    setTimeout(() => setAssumptionsSaveMsg(""), 3500);
  };

  const handleSaveAdvisor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advisorNameInput.trim()) return;

    let nextAdvisors: AdvisorItem[];
    if (editingAdvisor) {
      nextAdvisors = advisors.map((adv) =>
        adv.id === editingAdvisor.id
          ? {
            ...adv,
            name: advisorNameInput.trim(),
            role: advisorRoleInput.trim(),
          }
          : adv
      );
    } else {
      const newAdv: AdvisorItem = {
        id: `adv-${Date.now()}`,
        name: advisorNameInput.trim(),
        role: advisorRoleInput.trim(),
      };
      nextAdvisors = [...advisors, newAdv];
    }

    await persistSettings(benchmarks, picfoMetrics, nextAdvisors);
    setShowAddAdvisorModal(false);
    setEditingAdvisor(null);
    setAdvisorNameInput("");
    setAdvisorRoleInput("");
  };

  const handleDeleteAdvisor = async (id: string) => {
    if (advisors.length <= 1) {
      alert("At least one advisor must remain configured as the default.");
      return;
    }
    const nextAdvisors = advisors.filter((a) => a.id !== id);
    await persistSettings(benchmarks, picfoMetrics, nextAdvisors);
  };

  const handleMakeDefaultAdvisor = async (id: string) => {
    const target = advisors.find((a) => a.id === id);
    if (!target) return;
    const remaining = advisors.filter((a) => a.id !== id);
    const nextAdvisors = [target, ...remaining];
    await persistSettings(benchmarks, picfoMetrics, nextAdvisors);
  };

  const handleMoveAdvisor = async (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= advisors.length) return;
    const nextAdvisors = [...advisors];
    const temp = nextAdvisors[index];
    nextAdvisors[index] = nextAdvisors[targetIndex];
    nextAdvisors[targetIndex] = temp;
    await persistSettings(benchmarks, picfoMetrics, nextAdvisors);
  };

  // Toggle Include in Review Workspace – Market Data checkbox
  const handleToggleIncludeInMarketData = async (rowId: string) => {
    const next = benchmarks.map((b) =>
      b.id === rowId
        ? { ...b, includeInMarketData: !b.includeInMarketData }
        : b
    );
    await persistSettings(next, picfoMetrics);
  };

  // Remove a mapped PICFO metric tag from a benchmark row
  const handleRemoveMappedMetric = async (
    rowId: string,
    metricToRemove: string
  ) => {
    const next = benchmarks.map((b) =>
      b.id === rowId
        ? {
          ...b,
          picfoMetrics: b.picfoMetrics.filter((m) => m !== metricToRemove),
        }
        : b
    );
    await persistSettings(next, picfoMetrics);
  };

  // Toggle a mapped PICFO metric in the Compact Select dropdown (Multiple selection)
  const handleToggleMappedMetric = async (
    rowId: string,
    metricName: string
  ) => {
    const next = benchmarks.map((b) => {
      if (b.id !== rowId) return b;
      const exists = b.picfoMetrics.includes(metricName);
      return {
        ...b,
        picfoMetrics: exists
          ? b.picfoMetrics.filter((m) => m !== metricName)
          : [...b.picfoMetrics, metricName],
      };
    });
    await persistSettings(next, picfoMetrics);
  };

  // Save Modal 1: Add Benchmark Association -> Automatically populates Annual Benchmark Data tab
  const handleSaveBenchmarkAssociation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bmMeasureName.trim()) return;

    const newItem: BenchmarkMeasureItem = {
      id: `bm-${Date.now()}`,
      measure: bmMeasureName.trim(),
      equity:
        bmDefinition.trim() ||
        "Benchmark calculation scope and charting purpose.",
      category: bmCategory || "Property Yield",
      picfoMetrics:
        bmSelectedMetrics.length > 0
          ? bmSelectedMetrics
          : ["Gross Rental Yield"],
      includeInMarketData: false,
      latestFy: "",
      historicalValues: [],
    };

    const next = [...benchmarks, newItem];
    await persistSettings(next, picfoMetrics);

    setBmMeasureName("");
    setBmDefinition("");
    setBmCategory("Property Yield");
    setBmSelectedMetrics(["Gross Rental Yield"]);
    setBmMultiDropdownOpen(false);
    setShowAddBenchmarkModal(false);
  };

  // Add new Financial Year Value directly in Modal 2 (No second screen, no default values)
  const handleAddNewHistoricalValue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeHistoryBenchmarkId) return;

    const dateStr = newFyDate.trim();
    const rawFyInput = newFyLabel.trim();
    const valInput = newFyValue.trim();

    if (!dateStr || !rawFyInput || !valInput) return;

    const yearFromDate = dateStr.match(/(\d{4})$/)?.[1];
    const isFourDigitYear = /^(FY)?\d{4}$/i.test(rawFyInput);
    const resolvedFy = isFourDigitYear
      ? rawFyInput.replace(/^FY/i, "")
      : yearFromDate || rawFyInput;

    const newHv: HistoricalValueItem = {
      id: `hv-${Date.now()}`,
      date: dateStr,
      fy: resolvedFy,
      value: valInput,
    };

    const next = benchmarks.map((b) => {
      if (b.id !== activeHistoryBenchmarkId) return b;
      const updatedHvs = [...(b.historicalValues || []), newHv];
      return {
        ...b,
        latestFy: computeLatestFy(updatedHvs),
        historicalValues: updatedHvs,
      };
    });

    await persistSettings(next, picfoMetrics);

    // Sync to market benchmark in DB if possible
    try {
      const parts = dateStr.split(/[\/\-]/);
      const isoDate =
        parts.length === 3
          ? `${parts[2].length === 2 ? `20${parts[2]}` : parts[2]
          }-${parts[1].padStart(2, "0")}-${parts[0].padStart(
            2,
            "0"
          )}T00:00:00.000Z`
          : `${resolvedFy}-06-30T00:00:00.000Z`;
      await createBenchmarkApi({
        effectiveDate: isoDate,
        asxIndexValue: parseFloat(valInput.replace(/[^0-9.]/g, "")) || 0,
        sourceNotes: `FY${resolvedFy}`,
        benchmarkInterestRate: 0.0595,
        benchmarkGrossYield: 0.041,
      });
    } catch {
      // Non-fatal
    }

    setNewFyDate("");
    setNewFyLabel("");
    setNewFyValue("");
    setIsAddingFy(false);
  };

  // Save inline edit in Modal 2: Annual Historical Values (saves date, fy, and value)
  const handleSaveHistoricalValueEdit = async (hvId: string) => {
    if (!activeHistoryBenchmarkId) return;

    const next = benchmarks.map((b) => {
      if (b.id !== activeHistoryBenchmarkId) return b;
      const updatedHvs = (b.historicalValues || []).map((hv) => {
        if (hv.id !== hvId) return hv;
        const yearFromDate = editingHistoryDate.match(/(\d{4})$/)?.[1];
        const isFourDigit = /^(FY)?\d{4}$/i.test(editingHistoryFy);
        const resolvedFy = isFourDigit
          ? editingHistoryFy.replace(/^FY/i, "")
          : yearFromDate || editingHistoryFy || hv.fy;
        return {
          ...hv,
          date: editingHistoryDate.trim() || hv.date,
          fy: resolvedFy,
          value: editingHistoryValue.trim() || hv.value,
        };
      });
      return {
        ...b,
        latestFy: computeLatestFy(updatedHvs),
        historicalValues: updatedHvs,
      };
    });

    await persistSettings(next, picfoMetrics);
    setEditingHistoryItemId(null);
  };

  // Delete historical value row from Modal 2
  const handleDeleteHistoricalValue = async (hvId: string) => {
    if (!activeHistoryBenchmarkId) return;
    const next = benchmarks.map((b) => {
      if (b.id !== activeHistoryBenchmarkId) return b;
      const updatedHvs = (b.historicalValues || []).filter(
        (hv) => hv.id !== hvId
      );
      return {
        ...b,
        latestFy: computeLatestFy(updatedHvs),
        historicalValues: updatedHvs,
      };
    });
    await persistSettings(next, picfoMetrics);
  };

  // Save Modal 4: Add or Edit PICFO Metric
  const handleSavePicfoMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!metricNameInput.trim()) return;

    if (editingMetricId) {
      const oldMetric = picfoMetrics.find((m) => m.id === editingMetricId);
      const newName = metricNameInput.trim();
      const nextMetrics = picfoMetrics.map((m) =>
        m.id === editingMetricId
          ? {
            ...m,
            metric: newName,
            equity:
              metricDefInput.trim() ||
              "What this metric measures and when it is evaluated.",
            formula:
              metricFormulaInput.trim() ||
              "Net Property Income ÷ Annual Debt Service × 100",
            category: metricCategoryInput || "Property Yield",
          }
          : m
      );
      // Update any benchmark associations referencing the renamed metric
      const nextBenchmarks =
        oldMetric && oldMetric.metric !== newName
          ? benchmarks.map((b) => ({
            ...b,
            picfoMetrics: b.picfoMetrics.map((pm) =>
              pm === oldMetric.metric ? newName : pm
            ),
          }))
          : benchmarks;
      await persistSettings(nextBenchmarks, nextMetrics);
    } else {
      const newMetric: PicfoMetricItem = {
        id: `pm-${Date.now()}`,
        metric: metricNameInput.trim(),
        equity:
          metricDefInput.trim() ||
          "What this metric measures and when it is evaluated.",
        formula:
          metricFormulaInput.trim() ||
          "Net Property Income ÷ Annual Debt Service × 100",
        category: metricCategoryInput || "Property Yield",
      };
      const next = [...picfoMetrics, newMetric];
      await persistSettings(benchmarks, next);
    }

    setEditingMetricId(null);
    setMetricNameInput("");
    setMetricDefInput("");
    setMetricFormulaInput("");
    setMetricCategoryInput("Property Yield");
    setShowAddMetricModal(false);
  };

  const handleOpenEditPicfoMetric = (item: PicfoMetricItem) => {
    setEditingMetricId(item.id);
    setMetricNameInput(item.metric);
    setMetricDefInput(item.equity.replace(/\n/g, " "));
    setMetricFormulaInput(item.formula.replace(/\n/g, " "));
    setMetricCategoryInput(item.category || "Property Yield");
    setOpenActionMetricId(null);
    setShowAddMetricModal(true);
  };

  const handleDeletePicfoMetric = async (metricId: string) => {
    const deleted = picfoMetrics.find((m) => m.id === metricId);
    const nextMetrics = picfoMetrics.filter((m) => m.id !== metricId);
    const nextBenchmarks = deleted
      ? benchmarks.map((b) => ({
        ...b,
        picfoMetrics: b.picfoMetrics.filter((pm) => pm !== deleted.metric),
      }))
      : benchmarks;
    await persistSettings(nextBenchmarks, nextMetrics);
    setOpenActionMetricId(null);
  };

  const activeHistoryBenchmark =
    benchmarks.find((b) => b.id === activeHistoryBenchmarkId) || null;

  // Pull metric options directly from PICFO Metrics in System Settings
  const allMetricOptions = Array.from(
    new Set(
      picfoMetrics
        .map((m) => String(m.metric || "").trim())
        .filter(Boolean)
    )
  );

  return (
    <div className="h-screen w-full bg-white flex overflow-hidden select-none">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
        />
      )}

      <div className="flex-1 flex flex-col h-screen overflow-y-auto min-w-0 bg-white">
        <TopNav onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        <main className="flex-1 px-6 sm:px-8 lg:px-10 pt-[26px] pb-[60px] w-full min-w-0">
          {isLoading ? (
            <ScreenLoader
              variant="content"
              label="Loading System Settings"
              sublabel="Fetching benchmarks, PICFO metrics, and global assumptions..."
            />
          ) : (
            <>
              {/* Top Super-Title (Figma 922:8247) */}
              <div className="mb-[9px]">
                <p className="font-['Poppins',sans-serif] font-semibold text-[#1a1c1e] text-[16px] tracking-[0.005em] leading-none">
                  Institutional Governance &amp; Parameters
                </p>
              </div>

              {/* Page Title & Subtitle (Figma 922:8248) */}
              <div className="py-[10px]">
                <h1 className="font-['Poppins',sans-serif] font-semibold text-[#1a1c1e] text-[24px] leading-[33px] tracking-[-0.64px]">
                  System Settings
                </h1>
                <p className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[16px] leading-[33px] tracking-normal">
                  Central governance for annual benchmark values, metric charting
                  associations, and PICFO formula definitions.
                </p>
              </div>

              {/* System Settings Tab Switcher */}
              <div className="mt-[26px] mb-[29px] flex items-center gap-2 max-w-full">
                {canScrollTabsLeft && (
                  <button
                    type="button"
                    aria-label="Scroll tabs left"
                    onClick={() => {
                      tabsScrollRef.current?.scrollBy({
                        left: -220,
                        behavior: "smooth",
                      });
                    }}
                    className="w-[36px] h-[53px] rounded-[8px] bg-[#eff3f7] hover:bg-[#e3ebf3] border border-[rgba(173,193,218,0.8)] shadow-[0_1px_13px_1px_rgba(0,0,0,0.08)] text-[#0e2841] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}

                <div
                  ref={tabsScrollRef}
                  onScroll={updateTabsScrollState}
                  onWheel={(e) => {
                    if (
                      Math.abs(e.deltaY) > Math.abs(e.deltaX) &&
                      tabsScrollRef.current &&
                      tabsScrollRef.current.scrollWidth >
                      tabsScrollRef.current.clientWidth
                    ) {
                      tabsScrollRef.current.scrollLeft += e.deltaY;
                    }
                  }}
                  className="views-tab-bar flex-nowrap"
                >
                  {(
                    [
                      { id: "annual", label: "Annual Benchmark Data" },
                      {
                        id: "associations",
                        label: "Benchmark / Metric Associations",
                      },
                      { id: "metrics", label: "PICFO Metrics" },
                      { id: "assumptions", label: "Future Outlook Settings" },
                      { id: "compliance", label: "Compliance & Market Content" },
                      { id: "dropdowns", label: "Dropdown Selections" },
                      { id: "advisors", label: "Advisers" },
                    ] as const
                  ).map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={(e) => {
                          setActiveTab(tab.id);
                          e.currentTarget.scrollIntoView({
                            behavior: "smooth",
                            inline: "center",
                            block: "nearest",
                          });
                        }}
                        className={isActive ? "views-tab-item-active" : "views-tab-item"}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {canScrollTabsRight && (
                  <button
                    type="button"
                    aria-label="Scroll tabs right"
                    onClick={() => {
                      tabsScrollRef.current?.scrollBy({
                        left: 220,
                        behavior: "smooth",
                      });
                    }}
                    className="w-[36px] h-[53px] rounded-[8px] bg-[#eff3f7] hover:bg-[#e3ebf3] border border-[rgba(173,193,218,0.8)] shadow-[0_1px_13px_1px_rgba(0,0,0,0.08)] text-[#0e2841] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* ========================================================================= */}
              {/* TAB 2: BENCHMARK / METRIC ASSOCIATIONS                                    */}
              {/* ========================================================================= */}
              {activeTab === "associations" && (
                <>
                  <div className="py-[10px] flex flex-col lg:flex-row lg:items-center justify-between gap-4 w-full">
                    <div className="max-w-[780px]">
                      <h2 className="font-['Poppins',sans-serif] font-semibold text-[#07315b] text-[18px] leading-[33px] tracking-[-0.64px]">
                        System Settings – Benchmark / Metric Associations
                      </h2>
                      <p className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[16px] leading-[1.4] tracking-normal">
                        Connect benchmark measures to the relevant PICFO metrics and
                        decide which benchmarks appear in the Financial Data Input –
                        Market Data screen.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setBmMeasureName("");
                        setBmDefinition("");
                        setBmCategory("Property Yield");
                        setBmSelectedMetrics(["Gross Rental Yield"]);
                        setBmMultiDropdownOpen(false);
                        setShowAddBenchmarkModal(true);
                      }}
                      className="bg-[#0e2841] hover:bg-[#163859] text-white font-['Poppins',sans-serif] font-medium text-[12px] leading-none tracking-normal px-[20px] min-w-[143px] h-[38px] rounded-[8px] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                      +Add Benchmark
                    </button>
                  </div>

                  {/* Table Card */}
                  <div className="mt-[18px] bg-white rounded-[12px] p-[30px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] border border-[#F4F5F7] w-full">
                    <div className="py-[10px] mb-[14px]">
                      <h3 className="font-['Poppins',sans-serif] font-bold text-[#0e2841] text-[18px] leading-[1.9] tracking-[-0.36px]">
                        Benchmark to PICFO Metric Mappings
                      </h3>
                    </div>

                    <div className="px-[10px] overflow-x-auto lg:overflow-visible w-full">
                      <div className="min-w-[920px] w-full">
                        {/* Header Row */}
                        <div className="grid grid-cols-[1.2fr_1.45fr_0.9fr_1.05fr_1.05fr] items-center">
                          <ColumnHeader label="Measure" />
                          <ColumnHeader label="Equity" />
                          <ColumnHeader label="Category" />
                          <ColumnHeader label="PICFO Metric" />
                          <ColumnHeader
                            label={"Include in Review\nWorkspace – Market Data"}
                            showArrow={true}
                            multiline
                          />
                        </div>

                        {/* Data Rows */}
                        {benchmarks.map((row, rowIndex) => {
                          const isSelectOpen = openMetricSelectRowId === row.id;
                          const openUpward =
                            benchmarks.length >= 2 &&
                            rowIndex === benchmarks.length - 1;
                          return (
                            <div
                              key={row.id}
                              className="grid grid-cols-[1.2fr_1.45fr_0.9fr_1.05fr_1.05fr] items-center min-h-[64px] py-[10px]"
                            >
                              {/* Measure */}
                              <div className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.4] tracking-[-0.28px] pr-3">
                                {row.measure}
                              </div>

                              {/* Equity (Definition) */}
                              <div className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.4] tracking-[-0.28px] whitespace-pre-line pr-3">
                                {row.equity}
                              </div>

                              {/* Category */}
                              <div className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.4] tracking-[-0.28px] pr-3">
                                {row.category}
                              </div>

                              {/* PICFO Metric Multi-Select */}
                              <div className="relative pr-3">
                                <div
                                  role="button"
                                  tabIndex={0}
                                  onClick={() =>
                                    setOpenMetricSelectRowId(
                                      isSelectOpen ? null : row.id
                                    )
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      setOpenMetricSelectRowId(
                                        isSelectOpen ? null : row.id
                                      );
                                    }
                                  }}
                                  className="bg-white border-[0.82px] border-[#ebebeb] rounded-[6.57px] pl-[9px] pr-[6.57px] py-[6.57px] shadow-[0px_0.821px_1.642px_0px_rgba(10,13,20,0.03)] min-h-[50px] min-w-[151px] w-[151px] flex items-center justify-between gap-[6px] cursor-pointer hover:border-[#d0d5dd] transition-colors"
                                >
                                  <div className="flex flex-col gap-[4px] items-start min-w-0 flex-1">
                                    {row.picfoMetrics.map((mName) => (
                                      <span
                                        key={mName}
                                        className="bg-[#d9d9d9]/[0.69] rounded-[3.563px] px-[6px] h-[15.44px] min-w-[102.13px] w-full inline-flex items-center justify-between gap-[5px] max-w-full"
                                      >
                                        <span className="font-['Poppins',sans-serif] font-normal text-[#423b3b] text-[8px] leading-none tracking-normal truncate">
                                          {mName}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleRemoveMappedMetric(row.id, mName);
                                          }}
                                          className="w-[10px] h-[10px] inline-flex items-center justify-center shrink-0 hover:opacity-70 cursor-pointer"
                                          title="Remove metric"
                                        >
                                          <img
                                            src="/images/settings/chip-close.svg"
                                            alt="×"
                                            width={10}
                                            height={10}
                                            className="w-[10px] h-[10px]"
                                          />
                                        </button>
                                      </span>
                                    ))}
                                    <span className="bg-[#d9d9d9]/[0.69] rounded-[3.563px] px-[6px] h-[15.44px] min-w-[102.13px] w-full inline-flex items-center justify-between gap-[5px] max-w-full">
                                      <span className="font-['Poppins',sans-serif] font-normal text-[#423b3b] text-[8px] leading-none tracking-normal whitespace-nowrap truncate">
                                        Select PICFO Metrics
                                      </span>
                                      <img
                                        src="/images/settings/chip-close.svg"
                                        alt=""
                                        width={10}
                                        height={10}
                                        className="w-[10px] h-[10px] shrink-0 opacity-75"
                                      />
                                    </span>
                                  </div>
                                  <img
                                    src="/images/settings/c739e.svg"
                                    alt=""
                                    width={16}
                                    height={16}
                                    className="w-[16px] h-[16px] shrink-0"
                                  />
                                </div>

                                {isSelectOpen && (
                                  <>
                                    <div
                                      className="fixed inset-0 z-20 cursor-default"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setOpenMetricSelectRowId(null);
                                      }}
                                    />
                                    <div
                                      className={`absolute left-0 z-30 w-[245px] bg-white border border-[#CBD5E1] rounded-[8px] shadow-xl py-1.5 animate-in fade-in zoom-in-95 ${openUpward
                                          ? "bottom-full mb-1"
                                          : "top-full mt-1"
                                        }`}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div className="px-3 py-1 border-b border-[#F1F5F9] text-[10.5px] font-semibold text-[#64748B] uppercase tracking-wider flex items-center justify-between">
                                        <span>Select Metrics</span>
                                        <button
                                          type="button"
                                          onClick={() => setOpenMetricSelectRowId(null)}
                                          className="text-[#DC2626] hover:underline cursor-pointer lowercase text-[10px]"
                                        >
                                          close
                                        </button>
                                      </div>
                                      <div className="max-h-[190px] overflow-y-auto divide-y divide-[#F8FAFC]">
                                        {allMetricOptions.map((opt) => {
                                          const checked =
                                            row.picfoMetrics.includes(opt);
                                          return (
                                            <button
                                              key={opt}
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleToggleMappedMetric(row.id, opt);
                                              }}
                                              className={`w-full px-3 py-1.5 text-left text-[11.5px] font-['Poppins',sans-serif] hover:bg-[#F1F5F9] flex items-center justify-between gap-2 cursor-pointer transition-colors ${checked
                                                  ? "bg-[#F0F5FA] text-[#0e2841] font-semibold"
                                                  : "text-[#1a1c1e]"
                                                }`}
                                            >
                                              <span className="truncate">{opt}</span>
                                              <span
                                                className={`w-[16px] h-[16px] rounded-[3px] border flex items-center justify-center shrink-0 transition-colors ${checked
                                                    ? "bg-[#0e2841] border-[#0e2841] text-white"
                                                    : "border-[#CBD5E1] bg-white"
                                                  }`}
                                              >
                                                {checked && (
                                                  <Check className="w-3 h-3 stroke-[2.5]" />
                                                )}
                                              </span>
                                            </button>
                                          );
                                        })}
                                      </div>
                                      <div className="pt-1.5 mt-1 border-t border-[#F1F5F9] px-3 flex items-center justify-between bg-[#FAFAFA]">
                                        <span className="text-[10.5px] text-[#64748B] font-medium">
                                          {row.picfoMetrics.length} selected
                                        </span>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setOpenMetricSelectRowId(null);
                                          }}
                                          className="bg-[#0e2841] hover:bg-[#163859] text-white text-[11px] font-medium px-3 py-1 rounded-[5px] transition-colors cursor-pointer shadow-2xs"
                                        >
                                          Done
                                        </button>
                                      </div>
                                    </div>
                                  </>
                                )}
                              </div>

                              {/* Include in Review Workspace – Market Data Checkbox (Figma 934:7961) */}
                              <div className="flex items-center justify-start">
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={row.includeInMarketData}
                                  onClick={() =>
                                    handleToggleIncludeInMarketData(row.id)
                                  }
                                  className={`w-[18px] h-[18px] rounded-[4px] border flex items-center justify-center transition-colors cursor-pointer ${row.includeInMarketData
                                      ? "bg-[#1a1c1e] border-[#1a1c1e] text-white"
                                      : "bg-white border-[#d0d5dd]"
                                    }`}
                                >
                                  {row.includeInMarketData && (
                                    <img
                                      src="/images/settings/checkbox-check.svg"
                                      alt=""
                                      width={12}
                                      height={12}
                                      className="w-[12px] h-[12px]"
                                    />
                                  )}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* ========================================================================= */}
              {/* TAB 1: ANNUAL BENCHMARK DATA                                              */}
              {/* Populates from System Settings – Benchmark / Metric Associations          */}
              {/* ========================================================================= */}
              {activeTab === "annual" && (
                <>
                  <div className="py-[10px] w-full">
                    <div className="max-w-[740px]">
                      <h2 className="font-['Poppins',sans-serif] font-semibold text-[#07315b] text-[18px] leading-[33px] tracking-[-0.64px]">
                        System Settings – Annual Benchmark Data
                      </h2>
                      <p className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[16px] leading-[1.4] tracking-normal">
                        Manage annual benchmark values and their historical
                        financial-year data across equity indexes, property rental
                        yields, and compounding capital returns.
                      </p>
                    </div>
                  </div>

                  {/* Table Card */}
                  <div className="mt-[18px] bg-white rounded-[12px] p-[30px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] border border-[#F4F5F7] w-full">
                    <div className="py-[10px] mb-[14px]">
                      <h3 className="font-['Poppins',sans-serif] font-bold text-[#0e2841] text-[18px] leading-[1.9] tracking-[-0.36px]">
                        Annual Benchmark Data Measures
                      </h3>
                    </div>

                    <div className="px-[10px] overflow-x-auto w-full">
                      <div className="min-w-[820px] w-full">
                        {/* Header Row */}
                        <div className="grid grid-cols-[1.25fr_1.45fr_0.95fr_0.8fr_0.55fr] items-center">
                          <ColumnHeader label="Measure" />
                          <ColumnHeader label="Equity" />
                          <ColumnHeader label="Category" />
                          <ColumnHeader label="Latest FY" />
                          <ColumnHeader label="Update" />
                        </div>

                        {/* Data Rows (Populated from Benchmark / Metric Associations) */}
                        {benchmarks.map((row) => {
                          const latestFyVal = computeLatestFy(
                            row.historicalValues || []
                          );
                          return (
                            <div
                              key={row.id}
                              className="grid grid-cols-[1.25fr_1.45fr_0.95fr_0.8fr_0.55fr] items-center min-h-[64px] py-[10px]"
                            >
                              <div className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.4] tracking-[-0.28px] pr-3">
                                {row.measure}
                              </div>
                              <div className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.4] tracking-[-0.28px] whitespace-pre-line pr-3">
                                {row.equity}
                              </div>
                              <div className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.4] tracking-[-0.28px] pr-3">
                                {row.category}
                              </div>
                              <div className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.4] tracking-[-0.28px]">
                                {latestFyVal || "—"}
                              </div>
                              <div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveHistoryBenchmarkId(row.id);
                                    setEditingHistoryItemId(null);
                                  }}
                                  className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.4] tracking-[-0.28px] underline hover:text-[#0e2841] cursor-pointer"
                                >
                                  Update
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* ========================================================================= */}
              {/* TAB 3: PICFO METRICS                                                      */}
              {/* ========================================================================= */}
              {activeTab === "metrics" && (
                <>
                  <div className="py-[10px] flex flex-col lg:flex-row lg:items-center justify-between gap-4 w-full">
                    <div className="max-w-[750px]">
                      <h2 className="font-['Poppins',sans-serif] font-semibold text-[#1a1c1e] text-[18px] leading-[33px] tracking-[-0.64px]">
                        System Settings – PICFO Metrics
                      </h2>
                      <p className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[16px] leading-[1.35] tracking-normal">
                        Define standard Property Investor CFO metrics, strategic
                        definitions, and mathematical calculation formulas.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingMetricId(null);
                        setMetricNameInput("");
                        setMetricDefInput("");
                        setMetricFormulaInput("");
                        setMetricCategoryInput("Property Yield");
                        setShowAddMetricModal(true);
                      }}
                      className="bg-[#0e2841] hover:bg-[#163859] text-white font-['Poppins',sans-serif] font-medium text-[12px] leading-none tracking-normal px-[15px] min-w-[143px] h-[38px] rounded-[8px] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                      +Add PICFO Metric
                    </button>
                  </div>

                  {/* Table Card */}
                  <div className="mt-[18px] bg-white rounded-[12px] p-[30px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] border border-[#F4F5F7] w-full">
                    <div className="py-[10px] mb-[14px]">
                      <h3 className="font-['Poppins',sans-serif] font-bold text-[#0e2841] text-[18px] leading-[1.9] tracking-[-0.36px]">
                        Standard PICFO Metric Definitions &amp; Mathematical
                        Formulas
                      </h3>
                    </div>

                    <div className="px-[10px] overflow-x-auto lg:overflow-visible w-full">
                      <div className="min-w-[880px] w-full">
                        {/* Header Row */}
                        <div className="grid grid-cols-[210px_2.1fr_1.7fr_90px] items-center">
                          <ColumnHeader label="Metric" />
                          <ColumnHeader label="Equity" />
                          <ColumnHeader label="Formula" />
                          <ColumnHeader label="Actions" />
                        </div>

                        {/* Data Rows */}
                        {picfoMetrics.map((item, itemIdx) => {
                          const isMenuOpen = openActionMetricId === item.id;
                          const openUpward =
                            picfoMetrics.length >= 2 &&
                            itemIdx === picfoMetrics.length - 1;
                          return (
                            <div
                              key={item.id}
                              className="grid grid-cols-[210px_2.1fr_1.7fr_90px] items-center min-h-[64px] py-[10px]"
                            >
                              <div className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.4] tracking-[-0.28px] pr-3">
                                {item.metric}
                              </div>
                              <div className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.4] tracking-[-0.28px] whitespace-pre-line pr-6">
                                {item.equity}
                              </div>
                              <div className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.4] tracking-[-0.28px] whitespace-pre-line pr-4">
                                {item.formula}
                              </div>
                              <div className="relative pl-[15px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenActionMetricId(
                                      isMenuOpen ? null : item.id
                                    )
                                  }
                                  className="w-[24px] h-[24px] rounded-[8px] bg-[#f5f7f8] hover:bg-[#eaedf0] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                                  aria-label="Metric actions"
                                >
                                  <img
                                    src="/images/settings/ellipsis-vertical.svg"
                                    alt=""
                                    width={12}
                                    height={12}
                                    className="w-[12px] h-[12px]"
                                  />
                                </button>

                                {isMenuOpen && (
                                  <>
                                    <div
                                      className="fixed inset-0 z-20 cursor-default"
                                      onClick={() => setOpenActionMetricId(null)}
                                    />
                                    <div
                                      className={`absolute right-4 z-30 w-[135px] bg-white border border-[#E2E8F0] rounded-[8px] shadow-lg py-1 ${openUpward
                                          ? "bottom-full mb-1"
                                          : "top-full mt-1"
                                        }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleOpenEditPicfoMetric(item)
                                        }
                                        className="w-full px-3 py-1.5 text-left text-[12px] font-['Poppins',sans-serif] text-[#1a1c1e] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                                      >
                                        <EditIcon className="w-3.5 h-3.5 text-[#0E3A66]" />
                                        <span>Edit</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleDeletePicfoMetric(item.id)
                                        }
                                        className="w-full px-3 py-1.5 text-left text-[12px] font-['Poppins',sans-serif] text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                                      >
                                        <DeleteIcon className="w-3.5 h-3.5" />
                                        <span>Delete</span>
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* ========================================================================= */}
              {/* TAB 4: ADVISERS                                                           */}
              {/* ========================================================================= */}
              {activeTab === "advisors" && (
                <>
                  <div className="py-[10px] flex flex-col lg:flex-row lg:items-center justify-between gap-4 w-full">
                    <div className="max-w-[1100px]">
                      <h2 className="font-['Poppins',sans-serif] font-semibold text-[#07315b] text-[18px] leading-[33px] tracking-[-0.64px]">
                        System Settings – Adviser Management
                      </h2>
                      <p className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[16px] leading-[1.4] tracking-normal">
                        Configure advisory practitioners and roles. The first adviser in this list automatically defaults as the assigned adviser on the Add New Household screen.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingAdvisor(null);
                        setAdvisorNameInput("");
                        setAdvisorRoleInput("");
                        setShowAddAdvisorModal(true);
                      }}
                      className="bg-[#0e2841] hover:bg-[#163859] text-white font-['Poppins',sans-serif] font-semibold text-[13.5px] h-[44px] px-[22px] rounded-[8px] flex items-center justify-center gap-2 transition-colors shrink-0 shadow-2xs cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Adviser</span>
                    </button>
                  </div>

                  {/* Advisers Table */}
                  <div className="mt-[20px] w-full border border-[#EBEBEB] rounded-[12px] bg-white overflow-hidden shadow-2xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[700px]">
                        <thead>
                          <tr className="bg-[#FAFBFD] border-b border-[#EBEBEB]">
                            <th className="py-3.5 px-5 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8] w-[70px]">
                              #
                            </th>
                            <th className="py-3.5 px-5 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8]">
                              Adviser Name
                            </th>
                            <th className="py-3.5 px-5 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8]">
                              Designation / Role
                            </th>
                            <th className="py-3.5 px-5 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8]">
                              Default Status
                            </th>
                            <th className="py-3.5 px-5 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8]">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0F1F3]">
                          {advisors.map((adv, idx) => {
                            const isDefault = idx === 0;
                            return (
                              <tr
                                key={adv.id || idx}
                                className={`hover:bg-[#F8FAFC] transition-colors ${isDefault ? "bg-[#F4F9FF]/50" : ""
                                  }`}
                              >
                                <td className="py-4 px-5 font-['Poppins',sans-serif] text-[13.5px] text-[#8C9BA8] font-medium">
                                  {idx + 1}
                                </td>
                                <td className="py-4 px-5 font-['Poppins',sans-serif] text-[14px] font-semibold text-[#0E2841]">
                                  <div className="flex items-center gap-2">
                                    <span>{adv.name}</span>
                                    {isDefault && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#E6F4EA] text-[#137333] border border-[#CEEAD6]">
                                        <Star className="w-3 h-3 fill-[#137333]" />
                                        First / Default
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-4 px-5 font-['Poppins',sans-serif] text-[14px] text-[#4A5568]">
                                  {adv.role || "—"}
                                </td>
                                <td className="py-4 px-5 font-['Poppins',sans-serif] text-[13px]">
                                  {isDefault ? (
                                    <span className="text-[#137333] font-medium flex items-center gap-1.5">
                                      <UserCheck className="w-4 h-4 text-[#137333]" />
                                      Default in Add Household
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleMakeDefaultAdvisor(adv.id)}
                                      className="text-[#07315B] hover:text-[#0E2841] hover:underline font-medium text-[13px] flex items-center gap-1 cursor-pointer"
                                    >
                                      <Star className="w-3.5 h-3.5" />
                                      Make Default
                                    </button>
                                  )}
                                </td>
                                <td className="py-4 px-5 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => handleMoveAdvisor(idx, "up")}
                                      title="Move Up"
                                      className="w-[24px] h-[24px] rounded-[6px] text-gray-400 hover:text-gray-700 hover:bg-gray-100 flex items-center justify-center shrink-0 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === advisors.length - 1}
                                      onClick={() => handleMoveAdvisor(idx, "down")}
                                      title="Move Down"
                                      className="w-[24px] h-[24px] rounded-[6px] text-gray-400 hover:text-gray-700 hover:bg-gray-100 flex items-center justify-center shrink-0 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingAdvisor(adv);
                                        setAdvisorNameInput(adv.name);
                                        setAdvisorRoleInput(adv.role || "");
                                        setShowAddAdvisorModal(true);
                                      }}
                                      title="Edit Adviser"
                                      className={EDIT_ICON_BTN_CLASS}
                                    >
                                      <EditIcon />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={advisors.length <= 1}
                                      onClick={() => handleDeleteAdvisor(adv.id)}
                                      title="Delete Adviser"
                                      className={`${DELETE_ICON_BTN_CLASS} disabled:opacity-30 disabled:pointer-events-none`}
                                    >
                                      <DeleteIcon />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}

              {/* ========================================================================= */}
              {/* TAB 6: DROPDOWN SELECTIONS (Figma 1405:12834 & 1405:13387)                */}
              {/* ========================================================================= */}
              {activeTab === "dropdowns" && (() => {
                const getDropdownList = (key: keyof DropdownOptionsSettings): string[] => {
                  const current = dropdownSettings[key];
                  if (Array.isArray(current) && current.length > 0) return current;
                  return (DEFAULT_DROPDOWN_SETTINGS[key] as string[] | undefined) || [];
                };

                const updateDropdownList = async (
                  key: keyof DropdownOptionsSettings,
                  nextList: string[]
                ) => {
                  const nextDropdowns: DropdownOptionsSettings = {
                    ...dropdownSettings,
                    [key]: nextList,
                  };
                  await persistSettings(benchmarks, picfoMetrics, advisors, nextDropdowns);
                };

                const handleAddDropdownOption = async (
                  key: keyof DropdownOptionsSettings
                ) => {
                  const raw = newDropdownValue.trim();
                  if (!raw) return;
                  const formatted = key === "states" ? raw.toUpperCase() : raw;
                  const currentList = getDropdownList(key);
                  if (
                    currentList.some(
                      (item) => item.toLowerCase() === formatted.toLowerCase()
                    )
                  ) {
                    setAddingDropdownKey(null);
                    setNewDropdownValue("");
                    return;
                  }
                  await updateDropdownList(key, [...currentList, formatted]);
                  setAddingDropdownKey(null);
                  setNewDropdownValue("");
                };

                const handleSaveDropdownEdit = async () => {
                  if (!editingDropdownItem) return;
                  const { key, index, value } = editingDropdownItem;
                  const trimmed = value.trim();
                  if (!trimmed) {
                    setEditingDropdownItem(null);
                    return;
                  }
                  const formatted = key === "states" ? trimmed.toUpperCase() : trimmed;
                  const currentList = getDropdownList(key);
                  const nextList = currentList.map((item, idx) =>
                    idx === index ? formatted : item
                  );
                  await updateDropdownList(key, nextList);
                  setEditingDropdownItem(null);
                };

                const handleDeleteDropdownOption = async (
                  key: keyof DropdownOptionsSettings,
                  index: number
                ) => {
                  const currentList = getDropdownList(key);
                  if (currentList.length <= 1) return;
                  const nextList = currentList.filter((_, idx) => idx !== index);
                  await updateDropdownList(key, nextList);
                };

                const renderCategoryCard = (
                  title: string,
                  badgeNumber: number,
                  fieldKey: keyof DropdownOptionsSettings,
                  variant: "property" | "loan",
                  placeholder: string
                ) => {
                  const items = getDropdownList(fieldKey);
                  const isAdding = addingDropdownKey === fieldKey;
                  const isProperty = variant === "property";

                  return (
                    <div
                      key={fieldKey}
                      className={`rounded-[13px] shadow-[0px_4px_15.8px_0px_rgba(0,0,0,0.05)] p-[16px] flex flex-col justify-between min-h-[256px] ${isProperty
                          ? "bg-[#fefeff] border border-[#69a8e8]/[0.17]"
                          : "bg-white border border-[#ffd1aa]/[0.25]"
                        }`}
                    >
                      <div>
                        {/* Card Header & Number Badge */}
                        <div className="flex items-center justify-between gap-2 pt-[6px]">
                          <h4 className="font-['Poppins',sans-serif] font-bold text-[#0f172a] text-[17px] leading-[22px] tracking-normal">
                            {title}
                          </h4>
                          <span className="w-[22px] h-[22px] rounded-[4px] bg-[#f1f7ff] border border-[#bfd5ff] flex items-center justify-center font-['Poppins',sans-serif] font-semibold text-[#07315b] text-[11px] shrink-0">
                            {badgeNumber}
                          </span>
                        </div>

                        {/* Top Divider */}
                        <div
                          className={`w-full h-px mt-[14px] mb-[14px] ${isProperty ? "bg-[#dce9fb]" : "bg-[#e9edf4]"
                            }`}
                        />

                        {/* Option Pills */}
                        <div className="space-y-[10px] max-h-[220px] overflow-y-auto pr-0.5">
                          {items.map((opt, idx) => {
                            const isEditing =
                              editingDropdownItem?.key === fieldKey &&
                              editingDropdownItem?.index === idx;
                            return (
                              <div
                                key={`${fieldKey}-${opt}-${idx}`}
                                className="bg-[#f9f9f9] border-[1.194px] border-[#dedede] rounded-[12px] min-h-[42px] px-[12px] py-[6px] flex items-center justify-between gap-2"
                              >
                                {isEditing ? (
                                  <input
                                    type="text"
                                    autoFocus
                                    value={editingDropdownItem.value}
                                    onChange={(e) =>
                                      setEditingDropdownItem({
                                        ...editingDropdownItem,
                                        value: e.target.value,
                                      })
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        handleSaveDropdownEdit();
                                      } else if (e.key === "Escape") {
                                        setEditingDropdownItem(null);
                                      }
                                    }}
                                    onBlur={handleSaveDropdownEdit}
                                    className="flex-1 min-w-0 bg-white border border-[#07315b] rounded-[6px] px-2 py-0.5 font-['Poppins',sans-serif] text-[13.5px] text-[#112341] focus:outline-none"
                                  />
                                ) : (
                                  <span className="font-['Poppins',sans-serif] font-normal text-[#112341] text-[14px] leading-[18px] tracking-normal truncate">
                                    {opt}
                                  </span>
                                )}

                                <div className="flex items-center gap-[5px] shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isEditing) {
                                        handleSaveDropdownEdit();
                                      } else {
                                        setEditingDropdownItem({
                                          key: fieldKey,
                                          index: idx,
                                          value: opt,
                                        });
                                      }
                                    }}
                                    title={`Edit ${opt}`}
                                    className={EDIT_ICON_BTN_CLASS}
                                  >
                                    <EditIcon />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={items.length <= 1}
                                    onClick={() =>
                                      handleDeleteDropdownOption(fieldKey, idx)
                                    }
                                    title={`Delete ${opt}`}
                                    className={`${DELETE_ICON_BTN_CLASS} disabled:opacity-35 disabled:pointer-events-none`}
                                  >
                                    <DeleteIcon />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Bottom Divider & Add + Button */}
                      <div>
                        <div
                          className={`w-full h-px mt-[16px] mb-[14px] ${isProperty ? "bg-[#dce9fb]" : "bg-[#e9edf4]"
                            }`}
                        />

                        {isAdding ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleAddDropdownOption(fieldKey);
                            }}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={newDropdownValue}
                              onChange={(e) => setNewDropdownValue(e.target.value)}
                              placeholder={placeholder}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") {
                                  setAddingDropdownKey(null);
                                  setNewDropdownValue("");
                                }
                              }}
                              className="flex-1 min-w-0 h-[33px] px-2.5 bg-white border border-[#07315b] rounded-[8px] font-['Poppins',sans-serif] text-[13px] text-[#112341] focus:outline-none"
                            />
                            <button
                              type="submit"
                              className={`h-[33px] px-3 rounded-[8px] text-white font-['Poppins',sans-serif] font-semibold text-[12px] cursor-pointer shrink-0 transition-colors ${isProperty
                                  ? "bg-[#07315b] hover:bg-[#0e2841]"
                                  : "bg-[#d79730] hover:bg-[#be8222]"
                                }`}
                            >
                              Save
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setAddingDropdownKey(fieldKey);
                              setNewDropdownValue("");
                            }}
                            className={`w-full h-[33px] rounded-[9px] border border-dashed flex items-center justify-center gap-[6px] font-['Poppins',sans-serif] font-semibold text-[14px] transition-colors cursor-pointer ${isProperty
                                ? "bg-[#eff7ff] hover:bg-[#e1f0ff] border-[#c3dffa] text-[#07315b]"
                                : "bg-[#fff8ef] hover:bg-[#ffefd9] border-[#ffd1aa] text-[#d79730]"
                              }`}
                          >
                            <span>Add</span>
                            <img
                              src={
                                isProperty
                                  ? "/images/settings/add-plus-navy.svg"
                                  : "/images/settings/add-plus-amber.svg"
                              }
                              alt="+"
                              width={16}
                              height={16}
                              className="w-[16px] h-[16px]"
                            />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                };

                return (
                  <div className="space-y-[26px] w-full">
                    {/* Header with 44x44 Navy Checklist Badge Icon */}
                    <div className="flex items-start gap-[14px]">
                      <div className="w-[44px] h-[44px] rounded-[13px] bg-[#07315b] flex items-center justify-center shrink-0 mt-[1px]">
                        <img
                          src="/images/settings/list-icon.svg"
                          alt="Dropdown Selections"
                          width={23}
                          height={23}
                          className="w-[23px] h-[23px]"
                        />
                      </div>
                      <div>
                        <h2 className="font-['Poppins',sans-serif] font-bold text-[22px] leading-[30px] tracking-normal text-[#07315b]">
                          Dropdown Selections
                        </h2>
                        <p className="font-['Poppins',sans-serif] font-normal text-[14px] leading-[17px] tracking-normal text-[#526984] mt-[4px]">
                          Central governance for Property and Loan dropdown options.
                          Any option added or updated here immediately updates the
                          corresponding forms across the application.
                        </p>
                      </div>
                    </div>

                    {/* Section 1: 1. Property (Figma 1405:12990) */}
                    <div className="bg-white rounded-[10px] py-[18px] w-full">
                      <div className="bg-[#fafdff] border border-[#bdd5ff] rounded-[18px] overflow-hidden w-full">
                      <div className="bg-[#07315b] min-h-[80px] px-[27px] py-[16px] flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-[14px]">
                          <div className="w-[40px] h-[40px] rounded-[13px] bg-[#fafdff] flex items-center justify-center shrink-0">
                            <img
                              src="/images/settings/property-section-icon.svg"
                              alt=""
                              width={22}
                              height={22}
                              className="w-[22px] h-[22px]"
                            />
                          </div>
                          <div>
                            <h3 className="font-[family-name:var(--font-source-sans-pro)] font-bold text-[21px] leading-[27px] tracking-normal text-white">
                              1. Property
                            </h3>
                            <p className="font-['Poppins',sans-serif] font-normal text-[14px] leading-[18px] tracking-normal text-white">
                              Dropdown options available across Property Data and
                              Property Setup forms in all households.
                            </p>
                          </div>
                        </div>

                        <div className="bg-[#1b5188] border border-white/[0.08] rounded-[9px] h-[29px] px-[15px] inline-flex items-center justify-center shrink-0">
                          <span className="font-['Poppins',sans-serif] font-medium text-[12px] leading-[17px] tracking-normal text-white whitespace-nowrap">
                            2 Dropdown Categories
                          </span>
                        </div>
                      </div>

                      <div className="p-[24px] sm:px-[36px] sm:py-[28px] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[32px] items-start">
                        {renderCategoryCard(
                          "Property Purpose",
                          1,
                          "propertyPurposes",
                          "property",
                          "e.g. Owner Occupied"
                        )}
                        {renderCategoryCard(
                          "Property Type",
                          2,
                          "propertyTypes",
                          "property",
                          "e.g. Villa"
                        )}
                      </div>
                    </div>
                    </div>

                    {/* Section 2: 2. Loan (Figma 1405:13388) */}
                    <div className="bg-[#fffdf9] border border-[#ffd1aa]/60 rounded-[18px] overflow-hidden w-full">
                      <div className="bg-[#d79730] min-h-[80px] px-[27px] py-[16px] flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-[14px]">
                          <div className="w-[40px] h-[40px] rounded-[13px] bg-[#fafdff] flex items-center justify-center shrink-0">
                            <img
                              src="/images/settings/loan-section-icon.svg"
                              alt=""
                              width={22}
                              height={22}
                              className="w-[22px] h-[22px]"
                            />
                          </div>
                          <div>
                            <h3 className="font-[family-name:var(--font-source-sans-pro)] font-bold text-[21px] leading-[27px] tracking-normal text-white">
                              2. Loan
                            </h3>
                            <p className="font-['Poppins',sans-serif] font-normal text-[14px] leading-[18px] tracking-normal text-white">
                              Dropdown options available across Property Data and
                              Property Setup forms in all households.
                            </p>
                          </div>
                        </div>

                        <div className="bg-[#f0aa39] border border-white/[0.27] rounded-[9px] h-[29px] px-[15px] inline-flex items-center justify-center shrink-0">
                          <span className="font-['Poppins',sans-serif] font-medium text-[12px] leading-[17px] tracking-normal text-white whitespace-nowrap">
                            6 Dropdown Categories
                          </span>
                        </div>
                      </div>

                      <div className="p-[24px] sm:px-[36px] sm:py-[28px] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[32px] items-start">
                        {renderCategoryCard(
                          "Lender",
                          1,
                          "lenders",
                          "loan",
                          "e.g. ANZ Bank"
                        )}
                        {renderCategoryCard(
                          "Rate Type",
                          2,
                          "rateTypes",
                          "loan",
                          "e.g. Fixed"
                        )}
                        {renderCategoryCard(
                          "Loan Purpose",
                          3,
                          "loanPurposes",
                          "loan",
                          "e.g. Investment"
                        )}
                        {renderCategoryCard(
                          "Repayment Type",
                          4,
                          "repaymentTypes",
                          "loan",
                          "e.g. Principal & Interest"
                        )}
                        {renderCategoryCard(
                          "Entity Type",
                          5,
                          "entityTypes",
                          "loan",
                          "e.g. Company"
                        )}
                        {renderCategoryCard(
                          "State",
                          6,
                          "states",
                          "loan",
                          "e.g. NSW"
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* ========================================================================= */}
              {/* TAB 5: COMPLIANCE & MARKET CONTENT                                        */}
              {/* ========================================================================= */}
              {activeTab === "compliance" && (
                <div className="w-full space-y-[20px]">
                  <div className="py-[10px] w-full">
                    <div className="max-w-[750px]">
                      <h2 className="font-['Poppins',sans-serif] font-semibold text-[#07315b] text-[18px] leading-[33px] tracking-[-0.64px]">
                        System Settings – Compliance &amp; Market Content
                      </h2>
                      <p className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[16px] leading-[1.35] tracking-normal">
                        Configure Super Forecasts visibility and manage the master
                        compliance disclaimer and client acknowledgment framework.
                      </p>
                    </div>
                  </div>

                  {/* Super Forecasts Standalone Banner Card */}
                  <div className="bg-[#F0F6FC] rounded-[12px] px-[22px] py-[18px] border border-[#DCE8F5] flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-[46px] h-[46px] rounded-[12px] bg-white shadow-[0_2px_8px_rgba(7,49,91,0.06)] border border-[#E6EFF8] flex items-center justify-center shrink-0">
                        <img
                          src="/images/settings/icon-super-forecasts.svg"
                          alt="Super Forecasts"
                          className="w-[22px] h-[25px] object-contain"
                        />
                      </div>
                      <div className="min-w-0 space-y-2">
                        <h3 className="sf-banner-title text-[#071d3d]">
                          Super Forecasts
                        </h3>
                        <p className="sf-banner-subtitle text-[#071d3d]">
                          Control whether Super Forecasts are included in financial projections and reports.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3.5 shrink-0">
                      <span className="font-['Poppins',sans-serif] font-semibold text-[#07315b] text-[16px] leading-none tracking-normal">
                        Enable Super Forecasts
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={complianceSettings.superForecastsEnabled !== false}
                        onClick={async () => {
                          const nextEnabled =
                            complianceSettings.superForecastsEnabled === false;
                          const updatedCompliance: ComplianceSettings = {
                            ...complianceSettings,
                            superForecastsEnabled: nextEnabled,
                          };
                          await persistSettings(
                            benchmarks,
                            picfoMetrics,
                            advisors,
                            dropdownSettings,
                            assumptionsInput,
                            updatedCompliance
                          );
                          setComplianceSaveMsg(
                            `Super Forecasts turned ${nextEnabled ? "On" : "Off"}!`
                          );
                          setTimeout(() => setComplianceSaveMsg(""), 3000);
                        }}
                        className={`relative inline-flex items-center w-[59px] h-[31px] rounded-full transition-colors cursor-pointer shrink-0 p-[3px] ${
                          complianceSettings.superForecastsEnabled !== false
                            ? "bg-[#22A55F]"
                            : "bg-[#CBD5E1]"
                        }`}
                      >
                        <span
                          className={`w-[25px] h-[25px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
                            complianceSettings.superForecastsEnabled !== false
                              ? "translate-x-[28px]"
                              : "translate-x-0"
                          }`}
                        />
                      </button>
                      <span
                        className={`inline-flex items-center justify-center w-[49px] h-[31px] rounded-[8px] font-['Poppins',sans-serif] font-bold text-[13.5px] leading-none tracking-normal select-none transition-colors ${
                          complianceSettings.superForecastsEnabled !== false
                            ? "bg-[#CBEDDF] text-[#007740]"
                            : "bg-[#E2E8F0] text-[#475569]"
                        }`}
                      >
                        {complianceSettings.superForecastsEnabled !== false
                          ? "On"
                          : "Off"}
                      </span>
                    </div>
                  </div>

                  {/* Master Compliance Framework & Versioning Card */}
                  <div className="bg-white rounded-[12px] px-[28px] py-[28px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] border border-[#F4F5F7] w-full space-y-[20px]">
                  {/* Top Header Row */}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-['Poppins',sans-serif] font-bold text-[#07315b] text-[18px] leading-[1.9] tracking-normal">
                        Master Compliance Framework &amp; Versioning
                      </h2>
                      <p className="font-['Poppins',sans-serif] font-medium text-[#07315b] text-[12px] leading-[1.9] tracking-normal">
                        Governs the mandatory disclaimer and client acknowledgment
                        declaration presented across all Executive Reports.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={async () => {
                        const parts = complianceVersion.split(".");
                        const nextVersion =
                          parts.length === 2 && !Number.isNaN(Number(parts[1]))
                            ? `${parts[0]}.${Number(parts[1]) + 1}`
                            : complianceVersion;
                        const updatedCompliance: ComplianceSettings = {
                          ...complianceSettings,
                          version: nextVersion,
                        };
                        setIsEditingCompliance(false);
                        await persistSettings(
                          benchmarks,
                          picfoMetrics,
                          advisors,
                          dropdownSettings,
                          assumptionsInput,
                          updatedCompliance
                        );
                        setComplianceSaveMsg(
                          "Compliance version updated successfully!"
                        );
                        setTimeout(() => setComplianceSaveMsg(""), 3000);
                      }}
                      className="bg-[#07315b] hover:bg-[#0e2841] text-white font-['Poppins',sans-serif] font-medium text-[12px] leading-none tracking-normal text-center w-[212px] h-[38px] rounded-[7px] py-[6px] px-[16px] flex items-center justify-center gap-[10px] shrink-0 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      Update Compliance Version
                    </button>
                  </div>

                  {complianceSaveMsg && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-[8px] text-[13px] font-medium">
                      {complianceSaveMsg}
                    </div>
                  )}

                  {/* Compliance Content Card */}
                  <div className="bg-[#f0f4f8] rounded-[10px] px-[18px] pt-[18px] pb-[20px] space-y-[14px]">
                    {/* Version Number */}
                    <p className="font-['Poppins',sans-serif] font-bold text-[#0e2841] text-[14px] leading-none tracking-normal">
                      {complianceVersion}
                    </p>

                    {/* Protocol Title & Edit Pencil */}
                    <div className="flex items-center justify-between gap-4">
                      {isEditingCompliance ? (
                        <input
                          type="text"
                          value={complianceTitle}
                          onChange={(e) => setComplianceTitle(e.target.value)}
                          className="flex-1 bg-white border border-[#dedede] rounded-[8px] px-3 py-1.5 font-['Poppins',sans-serif] font-medium text-[#07315b] text-[18px] tracking-[-0.4px] focus:outline-none focus:border-[#07315b]"
                        />
                      ) : (
                        <h3 className="font-['Poppins',sans-serif] font-medium text-[#07315b] text-[18px] leading-snug tracking-[-0.4px]">
                          {complianceTitle}
                        </h3>
                      )}

                      <button
                        type="button"
                        onClick={async () => {
                          if (isEditingCompliance) {
                            setIsEditingCompliance(false);
                            await persistSettings(
                              benchmarks,
                              picfoMetrics,
                              advisors,
                              dropdownSettings,
                              assumptionsInput,
                              complianceSettings
                            );
                            setComplianceSaveMsg("Compliance content saved!");
                            setTimeout(() => setComplianceSaveMsg(""), 3000);
                          } else {
                            setIsEditingCompliance(true);
                          }
                        }}
                        title={
                          isEditingCompliance
                            ? "Save & Done Editing"
                            : "Edit Compliance Content"
                        }
                        className="w-[24px] h-[24px] rounded-[6px] bg-white hover:bg-[#F8FAFC] flex items-center justify-center shrink-0 cursor-pointer transition-colors shadow-[0_1px_2px_rgba(11,37,71,0.08)]"
                      >
                        <img
                          src="/images/settings/icon-edit-compliance.svg"
                          alt="Edit Compliance Content"
                          className="w-[19px] h-[19px] object-contain"
                        />
                      </button>
                    </div>

                    {/* Liability Disclaimer Paragraph */}
                    {isEditingCompliance ? (
                      <textarea
                        rows={3}
                        value={complianceDisclaimer}
                        onChange={(e) => setComplianceDisclaimer(e.target.value)}
                        className="w-full bg-white border border-[#dedede] rounded-[8px] p-3 font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.6] focus:outline-none focus:border-[#07315b]"
                      />
                    ) : (
                      <p className="font-['Poppins',sans-serif] font-medium text-[#8b8585] text-[14px] leading-[1.5] tracking-normal">
                        {complianceDisclaimer}
                      </p>
                    )}

                    {/* Dark Navy Important Notice Container */}
                    <div className="bg-[#07315b] rounded-[12px] px-[18px] py-[18px]">
                      {isEditingCompliance ? (
                        <textarea
                          rows={5}
                          value={complianceNotice}
                          onChange={(e) => setComplianceNotice(e.target.value)}
                          className="w-full bg-[#0a3c6e] border border-white/25 rounded-[8px] p-3 font-['Poppins',sans-serif] font-medium text-white text-[14px] leading-[1.6] focus:outline-none focus:border-white"
                        />
                      ) : (
                        <p className="font-['Poppins',sans-serif] font-medium text-[#bcbcbc] text-[14px] leading-[1.55] tracking-normal">
                          {complianceNotice}
                        </p>
                      )}
                    </div>

                    {/* Subtle Short Divider */}
                    <div className="w-full max-w-[374px] h-px bg-[#bcbcbc]/[0.28]" />

                    {/* Bottom Bold Gray Footer Line */}
                    {isEditingCompliance ? (
                      <input
                        type="text"
                        value={complianceFooterNote}
                        onChange={(e) => setComplianceFooterNote(e.target.value)}
                        className="w-full bg-white border border-[#dedede] rounded-[8px] px-3 py-1.5 font-['Poppins',sans-serif] font-bold text-[#1a1c1e] text-[14px] focus:outline-none focus:border-[#07315b]"
                      />
                    ) : (
                      <p className="font-['Poppins',sans-serif] font-bold text-[#8b8585] text-[14px] leading-none tracking-normal">
                        {complianceFooterNote}
                      </p>
                    )}
                  </div>
                  </div>
                </div>
              )}

              {/* ========================================================================= */}
              {/* TAB 6: FUTURE OUTLOOK SETTINGS (Figma 1407:14507, 1407:14516, 1407:14936) */}
              {/* ========================================================================= */}
              {activeTab === "assumptions" && (
                <form
                  onSubmit={handleSaveFutureOutlookAssumptions}
                  className="space-y-[30px] w-full"
                >
                  {/* Header with 44x44 Navy Checklist Badge Icon */}
                  <div className="flex items-start gap-[14px]">
                    <div className="w-[44px] h-[44px] rounded-[13px] bg-[#07315b] flex items-center justify-center shrink-0 mt-[1px]">
                      <img
                        src="/images/settings/list-icon.svg"
                        alt="Future Outlook Settings"
                        width={23}
                        height={23}
                        className="w-[23px] h-[23px]"
                      />
                    </div>
                    <div>
                      <h2 className="font-['Poppins',sans-serif] font-bold text-[22px] leading-[30px] tracking-normal text-[#07315b]">
                        Future Outlook Settings
                      </h2>
                      <p className="font-['Poppins',sans-serif] font-normal text-[14px] leading-[17px] tracking-normal text-[#526984] mt-[4px]">
                        Centrally configure Interactive Future Outlook slider bounds,
                        taxation/CGT assumptions, and Superannuation projection
                        visibility.
                      </p>
                    </div>
                  </div>

                  {assumptionsSaveMsg && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-[8px] text-[13px] font-medium">
                      {assumptionsSaveMsg}
                    </div>
                  )}

                  {/* Section 1: Slider Ranges (Assumptions) (Figma 1407:14516) */}
                  <div className="bg-white rounded-[10px] py-[18px] w-full">
                    <div className="py-[10px] mb-[8px]">
                      <h3 className="font-['Poppins',sans-serif] font-bold text-[#0e2841] text-[18px] leading-[1.9] tracking-[-0.02em]">
                        Slider Ranges (Assumptions)
                      </h3>
                      <p className="font-['Poppins',sans-serif] font-medium text-[#0e2841] text-[12px] leading-[1.9] tracking-[-0.02em]">
                        Define minimum (Low) and maximum (High) bounds applied to
                        Interactive Future Outlook modelling sliders
                      </p>
                    </div>

                    <div className="px-[10px] overflow-x-auto w-full">
                      <div className="min-w-[640px] w-full">
                        {/* Table Header */}
                        <div className="grid grid-cols-[1.15fr_1fr_140px] items-center">
                          <ColumnHeader label="ASSUMPTION" />
                          <ColumnHeader label="Low" />
                          <ColumnHeader label="High" />
                        </div>

                        {/* Slider Range Rows */}
                        {sliderRanges.map((row) => (
                          <div
                            key={row.id}
                            className="grid grid-cols-[1.15fr_1fr_140px] items-center h-[60px]"
                          >
                            <div className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.4] tracking-[-0.28px] pr-4">
                              {row.label}
                            </div>
                            <div>
                              <input
                                type="text"
                                value={row.low}
                                onChange={(e) =>
                                  setSliderRanges((prev) =>
                                    prev.map((item) =>
                                      item.id === row.id
                                        ? { ...item, low: e.target.value }
                                        : item
                                    )
                                  )
                                }
                                className="h-[40px] w-[136px] bg-[#f8f9fa] border border-[#e0e3e7] rounded-[8px] px-[12px] font-['Poppins',sans-serif] font-medium text-[12px] leading-none tracking-normal !text-[#bcbcbc] focus:!text-[#1a1c1e] focus:bg-white focus:border-[#07315b] focus:outline-none transition-colors"
                              />
                            </div>
                            <div>
                              <input
                                type="text"
                                value={row.high}
                                onChange={(e) =>
                                  setSliderRanges((prev) =>
                                    prev.map((item) =>
                                      item.id === row.id
                                        ? { ...item, high: e.target.value }
                                        : item
                                    )
                                  )
                                }
                                className="h-[40px] w-[136px] bg-[#f8f9fa] border border-[#e0e3e7] rounded-[8px] px-[12px] font-['Poppins',sans-serif] font-medium text-[12px] leading-none tracking-normal !text-[#bcbcbc] focus:!text-[#1a1c1e] focus:bg-white focus:border-[#07315b] focus:outline-none transition-colors"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Other Assumptions */}
                  <div className="bg-white rounded-[10px] py-[18px] w-full">
                    <div className="py-[10px] mb-[8px] flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h3 className="font-['Poppins',sans-serif] font-bold text-[#0e2841] text-[18px] leading-[1.9] tracking-[-0.02em]">
                          Other Assumptions
                        </h3>
                        <p className="font-['Poppins',sans-serif] font-medium text-[#0e2841] text-[12px] leading-[1.9] tracking-[-0.02em]">
                          Central asset return, taxation, and CGT discount parameters
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setOtherAssumptions((prev) => [
                            ...prev,
                            {
                              id: `oa-${Date.now()}`,
                              label: "New Assumption",
                              value: "0%",
                            },
                          ])
                        }
                        className="bg-[#07315b] hover:bg-[#0e2841] text-white font-['Poppins',sans-serif] font-semibold text-[14px] w-[202px] h-[38px] pt-[6px] pr-[13px] pb-[6px] pl-[29px] gap-[10px] rounded-[7px] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        +Add Assumption
                      </button>
                    </div>

                    <div className="px-[10px] overflow-x-auto w-full">
                      <div className="min-w-[640px] w-full">
                        {/* Table Header */}
                        <div className="grid grid-cols-[1.15fr_1fr_140px] items-center">
                          <ColumnHeader label="ASSUMPTION" />
                          <ColumnHeader label="Value" />
                          <div className="h-[60px]" />
                        </div>

                        {/* Other Assumption Rows */}
                        {otherAssumptions.map((row) => (
                          <div
                            key={row.id}
                            className="grid grid-cols-[1.15fr_1fr_140px] items-center h-[60px]"
                          >
                            <div className="pr-4">
                              <input
                                type="text"
                                value={row.label}
                                onChange={(e) =>
                                  setOtherAssumptions((prev) =>
                                    prev.map((item) =>
                                      item.id === row.id
                                        ? { ...item, label: e.target.value }
                                        : item
                                    )
                                  )
                                }
                                className="w-full max-w-[320px] bg-transparent border border-transparent hover:border-[#ebebeb] focus:border-[#dedede] focus:bg-[#f9f9f9] rounded-[6px] px-1.5 py-1 -ml-1.5 font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] leading-[1.4] tracking-[-0.28px] focus:outline-none transition-colors"
                              />
                            </div>
                            <div>
                              <input
                                type="text"
                                value={row.value}
                                onChange={(e) =>
                                  setOtherAssumptions((prev) =>
                                    prev.map((item) =>
                                      item.id === row.id
                                        ? { ...item, value: e.target.value }
                                        : item
                                    )
                                  )
                                }
                                className="h-[40px] w-[136px] bg-[#f8f9fa] border border-[#e0e3e7] rounded-[8px] px-[12px] font-['Poppins',sans-serif] font-medium text-[12px] leading-none tracking-normal !text-[#bcbcbc] focus:!text-[#1a1c1e] focus:bg-white focus:border-[#07315b] focus:outline-none transition-colors"
                              />
                            </div>
                            <div className="flex items-center justify-start pl-[4px]">
                              <button
                                type="button"
                                onClick={() =>
                                  setOtherAssumptions((prev) =>
                                    prev.filter((item) => item.id !== row.id)
                                  )
                                }
                                title="Delete Assumption"
                                className={DELETE_ICON_BTN_CLASS}
                              >
                                <DeleteIcon />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Footer Buttons (Back & Save Changes) */}
                  <div className="flex items-center justify-between pt-[16px]">
                    <button
                      type="button"
                      onClick={() => setActiveTab("metrics")}
                      className="bg-[#0e2841] hover:bg-[#163859] text-white font-['Poppins',sans-serif] font-medium text-[14px] h-[40px] min-w-[92px] px-[24px] rounded-[8px] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="bg-[#0e2841] hover:bg-[#163859] text-white font-['Poppins',sans-serif] font-medium text-[14px] h-[40px] min-w-[177px] px-[24px] rounded-[8px] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      Save Changes
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </main>
      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: ADD BENCHMARK ASSOCIATION (Figma 940:8818)                       */}
      {/* ========================================================================= */}
      {showAddBenchmarkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xs">
          <div className="relative w-full max-w-[588px] sm:w-[588px] bg-white rounded-[20px] shadow-2xl px-[22.5px] pt-[36px] pb-[40px]">
            <CircleCrossCloseButton
              onClick={() => setShowAddBenchmarkModal(false)}
            />

            <h2 className="font-['Poppins',sans-serif] font-bold text-[#0e2841] text-[20px] text-center mb-[34px]">
              Add Benchmark Association
            </h2>

            <form
              onSubmit={handleSaveBenchmarkAssociation}
              className="space-y-[26px]"
            >
              {/* Benchmark Measure Name */}
              <div>
                <label className="block font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] mb-[10px]">
                  Benchmark Measure Name
                </label>
                <input
                  type="text"
                  required
                  value={bmMeasureName}
                  onChange={(e) => setBmMeasureName(e.target.value)}
                  placeholder="e.g. S&P/ASX 200 AREIT Index"
                  className="w-full h-[48px] px-[14px] rounded-[10px] font-['Poppins',sans-serif] text-[14px] focus:outline-none"
                />
              </div>

              {/* Definition & Strategic Purpose */}
              <div>
                <label className="block font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] mb-[10px]">
                  Definition &amp; Strategic Purpose{" "}
                  <span className="text-[#BCBCBC] ml-1">*</span>
                </label>
                <input
                  type="text"
                  value={bmDefinition}
                  onChange={(e) => setBmDefinition(e.target.value)}
                  placeholder="Benchmark calculation scope and charting purpose"
                  className="w-full h-[48px] px-[14px] rounded-[10px] font-['Poppins',sans-serif] text-[14px] focus:outline-none"
                />
              </div>

              {/* Category */}
              <div>
                <label className="block font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] mb-[10px]">
                  Category <span className="text-[#BCBCBC] ml-1">*</span>
                </label>
                <div className="relative">
                  <select
                    value={bmCategory}
                    onChange={(e) => setBmCategory(e.target.value)}
                    className="w-full h-[48px] px-[14px] pr-[38px] rounded-[10px] font-['Poppins',sans-serif] text-[14px] focus:outline-none appearance-none cursor-pointer"
                  >
                    <option value="Property Yield">Property Yield</option>
                    <option value="Equities">Equities</option>
                    <option value="Capital Growth">Capital Growth</option>
                    <option value="Interest Rates">Interest Rates</option>
                  </select>
                </div>
              </div>

              {/* Associate with PICFO Metrics (Select Multiple) */}
              <div className="relative">
                <label className="block font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] mb-[10px]">
                  Associate with PICFO Metrics (Select Multiple){" "}
                  <span className="text-[#BCBCBC] ml-1">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setBmMultiDropdownOpen(!bmMultiDropdownOpen)}
                  className={`input-global w-full min-h-[48px] px-[14px] pr-[38px] rounded-[10px] font-['Poppins',sans-serif] text-[14px] flex items-center justify-between text-left relative cursor-pointer ${bmSelectedMetrics.length > 0 ? "!text-black" : "!text-[#BCBCBC]"
                    }`}
                >
                  <span className="truncate">
                    {bmSelectedMetrics.length > 0
                      ? bmSelectedMetrics.join(", ")
                      : "Gross yield"}
                  </span>
                  <img
                    src="/images/ui/dropdown-chevron.png"
                    alt=""
                    aria-hidden="true"
                    className="w-[16px] h-[16px] object-contain absolute right-[12px] top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                </button>

                {bmMultiDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white border border-[#DEDEDE] rounded-[10px] shadow-xl py-1.5 max-h-[180px] overflow-y-auto">
                    {allMetricOptions.map((opt) => {
                      const isSelected = bmSelectedMetrics.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setBmSelectedMetrics((prev) =>
                              prev.includes(opt)
                                ? prev.filter((item) => item !== opt)
                                : [...prev, opt]
                            );
                          }}
                          className="w-full px-3.5 py-2 text-left text-[13px] font-['Poppins',sans-serif] text-[#1a1c1e] hover:bg-[#F8FAFC] flex items-center justify-between cursor-pointer"
                        >
                          <span>{opt}</span>
                          <span
                            className={`w-[16px] h-[16px] rounded-[4px] border flex items-center justify-center ${isSelected
                                ? "bg-[#0e2841] border-[#0e2841] text-white"
                                : "border-[#CBD5E1] bg-white"
                              }`}
                          >
                            {isSelected && (
                              <Check className="w-3 h-3 stroke-[2.5]" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-[10px] flex justify-center">
                <button
                  type="submit"
                  className="w-[335px] max-w-full h-[50px] bg-[#0e2841] hover:bg-[#163859] text-white font-['Poppins',sans-serif] font-semibold text-[13.5px] rounded-[8px] flex items-center justify-center transition-colors cursor-pointer"
                >
                  Save Association
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: ANNUAL HISTORICAL VALUES (Unified Single Modal with FY Label)    */}
      {/* ========================================================================= */}
      {activeHistoryBenchmark && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xs">
          <div className="relative w-full max-w-[588px] sm:w-[588px] bg-white rounded-[20px] shadow-2xl px-[24px] pt-[36px] pb-[36px]">
            <CircleCrossCloseButton
              onClick={() => {
                setActiveHistoryBenchmarkId(null);
                setIsAddingFy(false);
                setEditingHistoryItemId(null);
              }}
            />

            <h2 className="font-['Poppins',sans-serif] font-bold text-[#0e2841] text-[20px] text-center mb-[28px]">
              {activeHistoryBenchmark.measure}
            </h2>

            <div className="flex items-center justify-between mb-[16px]">
              <span className="font-['Poppins',sans-serif] font-bold text-[#1a1c1e] text-[15px]">
                Annual Historical Values
              </span>

              {!isAddingFy && (
                <button
                  type="button"
                  onClick={() => {
                    setNewFyDate("");
                    setNewFyLabel("");
                    setNewFyValue("");
                    setIsAddingFy(true);
                  }}
                  className="bg-[#0e2841] hover:bg-[#163859] text-white font-['Poppins',sans-serif] font-medium text-[12px] px-3.5 h-[36px] rounded-[8px] flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  +Add Fy
                </button>
              )}
            </div>

            {/* Inline Add New Financial Year Row (No second screen, no default values) */}
            {isAddingFy && (
              <form
                onSubmit={handleAddNewHistoricalValue}
                className="mb-4 p-3.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-[12px] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold text-[#0E2841] uppercase tracking-wider">
                    Add Financial Year Value
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsAddingFy(false)}
                    className="text-[12px] text-[#64748B] hover:text-[#0E2841]"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Date *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="dd-mm-yyyy"
                      value={newFyDate}
                      onChange={(e) => setNewFyDate(e.target.value)}
                      className="w-full h-[36px] px-2.5 rounded-[6px] text-[13px] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      FY Label *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 2025"
                      value={newFyLabel}
                      onChange={(e) => setNewFyLabel(e.target.value)}
                      className="w-full h-[36px] px-2.5 rounded-[6px] text-[13px] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                      Value *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 21,450 or 4.8%"
                      value={newFyValue}
                      onChange={(e) => setNewFyValue(e.target.value)}
                      className="w-full h-[36px] px-2.5 rounded-[6px] text-[13px] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    className="h-[34px] px-4 bg-[#0E2841] hover:bg-[#163859] text-white font-semibold text-[12px] rounded-[6px] transition-colors cursor-pointer"
                  >
                    Save Financial Year
                  </button>
                </div>
              </form>
            )}

            {/* List of Historical Values with FY Label and Remove defaults */}
            <div className="space-y-[10px] max-h-[340px] overflow-y-auto pr-1">
              {activeHistoryBenchmark.historicalValues.length === 0 && !isAddingFy && (
                <div className="w-full py-4 bg-[#F9F9F9] border border-[#DEDEDE] rounded-[10px] px-[14px] text-center text-[13.5px] font-['Poppins',sans-serif] text-[#9EA5AD]">
                  No financial year values added yet. Click +Add Fy to add one.
                </div>
              )}

              {activeHistoryBenchmark.historicalValues.map((hv) => {
                const isEditing = editingHistoryItemId === hv.id;
                if (isEditing) {
                  return (
                    <div
                      key={hv.id}
                      className="w-full p-3 bg-white border-2 border-[#0E2841] rounded-[10px] space-y-2 shadow-xs"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-[#64748B] mb-0.5">
                            DATE
                          </label>
                          <input
                            type="text"
                            value={editingHistoryDate}
                            onChange={(e) => setEditingHistoryDate(e.target.value)}
                            className="w-full h-[32px] px-2 rounded-[5px] text-[12.5px] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#64748B] mb-0.5">
                            FY LABEL
                          </label>
                          <input
                            type="text"
                            value={editingHistoryFy}
                            onChange={(e) => setEditingHistoryFy(e.target.value)}
                            className="w-full h-[32px] px-2 rounded-[5px] text-[12.5px] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#64748B] mb-0.5">
                            VALUE
                          </label>
                          <input
                            type="text"
                            value={editingHistoryValue}
                            onChange={(e) => setEditingHistoryValue(e.target.value)}
                            className="w-full h-[32px] px-2 rounded-[5px] text-[12.5px] focus:outline-none"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingHistoryItemId(null)}
                          className="px-2.5 py-1 text-[11px] font-medium text-[#64748B] hover:text-[#0E2841]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveHistoricalValueEdit(hv.id)}
                          className="px-3 py-1 bg-[#0E2841] text-white text-[11px] font-semibold rounded-[5px] hover:bg-[#163859]"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={hv.id}
                    className="w-full h-[48px] bg-[#F9F9F9] border border-[#DEDEDE] rounded-[10px] px-[14px] flex items-center justify-between hover:bg-[#F3F4F6] transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {/* FY Label Badge */}
                      <span className="shrink-0 px-2 py-0.5 bg-[#0E2841] text-white text-[11px] font-bold rounded-[5px]">
                        FY{hv.fy ? String(hv.fy).replace(/^FY/i, "") : String(hv.date).match(/\d{4}$/)?.[0] || ""}
                      </span>
                      <span className="font-['Poppins',sans-serif] text-[13.5px] text-[#64748B] truncate">
                        {hv.date}
                      </span>
                      <span className="text-[#CBD5E1]">&mdash;</span>
                      <span className="font-['Poppins',sans-serif] text-[14px] font-semibold text-[#0E2841] truncate">
                        {hv.value}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingHistoryItemId(hv.id);
                          setEditingHistoryDate(hv.date);
                          setEditingHistoryFy(hv.fy || "");
                          setEditingHistoryValue(hv.value);
                        }}
                        className={EDIT_ICON_BTN_CLASS}
                        title="Edit Historical Value"
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteHistoricalValue(hv.id)}
                        className={DELETE_ICON_BTN_CLASS}
                        title="Delete Historical Value"
                      >
                        <DeleteIcon />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: ADD / EDIT PICFO METRIC (Figma 940:8892)                         */}
      {/* ========================================================================= */}
      {showAddMetricModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xs">
          <div className="relative w-full max-w-[588px] sm:w-[588px] bg-white border border-[#e9e9e9] rounded-[16px] shadow-[0px_1px_11px_-1px_rgba(11,99,96,0.13)] px-[22.5px] pt-[40px] pb-[40px]">
            <CircleCrossCloseButton
              onClick={() => {
                setEditingMetricId(null);
                setShowAddMetricModal(false);
              }}
            />

            <h2 className="font-['Poppins',sans-serif] font-bold text-[#0e2841] text-[20px] leading-normal text-center mb-[36px]">
              {editingMetricId ? "Edit PICFO Metric" : "Add PICFO Metric"}
            </h2>

            <form onSubmit={handleSavePicfoMetric} className="space-y-[28px]">
              {/* Metric Name */}
              <div>
                <label className="block font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[15px] leading-none tracking-normal mb-[10px]">
                  Metric Name
                </label>
                <input
                  type="text"
                  required
                  value={metricNameInput}
                  onChange={(e) => setMetricNameInput(e.target.value)}
                  placeholder="e.g. Debt Service Coverage Ratio"
                  className="w-full h-[48px] px-[12px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] focus:outline-none"
                />
              </div>

              {/* Definition & Strategic Purpose */}
              <div>
                <label className="block font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[15px] leading-none tracking-normal mb-[10px]">
                  Definition &amp; Strategic Purpose{" "}
                  <span className="text-[#bcbcbc] ml-1">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={metricDefInput}
                  onChange={(e) => setMetricDefInput(e.target.value)}
                  placeholder="What this metric measures and when it is evaluated"
                  className="w-full h-[48px] px-[12px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] focus:outline-none"
                />
              </div>

              {/* Calculation Formula */}
              <div>
                <label className="block font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[15px] leading-none tracking-normal mb-[10px]">
                  Calculation Formula{" "}
                  <span className="text-[#bcbcbc] ml-1">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={metricFormulaInput}
                  onChange={(e) => setMetricFormulaInput(e.target.value)}
                  placeholder="e.g. Net Property Income ÷ Annual Debt Service × 100"
                  className="w-full h-[48px] px-[12px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] focus:outline-none"
                />
              </div>

              {/* Category */}
              <div>
                <label className="block font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[15px] leading-none tracking-normal mb-[10px]">
                  Category <span className="text-[#bcbcbc] ml-1">*</span>
                </label>
                <div className="relative">
                  <select
                    value={metricCategoryInput}
                    onChange={(e) => setMetricCategoryInput(e.target.value)}
                    style={{
                      backgroundImage: 'url("/images/settings/select-chevron.svg")',
                      backgroundRepeat: "no-repeat",
                      backgroundPosition: "right 14px center",
                      backgroundSize: "14px 7px",
                    }}
                    className="w-full h-[48px] px-[12px] pr-[40px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] focus:outline-none appearance-none cursor-pointer"
                  >
                    <option value="Property Yield">Property Yield</option>
                    <option value="Equities">Equities</option>
                    <option value="Cash Return">Cash Return</option>
                    <option value="Capital Growth">Capital Growth</option>
                    <option value="Total Return">Total Return</option>
                    <option value="Debt Serviceability">
                      Debt Serviceability
                    </option>
                  </select>
                </div>
              </div>

              <div className="pt-[6px] flex justify-center">
                <button
                  type="submit"
                  className="w-[335px] max-w-full h-[54px] bg-[#0e2841] hover:bg-[#163859] text-white font-['Poppins',sans-serif] font-semibold text-[14px] rounded-[8px] flex items-center justify-center transition-colors cursor-pointer"
                >
                  Save Metric
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: ADD / EDIT ADVISER                                               */}
      {/* ========================================================================= */}
      {showAddAdvisorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xs">
          <div className="relative w-full max-w-[588px] sm:w-[588px] bg-white rounded-[20px] shadow-2xl px-[24px] pt-[32px] pb-[36px] animate-in fade-in zoom-in-95 duration-150">
            <CircleCrossCloseButton
              onClick={() => {
                setShowAddAdvisorModal(false);
                setEditingAdvisor(null);
              }}
            />

            <div className="text-center mb-6">
              <h2 className="font-['Poppins',sans-serif] font-bold text-[#0e2841] text-[20px] mb-1">
                {editingAdvisor ? "Edit Adviser" : "Add New Adviser"}
              </h2>
              <p className="font-['Poppins',sans-serif] text-[13.5px] text-[#7A8699]">
                Configure adviser profile details. The first adviser in Settings is automatically selected by default on the Add New Household screen.
              </p>
            </div>

            <form onSubmit={handleSaveAdvisor} className="space-y-4">
              <div>
                <label className="block font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] mb-2">
                  Adviser Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={advisorNameInput}
                  onChange={(e) => setAdvisorNameInput(e.target.value)}
                  placeholder="e.g. Sarah Jenkins"
                  className="w-full h-[48px] px-3.5 rounded-[10px] font-['Poppins',sans-serif] text-[14px] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[14px] mb-2">
                  Designation / Role Title
                </label>
                <input
                  type="text"
                  value={advisorRoleInput}
                  onChange={(e) => setAdvisorRoleInput(e.target.value)}
                  placeholder="e.g. Senior Property CFO, Property Strategist"
                  className="w-full h-[48px] px-3.5 rounded-[10px] font-['Poppins',sans-serif] text-[14px] focus:outline-none"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddAdvisorModal(false);
                    setEditingAdvisor(null);
                  }}
                  className="px-5 h-[44px] rounded-[8px] font-['Poppins',sans-serif] font-medium text-[13.5px] text-[#4A5568] hover:bg-[#F2F4F7] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 h-[44px] bg-[#0e2841] hover:bg-[#163859] text-white font-['Poppins',sans-serif] font-semibold text-[13.5px] rounded-[8px] transition-colors cursor-pointer"
                >
                  {editingAdvisor ? "Update Adviser" : "Add Adviser"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
