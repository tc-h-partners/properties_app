"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, X, MoreVertical } from "lucide-react";
import Sidebar from "@/components/dashboard/Sidebar";
import TopNav from "@/components/dashboard/TopNav";
import AddHouseholdModal from "@/components/household/AddHouseholdModal";
import ScreenLoader from "@/components/ui/ScreenLoader";
import {
  fetchHouseholds,
  createHouseholdApi,
  updateHouseholdApi,
  deleteHouseholdApi,
  setActiveHouseholdInfo,
} from "@/lib/api";

interface HouseholdRow {
  id: string;
  name: string;
  reviewYear: string;
  reviewStatus: "COMPLETED" | "NOT STARTED" | "IN PROGRESS";
  reviewDate: string;
  executiveReport:
  | "Acknowledged"
  | "Locked (Pending Review)"
  | "Available (Unacknowledged)";
  workflowStatus: "COMPLETED" | "IN PROGRESS" | "NOT STARTED";
  reviewsByYear?: Record<
    number,
    {
      reviewStatus: "COMPLETED" | "NOT STARTED" | "IN PROGRESS";
      reviewDate: string;
      workflowStatus: "COMPLETED" | "IN PROGRESS" | "NOT STARTED";
    }
  >;
}

type HouseholdTab = "All" | "In Progress" | "Not Started" | "Completed";

type SortableField =
  | "name"
  | "reviewYear"
  | "reviewStatus"
  | "executiveReport"
  | "workflowStatus";

const REVIEW_STATUS_ORDER: Record<HouseholdRow["reviewStatus"], number> = {
  "NOT STARTED": 0,
  "IN PROGRESS": 1,
  COMPLETED: 2,
};

const EXECUTIVE_REPORT_ORDER: Record<HouseholdRow["executiveReport"], number> = {
  "Locked (Pending Review)": 0,
  "Available (Unacknowledged)": 1,
  Acknowledged: 2,
};

const WORKFLOW_STATUS_ORDER: Record<HouseholdRow["workflowStatus"], number> = {
  "NOT STARTED": 0,
  "IN PROGRESS": 1,
  COMPLETED: 2,
};

function parseFyYear(fyStr: string | null | undefined): number | null {
  if (!fyStr || fyStr === "All FY" || fyStr === "All FYs") return null;
  const digits = String(fyStr).replace(/[^0-9]/g, "");
  const num = Number(digits);
  return digits.length >= 4 && !isNaN(num) ? num : null;
}

function mapRawStatus(
  rawTchStatus?: string
): HouseholdRow["reviewStatus"] {
  if (rawTchStatus === "COMPLETED") return "COMPLETED";
  if (rawTchStatus === "IN_PROGRESS") return "IN PROGRESS";
  return "NOT STARTED";
}

const DEFAULT_HOUSEHOLDS: HouseholdRow[] = [
  {
    id: "harrison-household",
    name: "THE HARRISON FAMILY",
    reviewYear: "FY2025",
    reviewStatus: "COMPLETED",
    reviewDate: "2026-10-06",
    executiveReport: "Acknowledged",
    workflowStatus: "COMPLETED",
  },
  {
    id: "decaprio-1",
    name: "LAEONARDO DECAPRIO",
    reviewYear: "FY2026",
    reviewStatus: "NOT STARTED",
    reviewDate: "2026-10-06",
    executiveReport: "Locked (Pending Review)",
    workflowStatus: "IN PROGRESS",
  },
  {
    id: "decaprio-2",
    name: "LAEONARDO DECAPRIO",
    reviewYear: "FY2026",
    reviewStatus: "COMPLETED",
    reviewDate: "2026-10-06",
    executiveReport: "Acknowledged",
    workflowStatus: "COMPLETED",
  },
  {
    id: "john-doe",
    name: "JOHN DOE",
    reviewYear: "FY2026",
    reviewStatus: "NOT STARTED",
    reviewDate: "2026-10-06",
    executiveReport: "Locked (Pending Review)",
    workflowStatus: "IN PROGRESS",
  },
  {
    id: "decaprio-3",
    name: "LAEONARDO DECAPRIO",
    reviewYear: "FY2026",
    reviewStatus: "COMPLETED",
    reviewDate: "2026-10-06",
    executiveReport: "Acknowledged",
    workflowStatus: "COMPLETED",
  },
  {
    id: "decaprio-4",
    name: "LAEONARDO DECAPRIO",
    reviewYear: "FY2026",
    reviewStatus: "COMPLETED",
    reviewDate: "2026-10-06",
    executiveReport: "Available (Unacknowledged)",
    workflowStatus: "COMPLETED",
  },
  {
    id: "kaiser-brown",
    name: "KAISER BROWN",
    reviewYear: "FY2026",
    reviewStatus: "NOT STARTED",
    reviewDate: "2026-10-06",
    executiveReport: "Locked (Pending Review)",
    workflowStatus: "IN PROGRESS",
  },
];

