"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { X, ChevronDown, Check } from "lucide-react";
import { DeleteIcon, DELETE_ICON_BTN_CLASS } from "@/components/ui/ActionIcons";
import DateInput, { normalizeToDmy, parseDmyDate } from "@/components/ui/DateInput";
import {
  DropdownOptionsSettings,
  fetchSystemSettingsApi,
  getCachedDropdownSettings,
  setCachedDropdownSettings,
  DEFAULT_LENDERS,
} from "@/lib/api";

function addYearsToDmy(dateStr: string, years: number): string {
  const normalized = normalizeToDmy(dateStr);
  const parsed = parseDmyDate(normalized);
  if (!parsed) return "";

  const targetYear = parsed.getFullYear() + years;
  const month = parsed.getMonth(); // 0-indexed
  let day = parsed.getDate();

  // Clamp Feb 29 on non-leap target years to Feb 28
  const maxDayInMonth = new Date(targetYear, month + 1, 0).getDate();
  if (day > maxDayInMonth) {
    day = maxDayInMonth;
  }

  return `${String(day).padStart(2, "0")}/${String(month + 1).padStart(
    2,
    "0"
  )}/${targetYear}`;
}

export interface NewLoanFormPayload {
  lender: string;
  property: string;
  loanReference: string;
  loanAmount?: string;
  balance: string;
  purpose: string;
  repaymentType: string;
  rateType: string;
  loanType: string;
  rate: string;
  offsetBalance: string;
  isTchLoan: boolean;
  settlementDate?: string;
  ioExpiry: string;
  fixedExpiry: string;
  maturityDate: string;
  security1: string;
  security2: string;
  security3: string;
  additionalSecurities?: string[];
}

export interface LoanModalInitialData {
  id?: string;
  lender: string;
  property?: string;
  loanReferences?: string;
  loanReference?: string;
  loanAmount?: string | number;
  rawLoanAmount?: string | number;
  balance?: string | number;
  purpose?: string;
  repayment?: string;
  repaymentType?: string;
  rateType?: string;
  loanType?: string;
  rate?: string;
  interestRate?: string | number;
  offsetBalance?: string | number;
  tchLoan?: "yes" | "No" | boolean;
  isTchLoan?: boolean;
  settlementDate?: string;
  rawSettlementDate?: string;
  ioExpiry?: string;
  fixedExpiry?: string;
  maturity?: string;
  maturityDate?: string;
  security1?: string;
  security2?: string;
  security3?: string;
  additionalSecurities?: string[];
}

interface AddLoanModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData?: LoanModalInitialData | null;
  onAddLoan?: (loan: NewLoanFormPayload) => Promise<void> | void;
  onUpdateLoan?: (
    loanId: string,
    loan: NewLoanFormPayload
  ) => Promise<void> | void;
  availableProperties?: string[];
}

