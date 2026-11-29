"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

interface SearchCardProps {
  placeholder?: string;
  value?: string;
  onChange?: (val: string) => void;
  onSubmit?: (val: string) => void;
}

export default function SearchCard({
  placeholder = "Search household, property, loan...",
  value: controlledValue,
  onChange: controlledOnChange,
  onSubmit: controlledOnSubmit,
}: SearchCardProps) {
  const [internalQuery, setInternalQuery] = useState("");
  const router = useRouter();

  const isControlled = controlledValue !== undefined;
  const query = isControlled ? controlledValue : internalQuery;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (controlledOnChange) {
      controlledOnChange(val);
    }
    if (!isControlled) {
      setInternalQuery(val);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (controlledOnSubmit) {
      controlledOnSubmit(query);
    } else if (query.trim()) {
      router.push(`/household?search=${encodeURIComponent(query.trim())}`);
    } else {
      router.push("/household");
    }
  };

  return (
    <div className="bg-[#F7F9FB] border border-[rgba(0,0,0,0.05)] h-[100px] rounded-[16px] relative p-0 overflow-hidden w-full transition-all hover:border-[rgba(0,0,0,0.12)]">
      {/* Search Input styled strictly with Figma specs */}
      <form
        onSubmit={handleSearch}
        style={{
          width: "317px",
          height: "47px",
          top: "12px",
          left: "15px",
          borderRadius: "10px",
          borderWidth: "0.8px",
          borderStyle: "solid",
          opacity: 1,
        }}
        className="absolute bg-white border-[#EAEFF4] shadow-[0px_4px_16px_rgba(14,40,65,0.06),0px_1px_3px_rgba(14,40,65,0.03)] hover:border-[#D5DCE4] hover:shadow-[0px_6px_20px_rgba(14,40,65,0.08)] focus-within:border-[#0E2841] focus-within:shadow-[0px_6px_20px_rgba(14,40,65,0.1)] transition-all flex items-center px-[14px] gap-[10px] cursor-text max-w-[calc(100%-30px)] group"
      >
        <Search className="w-[18px] h-[18px] text-[#717B8A] stroke-[2.2] shrink-0 transition-colors group-focus-within:text-[#0E2841]" />
        <input
          type="text"
          value={query}
          onChange={handleChange}
          placeholder={placeholder}
          className="w-full bg-transparent font-['Poppins',sans-serif] text-[13.5px] font-normal text-[#1A1C1E] placeholder:text-[#717B8A] focus:outline-none"
        />
      </form>
    </div>
  );
}
