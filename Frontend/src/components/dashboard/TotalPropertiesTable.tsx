"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Check } from "lucide-react";
import { updatePropertyApi } from "@/lib/api";

export interface PropertyItem {
  id: string;
  propertyAddress: string;
  household: string;
  householdId?: string;
  financialYear?: string;
  valuation?: string;
  marketRent?: string;
}

interface TotalPropertiesTableProps {
  totalCount?: number;
  properties?: PropertyItem[];
  availableFinancialYears?: string[];
  searchQuery?: string;
  onPropertiesChange?: (properties: PropertyItem[]) => void;
}

type SortKey =
  | "propertyAddress"
  | "household"
  | "financialYear"
  | "valuation"
  | "marketRent";

const BASE_FY_OPTIONS = ["FY 2027", "FY 2026", "FY 2025", "FY 2024", "FY 2023"];

function parseNumeric(val?: string): number | undefined {
  if (!val) return undefined;
  const cleaned = val.replace(/[^0-9.]/g, "");
  const num = parseFloat(cleaned);
  return isNaN(num) ? undefined : num;
}

function formatCurrency(val?: string | number): string {
  if (val === undefined || val === null || val === "") return "";
  const cleaned = String(val).replace(/[^0-9.]/g, "");
  const num = parseFloat(cleaned);
  if (isNaN(num) || num === 0) return "";
  return `$${Math.round(num).toLocaleString("en-AU")}`;
}

