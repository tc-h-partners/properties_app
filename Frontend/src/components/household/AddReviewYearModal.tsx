"use client";

import React, { useState, useEffect, useRef } from "react";

interface AddReviewYearModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingYears: Set<string>;
  submitting: boolean;
  errorMsg: string;
  onAddYear: (year: number) => Promise<void> | void;
}

const FY_OPTIONS = Array.from({ length: 12 }, (_, idx) => {
  const endYear = 2028 - idx;
  const startYear = endYear - 1;
  return {
    year: endYear,
    label: `FY ${endYear} (1 July ${startYear} - 30 June ${endYear})`,
  };
});

export default function AddReviewYearModal({
  isOpen,
  onClose,
  existingYears,
  submitting,
  errorMsg,
  onAddYear,
}: AddReviewYearModalProps) {
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [localError, setLocalError] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedYear(null);
      setIsDropdownOpen(false);
      setLocalError("");
    }
  }, [isOpen]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    }
    if (isDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isDropdownOpen]);

  if (!isOpen) return null;

  const selectedOption = FY_OPTIONS.find((opt) => opt.year === selectedYear);
  const displayError = localError || errorMsg;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedYear) {
      setLocalError("Please select a financial year.");
      return;
    }
    if (existingYears.has(String(selectedYear))) {
      setLocalError(`Review workspace for ${selectedYear} already exists.`);
      return;
    }
    setLocalError("");
    await onAddYear(selectedYear);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="relative w-full max-w-[588px] sm:w-[588px] bg-white rounded-[16px] shadow-2xl border border-[#E9E9E9] px-6 sm:px-9 pt-8 pb-9 animate-in fade-in zoom-in-95 duration-150 font-['Poppins',sans-serif]">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="absolute top-5 right-5 w-[36px] h-[36px] rounded-full flex items-center justify-center hover:opacity-85 transition-opacity cursor-pointer disabled:opacity-50"
          aria-label="Close"
        >
          <img
            src="/images/ui/modal-close.svg"
            alt="Close"
            width={36}
            height={36}
            className="w-full h-full object-contain"
          />
        </button>

        {/* Modal Header */}
        <div className="text-center mb-8 pt-1">
          <h2 className="font-['Poppins',sans-serif] font-bold text-[24px] leading-none tracking-normal text-center text-[#0E2841] mb-3">
            Add New Year
          </h2>
          <p className="font-['Poppins',sans-serif] font-normal text-[16px] leading-none tracking-normal text-center text-[#BCBCBC]">
            Select a financial year to add to the review history.
          </p>
        </div>

        {displayError && (
          <div className="mb-4 p-3 rounded-[8px] bg-red-50 border border-red-200 text-red-600 text-[13px]">
            {displayError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-[30px]">
          {/* Section Heading */}
          <h3 className="font-['Poppins',sans-serif] font-semibold text-[20px] leading-none tracking-normal text-[#0E2841]">
            Entity Details
          </h3>

          {/* Financial Year Field */}
          <div className="relative" ref={dropdownRef}>
            <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-none tracking-normal text-[#0E2841] mb-3">
              Financial Year*
            </label>

            <button
              type="button"
              onClick={() => {
                setLocalError("");
                setIsDropdownOpen((prev) => !prev);
              }}
              className="w-full h-[48px] px-[14px] rounded-[12px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] flex items-center gap-3 text-left focus:outline-none focus:ring-2 focus:ring-[#0E2841]/20 transition-all cursor-pointer"
            >
              <img
                src="/images/ui/calendar-03.svg"
                alt=""
                aria-hidden="true"
                width={20}
                height={20}
                className="w-[20px] h-[20px] shrink-0 object-contain"
              />
              <span
                className={`font-['Poppins',sans-serif] font-medium text-[15px] leading-none tracking-normal truncate ${
                  selectedOption ? "text-[#1A1C1E]" : "text-[#BCBCBC]"
                }`}
              >
                {selectedOption
                  ? selectedOption.label
                  : "Fy (21 July 2025 - 30 June 2026)"}
              </span>
            </button>

            {isDropdownOpen && (
              <div className="absolute left-0 right-0 mt-2 max-h-[220px] overflow-y-auto bg-white rounded-[12px] shadow-xl border border-[#DEDEDE] z-50 py-1.5">
                {FY_OPTIONS.map((opt) => {
                  const isAdded = existingYears.has(String(opt.year));
                  const isSelected = selectedYear === opt.year;
                  return (
                    <button
                      key={opt.year}
                      type="button"
                      disabled={isAdded}
                      onClick={() => {
                        setSelectedYear(opt.year);
                        setLocalError("");
                        setIsDropdownOpen(false);
                      }}
                      className={`w-full px-4 py-2.5 text-left font-['Poppins',sans-serif] text-[14px] flex items-center justify-between transition-colors ${
                        isAdded
                          ? "text-[#BCBCBC] bg-[#F9FAFB] cursor-not-allowed"
                          : isSelected
                            ? "bg-[#0E2841] text-white font-medium cursor-pointer"
                            : "text-[#1A1C1E] hover:bg-[#F3F6FA] cursor-pointer"
                      }`}
                    >
                      <span>{opt.label}</span>
                      {isAdded && (
                        <span className="text-[11px] font-medium text-[#9CA3AF]">
                          Added
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Submit Button */}
          <div className="flex justify-center">
            <button
              type="submit"
              disabled={submitting}
              className="w-[335px] max-w-full h-[52px] bg-[#0E2841] hover:bg-[#153B5E] disabled:opacity-60 text-white font-['Poppins',sans-serif] font-semibold text-[14px] leading-none tracking-normal rounded-[8px] flex items-center justify-center transition-colors shadow-sm cursor-pointer"
            >
              {submitting ? "Adding Year..." : "Add Year"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
