"use client";

import React, { useEffect, useRef } from "react";

/**
 * Converts any stored date string (ISO YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, DD-MM-YY, etc.)
 * into a clean DD/MM/YYYY display string for typed date inputs.
 */
export function normalizeToDmy(dateStr?: string | null): string {
  if (!dateStr) return "";
  const trimmed = String(dateStr).trim().replace(/^["']|["']$/g, "").trim();
  if (!trimmed || trimmed === "-" || trimmed === "---" || trimmed === "----" || trimmed === "N/A") {
    return "";
  }

  // ISO YYYY-MM-DD (optionally with time)
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
  }

  // DD/MM/YYYY or D/M/YYYY or DD-MM-YYYY or DD.MM.YYYY or 2-digit year
  const dmyMatch = trimmed.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})(?:\s.*)?$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, "0");
    const month = dmyMatch[2].padStart(2, "0");
    let year = dmyMatch[3];
    if (year.length === 2) {
      const yrNum = parseInt(year, 10);
      year = yrNum > 30 ? `19${year}` : `20${year}`;
    }
    return `${day}/${month}/${year}`;
  }

  // Fallback JS Date parse
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    const day = String(parsed.getDate()).padStart(2, "0");
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const year = String(parsed.getFullYear());
    return `${day}/${month}/${year}`;
  }

  return trimmed;
}

/**
 * Validates a DD/MM/YYYY string and returns a valid Date object (or null if incomplete/invalid).
 */
export function parseDmyDate(val: string): Date | null {
  const trimmed = val.trim();
  const match = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;

  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);

  if (year < 1900 || year > 2100) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;

  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/**
 * Formats user typing into DD/MM/YYYY without fighting backspace.
 * Handles:
 *  - Typing digits continuously: "24102026" -> "24/10/2026"
 *  - Typing with slashes or dashes: "5/4/2026" or "5-4-2026" -> "05/04/2026"
 *  - Pasting ISO dates: "2026-10-24" -> "24/10/2026"
 */
export function formatTypedDateInput(raw: string, prevValue: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  // Handle pasted ISO date (YYYY-MM-DD)
  const isoPaste = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (isoPaste) {
    return `${isoPaste[3].padStart(2, "0")}/${isoPaste[2].padStart(2, "0")}/${isoPaste[1]}`;
  }

  const isDeleting = raw.length < prevValue.length;

  // Allow user to type separator "/" or "-" after a single-digit day or month (e.g. "5/" -> "05/")
  if (!isDeleting && /[\/\-]$/.test(raw)) {
    const normalized = raw.replace(/-/g, "/");
    const singleDay = normalized.match(/^(\d)\/$/);
    if (singleDay) return `0${singleDay[1]}/`;

    const singleMonth = normalized.match(/^(\d{2})\/(\d)\/$/);
    if (singleMonth) return `${singleMonth[1]}/0${singleMonth[2]}/`;

    // If they typed "/" right after 2 digits or 4 digits, keep it cleanly
    const twoDay = normalized.match(/^(\d{2})\/$/);
    if (twoDay) return `${twoDay[1]}/`;

    const twoMonth = normalized.match(/^(\d{2})\/(\d{2})\/$/);
    if (twoMonth) return `${twoMonth[1]}/${twoMonth[2]}/`;
  }

  // Strip everything except digits
  const digits = raw.replace(/\D/g, "").slice(0, 8);

  if (digits.length <= 2) {
    return digits;
  }
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export interface DateInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  /** If true, prevents dates after today via HTML5 custom validity */
  maxToday?: boolean;
  className?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}

export default function DateInput({
  value,
  onChange,
  placeholder = "dd-mm-yyyy",
  required = false,
  maxToday = false,
  className = "",
  disabled = false,
  id,
  name,
  onKeyDown,
}: DateInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const validateValue = (val: string): string => {
    const trimmed = val.trim();
    if (!trimmed) {
      return required ? "Please enter a date (DD/MM/YYYY)." : "";
    }
    const parsed = parseDmyDate(trimmed);
    if (!parsed) {
      return "Please enter a valid date in DD/MM/YYYY format.";
    }
    if (maxToday) {
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      if (parsed.getTime() > today.getTime()) {
        return "Date cannot be in the future.";
      }
    }
    return "";
  };

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.setCustomValidity(validateValue(value));
    }
  }, [value, required, maxToday]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatTypedDateInput(e.target.value, value);
    onChange(formatted);
    if (inputRef.current) {
      inputRef.current.setCustomValidity(validateValue(formatted));
    }
  };

  const handleBlur = () => {
    if (!inputRef.current) return;
    inputRef.current.setCustomValidity(validateValue(value));
  };

  const handleInvalid = (e: React.InvalidEvent<HTMLInputElement>) => {
    const msg = validateValue(value);
    if (msg) {
      e.currentTarget.setCustomValidity(msg);
    }
  };

  return (
    <input
      ref={inputRef}
      id={id}
      name={name}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={10}
      required={required}
      disabled={disabled}
      value={value}
      onChange={handleChange}
      onBlur={handleBlur}
      onInvalid={handleInvalid}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      className={`date-input-with-icon ${className}`.trim()}
    />
  );
}
