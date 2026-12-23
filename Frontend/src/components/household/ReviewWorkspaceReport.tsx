"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Route,
  Plus,
  X,
  Home,
  Building2,
  PiggyBank,
  Filter,
  Check,
  CheckCircle2,
  Copy,
  BarChart3,
  TrendingUp,
} from "lucide-react";
import {
  EditIcon,
  DeleteIcon,
  EDIT_ICON_BTN_CLASS,
} from "@/components/ui/ActionIcons";
import {
  createInsightApi,
  updateInsightApi,
  deleteInsightApi,
  updateReviewApi,
  completeReviewApi,
  reopenReviewApi,
  saveFutureOutlookApi,
  fetchSystemSettingsApi,
  FutureOutlookGlobalAssumptions,
  DEFAULT_FUTURE_OUTLOOK_ASSUMPTIONS,
  getCachedFutureOutlookAssumptions,
  ComplianceSettings,
  getCachedComplianceSettings,
  setCachedComplianceSettings,
} from "@/lib/api";

export interface ReviewInsightItem {
  id: string;
  reviewId?: string;
  fy: string;
  screen: string;
  property: string;
  maintenanceInsight?: string;
  metric?: string;
  heading: string;
  insight: string;
  recommendation: string;
  priority: "High" | "Medium" | "Low";
  owner?: string;
  action?: string;
  notes?: string;
}

export interface ExecutiveSummaryData {
  totalReturnVal?: string;
  totalReturnSub?: string;
  metricCards?: Array<{
    title: string;
    val: string;
    comp: string;
  }>;
  opportunities?: Array<{
    title: string;
    desc: string;
    amount: string;
  }>;
  risks?: Array<{
    title: string;
    desc: string;
  }>;
  trackGoal?: string;
  trackCurrentPathVal?: string;
  trackActionsVal?: string;
  trackNarrative?: string;
  initiatives?: Array<{
    title: string;
    desc: string;
  }>;
  propertyStrategicRoles?: Record<string, string>;
}

interface ReviewWorkspaceReportProps {
  householdId?: string;
  reviewId?: string;
  dbHousehold?: any;
  onDataChanged?: () => Promise<void> | void;
  householdName?: string;
  reviewYear?: string;
  reviewStatus?: "Completed" | "In Progress";
  readOnly?: boolean;
  showComplianceGate?: boolean;
  onComplianceAcknowledged?: () => void;
  onBack: () => void;
  initialTab?:
    | "executive-summary"
    | "portfolio-overview"
    | "property-analysis"
    | "future-outlook"
    | "insights";
}

function fmtMoney(val: any): string {
  const num = Number(String(val ?? 0).replace(/[^0-9.-]/g, ""));
  if (isNaN(num)) return "$0";
  const rounded = Math.round(num);
  if (rounded === 0) return "$0";
  return `${rounded < 0 ? "-" : ""}$${Math.abs(rounded).toLocaleString("en-AU")}`;
}

function fmtMillions(val: any): string {
  const num = Number(String(val ?? 0).replace(/[^0-9.-]/g, ""));
  if (isNaN(num) || num === 0) return "$0";
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  if (abs >= 1000000) {
    return `${sign}$${(abs / 1000000).toFixed(2)}M`;
  }
  if (abs >= 1000) {
    return `${sign}$${Math.round(abs / 1000)}k`;
  }
  return `${sign}$${Math.round(abs)}`;
}

function fmtRate(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Math.round(rounded * 100) % 10 === 0
    ? `${rounded.toFixed(1)}%`
    : `${rounded.toFixed(2)}%`;
}

type ChartTimeframe = "1 Year" | "3 Years" | "5 Years" | "10 Years" | "All Time";

const CHART_TIMEFRAME_OPTIONS: ChartTimeframe[] = [
  "1 Year",
  "3 Years",
  "5 Years",
  "10 Years",
  "All Time",
];

interface WaveChartPoint {
  id: number;
  label: string;
  shortLabel: string;
  numericValue: number;
  value: string;
  trend: "up" | "down";
  x: number;
  y: number;
  showAxisLabel: boolean;
}

interface WaveChartSeries {
  points: WaveChartPoint[];
  yTicks: string[];
  linePath: string;
  areaPath: string;
  plotW: number;
  plotH: number;
  padX: number;
  padTop: number;
  padBottom: number;
}

function buildSmoothSvgPath(
  pts: Array<{ x: number; y: number }>,
  minY: number,
  maxY: number
): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) {
    return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  }
  if (pts.length === 2) {
    return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)} L ${pts[1].x.toFixed(2)} ${pts[1].y.toFixed(2)}`;
  }
  const clampY = (val: number) => Math.max(minY, Math.min(maxY, val));
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const tension = 0.22;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = clampY(p1.y + (p2.y - p0.y) * tension);
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = clampY(p2.y - (p3.y - p1.y) * tension);
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

function buildWaveChartSeries(
  timeframe: ChartTimeframe,
  metric: string,
  endYear: number,
  overrideTitle?: string
): WaveChartSeries {
  const plotW = 470;
  const plotH = 156;
  const padX = 12;
  const padTop = 14;
  const padBottom = 10;

  type MetricProfile = {
    annualValues: number[]; // 16 points: offset -15 .. 0 (endYear)
    quarterlyValues: number[]; // 5 points for 1 Year: Q4 prev .. Q4 current
    yMin: number;
    yMax: number;
    formatValue: (v: number) => string;
    formatTick: (v: number) => string;
  };

  const fmtPct = (v: number) => `${v.toFixed(2)}%`;
  const fmtPctTick = (v: number) => `${Math.round(v)}%`;
  const fmtDollarK = (v: number) =>
    v >= 1000 ? `$${(v / 1000).toFixed(2)}M` : `$${Math.round(v)}k`;
  const fmtDollarKTick = (v: number) =>
    v === 0
      ? "$0"
      : v >= 1000
      ? `$${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}M`
      : `$${Math.round(v)}k`;
  const fmtCash = (v: number) =>
    `${v < 0 ? "-" : ""}$${Math.abs(Math.round(v)).toLocaleString("en-AU")}`;

  const PROFILES: Record<string, MetricProfile> = {
    "Total Property Return": {
      annualValues: [
        3.15, 3.42, 2.98, 3.85, 4.12, 3.65, 4.2, 3.9, 3.1, 2.65, 2.1, 2.28,
        5.84, 3.12, 2.95, 3.68,
      ],
      quarterlyValues: [2.95, 3.18, 3.52, 3.34, 3.68],
      yMin: 0,
      yMax: 10,
      formatValue: fmtPct,
      formatTick: fmtPctTick,
    },
    "Property Value": {
      annualValues: [
        340, 365, 390, 425, 455, 480, 510, 535, 560, 590, 620, 680, 720, 780,
        840, 890,
      ],
      quarterlyValues: [840, 852, 865, 878, 890],
      yMin: 0,
      yMax: 1000,
      formatValue: fmtDollarK,
      formatTick: fmtDollarKTick,
    },
    "Total Loans": {
      annualValues: [
        890, 875, 860, 842, 825, 810, 792, 775, 758, 740, 720, 705, 690, 670,
        625, 595,
      ],
      quarterlyValues: [625, 618, 610, 603, 595],
      yMin: 0,
      yMax: 1000,
      formatValue: fmtDollarK,
      formatTick: fmtDollarKTick,
    },
    "Total Equity": {
      annualValues: [
        12, 16, 20, 24, 28, 30, 32, 34, 36, 38, 40, 65, 95, 125, 190, 245,
      ],
      quarterlyValues: [190, 204, 218, 232, 245],
      yMin: 0,
      yMax: 300,
      formatValue: fmtDollarK,
      formatTick: fmtDollarKTick,
    },
    "LVR (Loan-to-Value Ratio)": {
      annualValues: [
        96.5, 96.0, 95.5, 95.0, 94.5, 94.0, 93.6, 93.2, 92.8, 92.4, 92.0, 89.5,
        86.0, 83.5, 77.0, 71.5,
      ],
      quarterlyValues: [77.0, 75.8, 74.4, 72.9, 71.5],
      yMin: 0,
      yMax: 100,
      formatValue: fmtPct,
      formatTick: fmtPctTick,
    },
    "Debt Amortization": {
      annualValues: [
        2.4, 2.8, 3.1, 3.5, 3.9, 4.1, 4.4, 4.8, 5.1, 5.4, 5.7, 6.2, 6.8, 7.1,
        7.6, 8.2,
      ],
      quarterlyValues: [7.6, 7.75, 7.9, 8.05, 8.2],
      yMin: 0,
      yMax: 10,
      formatValue: fmtPct,
      formatTick: fmtPctTick,
    },
    "Cash Flow": {
      annualValues: [
        1450, 1580, 1720, 1640, 1890, 2050, 1920, 2180, 2340, 2210, 2150, 2310,
        2680, 2490, 2610, 2877,
      ],
      quarterlyValues: [2610, 2680, 2745, 2810, 2877],
      yMin: 0,
      yMax: 3500,
      formatValue: fmtCash,
      formatTick: (v: number) =>
        v === 0 ? "$0" : `$${(v / 1000).toFixed(1)}k`,
    },
    "Gross Yield": {
      annualValues: [
        3.9, 4.0, 4.15, 4.05, 4.2, 4.35, 4.1, 4.25, 4.4, 4.3, 4.18, 4.28, 4.45,
        4.38, 4.52, 4.61,
      ],
      quarterlyValues: [4.45, 4.5, 4.54, 4.58, 4.61],
      yMin: 0,
      yMax: 10,
      formatValue: fmtPct,
      formatTick: fmtPctTick,
    },
    "Net Rental Yield": {
      annualValues: [
        2.6, 2.75, 2.8, 2.7, 2.9, 3.05, 2.85, 2.95, 3.1, 2.98, 2.82, 2.94, 3.32,
        3.05, 3.18, 3.42,
      ],
      quarterlyValues: [3.18, 3.24, 3.3, 3.36, 3.42],
      yMin: 0,
      yMax: 10,
      formatValue: fmtPct,
      formatTick: fmtPctTick,
    },
    "Weekly Rent": {
      annualValues: [
        480, 500, 520, 540, 560, 580, 600, 620, 640, 650, 670, 690, 720, 740,
        760, 780,
      ],
      quarterlyValues: [740, 750, 760, 770, 780],
      yMin: 0,
      yMax: 1000,
      formatValue: (v: number) => `$${Math.round(v)}/wk`,
      formatTick: (v: number) => `$${Math.round(v)}`,
    },
    "Vacancy Rate": {
      annualValues: [
        3.2, 3.0, 2.8, 2.9, 2.6, 2.4, 2.5, 2.2, 2.1, 2.3, 2.4, 2.1, 1.9, 2.0,
        1.7, 1.8,
      ],
      quarterlyValues: [2.0, 1.9, 1.85, 1.75, 1.8],
      yMin: 0,
      yMax: 5,
      formatValue: fmtPct,
      formatTick: fmtPctTick,
    },
    "Property Management": {
      annualValues: [
        2100, 2220, 2340, 2410, 2500, 2580, 2650, 2720, 2790, 2840, 2890, 2960,
        3040, 3110, 3180, 3245,
      ],
      quarterlyValues: [3120, 3155, 3185, 3215, 3245],
      yMin: 0,
      yMax: 5000,
      formatValue: fmtCash,
      formatTick: (v: number) =>
        v === 0 ? "$0" : `$${(v / 1000).toFixed(1)}k`,
    },
    "Utilities (Water)": {
      annualValues: [
        840, 880, 910, 950, 980, 1020, 1060, 1090, 1120, 1160, 1180, 1210, 1240,
        1275, 1295, 1320,
      ],
      quarterlyValues: [1260, 1275, 1290, 1305, 1320],
      yMin: 0,
      yMax: 2000,
      formatValue: fmtCash,
      formatTick: (v: number) =>
        v === 0 ? "$0" : `$${(v / 1000).toFixed(1)}k`,
    },
    "Govt Charges": {
      annualValues: [
        1520, 1600, 1680, 1740, 1810, 1890, 1960, 2020, 2090, 2150, 2210, 2260,
        2310, 2360, 2405, 2450,
      ],
      quarterlyValues: [2360, 2385, 2405, 2430, 2450],
      yMin: 0,
      yMax: 3500,
      formatValue: fmtCash,
      formatTick: (v: number) =>
        v === 0 ? "$0" : `$${(v / 1000).toFixed(1)}k`,
    },
    "Repairs & Maint": {
      annualValues: [
        950, 1180, 1420, 1050, 1380, 1620, 1120, 1490, 1780, 1260, 1410, 1920,
        1340, 1580, 1490, 1650,
      ],
      quarterlyValues: [1480, 1520, 1610, 1590, 1650],
      yMin: 0,
      yMax: 2500,
      formatValue: fmtCash,
      formatTick: (v: number) =>
        v === 0 ? "$0" : `$${(v / 1000).toFixed(1)}k`,
    },
    "Insurance": {
      annualValues: [
        980, 1040, 1110, 1180, 1240, 1310, 1370, 1430, 1490, 1540, 1610, 1670,
        1720, 1770, 1810, 1850,
      ],
      quarterlyValues: [1760, 1785, 1805, 1830, 1850],
      yMin: 0,
      yMax: 2500,
      formatValue: fmtCash,
      formatTick: (v: number) =>
        v === 0 ? "$0" : `$${(v / 1000).toFixed(1)}k`,
    },
    "Other / Strata": {
      annualValues: [
        2650, 2780, 2900, 3020, 3150, 3280, 3400, 3520, 3640, 3760, 3850, 3920,
        4010, 4080, 4140, 4200,
      ],
      quarterlyValues: [4060, 4095, 4130, 4165, 4200],
      yMin: 0,
      yMax: 5000,
      formatValue: fmtCash,
      formatTick: (v: number) =>
        v === 0 ? "$0" : `$${(v / 1000).toFixed(1)}k`,
    },
    "Cash Cover": {
      annualValues: [
        48, 56, 64, 72, 80, 86, 94, 102, 110, 118, 124, 130, 136, 142, 146, 150,
      ],
      quarterlyValues: [138, 141, 144, 147, 150],
      yMin: 0,
      yMax: 200,
      formatValue: (v: number) => `${Math.round(v)}wks`,
      formatTick: (v: number) => `${Math.round(v)}w`,
    },
    "CAGR": {
      annualValues: [
        5.2, 5.8, 6.4, 5.1, 6.9, 7.4, 6.2, 5.8, 6.6, 7.1, 5.4, 6.8, 8.2, 6.9,
        7.3, 7.1,
      ],
      quarterlyValues: [6.8, 6.95, 7.1, 7.2, 7.1],
      yMin: 0,
      yMax: 10,
      formatValue: fmtPct,
      formatTick: fmtPctTick,
    },
    "ROE": {
      annualValues: [
        6.4, 7.1, 7.8, 6.9, 8.4, 9.2, 8.1, 8.9, 9.5, 10.1, 8.8, 9.6, 11.4, 10.2,
        10.9, 11.3,
      ],
      quarterlyValues: [10.4, 10.7, 10.9, 11.1, 11.3],
      yMin: 0,
      yMax: 15,
      formatValue: fmtPct,
      formatTick: fmtPctTick,
    },
    "Current Rate": {
      annualValues: [
        5.2, 4.9, 4.6, 4.4, 4.2, 3.9, 3.6, 3.2, 2.9, 2.6, 2.4, 3.1, 4.8, 5.9,
        6.35, 6.24,
      ],
      quarterlyValues: [6.35, 6.32, 6.29, 6.26, 6.24],
      yMin: 0,
      yMax: 10,
      formatValue: fmtPct,
      formatTick: fmtPctTick,
    },
  };

  const mLow = metric.toLowerCase();
  let profileKey = "Total Property Return";
  if (PROFILES[metric]) {
    profileKey = metric;
  } else if (mLow.includes("property management")) {
    profileKey = "Property Management";
  } else if (mLow.includes("utilities") || mLow.includes("water")) {
    profileKey = "Utilities (Water)";
  } else if (mLow.includes("govt") || mLow.includes("government")) {
    profileKey = "Govt Charges";
  } else if (mLow.includes("repair") || mLow.includes("maint")) {
    profileKey = "Repairs & Maint";
  } else if (mLow.includes("insurance")) {
    profileKey = "Insurance";
  } else if (mLow.includes("strata") || mLow.includes("other")) {
    profileKey = "Other / Strata";
  } else if (mLow.includes("gross")) {
    profileKey = "Gross Yield";
  } else if (mLow.includes("yield")) {
    profileKey = "Net Rental Yield";
  } else if (mLow.includes("weekly rent")) {
    profileKey = "Weekly Rent";
  } else if (mLow.includes("vacancy")) {
    profileKey = "Vacancy Rate";
  } else if (mLow.includes("cover") || mLow.includes("buffer")) {
    profileKey = "Cash Cover";
  } else if (mLow.includes("cagr") || mLow.includes("growth")) {
    profileKey = "CAGR";
  } else if (mLow.includes("roe") || mLow.includes("return on equity")) {
    profileKey = "ROE";
  } else if (mLow.includes("rate")) {
    profileKey = "Current Rate";
  } else if (mLow.includes("loan") || mLow.includes("debt") || mLow.includes("repayment")) {
    profileKey = "Total Loans";
  } else if (
    mLow.includes("equity") &&
    !mLow.includes("roe") &&
    !mLow.includes("return")
  ) {
    profileKey = "Total Equity";
  } else if (mLow.includes("value")) {
    profileKey = "Property Value";
  } else if (mLow.includes("lvr")) {
    profileKey = "LVR (Loan-to-Value Ratio)";
  } else if (
    mLow.includes("cash flow") ||
    mLow.includes("investment capacity") ||
    mLow.includes("rent")
  ) {
    profileKey = "Cash Flow";
  } else if (
    overrideTitle === "Debt Amortization & Equity Build-Up" &&
    metric === "Total Property Return"
  ) {
    profileKey = "Debt Amortization";
  }

  const profile = PROFILES[profileKey];
  const { yMin, yMax, formatValue, formatTick } = profile;

  let rawSeries: Array<{
    label: string;
    shortLabel: string;
    val: number;
    showAxisLabel: boolean;
  }> = [];

  if (timeframe === "1 Year") {
    const prevYrShort = String(endYear - 1).slice(-2);
    const curYrShort = String(endYear).slice(-2);
    const qLabels = [
      `Q4 FY${prevYrShort}`,
      `Q1 FY${curYrShort}`,
      `Q2 FY${curYrShort}`,
      `Q3 FY${curYrShort}`,
      `Q4 FY${curYrShort}`,
    ];
    rawSeries = qLabels.map((lbl, idx) => ({
      label: lbl,
      shortLabel: lbl,
      val: profile.quarterlyValues[idx] ?? profile.quarterlyValues[0],
      showAxisLabel: true,
    }));
  } else {
    const spanYears =
      timeframe === "3 Years"
        ? 3
        : timeframe === "5 Years"
        ? 5
        : timeframe === "10 Years"
        ? 10
        : 15;
    const count = spanYears + 1;
    const startIdx = profile.annualValues.length - count;
    const labelStep =
      timeframe === "10 Years" ? 2 : timeframe === "All Time" ? 3 : 1;

    for (let i = 0; i < count; i++) {
      const fy = endYear - spanYears + i;
      const val = profile.annualValues[startIdx + i] ?? profile.annualValues[0];
      rawSeries.push({
        label: `FY ${fy}`,
        shortLabel: `FY ${fy}`,
        val,
        showAxisLabel: i % labelStep === 0 || i === count - 1,
      });
    }
  }

  const usableW = plotW - padX * 2;
  const usableH = plotH - padTop - padBottom;
  const valueSpan = Math.max(0.0001, yMax - yMin);

  const points: WaveChartPoint[] = rawSeries.map((item, idx) => {
    const x =
      rawSeries.length === 1
        ? padX + usableW / 2
        : padX + (idx / (rawSeries.length - 1)) * usableW;
    const clampedNorm = Math.max(0, Math.min(1, (item.val - yMin) / valueSpan));
    const y = padTop + (1 - clampedNorm) * usableH;
    const prevVal = idx > 0 ? rawSeries[idx - 1].val : item.val;
    const trend: "up" | "down" = item.val >= prevVal ? "up" : "down";
    return {
      id: idx,
      label: item.label,
      shortLabel: item.shortLabel,
      numericValue: item.val,
      value: formatValue(item.val),
      trend,
      x,
      y,
      showAxisLabel: item.showAxisLabel,
    };
  });

  const linePath = buildSmoothSvgPath(points, padTop, plotH - padBottom);
  const areaPath =
    points.length >= 2
      ? `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${plotH.toFixed(2)} L ${points[0].x.toFixed(2)} ${plotH.toFixed(2)} Z`
      : "";

  // 6 evenly spaced ticks from yMax down to yMin
  const yTicks = Array.from({ length: 6 }, (_, i) => {
    const v = yMax - (i / 5) * (yMax - yMin);
    return formatTick(v);
  });

  return {
    points,
    yTicks,
    linePath,
    areaPath,
    plotW,
    plotH,
    padX,
    padTop,
    padBottom,
  };
}

const NET_YIELD_POINTS = [
  {
    id: 0,
    cx: 9.40886,
    cy: 79.0949,
    fy: "FY 2021",
    value: "2.10%",
    trend: "up" as const,
    underlineLeft: 10,
    labelIndex: 0,
  },
  {
    id: 1,
    cx: 85.8366,
    cy: 76.1231,
    fy: "FY 2022",
    value: "2.28%",
    trend: "up" as const,
    underlineLeft: 86,
    labelIndex: 1,
  },
  {
    id: 2,
    cx: 163.837,
    cy: 24.1231,
    fy: "FY 2023",
    value: "5.84%",
    trend: "up" as const,
    underlineLeft: 163,
    labelIndex: 2,
  },
  {
    id: 3,
    cx: 240.837,
    cy: 63.1231,
    fy: "FY 2024",
    value: "3.12%",
    trend: "down" as const,
    underlineLeft: 239,
    labelIndex: 3,
  },
  {
    id: 4,
    cx: 266.837,
    cy: 42.1231,
    fy: "FY 2024",
    value: "2.57%",
    trend: "up" as const,
    underlineLeft: 268.61,
    labelIndex: 3,
  },
  {
    id: 5,
    cx: 317.837,
    cy: 66.1231,
    fy: "FY 2025",
    value: "2.95%",
    trend: "down" as const,
    underlineLeft: 315,
    labelIndex: 4,
  },
  {
    id: 6,
    cx: 396.086,
    cy: 55.3507,
    fy: "FY 2026",
    value: "3.68%",
    trend: "up" as const,
    underlineLeft: 392,
    labelIndex: 5,
  },
  {
    id: 7,
    cx: 473.184,
    cy: 96.9024,
    fy: "FY 2022",
    value: "1.15%",
    trend: "down" as const,
    underlineLeft: 468,
    labelIndex: 6,
  },
];

const BENCHMARK_BARS = [
  {
    id: "subject",
    value: "8.5%",
    height: 134,
    line1: "subject",
    line2: "property",
    spacer: false,
    fadedValue: false,
    diff: "Subject Property (+0.4% vs benchmark)",
  },
  {
    id: "residential",
    value: "8.1%",
    height: 116,
    line1: "Residentials property",
    line2: "benchmark",
    spacer: false,
    fadedValue: false,
    diff: "Benchmark (-0.4% vs subject)",
  },
  {
    id: "asx200",
    value: "5.5%",
    height: 99,
    line1: "ASX 200",
    line2: "spacer",
    spacer: true,
    fadedValue: false,
    diff: "Equities (-3.0% vs subject)",
  },
  {
    id: "cash",
    value: "4.5%",
    height: 87,
    line1: "cash 1st/y",
    line2: "deposit",
    spacer: false,
    fadedValue: true,
    diff: "Cash Deposit (-4.0% vs subject)",
  },
];

const METRIC_CHART_CONFIGS: Record<
  string,
  {
    waveTitle: string;
    waveSubtitle: string;
    benchmarkTitle: string;
    points: typeof NET_YIELD_POINTS;
    bars: typeof BENCHMARK_BARS;
  }
> = {
  "Property Value": {
    waveTitle: "Valuation History & Trend",
    waveSubtitle:
      "Annual capital valuation and appreciation across financial years",
    benchmarkTitle: "Capital Growth Benchmark",
    points: [
      { id: 0, cx: 9.4, cy: 92.2, fy: "FY 2021", value: "$620k", trend: "up", underlineLeft: 10, labelIndex: 0 },
      { id: 1, cx: 85.8, cy: 78.5, fy: "FY 2022", value: "$680k", trend: "up", underlineLeft: 86, labelIndex: 1 },
      { id: 2, cx: 163.8, cy: 68.7, fy: "FY 2023", value: "$720k", trend: "up", underlineLeft: 163, labelIndex: 2 },
      { id: 3, cx: 240.8, cy: 50.9, fy: "FY 2024", value: "$780k", trend: "up", underlineLeft: 239, labelIndex: 3 },
      { id: 4, cx: 266.8, cy: 38.0, fy: "FY 2024", value: "$800k", trend: "up", underlineLeft: 268.6, labelIndex: 3 },
      { id: 5, cx: 317.8, cy: 26.7, fy: "FY 2025", value: "$840k", trend: "up", underlineLeft: 315, labelIndex: 4 },
      { id: 6, cx: 396.1, cy: 15.4, fy: "FY 2026", value: "$890k", trend: "up", underlineLeft: 392, labelIndex: 5 },
      { id: 7, cx: 473.2, cy: 10.0, fy: "FY 2022", value: "$920k", trend: "up", underlineLeft: 468, labelIndex: 6 },
    ],
    bars: [
      { id: "b1", value: "7.2%", height: 125, line1: "subject", line2: "property", spacer: false, fadedValue: false, diff: "Subject Property (+1.8%)" },
      { id: "b2", value: "5.4%", height: 95, line1: "residential", line2: "benchmark", spacer: false, fadedValue: false, diff: "Metro Benchmark (-1.8%)" },
      { id: "b3", value: "5.5%", height: 96, line1: "ASX 200", line2: "index", spacer: true, fadedValue: false, diff: "Equities (-1.7%)" },
      { id: "b4", value: "3.8%", height: 68, line1: "CPI", line2: "inflation", spacer: false, fadedValue: true, diff: "Inflation (-3.4%)" },
    ],
  },
  "Total Loans": {
    waveTitle: "Debt Balance & Amortization Trend",
    waveSubtitle:
      "Outstanding loan principal and debt amortization across financial years",
    benchmarkTitle: "Borrowing Rate Comparison",
    points: [
      { id: 0, cx: 9.4, cy: 18.0, fy: "FY 2021", value: "$720k", trend: "down", underlineLeft: 10, labelIndex: 0 },
      { id: 1, cx: 85.8, cy: 28.0, fy: "FY 2022", value: "$705k", trend: "down", underlineLeft: 86, labelIndex: 1 },
      { id: 2, cx: 163.8, cy: 39.0, fy: "FY 2023", value: "$690k", trend: "down", underlineLeft: 163, labelIndex: 2 },
      { id: 3, cx: 240.8, cy: 52.0, fy: "FY 2024", value: "$670k", trend: "down", underlineLeft: 239, labelIndex: 3 },
      { id: 4, cx: 266.8, cy: 64.7, fy: "FY 2024", value: "$650k", trend: "down", underlineLeft: 268.6, labelIndex: 3 },
      { id: 5, cx: 317.8, cy: 75.0, fy: "FY 2025", value: "$625k", trend: "down", underlineLeft: 315, labelIndex: 4 },
      { id: 6, cx: 396.1, cy: 88.0, fy: "FY 2026", value: "$595k", trend: "down", underlineLeft: 392, labelIndex: 5 },
      { id: 7, cx: 473.2, cy: 98.0, fy: "FY 2022", value: "$560k", trend: "down", underlineLeft: 468, labelIndex: 6 },
    ],
    bars: [
      { id: "b1", value: "6.24%", height: 112, line1: "current", line2: "loan rate", spacer: false, fadedValue: false, diff: "Current Interest Rate" },
      { id: "b2", value: "6.50%", height: 118, line1: "standard", line2: "variable", spacer: false, fadedValue: false, diff: "Standard Variable (+0.26%)" },
      { id: "b3", value: "5.85%", height: 102, line1: "prime", line2: "market", spacer: false, fadedValue: false, diff: "Prime Refinance (-0.39%)" },
      { id: "b4", value: "4.35%", height: 75, line1: "RBA cash", line2: "rate", spacer: false, fadedValue: true, diff: "Cash Rate (-1.89%)" },
    ],
  },
  "Total Equity": {
    waveTitle: "Net Equity Accumulation Trend",
    waveSubtitle:
      "Compounded equity and borrowing buffer across financial years",
    benchmarkTitle: "Equity Return on Equity (ROE)",
    points: [
      { id: 0, cx: 9.4, cy: 98.0, fy: "FY 2021", value: "$40k", trend: "up", underlineLeft: 10, labelIndex: 0 },
      { id: 1, cx: 85.8, cy: 85.0, fy: "FY 2022", value: "$65k", trend: "up", underlineLeft: 86, labelIndex: 1 },
      { id: 2, cx: 163.8, cy: 70.0, fy: "FY 2023", value: "$95k", trend: "up", underlineLeft: 163, labelIndex: 2 },
      { id: 3, cx: 240.8, cy: 55.0, fy: "FY 2024", value: "$125k", trend: "up", underlineLeft: 239, labelIndex: 3 },
      { id: 4, cx: 266.8, cy: 40.0, fy: "FY 2024", value: "$150k", trend: "up", underlineLeft: 268.6, labelIndex: 3 },
      { id: 5, cx: 317.8, cy: 28.0, fy: "FY 2025", value: "$190k", trend: "up", underlineLeft: 315, labelIndex: 4 },
      { id: 6, cx: 396.1, cy: 16.0, fy: "FY 2026", value: "$245k", trend: "up", underlineLeft: 392, labelIndex: 5 },
      { id: 7, cx: 473.2, cy: 10.0, fy: "FY 2022", value: "$290k", trend: "up", underlineLeft: 468, labelIndex: 6 },
    ],
    bars: [
      { id: "b1", value: "8.4%", height: 136, line1: "equity", line2: "ROE", spacer: false, fadedValue: false, diff: "Equity ROE (+1.6%)" },
      { id: "b2", value: "6.8%", height: 112, line1: "portfolio", line2: "average", spacer: false, fadedValue: false, diff: "Portfolio Average (-1.6%)" },
      { id: "b3", value: "7.5%", height: 122, line1: "super", line2: "benchmark", spacer: false, fadedValue: false, diff: "Balanced Super (-0.9%)" },
      { id: "b4", value: "4.8%", height: 80, line1: "term", line2: "deposit", spacer: false, fadedValue: true, diff: "Term Deposit (-3.6%)" },
    ],
  },
  "Total Property Return": {
    waveTitle: "Net Yield History & Trend",
    waveSubtitle:
      "Annual net operating yield after all property outgoings across financial years",
    benchmarkTitle: "Benchmark comparison",
    points: NET_YIELD_POINTS,
    bars: BENCHMARK_BARS,
  },
  "LVR (Loan-to-Value Ratio)": {
    waveTitle: "LVR Trajectory & De-risking Trend",
    waveSubtitle:
      "Loan-to-value ratio improvement across financial years",
    benchmarkTitle: "LVR Lending Safety Benchmarks",
    points: [
      { id: 0, cx: 9.4, cy: 22.0, fy: "FY 2021", value: "92.0%", trend: "down", underlineLeft: 10, labelIndex: 0 },
      { id: 1, cx: 85.8, cy: 32.0, fy: "FY 2022", value: "89.5%", trend: "down", underlineLeft: 86, labelIndex: 1 },
      { id: 2, cx: 163.8, cy: 45.0, fy: "FY 2023", value: "86.0%", trend: "down", underlineLeft: 163, labelIndex: 2 },
      { id: 3, cx: 240.8, cy: 56.0, fy: "FY 2024", value: "83.5%", trend: "down", underlineLeft: 239, labelIndex: 3 },
      { id: 4, cx: 266.8, cy: 64.7, fy: "FY 2024", value: "81.25%", trend: "down", underlineLeft: 268.6, labelIndex: 3 },
      { id: 5, cx: 317.8, cy: 76.0, fy: "FY 2025", value: "77.0%", trend: "down", underlineLeft: 315, labelIndex: 4 },
      { id: 6, cx: 396.1, cy: 90.0, fy: "FY 2026", value: "71.5%", trend: "down", underlineLeft: 392, labelIndex: 5 },
      { id: 7, cx: 473.2, cy: 98.0, fy: "FY 2022", value: "66.0%", trend: "down", underlineLeft: 468, labelIndex: 6 },
    ],
    bars: [
      { id: "b1", value: "81.2%", height: 135, line1: "subject", line2: "LVR", spacer: false, fadedValue: false, diff: "Current Gearing Level" },
      { id: "b2", value: "80.0%", height: 130, line1: "no-LMI", line2: "cap", spacer: false, fadedValue: false, diff: "LMI Waiver Threshold (-1.2%)" },
      { id: "b3", value: "70.0%", height: 114, line1: "target", line2: "safe tier", spacer: false, fadedValue: false, diff: "Target Safe Tier (-11.2%)" },
      { id: "b4", value: "60.0%", height: 96, line1: "conservative", line2: "LVR", spacer: false, fadedValue: true, diff: "Conservative Tier (-21.2%)" },
    ],
  },
};

const DEFAULT_METRIC_INSIGHTS: Record<string, ReviewInsightItem[]> = {
  "Property Value": [
    {
      id: "df-val-1",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "Valuation",
      heading: "Property Valuation Review",
      insight:
        "The property's current valuation should be reviewed against its previous valuation.",
      recommendation:
        "Verify the latest valuation and record the review date and source to unlock usable equity.",
      priority: "High",
    },
    {
      id: "df-val-2",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "Capital Growth",
      heading: "Capital Growth Performance",
      insight:
        "Compound capital appreciation has tracked at 5.2% p.a., slightly outperforming the metro benchmark.",
      recommendation:
        "Maintain buy-and-hold stance while reviewing local zoning uplift potentials.",
      priority: "Medium",
    },
    {
      id: "df-val-3",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "Valuation",
      heading: "Building Depreciation & Write-Down",
      insight:
        "Existing depreciation schedule is nearing end of plant and equipment deduction lifespan.",
      recommendation:
        "Commission updated tax depreciation quantity surveyor report to maximise tax write-offs.",
      priority: "Low",
    },
  ],
  "Total Loans": [
    {
      id: "df-loan-1",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "Total Loans",
      heading: "Loan Pricing & Interest Rate Review",
      insight:
        "Current lending rate of 6.24% p.a. is 39 bps higher than prime tier refinance offers in market.",
      recommendation:
        "Request lender pricing retention concession or prepare refinance application to save $2,500/yr.",
      priority: "High",
    },
    {
      id: "df-loan-2",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "Debt Management",
      heading: "Interest-Only Expiry Buffer",
      insight:
        "Interest-only period transitions to principal & interest in Nov 2027, increasing monthly repayments.",
      recommendation:
        "Model cash-flow impact and apply to roll IO period for another 5 years 6 months prior.",
      priority: "Medium",
    },
    {
      id: "df-loan-3",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "Total Loans",
      heading: "Offset Account Cash Optimization",
      insight:
        "Cash reserves in external savings are generating taxable interest rather than non-taxable debt offset.",
      recommendation:
        "Direct all surplus liquidity into 100% mortgage offset account to accelerate interest reduction.",
      priority: "Low",
    },
  ],
  "Total Equity": [
    {
      id: "df-eq-1",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "Equity",
      heading: "Usable Equity Extraction",
      insight:
        "Accumulated net equity of $150,000 gives capacity for an equity release facility.",
      recommendation:
        "Establish standby revolving line of credit or split loan for portfolio liquidity reserves.",
      priority: "High",
    },
    {
      id: "df-eq-2",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "Equity",
      heading: "Cross-Collateralisation De-linking",
      insight:
        "Property loans remain tied to single lender security bundle, limiting independent refinancing flexibility.",
      recommendation:
        "Uncross securities at next refinance to isolate capital risk between family home and investments.",
      priority: "Medium",
    },
    {
      id: "df-eq-3",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "Equity",
      heading: "Equity Return on Investment (ROE)",
      insight:
        "Return on invested equity is currently 8.4%, supporting strong compounding leverage.",
      recommendation:
        "Continue compound wealth accrual without prematurely selling assets in high growth phase.",
      priority: "Low",
    },
  ],
  "Total Property Return": [
    {
      id: "df-ret-1",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "Rental Income",
      heading: "Rental Income Review",
      insight:
        "Current rental income may differ from the local market rent benchmark.",
      recommendation:
        "Review the current rent against the relevant market benchmark.",
      priority: "High",
    },
    {
      id: "df-ret-2",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "Valuation",
      heading: "Property Valuation Review",
      insight:
        "The property's current valuation should be reviewed against its previous valuation.",
      recommendation:
        "Verify the latest valuation and record the review date and source.",
      priority: "High",
    },
    {
      id: "df-ret-3",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "Operating Expenses",
      heading: "Reduce Operating Expenses",
      insight:
        "Property operating expenses should be reviewed against available records and relevant benchmarks.",
      recommendation:
        "Review insurance premiums, property management fees and maintenance costs for potential savings.",
      priority: "Medium",
    },
  ],
  "LVR (Loan-to-Value Ratio)": [
    {
      id: "df-lvr-1",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "LVR",
      heading: "LMI Elimination Threshold",
      insight:
        "LVR of 81.25% is within 1.25% of the 80% threshold where Lenders Mortgage Insurance is eliminated.",
      recommendation:
        "Make small lump sum principal reduction of $10,000 to drop LVR under 80% and unlock lower tier rates.",
      priority: "High",
    },
    {
      id: "df-lvr-2",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "LVR",
      heading: "Portfolio Risk Exposure Review",
      insight:
        "Combined household gearing is stabilizing as asset appreciation outpaces debt expansion.",
      recommendation:
        "Target medium-term debt reduction to reach comfortable sub-65% LVR by FY2028.",
      priority: "Medium",
    },
    {
      id: "df-lvr-3",
      fy: "2024",
      screen: "Property Analysis",
      property: "17 Learmonth Street",
      metric: "LVR",
      heading: "Valuation Uplift Re-assessment",
      insight:
        "A current bank valuation re-assessment may naturally compress LVR below 80% without cash injection.",
      recommendation:
        "Order automated valuation model (AVM) or desktop bank valuation through broker.",
      priority: "Low",
    },
  ],
};

export default function ReviewWorkspaceReport({
  householdId = "",
  reviewId = "",
  dbHousehold,
  onDataChanged,
  householdName = "Harrison Household",
  reviewYear = "2026",
  reviewStatus = "In Progress",
  readOnly = false,
  showComplianceGate = false,
  onComplianceAcknowledged,
  onBack,
  initialTab = "executive-summary",
}: ReviewWorkspaceReportProps) {
  const [activeTab, setActiveTab] = useState<
    | "executive-summary"
    | "portfolio-overview"
    | "property-analysis"
    | "future-outlook"
    | "insights"
  >(initialTab);

  const activeReview = useMemo(() => {
    if (!dbHousehold || !Array.isArray(dbHousehold.reviews)) return null;
    return (
      dbHousehold.reviews.find((r: any) => r.id === reviewId) ||
      dbHousehold.reviews.find(
        (r: any) => String(r.financialYear) === String(reviewYear)
      ) ||
      dbHousehold.reviews[0] ||
      null
    );
  }, [dbHousehold, reviewId, reviewYear]);

  const effectiveReviewId = reviewId || activeReview?.id || "";

interface ReviewPropertyCard {
  id: string;
  badge: string;
  address: string;
  subtitle: string;
  image: string;
  beds: number;
  baths: number;
  area: number;
  garages: number;
  purchasePrice: string;
  purchaseDate: string;
  owners: string[];
  propertyValue: string;
  totalLoans: string;
  totalEquity: string;
  totalReturn: string;
  lvr: string;
  rawValue: number;
  rawLoans: number;
  rawEquity: number;
  isOwnerOccupied: boolean;
  rawWkRent?: number;
  rawGrossRent?: number;
  rawExpenses?: number;
  rawDebtService?: number;
  rawNetCashFlow?: number;
  rawNetYield?: number;
  rawPurchasePrice?: number;
  rawGrowthPct?: number;
  yieldPct?: number;
  propertyCategory?: string;
  loans?: any[];
  isSmsf?: boolean;
  weightedInterestRate?: number;
  remainingTermYears?: number;
  isPI?: boolean;
  rawOffsetBalance?: number;
  variableLoansTotal?: number;
  highRateLoansCount?: number;
  potentialRefiSavings?: number;
}

  // Dynamically map properties from dbHousehold
  const propertiesList = useMemo<ReviewPropertyCard[]>(() => {
    const rawProps = Array.isArray(dbHousehold?.properties)
      ? dbHousehold.properties
      : [];
    if (rawProps.length === 0) {
      return [
        {
          id: "empty-prop",
          badge: "Property 0 Of 0",
          address: "No Properties Added Yet",
          subtitle: "Add a property in Properties & Loans Setup",
          image: "/images/review/4898a.png",
          beds: 0,
          baths: 0,
          area: 0,
          garages: 0,
          purchasePrice: "$0",
          purchaseDate: "-",
          owners: ["Primary Owner 100%"],
          propertyValue: "$0",
          totalLoans: "$0",
          totalEquity: "$0",
          totalReturn: "0.00%",
          lvr: "0.00%",
          rawValue: 0,
          rawLoans: 0,
          rawEquity: 0,
          isOwnerOccupied: false,
        },
      ];
    }

    const totalCount = rawProps.length;
    const revSnaps = Array.isArray(activeReview?.propertySnapshots)
      ? activeReview.propertySnapshots
      : [];
    const loanSnaps = Array.isArray(activeReview?.loanSnapshots)
      ? activeReview.loanSnapshots
      : [];

    return rawProps.map((p: any, idx: number) => {
      const pSnap =
        revSnaps.find(
          (s: any) => s.propertyId === p.id && s.snapshotPoint === "REVIEW_DATE"
        ) ||
        revSnaps.find((s: any) => s.propertyId === p.id) ||
        (p.snapshots || [])[0];

      const val = Number(
        pSnap?.valuation ?? p.currentValuation ?? p.purchasePrice ?? 0
      );
      let loansTotal = 0;
      let rateWeightedSum = 0;
      let termWeightedSum = 0;
      let piLoansTotal = 0;
      let offsetTotal = 0;
      let variableLoansTotal = 0;
      let highRateLoansCount = 0;
      let potentialRefiSavings = 0;
      const isSmsf =
        p.entity?.type === "SMSF" ||
        `${p.entity?.name || ""} ${p.owner1 || ""} ${p.purposeDisplay || ""}`
          .toUpperCase()
          .includes("SMSF");
      const defaultLoanRatePct = isSmsf ? 7.5 : 6.5;
      const MARKET_REF_RATE = 5.75;
      for (const l of p.loans || []) {
        const lSnap =
          loanSnaps.find(
            (s: any) => s.loanId === l.id && s.snapshotPoint === "REVIEW_DATE"
          ) ||
          loanSnaps.find((s: any) => s.loanId === l.id) ||
          (l.snapshots || [])[0];
        const bal = Number(lSnap?.loanBalance ?? 0);
        const offset = Number(lSnap?.offsetBalance ?? 0);
        const netBal = Math.max(0, bal - offset);
        const rawRate = Number(lSnap?.interestRate ?? 0);
        const ratePct =
          rawRate > 0
            ? rawRate <= 1
              ? rawRate * 100
              : rawRate
            : defaultLoanRatePct;
        let remTerm = 29;
        if (l.maturityDate && l.maturityDate !== "----") {
          const dmy = String(l.maturityDate).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
          const parsed = dmy
            ? new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]))
            : new Date(l.maturityDate);
          if (!Number.isNaN(parsed.getTime())) {
            const diffY = (parsed.getTime() - Date.now()) / (365.25 * 24 * 3600 * 1000);
            if (diffY >= 1 && diffY <= 40) remTerm = Math.round(diffY);
          }
        }
        const repStr = `${l.repaymentType || ""} ${l.loanType || ""}`.toUpperCase();
        const isLoanPI = repStr.includes("P&I") || repStr.includes("PRINCIPAL");
        const rateTypeStr = String(l.rateType || l.interestType || l.loanType || "").toUpperCase();
        const isFixed = rateTypeStr.includes("FIXED");

        loansTotal += netBal;
        offsetTotal += offset;
        rateWeightedSum += netBal * ratePct;
        termWeightedSum += netBal * remTerm;
        if (isLoanPI) piLoansTotal += netBal;
        if (!isFixed) variableLoansTotal += netBal;
        if (netBal > 0 && ratePct > MARKET_REF_RATE + 0.15) {
          highRateLoansCount += 1;
          potentialRefiSavings += Math.round(
            netBal * ((ratePct - MARKET_REF_RATE) / 100)
          );
        }
      }

      const weightedInterestRate =
        loansTotal > 0 ? rateWeightedSum / loansTotal : defaultLoanRatePct;
      const remainingTermYears = loansTotal > 0 ? Math.round(termWeightedSum / loansTotal) : 29;
      const isPI = loansTotal > 0 && piLoansTotal > loansTotal / 2;

      const equity = Math.max(0, val - loansTotal);
      const lvrNum = val > 0 ? (loansTotal / val) * 100 : 0;
      const purchasePriceNum = Number(p.purchasePrice ?? 0);
      const growthPct =
        purchasePriceNum > 0
          ? (((val - purchasePriceNum) / purchasePriceNum) * 100) / 5
          : 5.4;
      const wkRent = Number(pSnap?.weeklyRent ?? p.weeklyRent ?? 0);
      const snapAnnualGrossRent = Number(pSnap?.annualGrossRent ?? 0);
      const grossRent = snapAnnualGrossRent > 0 ? snapAnnualGrossRent : wkRent * 52;
      const expenses =
        Number(pSnap?.councilRates ?? 0) +
        Number(pSnap?.waterRates ?? 0) +
        Number(pSnap?.insurance ?? 0) +
        Number(pSnap?.repairsMaintenance ?? 0) +
        Number(pSnap?.strataFees ?? 0) +
        Number(pSnap?.landTax ?? 0) +
        Number(pSnap?.propertyManagementFees ?? 0) +
        Number(pSnap?.otherExpenses ?? 0);
      const finalExpenses =
        expenses > 0 ? expenses : Math.round(grossRent * 0.18);
      const pDebtService = Math.round(loansTotal * 0.0594);
      const pNetCashFlow = grossRent - finalExpenses - pDebtService;
      const pNetYield = val > 0 ? ((grossRent - finalExpenses) / val) * 100 : 0;
      const yieldPct = val > 0 ? (grossRent / val) * 100 : 0;
      const totalReturnNum = Math.max(0, growthPct + yieldPct);

      const owners: string[] = [];
      if (p.owner1 && p.owner1 !== "----") {
        owners.push(`${p.owner1} ${p.owner1Pct || "100%"}`);
      }
      if (p.owner2 && p.owner2 !== "----" && p.owner2 !== "None") {
        owners.push(`${p.owner2} ${p.owner2Pct || ""}`);
      }
      if (owners.length === 0) {
        owners.push("Primary Owner 100%");
      }

      const isOO = p.type === "OWNER_OCCUPIED";

      return {
        id: p.id,
        badge: `Property ${idx + 1} Of ${totalCount}`,
        address: p.address,
        subtitle: `${
          isOO ? "Owner-Occupied Property" : "Investment Property"
        }  | ${p.propertyCategory || "House"}`,
        image: "/images/review/4898a.png",
        beds: Number(p.beds ?? 0),
        baths: Number(p.baths ?? 0),
        area: Number(String(p.landSize || "").replace(/[^0-9]/g, "")) || 0,
        garages: Number(p.cars ?? 0),
        purchasePrice: fmtMoney(p.purchasePrice),
        purchaseDate: p.purchaseDateStr || "-",
        owners,
        propertyValue: fmtMoney(val),
        totalLoans: fmtMoney(loansTotal),
        totalEquity: fmtMoney(equity),
        totalReturn: `${totalReturnNum.toFixed(2)}%`,
        lvr: `${lvrNum.toFixed(2)}%`,
        rawValue: val,
        rawLoans: loansTotal,
        rawEquity: equity,
        rawWkRent: wkRent,
        rawGrossRent: grossRent,
        rawExpenses: finalExpenses,
        rawDebtService: pDebtService,
        rawNetCashFlow: pNetCashFlow,
        rawNetYield: pNetYield,
        rawPurchasePrice: purchasePriceNum,
        rawGrowthPct: growthPct,
        yieldPct: yieldPct,
        propertyCategory: p.propertyCategory || "House",
        loans: p.loans || [],
        isOwnerOccupied: isOO,
        isSmsf,
        weightedInterestRate,
        remainingTermYears,
        isPI,
        rawOffsetBalance: offsetTotal,
        variableLoansTotal,
        highRateLoansCount,
        potentialRefiSavings,
      };
    });
  }, [dbHousehold, activeReview]);

  // Executive Summary editable states (synced with DB; empty string falls back to live dynamic values)
  const [verdictText, setVerdictText] = useState("");
  const [isEditingVerdict, setIsEditingVerdict] = useState(false);

  const [objectiveText, setObjectiveText] = useState("");
  const [isEditingObjective, setIsEditingObjective] = useState(false);

  const [portfolioCommentary, setPortfolioCommentary] = useState("");
  const [propertyCommentary, setPropertyCommentary] = useState("");
  const [bottomLineText, setBottomLineText] = useState("");

  const defaultExecData: ExecutiveSummaryData = useMemo(
    () => ({
      totalReturnVal: "6.8%",
      totalReturnSub: `Total Return (FY${reviewYear || 2026})`,
      metricCards: [
        {
          title: "Cash Return on Equity",
          val: "-2.9%",
          comp: `12.4% vs FY${Number(reviewYear || 2026) - 1}`,
        },
        {
          title: "After-Tax Cash Flow",
          val: "-$69,074",
          comp: `12.4% vs FY${Number(reviewYear || 2026) - 1}`,
        },
        {
          title: "Cash Cover",
          val: "18.4 Months",
          comp: "Buffer: $130,000",
        },
        {
          title: "Average Interest Rate",
          val: "5.97%",
          comp: `12.4% vs FY${Number(reviewYear || 2026) - 1}`,
        },
      ],
      opportunities: [
        {
          title: "01. Refinance higher-rate loans",
          desc: "Four loans are above market rates by ~0.7%.",
          amount: "$15,100 p.a.",
        },
        {
          title: "02. Reduce property management costs",
          desc: "Ocean Drive costs ~28% above comparable properties.",
          amount: "$2,400 p.a.",
        },
        {
          title: "03. Review and reset rents",
          desc: "Park Avenue rent has not been reviewed in 26 months.",
          amount: "$2,080 p.a.",
        },
      ],
      risks: [
        {
          title: "Interest-rate exposure",
          desc: "45% of loans are variable, increasing sensitivity to rate rises.",
        },
        {
          title: "Property performance risk",
          desc: "One property is underperforming and its strategic role should be reviewed.",
        },
        {
          title: "Income concentration",
          desc: "All income is from residential property, with limited diversification across assets.",
        },
      ],
      trackGoal: "$120,000 p.a.",
      trackCurrentPathVal: "$112,000",
      trackActionsVal: "$132,000",
      trackNarrative:
        "With the identified actions, your portfolio could provide around $132,000 p.a. in 20 years, above your $120,000 target.",
      initiatives: [
        {
          title: "1. Optimise portfolio cash flow",
          desc: "– refinance, insurance and property costs.",
        },
        {
          title: "2. Assess the Park Avenue strategy",
          desc: "– hold, improve or redeploy the capital.",
        },
        {
          title: "3. Confirm the debt reduction plan",
          desc: "– ensure it keeps you on track for $120,000 p.a.",
        },
      ],
      propertyStrategicRoles: {},
    }),
    [reviewYear]
  );

  const [execData, setExecData] = useState<ExecutiveSummaryData>({});
  const [isEditingAllExec, setIsEditingAllExec] = useState(false);
  const [isEditingMetrics, setIsEditingMetrics] = useState(false);
  const [isEditingOpps, setIsEditingOpps] = useState(false);
  const [isEditingRisks, setIsEditingRisks] = useState(false);
  const [isEditingTrack, setIsEditingTrack] = useState(false);
  const [isEditingInitiatives, setIsEditingInitiatives] = useState(false);
  const canEdit = !readOnly;

  // Review status interactive state
  const [reviewStatusState, setReviewStatusState] = useState<
    "Completed" | "In Progress"
  >(reviewStatus === "Completed" ? "Completed" : "In Progress");
  const [isStatusMenuOpen, setIsStatusMenuOpen] = useState(false);

  const updateExecData = (patch: Partial<ExecutiveSummaryData>) => {
    setExecData((prev) => {
      const next = { ...prev, ...patch };
      persistReviewField({ executiveSummary: JSON.stringify(next) });
      return next;
    });
  };

  const handleSetStatus = async (newStatus: "Completed" | "In Progress") => {
    setReviewStatusState(newStatus);
    setIsStatusMenuOpen(false);
    try {
      if (newStatus === "Completed") {
        await completeReviewApi(effectiveReviewId);
      } else {
        await reopenReviewApi(effectiveReviewId);
      }
      await onDataChanged?.();
    } catch (err) {
      console.warn("completeReviewApi/reopenReviewApi fell back to updateReviewApi:", err);
      try {
        await persistReviewField({
          tchReviewStatus: newStatus === "Completed" ? "COMPLETED" : "IN_PROGRESS",
        });
        await onDataChanged?.();
      } catch (fallbackErr) {
        console.error("Failed to update review status:", fallbackErr);
      }
    }
  };

  // Live System Settings Benchmarks, PICFO Metrics & Global Assumptions
  const [systemBenchmarks, setSystemBenchmarks] = useState<any[]>([]);
  const [systemPicfoMetrics, setSystemPicfoMetrics] = useState<any[]>([]);
  const [globalAssumptions, setGlobalAssumptions] =
    useState<FutureOutlookGlobalAssumptions>(
      getCachedFutureOutlookAssumptions()
    );
  const [complianceSettings, setComplianceSettings] =
    useState<ComplianceSettings>(() => getCachedComplianceSettings());
  const superForecastsEnabled =
    complianceSettings.superForecastsEnabled !== false;

  // Compliance Pop-up Gate state (shown when launching a shared/read-only report until acknowledged)
  const isAlreadyAcknowledged =
    String(activeReview?.complianceAcknowledged || "").toLowerCase() ===
    "acknowledged";
  const [complianceDismissed, setComplianceDismissed] = useState<boolean>(false);
  const [complianceChecked, setComplianceChecked] = useState<boolean>(false);
  const [isSavingCompliance, setIsSavingCompliance] = useState<boolean>(false);

  const showComplianceModal =
    (showComplianceGate || readOnly) &&
    !isAlreadyAcknowledged &&
    !complianceDismissed;

  const handleAcknowledgeCompliance = async () => {
    setIsSavingCompliance(true);
    try {
      if (effectiveReviewId) {
        await updateReviewApi(effectiveReviewId, {
          complianceAcknowledged: "Acknowledged",
        });
      }
      setComplianceDismissed(true);
      onComplianceAcknowledged?.();
      await onDataChanged?.();
    } catch (err) {
      console.error("Failed to save compliance acknowledgement:", err);
      setComplianceDismissed(true);
      onComplianceAcknowledged?.();
    } finally {
      setIsSavingCompliance(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    const loadSystemSettings = () => {
      fetchSystemSettingsApi()
        .then((res) => {
          if (isMounted && res?.benchmarks && Array.isArray(res.benchmarks)) {
            setSystemBenchmarks(res.benchmarks);
          }
          if (isMounted && res?.picfoMetrics && Array.isArray(res.picfoMetrics)) {
            setSystemPicfoMetrics(res.picfoMetrics);
          }
          if (isMounted && res?.futureOutlookAssumptions) {
            setGlobalAssumptions(res.futureOutlookAssumptions);
          }
          if (isMounted && res?.compliance) {
            setComplianceSettings(res.compliance);
            setCachedComplianceSettings(res.compliance);
          }
        })
        .catch((err) => {
          console.warn("Could not load system settings for charts:", err);
        });
    };
    const handleComplianceChanged = (e: Event) => {
      const detail = (e as CustomEvent<ComplianceSettings>).detail;
      if (detail) setComplianceSettings(detail);
    };
    const handleAssumptionsChanged = (e: Event) => {
      const detail = (e as CustomEvent<FutureOutlookGlobalAssumptions>).detail;
      if (detail) setGlobalAssumptions(detail);
    };
    window.addEventListener("picfo-compliance-changed", handleComplianceChanged);
    window.addEventListener("picfo-assumptions-changed", handleAssumptionsChanged);
    loadSystemSettings();
    window.addEventListener("focus", loadSystemSettings);
    return () => {
      isMounted = false;
      window.removeEventListener("focus", loadSystemSettings);
      window.removeEventListener("picfo-compliance-changed", handleComplianceChanged);
      window.removeEventListener("picfo-assumptions-changed", handleAssumptionsChanged);
    };
  }, []);

  // Interactive Metric Selection & Bottom Insights Carousel for Report Screens
  const [selectedMetric, setSelectedMetric] = useState<string>("Total Property Return");
  const [carouselIndex, setCarouselIndex] = useState<number>(0);

  const handleSelectMetric = (metricName: string) => {
    setSelectedMetric(metricName);
    setCarouselIndex(0);
  };

  // Tab 2: Portfolio Overview sub-tab
  const [portfolioSubTab, setPortfolioSubTab] = useState<
    "Summary" | "Property" | "Equity" | "Cash"
  >("Summary");

  // Tab 3: Property Analysis states
  const [selectedPropertyIndex, setSelectedPropertyIndex] = useState(0);
  const [isPropertyDropdownOpen, setIsPropertyDropdownOpen] = useState(false);
  const [propertySubView, setPropertySubView] = useState<
    "overview" | "cash-management" | "capital-management"
  >("overview");
  const [cashSubTab, setCashSubTab] = useState<
    "cash-performance" | "operational-efficiency"
  >("cash-performance");
  const [capitalSubTab, setCapitalSubTab] = useState<
    "asset-performance" | "debt-management"
  >("asset-performance");
  const [selectedLoanTab, setSelectedLoanTab] = useState<
    "Loan 1" | "Loan 2" | "Loan 3"
  >("Loan 1");

  // Tab 4: Interactive Future Outlook states
  const [activeScenario, setActiveScenario] = useState<"a" | "b">("a");
  const [copiedToWhatIf, setCopiedToWhatIf] = useState<boolean>(false);

  const [forecastHorizon, setForecastHorizon] = useState<number>(20);
  const [homeGrowthRate, setHomeGrowthRate] = useState<number>(3.0);
  const [homeExtraRepayment, setHomeExtraRepayment] = useState<number>(800);
  const [homeInterestRate, setHomeInterestRate] = useState<number>(6.5);
  const [homeDownsizerPrice, setHomeDownsizerPrice] = useState<number>(0);

  const [invGrowthRate, setInvGrowthRate] = useState<number>(6.0);
  const [invNetYield, setInvNetYield] = useState<number>(3.5);
  const [invInterestRate, setInvInterestRate] = useState<number>(6.5);
  const [invExtraRepayment, setInvExtraRepayment] = useState<number>(800);
  const [invAddlInvestment, setInvAddlInvestment] = useState<number>(0);

  const [superReturnRate, setSuperReturnRate] = useState<number>(6.0);
  const [superInterestRate, setSuperInterestRate] = useState<number>(6.5);
  const [superExtraContrib, setSuperExtraContrib] = useState<number>(1250);
  const [incomeGoal, setIncomeGoal] = useState<number>(60000);
  const [chartHoverYear, setChartHoverYear] = useState<number | null>(null);
  const [pinnedFoBreakdown, setPinnedFoBreakdown] = useState<
    "hero" | "home" | "inv" | "super" | null
  >(null);
  const [syncedFoHouseholdId, setSyncedFoHouseholdId] = useState<string | null>(null);
  const [editingFoBaselineCard, setEditingFoBaselineCard] = useState<
    "home" | "inv" | "super" | null
  >(null);
  const [foBaselineOverrides, setFoBaselineOverrides] = useState<{
    homeVal?: number;
    homeLoans?: number;
    homeTerm?: number;
    homeRate?: number;
    invVal?: number;
    invCostBase?: number;
    invLoans?: number;
    invIsPI?: boolean;
    invTerm?: number;
    invRate?: number;
    invBaseYield?: number;
    superPropVal?: number;
    superOtherVal?: number;
    superLoans?: number;
    superTerm?: number;
    superRate?: number;
    superNetCashFlowMonthly?: number;
  }>({});

  // Scenario B Levers (What If)
  const [scenarioBLevers, setScenarioBLevers] = useState({
    forecastHorizon: 20,
    homeGrowthRate: 3.2,
    homeExtraRepayment: 1000,
    homeInterestRate: 6.0,
    homeDownsizerPrice: 0,
    invGrowthRate: 6.4,
    invNetYield: 3.8,
    invInterestRate: 6.0,
    invExtraRepayment: 1000,
    invAddlInvestment: 0,
    superReturnRate: 6.2,
    superInterestRate: 6.0,
    superExtraContrib: 1500,
    incomeGoal: 60000,
  });

  const activeLevers = useMemo(() => {
    return activeScenario === "a"
      ? {
          forecastHorizon,
          homeGrowthRate,
          homeExtraRepayment,
          homeInterestRate,
          homeDownsizerPrice,
          invGrowthRate,
          invNetYield,
          invInterestRate,
          invExtraRepayment,
          invAddlInvestment,
          superReturnRate,
          superInterestRate,
          superExtraContrib,
          incomeGoal,
        }
      : scenarioBLevers;
  }, [
    activeScenario,
    forecastHorizon,
    homeGrowthRate,
    homeExtraRepayment,
    homeInterestRate,
    homeDownsizerPrice,
    invGrowthRate,
    invNetYield,
    invInterestRate,
    invExtraRepayment,
    invAddlInvestment,
    superReturnRate,
    superInterestRate,
    superExtraContrib,
    incomeGoal,
    scenarioBLevers,
  ]);

  const updateActiveLever = (field: string, val: number) => {
    if (field === "forecastHorizon") {
      setForecastHorizon(val);
      setScenarioBLevers((prev) => ({ ...prev, forecastHorizon: val }));
      return;
    }
    if (activeScenario === "a") {
      if (field === "homeGrowthRate") setHomeGrowthRate(val);
      else if (field === "homeExtraRepayment") setHomeExtraRepayment(val);
      else if (field === "homeInterestRate") setHomeInterestRate(val);
      else if (field === "homeDownsizerPrice") setHomeDownsizerPrice(val);
      else if (field === "invGrowthRate") setInvGrowthRate(val);
      else if (field === "invNetYield") setInvNetYield(val);
      else if (field === "invInterestRate") setInvInterestRate(val);
      else if (field === "invExtraRepayment") setInvExtraRepayment(val);
      else if (field === "invAddlInvestment") setInvAddlInvestment(val);
      else if (field === "superReturnRate") setSuperReturnRate(val);
      else if (field === "superInterestRate") setSuperInterestRate(val);
      else if (field === "superExtraContrib") setSuperExtraContrib(val);
      else if (field === "incomeGoal") setIncomeGoal(val);
    } else {
      setScenarioBLevers((prev) => ({ ...prev, [field]: val }));
    }
  };

  const handleCopyPlanToWhatIf = () => {
    setScenarioBLevers({
      forecastHorizon,
      homeGrowthRate,
      homeExtraRepayment,
      homeInterestRate,
      homeDownsizerPrice,
      invGrowthRate,
      invNetYield,
      invInterestRate,
      invExtraRepayment,
      invAddlInvestment,
      superReturnRate,
      superInterestRate,
      superExtraContrib,
      incomeGoal,
    });
    setCopiedToWhatIf(true);
    setTimeout(() => setCopiedToWhatIf(false), 2500);
  };

  // Tab 5: Portfolio Management Insights states (loaded from DB)
  const [insights, setInsights] = useState<ReviewInsightItem[]>([]);
  const [priorityFilter, setPriorityFilter] = useState<
    "All" | "High" | "Medium" | "Low"
  >("All");
  const [propertyFilter, setPropertyFilter] = useState<string>("All");
  const [yearFilter, setYearFilter] = useState<string>("All");
  const [isPropertyHeaderMenuOpen, setIsPropertyHeaderMenuOpen] = useState(false);

  // Add & Review Insight Modal states
  const [isAddInsightOpen, setIsAddInsightOpen] = useState(false);
  const [currentInsightIndex, setCurrentInsightIndex] = useState(0);
  const [editingInsightId, setEditingInsightId] = useState<string | null>(null);
  const [insightSaveMsg, setInsightSaveMsg] = useState("");
  const [isSubmittingInsight, setIsSubmittingInsight] = useState(false);
  const [newInsightFy, setNewInsightFy] = useState<string>(String(reviewYear || 2026));
  const [newInsightScreen, setNewInsightScreen] = useState("Portfolio Overview");
  const [newInsightProperty, setNewInsightProperty] = useState("");
  const [newInsightMetric, setNewInsightMetric] = useState("Gross Yield");
  const [newInsightManagement, setNewInsightManagement] = useState(true);
  const [newInsightHeading, setNewInsightHeading] = useState("");
  const [newInsightObservation, setNewInsightObservation] = useState("");
  const [newInsightRecommendation, setNewInsightRecommendation] = useState("");
  const [newInsightPriority, setNewInsightPriority] = useState<
    "High" | "Medium" | "Low"
  >("High");
  const [newInsightOwner, setNewInsightOwner] = useState("Adviser");
  const [newInsightAction, setNewInsightAction] = useState("");
  const [newInsightNotes, setNewInsightNotes] = useState("");

  // Sync Executive Summary & Insights from DB whenever activeReview or dbHousehold changes
  useEffect(() => {
    if (activeReview) {
      setVerdictText(activeReview.verdictText || "");
      setObjectiveText(activeReview.objectiveText || dbHousehold?.notes || "");
      setPortfolioCommentary(activeReview.portfolioCommentary || "");
      setPropertyCommentary(activeReview.propertyCommentary || "");
      const rawBottomLine = (activeReview.bottomLineText || "").trim();
      const legacyBottomLineSamples = [
        "Complete entity, property, and loan setup to generate portfolio performance insights.",
        "Your portfolio is performing well, and with three focused actions, can deliver your retirement income goal....",
      ];
      setBottomLineText(
        legacyBottomLineSamples.includes(rawBottomLine) ? "" : rawBottomLine
      );
      if (activeReview.futureOutlook?.forecastYears) {
        const fy = Number(activeReview.futureOutlook.forecastYears);
        setForecastHorizon(fy);
        setScenarioBLevers((prev) => ({ ...prev, forecastHorizon: fy }));
      }
      if (activeReview.tchReviewStatus === "COMPLETED") {
        setReviewStatusState("Completed");
      } else {
        setReviewStatusState("In Progress");
      }
      if (activeReview.executiveSummary) {
        try {
          const parsed = JSON.parse(activeReview.executiveSummary);
          if (parsed && typeof parsed === "object") {
            setExecData(parsed);
          } else {
            setExecData({});
          }
        } catch {
          setExecData({});
        }
      } else {
        setExecData({});
      }
    } else if (reviewStatus) {
      setReviewStatusState(reviewStatus);
      setExecData({});
    }

    // Collect insights across reviews from DB
    const loadedInsights: ReviewInsightItem[] = [];
    if (Array.isArray(dbHousehold?.reviews)) {
      for (const r of dbHousehold.reviews) {
        for (const c of r.criteria || []) {
          const pRaw = String(c.priority || "MEDIUM").toUpperCase();
          const prio: "High" | "Medium" | "Low" =
            pRaw === "HIGH" ? "High" : pRaw === "LOW" ? "Low" : "Medium";
          loadedInsights.push({
            id: c.id,
            reviewId: r.id,
            fy: String(r.financialYear),
            screen: c.screen || "Property Analysis",
            property: c.propertyName || "Portfolio-Wide",
            maintenanceInsight: c.maintenanceInsight || "-",
            metric: c.metric || "Rental Income",
            heading: c.criterionTitle || "Review Insight",
            insight: c.insight || "-",
            recommendation: c.recommendation || "-",
            priority: prio,
            owner: c.owner || "Adviser",
            action: c.action || "Review",
            notes: c.adviserNotes || "-",
          });
        }
      }
    }
    setInsights(loadedInsights);
  }, [activeReview, dbHousehold]);

  const persistReviewField = async (patch: Record<string, any>) => {
    if (!effectiveReviewId) return;
    try {
      await updateReviewApi(effectiveReviewId, patch);
      await onDataChanged?.();
    } catch (err) {
      console.error("Failed to save review field:", err);
    }
  };

  // Hover states & timeframe selector for interactive charts
  const [hoveredYieldPointIndex, setHoveredYieldPointIndex] = useState<
    number | null
  >(null);
  const [chartTimeframe, setChartTimeframe] =
    useState<ChartTimeframe>("5 Years");
  const [isChartTimeframeOpen, setIsChartTimeframeOpen] = useState(false);

  useEffect(() => {
    if (!isChartTimeframeOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsChartTimeframeOpen(false);
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isChartTimeframeOpen]);

  const [hoveredBenchmarkBarId, setHoveredBenchmarkBarId] = useState<
    string | null
  >(null);
  const [hoveredExecBenchmark, setHoveredExecBenchmark] = useState<
    string | null
  >(null);
  const [hoveredTrackPath, setHoveredTrackPath] = useState<
    "current" | "actions" | null
  >(null);

  const currentProperty =
    propertiesList[selectedPropertyIndex] || propertiesList[0];

  // Helper to determine the contextual default property & metric based on screen & subview
  const getContextualDefaults = () => {
    let defaultProp = "Portfolio-Wide";
    let defaultMet = "Rental Income";

    if (activeTab === "property-analysis") {
      defaultProp =
        currentProperty?.address ||
        (propertiesList[0]?.address ?? "Portfolio-Wide");
      if (propertySubView === "cash-management") {
        defaultMet =
          cashSubTab === "operational-efficiency"
            ? "Operating Expenses"
            : "Rental Income";
      } else if (propertySubView === "capital-management") {
        defaultMet =
          capitalSubTab === "debt-management"
            ? "Debt & Refinancing"
            : "Capital Growth";
      } else {
        defaultMet = "Valuation";
      }
    } else if (activeTab === "portfolio-overview") {
      defaultProp = "Portfolio-Wide";
      if (portfolioSubTab === "Property") {
        defaultMet = "Rental Income";
      } else if (portfolioSubTab === "Equity") {
        defaultMet = "Debt & Refinancing";
      } else if (portfolioSubTab === "Cash") {
        defaultMet = "Operating Expenses";
      } else {
        defaultMet = "Valuation";
      }
    } else if (activeTab === "future-outlook") {
      defaultProp = "Portfolio-Wide";
      defaultMet = "Capital Growth";
    } else {
      defaultProp = "Portfolio-Wide";
      defaultMet = "Valuation";
    }

    return { defaultProp, defaultMet };
  };

  const availableYears = useMemo(() => {
    const years = new Set<string>(["2024", "2025", "2026"]);
    if (reviewYear) years.add(String(reviewYear));
    if (Array.isArray(dbHousehold?.reviews)) {
      dbHousehold.reviews.forEach((r: any) => {
        if (r.financialYear) years.add(String(r.financialYear));
      });
    }
    insights.forEach((i) => {
      if (i.fy) years.add(String(i.fy));
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [dbHousehold, reviewYear, insights]);

  const availableProperties = useMemo(() => {
    const props = new Set<string>();
    props.add("Portfolio-Wide");
    propertiesList.forEach((p) => {
      if (p.id !== "empty-prop" && p.address) {
        props.add(p.address);
      }
    });
    insights.forEach((i) => {
      if (i.property && i.property !== "-") {
        props.add(i.property);
      }
    });
    return Array.from(props);
  }, [propertiesList, insights]);

  const filteredInsights = useMemo(() => {
    return insights.filter((item) => {
      if (priorityFilter !== "All" && item.priority !== priorityFilter)
        return false;
      if (propertyFilter !== "All" && item.property !== propertyFilter)
        return false;
      if (yearFilter !== "All" && String(item.fy) !== String(yearFilter))
        return false;
      return true;
    });
  }, [insights, priorityFilter, propertyFilter, yearFilter]);

  const priorityCounts = useMemo(() => {
    const baseList = insights.filter((item) => {
      if (propertyFilter !== "All" && item.property !== propertyFilter)
        return false;
      if (yearFilter !== "All" && String(item.fy) !== String(yearFilter))
        return false;
      return true;
    });
    return {
      all: baseList.length,
      high: baseList.filter((i) => i.priority === "High").length,
      medium: baseList.filter((i) => i.priority === "Medium").length,
      low: baseList.filter((i) => i.priority === "Low").length,
    };
  }, [insights, propertyFilter, yearFilter]);

  const activeInsightList = filteredInsights;

  // Open modal in creation mode with context-based defaults
  const openAddInsightModal = (
    explicitProp?: string,
    explicitMet?: string,
    explicitFy?: string
  ) => {
    if (!canEdit) return;
    const { defaultProp, defaultMet } = getContextualDefaults();
    const prop =
      explicitProp ||
      (propertyFilter !== "All" ? propertyFilter : defaultProp);
    const met = explicitMet || defaultMet;
    const fy =
      explicitFy ||
      (yearFilter !== "All" ? yearFilter : String(reviewYear || 2026));

    const defaultScreenName =
      activeTab === "property-analysis"
        ? propertySubView === "cash-management"
          ? "Cash Management"
          : propertySubView === "capital-management"
          ? "Capital Management"
          : "Property Analysis"
        : activeTab === "portfolio-overview"
        ? portfolioSubTab === "Summary"
          ? "Portfolio Overview"
          : `Portfolio Overview - ${portfolioSubTab}`
        : activeTab === "future-outlook"
        ? "Future Outlook"
        : activeTab === "insights"
        ? "Portfolio Management Insights"
        : "Executive Summary";

    setEditingInsightId(null);
    setNewInsightFy(fy);
    setNewInsightScreen(defaultScreenName);
    setNewInsightProperty(prop === "Portfolio-Wide" ? "" : prop);
    setNewInsightMetric(met);
    const initialList =
      activeTab === "insights"
        ? filteredInsights
        : getInsightsForMetric(
            met || selectedMetric,
            prop === "Portfolio-Wide" ? undefined : prop
          );
    setCurrentInsightIndex(initialList.length);
    setNewInsightManagement(true);
    setNewInsightHeading("");
    setNewInsightObservation("");
    setNewInsightRecommendation("");
    setNewInsightPriority(
      priorityFilter !== "All" ? priorityFilter : "High"
    );
    setNewInsightOwner("Adviser");
    setNewInsightAction("");
    setNewInsightNotes("");
    setInsightSaveMsg("");
    setIsAddInsightOpen(true);
  };

  const loadInsightFromItem = (item: ReviewInsightItem, idx: number) => {
    setCurrentInsightIndex(idx);
    setEditingInsightId(item.id);
    setNewInsightFy(item.fy || String(reviewYear || 2026));
    setNewInsightScreen(item.screen || "Portfolio Overview");
    setNewInsightProperty(
      item.property && item.property !== "Portfolio-Wide" ? item.property : ""
    );
    setNewInsightMetric(item.metric || "Gross Yield");
    setNewInsightManagement(
      String(item.maintenanceInsight || "").toLowerCase() !== "no"
    );
    setNewInsightHeading(item.heading || "");
    setNewInsightObservation(item.insight === "-" ? "" : item.insight);
    setNewInsightRecommendation(
      item.recommendation === "-" ? "" : item.recommendation
    );
    setNewInsightPriority(item.priority || "High");
    setNewInsightOwner(item.owner || "Adviser");
    setNewInsightAction(item.action === "Review" ? "" : (item.action || ""));
    setNewInsightNotes(item.notes === "-" ? "" : (item.notes || ""));
    setInsightSaveMsg("");
  };

  // Populate form with an existing insight when scrolling/navigating
  const loadInsightAtIndex = (
    idx: number,
    list: ReviewInsightItem[] = activeInsightList
  ) => {
    if (idx < 0 || idx >= list.length) return;
    loadInsightFromItem(list[idx], idx);
  };

  const handleSelectRow = (item: ReviewInsightItem) => {
    const idx = filteredInsights.findIndex((i) => i.id === item.id);
    loadInsightFromItem(item, idx !== -1 ? idx : 0);
    setIsAddInsightOpen(true);
  };

  const modalRecordedInsights =
    activeTab === "insights"
      ? filteredInsights
      : getInsightsForMetric(
          newInsightMetric || selectedMetric,
          newInsightProperty || currentProperty?.address
        );

  const isNewInsightMode = !editingInsightId;
  const hasPrevInsight =
    modalRecordedInsights.length > 0 &&
    (isNewInsightMode || currentInsightIndex > 0);
  const hasNextInsight =
    modalRecordedInsights.length > 0 &&
    Boolean(editingInsightId) &&
    currentInsightIndex < modalRecordedInsights.length - 1;

  const handlePrevInsight = () => {
    if (isNewInsightMode) {
      if (modalRecordedInsights.length > 0) {
        const lastIdx = modalRecordedInsights.length - 1;
        loadInsightFromItem(modalRecordedInsights[lastIdx], lastIdx);
      }
      return;
    }
    if (currentInsightIndex > 0 && modalRecordedInsights.length > 0) {
      const prevIdx = currentInsightIndex - 1;
      loadInsightFromItem(modalRecordedInsights[prevIdx], prevIdx);
    }
  };

  const handleNextInsight = () => {
    if (modalRecordedInsights.length === 0) return;
    if (currentInsightIndex < modalRecordedInsights.length - 1) {
      const nextIdx = currentInsightIndex + 1;
      loadInsightFromItem(modalRecordedInsights[nextIdx], nextIdx);
    } else if (currentInsightIndex === modalRecordedInsights.length - 1) {
      openAddInsightModal(
        newInsightProperty || currentProperty?.address,
        newInsightMetric || selectedMetric
      );
    }
  };

  useEffect(() => {
    if (!isAddInsightOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement as HTMLElement)?.tagName?.toLowerCase();
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") {
        return;
      }
      if (e.key === "ArrowLeft" && hasPrevInsight) {
        handlePrevInsight();
      } else if (e.key === "ArrowRight") {
        handleNextInsight();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAddInsightOpen, hasPrevInsight, hasNextInsight, currentInsightIndex, modalRecordedInsights]);

  const handleDeleteCurrentInsight = async () => {
    if (!canEdit) return;
    if (!editingInsightId) return;
    if (!window.confirm("Are you sure you want to delete this insight?")) return;
    try {
      const existingItem = insights.find((i) => i.id === editingInsightId);
      const targetReviewId = existingItem?.reviewId || effectiveReviewId;
      await deleteInsightApi(targetReviewId, editingInsightId);
      const remaining = insights.filter((i) => i.id !== editingInsightId);
      setInsights(remaining);
      await onDataChanged?.();

      const nextFiltered = remaining.filter((item) => {
        if (priorityFilter !== "All" && item.priority !== priorityFilter)
          return false;
        if (propertyFilter !== "All" && item.property !== propertyFilter)
          return false;
        if (yearFilter !== "All" && String(item.fy) !== String(yearFilter))
          return false;
        return true;
      });

      if (nextFiltered.length > 0) {
        const nextIdx = Math.min(currentInsightIndex, nextFiltered.length - 1);
        loadInsightFromItem(nextFiltered[nextIdx], nextIdx);
      } else {
        openAddInsightModal();
      }
    } catch (err) {
      console.error("Failed to delete insight:", err);
    }
  };

  const handleAddInsightSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!newInsightHeading.trim()) {
      setInsightSaveMsg("Please enter a heading for the insight.");
      return;
    }
    setIsSubmittingInsight(true);
    setInsightSaveMsg("");

    const screenName =
      activeTab === "property-analysis"
        ? propertySubView === "cash-management"
          ? "Cash Management"
          : propertySubView === "capital-management"
          ? "Capital Management"
          : "Property Analysis"
        : activeTab === "portfolio-overview"
        ? portfolioSubTab === "Summary"
          ? "Portfolio Overview"
          : `Portfolio Overview - ${portfolioSubTab}`
        : activeTab === "future-outlook"
        ? "Future Outlook"
        : activeTab === "insights"
        ? "Portfolio Management Insights"
        : "Executive Summary";

    try {
      const isPersistedEdit = Boolean(
        editingInsightId && insights.some((i) => i.id === editingInsightId)
      );
      if (isPersistedEdit && editingInsightId) {
        const existingItem = insights.find((i) => i.id === editingInsightId);
        const matchedExistingReview = dbHousehold?.reviews?.find(
          (r: any) => r.id === existingItem?.reviewId
        );
        const matchedReviewByFy = dbHousehold?.reviews?.find(
          (r: any) => String(r.financialYear) === String(newInsightFy)
        );
        const targetReview = matchedExistingReview || matchedReviewByFy || activeReview;
        const targetReviewId = targetReview?.id || existingItem?.reviewId || effectiveReviewId;

        const resolvedScreen =
          newInsightScreen.trim() || existingItem?.screen || screenName;
        const resolvedProperty =
          newInsightProperty || currentProperty?.address || "Portfolio-Wide";
        const resolvedManagement = newInsightManagement
          ? newInsightObservation.slice(0, 36) || "Yes"
          : "No";

        const res = await updateInsightApi(targetReviewId, editingInsightId, {
          criterionTitle: newInsightHeading.trim(),
          screen: resolvedScreen,
          propertyName: resolvedProperty,
          maintenanceInsight: resolvedManagement,
          metric: newInsightMetric,
          owner: newInsightOwner,
          action: newInsightAction.trim() || "Review",
          insight:
            newInsightObservation.trim() ||
            "Adviser observation recorded during annual review.",
          recommendation:
            newInsightRecommendation.trim() ||
            "Review and action during current financial year.",
          priority: newInsightPriority.toUpperCase(),
          adviserNotes:
            newInsightNotes.trim() ||
            `Updated in FY${newInsightFy || reviewYear} review`,
        });

        const finalId = res?.id || editingInsightId;
        const updatedItem: ReviewInsightItem = {
          id: finalId,
          fy: newInsightFy,
          reviewId: targetReviewId,
          screen: resolvedScreen,
          property: resolvedProperty,
          maintenanceInsight: resolvedManagement,
          metric: newInsightMetric,
          heading: newInsightHeading.trim(),
          insight: newInsightObservation.trim() || "-",
          recommendation: newInsightRecommendation.trim() || "-",
          priority: newInsightPriority,
          owner: newInsightOwner,
          action: newInsightAction.trim() || "Review",
          notes: newInsightNotes.trim() || "-",
        };

        setInsights((prev) =>
          prev.map((i) => (i.id === editingInsightId ? updatedItem : i))
        );
        setEditingInsightId(finalId);

        await onDataChanged?.();
        setInsightSaveMsg("Insight updated successfully!");
        setTimeout(() => setInsightSaveMsg(""), 3000);
      } else {
        const targetReview =
          dbHousehold?.reviews?.find(
            (r: any) => String(r.financialYear) === String(newInsightFy)
          ) || activeReview;
        const targetReviewId = targetReview?.id || effectiveReviewId;

        // Ensure review is in IN_PROGRESS if needed
        if (targetReview?.tchReviewStatus && targetReview.tchReviewStatus === "COMPLETED") {
          try {
            await updateReviewApi(targetReviewId, { tchReviewStatus: "IN_PROGRESS" });
          } catch (statusErr) {
            console.warn("Could not set review status to IN_PROGRESS:", statusErr);
          }
        }

        const resolvedScreen = newInsightScreen.trim() || screenName;
        const resolvedProperty =
          newInsightProperty || currentProperty?.address || "Portfolio-Wide";
        const resolvedManagement = newInsightManagement
          ? newInsightObservation.slice(0, 36) || "Yes"
          : "No";

        const res = await createInsightApi(targetReviewId, {
          criterionTitle: newInsightHeading.trim(),
          screen: resolvedScreen,
          propertyName: resolvedProperty,
          maintenanceInsight: resolvedManagement,
          metric: newInsightMetric,
          owner: newInsightOwner,
          action: newInsightAction.trim() || "Review",
          insight:
            newInsightObservation.trim() ||
            "Adviser observation recorded during annual review.",
          recommendation:
            newInsightRecommendation.trim() ||
            "Review and action during current financial year.",
          priority: newInsightPriority.toUpperCase(),
          adviserNotes:
            newInsightNotes.trim() ||
            `Added in FY${newInsightFy || reviewYear} review`,
        });

        if (res && res.id) {
          const newItem: ReviewInsightItem = {
            id: res.id,
            reviewId: targetReviewId,
            fy: String(targetReview?.financialYear || newInsightFy || reviewYear),
            screen: resolvedScreen,
            property: resolvedProperty,
            maintenanceInsight: resolvedManagement,
            metric: newInsightMetric,
            heading: newInsightHeading.trim(),
            insight: newInsightObservation.trim() || "-",
            recommendation: newInsightRecommendation.trim() || "-",
            priority: newInsightPriority,
            owner: newInsightOwner,
            action: newInsightAction.trim() || "Review",
            notes: newInsightNotes.trim() || "-",
          };
          setInsights((prev) => [newItem, ...prev]);
        }

        await onDataChanged?.();
        setIsAddInsightOpen(false);
      }
    } catch (err: any) {
      console.error("Failed to save insight:", err);
      setInsightSaveMsg(err?.message || "Failed to save insight. Please try again.");
      setTimeout(() => setInsightSaveMsg(""), 3500);
    } finally {
      setIsSubmittingInsight(false);
    }
  };

  const targetYear = 2026 + activeLevers.forecastHorizon;

  // Portfolio Overview & Future Outlook aggregations from DB properties & entities
  const portfolioStats = useMemo(() => {
    const validProps = propertiesList.filter((p) => p.id !== "empty-prop");
    const invProps = validProps.filter((p) => !p.isOwnerOccupied);
    const ooProps = validProps.filter((p) => p.isOwnerOccupied);

    const invVal = invProps.reduce((s, p) => s + (p.rawValue || 0), 0);
    const invLoans = invProps.reduce((s, p) => s + (p.rawLoans || 0), 0);
    const invEquity = Math.max(0, invVal - invLoans);
    const invLvr = invVal > 0 ? (invLoans / invVal) * 100 : 0;

    const ooVal = ooProps.reduce((s, p) => s + (p.rawValue || 0), 0);
    const ooLoans = ooProps.reduce((s, p) => s + (p.rawLoans || 0), 0);
    const ooEquity = Math.max(0, ooVal - ooLoans);

    const totalVal = invVal + ooVal;
    const totalLoans = invLoans + ooLoans;
    const totalEquity = Math.max(0, totalVal - totalLoans);
    const totalLvr = totalVal > 0 ? (totalLoans / totalVal) * 100 : 0;

    const usableEquity80 = Math.max(0, invVal * 0.8 - invLoans);

    const totalWeeklyRent = invProps.reduce(
      (s, p) => s + (p.rawWkRent || 0),
      0
    );
    const totalAnnualRent = invProps.reduce(
      (s, p) => s + (p.rawGrossRent || 0),
      0
    );
    const totalAnnualExpenses = invProps.reduce(
      (s, p) => s + (p.rawExpenses || 0),
      0
    );
    const totalDebtService = invProps.reduce(
      (s, p) => s + (p.rawDebtService || 0),
      0
    );
    const preTaxCashFlow =
      totalAnnualRent - totalAnnualExpenses - totalDebtService;
    const portfolioGrossYield =
      invVal > 0 ? (totalAnnualRent / invVal) * 100 : 4.61;
    const portfolioNetYield =
      invVal > 0
        ? (Math.max(0, totalAnnualRent - totalAnnualExpenses) / invVal) * 100
        : 3.5;
    const avgValuation =
      validProps.length > 0 ? Math.round(totalVal / validProps.length) : 0;
    const totalPurchasePrice = validProps.reduce(
      (s, p) => s + (Number(String(p.purchasePrice || "0").replace(/[^0-9]/g, "")) || 0),
      0
    );
    const totalLoansCount =
      validProps.reduce(
        (s, p) => s + ((p.loans && p.loans.length) || 0),
        0
      ) || (invLoans > 0 ? 1 : 0);

    const superBal = Array.isArray(dbHousehold?.entities)
      ? dbHousehold.entities.reduce(
          (s: number, e: any) => s + Number(e.superBalance || 0),
          0
        )
      : 0;

    const homeGrowthDec = (homeGrowthRate || 3.0) / 100;
    const invGrowthDec = (invGrowthRate || 5.0) / 100;

    const projectedHomeVal =
      ooVal > 0
        ? Math.round(ooVal * Math.pow(1 + homeGrowthDec, forecastHorizon))
        : 4629309;
    const projectedInvVal =
      invVal > 0
        ? Math.round(invVal * Math.pow(1 + invGrowthDec, forecastHorizon))
        : 6000000;
    const projectedInvEquity =
      invVal > 0 ? Math.max(0, projectedInvVal - invLoans) : 4766915;
    const projectedAfterTaxIncome =
      invVal > 0 ? Math.round(projectedInvEquity * 0.02488) : 118632;

    return {
      validProps,
      invProps,
      ooProps,
      invVal,
      invLoans,
      invEquity,
      invLvr,
      ooVal,
      ooLoans,
      ooEquity,
      totalVal,
      totalLoans,
      totalEquity,
      totalLvr,
      usableEquity80,
      totalWeeklyRent,
      totalAnnualRent,
      totalAnnualExpenses,
      totalDebtService,
      preTaxCashFlow,
      portfolioGrossYield,
      portfolioNetYield,
      avgValuation,
      totalPurchasePrice,
      totalLoansCount,
      superBal,
      projectedHomeVal,
      projectedInvEquity,
      projectedAfterTaxIncome,
    };
  }, [propertiesList, dbHousehold, homeGrowthRate, invGrowthRate, forecastHorizon]);

  // Dynamic calculations for Future Outlook interactive graph and sliders (aligned with PICFO PDF specification)
  const computeOutlook = useCallback(
    (levers: typeof activeLevers, _isA: boolean) => {
      const validProps = propertiesList.filter((p) => p.id !== "empty-prop");
      const ooProps = validProps.filter((p) => p.isOwnerOccupied);
      const smsfProps = validProps.filter((p) => !p.isOwnerOccupied && p.isSmsf);
      const invProps = validProps.filter((p) => !p.isOwnerOccupied && !p.isSmsf);

      const dbOoVal = ooProps.reduce((s, p) => s + (p.rawValue || 0), 0);
      const dbOoLoans = ooProps.reduce((s, p) => s + (p.rawLoans || 0), 0);
      const dbInvVal = invProps.reduce((s, p) => s + (p.rawValue || 0), 0);
      const dbInvLoans = invProps.reduce((s, p) => s + (p.rawLoans || 0), 0);
      const dbInvPurchasePrice = invProps.reduce(
        (s, p) => s + (p.rawPurchasePrice || p.rawValue || 0),
        0
      );

      const dbSmsfPropVal = smsfProps.reduce((s, p) => s + (p.rawValue || 0), 0);
      const dbSmsfLoans = smsfProps.reduce((s, p) => s + (p.rawLoans || 0), 0);
      const dbSmsfNetCashFlowAnnual = smsfProps.reduce(
        (s, p) => s + Math.max(0, (p.rawGrossRent || 0) - (p.rawExpenses || 0)),
        0
      );

      const dbSuperFromMembers = Array.isArray(dbHousehold?.members)
        ? dbHousehold.members.reduce(
            (s: number, m: any) => s + Number(m.currentSuperBalance || 0),
            0
          )
        : 0;
      const dbSuperFromEntities = Array.isArray(dbHousehold?.entities)
        ? dbHousehold.entities.reduce(
            (s: number, e: any) => s + Number(e.superBalance || 0),
            0
          )
        : 0;
      const dbSuperOther = dbSuperFromMembers > 0 ? dbSuperFromMembers : dbSuperFromEntities;

      // Baselines (real DB data with sensible fallbacks when household has no properties yet, plus optional adviser overrides)
      const defaultBaseHomeVal = dbOoVal > 0 ? dbOoVal : 790000;
      const defaultBaseHomeLoans = dbOoVal > 0 ? dbOoLoans : 480000;
      const baseHomeVal =
        foBaselineOverrides.homeVal !== undefined
          ? foBaselineOverrides.homeVal
          : defaultBaseHomeVal;
      const baseHomeLoans =
        foBaselineOverrides.homeLoans !== undefined
          ? foBaselineOverrides.homeLoans
          : defaultBaseHomeLoans;
      const baseHomeEquity = Math.max(0, baseHomeVal - baseHomeLoans);

      const defaultBaseInvVal = dbInvVal > 0 ? dbInvVal : 5100000;
      const defaultBaseInvLoans = dbInvVal > 0 ? dbInvLoans : 480000;
      const baseInvVal =
        foBaselineOverrides.invVal !== undefined
          ? foBaselineOverrides.invVal
          : defaultBaseInvVal;
      const baseInvLoans =
        foBaselineOverrides.invLoans !== undefined
          ? foBaselineOverrides.invLoans
          : defaultBaseInvLoans;
      const baseInvEquity = Math.max(0, baseInvVal - baseInvLoans);
      const defaultBaseInvPurchasePrice =
        dbInvPurchasePrice > 0 ? dbInvPurchasePrice : baseInvVal;
      const baseInvPurchasePrice =
        foBaselineOverrides.invCostBase !== undefined
          ? foBaselineOverrides.invCostBase
          : defaultBaseInvPurchasePrice;

      const baseSuperPropVal =
        foBaselineOverrides.superPropVal !== undefined
          ? foBaselineOverrides.superPropVal
          : dbSmsfPropVal;
      const defaultBaseSuperOtherVal =
        dbSuperOther > 0 ? dbSuperOther : dbSmsfPropVal > 0 ? 100000 : 650000;
      const baseSuperOtherVal =
        foBaselineOverrides.superOtherVal !== undefined
          ? foBaselineOverrides.superOtherVal
          : defaultBaseSuperOtherVal;
      const baseSuperLoans =
        foBaselineOverrides.superLoans !== undefined
          ? foBaselineOverrides.superLoans
          : dbSmsfLoans;
      const baseSuper = Math.max(0, baseSuperPropVal + baseSuperOtherVal - baseSuperLoans);

      // Client actual rates & terms from loan database (or baseline overrides)
      const defaultClientHomeRate =
        dbOoLoans > 0
          ? Math.round(
              (ooProps.reduce(
                (s, p) => s + (p.weightedInterestRate || 6.5) * (p.rawLoans || 0),
                0
              ) /
                dbOoLoans) *
                100
            ) / 100
          : 6.5;
      const clientHomeRate =
        foBaselineOverrides.homeRate !== undefined
          ? foBaselineOverrides.homeRate
          : defaultClientHomeRate;
      const defaultHomeRemainingTerm =
        dbOoLoans > 0
          ? Math.round(
              ooProps.reduce(
                (s, p) => s + (p.remainingTermYears || 29) * (p.rawLoans || 0),
                0
              ) / dbOoLoans
            )
          : 29;
      const homeRemainingTerm =
        foBaselineOverrides.homeTerm !== undefined
          ? Math.max(1, Math.round(foBaselineOverrides.homeTerm))
          : defaultHomeRemainingTerm;

      const defaultClientInvRate =
        dbInvLoans > 0
          ? Math.round(
              (invProps.reduce(
                (s, p) => s + (p.weightedInterestRate || 6.5) * (p.rawLoans || 0),
                0
              ) /
                dbInvLoans) *
                100
            ) / 100
          : 6.5;
      const clientInvRate =
        foBaselineOverrides.invRate !== undefined
          ? foBaselineOverrides.invRate
          : defaultClientInvRate;
      const defaultInvRemainingTerm =
        dbInvLoans > 0
          ? Math.round(
              invProps.reduce(
                (s, p) => s + (p.remainingTermYears || 29) * (p.rawLoans || 0),
                0
              ) / dbInvLoans
            )
          : 29;
      const invRemainingTerm =
        foBaselineOverrides.invTerm !== undefined
          ? Math.max(1, Math.round(foBaselineOverrides.invTerm))
          : defaultInvRemainingTerm;
      const defaultInvIsPI =
        dbInvLoans > 0 &&
        invProps.reduce((s, p) => s + (p.isPI ? p.rawLoans || 0 : 0), 0) >
          dbInvLoans / 2;
      const invIsPI =
        foBaselineOverrides.invIsPI !== undefined
          ? foBaselineOverrides.invIsPI
          : defaultInvIsPI;

      const defaultClientSuperRate =
        dbSmsfLoans > 0
          ? Math.round(
              (smsfProps.reduce(
                (s, p) => s + (p.weightedInterestRate || 7.5) * (p.rawLoans || 0),
                0
              ) /
                dbSmsfLoans) *
                100
            ) / 100
          : 6.5;
      const clientSuperRate =
        foBaselineOverrides.superRate !== undefined
          ? foBaselineOverrides.superRate
          : defaultClientSuperRate;
      const defaultSuperRemainingTerm =
        dbSmsfLoans > 0
          ? Math.round(
              smsfProps.reduce(
                (s, p) => s + (p.remainingTermYears || 22) * (p.rawLoans || 0),
                0
              ) / dbSmsfLoans
            )
          : 22;
      const superRemainingTerm =
        foBaselineOverrides.superTerm !== undefined
          ? Math.max(1, Math.round(foBaselineOverrides.superTerm))
          : defaultSuperRemainingTerm;

      // Client portfolio actual metrics for comparison
      const clientPortfolioCagr =
        dbInvVal > 0 && invProps.length > 0
          ? invProps.reduce(
              (s, p) => s + (p.rawGrowthPct || 3.8) * (p.rawValue || 0),
              0
            ) / dbInvVal
          : 3.8;
      const invTotalRent = invProps.reduce((s, p) => s + (p.rawGrossRent || 0), 0);
      const invTotalExp = invProps.reduce((s, p) => s + (p.rawExpenses || 0), 0);
      const rawDefaultClientPortfolioNetYield =
        dbInvVal > 0 && invTotalRent > 0
          ? (Math.max(0, invTotalRent - invTotalExp) / dbInvVal) * 100
          : portfolioStats.portfolioNetYield > 0
          ? portfolioStats.portfolioNetYield
          : 3.5;
      const defaultClientPortfolioNetYield =
        Math.round(rawDefaultClientPortfolioNetYield * 10) / 10;
      const clientPortfolioNetYield =
        foBaselineOverrides.invBaseYield !== undefined
          ? foBaselineOverrides.invBaseYield
          : defaultClientPortfolioNetYield;
      const clientHomeGrowth = ooProps[0]?.rawGrowthPct || 3.0;
      const clientSuperReturn = 6.0;

      const adultCount = Math.max(
        1,
        Array.isArray(dbHousehold?.members) && dbHousehold.members.length > 0
          ? dbHousehold.members.length
          : 2
      );

      // Global assumptions (formula-driven from System Settings)
      const invCgtDiscRow = Array.isArray(globalAssumptions.otherAssumptions)
        ? globalAssumptions.otherAssumptions.find((r) =>
            r.label.toLowerCase().includes("cgt discount (inv)")
          )
        : undefined;
      const parsedInvCgtDisc = invCgtDiscRow
        ? parseFloat(String(invCgtDiscRow.value).replace(/[^0-9.\-]/g, ""))
        : NaN;
      const cgtDiscountRate = Number.isFinite(parsedInvCgtDisc)
        ? Math.max(0, Math.min(1, parsedInvCgtDisc / 100))
        : 0.5; // 50% CGT discount per PDF developer instruction
      const superTaxRow = Array.isArray(globalAssumptions.otherAssumptions)
        ? globalAssumptions.otherAssumptions.find((r) =>
            r.label.toLowerCase().includes("tax on super income")
          )
        : undefined;
      const parsedSuperTax = superTaxRow
        ? parseFloat(String(superTaxRow.value).replace(/[^0-9.\-]/g, ""))
        : NaN;
      const superTaxRate = Number.isFinite(parsedSuperTax)
        ? Math.max(0, Math.min(1, parsedSuperTax / 100))
        : 0;
      const cgtRate = (globalAssumptions.cgtTaxRate ?? 30.0) / 100;
      const invReturnRate = (globalAssumptions.investmentReturn ?? 5.0) / 100;
      const incomeTaxRate = (globalAssumptions.incomeTaxRate ?? 30.0) / 100;
      const netReturnRate = invReturnRate * (1 - incomeTaxRate); // default 3.5%
      const netSuperReturnRate = invReturnRate * (1 - superTaxRate); // default 5.0% tax-free

      const T = levers.forecastHorizon;

      const gH = levers.homeGrowthRate / 100;
      const eH = levers.homeExtraRepayment;
      const rHomeAssumed = levers.homeInterestRate / 100;
      const rHomeCurrent = clientHomeRate / 100;
      const dP =
        levers.homeDownsizerPrice > 0 && levers.homeDownsizerPrice <= 2000
          ? levers.homeDownsizerPrice * 1000
          : levers.homeDownsizerPrice;

      const gI = levers.invGrowthRate / 100;
      const eI = levers.invExtraRepayment;
      const aI = levers.invAddlInvestment;
      const rInvAssumed = levers.invInterestRate / 100;
      const rInvCurrent = clientInvRate / 100;
      const yieldImprovement = Math.max(
        0,
        Math.round((levers.invNetYield - clientPortfolioNetYield) * 10000) /
          1000000
      );

      const rS = levers.superReturnRate / 100;
      const rSuperAssumed = levers.superInterestRate / 100;
      const cS = levers.superExtraContrib;

      // Helper: Standard monthly P&I repayment
      const calcMonthlyPI = (principal: number, annualRate: number, termYears: number) => {
        if (principal <= 0) return 0;
        const n = Math.max(1, Math.round(termYears * 12));
        const i = annualRate / 12;
        if (i <= 0) return principal / n;
        const factor = Math.pow(1 + i, n);
        return (principal * i * factor) / (factor - 1);
      };

      // 1. Owner-Occupied Contractual Monthly P&I Repayment (unchanged when rate changes)
      const ooContractualMonthly = calcMonthlyPI(
        baseHomeLoans,
        rHomeCurrent,
        homeRemainingTerm
      );
      const ooMonthlyRate = rHomeAssumed / 12;

      // 2. Investment Loan setup (IO or P&I)
      const invContractualPI = invIsPI
        ? calcMonthlyPI(baseInvLoans, rInvCurrent, invRemainingTerm)
        : 0;
      const invMonthlyRate = rInvAssumed / 12;

      // 3. Superannuation setup
      const superMonthlyRate = rSuperAssumed / 12;
      const superMonthlyGrowthFactor = Math.pow(1 + rS, 1 / 12);
      const superPropMonthlyCashFlow =
        foBaselineOverrides.superNetCashFlowMonthly !== undefined
          ? foBaselineOverrides.superNetCashFlowMonthly
          : dbSmsfNetCashFlowAnnual / 12;
      const superAvailableMonthlyCash = Math.max(0, superPropMonthlyCashFlow + cS);

      // Monthly simulation across max(T, 20) years (and slightly beyond for smooth chart)
      const maxSimYears = Math.max(Math.ceil(T * 1.12), 23);
      let ooDebt = baseHomeLoans;
      let ooDebtBaselineRate = baseHomeLoans;
      let invDebt = baseInvLoans;
      let superPropVal = baseSuperPropVal;
      let superOtherVal = baseSuperOtherVal;
      let superDebt = baseSuperLoans;
      let superLoanPayoffYear: number | null = null;
      let extraAnnualCashFromYield = Math.round(baseInvVal * yieldImprovement);

      const yearlySnapshots: {
        year: number;
        hVal: number;
        hDebt: number;
        hDebtBaseline: number;
        hEquity: number;
        iVal: number;
        iDebt: number;
        iEquity: number;
        sAssets: number;
        sDebt: number;
        sNet: number;
      }[] = [
        {
          year: 0,
          hVal: baseHomeVal,
          hDebt: baseHomeLoans,
          hDebtBaseline: baseHomeLoans,
          hEquity: baseHomeEquity,
          iVal: baseInvVal,
          iDebt: baseInvLoans,
          iEquity: baseInvEquity,
          sAssets: baseSuperPropVal + baseSuperOtherVal,
          sDebt: baseSuperLoans,
          sNet: baseSuper,
        },
      ];

      for (let yr = 1; yr <= maxSimYears; yr++) {
        for (let m = 1; m <= 12; m++) {
          const totalMonth = (yr - 1) * 12 + m;

          // A. Owner-Occupied Monthly P&I Loan Amortization
          if (ooDebt > 0) {
            const interest = ooDebt * ooMonthlyRate;
            const totalPayment = ooContractualMonthly + eH;
            const principalPaid = Math.min(ooDebt, Math.max(0, totalPayment - interest));
            ooDebt = Math.max(0, ooDebt - principalPaid);
          }
          if (ooDebtBaselineRate > 0) {
            const baseInterest = ooDebtBaselineRate * (rHomeCurrent / 12);
            const basePayment = ooContractualMonthly + eH;
            const basePrincipal = Math.min(
              ooDebtBaselineRate,
              Math.max(0, basePayment - baseInterest)
            );
            ooDebtBaselineRate = Math.max(0, ooDebtBaselineRate - basePrincipal);
          }

          // B. Investment Property Monthly Debt Reduction (extra + growing net yield + rate savings)
          const curInvValMonth =
            baseInvVal * Math.pow(1 + gI, totalMonth / 12) +
            (aI > 0 && totalMonth > 60
              ? aI * Math.pow(1 + gI, (totalMonth - 60) / 12)
              : 0);
          const monthlyYieldCash = (curInvValMonth * yieldImprovement) / 12;

          if (invDebt > 0) {
            const interest = invDebt * invMonthlyRate;
            if (invIsPI) {
              const totalPayment = invContractualPI + eI + monthlyYieldCash;
              const principalPaid = Math.min(
                invDebt,
                Math.max(0, totalPayment - interest)
              );
              invDebt = Math.max(0, invDebt - principalPaid);
            } else {
              const rateSavings = Math.max(
                0,
                ((rInvCurrent - rInvAssumed) / 12) * invDebt
              );
              const principalReduction = Math.min(
                invDebt,
                eI + monthlyYieldCash + rateSavings
              );
              invDebt = Math.max(0, invDebt - principalReduction);
            }
          }

          // C. Superannuation Monthly Growth & Loan Payoff / Redirection
          superPropVal *= superMonthlyGrowthFactor;
          superOtherVal *= superMonthlyGrowthFactor;

          if (superDebt > 0) {
            const interest = superDebt * superMonthlyRate;
            const payoffNeeded = superDebt + interest;
            if (superAvailableMonthlyCash >= payoffNeeded) {
              const surplusCash = superAvailableMonthlyCash - payoffNeeded;
              superDebt = 0;
              if (superLoanPayoffYear === null) {
                superLoanPayoffYear = yr;
              }
              superOtherVal += surplusCash;
            } else {
              superDebt = Math.max(0, superDebt + interest - superAvailableMonthlyCash);
              if (superDebt === 0 && superLoanPayoffYear === null) {
                superLoanPayoffYear = yr;
              }
            }
          } else {
            superOtherVal += superAvailableMonthlyCash;
          }
        }

        const hValYr = baseHomeVal * Math.pow(1 + gH, yr);
        const iValYr =
          baseInvVal * Math.pow(1 + gI, yr) +
          (aI > 0 && yr >= 5 ? aI * Math.pow(1 + gI, yr - 5) : 0);
        const sAssetsYr = superPropVal + superOtherVal;
        const sNetYr = Math.max(0, sAssetsYr - superDebt);

        yearlySnapshots.push({
          year: yr,
          hVal: hValYr,
          hDebt: ooDebt,
          hDebtBaseline: ooDebtBaselineRate,
          hEquity: Math.max(0, hValYr - ooDebt),
          iVal: iValYr,
          iDebt: invDebt,
          iEquity: Math.max(0, iValYr - invDebt),
          sAssets: sAssetsYr,
          sDebt: superDebt,
          sNet: sNetYr,
        });
      }

      const snapT = yearlySnapshots[T] || yearlySnapshots[yearlySnapshots.length - 1];

      // 1. Owner-Occupied Downsizing at Year T (PDF Pages 3, 7, 8)
      const projectedHomeVal = Math.round(snapT.hVal);
      const projectedHomeDebt = Math.round(snapT.hDebt);
      const projectedHomeDebtBaseline = Math.round(snapT.hDebtBaseline);
      const homeRateDebtBenefit = Math.max(
        0,
        projectedHomeDebtBaseline - projectedHomeDebt
      );
      const projectedHomeEquity = Math.max(0, projectedHomeVal - projectedHomeDebt);
      const projectedDownsizerPrice =
        dP > 0 ? Math.round(dP * Math.pow(1 + gH, T)) : 0;
      const releasedCapital =
        dP > 0
          ? Math.max(0, projectedHomeVal - projectedHomeDebt - projectedDownsizerPrice)
          : 0;
      const maxSuperDownsize = 300000 * adultCount;
      const downsizeToSuper =
        dP > 0 ? Math.min(releasedCapital, maxSuperDownsize) : 0;
      const downsizeToInvestedCapital = Math.max(
        0,
        releasedCapital - downsizeToSuper
      );
      const downsizeSuperIncome = Math.round(downsizeToSuper * netSuperReturnRate);
      const downsizePersonalPreTaxIncome = Math.round(
        downsizeToInvestedCapital * invReturnRate
      );
      const downsizePersonalAfterTaxIncome = Math.round(
        downsizeToInvestedCapital * netReturnRate
      );

      // 2. Investment Property Net Equity & Revised CGT at Year T (PDF Page 15)
      const projectedInvVal = Math.round(snapT.iVal);
      const projectedInvDebt = Math.round(snapT.iDebt);
      const projectedInvEquity = Math.max(0, projectedInvVal - projectedInvDebt);

      const invCostBase = baseInvPurchasePrice + aI;
      const totalCapitalGain = Math.max(0, projectedInvVal - invCostBase);
      const discountedGain = totalCapitalGain * (1 - cgtDiscountRate);
      const totalCgt = Math.round(discountedGain * cgtRate);

      // 3. Personal Invested Capital & After-Tax Income (PDF Pages 8, 15)
      const invOnlyInvestedCapital = Math.max(0, projectedInvEquity - totalCgt);
      const invOnlyAfterTaxIncome = Math.round(
        invOnlyInvestedCapital * netReturnRate
      );
      const invOnlyAfterTaxMonthly = Math.round(
        (invOnlyInvestedCapital * netReturnRate) / 12
      );
      const projectedInvestedCapital = Math.max(
        0,
        projectedInvEquity - totalCgt + downsizeToInvestedCapital
      );
      const projectedAfterTaxIncome = Math.round(
        projectedInvestedCapital * netReturnRate
      );
      const projectedAfterTaxMonthly = Math.round(
        (projectedInvestedCapital * netReturnRate) / 12
      );

      // 4. Superannuation Retirement Position & Tax-Free Income (PDF Page 19)
      const projectedSuperAssets = Math.round(snapT.sAssets);
      const projectedSuperDebt = Math.round(snapT.sDebt);
      const projectedSuperNetBeforeDownsize = Math.round(snapT.sNet);
      const projectedSuperBal = Math.round(snapT.sNet + downsizeToSuper);
      const projectedSuperPensionIncome = Math.round(
        projectedSuperBal * netSuperReturnRate
      );
      const projectedSuperPensionMonthly = Math.round(
        (projectedSuperBal * netSuperReturnRate) / 12
      );

      // 5. Total Projected After-Tax Income & Total Net Assets at Retirement
      const projectIncomeTotal = Math.round(
        projectedAfterTaxIncome + projectedSuperPensionIncome
      );
      const effectiveHomeAssetAtRetirement =
        dP > 0
          ? Math.min(projectedHomeEquity, projectedDownsizerPrice)
          : projectedHomeEquity;
      const totalAssetsAtRetirement = Math.round(
        effectiveHomeAssetAtRetirement +
          projectedInvestedCapital +
          projectedSuperBal
      );

      // SVG Chart Geometry (driven by real simulated trajectories)
      const chartMaxX = Math.max(T, 5);
      // Sample 5 evenly spaced points from 0 to T, plus slight visual tail
      const stepYr = chartMaxX / 4;
      const tickYears = [0, stepYr, stepYr * 2, stepYr * 3, chartMaxX];

      const getSnapAt = (yrFloat: number) => {
        const lo = Math.max(0, Math.min(yearlySnapshots.length - 1, Math.floor(yrFloat)));
        const hi = Math.max(0, Math.min(yearlySnapshots.length - 1, Math.ceil(yrFloat)));
        const frac = yrFloat - lo;
        const a = yearlySnapshots[lo];
        const b = yearlySnapshots[hi];
        return {
          hEquity: a.hEquity + (b.hEquity - a.hEquity) * frac,
          iEquity: a.iEquity + (b.iEquity - a.iEquity) * frac,
          sNet: a.sNet + (b.sNet - a.sNet) * frac,
        };
      };

      const targetCapitalNeeded = Math.round(
        levers.incomeGoal / Math.max(0.01, invReturnRate)
      );

      const maxCurveVal = Math.max(
        snapT.hEquity,
        snapT.iEquity,
        snapT.sNet,
        targetCapitalNeeded,
        1000000
      );
      // Nice Y-axis ceiling (minimum $2.0M, steps of $2M up to $10M, then $5M steps)
      const yMax =
        maxCurveVal <= 2000000
          ? 2000000
          : maxCurveVal <= 5000000
          ? 5000000
          : maxCurveVal <= 10000000
          ? 10000000
          : Math.ceil(maxCurveVal / 5000000) * 5000000;

      const yTicks = [5, 4, 3, 2, 1, 0].map((idx) => {
        const v = (yMax / 5) * idx;
        return {
          val: v === 0 ? "$0" : `$${(v / 1000000).toFixed(1)}M`,
          y: 275 - (idx / 5) * 250,
        };
      });

      const xForT = (t: number) => 85 + (Math.min(chartMaxX * 1.12, Math.max(0, t)) / chartMaxX) * 720;
      const yForVal = (val: number) =>
        275 - (Math.min(yMax, Math.max(0, val)) / yMax) * 250;

      const spline = (pts: { x: number; y: number }[]) => {
        if (pts.length === 0) return "";
        let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
        for (let idx = 0; idx < pts.length - 1; idx++) {
          const p0 = pts[idx === 0 ? 0 : idx - 1];
          const p1 = pts[idx];
          const p2 = pts[idx + 1];
          const p3 = pts[idx + 2 < pts.length ? idx + 2 : idx + 1];
          const cp1x = p1.x + (p2.x - p0.x) / 6;
          const cp1y = p1.y + (p2.y - p0.y) / 6;
          const cp2x = p2.x - (p3.x - p1.x) / 6;
          const cp2y = p2.y - (p3.y - p1.y) / 6;
          d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(
            1
          )} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
        }
        return d;
      };

      const curveTailYr = chartMaxX * 1.11;
      const curveYears = [...tickYears, curveTailYr];

      const ptsTeal = curveYears.map((yr) => ({
        x: xForT(yr),
        y: yForVal(getSnapAt(yr).hEquity),
      }));
      const ptsOrange = curveYears.map((yr) => ({
        x: xForT(yr),
        y: yForVal(getSnapAt(yr).iEquity),
      }));
      const ptsPurple = curveYears.map((yr) => ({
        x: xForT(yr),
        y: yForVal(getSnapAt(yr).sNet),
      }));
      const ptsTarget = curveYears.map((yr) => ({
        x: xForT(yr),
        y: yForVal(
          targetCapitalNeeded * (0.35 + 0.65 * (yr / Math.max(1, chartMaxX)))
        ),
      }));

      const pathTeal = spline(ptsTeal);
      const pathOrange = spline(ptsOrange);
      const pathPurple = spline(ptsPurple);
      const pathTarget = spline(ptsTarget);

      const markerX = xForT(T);
      const markerYTeal = yForVal(snapT.hEquity);
      const markerYOrange = yForVal(snapT.iEquity);
      const markerYPurple = yForVal(snapT.sNet);
      const markerYTarget = yForVal(targetCapitalNeeded);

      const xTicks = tickYears.map((yr) => {
        const roundedYr = Math.round(yr);
        return {
          l1: roundedYr === 0 ? "Today" : `+${roundedYr} years`,
          l2: `(FY${2026 + roundedYr})`,
          x: xForT(yr),
        };
      });

      const series = tickYears.map((yr) => {
        const s = getSnapAt(yr);
        return {
          t: yr,
          h: Math.round(s.hEquity),
          i: Math.round(s.iEquity),
          s: Math.round(s.sNet),
        };
      });

      const computeAtYear = (t: number) => {
        const s = getSnapAt(t);
        return {
          t,
          hEquity: Math.round(s.hEquity),
          iEquity: Math.round(s.iEquity),
          sBal: Math.round(s.sNet),
        };
      };

      return {
        baseHomeVal,
        baseHomeLoans,
        baseHomeEquity,
        homeRemainingTerm,
        ooContractualMonthly: Math.round(ooContractualMonthly),
        ooTotalMonthly: Math.round(ooContractualMonthly + eH),
        projectedHomeDebtBaseline,
        homeRateDebtBenefit,
        baseInvVal,
        baseInvPurchasePrice,
        invCostBase,
        baseInvLoans,
        baseInvEquity,
        invIsPI,
        invRemainingTerm,
        invPropCount: invProps.length || 2,
        baseSuper,
        baseSuperPropVal,
        baseSuperOtherVal,
        baseSuperLoans,
        superRemainingTerm,
        superPropMonthlyCashFlow: Math.round(superPropMonthlyCashFlow),
        superAvailableMonthlyCash: Math.round(superAvailableMonthlyCash),
        superLoanPayoffYear,
        projectedHomeVal,
        projectedHomeDebt,
        finalProjectedHomeVal: projectedHomeVal,
        originalHomeVal: projectedHomeVal,
        downsizerCostToday: dP,
        projectedDownsizerPrice,
        projectedInvVal,
        projectedInvDebt,
        projectedInvEquity,
        invOnlyInvestedCapital,
        invOnlyAfterTaxIncome,
        invOnlyAfterTaxMonthly,
        projectedInvestedCapital,
        projectedAfterTaxIncome,
        projectedAfterTaxMonthly,
        projectedSuperAssets,
        projectedSuperDebt,
        projectedSuperNetBeforeDownsize,
        projectedSuperBal,
        projectedSuperPensionIncome,
        projectedSuperPensionMonthly,
        projectIncomeTotal,
        totalAssetsAtRetirement,
        releasedCapital,
        downsizeToSuper,
        downsizeSuperIncome,
        downsizeToInvestedCapital,
        downsizePersonalPreTaxIncome,
        downsizePersonalAfterTaxIncome,
        cgtPre: 0,
        cgtPost: totalCgt,
        totalCgt,
        cgtDiscountPct: Math.round(cgtDiscountRate * 100),
        cgtTaxPct: Math.round(cgtRate * 100),
        invNetReturnPct: Number((netReturnRate * 100).toFixed(2)),
        invReturnPct: Number((invReturnRate * 100).toFixed(2)),
        clientPortfolioCagr,
        clientPortfolioNetYield,
        clientHomeGrowth,
        clientHomeRate,
        clientInvRate,
        clientSuperRate,
        clientSuperReturn,
        adultCount,
        extraAnnualCashFromYield,
        targetCapitalNeeded,
        pathHome: pathTeal,
        pathInv: pathOrange,
        pathSuper: pathPurple,
        pathTeal,
        pathOrange,
        pathPurple,
        pathTarget,
        markerX,
        markerYHome: markerYTeal,
        markerYInv: markerYOrange,
        markerYSuper: markerYPurple,
        markerYTeal,
        markerYOrange,
        markerYPurple,
        markerYTarget,
        yTicks,
        xTicks,
        computeAtYear,
        xForT,
        yForVal,
        series,
      };
    },
    [
      propertiesList,
      dbHousehold,
      globalAssumptions,
      portfolioStats,
      superForecastsEnabled,
      foBaselineOverrides,
    ]
  );

  const dataA = useMemo(
    () =>
      computeOutlook(
        {
          forecastHorizon,
          homeGrowthRate,
          homeExtraRepayment,
          homeInterestRate,
          homeDownsizerPrice,
          invGrowthRate,
          invNetYield,
          invInterestRate,
          invExtraRepayment,
          invAddlInvestment,
          superReturnRate,
          superInterestRate,
          superExtraContrib,
          incomeGoal,
        },
        true
      ),
    [
      computeOutlook,
      forecastHorizon,
      homeGrowthRate,
      homeExtraRepayment,
      homeInterestRate,
      homeDownsizerPrice,
      invGrowthRate,
      invNetYield,
      invInterestRate,
      invExtraRepayment,
      invAddlInvestment,
      superReturnRate,
      superInterestRate,
      superExtraContrib,
      incomeGoal,
    ]
  );

  const dataB = useMemo(
    () => computeOutlook(scenarioBLevers, false),
    [computeOutlook, scenarioBLevers]
  );

  const futureOutlookData = activeScenario === "a" ? dataA : dataB;
  const surplus = dataB.projectIncomeTotal - dataA.projectIncomeTotal;

  // Initialize Scenario A interest rate & yield levers to the household's actual DB rates on first load
  useEffect(() => {
    const hId = dbHousehold?.id ? String(dbHousehold.id) : null;
    if (hId && syncedFoHouseholdId !== hId) {
      setFoBaselineOverrides({});
      setEditingFoBaselineCard(null);
      if (propertiesList.some((p) => p.id !== "empty-prop")) {
        setHomeInterestRate(Math.round(dataA.clientHomeRate * 100) / 100);
        setInvInterestRate(Math.round(dataA.clientInvRate * 100) / 100);
        setSuperInterestRate(Math.round(dataA.clientSuperRate * 100) / 100);
        setInvNetYield(Math.round(dataA.clientPortfolioNetYield * 10) / 10);
        setSyncedFoHouseholdId(hId);
      }
    }
  }, [
    dbHousehold?.id,
    syncedFoHouseholdId,
    propertiesList,
    dataA.clientHomeRate,
    dataA.clientInvRate,
    dataA.clientSuperRate,
    dataA.clientPortfolioNetYield,
  ]);

  // Live dynamic Executive Summary calculations derived from DB properties, loans, System Settings benchmarks & Future Outlook
  const dynamicExecSummary = useMemo(() => {
    const validProps = portfolioStats.validProps;
    const invProps = portfolioStats.invProps;
    const totalVal = portfolioStats.totalVal;
    const totalEquity = portfolioStats.totalEquity;
    const totalLoans = portfolioStats.totalLoans;
    const totalLvr = portfolioStats.totalLvr;
    const preTaxCashFlow = portfolioStats.preTaxCashFlow;

    // 1. Value-weighted Total Property Return (%)
    const weightedReturnNum =
      totalVal > 0
        ? validProps.reduce((sum, p) => {
            const ret =
              parseFloat(String(p.totalReturn || "0").replace(/[^0-9.-]/g, "")) ||
              0;
            return sum + ret * (p.rawValue || 0);
          }, 0) / totalVal
        : 0;
    const totalPropReturnNum = Number(weightedReturnNum.toFixed(1));
    const totalPropReturnStr = `${totalPropReturnNum.toFixed(1)}%`;

    // 2. Total ROE (%) = (Annual Capital Growth + Pre-Tax Net Cash Flow) / Total Equity
    const totalAnnualGrowth = validProps.reduce(
      (sum, p) => sum + (p.rawValue || 0) * ((p.rawGrowthPct ?? 0) / 100),
      0
    );
    const rawRoeNum =
      totalEquity > 0
        ? ((totalAnnualGrowth + preTaxCashFlow) / totalEquity) * 100
        : 0;
    const totalRoeNum = Number(
      Math.max(-50, Math.min(50, rawRoeNum)).toFixed(1)
    );
    const totalRoeStr = `${totalRoeNum.toFixed(1)}%`;

    // 3. Cash Cover (Months) from total offset / cash reserves vs monthly cash outflow
    const totalOffsetBalance = validProps.reduce(
      (sum, p) => sum + (p.rawOffsetBalance || 0),
      0
    );
    const monthlyShortfall =
      preTaxCashFlow < 0
        ? Math.abs(preTaxCashFlow) / 12
        : (portfolioStats.totalAnnualExpenses + portfolioStats.totalDebtService) /
          12;
    let cashCoverVal = "0.0 Months";
    if (totalOffsetBalance > 0 && monthlyShortfall > 0) {
      const months = totalOffsetBalance / monthlyShortfall;
      cashCoverVal =
        months >= 60 ? "60.0+ Months" : `${months.toFixed(1)} Months`;
    } else if (totalOffsetBalance > 0) {
      cashCoverVal = "24.0+ Months";
    } else if (validProps.length > 0 && preTaxCashFlow >= 0) {
      cashCoverVal = "Cash Positive";
    }

    // 4. Resolve alternative benchmarks dynamically from System Settings (falling back to standard AU benchmarks)
    const resolveBenchmarkPct = (
      keywords: string[],
      fallbackPct: number
    ): number => {
      const match = systemBenchmarks.find((bm: any) => {
        const nameLow = String(bm?.name || "").toLowerCase();
        return keywords.some((kw) => nameLow.includes(kw));
      });
      if (!match) return fallbackPct;
      const hv = Array.isArray(match.historicalValues)
        ? match.historicalValues
        : [];
      const latestHv = hv[hv.length - 1];
      const rawStr = String(latestHv?.value || match.latestFy || "").trim();
      const parsed = parseFloat(rawStr.replace(/[^0-9.-]/g, ""));
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 40) {
        return fallbackPct;
      }
      return Number(parsed.toFixed(1));
    };

    const asx200Pct = resolveBenchmarkPct(["asx", "australian shares", "equit"], 9.0);
    const superGrowthPct = resolveBenchmarkPct(["super", "growth"], 8.5);
    const termDepositPct = resolveBenchmarkPct(
      ["term deposit", "cash rate", "rba"],
      4.0
    );
    const similarPropBenchmark =
      validProps.length > 1
        ? totalPropReturnNum
        : resolveBenchmarkPct(["residential", "property", "corelogic"], 6.2);

    const benchmarkBars = [
      {
        label: "Total ROE",
        pctNum: totalRoeNum,
        pctLabel: totalRoeStr,
        barColor: "bg-[#00943e]",
        labelWeight: "font-semibold",
      },
      {
        label: "ASX 200",
        pctNum: asx200Pct,
        pctLabel: `${asx200Pct.toFixed(1)}%`,
        barColor: "bg-[#7390aa]",
        labelWeight: "font-medium",
      },
      {
        label: "Super – Growth",
        pctNum: superGrowthPct,
        pctLabel: `${superGrowthPct.toFixed(1)}%`,
        barColor: "bg-[#7390aa]",
        labelWeight: "font-medium",
      },
      {
        label: "Total Property Return",
        pctNum: totalPropReturnNum,
        pctLabel: totalPropReturnStr,
        barColor: "bg-[#0879ff]",
        labelWeight: "font-medium",
      },
      {
        label: "Term Deposit",
        pctNum: termDepositPct,
        pctLabel: `${termDepositPct.toFixed(1)}%`,
        barColor: "bg-[#7390aa]",
        labelWeight: "font-medium",
      },
    ].sort((a, b) => b.pctNum - a.pctNum);

    // 5. Loan & property analytics for dynamic Verdict, Opportunities, Risks & Initiatives
    const shortAddr = (addr?: string) =>
      String(addr || "Portfolio Property").split(",")[0].trim();

    const highRateLoansCount = validProps.reduce(
      (sum, p) => sum + (p.highRateLoansCount || 0),
      0
    );
    const potentialRefiSavings = validProps.reduce(
      (sum, p) => sum + (p.potentialRefiSavings || 0),
      0
    );
    const variableLoansTotal = validProps.reduce(
      (sum, p) => sum + (p.variableLoansTotal || 0),
      0
    );
    const variableLoansPct =
      totalLoans > 0 ? Math.round((variableLoansTotal / totalLoans) * 100) : 0;
    const avgInterestRate =
      totalLoans > 0
        ? validProps.reduce(
            (sum, p) =>
              sum + (p.rawLoans || 0) * (p.weightedInterestRate ?? 6.2),
            0
          ) / totalLoans
        : 0;

    const propsSortedByReturn = [...validProps].sort((a, b) => {
      const ra = parseFloat(String(a.totalReturn || "0").replace(/[^0-9.-]/g, "")) || 0;
      const rb = parseFloat(String(b.totalReturn || "0").replace(/[^0-9.-]/g, "")) || 0;
      return ra - rb;
    });
    const lowestReturnProp = propsSortedByReturn[0];
    const underperformingCount = validProps.filter((p) => {
      const r = parseFloat(String(p.totalReturn || "0").replace(/[^0-9.-]/g, "")) || 0;
      return r < similarPropBenchmark - 0.25;
    }).length;

    const highestExpenseProp = [...invProps].sort((a, b) => {
      const ratioA =
        (a.rawGrossRent || 0) > 0 ? (a.rawExpenses || 0) / (a.rawGrossRent || 1) : 0;
      const ratioB =
        (b.rawGrossRent || 0) > 0 ? (b.rawExpenses || 0) / (b.rawGrossRent || 1) : 0;
      return ratioB - ratioA;
    })[0];
    const highestExpenseSavings = highestExpenseProp
      ? Math.max(500, Math.round((highestExpenseProp.rawExpenses || 0) * 0.15))
      : 0;

    const lowestYieldProp = [...invProps].sort(
      (a, b) => (a.yieldPct || 0) - (b.yieldPct || 0)
    )[0];
    const rentResetUplift = lowestYieldProp
      ? Math.max(520, Math.round((lowestYieldProp.rawGrossRent || 0) * 0.05))
      : 0;

    const fyTarget = Number(reviewYear || 2026) + forecastHorizon;
    const displayHousehold = householdName || "Household";

    const verdictDefault =
      validProps.length > 0
        ? `The ${displayHousehold} property portfolio (${validProps.length} ${
            validProps.length === 1 ? "property" : "properties"
          }) demonstrates ${
            totalLvr <= 65 ? "strong" : "solid"
          } capital resilience with aggregate equity of ${fmtMillions(
            totalEquity
          )} and a ${totalLvr.toFixed(1)}% LVR. ${
            preTaxCashFlow < 0
              ? `With pre-tax cash flow of ${fmtMoney(
                  preTaxCashFlow
                )} p.a., focused mortgage refinancing and rental yield optimization can improve cash flow neutrality.`
              : `Positive pre-tax cash flow of ${fmtMoney(
                  preTaxCashFlow
                )} p.a. positions the portfolio well for continued debt reduction and compounding equity growth.`
          }`
        : `Add properties and financial data for ${displayHousehold} to generate a live portfolio performance verdict.`;

    const objectiveDefault = `Achieve ${fmtMoney(
      incomeGoal
    )} p.a. in net passive cash flow from residential property assets by FY${fyTarget}, while maintaining loan-to-value ratios below 50%.`;

    const opportunities = [
      {
        title: "01. Refinance higher-rate loans",
        desc:
          highRateLoansCount > 0
            ? `${highRateLoansCount} ${
                highRateLoansCount === 1 ? "loan is" : "loans are"
              } priced above market benchmark rates (avg ${avgInterestRate.toFixed(
                2
              )}%).`
            : totalLoans > 0
            ? `Review current ${avgInterestRate.toFixed(
                2
              )}% weighted loan pricing against sharper market offers.`
            : "No active debt facilities requiring refinancing.",
        amount:
          potentialRefiSavings > 0
            ? `${fmtMoney(potentialRefiSavings)} p.a.`
            : "$0 p.a.",
      },
      {
        title: "02. Reduce property operating costs",
        desc: highestExpenseProp
          ? `${shortAddr(
              highestExpenseProp.address
            )} carries ${fmtMoney(
              highestExpenseProp.rawExpenses || 0
            )} p.a. in holding & management costs.`
          : "Review insurance, strata, and management fees across portfolio properties.",
        amount:
          highestExpenseSavings > 0
            ? `${fmtMoney(highestExpenseSavings)} p.a.`
            : "$0 p.a.",
      },
      {
        title: "03. Review and reset rents",
        desc: lowestYieldProp
          ? `${shortAddr(
              lowestYieldProp.address
            )} is currently yielding ${(lowestYieldProp.yieldPct || 0).toFixed(
              2
            )}% gross (${fmtMoney(lowestYieldProp.rawWkRent || 0)}/wk).`
          : "Benchmark rental income against current suburb market rents.",
        amount:
          rentResetUplift > 0 ? `${fmtMoney(rentResetUplift)} p.a.` : "$0 p.a.",
      },
    ];

    const risks = [
      {
        title: "Interest-rate exposure",
        desc:
          totalLoans > 0
            ? `${variableLoansPct}% of total debt (${fmtMillions(
                variableLoansTotal
              )}) is variable at an average rate of ${avgInterestRate.toFixed(
                2
              )}%, increasing sensitivity to rate movements.`
            : "Minimal interest-rate exposure with no active loan balances recorded.",
      },
      {
        title: "Property performance risk",
        desc:
          underperformingCount > 0 && lowestReturnProp
            ? `${underperformingCount} ${
                underperformingCount === 1 ? "property is" : "properties are"
              } tracking below benchmark — review ${shortAddr(
                lowestReturnProp.address
              )} (${lowestReturnProp.totalReturn} return).`
            : lowestReturnProp
            ? `Monitor ${shortAddr(
                lowestReturnProp.address
              )} (${lowestReturnProp.totalReturn} total return) to ensure it remains aligned with portfolio targets.`
            : "Add properties to monitor asset-level performance risks.",
      },
      {
        title: "Leverage & concentration",
        desc:
          validProps.length > 0
            ? `Portfolio LVR sits at ${totalLvr.toFixed(1)}% across ${
                validProps.length
              } residential ${
                validProps.length === 1 ? "asset" : "assets"
              } (${fmtMillions(totalVal)} total value).`
            : "Portfolio diversification metrics will calculate once properties are added.",
      },
    ];

    const currentPathNum = Math.round(dataA.projectIncomeTotal || 0);
    const actionsNum = Math.round(dataB.projectIncomeTotal || 0);
    const trackGoalDefault = `${fmtMoney(incomeGoal)} p.a.`;
    const trackCurrentPathDefault = fmtMoney(currentPathNum);
    const trackActionsDefault = fmtMoney(actionsNum);
    const trackNarrativeDefault = `With the identified actions, your portfolio could provide around ${fmtMoney(
      actionsNum
    )} p.a. in ${forecastHorizon} years, ${
      actionsNum >= incomeGoal ? "above" : "below"
    } your ${fmtMoney(incomeGoal)} target.`;

    const initiatives = [
      {
        title: "1. Optimise portfolio cash flow",
        desc:
          potentialRefiSavings + highestExpenseSavings > 0
            ? `– target ${fmtMoney(
                potentialRefiSavings + highestExpenseSavings
              )} p.a. via refinancing & cost reviews.`
            : "– refinance, insurance and property holding costs.",
      },
      {
        title: lowestReturnProp
          ? `2. Assess the ${shortAddr(lowestReturnProp.address)} strategy`
          : "2. Review underperforming assets",
        desc: "– hold, improve or redeploy the capital.",
      },
      {
        title: "3. Confirm the debt reduction plan",
        desc: `– ensure it keeps you on track for ${fmtMoney(incomeGoal)} p.a.`,
      },
    ];

    const bottomLineDefault = `The ${displayHousehold} portfolio is generating a ${totalPropReturnStr} total return (${totalRoeStr} ROE), and with focused actions can project ${fmtMoney(
      actionsNum
    )} p.a. toward your ${fmtMoney(incomeGoal)} p.a. retirement income goal.`;

    return {
      totalPropReturnNum,
      totalPropReturnStr,
      totalRoeNum,
      totalRoeStr,
      cashCoverVal,
      benchmarkBars,
      similarPropBenchmark,
      verdictDefault,
      objectiveDefault,
      opportunities,
      risks,
      trackGoalDefault,
      trackCurrentPathDefault,
      trackActionsDefault,
      trackNarrativeDefault,
      initiatives,
      bottomLineDefault,
      currentPathNum,
      actionsNum,
    };
  }, [
    portfolioStats,
    systemBenchmarks,
    dataA.projectIncomeTotal,
    dataB.projectIncomeTotal,
    incomeGoal,
    forecastHorizon,
    householdName,
    reviewYear,
  ]);

  // Reusable Metric Card matching Figma (compact non-scrolling layout)
  const renderMetricCard = (
    label: string,
    value: string,
    sub: string,
    iconSrc: string,
    onClick?: () => void,
    isSelected?: boolean
  ) => (
    <div
      key={label}
      onClick={onClick}
      className={`flex flex-col gap-[3px] items-start px-[11px] py-[7px] rounded-[9px] w-full transition-all duration-150 ${
        onClick ? "cursor-pointer hover:border-[#0e2841]/50" : ""
      } ${
        isSelected
          ? "bg-[#EEF4F9] border-2 border-[#0e2841] shadow-xs"
          : "bg-[#f6f9fb] border border-transparent"
      }`}
    >
      <div className="flex gap-[8px] items-center w-full">
        <div className="bg-white border-[#dce4e8] border-[0.27px] border-solid drop-shadow-[0px_2px_1px_rgba(0,0,0,0.04)] flex items-center justify-center p-[3px] rounded-full shrink-0 size-[32px]">
          <img src={iconSrc} alt="" className="size-[16px] object-contain" />
        </div>
        <div className="flex flex-col min-w-0 flex-1">
          <p className="font-['Poppins',sans-serif] font-medium text-[#1a1c1e] text-[11px] leading-tight truncate">
            {label}
          </p>
          <p className="font-['Poppins',sans-serif] font-extrabold text-[#0e2841] text-[13.5px] leading-snug mt-[1px]">
            {value}
          </p>
          <div className="w-full max-w-[120px] h-[1px] bg-[#dce4e8] my-[2px]" />
          <p className="font-['Poppins',sans-serif] font-normal text-[#64748B] text-[10px] leading-tight truncate">
            {sub}
          </p>
        </div>
      </div>
    </div>
  );

  // Dynamic Interactive Wave Chart — Timeframe, Hover & Metric Reactive
  const resolvePicfoMetric = (metricName: string) => {
    const raw = (metricName || "Total Property Return").trim();
    const low = raw.toLowerCase();

    const FALLBACK_PICFO: Array<{
      metric: string;
      equity: string;
      formula: string;
    }> = [
      {
        metric: "Gross Rental Yield",
        equity:
          "Measures the gross rental income generated relative to the current property value, before expenses.",
        formula: "Annual Gross Rental Income ÷ Current Property Value × 100",
      },
      {
        metric: "Net Rental Yield",
        equity:
          "Measures the rental return after property operating expenses, but before interest and depreciation.",
        formula:
          "(Annual Gross Rental Income – Operating Expenses) ÷ Current Property Value × 100",
      },
      {
        metric: "Leveraged Cash ROE",
        equity:
          "Measures the cash return generated by the equity currently invested in the property, after interest costs.",
        formula:
          "(Net Property Income – Interest Expense) ÷ Current Property Equity × 100",
      },
      {
        metric: "Property Capital Growth (CAGR)",
        equity:
          "Measures the annualised capital appreciation of the property over its holding period, excluding rental income.",
        formula:
          "((Current Property Value ÷ Purchase Price)^(1 ÷ Years Held) - 1) × 100",
      },
      {
        metric: "Total Property Return",
        equity:
          "Measures the combined annual return from rental income and capital growth.",
        formula: "Annual Capital Growth (%) + Net Rental Yield (%)",
      },
    ];

    const pool =
      systemPicfoMetrics.length > 0 ? systemPicfoMetrics : FALLBACK_PICFO;

    // 1. Exact case-insensitive match in System Settings PICFO Metrics
    let matched = pool.find(
      (m: any) => String(m.metric || "").trim().toLowerCase() === low
    );

    // 2. Alias match to System Settings PICFO Metrics
    if (!matched) {
      const aliasTarget =
        low === "gross yield" || low.includes("gross rental")
          ? "gross rental yield"
          : low === "yield" || low === "net yield" || low.includes("net rental")
          ? "net rental yield"
          : low.includes("cagr") || low.includes("capital growth")
          ? "property capital growth (cagr)"
          : low.includes("roe") || low.includes("return on equity")
          ? "leveraged cash roe"
          : low.includes("total property return")
          ? "total property return"
          : "";

      if (aliasTarget) {
        matched = pool.find(
          (m: any) =>
            String(m.metric || "").trim().toLowerCase() === aliasTarget ||
            String(m.metric || "").trim().toLowerCase().includes(aliasTarget)
        );
      }
    }

    // 3. Partial containment match in System Settings PICFO Metrics
    if (!matched) {
      matched = pool.find((m: any) => {
        const mName = String(m.metric || "").trim().toLowerCase();
        return mName && (mName.includes(low) || low.includes(mName));
      });
    }

    const FALLBACK_META: Record<string, { desc: string; formula: string }> = {
      "property value": {
        desc: "Tracks estimated market valuation and capital appreciation across financial years.",
        formula: "Current Market Valuation = Purchase Price + Cumulative Capital Growth",
      },
      "total loans": {
        desc: "Tracks total outstanding mortgage debt and principal amortization across financial years.",
        formula: "Total Loans = Sum of Outstanding Loan Balances",
      },
      "total equity": {
        desc: "Tracks net property equity available after deducting total loan balances.",
        formula: "Total Equity = Current Property Value – Total Loan Balance",
      },
      "lvr (loan-to-value ratio)": {
        desc: "Measures loan leverage as a percentage of current property market value.",
        formula: "LVR = (Total Loan Balance ÷ Current Property Value) × 100",
      },
      "property management": {
        desc: "Annual property management agency fees and leasing commissions across financial years.",
        formula: "Property Management Cost = Annual Management Fees + Letting Fees",
      },
      "utilities (water)": {
        desc: "Annual water rates and landlord-paid utility charges across financial years.",
        formula: "Utilities (Water) = Annual Water Service + Usage Charges",
      },
      "govt charges": {
        desc: "Annual council rates, land tax, and statutory government levies.",
        formula: "Govt Charges = Council Rates + Land Tax + Statutory Levies",
      },
      "repairs & maint": {
        desc: "Annual reactive repairs and preventative maintenance expenditure.",
        formula: "Repairs & Maint = Sum of Annual Maintenance & Repair Invoices",
      },
      "insurance": {
        desc: "Annual landlord, building, and contents insurance premiums.",
        formula: "Insurance = Annual Building + Landlord Insurance Premiums",
      },
      "other / strata": {
        desc: "Annual body corporate / strata levies and miscellaneous holding expenses.",
        formula: "Other / Strata = Annual Strata Levies + Miscellaneous Holding Costs",
      },
      "weekly rent": {
        desc: "Gross weekly rental income achieved across financial years.",
        formula: "Weekly Rent = Annual Gross Rental Income ÷ 52",
      },
      "vacancy rate": {
        desc: "Percentage of weeks vacant relative to total available rental weeks.",
        formula: "Vacancy Rate = (Vacant Weeks ÷ 52) × 100",
      },
      "before tax cash flow": {
        desc: "Net annual operating cash flow after interest and expenses, before tax.",
        formula: "Before Tax Cash Flow = Gross Rent – Operating Expenses – Interest",
      },
      "after tax cash flow": {
        desc: "Net annual cash flow after accounting for tax deductions and depreciation.",
        formula: "After Tax Cash Flow = Before Tax Cash Flow + Tax Shield / (Tax Payable)",
      },
      "cash cover buffer": {
        desc: "Number of weeks of holding costs covered by available cash and offset reserves.",
        formula: "Cash Cover Buffer = Available Cash Reserves ÷ Weekly Net Holding Cost",
      },
      "current rate": {
        desc: "Weighted average mortgage interest rate across active loan facilities.",
        formula: "Current Rate = Weighted Average Interest Rate (% p.a.)",
      },
    };

    const fb = FALLBACK_META[low];
    const cleanText = (s?: string) =>
      String(s || "")
        .replace(/\s*\n\s*/g, " ")
        .trim();

    const label = matched?.metric ? cleanText(matched.metric) : raw;
    const description =
      (matched?.equity && cleanText(matched.equity)) ||
      fb?.desc ||
      METRIC_CHART_CONFIGS[raw]?.waveSubtitle ||
      `Historical trend and performance analysis for ${raw} across financial years.`;
    const formula =
      (matched?.formula && cleanText(matched.formula)) ||
      fb?.formula ||
      `${raw} = Annualized Metric Performance Formula (configure in System Settings > PICFO Metrics)`;

    const matchNames = Array.from(
      new Set([low, label.toLowerCase()].filter(Boolean))
    );

    return { label, description, formula, matchNames };
  };

  const renderNetYieldChart = (
    overrideTitle?: string,
    fullHeight = false,
    variant: "default" | "cash" = "default"
  ) => {
    const resolvedMetric = resolvePicfoMetric(selectedMetric);
    const title = resolvedMetric.label || overrideTitle || "Net Yield History & Trend";
    const sub = resolvedMetric.description;
    const formulaText = resolvedMetric.formula;

    const endYear = Number(reviewYear) || 2026;
    const series = buildWaveChartSeries(
      chartTimeframe,
      selectedMetric,
      endYear,
      overrideTitle
    );
    const { points, yTicks, linePath, areaPath, plotW, plotH, padX } = series;

    const defaultIdx = Math.max(
      0,
      Math.min(points.length - 1, Math.floor((points.length - 1) * 0.65))
    );
    const activeIdx =
      hoveredYieldPointIndex !== null && hoveredYieldPointIndex < points.length
        ? hoveredYieldPointIndex
        : defaultIdx;
    const activePoint = points[activeIdx] || points[0];

    const dotLeftPct = (activePoint.x / plotW) * 100;
    const dotTopPct = (activePoint.y / plotH) * 100;
    const isTooltipFlippedBelow = dotTopPct < 30;
    const tooltipLeftPct = Math.max(13, Math.min(87, dotLeftPct));

    const svgIdSuffix = `${title.replace(/[^a-zA-Z0-9]/g, "")}-${fullHeight ? "full" : "compact"}`;
    const gradId = `waveGrad-${svgIdSuffix}`;
    const shadowId = `waveShadow-${svgIdSuffix}`;

    const handleWaveMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0) return;
      const relX = ((e.clientX - rect.left) / rect.width) * plotW;
      let closestIdx = 0;
      let minDist = Infinity;
      points.forEach((pt, idx) => {
        const dist = Math.abs(relX - pt.x);
        if (dist < minDist) {
          minDist = dist;
          closestIdx = idx;
        }
      });
      setHoveredYieldPointIndex(closestIdx);
    };

    const handleSelectTimeframe = (option: ChartTimeframe) => {
      setChartTimeframe(option);
      setHoveredYieldPointIndex(null);
      setIsChartTimeframeOpen(false);
    };

    const renderTimeframeDropdown = () => (
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setIsChartTimeframeOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={isChartTimeframeOpen}
          className={`bg-white border-[#E5E7EB] border border-solid flex items-center shrink-0 cursor-pointer transition-colors hover:bg-[#f4f7fa] focus:outline-none focus:ring-2 focus:ring-[#07315b]/20 ${
            fullHeight
              ? "gap-[6px] pl-[12px] pr-[9px] py-[5px] rounded-[8px] shadow-[0px_1px_2px_rgba(10,13,20,0.04)]"
              : "gap-[3px] pl-[8px] pr-[5px] py-[4px] rounded-[6px] shadow-2xs"
          }`}
        >
          <span
            className={`font-['Poppins',sans-serif] font-medium text-[#0E2841] whitespace-nowrap ${
              fullHeight
                ? "text-[11.5px] leading-[16.42px] tracking-[-0.006em]"
                : "text-[10.5px]"
            }`}
          >
            {chartTimeframe}
          </span>
          <img
            src={
              fullHeight
                ? "/images/settings/c739e.svg"
                : "/images/review/282b5.svg"
            }
            alt=""
            width={fullHeight ? 14 : 13}
            height={fullHeight ? 14 : 13}
            className={`${
              fullHeight ? "w-[14px] h-[14px]" : "size-[13px]"
            } shrink-0 transition-transform duration-150 ${
              isChartTimeframeOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {isChartTimeframeOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setIsChartTimeframeOpen(false)}
            />
            <div
              role="listbox"
              aria-label="Select chart timeframe"
              className="absolute right-0 mt-1.5 w-[132px] bg-white rounded-[10px] shadow-[0px_10px_28px_rgba(7,49,91,0.14)] border border-[#dce4e8] p-1 z-50"
            >
              {CHART_TIMEFRAME_OPTIONS.map((option) => {
                const isSelected = chartTimeframe === option;
                return (
                  <button
                    key={option}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelectTimeframe(option)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[7px] font-['Poppins',sans-serif] text-[11.5px] transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#eef4f9] text-[#07315b] font-semibold"
                        : "text-[#475569] font-medium hover:bg-[#f6f9fb] hover:text-[#0e2841]"
                    }`}
                  >
                    <span>{option}</span>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-[#07315b] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    );

    const gridPoints = points.filter((pt) => pt.showAxisLabel);
    const isCashVariant = variant === "cash";
    const plotHeightClass = isCashVariant
      ? "h-[146px]"
      : fullHeight
      ? "h-[112px]"
      : "h-[82px]";
    const dotSizeClass = fullHeight ? "w-[10px] h-[10px]" : "w-[9px] h-[9px]";

    return (
      <div
        className={`bg-white flex flex-col items-start overflow-visible w-full ${
          isCashVariant
            ? "gap-[13.63px] h-[290px] pt-[20.44px] pr-[20.44px] pb-[20.44px] pl-[24px] rounded-[8.18px] shadow-[0px_7.49px_12.26px_0px_rgba(0,0,0,0.04)]"
            : fullHeight
            ? "border border-[#F1F4F9] gap-[8px] h-[250px] pl-[22px] pr-[20px] py-[18px] rounded-[12px] shadow-[0px_4px_24px_rgba(14,40,65,0.06)]"
            : "border border-[#F1F4F9] gap-[4px] h-[155px] px-[16px] py-[8px] rounded-[10px] shadow-[0px_4px_12px_rgba(0,0,0,0.03)]"
        }`}
      >
        {/* Header Row */}
        <div className="flex items-center justify-between gap-3 w-full">
          <div
            className={`flex flex-col items-start min-w-0 ${
              fullHeight ? "gap-[2px]" : "gap-[2px]"
            }`}
          >
            <p
              className={`font-['Poppins',sans-serif] font-semibold text-[#0E2841] tracking-[-0.02em] truncate max-w-full ${
                fullHeight
                  ? "leading-[1.4] text-[14px]"
                  : "leading-[1.3] text-[11px]"
              }`}
            >
              {title}
            </p>
            <p
              className={`font-['Poppins',sans-serif] font-medium tracking-[-0.02em] truncate max-w-full ${
                fullHeight
                  ? "leading-[1.4] text-[#07315B] text-[9.54px]"
                  : "leading-[1.3] text-[#8C9BA8] text-[9.5px]"
              }`}
            >
              {sub}
            </p>
          </div>
          {renderTimeframeDropdown()}
        </div>

        {/* Chart Area: Y-Axis + Responsive Dynamic Wave Plot + X-Axis */}
        <div className="w-full flex-1 flex flex-col justify-between min-h-0">
          <div className="flex items-stretch gap-[10px] w-full">
            {/* Y-Axis Labels */}
            <div
              className={`flex flex-col justify-between font-['Plus_Jakarta_Sans',sans-serif] font-semibold text-[#6B6B6B] tracking-[-0.02em] leading-none whitespace-nowrap select-none text-right min-w-[28px] py-[2px] ${
                isCashVariant
                  ? "text-[9.7px] h-[146px]"
                  : fullHeight
                  ? "text-[9.7px] h-[112px]"
                  : "text-[8.5px] h-[82px]"
              }`}
            >
              {yTicks.map((tick, idx) => (
                <span key={`${tick}-${idx}`} className="leading-none">
                  {tick}
                </span>
              ))}
            </div>

            {/* Interactive SVG Plot Container */}
            <div
              onMouseMove={handleWaveMouseMove}
              onMouseLeave={() => setHoveredYieldPointIndex(null)}
              className={`relative flex-1 ${plotHeightClass} cursor-crosshair select-none`}
            >
              {/* Dynamic Grid + Gradient Area + Smooth Curve SVG */}
              <svg
                viewBox={`0 0 ${plotW} ${plotH}`}
                preserveAspectRatio="none"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="block size-full overflow-visible pointer-events-none"
              >
                <defs>
                  <linearGradient
                    id={gradId}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#07315B" stopOpacity="0.42" />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                  </linearGradient>
                  <filter
                    id={shadowId}
                    x="-5%"
                    y="-25%"
                    width="110%"
                    height="160%"
                  >
                    <feDropShadow
                      dx="0"
                      dy="4"
                      stdDeviation="4"
                      floodColor="#4D5BD4"
                      floodOpacity="0.24"
                    />
                  </filter>
                </defs>

                {/* Vertical Grid Lines at Axis Ticks */}
                {gridPoints.map((pt) => (
                  <line
                    key={`grid-${pt.id}`}
                    x1={pt.x}
                    y1={0}
                    x2={pt.x}
                    y2={plotH}
                    stroke="#E8E8E8"
                    strokeWidth="0.9"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}

                {/* Left Y-Axis Spine & Bottom X-Axis Baseline */}
                <line
                  x1={padX}
                  y1={0}
                  x2={padX}
                  y2={plotH}
                  stroke="#E8E8E8"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
                <line
                  x1={padX}
                  y1={plotH}
                  x2={plotW - padX}
                  y2={plotH}
                  stroke="#E8E8E8"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />

                {/* Gradient Area Fill */}
                {areaPath && (
                  <path d={areaPath} fill={`url(#${gradId})`} />
                )}

                {/* Smooth Wave Stroke */}
                {linePath && (
                  <path
                    d={linePath}
                    stroke="#0E2841"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    filter={`url(#${shadowId})`}
                  />
                )}
              </svg>

              {/* Vertical Hover Crosshair Line */}
              {hoveredYieldPointIndex !== null && (
                <div
                  style={{ left: `${dotLeftPct}%` }}
                  className="absolute top-0 bottom-0 w-[1px] border-l border-dashed border-[#07315B]/40 pointer-events-none transition-all duration-150"
                />
              )}

              {/* Perfectly Circular Interactive Data Points */}
              {points.map((pt, idx) => {
                const isActive = idx === activeIdx;
                const isHovered = idx === hoveredYieldPointIndex;
                const xPct = (pt.x / plotW) * 100;
                const yPct = (pt.y / plotH) * 100;
                const showCompactDot =
                  points.length <= 7 || pt.showAxisLabel || isActive || isHovered;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    aria-label={`${pt.label}: ${pt.value}`}
                    onMouseEnter={() => setHoveredYieldPointIndex(idx)}
                    onFocus={() => setHoveredYieldPointIndex(idx)}
                    style={{ left: `${xPct}%`, top: `${yPct}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 p-2 cursor-pointer focus:outline-none z-10"
                  >
                    {isHovered && (
                      <span className="absolute inset-0.5 rounded-full bg-[#07315B]/16 pointer-events-none" />
                    )}
                    <span
                      className={`block rounded-full border-[2.2px] border-[#07315B] transition-all duration-150 ${
                        showCompactDot
                          ? dotSizeClass
                          : "w-[7px] h-[7px] opacity-85"
                      } ${isActive ? "bg-[#07315B] scale-110" : "bg-white"}`}
                    />
                  </button>
                );
              })}

              {/* Floating Dark Navy Tooltip */}
              <div
                style={{
                  left: `${tooltipLeftPct}%`,
                  ...(isTooltipFlippedBelow
                    ? { top: `calc(${dotTopPct}% + 12px)` }
                    : { bottom: `calc(${100 - dotTopPct}% + 12px)` }),
                }}
                className="absolute -translate-x-1/2 pointer-events-none transition-all duration-150 z-20"
              >
                <div className="relative bg-[#0E2841] rounded-[8px] px-3 py-1.5 shadow-[0px_6px_14px_rgba(14,40,65,0.28)] flex items-center gap-1.5 whitespace-nowrap">
                  <div className="bg-white flex items-center justify-center rounded-full shrink-0 w-[16px] h-[16px]">
                    <img
                      src="/images/cash-management/arrow-right.svg"
                      alt=""
                      width={12}
                      height={12}
                      className={`w-[12px] h-[12px] shrink-0 transition-transform duration-150 ${
                        activePoint.trend === "down" ? "rotate-90" : ""
                      }`}
                    />
                  </div>
                  <span
                    className="font-['Poppins',sans-serif] font-bold text-[10px] leading-[1.4] tracking-[-0.02em] text-[#E0A140] [text-box-trim:trim-both] [text-box-edge:cap_alphabetic]"
                  >
                    P: {activePoint.value}
                  </span>
                  {/* Speech-bubble pointer triangle */}
                  <span
                    className={`absolute left-1/2 -translate-x-1/2 w-2 h-2 bg-[#0E2841] rotate-45 ${
                      isTooltipFlippedBelow ? "-top-1" : "-bottom-1"
                    }`}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* X-Axis Tick Labels + Active Underline Indicator + Formula Info Icon */}
          <div className="flex items-start gap-[10px] w-full mt-1">
            <div className="min-w-[28px] shrink-0 flex items-center justify-end pr-0.5 pt-[1px]">
              <div className="relative group/formula inline-flex items-center">
                <button
                  type="button"
                  aria-label="View metric formula"
                  className="w-[16px] h-[16px] rounded-full border border-[#94A3B8] text-[#64748B] hover:border-[#0E2841] hover:text-[#0E2841] hover:bg-[#F1F5F9] flex items-center justify-center text-[10px] font-bold leading-none transition-colors cursor-pointer"
                >
                  i
                </button>
                <div className="pointer-events-none opacity-0 group-hover/formula:opacity-100 group-focus-within/formula:opacity-100 transition-opacity duration-150 absolute bottom-full left-0 mb-2 w-[260px] bg-[#0E2841] text-white rounded-[8px] px-3 py-2 shadow-[0px_8px_20px_rgba(14,40,65,0.3)] z-40">
                  <p className="font-['Poppins',sans-serif] text-[10px] font-bold uppercase tracking-wide text-[#E0A140] mb-0.5">
                    Formula · {title}
                  </p>
                  <p className="font-['Poppins',sans-serif] text-[11px] font-normal leading-[1.4] text-white/95 whitespace-normal">
                    {formulaText}
                  </p>
                  <span className="absolute -bottom-1 left-[5px] w-2 h-2 bg-[#0E2841] rotate-45" />
                </div>
              </div>
            </div>
            <div
              className={`relative flex-1 ${
                fullHeight ? "h-[24px]" : "h-[18px]"
              }`}
            >
              {gridPoints.map((pt, tickIdx) => {
                const xPct = (pt.x / plotW) * 100;
                const isFirst = tickIdx === 0;
                const isLast = tickIdx === gridPoints.length - 1;
                const isLblActive = activePoint.id === pt.id;
                return (
                  <span
                    key={`xlabel-${pt.id}`}
                    style={{ left: `${xPct}%` }}
                    className={`absolute top-0 font-['Plus_Jakarta_Sans',sans-serif] font-semibold leading-none tracking-[-0.02em] whitespace-nowrap transition-colors duration-150 ${
                      fullHeight ? "text-[9.7px]" : "text-[8.5px]"
                    } ${
                      isFirst
                        ? "translate-x-0"
                        : isLast
                        ? "-translate-x-full"
                        : "-translate-x-1/2"
                    } ${
                      isLblActive
                        ? "text-[#0e2841] font-bold"
                        : "text-[#6B6B6B]"
                    }`}
                  >
                    {pt.shortLabel}
                  </span>
                );
              })}

              {/* Active Navy Underline Bar */}
              <div
                style={{ left: `${Math.max(4, Math.min(96, dotLeftPct))}%` }}
                className={`absolute -translate-x-1/2 transition-all duration-150 ${
                  fullHeight ? "top-[17px]" : "top-[13px]"
                }`}
              >
                <div className="w-[14px] h-[2px] rounded-full bg-[#0e2841]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Exact Figma 4-Bar Chart — Interactive on Hover & Metric reactive with System Settings Benchmarks
  const renderBenchmarkBarChart = (
    overrideTitle?: string,
    fullHeight = false,
    iconSrc?: string,
    variant: "default" | "cash" = "default"
  ) => {
    const config = METRIC_CHART_CONFIGS[selectedMetric];
    const resolvedMetric = resolvePicfoMetric(selectedMetric);
    const title = overrideTitle || config?.benchmarkTitle || "Benchmark comparison";

    // Dynamic resolution from System Settings mapped benchmarks for the selected PICFO metric
    const mappedBenchmarks = systemBenchmarks.filter(
      (b: any) =>
        Array.isArray(b.picfoMetrics) &&
        b.picfoMetrics.some((m: string) => {
          const mLow = String(m || "").trim().toLowerCase();
          return (
            resolvedMetric.matchNames.includes(mLow) ||
            resolvedMetric.matchNames.some(
              (target) => mLow.includes(target) || target.includes(mLow)
            )
          );
        })
    );

    const BAR_PALETTE = ["#0E2841", "#0F3860", "#15528E", "#186EC1"];

    // Compute current subject value for the selected metric (prefer live property/card value)
    const endYear = Number(reviewYear) || 2026;
    const latestSeries = buildWaveChartSeries("5 Years", selectedMetric, endYear);
    const latestPt = latestSeries.points[latestSeries.points.length - 1];
    const selLow = selectedMetric.toLowerCase();
    const liveSubjectVal =
      activeTab === "property-analysis" && propertySubView === "overview"
        ? selLow.includes("total property return")
          ? currentProperty?.totalReturn
          : selLow.includes("property value")
          ? currentProperty?.propertyValue
          : selLow.includes("total loans")
          ? currentProperty?.totalLoans
          : selLow.includes("total equity")
          ? currentProperty?.totalEquity
          : selLow.includes("lvr")
          ? currentProperty?.lvr
          : undefined
        : undefined;
    const subjectValStr = liveSubjectVal || latestPt?.value || "8.5%";
    const subjectNum =
      parseFloat(String(subjectValStr).replace(/[^0-9.-]/g, "")) || 8.5;

    type ResolvedBar = {
      id: string;
      value: string;
      numericValue: number;
      height: number;
      barColor: string;
      line1: string;
      line2: string;
      spacer?: boolean;
      fadedValue: boolean;
      diff: string;
    };

    let resolvedBars: ResolvedBar[] = [];

    if (mappedBenchmarks.length > 0) {
      const subjectIsPct = subjectValStr.includes("%");
      const dynamicEntries = mappedBenchmarks.map((bm: any, idx: number) => {
        const hv = Array.isArray(bm.historicalValues) ? bm.historicalValues : [];
        const latestHv = hv[hv.length - 1];
        const prevHv = hv.length >= 2 ? hv[hv.length - 2] : null;
        const rawValStr = String(latestHv?.value || bm.latestFy || "5.0%").trim();
        let num = Math.abs(
          parseFloat(rawValStr.replace(/[^0-9.-]/g, "")) || 5.0 - idx * 0.6
        );
        let formattedVal =
          rawValStr.includes("%") || rawValStr.includes("$")
            ? rawValStr
            : `${rawValStr}%`;

        // If comparing a raw index level (e.g. ASX 200: 21,450 -> 22,521) against a % metric,
        // compute its YoY % return so all bars share a meaningful % scale.
        if (
          subjectIsPct &&
          !rawValStr.includes("%") &&
          !rawValStr.includes("$") &&
          num > 100
        ) {
          const prevNum = prevHv
            ? parseFloat(String(prevHv.value || "").replace(/[^0-9.-]/g, ""))
            : NaN;
          if (!isNaN(prevNum) && prevNum > 0) {
            const yoyPct = ((num - prevNum) / prevNum) * 100;
            num = Math.abs(yoyPct);
            formattedVal = `${yoyPct.toFixed(1)}%`;
          } else {
            num = 5.5;
            formattedVal = "5.5%";
          }
        }

        const nameParts = String(bm.measure || "Benchmark").trim().split(/\s+/);
        const mid = Math.ceil(nameParts.length / 2);
        const line1 = nameParts.slice(0, mid).join(" ");
        const line2 = nameParts.slice(mid).join(" ") || "\u00A0";
        return {
          id: `bm-${bm.id || idx}`,
          value: formattedVal,
          numericValue: num,
          line1,
          line2,
          diff: bm.measure || "System Benchmark",
        };
      });

      const allNums = [
        Math.abs(subjectNum),
        ...dynamicEntries.map((e) => e.numericValue),
      ];
      // If a benchmark is an index (e.g. 22,521) while subject is %, normalize bar heights cleanly
      const maxNum = Math.max(...allNums, 1);
      const scaleH = (n: number) =>
        Math.min(104, Math.max(36, Math.round((n / maxNum) * 104)));

      const subjectBar: ResolvedBar = {
        id: "subject",
        value: subjectValStr,
        numericValue: Math.abs(subjectNum),
        height: scaleH(Math.abs(subjectNum)),
        barColor: BAR_PALETTE[0],
        line1: "subject",
        line2: "property",
        fadedValue: false,
        diff: `Subject Property (${resolvedMetric.label})`,
      };

      resolvedBars = [
        subjectBar,
        ...dynamicEntries.map((e, i) => ({
          id: e.id,
          value: e.value,
          numericValue: e.numericValue,
          height: scaleH(e.numericValue),
          barColor: BAR_PALETTE[(i + 1) % BAR_PALETTE.length],
          line1: e.line1,
          line2: e.line2,
          fadedValue: false,
          diff: e.diff,
        })),
      ];
    } else if (config?.bars && config.bars.length > 0) {
      const nums = config.bars.map(
        (b) => Math.abs(parseFloat(String(b.value).replace(/[^0-9.-]/g, "")) || 5)
      );
      const maxNum = Math.max(...nums, 1);
      resolvedBars = config.bars.map((b, i) => {
        const n = nums[i];
        return {
          id: b.id,
          value: b.value,
          numericValue: n,
          height: Math.min(104, Math.max(42, Math.round((n / maxNum) * 104))),
          barColor: BAR_PALETTE[i % BAR_PALETTE.length],
          line1: b.line1,
          line2: b.spacer ? "\u00A0" : b.line2,
          spacer: b.spacer,
          fadedValue: false,
          diff: b.diff,
        };
      });
    } else {
      // Metric-specific fallback benchmarks when System Settings has no mapped benchmark for this metric yet
      const isDollar = subjectValStr.includes("$");
      const isWeeks = subjectValStr.toLowerCase().includes("wk");
      const fmtVal = (v: number) =>
        isDollar
          ? `$${Math.round(v).toLocaleString("en-AU")}`
          : isWeeks
          ? `${Math.round(v)}wks`
          : `${v.toFixed(1)}%`;

      const sVal = Math.abs(subjectNum) || 5.0;
      const b2 = sVal * 0.94;
      const b3 = sVal * 0.78;
      const b4 = sVal * 0.65;
      const maxNum = Math.max(sVal, b2, b3, b4, 1);
      const scaleH = (n: number) =>
        Math.min(104, Math.max(40, Math.round((n / maxNum) * 104)));

      resolvedBars = [
        {
          id: "sub",
          value: subjectValStr,
          numericValue: sVal,
          height: scaleH(sVal),
          barColor: BAR_PALETTE[0],
          line1: "subject",
          line2: "property",
          fadedValue: false,
          diff: `Subject Property (${resolvedMetric.label})`,
        },
        {
          id: "res",
          value: fmtVal(b2),
          numericValue: b2,
          height: scaleH(b2),
          barColor: BAR_PALETTE[1],
          line1: "Suburb",
          line2: "benchmark",
          fadedValue: false,
          diff: "Suburb Benchmark",
        },
        {
          id: "metro",
          value: fmtVal(b3),
          numericValue: b3,
          height: scaleH(b3),
          barColor: BAR_PALETTE[2],
          line1: "Metro",
          line2: "average",
          fadedValue: false,
          diff: "Metro Average",
        },
        {
          id: "target",
          value: fmtVal(b4),
          numericValue: b4,
          height: scaleH(b4),
          barColor: BAR_PALETTE[3],
          line1: "Portfolio",
          line2: "target",
          fadedValue: false,
          diff: "Portfolio Target",
        },
      ];
    }

    // Dynamic Y-Axis ticks matching the resolved bars' units and range
    const isPercentAxis = resolvedBars.every((b) => b.value.includes("%"));
    const isDollarAxis = resolvedBars.some((b) => b.value.includes("$"));
    const maxBarVal = Math.max(...resolvedBars.map((b) => b.numericValue), 10);
    const niceMax = isPercentAxis
      ? Math.max(10, Math.ceil(maxBarVal / 2) * 2)
      : isDollarAxis
      ? Math.ceil(maxBarVal / 500) * 500
      : Math.ceil(maxBarVal / 10) * 10;

    const benchmarkYTicks = [1, 0.8, 0.6, 0.4, 0.2, 0].map((frac) => {
      const v = niceMax * frac;
      if (v === 0) return "0";
      if (isPercentAxis) return `${Math.round(v)}%`;
      if (isDollarAxis) {
        return v >= 1000 ? `$${(v / 1000).toFixed(1)}k` : `$${Math.round(v)}`;
      }
      return v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`;
    });

    if (fullHeight) {
      const gridColsClass =
        resolvedBars.length <= 2
          ? "grid-cols-2"
          : resolvedBars.length === 3
          ? "grid-cols-3"
          : resolvedBars.length === 4
          ? "grid-cols-4"
          : "grid-cols-5";

      const isCashVariant = variant === "cash";
      return (
        <div
          className={`bg-white flex flex-col justify-between items-start w-full ${
            isCashVariant
              ? "h-[290px] py-[7px] px-[30px] gap-[8px] rounded-[12px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)]"
              : "h-[250px] px-[24px] py-[18px] rounded-[12px] border border-[#F1F4F9] shadow-[0px_4px_24px_rgba(14,40,65,0.06)]"
          }`}
        >
          <div className="flex items-center justify-between w-full gap-2">
            <div className="flex gap-[8px] items-center min-w-0">
              {(!iconSrc || iconSrc === "/images/review/benchmark-comparison-icon.svg") ? (
                <img
                  src="/images/review/benchmark-comparison-icon.svg"
                  alt=""
                  width={34}
                  height={34}
                  className="w-[34px] h-[34px] shrink-0 -ml-1 -my-1"
                />
              ) : (
                <div className="bg-white shadow-[0px_2px_8px_rgba(14,40,65,0.10)] flex items-center justify-center w-[26px] h-[26px] rounded-full shrink-0">
                  <img
                    src={iconSrc}
                    alt=""
                    width={15}
                    height={15}
                    className="w-[15px] h-[15px] shrink-0"
                  />
                </div>
              )}
              <p className="font-['Poppins',sans-serif] font-semibold leading-[1.4] text-[#0E2841] text-[14px] tracking-[-0.02em] truncate">
                {title}
              </p>
            </div>
            <span className="text-[10.5px] font-medium text-[#64748B] bg-[#F1F5F9] px-2 py-0.5 rounded-full truncate max-w-[180px] shrink-0">
              {resolvedMetric.label}
            </span>
          </div>

          <div
            className={`flex gap-[14px] flex-1 items-end justify-between w-full ${
              isCashVariant ? "pt-2 pb-2" : "pt-1"
            }`}
          >
            <div
              className={`flex flex-col font-semibold justify-between items-start leading-none text-[#1A1C1E] text-[11.5px] tracking-[-0.24px] whitespace-nowrap select-none pb-[4px] shrink-0 ${
                isCashVariant ? "h-[188px]" : "h-[156px]"
              }`}
            >
              {benchmarkYTicks.map((tick, idx) => (
                <span key={`${tick}-${idx}`}>{tick}</span>
              ))}
            </div>

            <div
              onMouseLeave={() => setHoveredBenchmarkBarId(null)}
              className={`grid ${gridColsClass} items-end flex-1 gap-2`}
            >
              {resolvedBars.map((bar) => {
                const isHovered = hoveredBenchmarkBarId === bar.id;
                const isDimmed =
                  hoveredBenchmarkBarId !== null &&
                  hoveredBenchmarkBarId !== bar.id;
                return (
                  <div
                    key={bar.id}
                    onMouseEnter={() => setHoveredBenchmarkBarId(bar.id)}
                    className="relative flex flex-col items-center cursor-pointer group"
                  >
                    {isHovered && (
                      <div className="absolute -top-[28px] left-1/2 -translate-x-1/2 bg-[#0e2841] text-white text-[10px] font-semibold px-2 py-0.5 rounded-[5px] shadow-md whitespace-nowrap z-20 pointer-events-none">
                        <span>
                          {bar.value} · {bar.diff}
                        </span>
                      </div>
                    )}
                    <span
                      className={`font-['Poppins',sans-serif] font-bold text-[12px] tracking-[-0.2px] leading-none mb-[6px] transition-colors ${
                        isHovered ? "text-[#0E2841]" : "text-[#3D3D3D]"
                      }`}
                    >
                      {bar.value}
                    </span>
                    <div
                      style={{
                        height: `${bar.height}px`,
                        backgroundColor: isHovered ? "#1255ad" : bar.barColor,
                        opacity: isDimmed ? 0.6 : 1,
                      }}
                      className={`w-[45px] transition-all duration-150 ${
                        isHovered
                          ? "shadow-[0px_4px_12px_rgba(18,85,173,0.3)]"
                          : ""
                      }`}
                    />
                    <div className="mt-[8px] font-['Poppins',sans-serif] font-medium text-[11.5px] text-[#1A1C1E] text-center tracking-[-0.2px] leading-[1.3] whitespace-nowrap">
                      <p>{bar.line1}</p>
                      <p>{bar.line2}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    const bars = resolvedBars;

    return (
      <div className="bg-white flex flex-col gap-[4px] h-[155px] items-start justify-between px-[16px] py-[8px] rounded-[10px] shadow-[0px_4px_12px_rgba(0,0,0,0.03)] w-full">
        <div className="flex items-center justify-between w-full">
          <div className="flex gap-[6px] h-[24px] items-center">
            <img
              src="/images/review/benchmark-comparison-icon.svg"
              alt=""
              width={26}
              height={26}
              className="w-[26px] h-[26px] shrink-0 -ml-0.5"
            />
            <p className="font-['Poppins',sans-serif] font-semibold leading-[1.3] text-[#0e2841] text-[12px] tracking-[-0.24px]">
              {title}
            </p>
          </div>
        </div>

        <div className="flex gap-[16px] h-[110px] items-center justify-between w-full">
          {/* Y-Axis */}
          <div className="flex flex-col font-semibold gap-[6px] h-[95px] items-start leading-normal text-[#1a1c1e] text-[9.5px] tracking-[-0.2px] whitespace-nowrap select-none">
            <span>10%</span>
            <span>8%</span>
            <span>6%</span>
            <span>4%</span>
            <span>2%</span>
            <span>0</span>
          </div>

          {/* 4 Dark Navy Bars — Interactive on Hover */}
          <div
            onMouseLeave={() => setHoveredBenchmarkBarId(null)}
            className="flex items-end justify-between flex-1 max-w-[467px] pr-2"
          >
            {bars.map((bar) => {
              const isHovered = hoveredBenchmarkBarId === bar.id;
              const isDimmed =
                hoveredBenchmarkBarId !== null &&
                hoveredBenchmarkBarId !== bar.id;
              const scaledHeight = Math.max(22, Math.round(bar.height * 0.58));
              return (
                <div
                  key={bar.id}
                  onMouseEnter={() => setHoveredBenchmarkBarId(bar.id)}
                  className="relative flex flex-col gap-[6px] items-center cursor-pointer group"
                >
                  {/* Floating Hover Tooltip */}
                  {isHovered && (
                    <div className="absolute -top-[30px] left-1/2 -translate-x-1/2 bg-[#0e2841] text-white text-[10px] font-semibold px-2 py-0.5 rounded-[5px] shadow-md whitespace-nowrap z-20 pointer-events-none animate-in fade-in duration-150">
                      <span>
                        {bar.value} · {bar.diff}
                      </span>
                      <div className="absolute left-1/2 -translate-x-1/2 top-full w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[4px] border-t-[#0e2841]" />
                    </div>
                  )}

                  <div className="flex flex-col gap-[6px] items-center justify-center">
                    <span
                      className={`font-semibold text-[11px] tracking-[-0.2px] transition-colors duration-150 ${
                        isHovered
                          ? "text-[#0e2841] font-bold scale-105"
                          : bar.fadedValue
                          ? "text-[#6b6b6b] opacity-70"
                          : "text-[#6b6b6b]"
                      }`}
                    >
                      {bar.value}
                    </span>
                    <div
                      style={{ height: `${scaledHeight}px` }}
                      className={`w-[42px] transition-all duration-150 rounded-t-[2px] ${
                        isHovered
                          ? "bg-[#1255ad] shadow-[0px_4px_10px_rgba(18,85,173,0.3)] -translate-y-0.5"
                          : isDimmed
                          ? "bg-[#0e2841]/55"
                          : "bg-[#0e2841]"
                      }`}
                    />
                  </div>
                  <div
                    className={`font-semibold text-[10.5px] text-center tracking-[-0.2px] leading-tight transition-colors duration-150 ${
                      isHovered ? "text-[#0e2841]" : "text-[#a0a0a0]"
                    }`}
                  >
                    <p>{bar.line1}</p>
                    <p className={bar.spacer ? "invisible" : ""}>{bar.line2}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // Helper to fetch insights matching the selected metric (hoisted function)
  function getInsightsForMetric(metricKey: string, propertyAddress?: string) {
    const propToken = (propertyAddress || "").split(" ")[0].toLowerCase();
    const matching = insights.filter((item) => {
      const m = (item.metric || "").toLowerCase();
      const h = (item.heading || "").toLowerCase();
      const k = metricKey.toLowerCase();
      const itemProp = (item.property || "").toLowerCase();
      const propMatch =
        !propToken ||
        itemProp === "portfolio-wide" ||
        itemProp.includes(propToken);
      if (!propMatch) return false;

      if (k.includes("value") || k.includes("valuation") || k.includes("growth")) {
        return m.includes("valuation") || m.includes("value") || m.includes("growth") || h.includes("valuation");
      }
      if (k.includes("loan") || k.includes("debt")) {
        return m.includes("loan") || m.includes("debt") || m.includes("rate") || h.includes("loan") || h.includes("debt");
      }
      if (k.includes("equity")) {
        return m.includes("equity") || h.includes("equity");
      }
      if (k.includes("return") || k.includes("yield") || k.includes("rent")) {
        return m.includes("rent") || m.includes("yield") || m.includes("return") || h.includes("rent") || h.includes("yield");
      }
      if (k.includes("lvr")) {
        return m.includes("lvr") || m.includes("loan") || h.includes("lvr");
      }
      return m.includes(k) || h.includes(k);
    });

    if (matching.length > 0) return matching;

    const defaults =
      DEFAULT_METRIC_INSIGHTS[metricKey] ||
      DEFAULT_METRIC_INSIGHTS["Total Property Return"];
    if (propertyAddress) {
      return defaults.map((d) => ({ ...d, property: propertyAddress }));
    }
    return defaults;
  };

  // Dedicated scrollable Insights & Recommendations Carousel matching user annotation
  const renderInsightsCarousel = (
    metricKey: string,
    propertyName?: string
  ) => {
    const list = getInsightsForMetric(metricKey, propertyName);
    const totalCount = list.length;
    const card1 = list[carouselIndex] || list[0];
    const card2 = totalCount > 1 ? list[carouselIndex + 1] : null;

    return (
      <div className="bg-white rounded-[10px] px-2.5 py-2 border border-[#E2E8F0] shadow-[0px_4px_12px_rgba(0,0,0,0.03)] mt-1">
        <div className="flex items-center justify-between mb-1 px-1">
          <div className="flex items-center gap-2">
            <span className="font-['Poppins',sans-serif] font-bold text-[#0e2841] text-[12px]">
              Insights &amp; Recommendations
            </span>
            <span className="text-[10.5px] font-medium bg-[#f0f4f8] text-[#0e2841] px-2 py-0.5 rounded-full border border-[#dce4e8]">
              Metric: {metricKey}
            </span>
          </div>
          <span className="text-[10.5px] text-[#8C9BA8] font-medium">
            Showing {Math.min(totalCount, 2)} of {totalCount} insights
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Left Arrow Button */}
          <button
            type="button"
            onClick={() => setCarouselIndex((prev) => Math.max(0, prev - 1))}
            disabled={carouselIndex === 0}
            className="size-[26px] rounded-full bg-white border border-[#CBD5E1] shadow-2xs flex items-center justify-center text-[#0e2841] hover:bg-[#F1F5F9] disabled:opacity-20 disabled:cursor-not-allowed shrink-0 transition-colors cursor-pointer"
            title="Previous Insights"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          {/* Cards Container */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 flex-1 min-w-0">
            {card1 && (
              <div className="flex flex-col min-w-0">
                <div className="bg-[#F8FAFC] rounded-[8px] px-2.5 py-1.5 border border-[#E2E8F0] flex flex-col justify-between min-h-[54px] hover:border-[#0e2841]/40 transition-colors">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <h4 className="font-['Poppins',sans-serif] font-bold text-[#0e2841] text-[11.5px] leading-tight truncate">
                        {card1.heading}
                      </h4>
                      <span
                        className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${
                          card1.priority === "High"
                            ? "bg-red-50 text-red-600 border border-red-200"
                            : card1.priority === "Low"
                            ? "bg-blue-50 text-blue-600 border border-blue-200"
                            : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}
                      >
                        {card1.priority} Priority
                      </span>
                    </div>
                    <p className="text-[11px] leading-[14.5px] text-[#475569] line-clamp-1">
                      <span className="font-semibold text-[#1a1c1e]">
                        Observation:
                      </span>{" "}
                      {card1.insight}
                    </p>
                    <p className="text-[11px] leading-[14.5px] text-[#0e2841] font-medium mt-0.5 line-clamp-1">
                      <span className="font-semibold text-[#1a1c1e]">
                        Recommendation:
                      </span>{" "}
                      {card1.recommendation}
                    </p>
                  </div>
                </div>
                <p className="text-[10px] font-medium text-[#8C9BA8] text-center mt-0.5">
                  {carouselIndex + 1} of {totalCount}
                </p>
              </div>
            )}

            {card2 ? (
              <div className="flex flex-col min-w-0">
                <div className="bg-[#F8FAFC] rounded-[8px] px-2.5 py-1.5 border border-[#E2E8F0] flex flex-col justify-between min-h-[54px] hover:border-[#0e2841]/40 transition-colors">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <h4 className="font-['Poppins',sans-serif] font-bold text-[#0e2841] text-[11.5px] leading-tight truncate">
                        {card2.heading}
                      </h4>
                      <span
                        className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${
                          card2.priority === "High"
                            ? "bg-red-50 text-red-600 border border-red-200"
                            : card2.priority === "Low"
                            ? "bg-blue-50 text-blue-600 border border-blue-200"
                            : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}
                      >
                        {card2.priority} Priority
                      </span>
                    </div>
                    <p className="text-[11px] leading-[14.5px] text-[#475569] line-clamp-1">
                      <span className="font-semibold text-[#1a1c1e]">
                        Observation:
                      </span>{" "}
                      {card2.insight}
                    </p>
                    <p className="text-[11px] leading-[14.5px] text-[#0e2841] font-medium mt-0.5 line-clamp-1">
                      <span className="font-semibold text-[#1a1c1e]">
                        Recommendation:
                      </span>{" "}
                      {card2.recommendation}
                    </p>
                  </div>
                </div>
                <p className="text-[10px] font-medium text-[#8C9BA8] text-center mt-0.5">
                  {carouselIndex + 2} of {totalCount}
                </p>
              </div>
            ) : totalCount > 1 ? (
              <div className="hidden md:block" />
            ) : null}
          </div>

          {/* Right Arrow Button */}
          <button
            type="button"
            onClick={() =>
              setCarouselIndex((prev) =>
                Math.min(totalCount - 2, prev + 1)
              )
            }
            disabled={carouselIndex >= totalCount - 2 || totalCount <= 2}
            className="size-[26px] rounded-full bg-white border border-[#CBD5E1] shadow-2xs flex items-center justify-center text-[#0e2841] hover:bg-[#F1F5F9] disabled:opacity-20 disabled:cursor-not-allowed shrink-0 transition-colors cursor-pointer"
            title="Next Insights"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  // Compact Property Bar for Cash Management & Capital Management (1028:5305 / 1028:5290)
  const renderCompactPropertyBar = () => (
    <div className="bg-transparent border-t-[0.82px] border-t-[rgba(122,116,116,0.10)] min-h-[52px] py-[10px] pl-[10px] flex items-center justify-between">
      <div className="flex items-center gap-[12px]">
        <img
          src="/images/cash-management/property-thumb.svg"
          alt={currentProperty.address}
          className="w-[46px] h-[47px] rounded-[3px] object-cover shrink-0"
        />
        <div className="flex flex-col gap-[6px]">
          <p className="font-['Poppins',sans-serif] font-bold text-[#0E2841] text-[18px] tracking-[-0.02em] leading-[1.3] [text-box-trim:trim-both] [text-box-edge:cap_alphabetic] capitalize">
            {currentProperty.address}
          </p>
          <p className="font-['Poppins',sans-serif] font-semibold text-[#1A1C1E] text-[12px] tracking-[-0.02em] leading-[1.3] [text-box-trim:trim-both] [text-box-edge:cap_alphabetic] capitalize">
            {currentProperty.subtitle}
          </p>
        </div>
      </div>
    </div>
  );

  const renderStatusBadge = () => {
    const isCompleted = reviewStatusState === "Completed";
    if (readOnly) {
      return (
        <div
          className={`border-[0.5px] border-solid flex h-[30px] items-center px-[15px] rounded-[68px] shadow-[0px_4px_7.3px_0px_rgba(0,0,0,0.11)] shrink-0 min-w-[215px] gap-[10px] select-none ${
            isCompleted
              ? "bg-[#EBF7EE] border-[#1F6B04] text-[#1F6B04]"
              : "bg-[rgba(246,231,179,0.39)] border-[#D79730] text-[#D79730]"
          }`}
        >
          {isCompleted ? (
            <CheckCircle2 className="size-[16px] text-[#1F6B04]" />
          ) : (
            <img
              src="/images/review/18912.svg"
              alt=""
              className="size-[16px]"
            />
          )}
          <span className="font-['Poppins',sans-serif] font-medium text-[12px] whitespace-nowrap">
            Status: {isCompleted ? "Completed" : "Review In Progress"}
          </span>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2">
        {!isCompleted && (
          <button
            type="button"
            onClick={() => handleSetStatus("Completed")}
            className="h-[32px] px-3.5 bg-[#1F6B04] hover:bg-[#175203] text-white text-[12px] font-semibold rounded-[68px] shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            title="Set status to Completed"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Set as &quot;Completed&quot;</span>
          </button>
        )}

        <div className="relative inline-block">
          <button
            type="button"
            onClick={() => setIsStatusMenuOpen(!isStatusMenuOpen)}
            className={`border-[0.5px] border-solid flex h-[30px] items-center justify-between px-[15px] rounded-[68px] shadow-[0px_4px_7.3px_0px_rgba(0,0,0,0.11)] shrink-0 min-w-[215px] gap-[10px] cursor-pointer transition-all ${
              isCompleted
                ? "bg-[#EBF7EE] border-[#1F6B04] text-[#1F6B04] hover:bg-[#dcf3e2]"
                : "bg-[rgba(246,231,179,0.39)] border-[#D79730] text-[#D79730] hover:bg-[rgba(246,231,179,0.55)]"
            }`}
            title="Click to set status as Completed or Review In Progress"
          >
            <div className="flex items-center gap-[8px]">
              {isCompleted ? (
                <CheckCircle2 className="size-[16px] text-[#1F6B04]" />
              ) : (
                <img
                  src="/images/review/18912.svg"
                  alt=""
                  className="size-[16px]"
                />
              )}
              <span className="font-['Poppins',sans-serif] font-medium text-[12px] whitespace-nowrap">
                Status: {isCompleted ? "Completed" : "Review In Progress"}
              </span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {isStatusMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setIsStatusMenuOpen(false)}
              />
              <div className="absolute right-0 mt-1.5 w-[225px] bg-white rounded-[10px] shadow-2xl border border-[#CBD5E1] p-1.5 z-50 animate-in fade-in zoom-in-95">
                <div className="px-2 py-1 text-[11px] font-semibold text-[#8C9BA8] uppercase border-b border-[#F1F5F9] mb-1">
                  Set Review Status
                </div>
                <button
                  type="button"
                  onClick={() => handleSetStatus("In Progress")}
                  className={`w-full flex items-center justify-between px-3 py-2 text-[12.5px] rounded-[6px] font-medium transition-colors cursor-pointer ${
                    !isCompleted
                      ? "bg-[rgba(246,231,179,0.35)] text-[#d79730]"
                      : "text-[#475569] hover:bg-[#F8FAFC]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#d79730]" />
                    <span>Review In Progress</span>
                  </div>
                  {!isCompleted && <Check className="w-3.5 h-3.5 text-[#d79730]" />}
                </button>

                <button
                  type="button"
                  onClick={() => handleSetStatus("Completed")}
                  className={`w-full flex items-center justify-between px-3 py-2 text-[12.5px] rounded-[6px] font-medium transition-colors cursor-pointer mt-1 ${
                    isCompleted
                      ? "bg-[#EBF7EE] text-[#1F6B04]"
                      : "text-[#475569] hover:bg-[#F8FAFC]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#1F6B04]" />
                    <span className="font-semibold">Set as &quot;Completed&quot;</span>
                  </div>
                  {isCompleted && <Check className="w-3.5 h-3.5 text-[#1F6B04]" />}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="pb-2 font-['Poppins',sans-serif]">
      {/* ================================================================= */}
      {/* TOP HEADER & MAIN TABS (or Sub-screen Header for Cash/Capital)    */}
      {/* ================================================================= */}
      {activeTab === "property-analysis" &&
      propertySubView !== "overview" ? (
        <div className="mb-[18px]">
          {/* Sub-screen breadcrumb (Cash Management or Capital Management) */}
          <button
            type="button"
            onClick={() => setPropertySubView("overview")}
            className="inline-flex items-center gap-[6px] font-['Familjen_Grotesk',sans-serif] font-semibold text-[#1A1C1E] hover:text-[#0E2841] text-[16px] leading-none tracking-[0.005em] cursor-pointer mb-[10px]"
          >
            <span>
              {propertySubView === "cash-management"
                ? "Cash Management"
                : "Capital Management"}
            </span>
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-h-[69px] flex flex-col justify-center">
              <h1 className="font-['Poppins',sans-serif] font-semibold text-[#1A1C1E] text-[24px] tracking-[-0.64px] leading-[33px]">
                {propertySubView === "cash-management"
                  ? "Cash Flow & Operational Efficiency"
                  : "Capital & Debt Management:"}
              </h1>
              <p className="font-['Poppins',sans-serif] font-normal text-[14px] text-[#1A1C1E] leading-[22px] mt-[4px]">
                {propertySubView === "cash-management"
                  ? "Rental yields, operating cash flows, tax shields and holding cost breakdown."
                  : "Equity compound returns, mortgage leverage, rate hedging,"}
              </p>
            </div>

            {renderStatusBadge()}
          </div>
        </div>
      ) : (
        <div>
          {/* Top Header Frame (Figma Frame 2147240906: 110px height = 24px back link + 86px title/status row) */}
          <div className="flex flex-col">
            {/* Top Link: < Back to Review Workspace / Reports (1044:9331) */}
            <button
              type="button"
              onClick={onBack}
              className="flex gap-[4px] items-center h-[24px] w-fit cursor-pointer text-[#434750] hover:text-[#0e2841] text-[16px] leading-[24px] tracking-normal font-['Poppins',sans-serif] font-normal transition-colors"
            >
              <img
                src="/images/review/42c8e.svg"
                alt=""
                className="size-[16px]"
              />
              <span>{readOnly ? "Back to Reports" : "Back to Review Workspace"}</span>
            </button>

            {/* Title & Status Pill Row (Figma Frame 2147240935: 86px height, space-between) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-h-[86px]">
              <h1 className="font-['Poppins',sans-serif] font-semibold text-[#0E2841] text-[20px] sm:text-[24px] leading-[33px] tracking-[-0.64px]">
                The Property Investor CFO Annual Report – {householdName || "Harrison Family"} {reviewYear}
              </h1>

              {renderStatusBadge()}
            </div>
          </div>

          {/* 5 Main Views Tabs — Common .views-tab-bar (38px below header, 29px above content) */}
          <div className="views-tab-bar mt-[38px] mb-[29px]">
            {[
              { id: "executive-summary", label: "Executive Summary" },
              { id: "portfolio-overview", label: "Portfolio Overview" },
              { id: "property-analysis", label: "Property Analysis" },
              { id: "future-outlook", label: "Interactive Future Outlook" },
              {
                id: "insights",
                label: `Portfolio Management Insights (${insights.length})`,
              },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id as typeof activeTab);
                    if (tab.id === "property-analysis") {
                      setPropertySubView("overview");
                    }
                  }}
                  className={isActive ? "views-tab-item-active" : "views-tab-item"}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: EXECUTIVE SUMMARY (Figma 1388:7033)                        */}
      {/* ================================================================= */}
      {activeTab === "executive-summary" && (() => {
        const totalPropReturnStr =
          execData.totalReturnVal || dynamicExecSummary.totalPropReturnStr;
        const totalPropReturnNum =
          parseFloat(String(totalPropReturnStr).replace(/[^0-9.-]/g, "")) ||
          dynamicExecSummary.totalPropReturnNum;
        const totalRoeStr = dynamicExecSummary.totalRoeStr;
        const totalRoeNum = dynamicExecSummary.totalRoeNum;
        const cashCoverCard = execData.metricCards?.find((c) =>
          c.title.toLowerCase().includes("cash cover")
        );
        const cashCoverVal =
          cashCoverCard?.val || dynamicExecSummary.cashCoverVal;

        const benchmarkBars = dynamicExecSummary.benchmarkBars.map((b) =>
          b.label === "Total Property Return"
            ? {
                ...b,
                pctNum: totalPropReturnNum,
                pctLabel: `${totalPropReturnNum.toFixed(1)}%`,
              }
            : b
        );
        const maxBenchPct = Math.max(
          ...benchmarkBars.map((b) => Math.abs(b.pctNum)),
          1
        );

        const displayedVerdict =
          verdictText || dynamicExecSummary.verdictDefault;
        const displayedObjective =
          objectiveText || dynamicExecSummary.objectiveDefault;
        const bottomLinePlaceholder =
          "Your portfolio is performing well, and with three focused actions, can deliver your retirement income goal....";
        const displayedBottomLine = bottomLineText;

        const displayedOpportunities =
          execData.opportunities && execData.opportunities.length > 0
            ? execData.opportunities
            : dynamicExecSummary.opportunities;
        const displayedRisks =
          execData.risks && execData.risks.length > 0
            ? execData.risks
            : dynamicExecSummary.risks;
        const displayedInitiatives =
          execData.initiatives && execData.initiatives.length > 0
            ? execData.initiatives
            : dynamicExecSummary.initiatives;

        const parseDollarVal = (v: string | undefined, fallback: number) => {
          const n = Number(String(v || "").replace(/[^0-9.-]/g, ""));
          return Number.isFinite(n) && n > 0 ? n : fallback;
        };
        const displayedTrackGoal =
          execData.trackGoal || dynamicExecSummary.trackGoalDefault;
        const displayedTrackCurrent =
          execData.trackCurrentPathVal ||
          dynamicExecSummary.trackCurrentPathDefault;
        const displayedTrackActions =
          execData.trackActionsVal || dynamicExecSummary.trackActionsDefault;
        const displayedTrackNarrative =
          execData.trackNarrative || dynamicExecSummary.trackNarrativeDefault;

        const trackGoalNum = parseDollarVal(execData.trackGoal, incomeGoal || 120000);
        const trackCurrentNum = parseDollarVal(
          execData.trackCurrentPathVal,
          dynamicExecSummary.currentPathNum
        );
        const trackActionsNum = parseDollarVal(
          execData.trackActionsVal,
          dynamicExecSummary.actionsNum
        );
        const currentPctOfGoal =
          trackGoalNum > 0 ? (trackCurrentNum / trackGoalNum) * 100 : 0;
        const actionsPctOfGoal =
          trackGoalNum > 0 ? (trackActionsNum / trackGoalNum) * 100 : 0;
        const maxTrackScale = Math.max(
          trackGoalNum * 1.15,
          trackCurrentNum,
          trackActionsNum,
          1
        );
        const currentBarWidth = Math.max(
          10,
          Math.min(100, (trackCurrentNum / maxTrackScale) * 100)
        );
        const actionsBarWidth = Math.max(
          10,
          Math.min(100, (trackActionsNum / maxTrackScale) * 100)
        );

        const riskIcons = [
          {
            src: "/images/executive-summary/refund-alt.svg",
            size: 20,
            badgeSize: "w-[41px] h-[41px]",
          },
          {
            src: "/images/executive-summary/currency.svg",
            size: 19,
            badgeSize: "w-[40px] h-[40px]",
          },
          {
            src: "/images/executive-summary/loan.svg",
            size: 20,
            badgeSize: "w-[41px] h-[41px]",
          },
        ];

        return (
        <div className="space-y-6">
          {/* Section 1: Portfolio Performance & Strategic Roles */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-['Poppins',sans-serif] text-[18px] font-bold leading-[1.9] tracking-[-0.02em] text-[#0E2841]">
                Portfolio Performance &amp; Strategic Roles
              </h2>
              {canEdit && isEditingAllExec && (
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingAllExec(false);
                    persistReviewField({
                      verdictText,
                      objectiveText,
                      portfolioCommentary,
                      propertyCommentary,
                      bottomLineText,
                      executiveSummary: JSON.stringify(execData),
                    });
                  }}
                  className="h-[32px] px-3 rounded-[8px] text-[12px] font-medium flex items-center gap-1.5 bg-[#18794E] text-white hover:bg-[#13613e] transition-colors cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Done Editing</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-[24px]">
              {/* Left: CEO / Lead Adviser Verdict */}
              <div className="bg-[#F0F4F8] rounded-[8.24px] pt-[16px] pr-[12px] pb-[8px] pl-[10px] min-h-[199px] flex flex-col gap-[18px]">
                <div className="flex items-center justify-between">
                  <h3 className="font-['Poppins',sans-serif] text-[18px] font-semibold leading-[1.4] tracking-[-0.02em] text-[#07315B]">
                    CEO / Lead Adviser Verdict
                  </h3>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!isEditingVerdict && !verdictText) {
                          setVerdictText(displayedVerdict);
                        }
                        setIsEditingVerdict(!isEditingVerdict);
                      }}
                      className={EDIT_ICON_BTN_CLASS}
                      title={isEditingVerdict ? "Done" : "Edit Verdict"}
                    >
                      <EditIcon />
                    </button>
                  )}
                </div>
                {canEdit && (isEditingVerdict || isEditingAllExec) ? (
                  <div className="space-y-2">
                    <textarea
                      rows={4}
                      value={verdictText}
                      onChange={(e) => setVerdictText(e.target.value)}
                      className="w-full bg-white border border-[#0e2841] rounded-[8px] p-3 font-['Poppins',sans-serif] text-[14px] font-medium leading-[1.71] tracking-[-0.02em] text-[#070D3E] focus:outline-none"
                      placeholder="Enter CEO / Lead Adviser verdict..."
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditingVerdict(false)}
                        className="px-2.5 py-1 text-[12px] text-[#64748B] hover:text-[#0e2841] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await persistReviewField({ verdictText });
                          setIsEditingVerdict(false);
                        }}
                        className="px-3.5 py-1.5 bg-[#0e2841] hover:bg-[#163859] text-white rounded-[6px] text-[12px] font-medium cursor-pointer flex items-center gap-1.5 shadow-2xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Verdict</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p
                    onClick={() => {
                      if (canEdit) {
                        if (!verdictText) setVerdictText(displayedVerdict);
                        setIsEditingVerdict(true);
                      }
                    }}
                    className={`font-['Poppins',sans-serif] text-[14px] font-medium leading-[1.71] tracking-[-0.02em] text-[#070D3E] p-1 -m-1 rounded transition-colors ${
                      canEdit ? "cursor-pointer hover:bg-black/[0.02]" : ""
                    }`}
                    title={canEdit ? "Click to edit verdict" : undefined}
                  >
                    {displayedVerdict}
                  </p>
                )}
              </div>

              {/* Right: Your Objective */}
              <div className="bg-[#F0F4F8] rounded-[8.24px] pt-[16px] pr-[12px] pb-[8px] pl-[10px] min-h-[199px] flex flex-col gap-[18px]">
                <div className="flex items-center justify-between">
                  <h3 className="font-['Poppins',sans-serif] text-[18px] font-semibold leading-[1.4] tracking-[-0.02em] text-[#07315B]">
                    Your Objective
                  </h3>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!isEditingObjective && !objectiveText) {
                          setObjectiveText(displayedObjective);
                        }
                        setIsEditingObjective(!isEditingObjective);
                      }}
                      className={EDIT_ICON_BTN_CLASS}
                      title={isEditingObjective ? "Done" : "Edit Objective"}
                    >
                      <EditIcon />
                    </button>
                  )}
                </div>
                {canEdit && (isEditingObjective || isEditingAllExec) ? (
                  <div className="space-y-2">
                    <textarea
                      rows={4}
                      value={objectiveText}
                      onChange={(e) => setObjectiveText(e.target.value)}
                      className="w-full bg-white border border-[#0e2841] rounded-[8px] p-3 font-['Poppins',sans-serif] text-[14px] font-medium leading-[1.71] tracking-[-0.02em] text-[#070D3E] focus:outline-none"
                      placeholder="Enter objective..."
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditingObjective(false)}
                        className="px-2.5 py-1 text-[12px] text-[#64748B] hover:text-[#0e2841] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await persistReviewField({ objectiveText });
                          setIsEditingObjective(false);
                        }}
                        className="px-3.5 py-1.5 bg-[#0e2841] hover:bg-[#163859] text-white rounded-[6px] text-[12px] font-medium cursor-pointer flex items-center gap-1.5 shadow-2xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Objective</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p
                    onClick={() => {
                      if (canEdit) {
                        if (!objectiveText) setObjectiveText(displayedObjective);
                        setIsEditingObjective(true);
                      }
                    }}
                    className={`font-['Poppins',sans-serif] text-[14px] font-medium leading-[1.71] tracking-[-0.02em] text-[#070D3E] p-1 -m-1 rounded transition-colors ${
                      canEdit ? "cursor-pointer hover:bg-black/[0.02]" : ""
                    }`}
                    title={canEdit ? "Click to edit objective" : undefined}
                  >
                    {displayedObjective}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Section Heading: Portfolio Overview */}
          <h2 className="font-['Poppins',sans-serif] text-[22px] font-semibold leading-[33px] tracking-[-0.64px] text-[#0E2841] pt-2">
            Portfolio Overview
          </h2>

          {/* 3 Colored KPI Cards + Investment Return Benchmark Comparison + Commentary */}
          <div className="space-y-5">
            {/* 3 Colored KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-[14px]">
              {/* KPI 1: Total Property Return (1388:7389) */}
              <div
                onClick={() => canEdit && setIsEditingMetrics(!isEditingMetrics)}
                className={`bg-[#EAF4FF] border-[0.92px] border-[#C6E0FF] rounded-[9.16px] px-[20px] py-[15px] min-h-[96px] flex items-center gap-[18px] ${
                  canEdit ? "cursor-pointer" : ""
                }`}
              >
                <div className="w-[50px] h-[50px] rounded-full bg-white border border-[#dce4e8] drop-shadow-[0px_4px_2px_rgba(0,0,0,0.05)] flex items-center justify-center shrink-0">
                  <img
                    src="/images/executive-summary/currency.svg"
                    alt="Total Property Return"
                    width={24}
                    height={24}
                    className="w-[24px] h-[24px] shrink-0"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-['Poppins',sans-serif] text-[16px] font-medium leading-none tracking-normal text-[#1A1C1E]">
                    Total Property Return
                  </p>
                  {canEdit && (isEditingMetrics || isEditingAllExec) ? (
                    <input
                      type="text"
                      value={totalPropReturnStr}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        updateExecData({ totalReturnVal: e.target.value })
                      }
                      className="mt-2 font-['Poppins',sans-serif] text-[14px] font-extrabold leading-none tracking-normal text-[#0E2841] bg-white border border-[#0e2841] rounded px-2 py-0.5 w-[100px] focus:outline-none"
                    />
                  ) : (
                    <p className="font-['Poppins',sans-serif] text-[14px] font-extrabold leading-none tracking-normal text-[#0E2841] mt-2">
                      {totalPropReturnStr}
                    </p>
                  )}
                  <div className="border-t border-[#E3E0E0] my-2.5" />
                  <p className="font-['Poppins',sans-serif] text-[14px] font-normal leading-none tracking-normal text-[#1A1C1E]">
                    Asset Performance
                  </p>
                </div>
              </div>

              {/* KPI 2: Total Roe (1388:7419) */}
              <div className="bg-[#E8FAED] border-[0.92px] border-[#B9EFCB] rounded-[9.16px] px-[20px] py-[15px] min-h-[96px] flex items-center gap-[18px]">
                <div className="w-[50px] h-[50px] rounded-full bg-white border border-[#dce4e8] drop-shadow-[0px_4px_2px_rgba(0,0,0,0.05)] flex items-center justify-center shrink-0">
                  <img
                    src="/images/executive-summary/refund-alt.svg"
                    alt="Total Roe"
                    width={24}
                    height={24}
                    className="w-[24px] h-[24px] shrink-0"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-['Poppins',sans-serif] text-[16px] font-medium leading-none tracking-normal text-[#1A1C1E]">
                    Total Roe
                  </p>
                  <div className="flex items-center gap-1 mt-2">
                    <span className="font-['Poppins',sans-serif] text-[14px] font-extrabold leading-none tracking-normal text-[#0E2841]">
                      {totalRoeStr}
                    </span>
                    <span className="text-[15px] font-medium text-[#f30000] leading-none">
                      *
                    </span>
                  </div>
                  <div className="border-t border-[#E3E0E0] my-2.5" />
                  <p className="font-['Poppins',sans-serif] text-[14px] font-normal leading-none tracking-normal text-[#1A1C1E]">
                    Equity Productivity
                  </p>
                </div>
              </div>

              {/* KPI 3: Cash Cover (1388:7444) */}
              <div className="bg-[#F3EEFF] border-[0.92px] border-[#D9C7FF] rounded-[9.16px] px-[20px] py-[15px] min-h-[96px] flex items-center gap-[18px]">
                <div className="w-[50px] h-[50px] rounded-full bg-white border border-[#dce4e8] drop-shadow-[0px_4px_2px_rgba(0,0,0,0.05)] flex items-center justify-center shrink-0">
                  <img
                    src="/images/executive-summary/loan.svg"
                    alt="Cash Cover"
                    width={24}
                    height={24}
                    className="w-[24px] h-[24px] shrink-0"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-['Poppins',sans-serif] text-[16px] font-medium leading-none tracking-normal text-[#1A1C1E]">
                    Cash Cover
                  </p>
                  <p className="font-['Poppins',sans-serif] text-[14px] font-extrabold leading-none tracking-normal text-[#0E2841] mt-2">
                    {cashCoverVal}
                  </p>
                  <div className="border-t border-[#E3E0E0] my-2.5" />
                  <p className="font-['Poppins',sans-serif] text-[14px] font-normal leading-none tracking-normal text-[#1A1C1E]">
                    Liquidity Buffer
                  </p>
                </div>
              </div>
            </div>

            {/* Investment Return Benchmark Comparison (1393:7785) */}
            <div className="bg-white rounded-[12px] px-[26px] py-[24px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] border border-[#f3f5f8] space-y-5">
              <div className="space-y-2">
                <h3 className="text-[18px] font-semibold text-[#070d3e]">
                  Investment Return Benchmark Comparison
                </h3>
                <p className="text-[16px] font-semibold text-[#070d3e]">
                  Annual return (p.a.)
                </p>
              </div>

              <div
                onMouseLeave={() => setHoveredExecBenchmark(null)}
                className="space-y-4"
              >
                {benchmarkBars.map((b) => {
                  const isHovered = hoveredExecBenchmark === b.label;
                  const isDimmed =
                    hoveredExecBenchmark !== null &&
                    hoveredExecBenchmark !== b.label;
                  const widthPct = Math.max(
                    8,
                    Math.min(100, (b.pctNum / maxBenchPct) * 86)
                  );
                  return (
                    <div
                      key={b.label}
                      onMouseEnter={() => setHoveredExecBenchmark(b.label)}
                      className={`flex items-center gap-4 transition-opacity duration-150 cursor-pointer ${
                        isDimmed ? "opacity-60" : "opacity-100"
                      }`}
                    >
                      <span
                        className={`w-[155px] shrink-0 text-[12px] text-[#070d3e] ${b.labelWeight}`}
                      >
                        {b.label}
                      </span>
                      <div className="flex-1 flex items-center gap-4 min-w-0">
                        <div
                          style={{ width: `${widthPct}%` }}
                          className={`h-[18px] rounded-[3px] transition-all duration-150 ${
                            b.barColor
                          } ${isHovered ? "brightness-105 shadow-xs" : ""}`}
                        />
                        <span className="text-[14px] font-bold text-[#070d3e] shrink-0">
                          {b.pctLabel}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="bg-[#f0f4f8] rounded-[9.16px] px-[22px] py-[10px]">
                <p className="text-[10.5px] italic leading-[15px] text-[#10172d]">
                  Total ROE incorporates property financing and leverage, whereas
                  the alternative investment returns are generally
                  unleveraged.Returns are annualised and based on a consistent
                  measurement period and methodology.
                </p>
              </div>
            </div>

            {/* Commentary Box (1388:7499) */}
            <div className="bg-white rounded-[12px] p-[26px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] border border-[#f3f5f8] space-y-4">
              <div className="flex items-center gap-1.5">
                <span className="text-[18px] font-semibold text-[#0e2841] tracking-[-0.36px]">
                  commentary
                </span>
                {canEdit && (
                  <span className="w-[24px] h-[24px] rounded-[8px] bg-[#F5F7F8] text-[#07315B] flex items-center justify-center shrink-0">
                    <EditIcon />
                  </span>
                )}
              </div>
              <div className="bg-[#f9f9f9] border-[1.2px] border-dashed border-[#dedede] rounded-[12px] min-h-[61px] px-[16px] py-[10px] flex items-center">
                {canEdit ? (
                  <input
                    type="text"
                    value={portfolioCommentary}
                    onChange={(e) => setPortfolioCommentary(e.target.value)}
                    onBlur={() => persistReviewField({ portfolioCommentary })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter")
                        persistReviewField({ portfolioCommentary });
                    }}
                    placeholder="Add yours commentary here"
                    className="w-full text-[15px] font-medium text-[#1a1c1e] placeholder:text-[#bcbcbc] focus:outline-none bg-transparent"
                  />
                ) : (
                  <span className="text-[15px] font-medium text-[#1a1c1e]">
                    {portfolioCommentary || "Add yours commentary here"}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Section 3: Property Performance & Strategic Role */}
          <div className="space-y-5 pt-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-bold text-[#0e2841] tracking-[-0.34px]">
                Property Performance &amp; Strategic Role
              </h3>
            </div>

            <div className="bg-white rounded-[12px] px-[20px] py-[14px] overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[900px]">
                <thead>
                  <tr className="font-['Poppins',sans-serif] font-medium text-[14px] leading-[140%] tracking-[-0.02em] text-center text-[#ACB5BB]">
                    <th className="py-3.5 px-2.5 font-medium text-center whitespace-nowrap">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span>Property</span>
                        <img
                          src="/images/household/Vector.png"
                          alt=""
                          aria-hidden="true"
                          width={7}
                          height={4}
                          className="w-[7px] h-[4px] shrink-0 object-contain"
                        />
                      </div>
                    </th>
                    <th className="py-3.5 px-2.5 font-medium text-center whitespace-nowrap">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span>Equity</span>
                        <img
                          src="/images/household/Vector.png"
                          alt=""
                          aria-hidden="true"
                          width={7}
                          height={4}
                          className="w-[7px] h-[4px] shrink-0 object-contain"
                        />
                      </div>
                    </th>
                    <th className="py-3.5 px-2.5 font-medium text-center whitespace-nowrap">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span className="leading-[140%] text-left whitespace-nowrap">
                          Total Property
                          <br />
                          Return
                        </span>
                        <img
                          src="/images/household/Vector.png"
                          alt=""
                          aria-hidden="true"
                          width={7}
                          height={4}
                          className="w-[7px] h-[4px] shrink-0 object-contain"
                        />
                      </div>
                    </th>
                    <th className="py-3.5 px-2.5 font-medium text-center whitespace-nowrap">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span className="leading-[140%] text-left whitespace-nowrap">
                          Total Return
                          <br />
                          on Equity
                        </span>
                        <img
                          src="/images/household/Vector.png"
                          alt=""
                          aria-hidden="true"
                          width={7}
                          height={4}
                          className="w-[7px] h-[4px] shrink-0 object-contain"
                        />
                      </div>
                    </th>
                    <th className="py-3.5 px-2.5 font-medium text-center whitespace-nowrap">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span>Vs. Similar</span>
                        <img
                          src="/images/household/Vector.png"
                          alt=""
                          aria-hidden="true"
                          width={7}
                          height={4}
                          className="w-[7px] h-[4px] shrink-0 object-contain"
                        />
                      </div>
                    </th>
                    <th className="py-3.5 px-2.5 font-medium text-center whitespace-nowrap">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span>Strategic Role</span>
                        <img
                          src="/images/household/Vector.png"
                          alt=""
                          aria-hidden="true"
                          width={7}
                          height={4}
                          className="w-[7px] h-[4px] shrink-0 object-contain"
                        />
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="text-[14px] font-medium text-[#1a1c1e] tracking-[-0.28px]">
                  {portfolioStats.validProps.length === 0 ? (
                    <tr className="h-[60px]">
                      <td
                        colSpan={6}
                        className="py-6 px-2.5 text-center text-[13.5px] text-[#64748B]"
                      >
                        No properties added yet. Add properties in Properties &amp; Loans Setup to populate performance metrics.
                      </td>
                    </tr>
                  ) : (
                    portfolioStats.validProps.map((prop) => {
                      const retNum =
                        parseFloat(
                          String(prop.totalReturn || "0").replace(
                            /[^0-9.-]/g,
                            ""
                          )
                        ) || 0;
                      const propAnnualGrowth =
                        (prop.rawValue || 0) * ((prop.rawGrowthPct ?? 0) / 100);
                      const propNetFlow = prop.isOwnerOccupied
                        ? 0
                        : prop.rawNetCashFlow || 0;
                      const propRoeNum =
                        prop.rawEquity > 0
                          ? Math.max(
                              -50,
                              Math.min(
                                50,
                                ((propAnnualGrowth + propNetFlow) /
                                  prop.rawEquity) *
                                  100
                              )
                            )
                          : retNum;
                      const roeEst = `${propRoeNum.toFixed(1)}%`;
                      const diffVsBench = Number(
                        (retNum - dynamicExecSummary.similarPropBenchmark).toFixed(
                          1
                        )
                      );
                      const vsSimilar =
                        Math.abs(diffVsBench) < 0.25
                          ? "Inline (±0.0%)"
                          : diffVsBench > 0
                          ? `Above (+${diffVsBench.toFixed(1)}%)`
                          : `Below (${diffVsBench.toFixed(1)}%)`;
                      const isInline = vsSimilar.startsWith("Inline");
                      const currentRole =
                        execData.propertyStrategicRoles?.[prop.id] ??
                        (prop.isOwnerOccupied
                          ? "Hold - Align to objective"
                          : diffVsBench >= 0.5
                          ? "Core hold - strong performance"
                          : diffVsBench <= -0.5
                          ? "Review - underperforming benchmark"
                          : "Hold - monitor performance");

                      return (
                        <tr
                          key={prop.id}
                          className="h-[60px] hover:bg-[#FBFBFC] transition-colors"
                        >
                          <td className="py-3 px-2.5 whitespace-nowrap">
                            <div className="leading-[140%] tracking-[-0.02em]">
                              <p className="text-[14px] font-medium text-[#1a1c1e] whitespace-nowrap">
                                {prop.address}
                              </p>
                              {prop.subtitle && (
                                <p className="text-[12px] font-medium text-[#5a6573] whitespace-nowrap">
                                  {prop.subtitle}
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-2.5 whitespace-nowrap">
                            {prop.totalEquity}
                          </td>
                          <td className="py-3 px-2.5 whitespace-nowrap">
                            {`${retNum.toFixed(1)}%`}
                          </td>
                          <td className="py-3 px-2.5 whitespace-nowrap">
                            {roeEst}
                          </td>
                          <td
                            className={`py-3 px-2.5 whitespace-nowrap ${
                              isInline ? "italic" : ""
                            }`}
                          >
                            {vsSimilar}
                          </td>
                          <td className="py-3 px-2.5 whitespace-nowrap">
                            {canEdit && isEditingAllExec ? (
                              <input
                                type="text"
                                value={currentRole}
                                onChange={(e) => {
                                  const nextRoles = {
                                    ...(execData.propertyStrategicRoles || {}),
                                    [prop.id]: e.target.value,
                                  };
                                  updateExecData({
                                    propertyStrategicRoles: nextRoles,
                                  });
                                }}
                                className="text-[13px] bg-white border border-[#0e2841] rounded px-2 py-1 w-full max-w-[220px] focus:outline-none"
                              />
                            ) : (
                              <span
                                onClick={() => canEdit && setIsEditingAllExec(true)}
                                className={canEdit ? "cursor-pointer hover:underline" : ""}
                                title={canEdit ? "Click to edit strategic role" : undefined}
                              >
                                {currentRole}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Commentary Box (1388:7564) */}
            <div className="bg-white rounded-[12px] p-[26px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] border border-[#f3f5f8] space-y-4">
              <div className="flex items-center gap-1.5">
                <span className="text-[18px] font-semibold text-[#0e2841] tracking-[-0.36px]">
                  commentary
                </span>
                {canEdit && (
                  <span className="w-[24px] h-[24px] rounded-[8px] bg-[#F5F7F8] text-[#07315B] flex items-center justify-center shrink-0">
                    <EditIcon />
                  </span>
                )}
              </div>
              <div className="bg-[#f9f9f9] border-[1.2px] border-dashed border-[#dedede] rounded-[12px] min-h-[61px] px-[16px] py-[10px] flex items-center">
                {canEdit ? (
                  <input
                    type="text"
                    value={propertyCommentary}
                    onChange={(e) => setPropertyCommentary(e.target.value)}
                    onBlur={() => persistReviewField({ propertyCommentary })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter")
                        persistReviewField({ propertyCommentary });
                    }}
                    placeholder="Add yours commentary here"
                    className="w-full text-[15px] font-medium text-[#1a1c1e] placeholder:text-[#bcbcbc] focus:outline-none bg-transparent"
                  />
                ) : (
                  <span className="text-[15px] font-medium text-[#1a1c1e]">
                    {propertyCommentary || "Add yours commentary here"}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Section 4: Three Biggest Portfolio Opportunities & Key Risks to Manage */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-[24px] pt-1">
            {/* Left: Three Biggest Portfolio Opportunities */}
            <div className="bg-[#F6F9FB] rounded-[12px] pt-[16px] pr-[16px] pb-[8px] pl-[16px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)]">
              <div className="flex items-center justify-between pb-4 border-b-[1.3px] border-[#BCBCBC]/[0.34]">
                <h3 className="text-[18px] font-semibold leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                  Three Biggest Portfolio Opportunities
                </h3>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setIsEditingOpps(!isEditingOpps)}
                      className={EDIT_ICON_BTN_CLASS}
                      title="Edit Opportunities"
                    >
                      <EditIcon />
                    </button>
                  )}
                </div>
                <div className="divide-y-[1.3px] divide-[#BCBCBC]/[0.34]">
                  {displayedOpportunities.map((opp, idx) => (
                    <div key={idx} className="py-4 first:pt-4 last:pb-1">
                      {canEdit && (isEditingOpps || isEditingAllExec) ? (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            value={opp.title}
                            onChange={(e) => {
                              const next = [...displayedOpportunities];
                              next[idx] = {
                                ...next[idx],
                                title: e.target.value,
                              };
                              updateExecData({ opportunities: next });
                            }}
                            className="w-full text-[14px] font-semibold text-[#0e2841] bg-white border border-[#CBD5E1] rounded px-2 py-1"
                            placeholder="Title"
                          />
                          <textarea
                            rows={2}
                            value={opp.desc}
                            onChange={(e) => {
                              const next = [...displayedOpportunities];
                              next[idx] = {
                                ...next[idx],
                                desc: e.target.value,
                              };
                              updateExecData({ opportunities: next });
                            }}
                            className="w-full text-[13px] text-[#1a1c1e] bg-white border border-[#CBD5E1] rounded px-2 py-1"
                            placeholder="Description"
                          />
                          <input
                            type="text"
                            value={opp.amount}
                            onChange={(e) => {
                              const next = [...displayedOpportunities];
                              next[idx] = {
                                ...next[idx],
                                amount: e.target.value,
                              };
                              updateExecData({ opportunities: next });
                            }}
                            className="w-full text-[14px] font-semibold text-[#27a80d] bg-white border border-[#CBD5E1] rounded px-2 py-1"
                            placeholder="Amount (e.g. $15,100 p.a.)"
                          />
                        </div>
                      ) : (
                        <>
                          <p className="text-[16px] font-semibold text-[#0e2841] leading-snug">
                            {opp.title}
                          </p>
                          <p className="text-[13px] font-medium text-[#1a1c1e] mt-1">
                            {opp.desc}
                          </p>
                          <p className="text-[16px] font-semibold leading-[100%] tracking-[0] text-[#27A80D] text-right mt-1.5">
                            {opp.amount}
                          </p>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Key Risks to Manage */}
              <div className="bg-[#F6F9FB] rounded-[12px] pt-[16px] pr-[16px] pb-[8px] pl-[16px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)]">
                <div className="flex items-center justify-between pb-4 border-b-[1.3px] border-[#BCBCBC]/[0.34]">
                  <h3 className="text-[18px] font-semibold leading-[140%] tracking-[-0.02em] text-[#1A1C1E]">
                    Key Risks to Manage
                  </h3>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setIsEditingRisks(!isEditingRisks)}
                      className={EDIT_ICON_BTN_CLASS}
                      title="Edit Risks"
                    >
                      <EditIcon />
                    </button>
                  )}
                </div>
                <div className="divide-y-[1.3px] divide-[#BCBCBC]/[0.34]">
                  {displayedRisks.map(
                    (risk, idx) => {
                      const iconMeta = riskIcons[idx % riskIcons.length];
                      return (
                      <div
                        key={idx}
                        className="py-4 first:pt-4 last:pb-1 flex items-center gap-[15px]"
                      >
                        <div
                          className={`${iconMeta.badgeSize} rounded-full bg-white border border-[#dce4e8] drop-shadow-[0px_3.28px_1.64px_rgba(0,0,0,0.05)] flex items-center justify-center shrink-0`}
                        >
                          <img
                            src={iconMeta.src}
                            alt=""
                            width={iconMeta.size}
                            height={iconMeta.size}
                            className="shrink-0"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          {canEdit && (isEditingRisks || isEditingAllExec) ? (
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                value={risk.title}
                                onChange={(e) => {
                                  const next = [...displayedRisks];
                                  next[idx] = {
                                    ...next[idx],
                                    title: e.target.value,
                                  };
                                  updateExecData({ risks: next });
                                }}
                                className="w-full text-[14px] font-semibold text-[#0e2841] bg-white border border-[#CBD5E1] rounded px-2 py-1"
                                placeholder="Risk Title"
                              />
                              <textarea
                                rows={2}
                                value={risk.desc}
                                onChange={(e) => {
                                  const next = [...displayedRisks];
                                  next[idx] = {
                                    ...next[idx],
                                    desc: e.target.value,
                                  };
                                  updateExecData({ risks: next });
                                }}
                                className="w-full text-[13px] text-[#1a1c1e] bg-white border border-[#CBD5E1] rounded px-2 py-1"
                                placeholder="Risk Description"
                              />
                            </div>
                          ) : (
                            <>
                              <p className="text-[16px] font-semibold text-[#0e2841] leading-snug">
                                {risk.title}
                              </p>
                              <p className="text-[13px] font-medium text-[#1a1c1e] mt-1 leading-snug">
                                {risk.desc}
                              </p>
                            </>
                          )}
                        </div>
                      </div>
                      );
                    }
                  )}
                </div>
              </div>
          </div>

          {/* Card 5: Are You on Track? */}
          <div className="bg-white rounded-[12px] p-[30px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)]">
            <div className="flex flex-col lg:flex-row gap-[24px] items-stretch">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#e5e9ee]">
                  <div className="flex items-center gap-3">
                    <div className="w-[50px] h-[50px] rounded-full bg-white border border-[#dce4e8] drop-shadow-[0px_4px_2px_rgba(0,0,0,0.05)] flex items-center justify-center shrink-0">
                      <img
                        src="/images/executive-summary/route-filled.svg"
                        alt="Are You on Track"
                        width={24}
                        height={24}
                        className="w-[24px] h-[24px] shrink-0"
                      />
                    </div>
                    <h3 className="text-[18px] font-medium text-black tracking-[-0.64px]">
                      Are You on Track?
                    </h3>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setIsEditingTrack(!isEditingTrack)}
                        className={EDIT_ICON_BTN_CLASS}
                        title="Edit Goals & Narrative"
                      >
                        <EditIcon />
                      </button>
                    )}
                  </div>
                  {canEdit && (isEditingTrack || isEditingAllExec) ? (
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] text-[#6b6b6b]">Goal:</span>
                      <input
                        type="text"
                        value={displayedTrackGoal}
                        onChange={(e) =>
                          updateExecData({ trackGoal: e.target.value })
                        }
                        className="bg-white border border-[#0e2841] text-[#0e2841] h-[36px] px-3 rounded-[6px] text-[13px] font-medium"
                      />
                    </div>
                  ) : (
                    <div className="bg-[#e0a140] text-white h-[40px] px-[21px] rounded-[8px] text-[14px] font-medium flex items-center justify-center shrink-0">
                      Goal: {displayedTrackGoal}
                    </div>
                  )}
                </div>

                {/* Current path (1388:7258) */}
                <div
                  onMouseEnter={() => setHoveredTrackPath("current")}
                  onMouseLeave={() => setHoveredTrackPath(null)}
                  className="relative py-5 border-b border-[#e5e9ee] cursor-pointer"
                >
                  {hoveredTrackPath === "current" && (
                    <div className="absolute top-1 left-[50%] -translate-x-1/2 bg-[#0e2841] text-white text-[11px] font-semibold px-3 py-1 rounded-[6px] shadow-md whitespace-nowrap z-20 pointer-events-none">
                      {currentPctOfGoal.toFixed(1)}% of {displayedTrackGoal} goal
                    </div>
                  )}
                  <div
                    style={{ width: `${Math.max(35, currentBarWidth)}%` }}
                    className="flex items-center justify-between min-w-[200px] text-[12px] font-semibold mb-2.5"
                  >
                    <span className="text-[#1a1c1e]">Current path:</span>
                    {canEdit && (isEditingTrack || isEditingAllExec) ? (
                      <input
                        type="text"
                        value={displayedTrackCurrent}
                        onChange={(e) =>
                          updateExecData({
                            trackCurrentPathVal: e.target.value,
                          })
                        }
                        className="font-semibold text-[#0e2841] text-[12px] bg-white border border-[#CBD5E1] rounded px-2 py-0.5 w-[100px]"
                      />
                    ) : (
                      <span className="text-[#acb5bb] tracking-[-0.24px]">
                        {displayedTrackCurrent}
                      </span>
                    )}
                  </div>
                  <div className="w-full h-[14px] bg-[#07315b]/20 rounded-[8px] overflow-hidden">
                    <div
                      style={{ width: `${currentBarWidth}%` }}
                      className={`h-full rounded-[8px] transition-all duration-150 ${
                        hoveredTrackPath === "current"
                          ? "bg-[#1255ad]"
                          : "bg-[#07315b]"
                      }`}
                    />
                  </div>
                </div>

                {/* With key actions (1388:7275) */}
                <div
                  onMouseEnter={() => setHoveredTrackPath("actions")}
                  onMouseLeave={() => setHoveredTrackPath(null)}
                  className="relative pt-5 cursor-pointer"
                >
                  {hoveredTrackPath === "actions" && (
                    <div className="absolute top-1 left-[50%] -translate-x-1/2 bg-[#0e2841] text-white text-[11px] font-semibold px-3 py-1 rounded-[6px] shadow-md whitespace-nowrap z-20 pointer-events-none">
                      {actionsPctOfGoal.toFixed(1)}% of {displayedTrackGoal} goal
                    </div>
                  )}
                  <div
                    style={{ width: `${Math.max(35, actionsBarWidth)}%` }}
                    className="flex items-center justify-between min-w-[200px] text-[12px] font-semibold mb-2.5"
                  >
                    <span className="text-[#1a1c1e]">With key actions:</span>
                    {canEdit && (isEditingTrack || isEditingAllExec) ? (
                      <input
                        type="text"
                        value={displayedTrackActions}
                        onChange={(e) =>
                          updateExecData({
                            trackActionsVal: e.target.value,
                          })
                        }
                        className="font-semibold text-[#0e2841] text-[12px] bg-white border border-[#CBD5E1] rounded px-2 py-0.5 w-[100px]"
                      />
                    ) : (
                      <span className="text-[#acb5bb] tracking-[-0.24px]">
                        {displayedTrackActions}
                      </span>
                    )}
                  </div>
                  <div className="w-full h-[14px] bg-[#07315b]/20 rounded-[8px] overflow-hidden">
                    <div
                      style={{ width: `${actionsBarWidth}%` }}
                      className={`h-full rounded-[8px] transition-all duration-150 ${
                        hoveredTrackPath === "actions"
                          ? "bg-[#15803D]"
                          : "bg-[#07315b]"
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Right Card: on Track? (1388:7291) */}
              <div className="w-full lg:w-[330px] bg-[#f6f9fb] rounded-[12px] p-[18px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] flex flex-col shrink-0">
                <div className="flex items-center gap-[10px] pb-4 border-b border-[#e5e9ee]">
                  <div className="w-[50px] h-[50px] rounded-full bg-white border border-[#dce4e8] drop-shadow-[0px_4px_2px_rgba(0,0,0,0.05)] flex items-center justify-center shrink-0">
                    <img
                      src="/images/executive-summary/route-filled.svg"
                      alt="on Track"
                      width={24}
                      height={24}
                      className="w-[24px] h-[24px] shrink-0"
                    />
                  </div>
                  <h4 className="text-[18px] font-medium text-black tracking-[-0.64px]">
                    on Track?
                  </h4>
                </div>
                {canEdit && (isEditingTrack || isEditingAllExec) ? (
                  <textarea
                    rows={4}
                    value={displayedTrackNarrative}
                    onChange={(e) =>
                      updateExecData({ trackNarrative: e.target.value })
                    }
                    className="w-full text-[13.5px] leading-[20px] text-[#07315b] bg-white border border-[#CBD5E1] rounded p-2.5 mt-3 focus:outline-none"
                  />
                ) : (
                  <p className="text-[14px] font-medium leading-[1.55] text-[#07315b] pt-4">
                    {displayedTrackNarrative}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Card 6: Three Priority Initiatives (1388:7210) */}
          <div className="bg-white rounded-[12px] p-[30px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)]">
            <div className="flex items-center gap-[8px] mb-5">
              <h3 className="text-[18px] font-semibold leading-[140%] tracking-[-0.02em] text-[#A0A0A0]">
                Three Priority Initiatives
              </h3>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setIsEditingInitiatives(!isEditingInitiatives)}
                  className={EDIT_ICON_BTN_CLASS}
                  title="Edit Initiatives"
                >
                  <EditIcon />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-[16px]">
              {displayedInitiatives.map(
                (item, idx) => (
                  <div
                    key={idx}
                    className="bg-[#F0F4F8] rounded-[8.24px] pt-[16px] pr-[12px] pb-[8px] pl-[10px] min-h-[107px] flex flex-col gap-[12px]"
                  >
                    {canEdit && (isEditingInitiatives || isEditingAllExec) ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => {
                            const next = [...displayedInitiatives];
                            next[idx] = { ...next[idx], title: e.target.value };
                            updateExecData({ initiatives: next });
                          }}
                          className="w-full text-[14px] font-semibold text-[#0e2841] bg-white border border-[#CBD5E1] rounded px-2 py-1"
                          placeholder="Initiative Title"
                        />
                        <textarea
                          rows={2}
                          value={item.desc}
                          onChange={(e) => {
                            const next = [...displayedInitiatives];
                            next[idx] = { ...next[idx], desc: e.target.value };
                            updateExecData({ initiatives: next });
                          }}
                          className="w-full text-[13px] text-[#1a1c1e] bg-white border border-[#CBD5E1] rounded px-2 py-1"
                          placeholder="Initiative Description"
                        />
                      </div>
                    ) : (
                      <>
                        <p className="text-[18px] font-semibold leading-[1.2] tracking-[0] text-[#0E2841]">
                          {item.title}
                        </p>
                        <p className="text-[14px] font-semibold leading-[1.3] tracking-[0] text-[#1A1C1E]">
                          {item.desc}
                        </p>
                      </>
                    )}
                  </div>
                )
              )}
            </div>
          </div>

          {/* Card 7: THE BOTTOM LINE (1388:7238) */}
          <div className="bg-white rounded-[12px] p-[30px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)]">
            <h3 className="text-[18px] font-semibold leading-[140%] tracking-[-0.02em] text-[#0E2841] mb-3">
              THE BOTTOM LINE
            </h3>
            {canEdit ? (
              <div className="bg-[#F9F9F9] border-[1.19px] border-dashed border-[#DEDEDE] rounded-[12px] min-h-[61px] px-[12px] py-[10px] flex items-center">
                <input
                  type="text"
                  value={bottomLineText}
                  onChange={(e) => setBottomLineText(e.target.value)}
                  onBlur={() => persistReviewField({ bottomLineText })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") persistReviewField({ bottomLineText });
                  }}
                  placeholder={bottomLinePlaceholder}
                  className="w-full text-[15px] font-medium leading-[100%] tracking-[0] text-[#1A1C1E] placeholder:text-[#BCBCBC] focus:outline-none bg-transparent"
                />
              </div>
            ) : (
              <div className="bg-[#F9F9F9] border-[1.19px] border-dashed border-[#DEDEDE] rounded-[12px] min-h-[61px] px-[12px] py-[10px] flex items-center">
                <p
                  className={`text-[15px] font-medium leading-[1.4] tracking-[0] ${
                    displayedBottomLine ? "text-[#1A1C1E]" : "text-[#BCBCBC]"
                  }`}
                >
                  {displayedBottomLine || bottomLinePlaceholder}
                </p>
              </div>
            )}
          </div>

          {/* Bottom Insights Carousel for Executive Summary */}
          {renderInsightsCarousel(selectedMetric, "Portfolio-Wide")}
        </div>
        );
      })()}

      {/* ================================================================= */}
      {/* TAB 2: PORTFOLIO OVERVIEW (Summary / Property / Equity / Cash)    */}
      {/* ================================================================= */}
      {activeTab === "portfolio-overview" && (() => {
        const prevFyYear = Number(reviewYear || 2026) - 1;
        const vsFyLabel = `12.4% vs FY${prevFyYear}`;

        const contribProps = (
          portfolioStats.invProps.length > 0
            ? portfolioStats.invProps
            : portfolioStats.validProps
        )
          .map((p) => {
            const retNum =
              parseFloat(String(p.totalReturn || "0").replace(/[^0-9.-]/g, "")) ||
              p.yieldPct ||
              0;
            return { ...p, _retNum: retNum };
          })
          .sort((a, b) => b._retNum - a._retNum);

        const netYieldPct =
          portfolioStats.invVal > 0
            ? portfolioStats.portfolioNetYield
            : 4.2;
        const cagrPct =
          portfolioStats.validProps.length > 0 &&
          portfolioStats.validProps.some((p) => (p.rawGrowthPct || 0) > 0)
            ? portfolioStats.validProps.reduce(
                (s, p) => s + (p.rawGrowthPct || 0),
                0
              ) / portfolioStats.validProps.length
            : 7.1;
        const totalPropRetPct =
          portfolioStats.invVal > 0 ? netYieldPct + cagrPct : 10.8;

        const leverageRatio =
          portfolioStats.invEquity > 0 && portfolioStats.invVal > 0
            ? portfolioStats.invVal / portfolioStats.invEquity
            : 1.5;
        const capGrowthRoePct =
          portfolioStats.invEquity > 0
            ? Math.min(35, cagrPct * Math.min(2.2, leverageRatio * 0.65))
            : 7.1;
        const cashRoePct =
          portfolioStats.invEquity > 0
            ? Math.max(
                -20,
                Math.min(
                  25,
                  (portfolioStats.preTaxCashFlow / portfolioStats.invEquity) *
                    100 || netYieldPct
                )
              )
            : 4.2;
        const totalRoePct =
          portfolioStats.invEquity > 0
            ? capGrowthRoePct + cashRoePct
            : 11.3;

        const monthlyPreTax =
          portfolioStats.invVal > 0
            ? Math.round(portfolioStats.preTaxCashFlow / 12)
            : -420;
        const cashCoverMonths =
          portfolioStats.invVal > 0 && portfolioStats.totalDebtService > 0
            ? Math.max(
                1.0,
                Math.min(
                  36,
                  ((portfolioStats.superBal * 0.15 + 40000) /
                    Math.max(1, portfolioStats.totalDebtService / 12))
                )
              )
            : 8.2;
        const investmentCapacityVal =
          portfolioStats.invVal > 0
            ? Math.round(portfolioStats.preTaxCashFlow / 12)
            : -320;

        const renderPortfolioSummaryCard = (
          label: string,
          value: string,
          sub: string,
          iconSrc: string,
          metricKey: string
        ) => {
          const isSelected =
            selectedMetric === metricKey ||
            (metricKey.includes("LVR") && selectedMetric.includes("LVR"));
          return (
            <div
              key={label}
              onClick={() => handleSelectMetric(metricKey)}
              className={`rounded-[11px] px-[20px] py-[15px] min-h-[96px] flex items-center gap-[14px] w-full cursor-pointer transition-all duration-150 border-[0.8px] ${
                isSelected
                  ? "bg-gradient-to-b from-[#DEECFA] to-[#CDE3F9] border-[#A8C9F2]"
                  : "bg-[#EFF3F8] border-transparent hover:border-[#D5DFEC]"
              }`}
            >
              <div
                className={`border-[#DCE4E8] border-[0.5px] border-solid shadow-[0px_4px_4px_rgba(0,0,0,0.05)] flex items-center justify-center rounded-full shrink-0 w-[50px] h-[50px] transition-colors duration-150 ${
                  isSelected ? "bg-[#0E2841]" : "bg-white"
                }`}
              >
                <img
                  src={iconSrc}
                  alt={label}
                  width={24}
                  height={24}
                  className={`w-[24px] h-[24px] shrink-0 object-contain transition-all duration-150 ${
                    isSelected ? "brightness-0 invert" : ""
                  }`}
                />
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <p className="font-['Poppins',sans-serif] font-medium text-[#1A1C1E] text-[16px] leading-none tracking-normal truncate">
                  {label}
                </p>
                <p className="font-['Poppins',sans-serif] font-bold text-[#0E2841] text-[18px] leading-none tracking-normal mt-[8px]">
                  {value}
                </p>
                <div
                  className={`w-full max-w-[170px] h-[1px] my-[8px] ${
                    isSelected ? "bg-[#A8C9F2]" : "bg-[#DCE3EC]"
                  }`}
                />
                <p className="font-['Poppins',sans-serif] font-normal text-[#1A1C1E] text-[14px] leading-none tracking-normal truncate">
                  {sub}
                </p>
              </div>
            </div>
          );
        };

        const renderPropertyContributionCard = () => (
          <div className="bg-white rounded-[12px] p-[16px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] h-[220px] flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-[8px]">
                <img
                  src="/images/review/property-contribution-icon.svg"
                  alt=""
                  width={34}
                  height={34}
                  className="w-[34px] h-[34px] -ml-1 -my-1 shrink-0"
                />
                <h3 className="text-[14px] font-semibold text-[#334155] leading-[1.4] tracking-[-0.02em]">
                  Property Contribution - Gross Yield
                </h3>
              </div>
              <span className="text-[14px] font-semibold text-[#0E2841] leading-[1.4] tracking-[-0.02em]">
                Highest first
              </span>
            </div>

            <div className="space-y-0.5 flex-1 overflow-y-auto">
              <div className="grid grid-cols-12 items-center text-[14px] font-semibold text-[#1A1C1E] leading-[1.4] tracking-[-0.02em] pb-1.5 px-1">
                <div className="col-span-2">#</div>
                <div className="col-span-7">Property</div>
                <div className="col-span-3 text-right">Return</div>
              </div>

              {contribProps.map((item, idx) => (
                <div
                  key={item.id}
                  className="grid grid-cols-12 items-center py-2 px-1 text-[14px] leading-[1.4] tracking-[-0.02em] hover:bg-[#FAFBFD] rounded-[6px] transition-colors"
                >
                  <div className="col-span-2 text-[#64748B] font-medium">
                    {idx + 1}
                  </div>
                  <div
                    className="col-span-7 text-[#0E2841] font-semibold truncate pr-3"
                    title={item.address}
                  >
                    {item.address}
                  </div>
                  <div className="col-span-3 text-right font-medium text-[#07315B]">
                    {`${item._retNum.toFixed(1)}%`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

        return (
        <div className="space-y-3">
          {/* Secondary Sub-tabs & + Add Insight button */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="sub-tab-bar">
              {(["Summary", "Property", "Equity", "Cash"] as const).map(
                (sub) => {
                  const isActive = portfolioSubTab === sub;
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setPortfolioSubTab(sub)}
                      className={isActive ? "sub-tab-item-active" : "sub-tab-item"}
                    >
                      {sub}
                    </button>
                  );
                }
              )}
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={() => openAddInsightModal()}
                className="bg-[#0e2841] hover:bg-[#163859] text-white h-[36px] w-[160px] rounded-[8px] text-[13px] font-medium flex items-center justify-center transition-colors cursor-pointer"
              >
                + Add Insight
              </button>
            )}
          </div>

          {/* Top Card: Portfolio Summary (Balance Sheet) */}
          <div className="bg-white rounded-[12px] p-[14px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)]">
            <h2 className="font-['Poppins',sans-serif] text-[16px] leading-[1.4] font-medium text-[#0E2841] tracking-[-0.02em] mb-2.5">
              Portfolio Summary (Balance Sheet)
            </h2>

            {portfolioSubTab === "Summary" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[16px]">
                {renderPortfolioSummaryCard(
                  "Property Value",
                  fmtMoney(portfolioStats.invVal),
                  vsFyLabel,
                  "/images/review/90cea.svg",
                  "Property Value"
                )}
                {renderPortfolioSummaryCard(
                  "Total Loans",
                  fmtMoney(portfolioStats.invLoans),
                  vsFyLabel,
                  "/images/review/89393.svg",
                  "Total Loans"
                )}
                {renderPortfolioSummaryCard(
                  "Total Equity",
                  fmtMoney(portfolioStats.invEquity),
                  vsFyLabel,
                  "/images/review/38829.svg",
                  "Total Equity"
                )}
                {renderPortfolioSummaryCard(
                  "LVR",
                  `${portfolioStats.invLvr.toFixed(2)}%`,
                  vsFyLabel,
                  "/images/review/30184.svg",
                  "LVR (Loan-to-Value Ratio)"
                )}
              </div>
            )}

            {portfolioSubTab === "Property" && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-[16px]">
                {renderPortfolioSummaryCard(
                  "Total Property Return",
                  `${totalPropRetPct.toFixed(1)}%`,
                  vsFyLabel,
                  "/images/review/90cea.svg",
                  "Total Property Return"
                )}
                {renderPortfolioSummaryCard(
                  "CAGR",
                  `${cagrPct.toFixed(1)}%`,
                  vsFyLabel,
                  "/images/review/89393.svg",
                  "Property Capital Growth (CAGR)"
                )}
                {renderPortfolioSummaryCard(
                  "Net Yield",
                  `${netYieldPct.toFixed(1)}%`,
                  vsFyLabel,
                  "/images/review/38829.svg",
                  "Net Rental Yield"
                )}
              </div>
            )}

            {portfolioSubTab === "Equity" && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-[16px]">
                {renderPortfolioSummaryCard(
                  "Total Roe",
                  `${totalRoePct.toFixed(1)}%`,
                  vsFyLabel,
                  "/images/review/90cea.svg",
                  "Total Roe"
                )}
                {renderPortfolioSummaryCard(
                  "Capital Growth RoE",
                  `${capGrowthRoePct.toFixed(1)}%`,
                  vsFyLabel,
                  "/images/review/89393.svg",
                  "Property Capital Growth (CAGR)"
                )}
                {renderPortfolioSummaryCard(
                  "Cash Roe",
                  `${cashRoePct.toFixed(1)}%`,
                  vsFyLabel,
                  "/images/review/38829.svg",
                  "Leveraged Cash ROE"
                )}
              </div>
            )}

            {portfolioSubTab === "Cash" && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-[16px]">
                {renderPortfolioSummaryCard(
                  "Before tax cash flow (p.m)",
                  `${monthlyPreTax < 0 ? "-" : ""}${fmtMoney(Math.abs(monthlyPreTax))}`,
                  vsFyLabel,
                  "/images/review/90cea.svg",
                  "Before tax cash flow"
                )}
                {renderPortfolioSummaryCard(
                  "Cash Cover",
                  `${cashCoverMonths.toFixed(1)} months`,
                  vsFyLabel,
                  "/images/review/89393.svg",
                  "Cash Cover"
                )}
                {renderPortfolioSummaryCard(
                  "Investment Capacity",
                  `${investmentCapacityVal}`,
                  vsFyLabel,
                  "/images/review/38829.svg",
                  "Investment Capacity"
                )}
              </div>
            )}
          </div>

          {/* Bottom 2-Column Grid: Net Yield History & Trend + Property Contribution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-[16px] items-stretch">
            {renderNetYieldChart("Net Yield History & Trend", true)}
            {renderPropertyContributionCard()}
          </div>

          {/* Bottom Insights & Recommendations Carousel */}
          {renderInsightsCarousel(selectedMetric, "Portfolio-Wide")}
        </div>
        );
      })()}

      {/* ================================================================= */}
      {/* TAB 3: PROPERTY ANALYSIS (Figma 1044:9276 + Cash & Capital Mgmt)  */}
      {/* ================================================================= */}
      {activeTab === "property-analysis" && (
        <div className="space-y-2.5">
          {/* MAIN PROPERTY ANALYSIS OVERVIEW (Figma 1044:9276 — exact match to 186/media_0.png) */}
          {propertySubView === "overview" && (
            <>
              {/* Property Overview Card (1044:9657) */}
              <div className="bg-white rounded-[12px] border border-[#F1F4F9] shadow-[0px_4px_24px_rgba(14,40,65,0.06)] px-[22px] py-[16px]">
                <p className="font-['Poppins',sans-serif] font-bold text-[#0E2841] text-[18px] leading-[1.35] tracking-[-0.02em] capitalize mb-2">
                  Property Overview
                </p>

                <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-3">
                  {/* Left: 68x68 Thumbnail + Address + 2-row Feature Specs */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-[14px]">
                    <div className="relative rounded-[3px] shrink-0 w-[68px] h-[68px] overflow-hidden bg-[#f4f5f7]">
                      <img
                        src={currentProperty.image}
                        alt={currentProperty.address}
                        className="w-[68px] h-[68px] object-cover"
                      />
                    </div>

                    <div className="flex flex-col gap-[4px]">
                      {/* Address + Light Blue Pill + Dropdown Button */}
                      <div className="flex flex-wrap items-center gap-[8px] relative">
                        <p className="font-['Poppins',sans-serif] font-bold text-[#0E2841] text-[18px] leading-[1.35] tracking-[-0.02em] capitalize">
                          {currentProperty.address}
                        </p>

                        <div className="bg-[rgba(56,125,215,0.06)] border border-[#1255ad] border-solid flex h-[24px] items-center justify-center px-[11px] rounded-[68px]">
                          <span className="font-['Poppins',sans-serif] font-semibold text-[#1255ad] text-[11px] whitespace-nowrap">
                            {currentProperty.badge}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setIsPropertyDropdownOpen(!isPropertyDropdownOpen)
                          }
                          className="bg-white border border-[#07315B] flex h-[27px] w-[29px] items-center justify-center rounded-[6px] shadow-[0px_1px_2px_rgba(10,13,20,0.03)] cursor-pointer hover:bg-[#F5F8FC] transition-colors shrink-0"
                          title="Switch Property"
                        >
                          <img
                            src="/images/review/5d15e.svg"
                            alt=""
                            width={16}
                            height={9}
                            className={`w-[16px] h-[9px] object-contain transition-transform ${
                              isPropertyDropdownOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {isPropertyDropdownOpen && (
                          <div className="absolute top-full left-0 mt-1.5 w-[320px] bg-white rounded-[10px] shadow-lg border border-[#E5E7EB] py-1.5 z-30">
                            {propertiesList.map((prop, idx) => (
                              <button
                                key={prop.id}
                                type="button"
                                onClick={() => {
                                  setSelectedPropertyIndex(idx);
                                  setIsPropertyDropdownOpen(false);
                                }}
                                className={`w-full text-left px-4 py-2.5 text-[13px] flex items-center justify-between hover:bg-[#f6f9fb] transition-colors cursor-pointer ${
                                  idx === selectedPropertyIndex
                                    ? "font-semibold text-[#0e2841] bg-[#f6f9fb]"
                                    : "text-[#1a1c1e]"
                                }`}
                              >
                                <span className="truncate">{prop.address}</span>
                                <span className="text-[11px] text-[#1255ad] ml-2 shrink-0">
                                  {prop.badge}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Investment Property | House */}
                      <p className="font-['Poppins',sans-serif] font-semibold text-[#1a1c1e] text-[12px] tracking-[-0.24px] capitalize">
                        {currentProperty.subtitle}
                      </p>

                      {/* 4 Feature Columns (Icon+Number above Label, matching Figma 1044:9680) */}
                      <div className="flex flex-wrap items-center gap-x-[22px] gap-y-1 pt-0">
                        <div className="flex flex-col gap-[2px]">
                          <div className="flex items-center gap-[6px]">
                            <img
                              src="/images/household/bedrooms-icon.svg"
                              alt=""
                              width={17}
                              height={17}
                              className="shrink-0"
                            />
                            <span className="font-['Poppins',sans-serif] font-semibold text-[#1A1C1E] text-[14px] leading-[16.4px] tracking-normal">
                              {currentProperty.beds}
                            </span>
                          </div>
                          <span className="font-['Gantari',var(--font-gantari),sans-serif] font-medium text-[#1A1C1E] text-[11.48px] leading-[16.4px] tracking-normal">
                            Bedrooms
                          </span>
                        </div>
                        <div className="flex flex-col gap-[2px]">
                          <div className="flex items-center gap-[6px]">
                            <img
                              src="/images/household/bathrooms-icon.svg"
                              alt=""
                              width={17}
                              height={17}
                              className="shrink-0"
                            />
                            <span className="font-['Poppins',sans-serif] font-semibold text-[#1A1C1E] text-[14px] leading-[16.4px] tracking-normal">
                              {currentProperty.baths}
                            </span>
                          </div>
                          <span className="font-['Gantari',var(--font-gantari),sans-serif] font-medium text-[#1A1C1E] text-[11.48px] leading-[16.4px] tracking-normal">
                            Bathrooms
                          </span>
                        </div>
                        <div className="flex flex-col gap-[2px]">
                          <div className="flex items-center gap-[6px]">
                            <span className="w-[17px] h-[17px] inline-flex items-center justify-center shrink-0">
                              <img
                                src="/images/household/total-area-icon.svg"
                                alt=""
                                width={15}
                                height={15}
                                className="shrink-0"
                              />
                            </span>
                            <span className="font-['Poppins',sans-serif] font-semibold text-[#1A1C1E] text-[14px] leading-[16.4px] tracking-normal">
                              {currentProperty.area}
                            </span>
                          </div>
                          <span className="font-['Gantari',var(--font-gantari),sans-serif] font-medium text-[#1A1C1E] text-[11.48px] leading-[16.4px] tracking-normal">
                            Total area
                          </span>
                        </div>
                        <div className="flex flex-col gap-[2px]">
                          <div className="flex items-center gap-[6px]">
                            <span className="w-[17px] h-[17px] inline-flex items-center justify-center shrink-0">
                              <img
                                src="/images/household/garages-icon.svg"
                                alt=""
                                width={16}
                                height={16}
                                className="shrink-0"
                              />
                            </span>
                            <span className="font-['Poppins',sans-serif] font-semibold text-[#1A1C1E] text-[14px] leading-[16.4px] tracking-normal">
                              {currentProperty.garages}
                            </span>
                          </div>
                          <span className="font-['Gantari',var(--font-gantari),sans-serif] font-medium text-[#1A1C1E] text-[11.48px] leading-[16.4px] tracking-normal">
                            Garages
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Purchase Details & Ownership (1044:9710) */}
                  <div className="flex items-center justify-end gap-[22px] sm:gap-[28px] text-right shrink-0">
                    <div className="font-['Gantari',var(--font-gantari),sans-serif] font-medium leading-[20px] text-[#1A1C1E] text-[14px] tracking-normal whitespace-nowrap">
                      <p>Purchase Details:</p>
                      <p>Price: {currentProperty.purchasePrice}</p>
                      <p>Purchase Date: {currentProperty.purchaseDate}</p>
                    </div>

                    <div className="h-[48px] w-[1px] bg-[#E2E8F0] shrink-0" />

                    <div className="font-['Gantari',var(--font-gantari),sans-serif] font-medium leading-[20px] text-[#1A1C1E] text-[14px] tracking-normal whitespace-nowrap">
                      <p>Ownership:</p>
                      {currentProperty.owners.map((line) => (
                        <p key={line}>{line}</p>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Portfolio Summary (Balance Sheet) — 6 Full-Size Cards in 3x2 Grid (1044:9376) */}
              {(() => {
                const propRetNum =
                  parseFloat(
                    String(currentProperty.totalReturn || "0").replace(
                      /[^0-9.-]/g,
                      ""
                    )
                  ) || 0;
                const propRoeStr =
                  propRetNum > 0 &&
                  currentProperty.rawEquity > 0 &&
                  currentProperty.rawValue > 0
                    ? `${Math.min(
                        35,
                        Math.max(
                          propRetNum,
                          (propRetNum * currentProperty.rawValue) /
                            currentProperty.rawEquity
                        )
                      ).toFixed(1)}%`
                    : "11.3%";

                const renderOverviewSummaryCard = (
                  label: string,
                  value: string,
                  sub: string,
                  iconSrc: string
                ) => {
                  const isSelected = selectedMetric === label;
                  return (
                    <div
                      key={label}
                      onClick={() => handleSelectMetric(label)}
                      className={`rounded-[11px] px-[20px] py-[15px] min-h-[96px] flex items-center gap-[14px] w-full cursor-pointer transition-all duration-150 border-[0.8px] ${
                        isSelected
                          ? "bg-gradient-to-b from-[#DEECFA] to-[#CDE3F9] border-[#A8C9F2]"
                          : "bg-[#EFF3F8] border-transparent hover:border-[#D5DFEC]"
                      }`}
                    >
                      <div
                        className={`border-[#DCE4E8] border-[0.5px] border-solid shadow-[0px_4px_4px_rgba(0,0,0,0.05)] flex items-center justify-center rounded-full shrink-0 w-[50px] h-[50px] transition-colors duration-150 ${
                          isSelected ? "bg-[#0E2841]" : "bg-white"
                        }`}
                      >
                        <img
                          src={iconSrc}
                          alt={label}
                          width={24}
                          height={24}
                          className={`w-[24px] h-[24px] shrink-0 object-contain transition-all duration-150 ${
                            isSelected ? "brightness-0 invert" : ""
                          }`}
                        />
                      </div>
                      <div className="flex flex-col min-w-0 flex-1">
                        <p className="font-['Poppins',sans-serif] font-medium text-[#1A1C1E] text-[16px] leading-none tracking-normal truncate">
                          {label}
                        </p>
                        <p className="font-['Poppins',sans-serif] font-bold text-[#0E2841] text-[18px] leading-none tracking-normal mt-[8px]">
                          {value}
                        </p>
                        <div
                          className={`w-full max-w-[170px] h-[1px] my-[8px] ${
                            isSelected ? "bg-[#A8C9F2]" : "bg-[#DCE3EC]"
                          }`}
                        />
                        <p className="font-['Poppins',sans-serif] font-normal text-[#1A1C1E] text-[14px] leading-none tracking-normal truncate">
                          {sub}
                        </p>
                      </div>
                    </div>
                  );
                };

                return (
                  <div className="space-y-3">
                    <p className="font-['Poppins',sans-serif] font-medium text-[#0E2841] text-[16px] leading-[1.4] tracking-[-0.02em]">
                      Portfolio Summary (Balance Sheet)
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[16px]">
                      {renderOverviewSummaryCard(
                        "Property Value",
                        currentProperty.propertyValue,
                        "12.4% vs FY2025",
                        "/images/review/90cea.svg"
                      )}
                      {renderOverviewSummaryCard(
                        "Total Loans",
                        currentProperty.totalLoans,
                        "12.4% vs FY2025",
                        "/images/review/89393.svg"
                      )}
                      {renderOverviewSummaryCard(
                        "Total Equity",
                        currentProperty.totalEquity,
                        "12.4% vs FY2025",
                        "/images/review/38829.svg"
                      )}
                      {renderOverviewSummaryCard(
                        "LVR (Loan-to-Value Ratio)",
                        currentProperty.lvr,
                        "12.4% vs FY2025",
                        "/images/review/30184.svg"
                      )}
                      {renderOverviewSummaryCard(
                        "Total Property Return",
                        currentProperty.totalReturn,
                        "12.4% vs FY2025",
                        "/images/review/61b85.svg"
                      )}
                      {renderOverviewSummaryCard(
                        "Total Return on equity",
                        propRoeStr,
                        "12.4% vs FY2025",
                        "/images/review/30184.svg"
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* 2 Charts — Full Height Figma Layout (1044:9551) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-[16px]">
                {renderNetYieldChart("Net Yield History & Trend", true)}
                {renderBenchmarkBarChart(
                  "Benchmark comparison",
                  true,
                  "/images/review/benchmark-comparison-icon.svg"
                )}
              </div>

              {/* Bottom 3 Solid Navy CTA Buttons (1044:9650) */}
              <div className="flex flex-wrap items-center justify-end gap-[14px] pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPropertySubView("cash-management");
                    setSelectedMetric(
                      cashSubTab === "operational-efficiency"
                        ? "Property Management"
                        : "Gross Yield"
                    );
                  }}
                  className="bg-[#0E2841] hover:bg-[#163859] text-white h-[40px] w-[170px] rounded-[8px] text-[13.5px] font-medium flex items-center justify-center transition-colors cursor-pointer"
                >
                  Cash Management
                </button>
                <button
                  type="button"
                  onClick={() => setPropertySubView("capital-management")}
                  className="bg-[#0E2841] hover:bg-[#163859] text-white h-[40px] w-[170px] rounded-[8px] text-[13.5px] font-medium flex items-center justify-center transition-colors cursor-pointer"
                >
                  Capital Management
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() =>
                      openAddInsightModal(
                        currentProperty?.address,
                        selectedMetric
                      )
                    }
                    className="bg-[#0E2841] hover:bg-[#163859] text-white h-[40px] w-[170px] rounded-[8px] text-[13.5px] font-medium flex items-center justify-center transition-colors cursor-pointer"
                  >
                    + Add Insight
                  </button>
                )}
              </div>

              {/* Bottom Insights & Recommendations Carousel — Metric Reactive & Scrollable */}
              {renderInsightsCarousel(selectedMetric, currentProperty?.address)}
            </>
          )}

          {/* SUB-VIEW 3A: CASH MANAGEMENT (Figma 577:17037 & 768:5817) */}
          {propertySubView === "cash-management" && (() => {
            const renderCashMetricCard = (
              label: string,
              value: string,
              sub: string,
              iconSrc: string,
              iconSize = 22
            ) => {
              const isSelected = selectedMetric === label;
              return (
                <div
                  key={label}
                  onClick={() => setSelectedMetric(label)}
                  className={`rounded-[11px] px-[20px] py-[15px] min-h-[96px] flex items-center gap-[14px] w-full cursor-pointer transition-all duration-150 border-[0.8px] ${
                    isSelected
                      ? "bg-gradient-to-b from-[#DEECFA] to-[#CDE3F9] border-[#A8C9F2]"
                      : "bg-[#F8F9FB] border-transparent hover:border-[#D5DFEC]"
                  }`}
                >
                  <div className="bg-white border-[#DCE4E8] border-[0.5px] border-solid shadow-[0px_4px_4px_rgba(0,0,0,0.05)] flex items-center justify-center rounded-full shrink-0 w-[50px] h-[50px] transition-colors duration-150">
                    <img
                      src={iconSrc}
                      alt={label}
                      width={iconSize}
                      height={iconSize}
                      className="shrink-0 object-contain transition-all duration-150"
                    />
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <p className="font-['Poppins',sans-serif] font-medium text-[#1A1C1E] text-[16px] leading-none tracking-normal truncate">
                      {label}
                    </p>
                    <p className="font-['Poppins',sans-serif] font-bold text-[#0E2841] text-[18px] leading-none tracking-normal mt-[8px]">
                      {value}
                    </p>
                    <div
                      className={`w-full h-[1px] my-[8px] ${
                        isSelected ? "bg-[#A8C9F2]" : "bg-[#DCE3EC]"
                      }`}
                    />
                    <p className="font-['Poppins',sans-serif] font-normal text-[#1A1C1E] text-[14px] leading-none tracking-normal truncate">
                      {sub}
                    </p>
                  </div>
                </div>
              );
            };

            return (
            <div className="space-y-3">
              {renderCompactPropertyBar()}

              {/* Main Card (Figma Frame 48096542: 1166x367, radius 12px, padding 10/12/8/10, gap 20px, shadow 0 11 18 0 rgba(0,0,0,0.04)) */}
              <div className="bg-white rounded-[12px] pt-[10px] pr-[12px] pb-[8px] pl-[10px] min-h-[367px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] flex flex-col gap-[20px]">
                <div className="flex flex-col gap-[12px]">
                  <div className="inline-flex items-center gap-[6px] h-[56px] p-[10px] rounded-[12px] bg-[#F6F8F9] w-fit max-w-full overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setCashSubTab("cash-performance");
                        setSelectedMetric("Gross Yield");
                      }}
                      className={`inline-flex items-center justify-center gap-[10px] w-[213px] h-[36px] py-[8px] px-[20px] rounded-[12px] font-['Poppins',sans-serif] text-[14px] leading-[1.4] tracking-[-0.02em] text-center whitespace-nowrap cursor-pointer transition-colors ${
                        cashSubTab === "cash-performance"
                          ? "bg-white text-[#07315B] font-semibold"
                          : "bg-transparent text-[#6B6B6B] font-medium hover:text-[#07315B]"
                      }`}
                    >
                      Cash Performance
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCashSubTab("operational-efficiency");
                        setSelectedMetric("Property Management");
                      }}
                      className={`inline-flex items-center justify-center gap-[10px] w-[213px] h-[36px] py-[8px] px-[20px] rounded-[12px] font-['Poppins',sans-serif] text-[14px] leading-[1.4] tracking-[-0.02em] text-center whitespace-nowrap cursor-pointer transition-colors ${
                        cashSubTab === "operational-efficiency"
                          ? "bg-white text-[#07315B] font-semibold"
                          : "bg-transparent text-[#6B6B6B] font-medium hover:text-[#07315B]"
                      }`}
                    >
                      Operational Efficiency
                    </button>
                  </div>
                  <p className="font-['Poppins',sans-serif] text-[12px] font-semibold text-[#1A1C1E] tracking-normal leading-[1.3] [text-box-trim:trim-both] [text-box-edge:cap_alphabetic] capitalize">
                    Select A Category To View Its Dedicated Performance Indicators
                  </p>
                </div>

                {cashSubTab === "cash-performance" ? (
                  <div>
                    <h3 className="font-['Poppins',sans-serif] text-[16px] font-medium text-[#A0A0A0] leading-[1.4] tracking-[-0.02em] mb-[12px]">
                      1. Cash Performance Metrics
                    </h3>
                    {/* Row 1: 4 Cards (1044:7633) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[10px]">
                      {renderCashMetricCard(
                        "Gross Yield",
                        "4.61%",
                        "12.4% vs FY2025",
                        "/images/cash-management/gross-yield.svg",
                        22
                      )}
                      {renderCashMetricCard(
                        "Yield",
                        "3.1%",
                        "12.4% vs FY2025",
                        "/images/cash-management/yield.svg",
                        22
                      )}
                      {renderCashMetricCard(
                        "Weekly Rent",
                        "$780/wk",
                        "12.4% vs FY2025",
                        "/images/cash-management/weekly-rent.svg",
                        22
                      )}
                      {renderCashMetricCard(
                        "Vacancy Rate",
                        "1.8%",
                        "Metro rental vacancy",
                        "/images/cash-management/vacancy-rate.svg",
                        22
                      )}
                    </div>
                    {/* Row 2: 3 Cards (1044:7754) */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-[10px] mt-[10px]">
                      {renderCashMetricCard(
                        "Before tax cash flow",
                        "-$4143",
                        "12.4% vs FY2025",
                        "/images/cash-management/cash-flow.svg",
                        20
                      )}
                      {renderCashMetricCard(
                        "After tax cash flow",
                        "-$638",
                        "12.4% vs FY2025",
                        "/images/cash-management/cash-flow.svg",
                        20
                      )}
                      {renderCashMetricCard(
                        "cash cover buffer",
                        "150wks",
                        "12.4% vs FY2025",
                        "/images/cash-management/cash-cover-buffer.svg",
                        22
                      )}
                    </div>
                  </div>
                ) : (
                  <div>
                    <h3 className="font-['Poppins',sans-serif] text-[16px] font-medium text-[#A0A0A0] leading-[1.4] tracking-[-0.02em] mb-[12px]">
                      2. Operational Expense Efficiency
                    </h3>
                    {/* Row 1: 3 Cards (1044:8333) */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-[12px]">
                      {renderCashMetricCard(
                        "Property Management",
                        "$3,245",
                        "12.4% vs FY2025",
                        "/images/cash-management/property-management.svg",
                        22
                      )}
                      {renderCashMetricCard(
                        "Utilities (Water)",
                        "$1,320",
                        "12.4% vs FY2025",
                        "/images/cash-management/utilities-water.svg",
                        20
                      )}
                      {renderCashMetricCard(
                        "Govt Charges",
                        "$2,450",
                        "12.4% vs FY2025",
                        "/images/cash-management/govt-charges.svg",
                        22
                      )}
                    </div>
                    {/* Row 2: 3 Cards (1044:8432) */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-[12px] mt-[10px]">
                      {renderCashMetricCard(
                        "Repairs & Maint",
                        "$1,650",
                        "12.4% vs FY2025",
                        "/images/cash-management/repairs-maint.svg",
                        22
                      )}
                      {renderCashMetricCard(
                        "Insurance",
                        "$1,850",
                        "12.4% vs FY2025",
                        "/images/cash-management/insurance.svg",
                        22
                      )}
                      {renderCashMetricCard(
                        "Other / Strata",
                        "$4,200",
                        "12.4% vs FY2025",
                        "/images/cash-management/other-strata.svg",
                        22
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 2 Charts (768:5704 — 568fr / 581fr, height 290px) */}
              <div className="grid grid-cols-1 lg:grid-cols-[568fr_581fr] gap-[17px]">
                {renderNetYieldChart("Debt Amortization & Equity Build-Up", true, "cash")}
                {renderBenchmarkBarChart(
                  "Operational Benchmarks",
                  true,
                  "/images/cash-management/operational-benchmarks.svg",
                  "cash"
                )}
              </div>

              {/* Bottom Bar: Back on Left, + Add Insight on Right (768:5803) */}
              <div className="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  onClick={() => setPropertySubView("overview")}
                  className="bg-[#0e2841] hover:bg-[#163859] text-white h-[36px] w-[82px] rounded-[8px] text-[13px] font-medium flex items-center justify-center transition-colors cursor-pointer"
                >
                  Back
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() =>
                      openAddInsightModal(
                        currentProperty?.address,
                        selectedMetric
                      )
                    }
                    className="bg-[#0e2841] hover:bg-[#163859] text-white h-[36px] w-[165px] rounded-[8px] text-[13px] font-medium flex items-center justify-center transition-colors cursor-pointer"
                  >
                    + Add Insight
                  </button>
                )}
              </div>

              {/* Bottom Insights Carousel for Cash Management */}
              {renderInsightsCarousel(selectedMetric, currentProperty?.address)}
            </div>
            );
          })()}

          {/* SUB-VIEW 3B: CAPITAL MANAGEMENT (Figma 579:17880 & 768:3752) */}
          {propertySubView === "capital-management" && (() => {
            const renderCapitalMetricCard = (
              label: string,
              value: string,
              sub: string | null,
              iconSrc: string,
              iconSize = 22,
              valueColorClass = "text-[#1A1C1E]"
            ) => {
              const isSelected = selectedMetric === label;
              return (
                <div
                  key={label}
                  onClick={() => setSelectedMetric(label)}
                  className={`rounded-[11px] px-[20px] py-[15px] min-h-[96px] flex items-center gap-[14px] w-full cursor-pointer transition-all duration-150 border-[0.8px] ${
                    isSelected
                      ? "bg-gradient-to-b from-[#DEECFA] to-[#CDE3F9] border-[#A8C9F2]"
                      : "bg-[#F8F9FB] border-transparent hover:border-[#D5DFEC]"
                  }`}
                >
                  <div className="bg-white border-[#DCE4E8] border-[0.5px] border-solid shadow-[0px_4px_4px_rgba(0,0,0,0.05)] flex items-center justify-center rounded-full shrink-0 w-[50px] h-[50px] transition-colors duration-150">
                    <img
                      src={iconSrc}
                      alt={label}
                      width={iconSize}
                      height={iconSize}
                      className="shrink-0 object-contain transition-all duration-150"
                    />
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <p className="font-['Poppins',sans-serif] font-medium text-[#1A1C1E] text-[16px] leading-none tracking-normal [text-box-trim:trim-both] [text-box-edge:cap_alphabetic] truncate">
                      {label}
                    </p>
                    <p
                      className={`font-['Poppins',sans-serif] font-extrabold ${valueColorClass} text-[14px] leading-none tracking-normal [text-box-trim:trim-both] [text-box-edge:cap_alphabetic] mt-[10px]`}
                    >
                      {value}
                    </p>
                    {sub ? (
                      <>
                        <div
                          className={`w-full h-[1px] my-[10px] ${
                            isSelected ? "bg-[#07315B]/30" : "bg-[#DCE3EC]/60"
                          }`}
                        />
                        <p className="font-['Poppins',sans-serif] font-normal text-[#1A1C1E] text-[14px] leading-none tracking-normal [text-box-trim:trim-both] [text-box-edge:cap_alphabetic] truncate">
                          {sub}
                        </p>
                      </>
                    ) : null}
                  </div>
                </div>
              );
            };

            return (
            <div className="space-y-3">
              {renderCompactPropertyBar()}

              {/* Main Card (768:3557 / 768:4107) */}
              <div className="bg-white rounded-[12px] pt-[10px] pr-[12px] pb-[8px] pl-[10px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)] flex flex-col gap-[20px]">
                <div className="flex flex-col gap-[12px]">
                  <div className="inline-flex items-center gap-[6px] h-[56px] p-[10px] rounded-[12px] bg-[#F6F8F9] w-fit max-w-full overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => setCapitalSubTab("asset-performance")}
                      className={`inline-flex items-center justify-center gap-[10px] w-[213px] h-[36px] py-[8px] px-[20px] rounded-[12px] font-['Poppins',sans-serif] text-[14px] leading-[1.4] tracking-[-0.02em] text-center whitespace-nowrap cursor-pointer transition-colors ${
                        capitalSubTab === "asset-performance"
                          ? "bg-white text-[#07315B] font-semibold"
                          : "bg-transparent text-[#6B6B6B] font-medium hover:text-[#07315B]"
                      }`}
                    >
                      Asset Performance
                    </button>
                    <button
                      type="button"
                      onClick={() => setCapitalSubTab("debt-management")}
                      className={`inline-flex items-center justify-center gap-[10px] w-[213px] h-[36px] py-[8px] px-[20px] rounded-[12px] font-['Poppins',sans-serif] text-[14px] leading-[1.4] tracking-[-0.02em] text-center whitespace-nowrap cursor-pointer transition-colors ${
                        capitalSubTab === "debt-management"
                          ? "bg-white text-[#07315B] font-semibold"
                          : "bg-transparent text-[#6B6B6B] font-medium hover:text-[#07315B]"
                      }`}
                    >
                      Debt Management
                    </button>
                  </div>
                  <p className="font-['Poppins',sans-serif] text-[12px] font-semibold text-[#1A1C1E] tracking-normal leading-[1.3] [text-box-trim:trim-both] [text-box-edge:cap_alphabetic] capitalize">
                    Select A Category To View Its Dedicated Performance
                    Indicators (As Per Cash Management Pattern)
                  </p>
                </div>

                {capitalSubTab === "asset-performance" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[12px]">
                    {renderCapitalMetricCard(
                      "CAGR (Growth Rate)",
                      "3.8%",
                      "12.4% vs FY2025",
                      "/images/capital-management/cagr.svg",
                      20
                    )}
                    {renderCapitalMetricCard(
                      "Pre-Tax Cash ROE",
                      "-1.2%",
                      "12.4% vs FY2025",
                      "/images/cash-management/gross-yield.svg",
                      22
                    )}
                    {renderCapitalMetricCard(
                      "After Tax Cash ROE",
                      "-0.2%",
                      "12.4% vs FY2025",
                      "/images/cash-management/gross-yield.svg",
                      22
                    )}
                    {renderCapitalMetricCard(
                      "Total ROE",
                      "7.7%",
                      "12.4% vs FY2025",
                      "/images/review/30184.svg",
                      22
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {/* Loan 1 | Loan 2 | Loan 3 selector (1009:3760) */}
                    <div className="sub-tab-bar">
                      {(["Loan 1", "Loan 2", "Loan 3"] as const).map((loan) => (
                        <button
                          key={loan}
                          type="button"
                          onClick={() => setSelectedLoanTab(loan)}
                          className={
                            selectedLoanTab === loan
                              ? "sub-tab-item-active"
                              : "sub-tab-item"
                          }
                        >
                          {loan}
                        </button>
                      ))}
                    </div>

                    {/* Loan 1 Details + Primary Security italic label (1009:3780 / 1009:3782) */}
                    <div className="flex items-baseline gap-2.5">
                      <h3 className="text-[15px] font-semibold text-[#1a1c1e] capitalize">
                        {selectedLoanTab} Details
                      </h3>
                      <span className="text-[12px] font-semibold italic text-[#07315b] capitalize">
                        Primary Security
                      </span>
                    </div>

                    {/* Row 1: 3 Cards (768:4335) — Clean 2-line cards without divider/subtext */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-[10px]">
                      {renderCapitalMetricCard(
                        "Loan Balance",
                        "$485,000",
                        null,
                        "/images/cash-management/yield.svg",
                        22,
                        "text-[#0e2841]"
                      )}
                      {renderCapitalMetricCard(
                        "Rate Type",
                        "Interest Only",
                        null,
                        "/images/review/61b85.svg",
                        22,
                        "text-[#0e2841]"
                      )}
                      {renderCapitalMetricCard(
                        "IO Expiry",
                        "28 Nov 2027",
                        null,
                        "/images/capital-management/calendar-payment-loan.svg",
                        22,
                        "text-[#0e2841]"
                      )}
                    </div>

                    {/* Row 2: 3 Cards (768:4428) — Only Current Rate shows Market Rate subtext */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-[10px]">
                      {renderCapitalMetricCard(
                        "Current Rate",
                        "6.24%",
                        "Market Rate 6:40%",
                        "/images/review/30184.svg",
                        22,
                        "text-[#0e2841]"
                      )}
                      {renderCapitalMetricCard(
                        "Monthly Repayment",
                        "28 Nov 2027",
                        null,
                        "/images/capital-management/calendar-payment-loan.svg",
                        22,
                        "text-[#0e2841]"
                      )}
                      {renderCapitalMetricCard(
                        "Loan expiry",
                        "$4,200",
                        null,
                        "/images/capital-management/calendar-payment-loan.svg",
                        22,
                        "text-[#0e2841]"
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 2 Charts (579:18295 & 768:4577 — 568fr / 581fr, height 290px) */}
              <div className="grid grid-cols-1 lg:grid-cols-[568fr_581fr] gap-[17px]">
                {renderNetYieldChart("Debt Amortization & Equity Build-Up", true, "cash")}
                {renderBenchmarkBarChart(
                  "Capital Advisory Benchmarks",
                  true,
                  "/images/cash-management/operational-benchmarks.svg",
                  "cash"
                )}
              </div>

              {/* Bottom Bar: Back on Left, + Add Insight on Right (768:4676) */}
              <div className="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  onClick={() => setPropertySubView("overview")}
                  className="bg-[#0e2841] hover:bg-[#163859] text-white h-[36px] w-[82px] rounded-[8px] text-[13px] font-medium flex items-center justify-center transition-colors cursor-pointer"
                >
                  Back
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() =>
                      openAddInsightModal(
                        currentProperty?.address,
                        selectedMetric
                      )
                    }
                    className="bg-[#0e2841] hover:bg-[#163859] text-white h-[36px] w-[165px] rounded-[8px] text-[13px] font-medium flex items-center justify-center transition-colors cursor-pointer"
                  >
                    + Add Insight
                  </button>
                )}
              </div>

              {/* Bottom Insights Carousel for Capital Management */}
              {renderInsightsCarousel(selectedMetric, currentProperty?.address)}
            </div>
            );
          })()}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: INTERACTIVE FUTURE OUTLOOK                                 */}
      {/* ================================================================= */}
      {activeTab === "future-outlook" && (
        <div className="space-y-4 font-['Poppins',sans-serif]">
          {/* Top Subheader: Title on Left, 4 Scenario Controls on Right */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-[42px] h-[42px] rounded-[12px] bg-white shadow-[0_2px_10px_rgba(14,40,65,0.06)] flex items-center justify-center shrink-0">
                <img
                  src="/images/future-outlook/icon-future-outlook.svg"
                  alt="Future Outlook"
                  className="w-[24px] h-[24px] object-contain shrink-0"
                />
              </div>
              <div>
                <h2 className="font-['Poppins',sans-serif] text-[24px] font-semibold text-[#0E2841] leading-[33px] tracking-[-0.64px]">
                  Future Outlook
                </h2>
                <p className="font-['Poppins',sans-serif] text-[13px] font-normal text-[#293F58] leading-none mt-1">
                  Model your household&apos;s financial future with different scenarios.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Card 1: Scenario a - current plan */}
              <button
                type="button"
                onClick={() => setActiveScenario("a")}
                className={`px-[17px] h-[59px] rounded-[8px] text-left transition-all cursor-pointer min-w-[184px] flex flex-col justify-center gap-[8px] ${
                  activeScenario === "a"
                    ? "bg-[#07315B] text-white border border-[#07315B]"
                    : "bg-white border border-[#CCD5DF] text-[#0E2841] hover:border-[#07315B]"
                }`}
              >
                <span
                  className={`block font-['Poppins',sans-serif] text-[12px] font-medium leading-none ${
                    activeScenario === "a" ? "text-white" : "text-[#293F58]"
                  }`}
                >
                  Scenario a – current plan
                </span>
                <span className="block font-['Poppins',sans-serif] text-[17px] font-semibold leading-none tabular-nums">
                  {fmtMoney(dataA.projectIncomeTotal)} p.a.
                </span>
              </button>

              {/* Card 2: Scenario b - what if */}
              <button
                type="button"
                onClick={() => setActiveScenario("b")}
                className={`px-[17px] h-[59px] rounded-[8px] text-left transition-all cursor-pointer min-w-[154px] flex flex-col justify-center gap-[8px] ${
                  activeScenario === "b"
                    ? "bg-[#07315B] text-white border border-[#07315B]"
                    : "bg-white border border-[#CCD5DF] text-[#0E2841] hover:border-[#07315B]"
                }`}
              >
                <span
                  className={`block font-['Poppins',sans-serif] text-[12px] font-medium leading-none ${
                    activeScenario === "b" ? "text-white" : "text-[#293F58]"
                  }`}
                >
                  Scenario b – what if
                </span>
                <span className="block font-['Poppins',sans-serif] text-[17px] font-semibold leading-none tabular-nums">
                  {fmtMoney(dataB.projectIncomeTotal)} p.a.
                </span>
              </button>

              {/* Card 3: What if surplus */}
              <div className="px-[17px] h-[59px] rounded-[8px] bg-[#E0FAF2] border border-[#AFE7D8] text-left min-w-[154px] flex flex-col justify-center gap-[8px]">
                <span className="block font-['Poppins',sans-serif] text-[12px] font-medium text-[#092444] leading-none">
                  What if surplus
                </span>
                <span className="block font-['Poppins',sans-serif] text-[17px] font-semibold text-[#008469] leading-none tabular-nums">
                  {surplus > 0 ? "+" : ""}
                  {fmtMoney(surplus)} p.a.
                </span>
              </div>

              {/* Button 4: Copy Plan to What If */}
              <button
                type="button"
                onClick={handleCopyPlanToWhatIf}
                className="min-w-[139px] h-[43px] px-3 bg-white border border-[#163957] rounded-[8px] flex items-center justify-center gap-2 font-['Poppins',sans-serif] text-[10px] font-semibold text-[#092444] leading-none hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                title="Copy current Scenario A levers into Scenario B"
              >
                <img
                  src="/images/future-outlook/icon-copy.svg"
                  alt=""
                  className="w-[12px] h-[15px] object-contain shrink-0"
                />
                <span>{copiedToWhatIf ? "Copied!" : "Copy Plan to What If"}</span>
              </button>
            </div>
          </div>

          {/* Main 2-Column Grid: LEFT = Dark Navy Chart Card, RIGHT = 3 Asset Assumption Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-[600fr_547fr] gap-[18px] items-stretch">
            {/* LEFT COLUMN: Dark Navy Chart Card */}
            <div className="bg-[#0E2841] rounded-[12px] p-[22px] text-white flex flex-col justify-between shadow-[0_5.14px_15.43px_rgba(13,31,51,0.08)] h-full">
              <div className="flex-1 flex flex-col justify-between">
                <div>
                  {/* 1–3. Hero Projected Income Block (hover or click for itemized breakdown) */}
                  <div
                    className="relative group/fohero cursor-pointer"
                    onClick={() =>
                      setPinnedFoBreakdown(
                        pinnedFoBreakdown === "hero" ? null : "hero"
                      )
                    }
                    title={`After-Tax Income (FY${targetYear}): ${fmtMoney(futureOutlookData.projectIncomeTotal)}/yr (${fmtMoney(Math.round(futureOutlookData.projectIncomeTotal / 12))}/mo) | Investment (${futureOutlookData.invNetReturnPct}% after-tax): ${fmtMoney(futureOutlookData.invOnlyAfterTaxIncome)}/yr (${fmtMoney(futureOutlookData.invOnlyAfterTaxMonthly)}/mo)${futureOutlookData.downsizeToInvestedCapital > 0 ? ` | Downsizer Personal: ${fmtMoney(futureOutlookData.downsizePersonalPreTaxIncome)}/yr pre-tax (${futureOutlookData.invReturnPct}%) · ${fmtMoney(futureOutlookData.downsizePersonalAfterTaxIncome)}/yr after-tax (${futureOutlookData.invNetReturnPct}%)` : ""} | Super (${futureOutlookData.invReturnPct}% tax-free): ${fmtMoney(futureOutlookData.projectedSuperPensionIncome)}/yr (${fmtMoney(futureOutlookData.projectedSuperPensionMonthly)}/mo) | Total Net Assets: ${fmtMoney(futureOutlookData.totalAssetsAtRetirement)}`}
                  >
                    {/* 1. Header Title */}
                    <div className="font-['Poppins',sans-serif] text-[13.72px] font-medium text-white leading-none tracking-normal">
                      Projected Income – Scenario {activeScenario.toUpperCase()} ({activeScenario === "a" ? "Current Plan" : "What If"})
                    </div>

                    {/* 2. Big Amber/Gold Amount */}
                    <div className="font-['Poppins',sans-serif] text-[34px] sm:text-[38px] font-bold text-[#E4A84B] tracking-tight leading-none mt-2.5 mb-2 tabular-nums">
                      {fmtMoney(futureOutlookData.projectIncomeTotal)}
                    </div>

                    {/* 3. Subtitle */}
                    <p className="font-['Poppins',sans-serif] text-[11.5px] text-[#B8C7D6] font-normal leading-snug">
                      per year after tax in FY{targetYear} · From total assets of{" "}
                      {fmtMillions(futureOutlookData.totalAssetsAtRetirement)} (in today&apos;s dollars)
                    </p>

                    {/* Floating Hero Breakdown Popover */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`absolute top-full left-0 mt-1.5 w-[310px] sm:w-[344px] bg-[#081C30] text-white rounded-[10px] p-3 shadow-[0_12px_30px_rgba(0,0,0,0.45)] border border-[#2C4E70] z-50 text-[10.5px] leading-[1.45] transition-opacity duration-150 cursor-default ${
                        pinnedFoBreakdown === "hero"
                          ? "opacity-100 visible pointer-events-auto"
                          : "opacity-0 invisible pointer-events-none group-hover/fohero:opacity-100 group-hover/fohero:visible group-hover/fohero:pointer-events-auto"
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-[#1E3B56] pb-1.5 mb-1.5">
                        <span className="font-bold text-[#E4A84B] uppercase tracking-wide text-[10px]">
                          FY{targetYear} Retirement Income Breakdown
                        </span>
                        {pinnedFoBreakdown === "hero" && (
                          <button
                            type="button"
                            onClick={() => setPinnedFoBreakdown(null)}
                            className="text-[#94A3B8] hover:text-white text-[12px] leading-none px-1 cursor-pointer"
                            aria-label="Close breakdown"
                          >
                            ×
                          </button>
                        )}
                      </div>
                      <div className="space-y-1 tabular-nums">
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">
                            Investment ({futureOutlookData.invNetReturnPct}% after-tax):
                          </span>
                          <span className="font-semibold text-white">
                            {fmtMoney(futureOutlookData.invOnlyAfterTaxIncome)}/yr ({fmtMoney(futureOutlookData.invOnlyAfterTaxMonthly)}/mo)
                          </span>
                        </div>
                        {futureOutlookData.downsizeToInvestedCapital > 0 && (
                          <>
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">
                                Downsizer Personal ({futureOutlookData.invReturnPct}% pre-tax):
                              </span>
                              <span className="font-semibold text-white">
                                {fmtMoney(futureOutlookData.downsizePersonalPreTaxIncome)}/yr pre-tax
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">
                                Downsizer Personal ({futureOutlookData.invNetReturnPct}% after-tax):
                              </span>
                              <span className="font-semibold text-white">
                                {fmtMoney(futureOutlookData.downsizePersonalAfterTaxIncome)}/yr after-tax
                              </span>
                            </div>
                          </>
                        )}
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">
                            Super ({futureOutlookData.invReturnPct}% tax-free):
                          </span>
                          <span className="font-semibold text-white">
                            {fmtMoney(futureOutlookData.projectedSuperPensionIncome)}/yr ({fmtMoney(futureOutlookData.projectedSuperPensionMonthly)}/mo)
                          </span>
                        </div>
                        <div className="border-t border-[#1E3B56] pt-1 mt-1 flex justify-between gap-2">
                          <span className="text-[#B8C7D6] font-medium">
                            Total After-Tax Income:
                          </span>
                          <span className="font-bold text-[#E4A84B]">
                            {fmtMoney(futureOutlookData.projectIncomeTotal)}/yr ({fmtMoney(Math.round(futureOutlookData.projectIncomeTotal / 12))}/mo)
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">
                            Total Net Assets (FY{targetYear}):
                          </span>
                          <span className="font-semibold text-[#38D9A9]">
                            {fmtMoney(futureOutlookData.totalAssetsAtRetirement)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 4. Horizontal Divider Line 1 */}
                  <div className="w-full h-px bg-[#1E3B56] my-2" />

                  {/* 5. Income Goal & Percentage Row */}
                  <div className="flex items-end gap-10 sm:gap-16">
                    <div>
                      <span className="block text-[11px] text-[#B8C7D6] font-normal mb-0.5">
                        Income goal
                      </span>
                      <span className="block text-[14.5px] font-bold text-white tracking-tight tabular-nums">
                        {fmtMoney(activeLevers.incomeGoal)} p.a.
                      </span>
                    </div>
                    <div>
                      <span className="text-[14.5px] font-bold text-[#38D9A9] tracking-tight tabular-nums">
                        {Math.round((futureOutlookData.projectIncomeTotal / activeLevers.incomeGoal) * 100)}% of {fmtMoney(activeLevers.incomeGoal)}
                      </span>
                    </div>
                  </div>

                  {/* 6. Horizontal Divider Line 2 */}
                  <div className="w-full h-px bg-[#1E3B56] my-2" />

                  {/* 7. Legend Row */}
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 font-['Poppins',sans-serif] text-[9.83px] font-normal leading-none tracking-normal text-white mt-2.5 mb-2 select-none">
                    <div className="flex items-center gap-[8px]">
                      <span className="w-[14.57px] h-[3.43px] bg-[#29CFAF] rounded-full inline-block shrink-0" />
                      <span>Home equity</span>
                    </div>
                    <div className="flex items-center gap-[8px]">
                      <span className="w-[14.57px] h-[3.43px] bg-[#FFAA25] rounded-full inline-block shrink-0" />
                      <span>Investment net equity</span>
                    </div>
                    <div className="flex items-center gap-[8px]">
                      <span className="w-[14.57px] h-[3.43px] bg-[#C961E7] rounded-full inline-block shrink-0" />
                      <span>Superannuation</span>
                    </div>
                    <div className="flex items-center gap-[8px]">
                      <svg
                        width="15"
                        height="2"
                        viewBox="0 0 15 2"
                        className="shrink-0"
                        aria-hidden="true"
                      >
                        <line
                          x1="0"
                          y1="1"
                          x2="15"
                          y2="1"
                          stroke="#A9B5C3"
                          strokeWidth="1.71"
                          strokeDasharray="6 4"
                        />
                      </svg>
                      <span>Target income (goal)</span>
                    </div>
                  </div>
                </div>

                {/* 8. SVG Chart */}
                <div className="relative w-full flex-1 flex items-center justify-center py-2">
                  {chartHoverYear !== null && (() => {
                    const hSnap = futureOutlookData.computeAtYear(chartHoverYear);
                    const isRetYr = chartHoverYear === activeLevers.forecastHorizon;
                    const homeDisplay = isRetYr
                      ? Math.max(
                          0,
                          futureOutlookData.projectedHomeVal -
                            futureOutlookData.projectedHomeDebt
                        )
                      : hSnap.hEquity;
                    const invDisplay = isRetYr
                      ? futureOutlookData.projectedInvEquity
                      : hSnap.iEquity;
                    const superDisplay = isRetYr
                      ? futureOutlookData.projectedSuperBal
                      : hSnap.sBal;
                    const goalPct = Math.round(
                      (futureOutlookData.projectIncomeTotal / activeLevers.incomeGoal) * 100
                    );
                    return (
                      <div className="pointer-events-none absolute top-2 left-[52px] sm:left-[70px] bg-[#081C30]/95 border border-[#2C4E70] rounded-[8px] px-3 py-2 text-[10.5px] leading-[1.45] text-white shadow-[0_8px_24px_rgba(0,0,0,0.4)] z-30 tabular-nums">
                        <div className="font-bold text-[#E4A84B] mb-1">
                          {chartHoverYear === 0
                            ? `Today (FY2026)`
                            : `+${chartHoverYear} years (FY${2026 + chartHoverYear})`}
                        </div>
                        <div className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5">
                          <span className="text-[#29CFAF]">Home equity:</span>
                          <span className="font-semibold text-right">{fmtMoney(homeDisplay)}</span>
                          <span className="text-[#FFAA25]">Investment net equity:</span>
                          <span className="font-semibold text-right">{fmtMoney(invDisplay)}</span>
                          <span className="text-[#C961E7]">Superannuation:</span>
                          <span className="font-semibold text-right">{fmtMoney(superDisplay)}</span>
                          <span className="text-[#A9B5C3]">Target income (goal):</span>
                          <span className="font-semibold text-right">
                            {fmtMoney(activeLevers.incomeGoal)} p.a. ({fmtMoney(futureOutlookData.targetCapitalNeeded)} · {goalPct}%)
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                  <svg
                    viewBox="0 0 920 355"
                    className="w-full h-auto overflow-visible select-none"
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      if (rect.width > 0) {
                        const svgX = ((e.clientX - rect.left) / rect.width) * 920;
                        const rawYr =
                          ((svgX - 85) / 720) * activeLevers.forecastHorizon;
                        const clampedYr = Math.max(
                          0,
                          Math.min(activeLevers.forecastHorizon, Math.round(rawYr))
                        );
                        setChartHoverYear(clampedYr);
                      }
                    }}
                    onMouseLeave={() => setChartHoverYear(null)}
                  >
                    {/* Y-axis labels & solid horizontal grid lines */}
                    {futureOutlookData.yTicks.map((tick) => (
                      <g key={tick.val}>
                        <text
                          x="74"
                          y={tick.y + 6}
                          textAnchor="end"
                          fontSize="18.5"
                          fontWeight="400"
                          fill="#FFFFFF"
                          fontFamily="'Poppins', sans-serif"
                        >
                          {tick.val}
                        </text>
                        <line
                          x1="85"
                          x2="890"
                          y1={tick.y}
                          y2={tick.y}
                          stroke={
                            tick.val === "$0"
                              ? "rgba(255, 255, 255, 0.45)"
                              : "rgba(255, 255, 255, 0.14)"
                          }
                          strokeWidth={tick.val === "$0" ? "1.4" : "1"}
                        />
                      </g>
                    ))}

                    {/* Vertical Y-axis line from $10.0M down to $0 */}
                    <line
                      x1="85"
                      x2="85"
                      y1="25"
                      y2="275"
                      stroke="rgba(255, 255, 255, 0.22)"
                      strokeWidth="1.2"
                    />

                    {/* 1. Target Income Dashed Line (#A9B5C3) */}
                    <path
                      d={futureOutlookData.pathTarget}
                      fill="none"
                      stroke="#A9B5C3"
                      strokeWidth="2.8"
                      strokeDasharray="10 7"
                      strokeLinecap="butt"
                    />

                    {/* 2. Superannuation Curve (Purple #C961E7) */}
                    <path
                      d={futureOutlookData.pathPurple}
                      fill="none"
                      stroke="#C961E7"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />

                    {/* 3. Investment Net Equity Curve (Orange #FFAA25) */}
                    <path
                      d={futureOutlookData.pathOrange}
                      fill="none"
                      stroke="#FFAA25"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />

                    {/* 4. Home Equity Curve (Teal #29CFAF) */}
                    <path
                      d={futureOutlookData.pathTeal}
                      fill="none"
                      stroke="#29CFAF"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />

                    {/* Vertical Dashed Line at Horizon Year */}
                    <line
                      x1={futureOutlookData.markerX}
                      x2={futureOutlookData.markerX}
                      y1="25"
                      y2="275"
                      stroke="#FFFFFF"
                      strokeDasharray="7 6"
                      strokeWidth="2"
                      strokeOpacity="0.8"
                    />

                    {/* Interactive Hover Guide Line when hovering intermediate years */}
                    {chartHoverYear !== null &&
                      chartHoverYear !== activeLevers.forecastHorizon && (
                        <line
                          x1={futureOutlookData.xForT(chartHoverYear)}
                          x2={futureOutlookData.xForT(chartHoverYear)}
                          y1="25"
                          y2="275"
                          stroke="#94A3B8"
                          strokeDasharray="4 4"
                          strokeWidth="1.4"
                          strokeOpacity="0.65"
                        />
                      )}

                    {/* 4 Marker Dots with Solid Fills and Crisp White Borders */}
                    <circle
                      cx={futureOutlookData.markerX}
                      cy={futureOutlookData.markerYTeal}
                      r="7.5"
                      fill="#29CFAF"
                      stroke="#FFFFFF"
                      strokeWidth="2.8"
                    >
                      <title>{`Home equity (FY${targetYear}): ${fmtMoney(Math.max(0, futureOutlookData.projectedHomeVal - futureOutlookData.projectedHomeDebt))} (Value: ${fmtMoney(futureOutlookData.projectedHomeVal)}, Loan: ${fmtMoney(futureOutlookData.projectedHomeDebt)})`}</title>
                    </circle>
                    <circle
                      cx={futureOutlookData.markerX}
                      cy={futureOutlookData.markerYOrange}
                      r="7.5"
                      fill="#FFAA25"
                      stroke="#FFFFFF"
                      strokeWidth="2.8"
                    >
                      <title>{`Investment net equity (FY${targetYear}): ${fmtMoney(futureOutlookData.projectedInvEquity)} (Personal Capital after CGT: ${fmtMoney(futureOutlookData.invOnlyInvestedCapital)})`}</title>
                    </circle>
                    <circle
                      cx={futureOutlookData.markerX}
                      cy={futureOutlookData.markerYPurple}
                      r="7.5"
                      fill="#C961E7"
                      stroke="#FFFFFF"
                      strokeWidth="2.8"
                    >
                      <title>{`Superannuation (FY${targetYear}): ${fmtMoney(futureOutlookData.projectedSuperBal)}`}</title>
                    </circle>
                    <circle
                      cx={futureOutlookData.markerX}
                      cy={futureOutlookData.markerYTarget}
                      r="7.5"
                      fill="#A9B5C3"
                      stroke="#FFFFFF"
                      strokeWidth="2.8"
                    >
                      <title>{`Target income (goal): ${fmtMoney(activeLevers.incomeGoal)} p.a. (${fmtMoney(futureOutlookData.targetCapitalNeeded)} target capital · ${Math.round((futureOutlookData.projectIncomeTotal / activeLevers.incomeGoal) * 100)}% of ${fmtMoney(activeLevers.incomeGoal)})`}</title>
                    </circle>

                    {/* X-axis Tick Labels */}
                    {futureOutlookData.xTicks.map((tick) => (
                      <g key={tick.l1}>
                        <text
                          x={tick.x}
                          y="305"
                          textAnchor="middle"
                          fontSize="18.5"
                          fontWeight="400"
                          fill="#FFFFFF"
                          fontFamily="'Poppins', sans-serif"
                        >
                          {tick.l1}
                        </text>
                        <text
                          x={tick.x}
                          y="330"
                          textAnchor="middle"
                          fontSize="18.5"
                          fontWeight="400"
                          fill="#FFFFFF"
                          fontFamily="'Poppins', sans-serif"
                        >
                          {tick.l2}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>
              </div>

              {/* 9. Bottom Sliders Box inside Dedicated Navy Rounded Container */}
              <div className="bg-[#0E2841] rounded-[10px] border border-[#22415E] px-4 py-3.5 mt-2">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 relative">
                  {/* Subtle Vertical Gradient Divider Line between the two columns */}
                  <div className="hidden md:block absolute top-1 bottom-1 left-1/2 w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-white/35 to-transparent" />

                  {/* Column 1: Years Until Retirement */}
                  <div className="md:pr-2">
                    <span className="block font-['Poppins',sans-serif] text-[13.72px] font-medium text-white leading-none">
                      Years Until Retirement
                    </span>
                    <span className="block text-right font-['Poppins',sans-serif] text-[13.72px] font-semibold text-white leading-none tabular-nums mt-1.5 mb-3">
                      {activeLevers.forecastHorizon} Years
                    </span>
                    <div className="relative flex items-center">
                      <input
                        type="range"
                        min="5"
                        max="35"
                        step="1"
                        value={activeLevers.forecastHorizon}
                        onChange={(e) =>
                          updateActiveLever("forecastHorizon", Number(e.target.value))
                        }
                        style={{
                          background: `linear-gradient(to right, #8BF2D8 0%, #8BF2D8 ${
                            ((activeLevers.forecastHorizon - 5) / 30) * 100
                          }%, #3D546B ${
                            ((activeLevers.forecastHorizon - 5) / 30) * 100
                          }%, #3D546B 100%)`,
                        }}
                        className="future-outlook-slider w-full h-[8px] rounded-full appearance-none cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Column 2: Income Goal (p.a.) */}
                  <div className="md:pl-2">
                    <span className="block font-['Poppins',sans-serif] text-[13.72px] font-medium text-white leading-none">
                      Income Goal (p.a.)
                    </span>
                    <span className="block text-right font-['Poppins',sans-serif] text-[13.72px] font-semibold text-white leading-none tabular-nums mt-1.5 mb-3">
                      {fmtMoney(activeLevers.incomeGoal)}
                    </span>
                    <div className="relative flex items-center">
                      <input
                        type="range"
                        min="20000"
                        max="140000"
                        step="5000"
                        value={activeLevers.incomeGoal}
                        onChange={(e) =>
                          updateActiveLever("incomeGoal", Number(e.target.value))
                        }
                        style={{
                          background: `linear-gradient(to right, #8BF2D8 0%, #8BF2D8 ${
                            ((activeLevers.incomeGoal - 20000) / 120000) * 100
                          }%, #3D546B ${
                            ((activeLevers.incomeGoal - 20000) / 120000) * 100
                          }%, #3D546B 100%)`,
                        }}
                        className="future-outlook-slider w-full h-[8px] rounded-full appearance-none cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: 3 Asset Assumption Cards */}
            <div className="flex flex-col gap-4 h-full justify-between">
              {/* Card 1: Home (Owner Occupied) */}
              <div
                className={`bg-white rounded-[11.07px] border-[0.92px] border-[#C4DCF3] shadow-[0_1.85px_4.61px_rgba(15,38,64,0.10)] relative hover:z-30 focus-within:z-30 flex flex-col ${
                  pinnedFoBreakdown === "home" ? "z-30" : ""
                }`}
              >
                {/* Tinted Top Header */}
                <div className="bg-[#EEF5FB] rounded-t-[10px] px-4 py-3 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-[46px] h-[45px] rounded-[14px] bg-white shadow-[0_2px_8px_rgba(14,40,65,0.08)] flex items-center justify-center shrink-0">
                      <img
                        src="/images/future-outlook/icon-home.svg"
                        alt="Home (Owner Occupied)"
                        className="w-[26px] h-[26px] object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-['Poppins',sans-serif] text-[15.5px] font-bold text-[#0B2547] leading-tight whitespace-nowrap">
                          Home (Owner Occupied)
                        </h3>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingFoBaselineCard(
                              editingFoBaselineCard === "home" ? null : "home"
                            )
                          }
                          title="Edit Home baseline assumptions"
                          aria-label="Edit Home baseline assumptions"
                          className="w-[20px] h-[20px] rounded-[5px] text-[#0B2547]/70 hover:text-[#0B2547] hover:bg-white/70 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                        >
                          <EditIcon />
                        </button>
                      </div>
                      <p className="text-[10px] font-normal text-[#334155] mt-1.5 leading-none">
                        Current Value:{" "}
                        <span className="font-bold text-[#0B2547]">
                          {fmtMoney(futureOutlookData.baseHomeVal)}
                        </span>
                        <span className="mx-1.5 text-[#94A3B8]">|</span>
                        Loan Balance:{" "}
                        <span className="font-bold text-[#0B2547]">
                          {fmtMoney(futureOutlookData.baseHomeLoans)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="relative group/fohome shrink-0">
                    <div
                      onClick={() =>
                        setPinnedFoBreakdown(
                          pinnedFoBreakdown === "home" ? null : "home"
                        )
                      }
                      className="bg-[#DDEBF8] rounded-[8px] px-3 py-2 shrink-0 min-w-[148px] cursor-pointer"
                      title={`Yr ${activeLevers.forecastHorizon} Home Value: ${fmtMoney(futureOutlookData.projectedHomeVal)} | Contractual Repayment: ${fmtMoney(futureOutlookData.ooContractualMonthly)}/mo${activeLevers.homeExtraRepayment > 0 ? ` (${fmtMoney(futureOutlookData.ooTotalMonthly)}/mo w/ ${fmtMoney(activeLevers.homeExtraRepayment)} extra)` : ""} | Yr ${activeLevers.forecastHorizon} Loan: ${fmtMoney(futureOutlookData.projectedHomeDebt)}${futureOutlookData.homeRateDebtBenefit > 0 ? ` (down from ${fmtMoney(futureOutlookData.projectedHomeDebtBaseline)}, ${fmtMoney(futureOutlookData.homeRateDebtBenefit)} benefit)` : ""}${futureOutlookData.downsizerCostToday > 0 ? ` | Yr ${activeLevers.forecastHorizon} Downsizer: ${fmtMoney(futureOutlookData.projectedDownsizerPrice)} | Surplus: ${fmtMoney(futureOutlookData.releasedCapital)} (${fmtMoney(futureOutlookData.downsizeToSuper)} to Super @ ${futureOutlookData.invReturnPct}% tax-free = ${fmtMoney(futureOutlookData.downsizeSuperIncome)}/yr; ${fmtMoney(futureOutlookData.downsizeToInvestedCapital)} to Personal @ ${futureOutlookData.invReturnPct}% = ${fmtMoney(futureOutlookData.downsizePersonalPreTaxIncome)}/yr pre-tax / ${fmtMoney(futureOutlookData.downsizePersonalAfterTaxIncome)}/yr @ ${futureOutlookData.invNetReturnPct}% after-tax)` : ""}`}
                    >
                      <span className="block text-[10.5px] font-medium text-[#0B2547]/80 leading-tight">
                        Projected Value – Fy{targetYear}
                      </span>
                      <span className="block fo-projected-value text-[#0B2547] mt-1.5 tabular-nums">
                        {fmtMillions(futureOutlookData.projectedHomeVal)}
                      </span>
                    </div>

                    {/* Floating Home Calculation Breakdown Popover */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`absolute top-full right-0 mt-1.5 w-[296px] sm:w-[324px] bg-[#0E2841] text-white rounded-[10px] p-3 shadow-[0_10px_28px_rgba(14,40,65,0.32)] border border-[#22415E] z-50 text-[10.5px] leading-[1.45] transition-opacity duration-150 ${
                        pinnedFoBreakdown === "home"
                          ? "opacity-100 visible pointer-events-auto"
                          : "opacity-0 invisible pointer-events-none group-hover/fohome:opacity-100 group-hover/fohome:visible group-hover/fohome:pointer-events-auto"
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-[#1E3B56] pb-1.5 mb-1.5">
                        <span className="font-bold text-[#8BF2D8] uppercase tracking-wide text-[10px]">
                          Home Projection · Year {activeLevers.forecastHorizon} (FY{targetYear})
                        </span>
                        {pinnedFoBreakdown === "home" && (
                          <button
                            type="button"
                            onClick={() => setPinnedFoBreakdown(null)}
                            className="text-[#94A3B8] hover:text-white text-[12px] leading-none px-1 cursor-pointer"
                            aria-label="Close Home breakdown"
                          >
                            ×
                          </button>
                        )}
                      </div>
                      <div className="space-y-1 tabular-nums">
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">
                            Year {activeLevers.forecastHorizon} Home Value:
                          </span>
                          <span className="font-semibold text-white">
                            {fmtMoney(futureOutlookData.projectedHomeVal)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">Contractual Repayment:</span>
                          <span className="font-semibold text-white">
                            {fmtMoney(futureOutlookData.ooContractualMonthly)}/mo
                          </span>
                        </div>
                        {activeLevers.homeExtraRepayment > 0 && (
                          <div className="flex justify-between gap-2">
                            <span className="text-[#B8C7D6]">
                              Total w/ {fmtMoney(activeLevers.homeExtraRepayment)} Extra:
                            </span>
                            <span className="font-semibold text-white">
                              {fmtMoney(futureOutlookData.ooTotalMonthly)}/mo
                            </span>
                          </div>
                        )}
                        {futureOutlookData.homeRateDebtBenefit > 0 ? (
                          <>
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">
                                Yr {activeLevers.forecastHorizon} Loan ({fmtRate(futureOutlookData.clientHomeRate)}):
                              </span>
                              <span className="font-semibold text-white">
                                {fmtMoney(futureOutlookData.projectedHomeDebtBaseline)}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">
                                Yr {activeLevers.forecastHorizon} Loan ({activeLevers.homeInterestRate.toFixed(2)}%):
                              </span>
                              <span className="font-semibold text-white">
                                {fmtMoney(futureOutlookData.projectedHomeDebt)}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">Rate Drop Benefit:</span>
                              <span className="font-bold text-[#38D9A9]">
                                {fmtMoney(futureOutlookData.homeRateDebtBenefit)}
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="flex justify-between gap-2">
                            <span className="text-[#B8C7D6]">
                              Year {activeLevers.forecastHorizon} Loan Balance:
                            </span>
                            <span className="font-semibold text-white">
                              {fmtMoney(futureOutlookData.projectedHomeDebt)}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">
                            Year {activeLevers.forecastHorizon} Net Equity:
                          </span>
                          <span className="font-semibold text-white">
                            {fmtMoney(
                              Math.max(
                                0,
                                futureOutlookData.projectedHomeVal -
                                  futureOutlookData.projectedHomeDebt
                              )
                            )}
                          </span>
                        </div>
                        {futureOutlookData.downsizerCostToday > 0 && (
                          <div className="border-t border-[#1E3B56] pt-1.5 mt-1.5 space-y-1">
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">
                                Year {activeLevers.forecastHorizon} Downsizer:
                              </span>
                              <span className="font-semibold text-white">
                                {fmtMoney(futureOutlookData.projectedDownsizerPrice)}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">Downsizing Surplus:</span>
                              <span className="font-bold text-[#E4A84B]">
                                {fmtMoney(futureOutlookData.releasedCapital)}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">
                                To Super ({futureOutlookData.invReturnPct}% tax-free):
                              </span>
                              <span className="font-semibold text-white">
                                {fmtMoney(futureOutlookData.downsizeToSuper)} ({fmtMoney(futureOutlookData.downsizeSuperIncome)}/yr)
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">
                                To Personal ({futureOutlookData.invReturnPct}% pre-tax):
                              </span>
                              <span className="font-semibold text-white">
                                {fmtMoney(futureOutlookData.downsizeToInvestedCapital)} ({fmtMoney(futureOutlookData.downsizePersonalPreTaxIncome)}/yr)
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">
                                Personal ({futureOutlookData.invNetReturnPct}% after-tax):
                              </span>
                              <span className="font-semibold text-[#38D9A9]">
                                {fmtMoney(futureOutlookData.downsizePersonalAfterTaxIncome)}/yr after-tax
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Optional Inline Baseline Assumptions Editor (Home) */}
                {editingFoBaselineCard === "home" && (
                  <div className="bg-[#F6FAFE] border-b border-[#D7E7F7] px-4 py-2.5 flex flex-wrap items-end gap-2.5 text-[10px]">
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Home Value ($)</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={futureOutlookData.baseHomeVal}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            homeVal: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-[104px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Loan Balance ($)</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={futureOutlookData.baseHomeLoans}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            homeLoans: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-[104px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Term (yrs, P&amp;I)</span>
                      <input
                        type="number"
                        min={1}
                        max={40}
                        step={1}
                        value={futureOutlookData.homeRemainingTerm}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            homeTerm: Math.max(1, Number(e.target.value) || 29),
                          }))
                        }
                        className="w-[72px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Current Rate (%)</span>
                      <input
                        type="number"
                        min={0.1}
                        max={15}
                        step={0.01}
                        value={Number(futureOutlookData.clientHomeRate.toFixed(2))}
                        onChange={(e) => {
                          const nextRate = Math.max(0, parseFloat(e.target.value) || 0);
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            homeRate: nextRate,
                          }));
                        }}
                        className="w-[78px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setFoBaselineOverrides((prev) => ({
                          ...prev,
                          homeVal: undefined,
                          homeLoans: undefined,
                          homeTerm: undefined,
                          homeRate: undefined,
                        }))
                      }
                      className="h-[26px] px-2.5 rounded border border-[#CBD5E1] bg-white hover:bg-[#EEF5FB] text-[#0B2547] font-semibold cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                )}

                {/* White Slider Body */}
                <div className="bg-white rounded-b-[10px] px-4 py-3">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {/* Slider 1: Home growth p.a. */}
                    <div className="min-w-0">
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] whitespace-nowrap truncate">
                        Home growth p.a.
                      </span>
                      <span className="block fo-bold-value text-[#09382F] mt-2 mb-2.5 tabular-nums">
                        {activeLevers.homeGrowthRate.toFixed(1)}%
                      </span>
                      <input
                        type="range"
                        min="0"
                        max="10"
                        step="0.1"
                        value={activeLevers.homeGrowthRate}
                        onChange={(e) =>
                          updateActiveLever("homeGrowthRate", parseFloat(e.target.value))
                        }
                        style={
                          {
                            "--slider-thumb-color": "#07315B",
                            background: `linear-gradient(to right, #07315B 0%, #07315B ${
                              (activeLevers.homeGrowthRate / 10) * 100
                            }%, #E5E7EB ${
                              (activeLevers.homeGrowthRate / 10) * 100
                            }%, #E5E7EB 100%)`,
                          } as React.CSSProperties
                        }
                        className="fo-card-slider w-full cursor-pointer"
                      />
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] mt-1.5 whitespace-nowrap truncate">
                        Your Portfolio: {futureOutlookData.clientHomeGrowth.toFixed(1)}%
                      </span>
                    </div>

                    {/* Slider 2: Extra repayments */}
                    <div
                      className="min-w-0 relative group/homeextra"
                      title={`Contractual repayment: ${fmtMoney(futureOutlookData.ooContractualMonthly)}/mo | Total repayment: ${fmtMoney(futureOutlookData.ooTotalMonthly)}/mo | Yr ${activeLevers.forecastHorizon} Loan: ${fmtMoney(futureOutlookData.projectedHomeDebt)}`}
                    >
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] whitespace-nowrap truncate">
                        Extra repayments
                      </span>
                      <span className="block fo-bold-value text-[#09382F] mt-2 mb-2.5 tabular-nums whitespace-nowrap">
                        {fmtMoney(activeLevers.homeExtraRepayment)} p.m.
                      </span>
                      <input
                        type="range"
                        min="0"
                        max="5000"
                        step="50"
                        value={activeLevers.homeExtraRepayment}
                        onChange={(e) =>
                          updateActiveLever("homeExtraRepayment", Number(e.target.value))
                        }
                        style={
                          {
                            "--slider-thumb-color": "#07315B",
                            background: `linear-gradient(to right, #07315B 0%, #07315B ${
                              (activeLevers.homeExtraRepayment / 5000) * 100
                            }%, #E5E7EB ${
                              (activeLevers.homeExtraRepayment / 5000) * 100
                            }%, #E5E7EB 100%)`,
                          } as React.CSSProperties
                        }
                        className="fo-card-slider w-full cursor-pointer"
                      />
                      <div className="pointer-events-none opacity-0 invisible group-hover/homeextra:opacity-100 group-hover/homeextra:visible transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 w-[225px] bg-[#0E2841] text-white rounded-[8px] px-2.5 py-2 shadow-[0_8px_20px_rgba(14,40,65,0.3)] z-40 text-[10px] leading-[1.4] tabular-nums">
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Contractual:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.ooContractualMonthly)}/mo</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Total repayment:</span>
                          <span className="font-semibold text-[#8BF2D8]">{fmtMoney(futureOutlookData.ooTotalMonthly)}/mo</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Yr {activeLevers.forecastHorizon} Loan:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.projectedHomeDebt)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Slider 3: Interest Rate */}
                    <div
                      className="min-w-0 relative group/homerate"
                      title={`Contractual repayment: ${fmtMoney(futureOutlookData.ooContractualMonthly)}/mo (fixed) | Yr ${activeLevers.forecastHorizon} Loan: ${fmtMoney(futureOutlookData.projectedHomeDebt)}${futureOutlookData.homeRateDebtBenefit > 0 ? ` (down from ${fmtMoney(futureOutlookData.projectedHomeDebtBaseline)}, ${fmtMoney(futureOutlookData.homeRateDebtBenefit)} benefit)` : ""}`}
                    >
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] whitespace-nowrap truncate">
                        Interest Rate
                      </span>
                      <span className="block fo-bold-value text-[#09382F] mt-2 mb-2.5 tabular-nums">
                        {activeLevers.homeInterestRate.toFixed(2)}%
                      </span>
                      <input
                        type="range"
                        min="1"
                        max="12"
                        step="0.01"
                        value={activeLevers.homeInterestRate}
                        onChange={(e) =>
                          updateActiveLever("homeInterestRate", parseFloat(e.target.value))
                        }
                        style={
                          {
                            "--slider-thumb-color": "#07315B",
                            background: `linear-gradient(to right, #07315B 0%, #07315B ${
                              ((activeLevers.homeInterestRate - 1) / 11) * 100
                            }%, #E5E7EB ${
                              ((activeLevers.homeInterestRate - 1) / 11) * 100
                            }%, #E5E7EB 100%)`,
                          } as React.CSSProperties
                        }
                        className="fo-card-slider w-full cursor-pointer"
                      />
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] mt-1.5 whitespace-nowrap truncate">
                        Current: {fmtRate(futureOutlookData.clientHomeRate)}
                      </span>
                      <div className="pointer-events-none opacity-0 invisible group-hover/homerate:opacity-100 group-hover/homerate:visible transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 w-[240px] bg-[#0E2841] text-white rounded-[8px] px-2.5 py-2 shadow-[0_8px_20px_rgba(14,40,65,0.3)] z-40 text-[10px] leading-[1.4] tabular-nums">
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Contractual (fixed):</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.ooContractualMonthly)}/mo</span>
                        </div>
                        {futureOutlookData.homeRateDebtBenefit > 0 ? (
                          <>
                            <div className="flex justify-between">
                              <span className="text-[#B8C7D6]">Yr {activeLevers.forecastHorizon} Loan ({fmtRate(futureOutlookData.clientHomeRate)}):</span>
                              <span className="font-semibold">{fmtMoney(futureOutlookData.projectedHomeDebtBaseline)}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#B8C7D6]">Yr {activeLevers.forecastHorizon} Loan ({activeLevers.homeInterestRate.toFixed(2)}%):</span>
                              <span className="font-semibold">{fmtMoney(futureOutlookData.projectedHomeDebt)}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#B8C7D6]">Benefit:</span>
                              <span className="font-bold text-[#38D9A9]">{fmtMoney(futureOutlookData.homeRateDebtBenefit)}</span>
                            </div>
                          </>
                        ) : (
                          <div className="flex justify-between">
                            <span className="text-[#B8C7D6]">Yr {activeLevers.forecastHorizon} Loan:</span>
                            <span className="font-semibold">{fmtMoney(futureOutlookData.projectedHomeDebt)}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Slider 4: Downsize price (today) */}
                    <div
                      className="min-w-0 relative group/homedown"
                      title={
                        futureOutlookData.downsizerCostToday > 0
                          ? `Yr ${activeLevers.forecastHorizon} Downsizer: ${fmtMoney(futureOutlookData.projectedDownsizerPrice)} | Surplus: ${fmtMoney(futureOutlookData.releasedCapital)} (${fmtMoney(futureOutlookData.downsizeToSuper)} to Super @ ${futureOutlookData.invReturnPct}% tax-free = ${fmtMoney(futureOutlookData.downsizeSuperIncome)}/yr; ${fmtMoney(futureOutlookData.downsizeToInvestedCapital)} to Personal @ ${futureOutlookData.invReturnPct}% = ${fmtMoney(futureOutlookData.downsizePersonalPreTaxIncome)}/yr pre-tax / ${fmtMoney(futureOutlookData.downsizePersonalAfterTaxIncome)}/yr @ ${futureOutlookData.invNetReturnPct}% after-tax)`
                          : "Set a downsize replacement home price (today's dollars)"
                      }
                    >
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] whitespace-nowrap truncate">
                        Downsize price (today)
                      </span>
                      <span className="block fo-bold-value text-[#09382F] mt-2 mb-2.5 tabular-nums">
                        {fmtMoney(
                          activeLevers.homeDownsizerPrice > 0 &&
                            activeLevers.homeDownsizerPrice <= 2000
                            ? activeLevers.homeDownsizerPrice * 1000
                            : activeLevers.homeDownsizerPrice
                        )}
                      </span>
                      <input
                        type="range"
                        min="0"
                        max="1500000"
                        step="25000"
                        value={
                          activeLevers.homeDownsizerPrice > 0 &&
                          activeLevers.homeDownsizerPrice <= 2000
                            ? activeLevers.homeDownsizerPrice * 1000
                            : activeLevers.homeDownsizerPrice
                        }
                        onChange={(e) =>
                          updateActiveLever("homeDownsizerPrice", Number(e.target.value))
                        }
                        style={
                          {
                            "--slider-thumb-color": "#07315B",
                            background: `linear-gradient(to right, #07315B 0%, #07315B ${
                              (((activeLevers.homeDownsizerPrice > 0 &&
                                activeLevers.homeDownsizerPrice <= 2000
                                ? activeLevers.homeDownsizerPrice * 1000
                                : activeLevers.homeDownsizerPrice) /
                                1500000) *
                              100)
                            }%, #E5E7EB ${
                              (((activeLevers.homeDownsizerPrice > 0 &&
                                activeLevers.homeDownsizerPrice <= 2000
                                ? activeLevers.homeDownsizerPrice * 1000
                                : activeLevers.homeDownsizerPrice) /
                                1500000) *
                              100)
                            }%, #E5E7EB 100%)`,
                          } as React.CSSProperties
                        }
                        className="fo-card-slider w-full cursor-pointer"
                      />
                      {futureOutlookData.downsizerCostToday > 0 && (
                        <div className="pointer-events-none opacity-0 invisible group-hover/homedown:opacity-100 group-hover/homedown:visible transition-opacity duration-150 absolute bottom-full right-0 mb-1.5 w-[278px] bg-[#0E2841] text-white rounded-[8px] px-2.5 py-2 shadow-[0_8px_20px_rgba(14,40,65,0.3)] z-40 text-[10px] leading-[1.4] tabular-nums">
                          <div className="flex justify-between">
                            <span className="text-[#B8C7D6]">Yr {activeLevers.forecastHorizon} Downsizer:</span>
                            <span className="font-semibold">{fmtMoney(futureOutlookData.projectedDownsizerPrice)}</span>
                          </div>
                          {futureOutlookData.projectedHomeDebt > 0 && (
                            <div className="flex justify-between">
                              <span className="text-[#B8C7D6]">Yr {activeLevers.forecastHorizon} Remaining Loan:</span>
                              <span className="font-semibold">{fmtMoney(futureOutlookData.projectedHomeDebt)}</span>
                            </div>
                          )}
                          <div className="flex justify-between">
                            <span className="text-[#B8C7D6]">Surplus:</span>
                            <span className="font-bold text-[#E4A84B]">{fmtMoney(futureOutlookData.releasedCapital)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#B8C7D6]">Super ({futureOutlookData.invReturnPct}% tax-free):</span>
                            <span className="font-semibold">{fmtMoney(futureOutlookData.downsizeToSuper)} ({fmtMoney(futureOutlookData.downsizeSuperIncome)}/yr)</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#B8C7D6]">Personal ({futureOutlookData.invReturnPct}% pre-tax):</span>
                            <span className="font-semibold">{fmtMoney(futureOutlookData.downsizeToInvestedCapital)} ({fmtMoney(futureOutlookData.downsizePersonalPreTaxIncome)}/yr)</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#B8C7D6]">Personal ({futureOutlookData.invNetReturnPct}% after-tax):</span>
                            <span className="font-semibold text-[#38D9A9]">{fmtMoney(futureOutlookData.downsizePersonalAfterTaxIncome)}/yr</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 2: Investment Properties */}
              <div
                className={`bg-white rounded-[11.07px] border-[0.92px] border-[#B1DCD1] shadow-[0_1.85px_4.61px_rgba(15,38,64,0.10)] relative hover:z-30 focus-within:z-30 flex flex-col ${
                  pinnedFoBreakdown === "inv" ? "z-30" : ""
                }`}
              >
                {/* Tinted Top Header */}
                <div className="bg-[#EFFBF5] rounded-t-[10px] px-4 py-3 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-[46px] h-[45px] rounded-[14px] bg-white shadow-[0_2px_8px_rgba(14,40,65,0.08)] flex items-center justify-center shrink-0">
                      <img
                        src="/images/future-outlook/icon-investment.svg"
                        alt="Investment Properties"
                        className="w-[26px] h-[26px] object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2 flex-nowrap">
                        <h3 className="font-['Poppins',sans-serif] text-[15.5px] font-bold text-[#0B2547] leading-tight whitespace-nowrap">
                          Investment Properties
                        </h3>
                        <span className="text-[10px] font-normal text-[#334155] leading-none whitespace-nowrap shrink-0">
                          Total:{" "}
                          <span className="font-bold text-[#0B2547]">
                            {futureOutlookData.invPropCount}{" "}
                            {futureOutlookData.invPropCount === 1
                              ? "property"
                              : "properties"}
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 leading-none">
                        <p className="text-[10px] font-normal text-[#334155] leading-none">
                          Current Value:{" "}
                          <span
                            className="font-bold text-[#0B2547]"
                            title={fmtMoney(futureOutlookData.baseInvVal)}
                          >
                            {fmtMillions(futureOutlookData.baseInvVal)}
                          </span>
                          <span className="mx-1.5 text-[#94A3B8]">|</span>
                          Loan Balance:{" "}
                          <span className="font-bold text-[#0B2547]">
                            {fmtMoney(futureOutlookData.baseInvLoans)}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingFoBaselineCard(
                              editingFoBaselineCard === "inv" ? null : "inv"
                            )
                          }
                          title="Edit Investment baseline assumptions"
                          aria-label="Edit Investment baseline assumptions"
                          className="w-[18px] h-[18px] rounded-[5px] text-[#0B2547]/70 hover:text-[#0B2547] hover:bg-white/70 inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
                        >
                          <EditIcon />
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="relative group/foinv shrink-0">
                    <div
                      onClick={() =>
                        setPinnedFoBreakdown(
                          pinnedFoBreakdown === "inv" ? null : "inv"
                        )
                      }
                      className="bg-[#D9F5EC] rounded-[8px] px-3 py-2 shrink-0 min-w-[148px] cursor-pointer"
                      title={`Yr ${activeLevers.forecastHorizon} Value: ${fmtMoney(futureOutlookData.projectedInvVal)} | Remaining Debt: ${fmtMoney(futureOutlookData.projectedInvDebt)} | Pre-CGT Net Equity: ${fmtMoney(futureOutlookData.projectedInvEquity)} | CGT (${futureOutlookData.cgtDiscountPct}% discount, ${futureOutlookData.cgtTaxPct}% flat tax): ${fmtMoney(futureOutlookData.totalCgt)} | Personal Invested Capital: ${fmtMoney(futureOutlookData.invOnlyInvestedCapital)} | Net Annual Income (${futureOutlookData.invNetReturnPct}% after-tax): ${fmtMoney(futureOutlookData.invOnlyAfterTaxIncome)}/yr (${fmtMoney(futureOutlookData.invOnlyAfterTaxMonthly)}/mo)`}
                    >
                      <span className="block text-[10.5px] font-medium text-[#0B2547]/80 leading-tight">
                        Projected Net Equity – Fy{targetYear}
                      </span>
                      <span className="block fo-projected-value text-[#0B2547] mt-1.5 tabular-nums">
                        {fmtMillions(futureOutlookData.projectedInvEquity)}
                      </span>
                    </div>

                    {/* Floating Investment Calculation Breakdown Popover */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`absolute top-full right-0 mt-1.5 w-[304px] sm:w-[334px] bg-[#0E2841] text-white rounded-[10px] p-3 shadow-[0_10px_28px_rgba(14,40,65,0.32)] border border-[#22415E] z-50 text-[10.5px] leading-[1.45] transition-opacity duration-150 ${
                        pinnedFoBreakdown === "inv"
                          ? "opacity-100 visible pointer-events-auto"
                          : "opacity-0 invisible pointer-events-none group-hover/foinv:opacity-100 group-hover/foinv:visible group-hover/foinv:pointer-events-auto"
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-[#1E3B56] pb-1.5 mb-1.5">
                        <span className="font-bold text-[#8BF2D8] uppercase tracking-wide text-[10px]">
                          Investment Projection · Year {activeLevers.forecastHorizon} (FY{targetYear})
                        </span>
                        {pinnedFoBreakdown === "inv" && (
                          <button
                            type="button"
                            onClick={() => setPinnedFoBreakdown(null)}
                            className="text-[#94A3B8] hover:text-white text-[12px] leading-none px-1 cursor-pointer"
                            aria-label="Close Investment breakdown"
                          >
                            ×
                          </button>
                        )}
                      </div>
                      <div className="space-y-1 tabular-nums">
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">
                            Year {activeLevers.forecastHorizon} Value:
                          </span>
                          <span className="font-semibold text-white">
                            {fmtMoney(futureOutlookData.projectedInvVal)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">Remaining Debt:</span>
                          <span className="font-semibold text-white">
                            {fmtMoney(futureOutlookData.projectedInvDebt)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">Pre-CGT Net Equity:</span>
                          <span className="font-semibold text-white">
                            {fmtMoney(futureOutlookData.projectedInvEquity)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">
                            CGT ({futureOutlookData.cgtDiscountPct}% disc, {futureOutlookData.cgtTaxPct}% tax):
                          </span>
                          <span className="font-semibold text-[#F87171]">
                            -{fmtMoney(futureOutlookData.totalCgt)}
                          </span>
                        </div>
                        <div className="border-t border-[#1E3B56] pt-1 mt-1 flex justify-between gap-2">
                          <span className="text-[#B8C7D6] font-medium">
                            Personal Invested Capital:
                          </span>
                          <span className="font-bold text-white">
                            {fmtMoney(futureOutlookData.invOnlyInvestedCapital)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">
                            Net Income ({futureOutlookData.invNetReturnPct}% after-tax):
                          </span>
                          <span className="font-bold text-[#38D9A9]">
                            {fmtMoney(futureOutlookData.invOnlyAfterTaxIncome)}/yr ({fmtMoney(futureOutlookData.invOnlyAfterTaxMonthly)}/mo)
                          </span>
                        </div>
                        {futureOutlookData.downsizeToInvestedCapital > 0 && (
                          <div className="border-t border-[#1E3B56] pt-1 mt-1 space-y-0.5">
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">
                                Incl. Downsizer (+{fmtMoney(futureOutlookData.downsizeToInvestedCapital)}):
                              </span>
                              <span className="font-semibold text-white">
                                {fmtMoney(futureOutlookData.projectedInvestedCapital)}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">Total Personal Income:</span>
                              <span className="font-semibold text-[#E4A84B]">
                                {fmtMoney(futureOutlookData.projectedAfterTaxIncome)}/yr ({fmtMoney(futureOutlookData.projectedAfterTaxMonthly)}/mo)
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Optional Inline Baseline Assumptions Editor (Investment) */}
                {editingFoBaselineCard === "inv" && (
                  <div className="bg-[#F5FCF8] border-b border-[#CDECE1] px-4 py-2.5 flex flex-wrap items-end gap-2.5 text-[10px]">
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Current Value ($)</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={futureOutlookData.baseInvVal}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            invVal: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-[100px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Cost Base ($)</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={futureOutlookData.baseInvPurchasePrice}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            invCostBase: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-[100px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Loan Balance ($)</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={futureOutlookData.baseInvLoans}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            invLoans: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-[100px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Repayment</span>
                      <select
                        value={futureOutlookData.invIsPI ? "PI" : "IO"}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            invIsPI: e.target.value === "PI",
                          }))
                        }
                        className="w-[66px] h-[26px] px-1.5 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold"
                      >
                        <option value="IO">IO</option>
                        <option value="PI">P&amp;I</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Base Yield (%)</span>
                      <input
                        type="number"
                        min={0}
                        max={12}
                        step={0.1}
                        value={Number(
                          futureOutlookData.clientPortfolioNetYield.toFixed(1)
                        )}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            invBaseYield: Math.max(0, parseFloat(e.target.value) || 0),
                          }))
                        }
                        className="w-[70px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Current Rate (%)</span>
                      <input
                        type="number"
                        min={0.1}
                        max={15}
                        step={0.01}
                        value={Number(futureOutlookData.clientInvRate.toFixed(2))}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            invRate: Math.max(0, parseFloat(e.target.value) || 0),
                          }))
                        }
                        className="w-[72px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setFoBaselineOverrides((prev) => ({
                          ...prev,
                          invVal: undefined,
                          invCostBase: undefined,
                          invLoans: undefined,
                          invIsPI: undefined,
                          invBaseYield: undefined,
                          invRate: undefined,
                        }))
                      }
                      className="h-[26px] px-2.5 rounded border border-[#CBD5E1] bg-white hover:bg-[#EFFBF5] text-[#0B2547] font-semibold cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                )}

                {/* White Slider & Dropdown Body */}
                <div className="bg-white rounded-b-[10px] px-4 py-3 space-y-2.5">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {/* Slider 1: Property growth (CAGR) */}
                    <div className="min-w-0">
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] tracking-[-0.02em] whitespace-nowrap">
                        Property growth (CAGR)
                      </span>
                      <span className="block fo-bold-value text-[#09382F] mt-2 mb-2.5 tabular-nums">
                        {activeLevers.invGrowthRate.toFixed(1)}%
                      </span>
                      <input
                        type="range"
                        min="0"
                        max="12"
                        step="0.1"
                        value={activeLevers.invGrowthRate}
                        onChange={(e) =>
                          updateActiveLever("invGrowthRate", parseFloat(e.target.value))
                        }
                        style={
                          {
                            "--slider-thumb-color": "#006C57",
                            background: `linear-gradient(to right, #006C57 0%, #006C57 ${
                              (activeLevers.invGrowthRate / 12) * 100
                            }%, #E5E7EB ${
                              (activeLevers.invGrowthRate / 12) * 100
                            }%, #E5E7EB 100%)`,
                          } as React.CSSProperties
                        }
                        className="fo-card-slider w-full cursor-pointer"
                      />
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] mt-1.5 whitespace-nowrap truncate">
                        Your Portfolio: {futureOutlookData.clientPortfolioCagr.toFixed(1)}%
                      </span>
                    </div>

                    {/* Slider 2: Net Yield */}
                    <div
                      className="min-w-0 relative group/invyield"
                      title={`Yr ${activeLevers.forecastHorizon} Value: ${fmtMoney(futureOutlookData.projectedInvVal)} | Remaining Debt: ${fmtMoney(futureOutlookData.projectedInvDebt)} | CGT: ${fmtMoney(futureOutlookData.totalCgt)} | Personal Invested Capital: ${fmtMoney(futureOutlookData.invOnlyInvestedCapital)} | Net Income (${futureOutlookData.invNetReturnPct}%): ${fmtMoney(futureOutlookData.invOnlyAfterTaxIncome)}/yr (${fmtMoney(futureOutlookData.invOnlyAfterTaxMonthly)}/mo)`}
                    >
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] whitespace-nowrap truncate">
                        Net Yield
                      </span>
                      <span className="block fo-bold-value text-[#09382F] mt-2 mb-2.5 tabular-nums whitespace-nowrap">
                        {activeLevers.invNetYield.toFixed(1)}%
                        {Math.abs(
                          activeLevers.invNetYield -
                            futureOutlookData.clientPortfolioNetYield
                        ) >= 0.05 && (
                          <span className="ml-1 text-[10px] font-semibold text-[#006C57]">
                            (
                            {activeLevers.invNetYield >=
                            futureOutlookData.clientPortfolioNetYield
                              ? "+"
                              : ""}
                            {(
                              activeLevers.invNetYield -
                              futureOutlookData.clientPortfolioNetYield
                            ).toFixed(1)}
                            %)
                          </span>
                        )}
                      </span>
                      <input
                        type="range"
                        min="0"
                        max="10"
                        step="0.1"
                        value={activeLevers.invNetYield}
                        onChange={(e) =>
                          updateActiveLever("invNetYield", parseFloat(e.target.value))
                        }
                        style={
                          {
                            "--slider-thumb-color": "#006C57",
                            background: `linear-gradient(to right, #006C57 0%, #006C57 ${
                              (activeLevers.invNetYield / 10) * 100
                            }%, #E5E7EB ${
                              (activeLevers.invNetYield / 10) * 100
                            }%, #E5E7EB 100%)`,
                          } as React.CSSProperties
                        }
                        className="fo-card-slider w-full cursor-pointer"
                      />
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] mt-1.5 whitespace-nowrap truncate">
                        Your Portfolio: {futureOutlookData.clientPortfolioNetYield.toFixed(1)}%
                      </span>
                      <div className="pointer-events-none opacity-0 invisible group-hover/invyield:opacity-100 group-hover/invyield:visible transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 w-[256px] bg-[#0E2841] text-white rounded-[8px] px-2.5 py-2 shadow-[0_8px_20px_rgba(14,40,65,0.3)] z-40 text-[10px] leading-[1.4] tabular-nums">
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Yr {activeLevers.forecastHorizon} Value:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.projectedInvVal)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Remaining Debt:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.projectedInvDebt)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">CGT ({futureOutlookData.cgtDiscountPct}%/{futureOutlookData.cgtTaxPct}%):</span>
                          <span className="font-semibold text-[#F87171]">-{fmtMoney(futureOutlookData.totalCgt)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Personal Capital:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.invOnlyInvestedCapital)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Net Income ({futureOutlookData.invNetReturnPct}%):</span>
                          <span className="font-bold text-[#38D9A9]">{fmtMoney(futureOutlookData.invOnlyAfterTaxIncome)}/yr ({fmtMoney(futureOutlookData.invOnlyAfterTaxMonthly)}/mo)</span>
                        </div>
                      </div>
                    </div>

                    {/* Slider 3: Interest Rate */}
                    <div className="min-w-0">
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] whitespace-nowrap truncate">
                        Interest Rate
                      </span>
                      <span className="block fo-bold-value text-[#09382F] mt-2 mb-2.5 tabular-nums">
                        {activeLevers.invInterestRate.toFixed(2)}%
                      </span>
                      <input
                        type="range"
                        min="1"
                        max="12"
                        step="0.01"
                        value={activeLevers.invInterestRate}
                        onChange={(e) =>
                          updateActiveLever("invInterestRate", parseFloat(e.target.value))
                        }
                        style={
                          {
                            "--slider-thumb-color": "#006C57",
                            background: `linear-gradient(to right, #006C57 0%, #006C57 ${
                              ((activeLevers.invInterestRate - 1) / 11) * 100
                            }%, #E5E7EB ${
                              ((activeLevers.invInterestRate - 1) / 11) * 100
                            }%, #E5E7EB 100%)`,
                          } as React.CSSProperties
                        }
                        className="fo-card-slider w-full cursor-pointer"
                      />
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] mt-1.5 whitespace-nowrap truncate">
                        Current: {fmtRate(futureOutlookData.clientInvRate)}
                      </span>
                    </div>

                    {/* Slider 4: Extra repayments */}
                    <div
                      className="min-w-0 relative group/invextra"
                      title={`Yr ${activeLevers.forecastHorizon} Value: ${fmtMoney(futureOutlookData.projectedInvVal)} | Remaining Debt: ${fmtMoney(futureOutlookData.projectedInvDebt)} | CGT: ${fmtMoney(futureOutlookData.totalCgt)} | Personal Invested Capital: ${fmtMoney(futureOutlookData.invOnlyInvestedCapital)} | Net Income (${futureOutlookData.invNetReturnPct}%): ${fmtMoney(futureOutlookData.invOnlyAfterTaxIncome)}/yr (${fmtMoney(futureOutlookData.invOnlyAfterTaxMonthly)}/mo)`}
                    >
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] whitespace-nowrap truncate">
                        Extra repayments
                      </span>
                      <span className="block fo-bold-value text-[#09382F] mt-2 mb-2.5 tabular-nums whitespace-nowrap">
                        {fmtMoney(activeLevers.invExtraRepayment)} p.m.
                      </span>
                      <input
                        type="range"
                        min="0"
                        max="5000"
                        step="50"
                        value={activeLevers.invExtraRepayment}
                        onChange={(e) =>
                          updateActiveLever("invExtraRepayment", Number(e.target.value))
                        }
                        style={
                          {
                            "--slider-thumb-color": "#006C57",
                            background: `linear-gradient(to right, #006C57 0%, #006C57 ${
                              (activeLevers.invExtraRepayment / 5000) * 100
                            }%, #E5E7EB ${
                              (activeLevers.invExtraRepayment / 5000) * 100
                            }%, #E5E7EB 100%)`,
                          } as React.CSSProperties
                        }
                        className="fo-card-slider w-full cursor-pointer"
                      />
                      <div className="pointer-events-none opacity-0 invisible group-hover/invextra:opacity-100 group-hover/invextra:visible transition-opacity duration-150 absolute bottom-full right-0 mb-1.5 w-[256px] bg-[#0E2841] text-white rounded-[8px] px-2.5 py-2 shadow-[0_8px_20px_rgba(14,40,65,0.3)] z-40 text-[10px] leading-[1.4] tabular-nums">
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Yr {activeLevers.forecastHorizon} Value:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.projectedInvVal)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Remaining Debt:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.projectedInvDebt)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Personal Capital:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.invOnlyInvestedCapital)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Net Income ({futureOutlookData.invNetReturnPct}%):</span>
                          <span className="font-bold text-[#38D9A9]">{fmtMoney(futureOutlookData.invOnlyAfterTaxIncome)}/yr ({fmtMoney(futureOutlookData.invOnlyAfterTaxMonthly)}/mo)</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Full-width Dropdown: Additional investment */}
                  <div>
                    <label className="block text-[12px] font-semibold text-[#0B2547] leading-[1.4] mb-2">
                      Additional investment
                    </label>
                    <div className="relative">
                      <select
                        value={activeLevers.invAddlInvestment}
                        onChange={(e) =>
                          updateActiveLever("invAddlInvestment", Number(e.target.value))
                        }
                        className="bg-transparent w-full h-[36px] pl-3.5 pr-9 border border-[#CBD5E1] rounded-[8px] text-[12.5px] font-medium text-[#0B2547] appearance-none cursor-pointer focus:outline-none focus:border-[#006C57]"
                      >
                        <option value={0}>None</option>
                        <option value={250000}>+$250k at yr 5</option>
                        <option value={500000}>+$500k at yr 5</option>
                        <option value={1000000}>+$1.0M at yr 5</option>
                      </select>
                      <svg
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#0B2547]"
                        viewBox="0 0 20 20"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M5 7.5L10 12.5L15 7.5"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 3: Superannuation */}
              <div
                className={`bg-white rounded-[11.07px] border-[0.92px] border-[#D4C4FF] shadow-[0_1.85px_4.61px_rgba(15,38,64,0.10)] relative hover:z-30 focus-within:z-30 flex flex-col ${
                  pinnedFoBreakdown === "super" ? "z-30" : ""
                }`}
              >
                {/* Tinted Top Header */}
                <div className="bg-[#F7F1FF] min-h-[73px] rounded-t-[10px] px-4 py-3 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-[46px] h-[45px] rounded-[14px] bg-white shadow-[0_2px_8px_rgba(14,40,65,0.08)] flex items-center justify-center shrink-0">
                      <img
                        src="/images/future-outlook/icon-super.svg"
                        alt="Superannuation"
                        className="w-[26px] h-[26px] object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-['Poppins',sans-serif] text-[15.5px] font-bold text-[#0B2547] leading-tight whitespace-nowrap">
                          Superannuation
                        </h3>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingFoBaselineCard(
                              editingFoBaselineCard === "super" ? null : "super"
                            )
                          }
                          title="Edit Superannuation baseline assumptions"
                          aria-label="Edit Superannuation baseline assumptions"
                          className="w-[20px] h-[20px] rounded-[5px] text-[#0B2547]/70 hover:text-[#0B2547] hover:bg-white/70 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                        >
                          <EditIcon />
                        </button>
                      </div>
                      <p className="text-[10px] font-normal text-[#334155] mt-1.5 leading-none">
                        Current Prop Value:{" "}
                        <span className="font-bold text-[#0B2547]">
                          {fmtMoney(futureOutlookData.baseSuperPropVal)}
                        </span>
                        <span className="mx-1.5 text-[#94A3B8]">|</span>
                        Loan Balance:{" "}
                        <span className="font-bold text-[#0B2547]">
                          {fmtMoney(futureOutlookData.baseSuperLoans)}
                        </span>
                      </p>
                      <p className="text-[10px] font-normal text-[#334155] leading-none mt-1">
                        Other Invest Bal:{" "}
                        <span className="font-bold text-[#0B2547]">
                          {fmtMoney(futureOutlookData.baseSuperOtherVal)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="relative group/fosuper shrink-0">
                    <div
                      onClick={() =>
                        setPinnedFoBreakdown(
                          pinnedFoBreakdown === "super" ? null : "super"
                        )
                      }
                      className="bg-[#E8DDFB] rounded-[8px] px-3 py-2 shrink-0 min-w-[148px] cursor-pointer"
                      title={`Yr ${activeLevers.forecastHorizon} Super Assets: ${fmtMoney(futureOutlookData.projectedSuperAssets)} | Remaining Loan: ${fmtMoney(futureOutlookData.projectedSuperDebt)} | Net Super: ${fmtMoney(futureOutlookData.projectedSuperNetBeforeDownsize)}${futureOutlookData.downsizeToSuper > 0 ? ` | Downsizer: +${fmtMoney(futureOutlookData.downsizeToSuper)} | Total Net Super: ${fmtMoney(futureOutlookData.projectedSuperBal)}` : ""} | Tax-Free Income (${futureOutlookData.invReturnPct}%): ${fmtMoney(futureOutlookData.projectedSuperPensionIncome)}/yr (${fmtMoney(futureOutlookData.projectedSuperPensionMonthly)}/mo)`}
                    >
                      <span className="block text-[10.5px] font-medium text-[#0B2547]/80 leading-tight">
                        Projected Balance – Fy{targetYear}
                      </span>
                      <span className="block fo-projected-value text-[#0B2547] mt-1.5 tabular-nums">
                        {fmtMillions(futureOutlookData.projectedSuperBal)}
                      </span>
                    </div>

                    {/* Floating Superannuation Calculation Breakdown Popover */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`absolute bottom-full right-0 mb-1.5 w-[304px] sm:w-[330px] bg-[#0E2841] text-white rounded-[10px] p-3 shadow-[0_10px_28px_rgba(14,40,65,0.32)] border border-[#22415E] z-50 text-[10.5px] leading-[1.45] transition-opacity duration-150 ${
                        pinnedFoBreakdown === "super"
                          ? "opacity-100 visible pointer-events-auto"
                          : "opacity-0 invisible pointer-events-none group-hover/fosuper:opacity-100 group-hover/fosuper:visible group-hover/fosuper:pointer-events-auto"
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-[#1E3B56] pb-1.5 mb-1.5">
                        <span className="font-bold text-[#D4C4FF] uppercase tracking-wide text-[10px]">
                          Super Projection · Year {activeLevers.forecastHorizon} (FY{targetYear})
                        </span>
                        {pinnedFoBreakdown === "super" && (
                          <button
                            type="button"
                            onClick={() => setPinnedFoBreakdown(null)}
                            className="text-[#94A3B8] hover:text-white text-[12px] leading-none px-1 cursor-pointer"
                            aria-label="Close Super breakdown"
                          >
                            ×
                          </button>
                        )}
                      </div>
                      <div className="space-y-1 tabular-nums">
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">
                            Year {activeLevers.forecastHorizon} Super Assets:
                          </span>
                          <span className="font-semibold text-white">
                            {fmtMoney(futureOutlookData.projectedSuperAssets)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">Remaining Loan:</span>
                          <span className="font-semibold text-white">
                            {fmtMoney(futureOutlookData.projectedSuperDebt)}
                          </span>
                        </div>
                        {futureOutlookData.baseSuperLoans > 0 &&
                          futureOutlookData.superLoanPayoffYear !== null &&
                          futureOutlookData.superLoanPayoffYear <=
                            activeLevers.forecastHorizon && (
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">Early Payoff Redirect:</span>
                              <span className="font-semibold text-[#38D9A9]">
                                Yr {futureOutlookData.superLoanPayoffYear} ·{" "}
                                {fmtMoney(futureOutlookData.superAvailableMonthlyCash)}/mo @{" "}
                                {activeLevers.superReturnRate.toFixed(1)}%
                              </span>
                            </div>
                          )}
                        <div className="flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">Net Super:</span>
                          <span className="font-semibold text-white">
                            {fmtMoney(futureOutlookData.projectedSuperNetBeforeDownsize)}
                          </span>
                        </div>
                        {futureOutlookData.downsizeToSuper > 0 && (
                          <>
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6]">Downsizer Added:</span>
                              <span className="font-semibold text-[#8BF2D8]">
                                +{fmtMoney(futureOutlookData.downsizeToSuper)}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-[#B8C7D6] font-medium">
                                Total Net Super:
                              </span>
                              <span className="font-bold text-white">
                                {fmtMoney(futureOutlookData.projectedSuperBal)}
                              </span>
                            </div>
                          </>
                        )}
                        <div className="border-t border-[#1E3B56] pt-1 mt-1 flex justify-between gap-2">
                          <span className="text-[#B8C7D6]">
                            Tax-Free Income ({futureOutlookData.invReturnPct}%):
                          </span>
                          <span className="font-bold text-[#38D9A9]">
                            {fmtMoney(futureOutlookData.projectedSuperPensionIncome)}/yr ({fmtMoney(futureOutlookData.projectedSuperPensionMonthly)}/mo)
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Optional Inline Baseline Assumptions Editor (Super) */}
                {editingFoBaselineCard === "super" && (
                  <div className="bg-[#FAF7FF] border-b border-[#E5DBFB] px-4 py-2.5 flex flex-wrap items-end gap-2.5 text-[10px]">
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Current Prop Value ($)</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={futureOutlookData.baseSuperPropVal}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            superPropVal: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-[100px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Other Invest Bal ($)</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={futureOutlookData.baseSuperOtherVal}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            superOtherVal: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-[100px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Loan Balance ($)</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={futureOutlookData.baseSuperLoans}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            superLoans: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-[96px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Term (yrs)</span>
                      <input
                        type="number"
                        min={1}
                        max={40}
                        step={1}
                        value={futureOutlookData.superRemainingTerm}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            superTerm: Math.max(1, Number(e.target.value) || 22),
                          }))
                        }
                        className="w-[62px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Net Prop Cash Flow ($/mo)</span>
                      <input
                        type="number"
                        min={0}
                        step={50}
                        value={futureOutlookData.superPropMonthlyCashFlow}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            superNetCashFlowMonthly: Math.max(
                              0,
                              Number(e.target.value) || 0
                            ),
                          }))
                        }
                        className="w-[106px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#334155] font-medium">
                      <span>Current Rate (%)</span>
                      <input
                        type="number"
                        min={0.1}
                        max={15}
                        step={0.01}
                        value={Number(futureOutlookData.clientSuperRate.toFixed(2))}
                        onChange={(e) =>
                          setFoBaselineOverrides((prev) => ({
                            ...prev,
                            superRate: Math.max(0, parseFloat(e.target.value) || 0),
                          }))
                        }
                        className="w-[74px] h-[26px] px-2 rounded border border-[#CBD5E1] bg-white text-[#0B2547] font-semibold tabular-nums"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setFoBaselineOverrides((prev) => ({
                          ...prev,
                          superPropVal: undefined,
                          superOtherVal: undefined,
                          superLoans: undefined,
                          superTerm: undefined,
                          superNetCashFlowMonthly: undefined,
                          superRate: undefined,
                        }))
                      }
                      className="h-[26px] px-2.5 rounded border border-[#CBD5E1] bg-white hover:bg-[#F7F1FF] text-[#0B2547] font-semibold cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                )}

                {/* White Slider Body */}
                <div className="bg-white rounded-b-[10px] px-4 py-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {/* Slider 1: Return p.a. */}
                    <div className="min-w-0">
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] whitespace-nowrap truncate">
                        Return p.a.
                      </span>
                      <span className="block fo-bold-value text-[#09382F] mt-2 mb-2.5 tabular-nums">
                        {activeLevers.superReturnRate.toFixed(1)}%
                      </span>
                      <input
                        type="range"
                        min="0"
                        max="12"
                        step="0.1"
                        value={activeLevers.superReturnRate}
                        onChange={(e) =>
                          updateActiveLever("superReturnRate", parseFloat(e.target.value))
                        }
                        style={
                          {
                            "--slider-thumb-color": "#702CCB",
                            background: `linear-gradient(to right, #702CCB 0%, #702CCB ${
                              (activeLevers.superReturnRate / 12) * 100
                            }%, #E5E7EB ${
                              (activeLevers.superReturnRate / 12) * 100
                            }%, #E5E7EB 100%)`,
                          } as React.CSSProperties
                        }
                        className="fo-card-slider w-full cursor-pointer"
                      />
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] mt-1.5 whitespace-nowrap truncate">
                        Your Portfolio: {futureOutlookData.clientSuperReturn.toFixed(1)}%
                      </span>
                    </div>

                    {/* Slider 2: Interest Rate */}
                    <div
                      className="min-w-0 relative group/superrate"
                      title={`Yr ${activeLevers.forecastHorizon} Super Assets: ${fmtMoney(futureOutlookData.projectedSuperAssets)} | Remaining Loan: ${fmtMoney(futureOutlookData.projectedSuperDebt)} | Net Super: ${fmtMoney(futureOutlookData.projectedSuperBal)} | Tax-Free Income (${futureOutlookData.invReturnPct}%): ${fmtMoney(futureOutlookData.projectedSuperPensionIncome)}/yr (${fmtMoney(futureOutlookData.projectedSuperPensionMonthly)}/mo)`}
                    >
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] whitespace-nowrap truncate">
                        Interest Rate
                      </span>
                      <span className="block fo-bold-value text-[#09382F] mt-2 mb-2.5 tabular-nums">
                        {activeLevers.superInterestRate.toFixed(2)}%
                      </span>
                      <input
                        type="range"
                        min="1"
                        max="12"
                        step="0.01"
                        value={activeLevers.superInterestRate}
                        onChange={(e) =>
                          updateActiveLever("superInterestRate", parseFloat(e.target.value))
                        }
                        style={
                          {
                            "--slider-thumb-color": "#702CCB",
                            background: `linear-gradient(to right, #702CCB 0%, #702CCB ${
                              ((activeLevers.superInterestRate - 1) / 11) * 100
                            }%, #E5E7EB ${
                              ((activeLevers.superInterestRate - 1) / 11) * 100
                            }%, #E5E7EB 100%)`,
                          } as React.CSSProperties
                        }
                        className="fo-card-slider w-full cursor-pointer"
                      />
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] mt-1.5 whitespace-nowrap truncate">
                        Current: {fmtRate(futureOutlookData.clientSuperRate)}
                      </span>
                      <div className="pointer-events-none opacity-0 invisible group-hover/superrate:opacity-100 group-hover/superrate:visible transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 w-[250px] bg-[#0E2841] text-white rounded-[8px] px-2.5 py-2 shadow-[0_8px_20px_rgba(14,40,65,0.3)] z-40 text-[10px] leading-[1.4] tabular-nums">
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Yr {activeLevers.forecastHorizon} Super Assets:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.projectedSuperAssets)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Remaining Loan:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.projectedSuperDebt)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Total Net Super:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.projectedSuperBal)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Tax-Free ({futureOutlookData.invReturnPct}%):</span>
                          <span className="font-bold text-[#38D9A9]">{fmtMoney(futureOutlookData.projectedSuperPensionIncome)}/yr ({fmtMoney(futureOutlookData.projectedSuperPensionMonthly)}/mo)</span>
                        </div>
                      </div>
                    </div>

                    {/* Slider 3: Extra contribution */}
                    <div
                      className="min-w-0 relative group/supercontrib"
                      title={`Yr ${activeLevers.forecastHorizon} Super Assets: ${fmtMoney(futureOutlookData.projectedSuperAssets)} | Remaining Loan: ${fmtMoney(futureOutlookData.projectedSuperDebt)} | Total Net Super: ${fmtMoney(futureOutlookData.projectedSuperBal)} | Tax-Free Income (${futureOutlookData.invReturnPct}%): ${fmtMoney(futureOutlookData.projectedSuperPensionIncome)}/yr (${fmtMoney(futureOutlookData.projectedSuperPensionMonthly)}/mo)`}
                    >
                      <span className="block text-[10px] font-medium text-[#0B2547] leading-[1.4] whitespace-nowrap truncate">
                        Extra contribution
                      </span>
                      <span className="block fo-bold-value text-[#09382F] mt-2 mb-2.5 tabular-nums whitespace-nowrap">
                        {fmtMoney(activeLevers.superExtraContrib)} p.m.
                      </span>
                      <input
                        type="range"
                        min="0"
                        max="5000"
                        step="50"
                        value={activeLevers.superExtraContrib}
                        onChange={(e) =>
                          updateActiveLever("superExtraContrib", Number(e.target.value))
                        }
                        style={
                          {
                            "--slider-thumb-color": "#702CCB",
                            background: `linear-gradient(to right, #702CCB 0%, #702CCB ${
                              (activeLevers.superExtraContrib / 5000) * 100
                            }%, #E5E7EB ${
                              (activeLevers.superExtraContrib / 5000) * 100
                            }%, #E5E7EB 100%)`,
                          } as React.CSSProperties
                        }
                        className="fo-card-slider w-full cursor-pointer"
                      />
                      <div className="pointer-events-none opacity-0 invisible group-hover/supercontrib:opacity-100 group-hover/supercontrib:visible transition-opacity duration-150 absolute bottom-full right-0 mb-1.5 w-[262px] bg-[#0E2841] text-white rounded-[8px] px-2.5 py-2 shadow-[0_8px_20px_rgba(14,40,65,0.3)] z-40 text-[10px] leading-[1.4] tabular-nums">
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Yr {activeLevers.forecastHorizon} Super Assets:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.projectedSuperAssets)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Remaining Loan:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.projectedSuperDebt)}</span>
                        </div>
                        {futureOutlookData.baseSuperLoans > 0 &&
                          futureOutlookData.superLoanPayoffYear !== null &&
                          futureOutlookData.superLoanPayoffYear <=
                            activeLevers.forecastHorizon && (
                            <div className="flex justify-between">
                              <span className="text-[#B8C7D6]">Redirected:</span>
                              <span className="font-semibold text-[#38D9A9]">
                                Yr {futureOutlookData.superLoanPayoffYear} · {fmtMoney(futureOutlookData.superAvailableMonthlyCash)}/mo @ {activeLevers.superReturnRate.toFixed(1)}%
                              </span>
                            </div>
                          )}
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Total Net Super:</span>
                          <span className="font-semibold">{fmtMoney(futureOutlookData.projectedSuperBal)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#B8C7D6]">Tax-Free ({futureOutlookData.invReturnPct}%):</span>
                          <span className="font-bold text-[#38D9A9]">{fmtMoney(futureOutlookData.projectedSuperPensionIncome)}/yr ({fmtMoney(futureOutlookData.projectedSuperPensionMonthly)}/mo)</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: PORTFOLIO MANAGEMENT INSIGHTS                              */}
      {/* ================================================================= */}
      {activeTab === "insights" && (
        <div className="space-y-6">
          {/* Card: Property Insights & Recommendations Table */}
          <div className="bg-white rounded-[12px] p-[24px] shadow-[0px_11px_18px_0px_rgba(0,0,0,0.04)]">
            {/* Table Header & Filters Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-y-4 gap-x-6 mb-6">
              {/* Left: Section Title & prominent Filter by Property */}
              <div className="flex flex-wrap items-center gap-4 shrink-0">
                <h2 className="font-['Poppins',sans-serif] text-[18px] font-bold leading-[1.9] tracking-[-0.02em] text-[#0E2841] whitespace-nowrap">
                  Property Insights &amp; Recommendations (
                  {filteredInsights.length})
                </h2>

                {/* Filter by Property matching user annotation */}
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] font-semibold text-[#64748B] whitespace-nowrap">
                    Filter by Property:
                  </span>
                  <div className="relative">
                    <select
                      value={propertyFilter}
                      onChange={(e) => setPropertyFilter(e.target.value)}
                      className={`h-[32px] pl-2.5 pr-7 text-[12.5px] rounded-[6px] border font-medium cursor-pointer transition-colors appearance-none focus:outline-none focus:ring-2 focus:ring-[#0e2841]/20 ${
                        propertyFilter !== "All"
                          ? "bg-[#0e2841] text-white border-[#0e2841] font-semibold"
                          : "bg-white border-[#CBD5E1] text-[#0e2841] hover:border-[#94A3B8]"
                      }`}
                    >
                      <option value="All" className="bg-white text-[#0e2841]">
                        All Properties ({insights.length})
                      </option>
                      {availableProperties.map((p) => {
                        const count = insights.filter(
                          (i) => i.property === p
                        ).length;
                        return (
                          <option
                            key={p}
                            value={p}
                            className="bg-white text-[#0e2841]"
                          >
                            {p} {count > 0 ? `(${count})` : ""}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                {/* Companion Year filter */}
                <div className="relative">
                  <select
                    value={yearFilter}
                    onChange={(e) => setYearFilter(e.target.value)}
                    title="Filter by Financial Year"
                    className={`h-[32px] pl-2 pr-6 text-[12px] rounded-[6px] border font-medium cursor-pointer transition-colors appearance-none focus:outline-none focus:ring-2 focus:ring-[#0e2841]/20 ${
                      yearFilter !== "All"
                        ? "bg-[#0e2841] text-white border-[#0e2841] font-semibold"
                        : "bg-white border-[#CBD5E1] text-[#64748B] hover:border-[#94A3B8]"
                    }`}
                  >
                    <option value="All" className="bg-white text-[#0e2841]">
                      All FY
                    </option>
                    {availableYears.map((fy) => {
                      const count = insights.filter(
                        (i) => String(i.fy) === String(fy)
                      ).length;
                      return (
                        <option
                          key={fy}
                          value={fy}
                          className="bg-white text-[#0e2841]"
                        >
                          FY{fy} {count > 0 ? `(${count})` : ""}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Quick clear button if filtered */}
                {(propertyFilter !== "All" || yearFilter !== "All") && (
                  <button
                    type="button"
                    onClick={() => {
                      setPropertyFilter("All");
                      setYearFilter("All");
                    }}
                    className="w-[24px] h-[24px] text-[#64748B] hover:text-[#DC2626] rounded-[4px] hover:bg-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    title="Clear property & year filters"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Right: Priority Pills & Add Insight Button */}
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] text-[#8C9BA8] whitespace-nowrap">
                    Filter by:
                  </span>
                  <div className="inline-flex items-center gap-[6px] h-[56px] p-[10px] rounded-[12px] bg-[#F6F8F9] w-fit max-w-full overflow-x-auto">
                    {(["All", "High", "Medium", "Low"] as const).map(
                      (prio) => {
                        const isActive = priorityFilter === prio;
                        const count =
                          prio === "All"
                            ? priorityCounts.all
                            : prio === "High"
                            ? priorityCounts.high
                            : prio === "Medium"
                            ? priorityCounts.medium
                            : priorityCounts.low;
                        return (
                          <button
                            key={prio}
                            type="button"
                            onClick={() => setPriorityFilter(prio)}
                            className={`inline-flex items-center justify-center gap-[10px] h-[36px] py-[8px] px-[20px] rounded-[12px] font-['Poppins',sans-serif] text-[14px] leading-[1.4] tracking-[-0.02em] text-center whitespace-nowrap cursor-pointer transition-colors ${
                              isActive
                                ? "bg-white text-[#07315B] font-semibold"
                                : "bg-transparent text-[#6B6B6B] font-medium hover:text-[#07315B]"
                            }`}
                          >
                            {prio === "All"
                              ? `All Priorities (${count})`
                              : `${prio} (${count})`}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                {/* Reset Filters button if any filter is active */}
                {(propertyFilter !== "All" ||
                  yearFilter !== "All" ||
                  priorityFilter !== "All") && (
                  <button
                    type="button"
                    onClick={() => {
                      setPropertyFilter("All");
                      setYearFilter("All");
                      setPriorityFilter("All");
                    }}
                    className="text-[12px] font-medium text-[#DC2626] hover:underline cursor-pointer px-1 whitespace-nowrap"
                    title="Reset all filters"
                  >
                    Reset
                  </button>
                )}

                {/* Add Insight Button */}
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openAddInsightModal()}
                    className="w-[177px] h-[40px] p-[15px] rounded-[8px] bg-[#0E2841] hover:bg-[#163859] font-['Poppins',sans-serif] text-[14px] font-medium leading-none tracking-normal text-white text-center flex items-center justify-center gap-[10px] transition-colors cursor-pointer ml-auto xl:ml-0 whitespace-nowrap shrink-0"
                  >
                    + Add Insight
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1040px]">
                <thead>
                  <tr className="border-b border-[#F0F1F3] font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-left text-[#ACB5BB]">
                    <th className="py-3.5 px-3 font-medium text-left whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 select-none whitespace-nowrap">
                        FY <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                      </span>
                    </th>
                    <th className="py-3.5 px-3 font-medium text-left whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 select-none whitespace-nowrap">
                        Screen <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                      </span>
                    </th>
                    <th className="py-3.5 px-3 font-medium text-left relative whitespace-nowrap">
                      <div className="relative inline-block">
                        <button
                          type="button"
                          onClick={() => setIsPropertyHeaderMenuOpen((prev) => !prev)}
                          className="inline-flex items-center gap-1.5 select-none font-['Poppins',sans-serif] font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-[#ACB5BB] hover:text-[#0E2841] transition-colors cursor-pointer"
                          title="Click to filter by property"
                        >
                          <span>Property</span>
                          <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                        </button>
                        {isPropertyHeaderMenuOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-20"
                              onClick={() => setIsPropertyHeaderMenuOpen(false)}
                            />
                            <div className="absolute left-0 top-full mt-1.5 w-[240px] bg-white rounded-[10px] shadow-2xl border border-[#CBD5E1] p-2 z-30 normal-case tracking-normal">
                              <div className="text-[11px] font-bold text-[#64748B] uppercase px-2.5 py-1 mb-1 border-b border-[#F1F5F9] flex items-center justify-between">
                                <span>Filter by Property</span>
                                {propertyFilter !== "All" && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPropertyFilter("All");
                                      setIsPropertyHeaderMenuOpen(false);
                                    }}
                                    className="text-[10.5px] text-[#DC2626] hover:underline cursor-pointer lowercase"
                                  >
                                    clear
                                  </button>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setPropertyFilter("All");
                                  setIsPropertyHeaderMenuOpen(false);
                                }}
                                className={`w-full text-left px-2.5 py-2 rounded-[6px] text-[12.5px] font-medium flex items-center justify-between transition-colors ${
                                  propertyFilter === "All"
                                    ? "bg-[#0e2841] text-white font-semibold"
                                    : "text-[#1A1C1E] hover:bg-[#F8FAFC]"
                                }`}
                              >
                                <span>All Properties</span>
                                <span
                                  className={`text-[11px] ${
                                    propertyFilter === "All"
                                      ? "text-white/80"
                                      : "text-[#64748B]"
                                  }`}
                                >
                                  ({insights.length})
                                </span>
                              </button>
                              {availableProperties.map((p) => {
                                const count = insights.filter(
                                  (i) => i.property === p
                                ).length;
                                const isSelected = propertyFilter === p;
                                return (
                                  <button
                                    key={p}
                                    type="button"
                                    onClick={() => {
                                      setPropertyFilter(p);
                                      setIsPropertyHeaderMenuOpen(false);
                                    }}
                                    className={`w-full text-left px-2.5 py-2 rounded-[6px] text-[12.5px] font-medium flex items-center justify-between transition-colors mt-0.5 ${
                                      isSelected
                                        ? "bg-[#0e2841] text-white font-semibold"
                                        : "text-[#1A1C1E] hover:bg-[#F8FAFC]"
                                    }`}
                                  >
                                    <span className="truncate pr-2">{p}</span>
                                    {count > 0 && (
                                      <span
                                        className={`text-[11px] shrink-0 ${
                                          isSelected
                                            ? "text-white/80"
                                            : "text-[#64748B]"
                                        }`}
                                      >
                                        ({count})
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </>
                        )}
                      </div>
                    </th>
                    <th className="py-3.5 px-3 font-medium text-left whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 select-none whitespace-nowrap">
                        Maintenance insight <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                      </span>
                    </th>
                    <th className="py-3.5 px-3 font-medium text-left whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 select-none whitespace-nowrap">
                        Metric <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                      </span>
                    </th>
                    <th className="py-3.5 px-3 font-medium text-left whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 select-none whitespace-nowrap">
                        Heading <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                      </span>
                    </th>
                    <th className="py-3.5 px-3 font-medium text-left whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 select-none whitespace-nowrap">
                        Insight <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                      </span>
                    </th>
                    <th className="py-3.5 px-3 font-medium text-left whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 select-none whitespace-nowrap">
                        RECOMMENDATION <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                      </span>
                    </th>
                    <th className="py-3.5 px-3 font-medium text-left whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 select-none whitespace-nowrap">
                        PRIORITY <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                      </span>
                    </th>
                    <th className="py-3.5 px-3 font-medium text-left whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 select-none whitespace-nowrap">
                        Owner <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                      </span>
                    </th>
                    <th className="py-3.5 px-3 font-medium text-left whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 select-none whitespace-nowrap">
                        Action <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                      </span>
                    </th>
                    <th className="py-3.5 px-3 font-medium text-left whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 select-none whitespace-nowrap">
                        Notes <img src="/images/household/Vector.png" alt="" aria-hidden="true" width={7} height={4} className="w-[7px] h-[4px] shrink-0 object-contain" />
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="font-['Poppins',sans-serif] text-[12px] font-medium leading-[1.4] tracking-[-0.02em] text-[#1A1C1E]">
                  {filteredInsights.length === 0 ? (
                    <tr>
                      <td
                        colSpan={12}
                        className="py-12 text-center text-[#64748B]"
                      >
                        <p className="text-[15px] font-medium text-[#0e2841] mb-1">
                          No insights found matching the selected filters
                        </p>
                        <p className="text-[13px] text-[#64748B] mb-4">
                          Try adjusting your property, year, or priority
                          filters, or add a new insight.
                        </p>
                        <div className="flex items-center justify-center gap-3">
                          {(propertyFilter !== "All" ||
                            yearFilter !== "All" ||
                            priorityFilter !== "All") && (
                            <button
                              type="button"
                              onClick={() => {
                                setPropertyFilter("All");
                                setYearFilter("All");
                                setPriorityFilter("All");
                              }}
                              className="text-[12.5px] font-medium text-[#0e2841] border border-[#CBD5E1] px-3.5 py-1.5 rounded-[8px] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                            >
                              Reset Filters
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openAddInsightModal()}
                              className="w-[177px] h-[40px] p-[15px] rounded-[8px] bg-[#0E2841] hover:bg-[#163859] font-['Poppins',sans-serif] text-[14px] font-medium leading-none tracking-normal text-white text-center inline-flex items-center justify-center gap-[10px] transition-colors cursor-pointer whitespace-nowrap"
                            >
                              + Add Insight
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredInsights.map((item) => (
                      <tr
                        key={item.id}
                        onClick={() => handleSelectRow(item)}
                        className="transition-colors hover:bg-[#F8FAFC] cursor-pointer group align-middle"
                        title="Click to review / edit this insight in popup"
                      >
                        <td className="py-4 px-3 font-medium text-[12px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E] whitespace-nowrap">
                          {item.fy}
                        </td>
                        <td
                          className="py-4 px-3 font-medium text-[14px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E] min-w-[110px] max-w-[150px]"
                          title={item.screen}
                        >
                          <div className="line-clamp-2">{item.screen}</div>
                        </td>
                        <td
                          className="py-4 px-3 font-medium text-[12px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E] min-w-[120px] max-w-[165px]"
                          title={item.property}
                        >
                          <div className="line-clamp-2">{item.property}</div>
                        </td>
                        <td
                          className="py-4 px-3 font-medium text-[12px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E] min-w-[110px] max-w-[150px]"
                          title={item.maintenanceInsight}
                        >
                          <div className="line-clamp-2">{item.maintenanceInsight}</div>
                        </td>
                        <td
                          className="py-4 px-3 font-medium text-[12px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E] min-w-[110px] max-w-[150px]"
                          title={item.metric}
                        >
                          <div className="line-clamp-2">{item.metric}</div>
                        </td>
                        <td
                          className="py-4 px-3 font-medium text-[12px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E] min-w-[120px] max-w-[165px] group-hover:text-[#07315B] group-hover:underline"
                          title={item.heading}
                        >
                          <div className="line-clamp-2">{item.heading}</div>
                        </td>
                        <td
                          className="py-4 px-3 font-medium text-[12px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E] min-w-[150px] max-w-[200px]"
                          title={item.insight}
                        >
                          <div className="line-clamp-2">{item.insight}</div>
                        </td>
                        <td
                          className="py-4 px-3 font-medium text-[12px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E] min-w-[170px] max-w-[230px]"
                          title={item.recommendation}
                        >
                          <div className="line-clamp-2">{item.recommendation}</div>
                        </td>
                        <td className="py-4 px-3 font-medium text-[12px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E] whitespace-nowrap">
                          {item.priority}
                        </td>
                        <td className="py-4 px-3 font-medium text-[12px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E] whitespace-nowrap">
                          {item.owner}
                        </td>
                        <td className="py-4 px-3 font-medium text-[12px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E] whitespace-nowrap">
                          {item.action}
                        </td>
                        <td
                          className="py-4 px-3 font-medium text-[12px] leading-[1.4] tracking-[-0.02em] text-[#1A1C1E] min-w-[110px] max-w-[160px]"
                          title={item.notes}
                        >
                          <div className="line-clamp-2">{item.notes}</div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ADD / REVIEW INSIGHT & RECOMMENDATION                      */}
      {/* ================================================================= */}
      {isAddInsightOpen && (() => {
        const bannerItem =
          !isNewInsightMode && modalRecordedInsights[currentInsightIndex]
            ? modalRecordedInsights[currentInsightIndex]
            : modalRecordedInsights[modalRecordedInsights.length - 1] || null;
        const bannerScreen = bannerItem?.screen || newInsightScreen || "Portfolio Overview";
        const bannerProperty = bannerItem?.property || newInsightProperty || "Portfolio-Wide";
        const bannerMetric = bannerItem?.metric || newInsightMetric || "Gross Yield";
        const bannerCountLabel =
          modalRecordedInsights.length === 0
            ? "0 of 0"
            : isNewInsightMode
            ? `New of ${modalRecordedInsights.length}`
            : `${currentInsightIndex + 1} of ${modalRecordedInsights.length}`;

        return (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex justify-center items-start sm:items-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-[16px] w-full max-w-[560px] shadow-2xl relative my-auto flex flex-col max-h-[calc(100vh-2rem)] animate-in fade-in zoom-in-95 duration-150 overflow-hidden">
              {/* Top-right Close Button */}
              <button
                type="button"
                onClick={() => setIsAddInsightOpen(false)}
                className="absolute top-4 right-4 sm:top-5 sm:right-5 w-[36px] h-[36px] rounded-full flex items-center justify-center hover:opacity-85 transition-opacity cursor-pointer z-10"
                title="Close"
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

              {/* Modal Header Title */}
              <div className="shrink-0 px-6 sm:px-7 pt-6 sm:pt-7 pb-4 bg-white">
                <h2 className="text-center font-['Poppins',sans-serif] font-bold text-[20px] leading-[100%] tracking-[0] text-[#0E2841] pr-8 sm:pr-0">
                  Add Insight &amp; Recommendation{" "}
                  <span className="ml-1">
                    FY
                    {isNewInsightMode
                      ? newInsightFy || reviewYear
                      : modalRecordedInsights[currentInsightIndex]?.fy ||
                        newInsightFy ||
                        reviewYear}
                  </span>
                </h2>

                {/* Previously Recorded Insights Carousel Banner */}
                <div className="mt-5 bg-[#F4F6FA] rounded-[12px] p-2">
                  <div className="bg-white rounded-[10px] px-3 py-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={handlePrevInsight}
                      disabled={!hasPrevInsight}
                      className="w-[34px] h-[34px] rounded-[8px] bg-white border border-[#EEF1F5] shadow-[0_1px_2px_rgba(0,0,0,0.04)] text-[#0E2841] hover:bg-[#F8FAFC] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      title={
                        hasPrevInsight
                          ? isNewInsightMode
                            ? "Back to last recorded insight"
                            : "Previous recorded insight (← Arrow Left)"
                          : "No previous insight"
                      }
                    >
                      <img
                        src="/images/ui/chevron-left.svg"
                        alt="Previous"
                        width={10}
                        height={16}
                        className="w-[10px] h-[16px] shrink-0 object-contain"
                      />
                    </button>

                    <div className="text-center min-w-0 flex-1 px-1">
                      <p className="font-['Poppins',sans-serif] font-bold text-[18px] leading-[140%] tracking-[-0.02em] text-[#07315B]">
                        Previously Recorded Insights ({bannerCountLabel})
                      </p>
                      <p className="font-['Poppins',sans-serif] font-medium text-[10px] leading-[140%] tracking-[-0.02em] text-[#07315B] mt-0.5 truncate">
                        <span>Screen: {bannerScreen}</span>
                        <span className="ml-2.5">Property: {bannerProperty}</span>
                      </p>
                      <p className="font-['Poppins',sans-serif] font-medium text-[10px] leading-[140%] tracking-[-0.02em] text-[#07315B] truncate">
                        Metric: {bannerMetric}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleNextInsight}
                      disabled={
                        !hasNextInsight &&
                        !(!isNewInsightMode && currentInsightIndex === modalRecordedInsights.length - 1)
                      }
                      className="w-[34px] h-[34px] rounded-[8px] bg-white border border-[#EEF1F5] shadow-[0_1px_2px_rgba(0,0,0,0.04)] text-[#0E2841] hover:bg-[#F8FAFC] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      title={
                        currentInsightIndex < modalRecordedInsights.length - 1
                          ? "Next recorded insight (→ Arrow Right)"
                          : currentInsightIndex === modalRecordedInsights.length - 1
                          ? "Go to new insight form"
                          : "At latest entry"
                      }
                    >
                      <img
                        src="/images/ui/chevron-right.svg"
                        alt="Next"
                        width={10}
                        height={16}
                        className="w-[10px] h-[16px] shrink-0 object-contain"
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Form wrapping scrollable body and bottom Save CTA */}
              <form
                id="insightForm"
                onSubmit={handleAddInsightSubmit}
                className="flex flex-col flex-1 overflow-hidden"
              >
                <div className="overflow-y-auto px-6 sm:px-7 pt-1 pb-5 space-y-4 flex-1">
                  {/* Row 1: Screen & Property */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] text-[#1A1C1E] mb-2">
                        Screen
                      </label>
                      <input
                        type="text"
                        value={newInsightScreen}
                        onChange={(e) => setNewInsightScreen(e.target.value)}
                        placeholder="Portfolio Overview"
                        className="w-full h-[48px] px-[12px] py-[10px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] placeholder:text-[#BCBCBC] focus:outline-none transition-colors"
                      />
                    </div>

                    <div>
                      <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] text-[#1A1C1E] mb-2">
                        Property
                      </label>
                      <div className="relative">
                        <select
                          value={newInsightProperty}
                          onChange={(e) => setNewInsightProperty(e.target.value)}
                          className={`w-full h-[48px] pl-[12px] pr-9 py-[10px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] appearance-none focus:outline-none transition-colors cursor-pointer ${
                            !newInsightProperty ? "!text-[#BCBCBC]" : ""
                          }`}
                        >
                          <option value="">Please select</option>
                          <option value="Portfolio-Wide">Portfolio-Wide</option>
                          {propertiesList
                            .filter((p) => p.id !== "empty-prop")
                            .map((p) => (
                              <option key={p.id} value={p.address}>
                                {p.address}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Metric */}
                  <div>
                    <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] text-[#1A1C1E] mb-2">
                      Metric
                    </label>
                    <input
                      type="text"
                      list="insight-metric-options"
                      value={newInsightMetric}
                      onChange={(e) => setNewInsightMetric(e.target.value)}
                      placeholder="Gross Yield"
                      className="w-full h-[48px] px-[12px] py-[10px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] placeholder:text-[#BCBCBC] focus:outline-none transition-colors"
                    />
                    <datalist id="insight-metric-options">
                      <option value="Gross Yield" />
                      <option value="Net Yield" />
                      <option value="Total Property Return" />
                      <option value="Rental Income" />
                      <option value="Rental Yield" />
                      <option value="Valuation" />
                      <option value="Capital Growth" />
                      <option value="Operating Expenses" />
                      <option value="Debt & Refinancing" />
                      <option value="Cash Flow" />
                      <option value="Equity & LVR" />
                      <option value="Portfolio Performance" />
                      <option value="Future Outlook" />
                    </datalist>
                  </div>

                  {/* Row 3: Management Insight & Priority */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] text-[#1A1C1E] mb-2">
                        Management Insight
                      </label>
                      <button
                        type="button"
                        onClick={() => setNewInsightManagement((prev) => !prev)}
                        className="input-global w-full h-[48px] px-[12px] py-[10px] rounded-[12px] flex items-center gap-[9.55px] text-left cursor-pointer transition-colors"
                      >
                        <span
                          className={`w-[18px] h-[18px] rounded-[4px] flex items-center justify-center shrink-0 transition-colors ${
                            newInsightManagement
                              ? "bg-[#0E2841] text-white"
                              : "bg-white border border-[#CBD5E1]"
                          }`}
                        >
                          {newInsightManagement && (
                            <Check className="w-3 h-3 stroke-[3]" />
                          )}
                        </span>
                        <span className="font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] text-[#BCBCBC]">
                          Add
                        </span>
                      </button>
                    </div>

                    <div>
                      <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] text-[#1A1C1E] mb-2">
                        Priority
                      </label>
                      <div className="relative">
                        <select
                          value={newInsightPriority}
                          onChange={(e) =>
                            setNewInsightPriority(
                              e.target.value as "High" | "Medium" | "Low"
                            )
                          }
                          className="w-full h-[48px] pl-[12px] pr-9 py-[10px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] appearance-none focus:outline-none transition-colors cursor-pointer"
                        >
                          <option value="High">High</option>
                          <option value="Medium">Medium</option>
                          <option value="Low">Low</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Row 4: Title */}
                  <div>
                    <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] text-[#1A1C1E] mb-2">
                      Title
                    </label>
                    <input
                      type="text"
                      required
                      value={newInsightHeading}
                      onChange={(e) => setNewInsightHeading(e.target.value)}
                      placeholder="e.g. Fixed Rate Rollover & Retention Review"
                      className="w-full h-[48px] px-[12px] py-[10px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] placeholder:text-[#BCBCBC] focus:outline-none transition-colors"
                    />
                  </div>

                  {/* Row 5: Observation */}
                  <div>
                    <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] text-[#1A1C1E] mb-2">
                      Observation
                    </label>
                    <input
                      type="text"
                      value={newInsightObservation}
                      onChange={(e) => setNewInsightObservation(e.target.value)}
                      placeholder="e.g. Fixed Rate Rollover & Retention Review"
                      className="w-full h-[48px] px-[12px] py-[10px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] placeholder:text-[#BCBCBC] focus:outline-none transition-colors"
                    />
                  </div>

                  {/* Row 6: Strategic Recommendation */}
                  <div>
                    <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] text-[#1A1C1E] mb-2">
                      Strategic Recommendation
                    </label>
                    <textarea
                      rows={3}
                      value={newInsightRecommendation}
                      onChange={(e) => setNewInsightRecommendation(e.target.value)}
                      placeholder="e.g. Fixed Rate Rollover & Retention Review"
                      className="w-full min-h-[76px] px-[12px] py-[10px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[1.4] tracking-[0] placeholder:text-[#BCBCBC] focus:outline-none transition-colors resize-none"
                    />
                  </div>

                  {/* Row 7: Potential Strategic Outcome */}
                  <div>
                    <label className="block font-['Poppins',sans-serif] font-medium text-[15px] leading-[100%] tracking-[0] text-[#1A1C1E] mb-2">
                      Potential Strategic Outcome
                    </label>
                    <textarea
                      rows={3}
                      value={newInsightNotes}
                      onChange={(e) => setNewInsightNotes(e.target.value)}
                      placeholder="e.g. Fixed Rate Rollover & Retention Review"
                      className="w-full min-h-[76px] px-[12px] py-[10px] rounded-[12px] font-['Poppins',sans-serif] font-medium text-[15px] leading-[1.4] tracking-[0] placeholder:text-[#BCBCBC] focus:outline-none transition-colors resize-none"
                    />
                  </div>
                </div>

                {/* Modal Footer with Centered Navy Save Button */}
                <div className="shrink-0 px-6 sm:px-7 pt-2 pb-6 bg-white flex flex-col items-center gap-2.5">
                  {insightSaveMsg && (
                    <span
                      className={`text-[12.5px] font-medium ${
                        insightSaveMsg.includes("Failed") ||
                        insightSaveMsg.includes("Please")
                          ? "text-[#DC2626]"
                          : "text-[#18794E]"
                      }`}
                    >
                      {insightSaveMsg}
                    </span>
                  )}

                  {canEdit ? (
                    <button
                      type="submit"
                      disabled={isSubmittingInsight}
                      className="bg-[#0E2841] hover:bg-[#163859] disabled:opacity-50 disabled:cursor-not-allowed text-white h-[48px] w-full max-w-[320px] rounded-[8px] font-['Poppins',sans-serif] text-[14.5px] font-semibold transition-colors cursor-pointer shadow-xs flex items-center justify-center gap-2"
                    >
                      {isSubmittingInsight ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <span>Save</span>
                      )}
                    </button>
                  ) : (
                    <span className="text-[12.5px] text-[#64748B] italic py-2">
                      Read-only report mode
                    </span>
                  )}

                  {editingInsightId && canEdit && (
                    <div className="flex items-center gap-4 text-[12px] font-medium">
                      <button
                        type="button"
                        onClick={() => openAddInsightModal()}
                        className="text-[#0E2841] hover:underline cursor-pointer"
                      >
                        + Add New Insight
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteCurrentInsight}
                        className="text-red-600 hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <DeleteIcon className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* ================================================================= */}
      {/* CUSTOMER ACKNOWLEDGMENT POP-UP MODAL                              */}
      {/* ================================================================= */}
      {showComplianceModal && (
        <div className="fixed inset-0 z-[100] bg-[#0B233A]/70 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="relative bg-white rounded-[16px] w-full max-w-[588px] sm:w-[588px] shadow-[0px_1px_11px_-1px_rgba(11,99,96,0.13)] border border-[#E9E9E9] px-[28px] pt-[34px] pb-[28px] animate-in fade-in zoom-in-95 duration-200">
            {/* Top-Right Close Button */}
            <button
              type="button"
              onClick={onBack}
              aria-label="Close modal"
              className="absolute top-[16px] right-[16px] w-[34px] h-[34px] rounded-full flex items-center justify-center cursor-pointer transition-opacity hover:opacity-90"
            >
              <img
                src="/images/ui/modal-close.svg"
                alt="Close"
                width={34}
                height={34}
                className="w-[34px] h-[34px]"
              />
            </button>

            {/* Header */}
            <div className="text-center mb-[24px] px-6">
              <h2 className="font-['Poppins',sans-serif] font-bold text-[20px] leading-none tracking-normal text-[#0E2841] capitalize">
                Customer Acknowledgment
              </h2>
              <p className="font-['Poppins',sans-serif] font-medium text-[12px] leading-none tracking-normal text-[#4F5458] capitalize mt-[12px]">
                Must be formally presented to {householdName || "The Harrison Family"} prior to advice execution.
              </p>
            </div>

            {/* Report Summary Card (#F0F4F8) */}
            <div className="w-full bg-[#F0F4F8] rounded-[8.24px] px-[12px] py-[10px] space-y-[10px] mb-[24px]">
              <div className="flex items-center gap-[14px]">
                <div className="w-[42px] h-[42px] rounded-full bg-white shadow-[0_2px_8px_rgba(14,40,65,0.08)] flex items-center justify-center shrink-0">
                  <img
                    src="/images/ui/report-cycle-green.svg"
                    alt=""
                    width={24}
                    height={24}
                    className="w-[24px] h-[24px]"
                  />
                </div>
                <p className="font-['Poppins',sans-serif] text-[18px] leading-[1.9] tracking-[-0.02em] text-[#0E2841] truncate">
                  <span className="font-bold">Report: </span>
                  <span className="font-semibold text-[#07315B]">
                    FY {String(reviewYear || "2026").replace(/^FY\s*/i, "")} Annual Report
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-[14px]">
                <div className="w-[42px] h-[42px] rounded-full bg-white shadow-[0_2px_8px_rgba(14,40,65,0.08)] flex items-center justify-center shrink-0">
                  <img
                    src="/images/ui/report-value-purple.svg"
                    alt=""
                    width={24}
                    height={24}
                    className="w-[24px] h-[24px]"
                  />
                </div>
                <p className="font-['Poppins',sans-serif] text-[18px] leading-[1.9] tracking-[-0.02em] text-[#0E2841] truncate">
                  <span className="font-bold">Report Value : </span>
                  <span className="font-semibold text-[#07315B]">
                    ${Math.round(portfolioStats.totalVal || 0).toLocaleString()}
                  </span>
                </p>
              </div>
            </div>

            {/* Navy Important Notice Container (#07315B) */}
            <div className="w-full bg-[#07315B] border-[1.19px] border-[#DEDEDE] rounded-[12px] px-[18px] py-[18px] max-h-[280px] overflow-y-auto mb-[24px]">
              <p className="font-['Poppins',sans-serif] font-medium text-[15px] leading-[1.55] tracking-normal text-[#E2E8F0]">
                {complianceSettings.notice}
              </p>
            </div>

            {/* Footer Action Buttons */}
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={onBack}
                className="w-[149px] h-[50px] rounded-[8px] bg-[#F30000] hover:bg-[#d90000] font-['Poppins',sans-serif] font-semibold text-[14px] leading-none tracking-normal text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingCompliance}
                onClick={handleAcknowledgeCompliance}
                className="w-full sm:w-[278px] h-[50px] rounded-[8px] bg-[#0E2841] hover:bg-[#163859] disabled:opacity-60 disabled:cursor-not-allowed font-['Poppins',sans-serif] font-semibold text-[14px] leading-none tracking-normal text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                {isSavingCompliance ? "Loading Report..." : "Access Full Report"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