function mapDbHouseholdToRow(h: any): HouseholdRow {
  const reviewsList = Array.isArray(h.reviews) ? h.reviews : [];
  const latestReview = reviewsList.length > 0 ? reviewsList[0] : null;
  const fy = latestReview?.financialYear
    ? `FY${latestReview.financialYear}`
    : h.initialReviewYear
      ? `FY${String(h.initialReviewYear).replace(/[^0-9]/g, "")}`
      : "FY2026";

  const rawTchStatus =
    latestReview?.effectiveReviewStatus ||
    latestReview?.tchReviewStatus ||
    "NOT_STARTED";
  const reviewStatus = mapRawStatus(rawTchStatus);

  const workflowStatus: HouseholdRow["workflowStatus"] = reviewStatus;

  const reviewDate =
    latestReview?.reviewDateStr ||
    (latestReview?.reviewDate
      ? new Date(latestReview.reviewDate).toISOString().split("T")[0]
      : "2026-10-06");

  const executiveReport: HouseholdRow["executiveReport"] =
    h.executiveReport ||
    (rawTchStatus === "COMPLETED"
      ? "Acknowledged"
      : "Locked (Pending Review)");

  const reviewsByYear: NonNullable<HouseholdRow["reviewsByYear"]> = {};
  for (const r of reviewsList) {
    if (typeof r?.financialYear === "number") {
      const rStatus = mapRawStatus(
        r.effectiveReviewStatus || r.tchReviewStatus
      );
      const rDate =
        r.reviewDateStr ||
        (r.reviewDate
          ? new Date(r.reviewDate).toISOString().split("T")[0]
          : "2026-10-06");
      reviewsByYear[r.financialYear] = {
        reviewStatus: rStatus,
        reviewDate: rDate,
        workflowStatus: rStatus,
      };
    }
  }

  return {
    id: h.id,
    name: (h.householdName || "UNNAMED HOUSEHOLD").toUpperCase(),
    reviewYear: fy,
    reviewStatus,
    reviewDate,
    executiveReport,
    workflowStatus,
    reviewsByYear,
  };
}

