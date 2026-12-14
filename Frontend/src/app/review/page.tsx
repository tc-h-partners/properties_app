"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "@/components/dashboard/Sidebar";
import TopNav from "@/components/dashboard/TopNav";
import ReviewWorkspaceReport from "@/components/household/ReviewWorkspaceReport";
import ScreenLoader from "@/components/ui/ScreenLoader";
import {
  fetchHouseholds,
  fetchHouseholdById,
  getActiveHouseholdInfo,
} from "@/lib/api";

export default function ReviewWorkspacePage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dbHousehold, setDbHousehold] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const hasLoadedRef = useRef(false);
  const router = useRouter();

  const loadActiveHousehold = useCallback(async () => {
    if (!hasLoadedRef.current) {
      setIsLoading(true);
    }
    try {
      const stored = getActiveHouseholdInfo();
      if (stored?.id) {
        const h = await fetchHouseholdById(stored.id);
        setDbHousehold(h);
        return;
      }
      const list = await fetchHouseholds();
      if (Array.isArray(list) && list.length > 0) {
        const h = await fetchHouseholdById(list[0].id);
        setDbHousehold(h);
      }
    } catch (err) {
      console.error("Failed to load review workspace household from DB:", err);
    } finally {
      hasLoadedRef.current = true;
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadActiveHousehold();
  }, [loadActiveHousehold]);

  const latestReview = dbHousehold?.reviews?.[0];
  const householdName = dbHousehold?.householdName || "Household";
  const reviewYear = String(latestReview?.financialYear || "2026");

  return (
    <div className="h-screen w-full bg-white flex overflow-hidden select-none font-['Poppins',sans-serif]">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeSubItemLabel={`${householdName} -\nReview Workspace`}
      />

      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
        />
      )}

      <div className="flex-1 flex flex-col h-screen overflow-y-auto min-w-0 bg-white">
        <TopNav onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        <main className="flex-1 px-4 sm:px-7 py-4 max-w-[1440px] w-full mx-auto bg-white">
          {isLoading ? (
            <ScreenLoader
              variant="content"
              label="Loading Review Workspace"
              sublabel="Preparing annual report, portfolio metrics, and insights..."
            />
          ) : (
            <ReviewWorkspaceReport
              householdId={dbHousehold?.id}
              reviewId={latestReview?.id}
              dbHousehold={dbHousehold}
              onDataChanged={loadActiveHousehold}
              householdName={householdName}
              reviewYear={reviewYear}
              reviewStatus={
                latestReview?.tchReviewStatus === "COMPLETED"
                  ? "Completed"
                  : "In Progress"
              }
              onBack={() =>
                router.push(
                  dbHousehold?.id ? `/household/${dbHousehold.id}` : "/household"
                )
              }
            />
          )}
        </main>
      </div>
    </div>
  );
}
