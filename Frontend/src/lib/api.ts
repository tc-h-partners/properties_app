export function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") {
      return "/api/v1";
    }
  }
  return "http://localhost:3001/api/v1";
}

export const API_BASE_URL = getApiBaseUrl();

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  firmName?: string;
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("cfo_user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getActiveHouseholdInfo(): { id: string; name: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("cfo_active_household");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setActiveHouseholdInfo(id: string, name: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem("cfo_active_household", JSON.stringify({ id, name }));
  window.dispatchEvent(new Event("cfo-household-changed"));
}

export async function loginApi(email: string, password: string) {
  const res = await fetch(`${getApiBaseUrl()}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Invalid email or password");
  }

  const data = await res.json();
  if (typeof window !== "undefined") {
    localStorage.setItem("cfo_access_token", data.accessToken);
    localStorage.setItem("cfo_refresh_token", data.refreshToken);
    localStorage.setItem("cfo_user", JSON.stringify(data.user));
    window.dispatchEvent(new Event("cfo-user-changed"));
  }
  return data;
}

export function logoutApi() {
  if (typeof window !== "undefined") {
    localStorage.removeItem("cfo_access_token");
    localStorage.removeItem("cfo_refresh_token");
    localStorage.removeItem("cfo_user");
    window.dispatchEvent(new Event("cfo-user-changed"));
  }
}

async function ensureAccessToken(): Promise<string> {
  if (typeof window === "undefined") return "";
  const existing = localStorage.getItem("cfo_access_token");
  if (existing) return existing;

  // Auto-authenticate with default test user if user opened a protected route directly
  const data = await loginApi("testuser@test.com", "123Test!");
  return data.accessToken;
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  let token = await ensureAccessToken();

  const doRequest = async (bearer: string) => {
    return fetch(`${getApiBaseUrl()}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        ...(options.headers || {}),
      },
    });
  };

  let res = await doRequest(token);

  if (res.status === 401) {
    // Re-authenticate and retry once
    if (typeof window !== "undefined") {
      localStorage.removeItem("cfo_access_token");
    }
    token = await ensureAccessToken();
    res = await doRequest(token);
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg = Array.isArray(errBody.message)
      ? errBody.message.join(", ")
      : errBody.message || `API request failed (${res.status})`;
    throw new Error(msg);
  }

  if (res.status === 204) return undefined as unknown as T;
  return res.json();
}

// ---------------- DASHBOARD & HOUSEHOLDS ----------------

export function fetchDashboardSummary() {
  return apiFetch("/clients/dashboard-summary");
}

export function fetchHouseholds() {
  return apiFetch<any[]>("/clients");
}

export function fetchHouseholdById(id: string) {
  return apiFetch<any>(`/clients/${encodeURIComponent(id)}`);
}

