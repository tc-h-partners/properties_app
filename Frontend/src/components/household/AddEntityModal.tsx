"use client";

import React, { useState, useEffect, useMemo } from "react";
import DateInput, { normalizeToDmy } from "@/components/ui/DateInput";
import {
  DEFAULT_DROPDOWN_SETTINGS,
  DropdownOptionsSettings,
  fetchSystemSettingsApi,
  getCachedDropdownSettings,
  setCachedDropdownSettings,
} from "@/lib/api";

export interface EntityFormData {
  name: string;
  type: string;
  abn: string;
  email: string;
  phone: string;
  regDate: string;
  category?: "Individual" | "Entity";
}

export interface EntityModalInitialData {
  id?: string;
  name: string;
  type?: string;
  rawType?: string;
  abn?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  regDate?: string;
  rawDate?: string;
  category?: "Individual" | "Entity";
}

interface AddEntityModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData?: EntityModalInitialData | null;
  onAddEntity?: (entity: EntityFormData) => Promise<void> | void;
  onUpdateEntity?: (
    entityId: string,
    entity: EntityFormData
  ) => Promise<void> | void;
}

export default function AddEntityModal({
  isOpen,
  onClose,
  initialData,
  onAddEntity,
  onUpdateEntity,
}: AddEntityModalProps) {
  const isEdit = Boolean(initialData?.id);
  const [dropdownSettings, setDropdownSettings] =
    useState<DropdownOptionsSettings>(getCachedDropdownSettings());
  const [category, setCategory] = useState<"Individual" | "Entity">(
    "Individual"
  );
  const [name, setName] = useState("");
  const [type, setType] = useState(
    DEFAULT_DROPDOWN_SETTINGS.entityTypes?.[0] || "Company"
  );
  const [abn, setAbn] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [regDate, setRegDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const entityTypeOptions = useMemo(() => {
    const configured =
      dropdownSettings.entityTypes && dropdownSettings.entityTypes.length > 0
        ? dropdownSettings.entityTypes
        : DEFAULT_DROPDOWN_SETTINGS.entityTypes || [
            "Company",
            "Partnership",
            "Trust",
            "Individual",
            "SMSF",
          ];
    const list = [...configured];
    // Preserve existing entity's type if it is not in the current settings list
    if (type && !list.includes(type) && type !== "Individual") {
      list.push(type);
    }
    return list;
  }, [dropdownSettings.entityTypes, type]);

  // Listen for live dropdown settings updates from Global Settings
  useEffect(() => {
    const handleDropdownsChanged = (e: Event) => {
      const detail = (e as CustomEvent<DropdownOptionsSettings>).detail;
      if (detail) {
        setDropdownSettings(detail);
      } else {
        setDropdownSettings(getCachedDropdownSettings());
      }
    };
    window.addEventListener("picfo-dropdowns-changed", handleDropdownsChanged);
    return () =>
      window.removeEventListener(
        "picfo-dropdowns-changed",
        handleDropdownsChanged
      );
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const freshSettings = getCachedDropdownSettings();
    setDropdownSettings(freshSettings);

    const availableTypes =
      freshSettings.entityTypes && freshSettings.entityTypes.length > 0
        ? freshSettings.entityTypes
        : DEFAULT_DROPDOWN_SETTINGS.entityTypes || ["Company"];
    const defaultEntityType =
      availableTypes.find((t) => t.toLowerCase() !== "individual") ||
      availableTypes[0] ||
      "Company";

    // Also fetch latest Global Settings from backend in case cache is stale
    let isMounted = true;
    fetchSystemSettingsApi()
      .then((data) => {
        if (!isMounted || !data?.dropdowns) return;
        setCachedDropdownSettings(data.dropdowns);
        setDropdownSettings(data.dropdowns);
      })
      .catch(() => {
        // Ignore network errors and keep cached/default dropdown options
      });

    if (initialData) {
      const initialType = initialData.rawType || initialData.type || "";
      const initialCategory: "Individual" | "Entity" =
        initialData.category ||
        (initialType.trim().toLowerCase() === "individual"
          ? "Individual"
          : "Entity");
      setName(initialData.name || "");
      setCategory(initialCategory);
      setType(
        initialCategory === "Individual"
          ? defaultEntityType
          : initialType || defaultEntityType
      );
      setAbn(initialData.abn && initialData.abn !== "-" ? initialData.abn : "");
      setEmail(
        initialData.email && initialData.email !== "-" ? initialData.email : ""
      );
      setPhone(
        initialData.phone && initialData.phone !== "-"
          ? initialData.phone
          : initialData.mobile && initialData.mobile !== "-"
          ? initialData.mobile
          : ""
      );
      const rawD = initialData.rawDate || initialData.regDate || "";
      setRegDate(normalizeToDmy(rawD));
    } else {
      setName("");
      setCategory("Individual");
      setType(defaultEntityType);
      setAbn("");
      setEmail("");
      setPhone("");
      setRegDate("");
    }

    return () => {
      isMounted = false;
    };
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const isIndividual = category === "Individual";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !regDate.trim() || submitting) {
      return;
    }
    if (isIndividual && (!email.trim() || !phone.trim())) {
      return;
    }

    setSubmitting(true);
    try {
      const payload: EntityFormData = {
        name: name.trim(),
        type: isIndividual ? "Individual" : type,
        abn: isIndividual ? "-" : abn.trim() || "-",
        email: isIndividual ? email.trim() : "",
        phone: isIndividual ? phone.trim() : "",
        regDate: normalizeToDmy(regDate.trim()) || regDate.trim(),
        category,
      };

      if (isEdit && initialData?.id && onUpdateEntity) {
        await onUpdateEntity(initialData.id, payload);
      } else if (onAddEntity) {
        await onAddEntity(payload);
      }

      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const titleText = isEdit
    ? isIndividual
      ? "Edit Individual"
      : "Edit Entity"
    : "Add New Entity";

  const subtitleText = isEdit
    ? "Update client / entity details and review record"
    : "Starting a brand-new client review record";

  const buttonText = submitting
    ? "Saving..."
    : isEdit
    ? "Save Changes"
    : "Create & Proceed to Setup";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs select-none">
      <div className="relative w-full max-w-[588px] sm:w-[588px] max-h-[95vh] bg-white rounded-[16px] shadow-2xl border border-[#E9E9E9] overflow-y-auto p-6 sm:p-9 animate-in fade-in zoom-in-95 duration-150 flex flex-col justify-between">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 w-[36px] h-[36px] rounded-full flex items-center justify-center hover:opacity-85 transition-opacity cursor-pointer"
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
        <div className="text-center mb-6 pt-1">
          <h2 className="text-[24px] font-bold text-[#0E2841] leading-none tracking-normal mb-2.5 font-['Poppins',sans-serif]">
            {titleText}
          </h2>
          <p className="text-[16px] text-[#BCBCBC] font-normal leading-none tracking-normal font-['Poppins',sans-serif]">
            {subtitleText}
          </p>
        </div>

        {/* Category Switcher: Individual (default) | Entity */}
        <div className="mx-auto w-full sm:w-fit bg-[#F7F8FA] p-[6px] rounded-[14px] flex items-center gap-[10px] mb-6">
          <button
            type="button"
            onClick={() => setCategory("Individual")}
            className={`flex-1 sm:flex-none sm:w-[213px] h-[37px] px-[20px] py-[8px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[1.4] tracking-[-0.02em] text-center flex items-center justify-center gap-[10px] transition-all cursor-pointer ${
              isIndividual
                ? "bg-white text-[#07315B] shadow-[0px_1px_3px_rgba(14,40,65,0.06)]"
                : "text-[#1A1C1E] hover:text-[#07315B]"
            }`}
          >
            Individual
          </button>
          <button
            type="button"
            onClick={() => setCategory("Entity")}
            className={`flex-1 sm:flex-none sm:w-[213px] h-[37px] px-[20px] py-[8px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[1.4] tracking-[-0.02em] text-center flex items-center justify-center gap-[10px] transition-all cursor-pointer ${
              !isIndividual
                ? "bg-white text-[#07315B] shadow-[0px_1px_3px_rgba(14,40,65,0.06)]"
                : "text-[#1A1C1E] hover:text-[#07315B]"
            }`}
          >
            Entity
          </button>
        </div>

        {/* Section Title */}
        <div className="mb-4 flex items-center gap-[5px]">
          <h3 className="text-[20px] font-semibold text-[#0E2841] leading-none tracking-normal font-['Poppins',sans-serif]">
            {isIndividual ? "Individual Details" : "Entity Details"}
          </h3>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div>
              <label className="block text-[15px] font-medium leading-none tracking-normal text-[#1A1C1E] mb-2.5 font-['Poppins',sans-serif]">
                Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Abel Summers"
                className="w-full h-[48px] px-[12px] py-[10px] rounded-[12px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] font-['Poppins',sans-serif] font-medium text-[15px] leading-none tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] focus:outline-none focus:ring-2 focus:ring-[#0E2841]/20 transition-all"
              />
            </div>

            {!isIndividual && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[15px] font-medium leading-none tracking-normal text-[#1A1C1E] mb-2.5 font-['Poppins',sans-serif]">
                    Entity Type *
                  </label>
                  <div className="relative">
                    <select
                      required
                      value={type}
                      onChange={(e) => setType(e.target.value)}
                      className="w-full h-[48px] px-[12px] py-[10px] pr-10 rounded-[12px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] font-['Poppins',sans-serif] font-medium text-[15px] leading-none tracking-normal text-[#1A1C1E] focus:outline-none focus:ring-2 focus:ring-[#0E2841]/20 transition-all appearance-none cursor-pointer"
                    >
                      {entityTypeOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[15px] font-medium leading-none tracking-normal text-[#1A1C1E] mb-2.5 font-['Poppins',sans-serif]">
                    ABN / ACN *
                  </label>
                  <input
                    type="text"
                    value={abn}
                    onChange={(e) => setAbn(e.target.value)}
                    placeholder="e.g. 64 901 823 441"
                    className="w-full h-[48px] px-[12px] py-[10px] rounded-[12px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] font-['Poppins',sans-serif] font-medium text-[15px] leading-none tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] focus:outline-none focus:ring-2 focus:ring-[#0E2841]/20 transition-all"
                  />
                </div>
              </div>
            )}

            {isIndividual && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[15px] font-medium leading-none tracking-normal text-[#1A1C1E] mb-2.5 font-['Poppins',sans-serif]">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter email address"
                    className="w-full h-[48px] px-[12px] py-[10px] rounded-[12px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] font-['Poppins',sans-serif] font-medium text-[15px] leading-none tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] focus:outline-none focus:ring-2 focus:ring-[#0E2841]/20 transition-all"
                  />
                </div>

                <div>
                  <label className="block text-[15px] font-medium leading-none tracking-normal text-[#1A1C1E] mb-2.5 font-['Poppins',sans-serif]">
                    Phone Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="5985554445"
                    className="w-full h-[48px] px-[12px] py-[10px] rounded-[12px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] font-['Poppins',sans-serif] font-medium text-[15px] leading-none tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] focus:outline-none focus:ring-2 focus:ring-[#0E2841]/20 transition-all"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[15px] font-medium leading-none tracking-normal text-[#1A1C1E] mb-2.5 font-['Poppins',sans-serif]">
                {isIndividual ? "DOB" : "Registration Date"} *
              </label>
              <DateInput
                required
                maxToday
                value={regDate}
                onChange={setRegDate}
                placeholder="dd-mm-yyyy"
                className="w-full h-[48px] px-[12px] py-[10px] rounded-[12px] bg-[#F9F9F9] border-[1.19px] border-[#DEDEDE] font-['Poppins',sans-serif] font-medium text-[15px] leading-none tracking-normal text-[#1A1C1E] placeholder:text-[#BCBCBC] focus:outline-none focus:ring-2 focus:ring-[#0E2841]/20 transition-all"
              />
            </div>
          </div>

          <div className="pt-3 flex justify-center">
            <button
              type="submit"
              disabled={submitting}
              className="w-[335px] max-w-full h-[52px] bg-[#0E2841] hover:bg-[#153B5E] disabled:opacity-60 text-white font-['Poppins',sans-serif] font-semibold text-[14px] leading-none tracking-normal rounded-[8px] flex items-center justify-center transition-colors shadow-sm cursor-pointer"
            >
              {buttonText}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
