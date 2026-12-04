"use client";

import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, ExternalLink } from "lucide-react";
import { DeleteIcon } from "@/components/ui/ActionIcons";
import Sidebar from "@/components/dashboard/Sidebar";
import TopNav from "@/components/dashboard/TopNav";
import AddHouseholdModal from "@/components/household/AddHouseholdModal";
import ScreenLoader from "@/components/ui/ScreenLoader";
import {
  fetchHouseholds,
  createHouseholdApi,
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
  workflowStatus: "COMPLETED" | "IN PROGRESS";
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
  const latestReview =
    Array.isArray(h.reviews) && h.reviews.length > 0 ? h.reviews[0] : null;
  const fy = latestReview?.financialYear
    ? `FY${latestReview.financialYear}`
    : h.initialReviewYear
    ? `FY${String(h.initialReviewYear).replace(/[^0-9]/g, "")}`
    : "FY2026";

  const rawTchStatus = latestReview?.tchReviewStatus || "NOT_STARTED";
  const reviewStatus: HouseholdRow["reviewStatus"] =
    rawTchStatus === "COMPLETED"
      ? "COMPLETED"
      : rawTchStatus === "IN_PROGRESS"
      ? "IN PROGRESS"
      : "NOT STARTED";

  const workflowStatus: HouseholdRow["workflowStatus"] =
    rawTchStatus === "COMPLETED" ? "COMPLETED" : "IN PROGRESS";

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

  return {
    id: h.id,
    name: (h.householdName || "UNNAMED HOUSEHOLD").toUpperCase(),
    reviewYear: fy,
    reviewStatus,
    reviewDate,
    executiveReport,
    workflowStatus,
  };
}