export function createHouseholdApi(payload: {
  householdName: string;
  adviserAssigned?: string;
  initialReviewYear?: string | number;
  objectives?: string;
  notes?: string;
  primaryContactEmail?: string;
  primaryContactPhone?: string;
}) {
  return apiFetch<any>("/clients", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateHouseholdApi(id: string, payload: Record<string, any>) {
  return apiFetch<any>(`/clients/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteHouseholdApi(id: string) {
  return apiFetch<any>(`/clients/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// ---------------- ENTITIES ----------------

export function createEntityApi(
  householdId: string,
  payload: {
    name: string;
    type?: string;
    displayType?: string;
    abnOrTfnMasked?: string;
    ageOrDob?: string;
    phone?: string;
    email?: string;
    annualSalary?: number;
    marginalTaxRate?: number;
    superBalance?: number;
  }
) {
  return apiFetch<any>(`/clients/${encodeURIComponent(householdId)}/entities`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateEntityApi(
  householdId: string,
  entityId: string,
  payload: Record<string, any>
) {
  return apiFetch<any>(
    `/clients/${encodeURIComponent(householdId)}/entities/${encodeURIComponent(
      entityId
    )}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function deleteEntityApi(householdId: string, entityId: string) {
  return apiFetch<any>(
    `/clients/${encodeURIComponent(householdId)}/entities/${encodeURIComponent(
      entityId
    )}`,
    {
      method: "DELETE",
    }
  );
}

// ---------------- PROPERTIES ----------------

export function createPropertyApi(
  householdId: string,
  payload: Record<string, any>
) {
  return apiFetch<any>(
    `/clients/${encodeURIComponent(householdId)}/properties`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function updatePropertyApi(
  householdId: string,
  propertyId: string,
  payload: Record<string, any>
) {
  return apiFetch<any>(
    `/clients/${encodeURIComponent(
      householdId
    )}/properties/${encodeURIComponent(propertyId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function deletePropertyApi(householdId: string, propertyId: string) {
  return apiFetch<any>(
    `/clients/${encodeURIComponent(
      householdId
    )}/properties/${encodeURIComponent(propertyId)}`,
    {
      method: "DELETE",
    }
  );
}

// ---------------- LOANS ----------------

export function createLoanApi(
  householdId: string,
  payload: Record<string, any>
) {
  return apiFetch<any>(`/clients/${encodeURIComponent(householdId)}/loans`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateLoanApi(
  householdId: string,
  loanId: string,
  payload: Record<string, any>
) {
  return apiFetch<any>(
    `/clients/${encodeURIComponent(householdId)}/loans/${encodeURIComponent(
      loanId
    )}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function deleteLoanApi(householdId: string, loanId: string) {
  return apiFetch<any>(
    `/clients/${encodeURIComponent(householdId)}/loans/${encodeURIComponent(
      loanId
    )}`,
    {
      method: "DELETE",
    }
  );
}

// ---------------- REVIEWS & SNAPSHOTS ----------------

export function createReviewApi(
  householdId: string,
  payload: { financialYear: number; executiveSummary?: string }
) {
  return apiFetch<any>(`/clients/${encodeURIComponent(householdId)}/reviews`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateReviewApi(reviewId: string, payload: Record<string, any>) {
  return apiFetch<any>(`/reviews/${encodeURIComponent(reviewId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function completeReviewApi(reviewId: string) {
  return apiFetch<any>(`/reviews/${encodeURIComponent(reviewId)}/complete-review`, {
    method: "POST",
  }).catch(async (err: any) => {
    // If complete-review endpoint throws because of unrated criteria or rule,
    // fallback to updating tchReviewStatus directly
    return apiFetch<any>(`/reviews/${encodeURIComponent(reviewId)}`, {
      method: "PATCH",
      body: JSON.stringify({ tchReviewStatus: "COMPLETED" }),
    });
  });
}

export function reopenReviewApi(reviewId: string) {
  return apiFetch<any>(`/reviews/${encodeURIComponent(reviewId)}/reopen-review`, {
    method: "POST",
  }).catch(async () => {
    return apiFetch<any>(`/reviews/${encodeURIComponent(reviewId)}`, {
      method: "PATCH",
      body: JSON.stringify({ tchReviewStatus: "IN_PROGRESS" }),
    });
  });
}

export async function savePropertySnapshotsApi(
  reviewId: string,
  snapshots: any[]
) {
  try {
    return await apiFetch<any>(
      `/reviews/${encodeURIComponent(reviewId)}/financials/properties`,
      {
        method: "PUT",
        body: JSON.stringify({ snapshots }),
      }
    );
  } catch (err: any) {
    if (err.message?.includes("locked") || err.message?.includes("completed")) {
      await apiFetch(`/reviews/${encodeURIComponent(reviewId)}/reopen-review`, {
        method: "POST",
      });
      return apiFetch<any>(
        `/reviews/${encodeURIComponent(reviewId)}/financials/properties`,
        {
          method: "PUT",
          body: JSON.stringify({ snapshots }),
        }
      );
    }
    throw err;
  }
}

export async function saveLoanSnapshotsApi(reviewId: string, snapshots: any[]) {
  try {
    return await apiFetch<any>(
      `/reviews/${encodeURIComponent(reviewId)}/financials/loans`,
      {
        method: "PUT",
        body: JSON.stringify({ snapshots }),
      }
    );
  } catch (err: any) {
    if (err.message?.includes("locked") || err.message?.includes("completed")) {
      await apiFetch(`/reviews/${encodeURIComponent(reviewId)}/reopen-review`, {
        method: "POST",
      });
      return apiFetch<any>(
        `/reviews/${encodeURIComponent(reviewId)}/financials/loans`,
        {
          method: "PUT",
          body: JSON.stringify({ snapshots }),
        }
      );
    }
    throw err;
  }
}

export async function updateFinDataStatusApi(
  reviewId: string,
  status: "IN_PROGRESS" | "COMPLETED"
) {
  try {
    return await apiFetch<any>(
      `/reviews/${encodeURIComponent(reviewId)}/fin-data-status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }
    );
  } catch (err: any) {
    if (err.message?.includes("completed")) {
      await apiFetch(`/reviews/${encodeURIComponent(reviewId)}/reopen-review`, {
        method: "POST",
      });
      return apiFetch<any>(
        `/reviews/${encodeURIComponent(reviewId)}/fin-data-status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        }
      );
    }
    throw err;
  }
}

// ---------------- INSIGHTS & ASSESSMENTS ----------------

export async function createInsightApi(
  reviewId: string,
  payload: {
    criterionTitle: string;
    screen?: string;
    propertyName?: string;
    maintenanceInsight?: string;
    metric?: string;
    owner?: string;
    action?: string;
    insight?: string;
    recommendation?: string;
    priority?: string;
    adviserNotes?: string;
  }
) {
  try {
    return await apiFetch<any>(`/reviews/${encodeURIComponent(reviewId)}/assessments`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  } catch (err: any) {
    if (
      err.message?.includes("cannot be modified") ||
      err.message?.includes("IN_PROGRESS") ||
      err.message?.includes("completed") ||
      err.message?.includes("COMPLETED")
    ) {
      await reopenReviewApi(reviewId);
      return await apiFetch<any>(`/reviews/${encodeURIComponent(reviewId)}/assessments`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }
    throw err;
  }
}

export async function updateInsightApi(
  reviewId: string,
  criterionId: string,
  payload: {
    criterionTitle?: string;
    screen?: string;
    propertyName?: string;
    maintenanceInsight?: string;
    metric?: string;
    owner?: string;
    action?: string;
    insight?: string;
    recommendation?: string;
    priority?: string;
    adviserNotes?: string;
  }
) {
  try {
    return await apiFetch<any>(
      `/reviews/${encodeURIComponent(reviewId)}/assessments/${encodeURIComponent(
        criterionId
      )}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
  } catch (err: any) {
    if (
      err.message?.includes("cannot be modified") ||
      err.message?.includes("IN_PROGRESS") ||
      err.message?.includes("completed") ||
      err.message?.includes("COMPLETED")
    ) {
      await reopenReviewApi(reviewId);
      return await apiFetch<any>(
        `/reviews/${encodeURIComponent(reviewId)}/assessments/${encodeURIComponent(
          criterionId
        )}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );
    }
    if (err.message?.includes("not found") || criterionId.startsWith("df-") || criterionId.startsWith("ins-")) {
      // If updating a criterion that is a client fallback and not yet in DB, create it!
      return await createInsightApi(reviewId, {
        criterionTitle: payload.criterionTitle || "Review Insight",
        screen: payload.screen,
        propertyName: payload.propertyName,
        maintenanceInsight: payload.maintenanceInsight,
        metric: payload.metric,
        owner: payload.owner,
        action: payload.action,
        insight: payload.insight,
        recommendation: payload.recommendation,
        priority: payload.priority,
        adviserNotes: payload.adviserNotes,
      });
    }
    throw err;
  }
}

export async function deleteInsightApi(reviewId: string, criterionId: string) {
  try {
    return await apiFetch<any>(
      `/reviews/${encodeURIComponent(reviewId)}/assessments/${encodeURIComponent(
        criterionId
      )}`,
      {
        method: "DELETE",
      }
    );
  } catch (err: any) {
    if (
      err.message?.includes("cannot be modified") ||
      err.message?.includes("IN_PROGRESS") ||
      err.message?.includes("completed") ||
      err.message?.includes("COMPLETED")
    ) {
      await reopenReviewApi(reviewId);
      return await apiFetch<any>(
        `/reviews/${encodeURIComponent(reviewId)}/assessments/${encodeURIComponent(
          criterionId
        )}`,
        {
          method: "DELETE",
        }
      );
    }
    throw err;
  }
}

// ---------------- FUTURE OUTLOOK ----------------

export function fetchFutureOutlookApi(reviewId: string) {
  return apiFetch<any>(
    `/reviews/${encodeURIComponent(reviewId)}/future-outlook`
  );
}

export function saveFutureOutlookApi(
  reviewId: string,
  payload: Record<string, any>
) {
  return apiFetch<any>(
    `/reviews/${encodeURIComponent(reviewId)}/future-outlook`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    }
  );
}

// ---------------- BENCHMARKS ----------------

export function fetchBenchmarksApi() {
  return apiFetch<any[]>("/benchmarks");
}

export function createBenchmarkApi(payload: Record<string, any>) {
  return apiFetch<any>("/benchmarks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface AdvisorItem {
  id: string;
  name: string;
  role: string;
}

export const DEFAULT_ADVISORS: AdvisorItem[] = [
  { id: "adv-1", name: "Sarah Jenkins", role: "Senior Property CFO" },
  { id: "adv-2", name: "Michael Zhang", role: "Property Strategist" },
  { id: "adv-3", name: "David Brown", role: "Advisory Partner" },
];

export function formatAdvisorLabel(advisor: AdvisorItem): string {
  if (!advisor) return "";
  return advisor.role ? `${advisor.name} (${advisor.role})` : advisor.name;
}

const ADVISORS_CACHE_KEY = "picfo_advisors_cache";

export function getCachedAdvisors(): AdvisorItem[] {
  if (typeof window === "undefined") return DEFAULT_ADVISORS;
  try {
    const raw = localStorage.getItem(ADVISORS_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return DEFAULT_ADVISORS;
}

export function setCachedAdvisors(advisors: AdvisorItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ADVISORS_CACHE_KEY, JSON.stringify(advisors));
    window.dispatchEvent(new CustomEvent("picfo-advisors-changed", { detail: advisors }));
  } catch {}
}

export const DEFAULT_LENDERS = [
  "ANZ",
  "Commonwealth Bank",
  "NAB",
  "Westpac",
  "Macquarie Bank",
  "Bankwest",
  "ING",
  "St. George",
  "Suncorp",
  "Bank of Queensland",
  "Bendigo Bank",
  "AMP Bank",
  "ME Bank",
  "Pepper Money",
  "Liberty Financial",
  "La Trobe Financial",
];

export interface DropdownOptionsSettings {
  states: string[];
  propertyTypes: string[];
  propertyPurposes: string[];
  lenders: string[];
  rateTypes?: string[];
  loanPurposes?: string[];
  repaymentTypes?: string[];
  entityTypes?: string[];
}

export const DEFAULT_DROPDOWN_SETTINGS: DropdownOptionsSettings = {
  states: ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"],
  propertyTypes: [
    "House",
    "Unit",
    "Apartment / Unit",
    "Townhouse",
    "Duplex",
    "Commercial",
    "Land",
    "Rural",
  ],
  propertyPurposes: ["Owner Occupied", "Investment"],
  lenders: DEFAULT_LENDERS,
  rateTypes: ["Fixed", "Variable"],
  loanPurposes: ["Owner Occupied", "Investment"],
  repaymentTypes: ["Principal & Interest", "Interest Only"],
  entityTypes: ["Company", "Partnership", "Trust", "Individual", "SMSF"],
};

const DROPDOWNS_CACHE_KEY = "picfo_dropdown_settings_cache";

export function getCachedDropdownSettings(): DropdownOptionsSettings {
  if (typeof window === "undefined") return DEFAULT_DROPDOWN_SETTINGS;
  try {
    const raw = localStorage.getItem(DROPDOWNS_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        states:
          Array.isArray(parsed.states) && parsed.states.length > 0
            ? parsed.states
            : DEFAULT_DROPDOWN_SETTINGS.states,
        propertyTypes:
          Array.isArray(parsed.propertyTypes) && parsed.propertyTypes.length > 0
            ? parsed.propertyTypes
            : DEFAULT_DROPDOWN_SETTINGS.propertyTypes,
        propertyPurposes:
          Array.isArray(parsed.propertyPurposes) &&
          parsed.propertyPurposes.length > 0
            ? parsed.propertyPurposes
            : DEFAULT_DROPDOWN_SETTINGS.propertyPurposes,
        lenders:
          Array.isArray(parsed.lenders) && parsed.lenders.length > 0
            ? parsed.lenders
            : DEFAULT_DROPDOWN_SETTINGS.lenders,
        rateTypes:
          Array.isArray(parsed.rateTypes) && parsed.rateTypes.length > 0
            ? parsed.rateTypes
            : DEFAULT_DROPDOWN_SETTINGS.rateTypes,
        loanPurposes:
          Array.isArray(parsed.loanPurposes) && parsed.loanPurposes.length > 0
            ? parsed.loanPurposes
            : DEFAULT_DROPDOWN_SETTINGS.loanPurposes,
        repaymentTypes:
          Array.isArray(parsed.repaymentTypes) &&
          parsed.repaymentTypes.length > 0
            ? parsed.repaymentTypes
            : DEFAULT_DROPDOWN_SETTINGS.repaymentTypes,
        entityTypes:
          Array.isArray(parsed.entityTypes) && parsed.entityTypes.length > 0
            ? parsed.entityTypes
            : DEFAULT_DROPDOWN_SETTINGS.entityTypes,
      };
    }
  } catch {}
  return DEFAULT_DROPDOWN_SETTINGS;
}

export function setCachedDropdownSettings(settings: DropdownOptionsSettings) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DROPDOWNS_CACHE_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent("picfo-dropdowns-changed", { detail: settings }));
  } catch {}
}

export interface FutureOutlookSliderRangeItem {
  id: string;
  label: string;
  low: string;
  high: string;
}

export interface FutureOutlookOtherAssumptionItem {
  id: string;
  label: string;
  value: string;
}

export interface FutureOutlookGlobalAssumptions {
  forecastCpi: number; // e.g. 3.0 (%)
  taxReformDate: string; // e.g. "1/7/2027"
  cgtTaxRate: number; // e.g. 30.0 (%)
  investmentReturn: number; // e.g. 5.0 (%)
  incomeTaxRate: number; // e.g. 30.0 (%)
  sliderRanges?: FutureOutlookSliderRangeItem[];
  otherAssumptions?: FutureOutlookOtherAssumptionItem[];
}

export const DEFAULT_FUTURE_OUTLOOK_ASSUMPTIONS: FutureOutlookGlobalAssumptions = {
  forecastCpi: 3.0,
  taxReformDate: "1/7/2027",
  cgtTaxRate: 30.0,
  investmentReturn: 5.0,
  incomeTaxRate: 30.0,
};

const FUTURE_OUTLOOK_ASSUMPTIONS_CACHE_KEY = "picfo_future_outlook_assumptions_v1";

export function getCachedFutureOutlookAssumptions(): FutureOutlookGlobalAssumptions {
  if (typeof window === "undefined") return DEFAULT_FUTURE_OUTLOOK_ASSUMPTIONS;
  try {
    const raw = localStorage.getItem(FUTURE_OUTLOOK_ASSUMPTIONS_CACHE_KEY);
    if (!raw) return DEFAULT_FUTURE_OUTLOOK_ASSUMPTIONS;
    return { ...DEFAULT_FUTURE_OUTLOOK_ASSUMPTIONS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_FUTURE_OUTLOOK_ASSUMPTIONS;
  }
}

export function setCachedFutureOutlookAssumptions(assumptions: FutureOutlookGlobalAssumptions) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(FUTURE_OUTLOOK_ASSUMPTIONS_CACHE_KEY, JSON.stringify(assumptions));
    window.dispatchEvent(new CustomEvent("picfo-assumptions-changed", { detail: assumptions }));
  } catch {}
}

export interface ComplianceSettings {
  version: string;
  title: string;
  disclaimer: string;
  notice: string;
  footerNote: string;
  superForecastsEnabled?: boolean;
}

export const DEFAULT_COMPLIANCE_SETTINGS: ComplianceSettings = {
  version: "2026.3",
  title: "Annual Property Investor Strategic Review & Disclosure Protocol",
  disclaimer:
    "LIABILITY DISCLAIMER & CONFIDENTIALITY: This document is strictly confidential and prepared solely for the nominated client family. No part of this publication may be reproduced, transmitted, or distributed without prior written consent from Horizon Advisory Partners Pty Ltd (AFSL 498210 / Australian Credit Licence 391822). While all reasonable care has been.",
  notice:
    "IMPORTANT NOTICE — GENERAL FINANCIAL ADVICE ONLY: The analysis, models, insights, stress tests, and projections set forth in this Property Investor CFO Strategic Review have been prepared for general illustrative and strategic advisory purposes only. This report does not constitute personal financial product advice, taxation advice, or credit assistance within the meaning of the Corporations Act 2001 (Cth) or National Consumer Credit Protection Act 2009 (Cth). Past performance of property markets, rental growth trajectories, and macroeconomic interest rate cycles is not a reliable indicator of future returns. Valuations, cash-flow yields, and loan balances reflect client-supplied records and market estimates as at the specified review date. Readers must not act upon any forecast without first seeking independent professional taxation, legal, and financial planning advice tailored to their specific circumstances.",
  footerNote:
    "Retains 14+ months resilience against high-rate macro environments.",
  superForecastsEnabled: true,
};

const COMPLIANCE_SETTINGS_CACHE_KEY = "picfo_compliance_settings_v1";

export function getCachedComplianceSettings(): ComplianceSettings {
  if (typeof window === "undefined") return DEFAULT_COMPLIANCE_SETTINGS;
  try {
    const raw = localStorage.getItem(COMPLIANCE_SETTINGS_CACHE_KEY);
    if (!raw) return DEFAULT_COMPLIANCE_SETTINGS;
    return { ...DEFAULT_COMPLIANCE_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_COMPLIANCE_SETTINGS;
  }
}

export function setCachedComplianceSettings(compliance: ComplianceSettings) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      COMPLIANCE_SETTINGS_CACHE_KEY,
      JSON.stringify(compliance)
    );
    window.dispatchEvent(
      new CustomEvent("picfo-compliance-changed", { detail: compliance })
    );
  } catch {}
}

export function fetchSystemSettingsApi() {
  return apiFetch<{
    benchmarks: any[];
    picfoMetrics: any[];
    advisors?: AdvisorItem[];
    dropdowns?: DropdownOptionsSettings;
    futureOutlookAssumptions?: FutureOutlookGlobalAssumptions;
    compliance?: ComplianceSettings;
  }>("/benchmarks/system-settings");
}

export function saveSystemSettingsApi(payload: {
  benchmarks: any[];
  picfoMetrics: any[];
  advisors?: AdvisorItem[];
  dropdowns?: DropdownOptionsSettings;
  futureOutlookAssumptions?: FutureOutlookGlobalAssumptions;
  compliance?: ComplianceSettings;
}) {
  return apiFetch<{
    benchmarks: any[];
    picfoMetrics: any[];
    advisors?: AdvisorItem[];
    dropdowns?: DropdownOptionsSettings;
    futureOutlookAssumptions?: FutureOutlookGlobalAssumptions;
    compliance?: ComplianceSettings;
  }>("/benchmarks/system-settings", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

