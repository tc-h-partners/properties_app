"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { ChevronDown, Check } from "lucide-react";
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
  searchQuery?: string;
  onPropertiesChange?: (properties: PropertyItem[]) => void;
}

const STORAGE_KEY = "cfo_dashboard_properties_table_v1";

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

export function getSavedPropertiesMap(): Record<string, Partial<PropertyItem>> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function savePropertiesMap(data: Record<string, Partial<PropertyItem>>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.error("Failed to save to localStorage:", err);
  }
}

export default function TotalPropertiesTable({
  totalCount = 62,
  properties,
  searchQuery = "",
  onPropertiesChange,
}: TotalPropertiesTableProps) {
  // Merge items with any existing saved values from localStorage
  const mergeWithSaved = useCallback((items: PropertyItem[]): PropertyItem[] => {
    const savedMap = getSavedPropertiesMap();
    return items.map((item) => {
      const saved =
        savedMap[item.id] ||
        savedMap[item.propertyAddress.trim().toLowerCase()];
      if (!saved) return item;
      return {
        ...item,
        financialYear: saved.financialYear ?? item.financialYear,
        valuation: saved.valuation !== undefined ? saved.valuation : item.valuation,
        marketRent:
          saved.marketRent !== undefined ? saved.marketRent : item.marketRent,
      };
    });
  }, []);

  // STRICT RULE: Only show latest 3 properties in the table
  const initialItems = mergeWithSaved(
    (properties && properties.length > 0 ? properties : DEFAULT_PROPERTIES).slice(
      0,
      3
    )
  );

  const [rows, setRows] = useState<PropertyItem[]>(initialItems);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const statusTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Sync rows whenever incoming properties change while maintaining saved entries
  useEffect(() => {
    const baseItems = (
      properties && properties.length > 0 ? properties : DEFAULT_PROPERTIES
    ).slice(0, 3);
    setRows(mergeWithSaved(baseItems));
  }, [properties, mergeWithSaved]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, []);

  // Core auto-save routine: updates localStorage and calls backend API if real ID exists
  const performAutoSave = useCallback(
    (updatedRows: PropertyItem[]) => {
      setSaveStatus("saving");

      // 1. Persist to localStorage
      const map = getSavedPropertiesMap();
      updatedRows.forEach((row) => {
        const data = {
          financialYear: row.financialYear,
          valuation: row.valuation,
          marketRent: row.marketRent,
        };
        map[row.id] = data;
        map[row.propertyAddress.trim().toLowerCase()] = data;
      });
      savePropertiesMap(map);

      // 2. If row has real backend householdId & propertyId, sync with API
      updatedRows.forEach((row) => {
        if (row.householdId && row.id && !row.id.startsWith("prop-")) {
          const valNum = parseNumeric(row.valuation);
          const rentNum = parseNumeric(row.marketRent);
          const payload: Record<string, any> = {};
          if (valNum !== undefined) payload.currentValuation = valNum;
          if (rentNum !== undefined) payload.weeklyRent = rentNum;
          if (Object.keys(payload).length > 0) {
            updatePropertyApi(row.householdId, row.id, payload).catch((err) =>
              console.error(`Failed to auto-save property ${row.id} to API:`, err)
            );
          }
        }
      });

      // 3. Inform parent component
      onPropertiesChange?.(updatedRows);

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("cfo-properties-autosaved", { detail: updatedRows })
        );
      }

      setSaveStatus("saved");

      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
      statusTimerRef.current = setTimeout(() => {
        setSaveStatus("idle");
      }, 2500);
    },
    [onPropertiesChange]
  );

  // Debounced auto-save for typing input fields (500ms delay)
  const scheduleAutoSave = useCallback(
    (updatedRows: PropertyItem[]) => {
      setSaveStatus("saving");
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        performAutoSave(updatedRows);
      }, 500);
    },
    [performAutoSave]
  );

  // Dropdown change handler (saves immediately)
  const handleYearChange = (id: string, newYear: string) => {
    const updated = rows.map((r) =>
      r.id === id ? { ...r, financialYear: newYear } : r
    );
    setRows(updated);
    performAutoSave(updated);
  };

  // Valuation input handler (debounced)
  const handleValuationChange = (id: string, newVal: string) => {
    const updated = rows.map((r) =>
      r.id === id ? { ...r, valuation: newVal } : r
    );
    setRows(updated);
    scheduleAutoSave(updated);
  };

  // Valuation blur handler (formats currency and commits immediately)
  const handleValuationBlur = (id: string) => {
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    const formatted = formatCurrency(row.valuation);
    if (formatted !== row.valuation && (formatted !== "" || row.valuation?.trim() !== "")) {
      const updated = rows.map((r) =>
        r.id === id ? { ...r, valuation: formatted || row.valuation } : r
      );
      setRows(updated);
      performAutoSave(updated);
    } else {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      performAutoSave(rows);
    }
  };

  // Market rent input handler (debounced)
  const handleRentChange = (id: string, newRent: string) => {
    const updated = rows.map((r) =>
      r.id === id ? { ...r, marketRent: newRent } : r
    );
    setRows(updated);
    scheduleAutoSave(updated);
  };

  // Market rent blur handler (formats currency and commits immediately)
  const handleRentBlur = (id: string) => {
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    const formatted = formatCurrency(row.marketRent);
    if (formatted !== row.marketRent && (formatted !== "" || row.marketRent?.trim() !== "")) {
      const updated = rows.map((r) =>
        r.id === id ? { ...r, marketRent: formatted || row.marketRent } : r
      );
      setRows(updated);
      performAutoSave(updated);
    } else {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      performAutoSave(rows);
    }
  };

  // Filter rows based on search input if present
  const displayRows = useMemo(() => {
    if (!searchQuery || !searchQuery.trim()) {
      return rows;
    }
    const q = searchQuery.toLowerCase().trim();
    return rows.filter(
      (r) =>
        r.propertyAddress.toLowerCase().includes(q) ||
        r.household.toLowerCase().includes(q) ||
        (r.financialYear && r.financialYear.toLowerCase().includes(q))
    );
  }, [rows, searchQuery]);

  return (
    <div className="mt-8">
      {/* Section Title with Auto-save Status Indicator */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-['Poppins',sans-serif] font-semibold text-[#0E2841] text-[20px] tracking-[-0.3px]">
          Total Properties ({totalCount})
        </h2>

        {/* Auto-save Status Pill */}
        <div className="flex items-center gap-2">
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
        </div>
      </div>

      {/* Table Card Container */}
      <div className="bg-white rounded-[16px] border border-[rgba(0,0,0,0.05)] shadow-[0_2px_8px_rgba(0,0,0,0.02)] p-6 overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[760px]">
          <thead>
            <tr className="border-b border-[#F1F5F9]">
              <th className="pb-3.5 pr-4 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8] whitespace-nowrap">
                <div className="flex items-center gap-1 cursor-pointer select-none hover:text-[#0E2841] transition-colors">
                  <span>Property Address</span>
                  <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                </div>
              </th>
              <th className="pb-3.5 px-4 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8] whitespace-nowrap">
                <div className="flex items-center gap-1 cursor-pointer select-none hover:text-[#0E2841] transition-colors">
                  <span>Household</span>
                  <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                </div>
              </th>
              <th className="pb-3.5 px-4 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8] whitespace-nowrap">
                <div className="flex items-center gap-1 cursor-pointer select-none hover:text-[#0E2841] transition-colors">
                  <span>FY Drop Down</span>
                  <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                </div>
              </th>
              <th className="pb-3.5 px-4 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8] whitespace-nowrap">
                <div className="flex items-center gap-1 cursor-pointer select-none hover:text-[#0E2841] transition-colors">
                  <span>Valuation</span>
                  <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                </div>
              </th>
              <th className="pb-3.5 pl-4 font-['Poppins',sans-serif] font-normal text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#8C9BA8] whitespace-nowrap">
                <div className="flex items-center gap-1 cursor-pointer select-none hover:text-[#0E2841] transition-colors">
                  <span>Market Rent</span>
                  <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                </div>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F8FAFC]">
            {displayRows.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-[14px] text-[#8C9BA8] font-['Poppins',sans-serif]">
                  No properties found matching &quot;{searchQuery}&quot;
                </td>
              </tr>
            ) : (
              displayRows.map((row) => (
                <tr key={row.id} className="hover:bg-[#FBFDFE] transition-colors">
                  {/* Property Address */}
                  <td className="py-4 pr-4 font-['Poppins',sans-serif] text-[14px] text-[#1A1C1E] whitespace-nowrap">
                    {row.propertyAddress}
                  </td>

                  {/* Household */}
                  <td className="py-4 px-4 font-['Poppins',sans-serif] font-medium text-[14px] text-[#1A1C1E] whitespace-nowrap">
                    {row.household}
                  </td>

                  {/* FY Drop Down */}
                  <td className="py-4 px-4 whitespace-nowrap">
                    <div className="relative inline-block w-[120px]">
                      <select
                        value={row.financialYear || "FY 2026"}
                        onChange={(e) => handleYearChange(row.id, e.target.value)}
                        className="w-full appearance-none bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-[8px] h-[38px] px-3 pr-7 text-[13px] text-[#4B5563] font-medium focus:outline-none focus:border-[#0E2841] cursor-pointer"
                      >
                        <option value="FY 2026">FY 2026</option>
                        <option value="FY 2025">FY 2025</option>
                        <option value="FY 2024">FY 2024</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-[#94A3B8] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </td>

                  {/* Valuation Input with Auto-Save */}
                  <td className="py-4 px-4 whitespace-nowrap">
                    <input
                      type="text"
                      value={row.valuation || ""}
                      onChange={(e) => handleValuationChange(row.id, e.target.value)}
                      onBlur={() => handleValuationBlur(row.id)}
                      placeholder="Enter valuation"
                      className="w-[145px] bg-[#FAFAFA] border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-[8px] h-[38px] px-3.5 text-[13px] text-[#1A1C1E] placeholder:text-[#A0AEC0] focus:outline-none focus:border-[#0E2841] focus:bg-white transition-colors"
                    />
                  </td>

                  {/* Market Rent Input with Auto-Save */}
                  <td className="py-4 pl-4 whitespace-nowrap">
                    <input
                      type="text"
                      value={row.marketRent || ""}
                      onChange={(e) => handleRentChange(row.id, e.target.value)}
                      onBlur={() => handleRentBlur(row.id)}
                      placeholder="Enter market rent"
                      className="w-[145px] bg-[#FAFAFA] border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-[8px] h-[38px] px-3.5 text-[13px] text-[#1A1C1E] placeholder:text-[#A0AEC0] focus:outline-none focus:border-[#0E2841] focus:bg-white transition-colors"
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