export default function HouseholdPage() {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [households, setHouseholds] = useState<HouseholdRow[]>(DEFAULT_HOUSEHOLDS);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTab, setSelectedTab] = useState<
    "All" | "In Progress" | "Completed"
  >("All");

  const [sortField, setSortField] = useState<keyof HouseholdRow | null>(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close kebab menu on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setActiveMenuId(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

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
      if (tab === "Completed" || tab === "In Progress") {
        setSelectedTab(tab);
      }
    }
    loadHouseholdsFromDb();
  }, [loadHouseholdsFromDb]);

  const filteredHouseholds = useMemo(() => {
    const list = households.filter((h) => {
      const matchesSearch =
        h.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        h.reviewYear.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesTab =
        selectedTab === "All" ||
        (selectedTab === "In Progress" && h.workflowStatus === "IN PROGRESS") ||
        (selectedTab === "Completed" && h.workflowStatus === "COMPLETED");

      return matchesSearch && matchesTab;
    });

    if (!sortField) return list;

    return [...list].sort((a, b) => {
      const valA = String(a[sortField]).toLowerCase();
      const valB = String(b[sortField]).toLowerCase();
      return sortDirection === "asc"
        ? valA.localeCompare(valB)
        : valB.localeCompare(valA);
    });
  }, [households, searchQuery, selectedTab, sortField, sortDirection]);

  const handleSort = (field: keyof HouseholdRow) => {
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

  const handleDeleteHousehold = async (id: string) => {
    setActiveMenuId(null);
    try {
      await deleteHouseholdApi(id);
      setHouseholds((prev) => prev.filter((h) => h.id !== id));
    } catch (err) {
      console.error("Failed to delete household:", err);
      // Still remove locally if mock id
      setHouseholds((prev) => prev.filter((h) => h.id !== id));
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
                <h1 className="font-['Poppins',sans-serif] font-bold text-[#0E2841] text-[22px] tracking-tight">
                  Households
                </h1>
              </div>

          {/* Controls Bar matching Figma: Add Button + Search + Filter Pills */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
            {/* Left Controls */}
            <div className="flex items-center gap-3.5 flex-wrap">
              <button
                onClick={() => setIsModalOpen(true)}
                className="bg-[#0E2841] hover:bg-[#183654] text-white h-[40px] px-4 rounded-[8px] font-['Poppins',sans-serif] text-[13.5px] font-medium flex items-center gap-2 transition-colors cursor-pointer shadow-sm shrink-0"
              >
                <Plus className="w-4 h-4 stroke-[2.2]" />
                <span>Add New Household</span>
              </button>

              <div className="bg-[#F2F1F2] h-[40px] px-3.5 rounded-[8px] flex items-center gap-2.5 w-[210px] shrink-0">
                <img
                  src="/images/ui/search-icon.png"
                  alt=""
                  aria-hidden="true"
                  className="w-[25px] h-[25px] object-contain shrink-0 pointer-events-none"
                />
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-transparent font-['Poppins',sans-serif] text-[13.5px] text-[#1A1C1E] placeholder:text-[#A3A3A3] focus:outline-none"
                />
              </div>
            </div>

            {/* Right: Filter Pills matching Figma */}
            <div className="bg-[#F2F1F2] rounded-[8px] p-[3px] flex items-center gap-1 self-start md:self-auto shrink-0">
              <button
                onClick={() => setSelectedTab("All")}
                className={`px-3 py-1 rounded-[6px] text-[13px] font-['Poppins',sans-serif] transition-all cursor-pointer ${
                  selectedTab === "All"
                    ? "bg-white text-[#0E2841] shadow-[0px_2px_4px_rgba(0,0,0,0.12)] font-semibold"
                    : "text-[#8C8C8C] font-medium hover:text-[#1A1C1E]"
                }`}
              >
                All
              </button>
              <button
                onClick={() => setSelectedTab("In Progress")}
                className={`px-3 py-1 rounded-[6px] text-[13px] font-['Poppins',sans-serif] transition-all cursor-pointer ${
                  selectedTab === "In Progress"
                    ? "bg-white text-[#0E2841] shadow-[0px_2px_4px_rgba(0,0,0,0.12)] font-semibold"
                    : "text-[#8C8C8C] font-medium hover:text-[#1A1C1E]"
                }`}
              >
                In Progress
              </button>
              <button
                onClick={() => setSelectedTab("Completed")}
                className={`px-3 py-1 rounded-[6px] text-[13px] font-['Poppins',sans-serif] transition-all cursor-pointer ${
                  selectedTab === "Completed"
                    ? "bg-white text-[#0E2841] shadow-[0px_2px_4px_rgba(0,0,0,0.12)] font-semibold"
                    : "text-[#8C8C8C] font-medium hover:text-[#1A1C1E]"
                }`}
              >
                Completed
              </button>
            </div>
          </div>

          {/* Table matching Figma Households View */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[840px]">
              <thead>
                <tr className="border-b border-[#F1F5F9]">
                  {/* Household Name */}
                  <th className="py-3 px-3 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8]">
                    <div
                      onClick={() => handleSort("name")}
                      className="flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors"
                    >
                      <span>HOUSEHOLD</span>
                      <img
                        src="/images/household/Vector.png"
                        alt=""
                        aria-hidden="true"
                        width={7}
                        height={4}
                        className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${
                          sortField === "name" && sortDirection === "desc"
                            ? "rotate-180"
                            : ""
                        }`}
                      />
                    </div>
                  </th>

                  {/* Latest Review Year */}
                  <th className="py-3 px-3 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8]">
                    <div
                      onClick={() => handleSort("reviewYear")}
                      className="flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors"
                    >
                      <div className="flex flex-col text-center">
                        <span>Latest</span>
                        <span>Review Year</span>
                      </div>
                      <img
                        src="/images/household/Vector.png"
                        alt=""
                        aria-hidden="true"
                        width={7}
                        height={4}
                        className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${
                          sortField === "reviewYear" && sortDirection === "desc"
                            ? "rotate-180"
                            : ""
                        }`}
                      />
                    </div>
                  </th>

                  {/* Review Status */}
                  <th className="py-3 px-3 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8]">
                    <div
                      onClick={() => handleSort("reviewStatus")}
                      className="flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors"
                    >
                      <span>Review status</span>
                      <img
                        src="/images/household/Vector.png"
                        alt=""
                        aria-hidden="true"
                        width={7}
                        height={4}
                        className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${
                          sortField === "reviewStatus" &&
                          sortDirection === "desc"
                            ? "rotate-180"
                            : ""
                        }`}
                      />
                    </div>
                  </th>

                  {/* Executive Report */}
                  <th className="py-3 px-3 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8]">
                    <div
                      onClick={() => handleSort("executiveReport")}
                      className="flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors"
                    >
                      <span>Executive Report</span>
                      <img
                        src="/images/household/Vector.png"
                        alt=""
                        aria-hidden="true"
                        width={7}
                        height={4}
                        className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${
                          sortField === "executiveReport" &&
                          sortDirection === "desc"
                            ? "rotate-180"
                            : ""
                        }`}
                      />
                    </div>
                  </th>

                  {/* Workflow Status */}
                  <th className="py-3 px-3 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8]">
                    <div
                      onClick={() => handleSort("workflowStatus")}
                      className="flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors"
                    >
                      <span>Workflow Status</span>
                      <img
                        src="/images/household/Vector.png"
                        alt=""
                        aria-hidden="true"
                        width={7}
                        height={4}
                        className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${
                          sortField === "workflowStatus" &&
                          sortDirection === "desc"
                            ? "rotate-180"
                            : ""
                        }`}
                      />
                    </div>
                  </th>

                  {/* Actions */}
                  <th className="py-3 px-3 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8]">
                    <div className="flex items-center justify-end gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors">
                      <span>Actions</span>
                      <img
                        src="/images/household/Vector.png"
                        alt=""
                        aria-hidden="true"
                        width={7}
                        height={4}
                        className="w-[7px] h-[4px] shrink-0 object-contain"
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
                      className="py-12 text-center text-[14px] text-[#8C9BA8] font-['Poppins',sans-serif]"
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
                      <td className="py-4 px-3 font-['Poppins',sans-serif] font-medium text-[13.5px] text-[#1A1C1E] tracking-tight uppercase">
                        <Link
                          href={`/household/${row.id}`}
                          onClick={() => setActiveHouseholdInfo(row.id, row.name)}
                          className="hover:text-blue-600 transition-colors"
                        >
                          {row.name}
                        </Link>
                      </td>

                      {/* Latest Review Year */}
                      <td className="py-4 px-3 font-['Poppins',sans-serif] text-[13.5px] text-[#1A1C1E]">
                        {row.reviewYear}
                      </td>

                      {/* Review Status & Date */}
                      <td className="py-4 px-3">
                        <div className="flex flex-col">
                          <span className="font-['Poppins',sans-serif] font-medium text-[13px] text-[#1A1C1E]">
                            {row.reviewStatus}
                          </span>
                          <span className="font-['Poppins',sans-serif] text-[11px] text-[#8C9BA8]">
                            Review Date: {row.reviewDate}
                          </span>
                        </div>
                      </td>

                      {/* Executive Report (Multi-line support for Locked / Available) */}
                      <td className="py-4 px-3 font-['Poppins',sans-serif] text-[13.5px] text-[#1A1C1E]">
                        {row.executiveReport.includes("(") ? (
                          <div className="flex flex-col leading-snug">
                            <span>{row.executiveReport.split("(")[0].trim()}</span>
                            <span>({row.executiveReport.split("(")[1]}</span>
                          </div>
                        ) : (
                          <span>{row.executiveReport}</span>
                        )}
                      </td>

                      {/* Workflow Status Badge matching exact screenshot palette */}
                      <td className="py-4 px-3">
                        <span
                          className={`inline-flex items-center justify-center px-3.5 py-1 rounded-full text-[11px] font-['Poppins',sans-serif] font-semibold tracking-wide uppercase ${
                            row.workflowStatus === "COMPLETED"
                              ? "bg-[#DEF3E9] text-[#2D6A4F]"
                              : "bg-[#FEF3C7] text-[#A16207]"
                          }`}
                        >
                          {row.workflowStatus}
                        </span>
                      </td>

                      {/* Actions: Eye Pill and 3-dots Kebab Button */}
                      <td className="py-4 px-3 text-right">
                        <div className="relative inline-flex items-center justify-end gap-[5px]">
                          {/* View Button */}
                          <Link
                            href={`/household/${row.id}`}
                            onClick={() => setActiveHouseholdInfo(row.id, row.name)}
                            className="w-[24px] h-[24px] rotate-0 opacity-100 gap-[10px] rounded-[8px] p-[10px] bg-[#F4F5F7] hover:bg-[#E8EDF1] flex items-center justify-center transition-colors"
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

                          {/* Kebab More Menu Button */}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setActiveMenuId((prev) =>
                                  prev === row.id ? null : row.id
                                )
                              }
                              className="w-[24px] h-[24px] rotate-0 opacity-100 gap-[10px] rounded-[8px] p-[10px] bg-[#F4F5F7] hover:bg-[#E8EDF1] flex items-center justify-center transition-colors cursor-pointer"
                              title="More Options"
                            >
                              <img
                                src="/images/household/more-vertical-icon.svg"
                                alt="More Options"
                                width={12}
                                height={12}
                                className="w-[12px] h-[12px] max-w-none shrink-0 object-contain"
                              />
                            </button>

                            {/* Dropdown Menu */}
                            {activeMenuId === row.id && (
                              <div
                                ref={menuRef}
                                className="absolute right-0 top-full mt-1.5 w-[160px] bg-white rounded-[10px] border border-[#E2E8F0] shadow-lg py-1.5 z-50 select-none text-left"
                              >
                                <Link
                                  href={`/household/${row.id}`}
                                  onClick={() => {
                                    setActiveHouseholdInfo(row.id, row.name);
                                    setActiveMenuId(null);
                                  }}
                                  className="flex items-center gap-2 px-3.5 py-2 text-[13px] text-[#1E1E1E] hover:bg-[#F8FAFC] transition-colors"
                                >
                                  <ExternalLink className="w-3.5 h-3.5 text-[#6B7280]" />
                                  <span>Open Details</span>
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteHousehold(row.id)}
                                  className="w-full flex items-center gap-2 px-3.5 py-2 text-[13px] text-red-600 hover:bg-red-50 transition-colors cursor-pointer text-left"
                                >
                                  <DeleteIcon className="w-3.5 h-3.5 text-red-500" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            )}
                          </div>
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
    </div>
  );
}
