"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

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
    <form
      onSubmit={handleSearch}
      className="bg-white border border-[#EAEFF4] shadow-[0px_4px_16px_rgba(14,40,65,0.06),0px_1px_3px_rgba(14,40,65,0.03)] hover:border-[#D5DCE4] hover:shadow-[0px_6px_20px_rgba(14,40,65,0.08)] focus-within:border-[#0E2841] focus-within:shadow-[0px_6px_20px_rgba(14,40,65,0.1)] transition-all flex items-center px-[16px] gap-[12px] cursor-text w-full sm:w-[310px] h-[46px] rounded-[12px]"
    >
      <img
        src="/images/ui/search-icon.png"
        alt=""
        aria-hidden="true"
        className="w-[20px] h-[20px] object-contain shrink-0 pointer-events-none opacity-75"
      />
      <input
        type="text"
        value={query}
        onChange={handleChange}
        placeholder={placeholder}
        className="w-full bg-transparent font-['Poppins',sans-serif] text-[13px] font-normal text-[#0E2841] placeholder:text-[#8C9BA8] focus:outline-none"
      />
    </form>
  );
}