export default function HouseholdPage() {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [households, setHouseholds] = useState<HouseholdRow[]>(DEFAULT_HOUSEHOLDS);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTab, setSelectedTab] = useState<HouseholdTab>("All");
  const [selectedFy, setSelectedFy] = useState<string | null>(null);

  const [sortField, setSortField] = useState<SortableField | null>(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [editingHousehold, setEditingHousehold] = useState<HouseholdRow | null>(
    null
  );
  const [editNameValue, setEditNameValue] = useState("");
  const [isSavingName, setIsSavingName] = useState(false);
  const [editNameError, setEditNameError] = useState<string | null>(null);

  const loadHouseholdsFromDb = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchHouseholds();
      if (Array.isArray(list) && list.length > 0) {
        const mapped = list.map(mapDbHouseholdToRow);
        setHouseholds(mapped);
      } else {
        setHouseholds(DEFAULT_HOUSEHOLDS);
      }
    } catch (err) {
      console.error("Failed to fetch households from DB:", err);
      setHouseholds(DEFAULT_HOUSEHOLDS);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const q = params.get("search");
      if (q) setSearchQuery(q);
      const tab = params.get("tab");
      if (
        tab === "Completed" ||
        tab === "In Progress" ||
        tab === "Not Started" ||
        tab === "All"
      ) {
        setSelectedTab(tab);
      }
      const fy = params.get("fy");
      if (fy && parseFyYear(fy) !== null) {
        setSelectedFy(fy);
      }
    }
    loadHouseholdsFromDb();
  }, [loadHouseholdsFromDb]);

  const displayedHouseholds = useMemo(() => {
    const targetYear = parseFyYear(selectedFy);
    if (targetYear === null) return households;

    return households.map((h) => {
      if (h.reviewsByYear) {
        const fyReview = h.reviewsByYear[targetYear];
        if (fyReview) {
          return {
            ...h,
            reviewYear: `FY${targetYear}`,
            reviewStatus: fyReview.reviewStatus,
            reviewDate: fyReview.reviewDate,
            workflowStatus: fyReview.workflowStatus,
          };
        }
        return {
          ...h,
          reviewYear: `FY${targetYear}`,
          reviewStatus: "NOT STARTED" as const,
          workflowStatus: "NOT STARTED" as const,
        };
      }
      // Fallback for static/mock rows without reviewsByYear
      const rowYear = parseFyYear(h.reviewYear);
      if (rowYear === targetYear) return h;
      return {
        ...h,
        reviewYear: `FY${targetYear}`,
        reviewStatus: "NOT STARTED" as const,
        workflowStatus: "NOT STARTED" as const,
      };
    });
  }, [households, selectedFy]);

  const filteredHouseholds = useMemo(() => {
    const list = displayedHouseholds.filter((h) => {
      const matchesSearch =
        h.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        h.reviewYear.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesTab =
        selectedTab === "All" ||
        (selectedTab === "In Progress" && h.reviewStatus === "IN PROGRESS") ||
        (selectedTab === "Not Started" && h.reviewStatus === "NOT STARTED") ||
        (selectedTab === "Completed" && h.reviewStatus === "COMPLETED");

      return matchesSearch && matchesTab;
    });

    if (!sortField) return list;

    const dir = sortDirection === "asc" ? 1 : -1;

    return [...list].sort((a, b) => {
      let cmp = 0;

      switch (sortField) {
        case "name":
          cmp = a.name
            .trim()
            .localeCompare(b.name.trim(), undefined, {
              sensitivity: "base",
              numeric: true,
            });
          break;
        case "reviewYear": {
          const yearA = parseFyYear(a.reviewYear) ?? -Infinity;
          const yearB = parseFyYear(b.reviewYear) ?? -Infinity;
          cmp = yearA - yearB;
          break;
        }
        case "reviewStatus": {
          const rankA = REVIEW_STATUS_ORDER[a.reviewStatus] ?? 99;
          const rankB = REVIEW_STATUS_ORDER[b.reviewStatus] ?? 99;
          cmp = rankA - rankB;
          if (cmp === 0) {
            const dateA = Date.parse(a.reviewDate) || 0;
            const dateB = Date.parse(b.reviewDate) || 0;
            cmp = dateA - dateB;
          }
          break;
        }
        case "executiveReport": {
          const rankA = EXECUTIVE_REPORT_ORDER[a.executiveReport];
          const rankB = EXECUTIVE_REPORT_ORDER[b.executiveReport];
          if (rankA !== undefined && rankB !== undefined) {
            cmp = rankA - rankB;
          } else {
            cmp = String(a.executiveReport).localeCompare(
              String(b.executiveReport),
              undefined,
              { sensitivity: "base" }
            );
          }
          break;
        }
        case "workflowStatus": {
          const rankA = WORKFLOW_STATUS_ORDER[a.workflowStatus] ?? 99;
          const rankB = WORKFLOW_STATUS_ORDER[b.workflowStatus] ?? 99;
          cmp = rankA - rankB;
          break;
        }
      }

      if (cmp !== 0) return cmp * dir;

      return a.name
        .trim()
        .localeCompare(b.name.trim(), undefined, {
          sensitivity: "base",
          numeric: true,
        });
    });
  }, [displayedHouseholds, searchQuery, selectedTab, sortField, sortDirection]);

  const handleSort = (field: SortableField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const handleAddHousehold = async (newH: {
    name: string;
    adviser: string;
    objectives: string;
    reviewYear?: string;
  }) => {
    try {
      const created = await createHouseholdApi({
        householdName: newH.name.trim(),
        adviserAssigned: newH.adviser,
        initialReviewYear: newH.reviewYear || "FY2026",
        objectives: newH.objectives,
      });
      const row = mapDbHouseholdToRow(created);
      setHouseholds((prev) => [row, ...prev]);
      setActiveHouseholdInfo(created.id, created.householdName);
      setIsModalOpen(false);
      router.push(`/household/${created.id}`);
    } catch (err) {
      console.error("Failed to create household:", err);
    }
  };

  const [openMenuRowId, setOpenMenuRowId] = useState<string | null>(null);
  const [deletingHousehold, setDeletingHousehold] =
    useState<HouseholdRow | null>(null);
  const [isDeletingHousehold, setIsDeletingHousehold] = useState(false);

  useEffect(() => {
    if (!openMenuRowId) return;
    const handleOutsideClick = () => setOpenMenuRowId(null);
    document.addEventListener("click", handleOutsideClick);
    return () => document.removeEventListener("click", handleOutsideClick);
  }, [openMenuRowId]);

  const handleConfirmDeleteHousehold = async () => {
    if (!deletingHousehold) return;
    setIsDeletingHousehold(true);
    try {
      await deleteHouseholdApi(deletingHousehold.id);
      setHouseholds((prev) => prev.filter((h) => h.id !== deletingHousehold.id));
      setDeletingHousehold(null);
    } catch (err) {
      console.error("Failed to delete household:", err);
    } finally {
      setIsDeletingHousehold(false);
    }
  };

  const handleOpenEditName = (row: HouseholdRow) => {
    setOpenMenuRowId(null);
    setEditingHousehold(row);
    setEditNameValue(row.name);
    setEditNameError(null);
  };

  const handleCloseEditName = () => {
    if (isSavingName) return;
    setEditingHousehold(null);
    setEditNameValue("");
    setEditNameError(null);
  };

  const handleSaveHouseholdName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHousehold) return;
    const trimmed = editNameValue.trim();
    if (!trimmed) {
      setEditNameError("Household name cannot be empty.");
      return;
    }

    setIsSavingName(true);
    setEditNameError(null);
    try {
      await updateHouseholdApi(editingHousehold.id, {
        householdName: trimmed,
      });
      const updatedDisplayName = trimmed.toUpperCase();
      setHouseholds((prev) =>
        prev.map((h) =>
          h.id === editingHousehold.id ? { ...h, name: updatedDisplayName } : h
        )
      );
      setEditingHousehold(null);
      setEditNameValue("");
    } catch (err) {
      console.error("Failed to update household name:", err);
      setEditNameError("Failed to update household name. Please try again.");
    } finally {
      setIsSavingName(false);
    }
  };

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
      <div className="flex-1 flex flex-col h-screen overflow-y-auto min-w-0">
        <TopNav onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        <main className="flex-1 p-6 sm:p-8 max-w-[1240px] w-full">
          {loading ? (
            <ScreenLoader
              variant="content"
              label="Loading Households"
              sublabel="Fetching client households and review statuses..."
            />
          ) : (
            <>
              {/* Page Heading */}
              <div className="mb-5">
                <h1 className="font-['Poppins',sans-serif] font-bold text-[18px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E]">
                  Households
                </h1>
              </div>

              {/* Controls Bar matching Figma: Add Button + Search + Filter Pills */}
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
                {/* Left Controls */}
                <div className="flex items-center gap-3.5 flex-wrap">
                  <button
                    onClick={() => setIsModalOpen(true)}
                    className="bg-[#0E2841] hover:bg-[#183654] text-white w-[197px] h-[45px] rounded-[8px] font-['Poppins',sans-serif] text-[14px] leading-none tracking-normal font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm shrink-0"
                  >
                    <Plus className="w-4 h-4 stroke-[2.2]" />
                    <span>Add New Household</span>
                  </button>

                  <div className="bg-[#F2F1F2] w-[231px] h-[41px] pl-[11px] pr-[20px] py-[12px] rounded-[8px] flex items-center gap-[9px] shrink-0">
                    <img
                      src="/images/ui/search-icon.svg"
                      alt=""
                      aria-hidden="true"
                      width={24}
                      height={24}
                      className="w-[24px] h-[24px] object-contain shrink-0 pointer-events-none"
                    />
                    <input
                      type="text"
                      placeholder="Search..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-transparent font-['Inter',sans-serif] font-normal text-[14px] leading-[24px] tracking-normal text-[#1A1C1E] placeholder:text-[#A3A3A3] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Right: Active FY Filter Chip + Filter Pills */}
                <div className="flex items-center gap-2.5 flex-wrap self-start md:self-auto shrink-0">
                  {selectedFy && (
                    <button
                      type="button"
                      onClick={() => setSelectedFy(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#EBF4FF] text-[#0E2841] border border-[#BFDBFE] text-[12.5px] font-['Poppins',sans-serif] font-medium hover:bg-[#DBEAFE] transition-colors cursor-pointer"
                      title="Clear Financial Year filter"
                    >
                      <span>{selectedFy}</span>
                      <X className="w-3.5 h-3.5 text-[#0E2841]/70" />
                    </button>
                  )}

                  <div className="views-tab-bar shrink-0">
                    {(
                      ["All", "In Progress", "Completed", "Not Started"] as const
                    ).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setSelectedTab(tab)}
                        className={
                          selectedTab === tab
                            ? "views-tab-item-active"
                            : "views-tab-item"
                        }
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Table matching Figma Households View */}
              <div className="overflow-x-auto pb-28">
                <table className="w-full text-left border-collapse min-w-[840px]">
                  <thead>
                    <tr className="border-b border-[#F1F5F9]">
                      {/* Household Name */}
                      <th
                        aria-sort={
                          sortField === "name"
                            ? sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                        className="py-3 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-left text-[#ACB5BB]"
                      >
                        <button
                          type="button"
                          onClick={() => handleSort("name")}
                          className={`inline-flex items-center gap-1.5 cursor-pointer select-none uppercase hover:text-[#0E2841] transition-colors ${sortField === "name"
                              ? "text-[#0E2841] font-semibold"
                              : ""
                            }`}
                        >
                          <span>HOUSEHOLD</span>
                          <img
                            src="/images/household/Vector.png"
                            alt=""
                            aria-hidden="true"
                            width={7}
                            height={4}
                            className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${sortField === "name"
                                ? sortDirection === "asc"
                                  ? "rotate-180 opacity-100"
                                  : "opacity-100"
                                : "opacity-45"
                              }`}
                          />
                        </button>
                      </th>

                      {/* Latest Review Year */}
                      <th
                        aria-sort={
                          sortField === "reviewYear"
                            ? sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                        className="py-3 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-left text-[#ACB5BB]"
                      >
                        <button
                          type="button"
                          onClick={() => handleSort("reviewYear")}
                          className={`inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors ${sortField === "reviewYear"
                              ? "text-[#0E2841] font-semibold"
                              : ""
                            }`}
                        >
                          <div className="flex flex-col text-left">
                            <span>Latest</span>
                            <span>Review Year</span>
                          </div>
                          <img
                            src="/images/household/Vector.png"
                            alt=""
                            aria-hidden="true"
                            width={7}
                            height={4}
                            className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${sortField === "reviewYear"
                                ? sortDirection === "asc"
                                  ? "rotate-180 opacity-100"
                                  : "opacity-100"
                                : "opacity-45"
                              }`}
                          />
                        </button>
                      </th>

                      {/* Review Status */}
                      <th
                        aria-sort={
                          sortField === "reviewStatus"
                            ? sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                        className="py-3 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-left text-[#ACB5BB]"
                      >
                        <button
                          type="button"
                          onClick={() => handleSort("reviewStatus")}
                          className={`inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors ${sortField === "reviewStatus"
                              ? "text-[#0E2841] font-semibold"
                              : ""
                            }`}
                        >
                          <span>Review status</span>
                          <img
                            src="/images/household/Vector.png"
                            alt=""
                            aria-hidden="true"
                            width={7}
                            height={4}
                            className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${sortField === "reviewStatus"
                                ? sortDirection === "asc"
                                  ? "rotate-180 opacity-100"
                                  : "opacity-100"
                                : "opacity-45"
                              }`}
                          />
                        </button>
                      </th>

                      {/* Executive Report */}
                      <th
                        aria-sort={
                          sortField === "executiveReport"
                            ? sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                        className="py-3 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-left text-[#ACB5BB]"
                      >
                        <button
                          type="button"
                          onClick={() => handleSort("executiveReport")}
                          className={`inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors ${sortField === "executiveReport"
                              ? "text-[#0E2841] font-semibold"
                              : ""
                            }`}
                        >
                          <span>Executive Report</span>
                          <img
                            src="/images/household/Vector.png"
                            alt=""
                            aria-hidden="true"
                            width={7}
                            height={4}
                            className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${sortField === "executiveReport"
                                ? sortDirection === "asc"
                                  ? "rotate-180 opacity-100"
                                  : "opacity-100"
                                : "opacity-45"
                              }`}
                          />
                        </button>
                      </th>

                      {/* Workflow Status */}
                      <th
                        aria-sort={
                          sortField === "workflowStatus"
                            ? sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                        className="py-3 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-left text-[#ACB5BB]"
                      >
                        <button
                          type="button"
                          onClick={() => handleSort("workflowStatus")}
                          className={`inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors ${sortField === "workflowStatus"
                              ? "text-[#0E2841] font-semibold"
                              : ""
                            }`}
                        >
                          <span>Workflow Status</span>
                          <img
                            src="/images/household/Vector.png"
                            alt=""
                            aria-hidden="true"
                            width={7}
                            height={4}
                            className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${sortField === "workflowStatus"
                                ? sortDirection === "asc"
                                  ? "rotate-180 opacity-100"
                                  : "opacity-100"
                                : "opacity-45"
                              }`}
                          />
                        </button>
                      </th>

                      {/* Actions */}
                      <th className="py-3 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-right text-[#ACB5BB]">
                        <div className="flex items-center justify-end gap-1.5 select-none">
                          <span>Actions</span>
                          <img
                            src="/images/household/Vector.png"
                            alt=""
                            aria-hidden="true"
                            width={7}
                            height={4}
                            className="w-[7px] h-[4px] shrink-0 object-contain opacity-45"
                          />
                        </div>
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#F8FAFC]">
                    {filteredHouseholds.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-12 text-center text-[14px] text-[#ACB5BB] font-['Poppins',sans-serif]"
                        >
                          No households found matching your criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredHouseholds.map((row) => (
                        <tr
                          key={row.id}
                          className="hover:bg-[#FBFDFE] transition-colors"
                        >
                          {/* Household Name */}
                          <td className="py-4 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E] uppercase">
                            <Link
                              href={`/household/${row.id}`}
                              onClick={() => setActiveHouseholdInfo(row.id, row.name)}
                              className="hover:text-blue-600 transition-colors"
                            >
                              {row.name}
                            </Link>
                          </td>

                          {/* Latest Review Year */}
                          <td className="py-4 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E]">
                            {row.reviewYear}
                          </td>

                          {/* Review Status & Date */}
                          <td className="py-4 px-3">
                            <div className="flex flex-col">
                              <span className="font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E]">
                                {row.reviewStatus}
                              </span>
                              <span className="font-['Poppins',sans-serif] font-normal text-[11px] leading-[1.4] text-[#475569]">
                                Review Date: {row.reviewDate}
                              </span>
                            </div>
                          </td>

                          {/* Executive Report (Multi-line support for Locked / Available) */}
                          <td className="py-4 px-3 font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E]">
                            {row.executiveReport.includes("(") ? (
                              <div className="flex flex-col leading-[1.4]">
                                <span>{row.executiveReport.split("(")[0].trim()}</span>
                                <span>({row.executiveReport.split("(")[1]}</span>
                              </div>
                            ) : (
                              <span>{row.executiveReport}</span>
                            )}
                          </td>

                          {/* Workflow Status Badge matching exact Figma specs */}
                          <td className="py-4 px-3">
                            <span
                              className={`inline-flex items-center justify-center min-w-[122px] h-[27px] rounded-[18px] text-[12px] leading-[1.4] tracking-[-0.02em] font-['Poppins',sans-serif] font-medium uppercase ${
                                row.workflowStatus === "COMPLETED"
                                  ? "px-[27px] py-[6px] bg-[#9FFFD2]/[0.28] text-[#3A5E3D]"
                                  : row.workflowStatus === "IN PROGRESS"
                                    ? "px-[12px] py-[6px] bg-[#FAF3BD]/90 text-[#AA8C11]"
                                    : "px-[12px] py-[6px] bg-[#F1F5F9] text-[#64748B]"
                              }`}
                            >
                              {row.workflowStatus}
                            </span>
                          </td>

                          {/* Actions: View and Kebab Menu (Edit / Delete) */}
                          <td className="py-4 px-3 text-right">
                            <div className="relative inline-flex items-center justify-end gap-[6px]">
                              {/* View Button */}
                              <Link
                                href={`/household/${row.id}`}
                                onClick={() => setActiveHouseholdInfo(row.id, row.name)}
                                className="w-[24px] h-[24px] p-[10px] gap-[10px] rounded-[8px] bg-[#F5F7F8] hover:bg-[#E8EDF1] flex items-center justify-center transition-colors"
                                title="View Household"
                              >
                                <img
                                  src="/images/household/eye-icon.svg"
                                  alt="View Household"
                                  width={12}
                                  height={12}
                                  className="w-[12px] h-[12px] max-w-none shrink-0 object-contain"
                                />
                              </Link>

                              {/* Three-Dots Menu Trigger */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuRowId((prev) =>
                                    prev === row.id ? null : row.id
                                  );
                                }}
                                className="w-[24px] h-[24px] p-[10px] gap-[10px] rounded-[8px] bg-[#F5F7F8] hover:bg-[#E8EDF1] text-[#0E2841] flex items-center justify-center transition-colors cursor-pointer"
                                title="More Actions"
                                aria-label="More Actions"
                              >
                                <MoreVertical className="w-3.5 h-3.5 max-w-none shrink-0" />
                              </button>

                              {/* Floating Edit / Delete Popover Menu */}
                              {openMenuRowId === row.id && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute right-0 top-[32px] z-40 w-[184px] rounded-[12px] bg-white border border-[#E6ECF2] shadow-[0_12px_32px_rgba(14,40,65,0.12)] p-2 text-left"
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditName(row)}
                                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[9px] bg-transparent hover:bg-[#E5EEF8] text-[#07315B] font-['Poppins',sans-serif] font-medium text-[14px] leading-none transition-colors cursor-pointer"
                                  >
                                    <img
                                      src="/images/household/menu-edit-icon.svg"
                                      alt=""
                                      aria-hidden="true"
                                      className="w-[20px] h-[20px] shrink-0 object-contain"
                                    />
                                    <span>Edit</span>
                                  </button>

                                  <div className="my-2 h-px bg-[#F1F5F9] -mx-2" />

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuRowId(null);
                                      setDeletingHousehold(row);
                                    }}
                                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[9px] hover:bg-red-50 text-[#8B8585] hover:text-red-600 font-['Poppins',sans-serif] font-normal text-[14px] leading-none transition-colors cursor-pointer"
                                  >
                                    <img
                                      src="/images/household/menu-delete-icon.svg"
                                      alt=""
                                      aria-hidden="true"
                                      className="w-[20px] h-[20px] shrink-0 object-contain"
                                    />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </main>
      </div>

      {/* Add Household Modal */}
      <AddHouseholdModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onAddHousehold={handleAddHousehold}
      />

      {/* Edit Household Name Modal */}
      {editingHousehold && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={handleCloseEditName}
        >
          <div
            className="w-full max-w-[440px] bg-white rounded-[14px] shadow-[0px_20px_50px_rgba(14,40,65,0.2)] border border-[#E2E8F0] p-6 select-text"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-['Poppins',sans-serif] font-semibold text-[#0E2841] text-[18px]">
                Edit Household Name
              </h2>
              <button
                type="button"
                onClick={handleCloseEditName}
                disabled={isSavingName}
                className="w-[36px] h-[36px] rounded-full flex items-center justify-center hover:opacity-85 transition-opacity cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <img
                  src="/images/ui/modal-close.svg"
                  alt="Close"
                  width={36}
                  height={36}
                  className="w-full h-full object-contain"
                />
              </button>
            </div>

            <form onSubmit={handleSaveHouseholdName} className="space-y-4">
              <div>
                <label
                  htmlFor="edit-household-name"
                  className="block font-['Poppins',sans-serif] text-[13px] font-medium text-[#334155] mb-1.5"
                >
                  Household Name
                </label>
                <input
                  id="edit-household-name"
                  type="text"
                  value={editNameValue}
                  onChange={(e) => setEditNameValue(e.target.value)}
                  placeholder="Enter household name"
                  autoFocus
                  disabled={isSavingName}
                  className="w-full h-[42px] px-3.5 rounded-[8px] border border-[#CBD5E1] font-['Poppins',sans-serif] text-[14px] text-[#0E2841] focus:outline-none focus:border-[#0E2841] focus:ring-2 focus:ring-[#0E2841]/10"
                />
                {editNameError && (
                  <p className="mt-1.5 text-[12px] text-red-600 font-['Poppins',sans-serif]">
                    {editNameError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleCloseEditName}
                  disabled={isSavingName}
                  className="h-[38px] px-4 rounded-[8px] border border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC] font-['Poppins',sans-serif] text-[13px] font-medium transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingName || !editNameValue.trim()}
                  className="h-[38px] px-4 rounded-[8px] bg-[#0E2841] hover:bg-[#183654] disabled:opacity-50 text-white font-['Poppins',sans-serif] text-[13px] font-medium transition-colors cursor-pointer"
                >
                  {isSavingName ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Household Confirmation Modal */}
      {deletingHousehold && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !isDeletingHousehold && setDeletingHousehold(null)}
        >
          <div
            className="w-full max-w-[420px] bg-white rounded-[14px] shadow-[0px_20px_50px_rgba(14,40,65,0.2)] border border-[#E2E8F0] p-6 select-text"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-['Poppins',sans-serif] font-semibold text-[#0E2841] text-[18px]">
                Delete Household
              </h2>
              <button
                type="button"
                onClick={() => !isDeletingHousehold && setDeletingHousehold(null)}
                className="w-[36px] h-[36px] rounded-full flex items-center justify-center hover:opacity-85 transition-opacity cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <img
                  src="/images/ui/modal-close.svg"
                  alt="Close"
                  width={36}
                  height={36}
                  className="w-full h-full object-contain"
                />
              </button>
            </div>
            <p className="font-['Poppins',sans-serif] text-[13.5px] text-[#475569] leading-relaxed mb-5">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-[#0E2841]">
                {deletingHousehold.name}
              </span>
              ? This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingHousehold(null)}
                disabled={isDeletingHousehold}
                className="h-[38px] px-4 rounded-[8px] border border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC] font-['Poppins',sans-serif] text-[13px] font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteHousehold}
                disabled={isDeletingHousehold}
                className="h-[38px] px-4 rounded-[8px] bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-50 text-white font-['Poppins',sans-serif] text-[13px] font-medium transition-colors cursor-pointer"
              >
                {isDeletingHousehold ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