function DatePickerField({
  label,
  required,
  value,
  onChange,
  placeholder = "dd-mm-yyyy",
}: {
  label: string;
  required?: boolean;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-[13px] leading-[18px] font-medium text-[#1A1C1E] mb-[6px] font-['Poppins',sans-serif]">
        {label} {required && <span className="text-[#9E9E9E]">*</span>}
      </label>
      <DateInput
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className="w-full h-[45.41px] px-[12px] py-[10px] rounded-[12px] text-[14px] focus:outline-none font-['Poppins',sans-serif]"
      />
    </div>
  );
}

export default function AddLoanModal({
  isOpen,
  onClose,
  initialData,
  onAddLoan,
  onUpdateLoan,
  availableProperties = [],
}: AddLoanModalProps) {
  const [dropdownSettings, setDropdownSettings] =
    useState<DropdownOptionsSettings>(getCachedDropdownSettings());

  const [lender, setLender] = useState("ANZ");
  const [isTchLoan, setIsTchLoan] = useState(true);
  const [loanReference, setLoanReference] = useState("");
  const [purpose, setPurpose] = useState("Owner Occupied");
  const [repayment, setRepayment] = useState("Principal & Interest");
  const [rateType1, setRateType1] = useState("Variable");
  const [rateType2, setRateType2] = useState("");
  const [loanAmount, setLoanAmount] = useState("");
  const [settlementDate, setSettlementDate] = useState("");
  const [ioExpiry, setIoExpiry] = useState("");
  const [fixedExpiry, setFixedExpiry] = useState("");
  const [maturityDate, setMaturityDate] = useState("");
  const [maturityManuallyEdited, setMaturityManuallyEdited] = useState(false);

  // Loan Allocation & Security
  const [security1, setSecurity1] = useState("");
  const [additionalSecurities, setAdditionalSecurities] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const freshSettings = getCachedDropdownSettings();
      setDropdownSettings(freshSettings);

      const rawLenders =
        freshSettings.lenders && freshSettings.lenders.length > 0
          ? freshSettings.lenders
          : DEFAULT_LENDERS;
      const sortedLenders = [...rawLenders].sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: "base" })
      );

      let isMounted = true;
      fetchSystemSettingsApi()
        .then((data) => {
          if (!isMounted || !data?.dropdowns) return;
          setCachedDropdownSettings(data.dropdowns);
          setDropdownSettings(data.dropdowns);
        })
        .catch(() => {
          // Keep cached lenders on network error
        });

      if (initialData) {
        // Edit mode
        setLender(initialData.lender || sortedLenders[0] || "ANZ");
        setIsTchLoan(
          initialData.isTchLoan !== undefined
            ? Boolean(initialData.isTchLoan)
            : initialData.tchLoan === "yes" || initialData.tchLoan === true
        );
        setLoanReference(
          initialData.loanReference || initialData.loanReferences || ""
        );
        setPurpose(initialData.purpose || "Owner Occupied");
        setRepayment(
          initialData.repayment ||
            initialData.repaymentType ||
            "Principal & Interest"
        );
        setRateType1(initialData.rateType || initialData.loanType || "Variable");
        const rawRateStr =
          initialData.rate !== undefined
            ? String(initialData.rate).replace(/[^0-9.]/g, "")
            : initialData.interestRate !== undefined
            ? String(initialData.interestRate).replace(/[^0-9.]/g, "")
            : "";
        setRateType2(rawRateStr && Number(rawRateStr) > 0 ? rawRateStr : "");

        const rawAmt =
          initialData.rawLoanAmount !== undefined && initialData.rawLoanAmount !== ""
            ? String(initialData.rawLoanAmount)
            : initialData.loanAmount !== undefined
            ? String(initialData.loanAmount).replace(/[^0-9.]/g, "")
            : initialData.balance !== undefined
            ? String(initialData.balance).replace(/[^0-9.]/g, "")
            : "";
        setLoanAmount(rawAmt && Number(rawAmt) > 0 ? rawAmt : "");

        const rawSett =
          initialData.settlementDate || initialData.rawSettlementDate || "";
        const normalizedSett = normalizeToDmy(rawSett);
        setSettlementDate(normalizedSett);

        const rawIo = initialData.ioExpiry === "----" ? "" : initialData.ioExpiry || "";
        setIoExpiry(normalizeToDmy(rawIo));

        const rawFixed =
          initialData.fixedExpiry === "----" ? "" : initialData.fixedExpiry || "";
        setFixedExpiry(normalizeToDmy(rawFixed));

        const rawMaturity =
          initialData.maturityDate || initialData.maturity || "";
        const normalizedMaturity = normalizeToDmy(rawMaturity);
        if (normalizedMaturity) {
          setMaturityDate(normalizedMaturity);
          setMaturityManuallyEdited(true);
        } else {
          setMaturityDate(
            normalizedSett ? addYearsToDmy(normalizedSett, 30) : ""
          );
          setMaturityManuallyEdited(false);
        }

        setSecurity1(
          initialData.security1 ||
            (availableProperties.length > 0 ? availableProperties[0] : "")
        );

        // Load additional securities
        const extras: string[] = [];
        if (
          Array.isArray(initialData.additionalSecurities) &&
          initialData.additionalSecurities.length > 0
        ) {
          extras.push(...initialData.additionalSecurities.filter(Boolean));
        } else {
          if (
            initialData.security2 &&
            initialData.security2 !== "----" &&
            initialData.security2 !== "None"
          ) {
            extras.push(initialData.security2);
          }
          if (
            initialData.security3 &&
            initialData.security3 !== "----" &&
            initialData.security3 !== "None"
          ) {
            extras.push(initialData.security3);
          }
        }
        setAdditionalSecurities(extras);
      } else {
        // Add mode
        setLender(sortedLenders[0] || "ANZ");
        setIsTchLoan(true);
        setLoanReference("");
        setPurpose("Owner Occupied");
        setRepayment("Principal & Interest");
        setRateType1("Variable");
        setRateType2("");
        setLoanAmount("");
        setSettlementDate("");
        setIoExpiry("");
        setFixedExpiry("");
        setMaturityDate("");
        setMaturityManuallyEdited(false);
        setSecurity1(
          availableProperties.length > 0 ? availableProperties[0] : ""
        );
        setAdditionalSecurities([]);
      }

      return () => {
        isMounted = false;
      };
    }
  }, [isOpen, initialData, availableProperties]);

  const lendersList = useMemo(() => {
    const raw =
      dropdownSettings.lenders && dropdownSettings.lenders.length > 0
        ? dropdownSettings.lenders
        : DEFAULT_LENDERS;
    const unique = Array.from(new Set(raw));
    if (lender && !unique.includes(lender)) {
      unique.push(lender);
    }
    return unique.sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" })
    );
  }, [dropdownSettings.lenders, lender]);

  if (!isOpen) return null;

  const defaultSecurity =
    security1.trim() ||
    availableProperties[0] ||
    "14 Bellevue Terrace, Paddington";

  const handleSettlementDateChange = (val: string) => {
    setSettlementDate(val);
    if (!maturityManuallyEdited || !maturityDate.trim()) {
      const autoMaturity = addYearsToDmy(val, 30);
      if (autoMaturity) {
        setMaturityDate(autoMaturity);
      } else if (!val.trim()) {
        setMaturityDate("");
      }
    }
  };

  const handleMaturityDateChange = (val: string) => {
    setMaturityDate(val);
    setMaturityManuallyEdited(val.trim().length > 0);
  };

  const handleAddSecurity = () => {
    const nextProp =
      availableProperties.find(
        (p) => p !== security1 && !additionalSecurities.includes(p)
      ) ||
      availableProperties[0] ||
      "";
    setAdditionalSecurities((prev) => [...prev, nextProp]);
  };

  const handleRemoveSecurity = (index: number) => {
    setAdditionalSecurities((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateSecurity = (index: number, value: string) => {
    setAdditionalSecurities((prev) => {
      const copy = [...prev];
      copy[index] = value;
      return copy;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lender.trim() || submitting) return;

    setSubmitting(true);
    try {
      const ref =
        loanReference.trim() ||
        `${lender.trim().slice(0, 3).toUpperCase()}${Math.floor(
          100000 + Math.random() * 900000
        )}`;

      const displaySettlementDate =
        normalizeToDmy(settlementDate) || settlementDate.trim() || "----";
      const displayIoExpiry =
        normalizeToDmy(ioExpiry) || ioExpiry.trim() || "----";
      const displayFixedExpiry =
        normalizeToDmy(fixedExpiry) || fixedExpiry.trim() || "----";
      const displayMaturityDate =
        normalizeToDmy(maturityDate) || maturityDate.trim() || "----";

      const cleanAmount = loanAmount.replace(/[^0-9.]/g, "");

      const payload: NewLoanFormPayload = {
        lender: lender.trim(),
        property: defaultSecurity,
        loanReference: ref,
        loanAmount: cleanAmount,
        balance: cleanAmount,
        purpose: purpose.trim() || "Owner Occupied",
        repaymentType: repayment.trim() || "Principal & Interest",
        rateType: rateType1.trim() || "Variable",
        loanType: rateType1.trim() || "Variable",
        rate: rateType2.replace(/[^0-9.]/g, ""),
        offsetBalance:
          initialData?.offsetBalance !== undefined
            ? String(initialData.offsetBalance)
            : "",
        isTchLoan,
        settlementDate: displaySettlementDate,
        ioExpiry: displayIoExpiry,
        fixedExpiry: displayFixedExpiry,
        maturityDate: displayMaturityDate,
        security1: defaultSecurity,
        security2: additionalSecurities[0] || "----",
        security3: additionalSecurities[1] || "----",
        additionalSecurities,
      };

      if (initialData?.id && onUpdateLoan) {
        await onUpdateLoan(initialData.id, payload);
      } else if (onAddLoan) {
        await onAddLoan(payload);
      }

      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs select-none">
      <div className="relative w-full max-w-[588px] sm:w-[588px] max-h-[92vh] overflow-y-auto bg-white rounded-[20px] shadow-2xl p-5 sm:px-[23px] sm:py-[28px] animate-in fade-in zoom-in-95 duration-150">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-[16px] right-[18px] w-[36px] h-[36px] rounded-full flex items-center justify-center hover:opacity-85 transition-opacity cursor-pointer"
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

        {/* Header */}
        <div className="text-center mb-[22px]">
          <h2 className="text-[20px] font-bold leading-none tracking-normal text-[#0E2841] font-['Poppins',sans-serif]">
            {initialData ? "Edit Loan Facility" : "Add Loan Facility"}
          </h2>
          <p className="text-[16px] text-[#BCBCBC] font-normal leading-none tracking-normal mt-2.5 font-['Poppins',sans-serif]">
            {initialData
              ? "Update mortgage or investment loan facility details for this household."
              : "Create a new client/family profile and begin setup."}
          </p>
        </div>

        {/* Form Fields matching exact Figma 542px width, 68px row height, 20px column gap */}
        <form onSubmit={handleSubmit} className="space-y-[18px]">
          {/* Row 1: Lender * (Dropdown) & TC&H Loan * (Checkbox with text) */}
          <div className="grid grid-cols-2 gap-[20px]">
            <div>
              <div className="flex items-center justify-between mb-[6px]">
                <label className="block text-[13px] leading-[18px] font-medium text-[#1A1C1E] font-['Poppins',sans-serif]">
                  Lender <span className="text-[#9E9E9E]">*</span>
                </label>
                <Link
                  href="/settings?tab=dropdowns"
                  onClick={onClose}
                  className="text-[11.5px] text-[#07315B] hover:underline font-normal font-['Poppins',sans-serif]"
                >
                  Options
                </Link>
              </div>
              <div className="relative">
                <select
                  value={lender}
                  onChange={(e) => setLender(e.target.value)}
                  className="w-full h-[45.41px] px-[12px] py-[10px] pr-9 rounded-[12px] text-[14px] focus:outline-none appearance-none cursor-pointer font-['Poppins',sans-serif]"
                >
                  {lendersList.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[13px] leading-[18px] font-medium text-[#1A1C1E] mb-[6px] font-['Poppins',sans-serif]">
                TC&amp;H Loan <span className="text-[#9E9E9E]">*</span>
              </label>
              <div
                onClick={() => setIsTchLoan(!isTchLoan)}
                className="input-global w-full h-[45.41px] px-[12px] py-[10px] rounded-[12px] flex items-center gap-[9.55px] cursor-pointer select-none hover:border-[#C7C7C7] transition-colors"
                title="Toggle TC&H Loan"
              >
                <div
                  className={`w-[18px] h-[18px] rounded-[4px] border flex items-center justify-center transition-colors shrink-0 ${
                    isTchLoan
                      ? "bg-[#071E36] border-[#071E36] text-white"
                      : "border-[#D1D5DB] bg-white"
                  }`}
                >
                  {isTchLoan && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>
                <span
                  className={`text-[14px] font-normal font-['Poppins',sans-serif] truncate ${
                    isTchLoan ? "text-black" : "text-[#BCBCBC]"
                  }`}
                >
                  {isTchLoan ? "yes this loan written...." : "No"}
                </span>
              </div>
            </div>
          </div>

          {/* Row 2: Loan Reference * & Purpose * (Dropdown) */}
          <div className="grid grid-cols-2 gap-[20px]">
            <div>
              <label className="block text-[13px] leading-[18px] font-medium text-[#1A1C1E] mb-[6px] font-['Poppins',sans-serif]">
                Loan Reference <span className="text-[#9E9E9E]">*</span>
              </label>
              <input
                type="text"
                value={loanReference}
                onChange={(e) => setLoanReference(e.target.value)}
                placeholder="select State"
                className="w-full h-[45.41px] px-[12px] py-[10px] rounded-[12px] text-[14px] focus:outline-none font-['Poppins',sans-serif]"
              />
            </div>

            <div>
              <label className="block text-[13px] leading-[18px] font-medium text-[#1A1C1E] mb-[6px] font-['Poppins',sans-serif]">
                Purpose <span className="text-[#9E9E9E]">*</span>
              </label>
              <div className="relative">
                <select
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="w-full h-[45.41px] px-[12px] py-[10px] pr-9 rounded-[12px] text-[14px] focus:outline-none appearance-none cursor-pointer font-['Poppins',sans-serif]"
                >
                  <option value="owner">owner</option>
                  <option value="Owner Occupied">Owner Occupied</option>
                  <option value="Investment">Investment</option>
                  <option value="Commercial">Commercial</option>
                </select>
              </div>
            </div>
          </div>

          {/* Row 3: Repayment * (Dropdown) & Rate Type * (Dropdown) */}
          <div className="grid grid-cols-2 gap-[20px]">
            <div>
              <label className="block text-[13px] leading-[18px] font-medium text-[#1A1C1E] mb-[6px] font-['Poppins',sans-serif]">
                Repayment <span className="text-[#9E9E9E]">*</span>
              </label>
              <div className="relative">
                <select
                  value={repayment}
                  onChange={(e) => setRepayment(e.target.value)}
                  className="w-full h-[45.41px] px-[12px] py-[10px] pr-9 rounded-[12px] text-[14px] focus:outline-none appearance-none cursor-pointer font-['Poppins',sans-serif]"
                >
                  <option value="Principal interest">Principal interest</option>
                  <option value="Principal & Interest">Principal & Interest</option>
                  <option value="Interest only">Interest only</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[13px] leading-[18px] font-medium text-[#1A1C1E] mb-[6px] font-['Poppins',sans-serif]">
                Rate Type <span className="text-[#9E9E9E]">*</span>
              </label>
              <div className="relative">
                <select
                  value={rateType1}
                  onChange={(e) => setRateType1(e.target.value)}
                  className="w-full h-[45.41px] px-[12px] py-[10px] pr-9 rounded-[12px] text-[14px] focus:outline-none appearance-none cursor-pointer font-['Poppins',sans-serif]"
                >
                  <option value="owner">owner</option>
                  <option value="Variable">Variable</option>
                  <option value="Fixed">Fixed</option>
                  <option value="Split">Split</option>
                </select>
              </div>
            </div>
          </div>

          {/* Row 4: Loan Amount ($) * & Interest Rate (%) * */}
          <div className="grid grid-cols-2 gap-[20px]">
            <div>
              <label className="block text-[13px] leading-[18px] font-medium text-[#1A1C1E] mb-[6px] font-['Poppins',sans-serif]">
                Loan Amount ($) <span className="text-[#9E9E9E]">*</span>
              </label>
              <input
                type="text"
                value={loanAmount}
                onChange={(e) => setLoanAmount(e.target.value)}
                placeholder="Variable"
                className="w-full h-[45.41px] px-[12px] py-[10px] rounded-[12px] text-[14px] focus:outline-none font-['Poppins',sans-serif]"
              />
            </div>

            <div>
              <label className="block text-[13px] leading-[18px] font-medium text-[#1A1C1E] mb-[6px] font-['Poppins',sans-serif]">
                Interest Rate (%) <span className="text-[#9E9E9E]">*</span>
              </label>
              <input
                type="text"
                value={rateType2}
                onChange={(e) => setRateType2(e.target.value)}
                placeholder="e.g 5.34"
                className="w-full h-[45.41px] px-[12px] py-[10px] rounded-[12px] text-[14px] focus:outline-none font-['Poppins',sans-serif]"
              />
            </div>
          </div>

          {/* Row 5: Settlement Date * & IO Expiry * */}
          <div className="grid grid-cols-2 gap-[20px]">
            <DatePickerField
              label="Settlement Date"
              required
              value={settlementDate}
              onChange={handleSettlementDateChange}
              placeholder="dd-mm-yyyy"
            />
            <DatePickerField
              label="IO Expiry"
              required
              value={ioExpiry}
              onChange={setIoExpiry}
              placeholder="dd-mm-yyyy"
            />
          </div>

          {/* Row 6: Fixed Expiry & Maturity Date */}
          <div className="grid grid-cols-2 gap-[20px]">
            <DatePickerField
              label="Fixed Expiry"
              value={fixedExpiry}
              onChange={setFixedExpiry}
              placeholder="dd-mm-yyyy"
            />
            <DatePickerField
              label="Maturity Date"
              value={maturityDate}
              onChange={handleMaturityDateChange}
              placeholder="dd-mm-yyyy"
            />
          </div>

          {/* Row 7: Loan Allocation & Security (Matching Figma Screenshot) */}
          <div className="pt-[2px]">
            <p className="text-[11.5px] font-medium text-[#9E9E9E] mb-[6px] font-['Poppins',sans-serif]">
              Loan Allocation &amp; Security
            </p>
            <div className="border border-[#E6E8EC] rounded-[10px] p-[14px] bg-[#FCFCFD] space-y-[12px]">
              {/* Primary Security: Security 1 * */}
              <div>
                <label className="block text-[12px] leading-[16px] font-medium text-[#1A1C1E] mb-[6px] font-['Poppins',sans-serif]">
                  Security 1 <span className="text-[#9E9E9E]">*</span>
                </label>
                <div className="relative">
                  {availableProperties.length > 0 ? (
                    <select
                      value={security1 || availableProperties[0]}
                      onChange={(e) => setSecurity1(e.target.value)}
                      className="w-full h-[45.41px] px-[12px] py-[10px] pr-9 rounded-[12px] text-[14px] focus:outline-none appearance-none cursor-pointer font-['Poppins',sans-serif]"
                    >
                      {availableProperties.map((addr) => (
                        <option key={addr} value={addr}>
                          {addr}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={security1}
                      onChange={(e) => setSecurity1(e.target.value)}
                      placeholder="14 Bellevue Terrace, Paddington"
                      className="w-full h-[45.41px] px-[12px] py-[10px] pr-9 rounded-[12px] text-[14px] focus:outline-none font-['Poppins',sans-serif]"
                    />
                  )}
                </div>
              </div>

              {/* Dynamic Additional Securities */}
              {additionalSecurities.map((sec, idx) => (
                <div key={`extra-sec-${idx}`} className="flex items-center gap-2">
                  <div className="flex-1">
                    <label className="block text-[12px] leading-[16px] font-medium text-[#1A1C1E] mb-[6px] font-['Poppins',sans-serif]">
                      Security {idx + 2} (Optional)
                    </label>
                    <div className="relative">
                      {availableProperties.length > 0 ? (
                        <select
                          value={sec}
                          onChange={(e) => handleUpdateSecurity(idx, e.target.value)}
                          className="w-full h-[45.41px] px-[12px] py-[10px] pr-9 rounded-[12px] text-[14px] focus:outline-none appearance-none cursor-pointer font-['Poppins',sans-serif]"
                        >
                          {availableProperties.map((addr) => (
                            <option key={addr} value={addr}>
                              {addr}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={sec}
                          onChange={(e) => handleUpdateSecurity(idx, e.target.value)}
                          placeholder="Property Address"
                          className="w-full h-[45.41px] px-[12px] py-[10px] rounded-[12px] text-[14px] focus:outline-none font-['Poppins',sans-serif]"
                        />
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveSecurity(idx)}
                    className={`mt-5 ${DELETE_ICON_BTN_CLASS}`}
                    title="Remove Security"
                  >
                    <DeleteIcon />
                  </button>
                </div>
              ))}

              {/* + Add Security Button */}
              <div className="pt-[2px]">
                <button
                  type="button"
                  onClick={handleAddSecurity}
                  className="text-[12px] font-semibold text-[#1A1C1E] hover:text-[#0E2841] transition-colors cursor-pointer flex items-center gap-1.5 font-['Poppins',sans-serif]"
                >
                  <span>+ Add Security</span>
                </button>
              </div>
            </div>
          </div>

          {/* Centered Add / Save Loan Button */}
          <div className="pt-[6px] flex justify-center">
            <button
              type="submit"
              disabled={submitting}
              className="w-[335px] max-w-full h-[48px] bg-[#0E2841] hover:bg-[#153B5E] disabled:opacity-50 text-white font-['Poppins',sans-serif] font-semibold text-[14px] leading-[100%] tracking-[0px] rounded-[8px] flex items-center justify-center transition-colors shadow-sm cursor-pointer"
            >
              {submitting
                ? initialData
                  ? "Saving Changes..."
                  : "Saving Loan..."
                : initialData
                ? "Save Changes"
                : "Add Loan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