export default function TotalPropertiesTable({
  totalCount = 0,
  properties = [],
  availableFinancialYears,
  searchQuery = "",
  onPropertiesChange,
}: TotalPropertiesTableProps) {
  const [rows, setRows] = useState<PropertyItem[]>(properties);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [selectedFy, setSelectedFy] = useState<string>("All FY");
  const [fyDropdownOpen, setFyDropdownOpen] = useState(false);
  const fyDropdownRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const statusTimerRef = useRef<NodeJS.Timeout | null>(null);

  const fyFilterOptions = useMemo(() => {
    const yearSet = new Set<string>();
    if (availableFinancialYears && availableFinancialYears.length > 0) {
      availableFinancialYears.forEach((fy) => yearSet.add(fy));
    }
    rows.forEach((r) => {
      if (r.financialYear) yearSet.add(r.financialYear);
    });
    const sortedYears =
      yearSet.size > 0
        ? Array.from(yearSet).sort((a, b) => {
            const numA = parseInt(a.replace(/[^0-9]/g, ""), 10) || 0;
            const numB = parseInt(b.replace(/[^0-9]/g, ""), 10) || 0;
            return numB - numA;
          })
        : BASE_FY_OPTIONS;
    return ["All FY", ...sortedYears];
  }, [availableFinancialYears, rows]);

  useEffect(() => {
    if (selectedFy !== "All FY" && !fyFilterOptions.includes(selectedFy)) {
      setSelectedFy("All FY");
    }
  }, [fyFilterOptions, selectedFy]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        fyDropdownRef.current &&
        !fyDropdownRef.current.contains(e.target as Node)
      ) {
        setFyDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    setRows(properties);
  }, [properties]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, []);

  const performAutoSave = useCallback(
    (updatedRows: PropertyItem[], changedRowId?: string) => {
      setSaveStatus("saving");

      const targets = changedRowId
        ? updatedRows.filter((r) => r.id === changedRowId)
        : updatedRows;

      const savePromises = targets
        .filter((row) => row.householdId && row.id && !row.id.startsWith("prop-"))
        .map((row) => {
          const valNum = parseNumeric(row.valuation);
          const rentNum = parseNumeric(row.marketRent);
          const payload: Record<string, any> = {};
          if (valNum !== undefined) payload.currentValuation = valNum;
          if (rentNum !== undefined) payload.weeklyRent = rentNum;
          if (Object.keys(payload).length === 0) return Promise.resolve();
          return updatePropertyApi(row.householdId!, row.id, payload).catch((err) =>
            console.error(`Failed to auto-save property ${row.id} to API:`, err)
          );
        });

      onPropertiesChange?.(updatedRows);

      Promise.allSettled(savePromises).then(() => {
        setSaveStatus("saved");
        if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
        statusTimerRef.current = setTimeout(() => {
          setSaveStatus("idle");
        }, 2500);
      });
    },
    [onPropertiesChange]
  );

  const scheduleAutoSave = useCallback(
    (updatedRows: PropertyItem[], changedRowId: string) => {
      setSaveStatus("saving");
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        performAutoSave(updatedRows, changedRowId);
      }, 500);
    },
    [performAutoSave]
  );

  const handleYearChange = (id: string, newYear: string) => {
    const updated = rows.map((r) =>
      r.id === id ? { ...r, financialYear: newYear } : r
    );
    setRows(updated);
    performAutoSave(updated, id);
  };

  const handleValuationChange = (id: string, newVal: string) => {
    const updated = rows.map((r) =>
      r.id === id ? { ...r, valuation: newVal } : r
    );
    setRows(updated);
    scheduleAutoSave(updated, id);
  };

  const handleValuationBlur = (id: string) => {
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    const formatted = formatCurrency(row.valuation);
    if (formatted !== row.valuation && (formatted !== "" || row.valuation?.trim() !== "")) {
      const updated = rows.map((r) =>
        r.id === id ? { ...r, valuation: formatted || row.valuation } : r
      );
      setRows(updated);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      performAutoSave(updated, id);
    } else {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      performAutoSave(rows, id);
    }
  };

  const handleRentChange = (id: string, newRent: string) => {
    const updated = rows.map((r) =>
      r.id === id ? { ...r, marketRent: newRent } : r
    );
    setRows(updated);
    scheduleAutoSave(updated, id);
  };

  const handleRentBlur = (id: string) => {
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    const formatted = formatCurrency(row.marketRent);
    if (formatted !== row.marketRent && (formatted !== "" || row.marketRent?.trim() !== "")) {
      const updated = rows.map((r) =>
        r.id === id ? { ...r, marketRent: formatted || row.marketRent } : r
      );
      setRows(updated);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      performAutoSave(updated, id);
    } else {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      performAutoSave(rows, id);
    }
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const displayRows = useMemo(() => {
    let list = rows;
    if (selectedFy !== "All FY") {
      const targetYear = selectedFy.replace(/[^0-9]/g, "");
      list = list.filter(
        (r) =>
          (r.financialYear || "").replace(/[^0-9]/g, "") === targetYear
      );
    }
    if (searchQuery && searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (r) =>
          r.propertyAddress.toLowerCase().includes(q) ||
          r.household.toLowerCase().includes(q) ||
          (r.financialYear && r.financialYear.toLowerCase().includes(q))
      );
    }

    if (!sortKey) return list;

    return [...list].sort((a, b) => {
      if (sortKey === "valuation" || sortKey === "marketRent") {
        const numA = parseNumeric(a[sortKey]) ?? 0;
        const numB = parseNumeric(b[sortKey]) ?? 0;
        return sortAsc ? numA - numB : numB - numA;
      }
      const valA = (a[sortKey] || "").toLowerCase();
      const valB = (b[sortKey] || "").toLowerCase();
      return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
    });
  }, [rows, selectedFy, searchQuery, sortKey, sortAsc]);

  const getFyOptionsForRow = (rowFy?: string) => {
    if (rowFy && !BASE_FY_OPTIONS.includes(rowFy)) {
      return [rowFy, ...BASE_FY_OPTIONS];
    }
    return BASE_FY_OPTIONS;
  };

  return (
    <div className="bg-white rounded-[13px] border border-[#F1F5F9] shadow-[0px_5px_10px_rgba(8,28,54,0.06)] px-6 sm:px-7 pt-[17px] pb-6">
      {/* Section Title inside Card with Auto-save Status Indicator & FY Calendar Dropdown */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <h2 className="text-section-heading leading-none">
          Total Properties ({selectedFy === "All FY" && !searchQuery.trim() ? totalCount : displayRows.length})
        </h2>

        <div className="flex items-center gap-3 shrink-0">
          {/* Auto-save Status Pill */}
          {saveStatus === "saving" && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-medium bg-amber-50 text-amber-700 border border-amber-200/60 animate-pulse transition-all">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
              Saving changes...
            </span>
          )}
          {saveStatus === "saved" && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/60 transition-all">
              <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[2.5]" />
              Auto-saved
            </span>
          )}

          {/* FY Calendar Dropdown */}
          <div className="relative" ref={fyDropdownRef}>
            <button
              type="button"
              onClick={() => setFyDropdownOpen((prev) => !prev)}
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
                  fyDropdownOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {fyDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-[129px] bg-white border border-[#E2E8F0] rounded-[10px] shadow-[0px_10px_24px_rgba(14,40,65,0.12)] py-1 z-30">
                {fyFilterOptions.map((fy) => (
                  <button
                    key={fy}
                    type="button"
                    onClick={() => {
                      setSelectedFy(fy);
                      setFyDropdownOpen(false);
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
      </div>

      {/* Table Container */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[760px]">
          <thead>
            <tr>
              <th className="pb-4 pr-4 font-['Poppins',sans-serif] font-normal text-[13px] leading-[140%] tracking-[-0.01em] text-[#94A3B8] whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort("propertyAddress")}
                  className="inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors"
                >
                  <span>Property Address</span>
                  <img
                    src="/images/household/Vector.png"
                    alt=""
                    aria-hidden="true"
                    width={7}
                    height={4}
                    className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${
                      sortKey === "propertyAddress" && !sortAsc ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </th>
              <th className="pb-4 px-4 font-['Poppins',sans-serif] font-normal text-[13px] leading-[140%] tracking-[-0.01em] text-[#94A3B8] whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort("household")}
                  className="inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors"
                >
                  <span>Household</span>
                  <img
                    src="/images/household/Vector.png"
                    alt=""
                    aria-hidden="true"
                    width={7}
                    height={4}
                    className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${
                      sortKey === "household" && !sortAsc ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </th>
              <th className="pb-4 px-4 font-['Poppins',sans-serif] font-normal text-[13px] leading-[140%] tracking-[-0.01em] text-[#94A3B8] whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort("financialYear")}
                  className="inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors"
                >
                  <span>FY Drop Down</span>
                  <img
                    src="/images/household/Vector.png"
                    alt=""
                    aria-hidden="true"
                    width={7}
                    height={4}
                    className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${
                      sortKey === "financialYear" && !sortAsc ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </th>
              <th className="pb-4 px-4 font-['Poppins',sans-serif] font-normal text-[13px] leading-[140%] tracking-[-0.01em] text-[#94A3B8] whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort("valuation")}
                  className="inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors"
                >
                  <span>Valuation</span>
                  <img
                    src="/images/household/Vector.png"
                    alt=""
                    aria-hidden="true"
                    width={7}
                    height={4}
                    className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${
                      sortKey === "valuation" && !sortAsc ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </th>
              <th className="pb-4 pl-4 pr-0 w-[144px] font-['Poppins',sans-serif] font-normal text-[13px] leading-[140%] tracking-[-0.01em] text-[#94A3B8] whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort("marketRent")}
                  className="inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-[#0E2841] transition-colors"
                >
                  <span>Market Rent</span>
                  <img
                    src="/images/household/Vector.png"
                    alt=""
                    aria-hidden="true"
                    width={7}
                    height={4}
                    className={`w-[7px] h-[4px] shrink-0 object-contain transition-transform ${
                      sortKey === "marketRent" && !sortAsc ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {displayRows.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="py-8 text-center text-[13.5px] text-[#8C9BA8] font-['Poppins',sans-serif]"
                >
                  {searchQuery.trim()
                    ? `No properties found matching "${searchQuery}"`
                    : "No properties added yet."}
                </td>
              </tr>
            ) : (
              displayRows.map((row) => (
                <tr key={row.id} className="hover:bg-[#FAFBFD] transition-colors">
                  {/* Property Address */}
                  <td className="py-3.5 pr-4 font-['Poppins',sans-serif] font-normal text-[13.5px] text-[#0E2841] whitespace-nowrap">
                    {row.propertyAddress}
                  </td>

                  {/* Household */}
                  <td className="py-3.5 px-4 font-['Poppins',sans-serif] font-normal text-[13.5px] text-[#0E2841] whitespace-nowrap">
                    {row.household}
                  </td>

                  {/* FY Drop Down */}
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="relative inline-block w-[124px]">
                      <select
                        value={row.financialYear || "FY 2026"}
                        onChange={(e) => handleYearChange(row.id, e.target.value)}
                        style={{
                          backgroundImage: 'url("/images/ui/dropdown-chevron.svg")',
                          backgroundRepeat: "no-repeat",
                          backgroundPosition: "right 12px center",
                          backgroundSize: "12px 7px",
                        }}
                        className="w-full appearance-none bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-[8px] h-[36px] px-3 pr-8 text-[12.5px] text-[#334155] font-normal focus:outline-none focus:border-[#0E2841] focus:bg-white cursor-pointer transition-colors"
                      >
                        {getFyOptionsForRow(row.financialYear).map((fy) => (
                          <option key={fy} value={fy}>
                            {fy}
                          </option>
                        ))}
                      </select>
                    </div>
                  </td>

                  {/* Valuation Input with Auto-Save */}
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <input
                      type="text"
                      value={row.valuation || ""}
                      onChange={(e) => handleValuationChange(row.id, e.target.value)}
                      onBlur={() => handleValuationBlur(row.id)}
                      placeholder="Enter valuation"
                      className="w-[144px] bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-[8px] h-[36px] px-3 text-[12.5px] text-[#0E2841] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0E2841] focus:bg-white transition-colors"
                    />
                  </td>

                  {/* Market Rent Input with Auto-Save */}
                  <td className="py-3.5 pl-4 pr-0 w-[144px] whitespace-nowrap">
                    <input
                      type="text"
                      value={row.marketRent || ""}
                      onChange={(e) => handleRentChange(row.id, e.target.value)}
                      onBlur={() => handleRentBlur(row.id)}
                      placeholder="Enter market rent"
                      className="w-[144px] bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-[8px] h-[36px] px-3 text-[12.5px] text-[#0E2841] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0E2841] focus:bg-white transition-colors"
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
