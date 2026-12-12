import { useState, useEffect, useCallback } from "react";
import CmsApi, { getCmsApiErrorMessage } from "../services/CmsApi.js";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * Converts a chart month label (e.g. "Apr-25") to HTML month input value ("2025-04").
 */
export function chartMonthToInputValue(chartMonth) {
  if (!chartMonth || typeof chartMonth !== "string") return "2025-04";
  const [mon, yr] = chartMonth.split("-");
  const monthIdx = SHORT_MONTHS.indexOf(mon);
  if (monthIdx === -1 || !yr) return "2025-04";
  const fullYear = yr.length === 2 ? `20${yr}` : yr;
  const monthNum = String(monthIdx + 1).padStart(2, "0");
  return `${fullYear}-${monthNum}`;
}

/**
 * Converts HTML month input value ("2025-04") to chart month label ("Apr-25").
 */
export function inputValueToChartMonth(inputVal) {
  if (!inputVal || !/^\d{4}-\d{2}$/.test(inputVal)) return null;
  const [yearStr, monthStr] = inputVal.split("-");
  const monthIdx = Number(monthStr) - 1;
  if (monthIdx < 0 || monthIdx > 11) return null;
  return `${SHORT_MONTHS[monthIdx]}-${yearStr.slice(-2)}`;
}

/**
 * Fetches and mutates CMS defect metrics for a category ("MAN_RELATED" or "TOTAL_DEFECTS")
 * directly against the backend APIs (no localStorage or static mock fallback).
 */
export function useCmsCategoryMetrics(category, financialYear, setFinancialYear) {
  const [inHouseData, setInHouseData] = useState([]);
  const [customerComplaintsData, setCustomerComplaintsData] = useState([]);
  const [financialYears, setFinancialYears] = useState([]);
  const [summaryBreakdown, setSummaryBreakdown] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchAll = useCallback(
    async (signal, showSpinner = true) => {
      if (showSpinner) {
        await Promise.resolve();
        if (signal?.aborted) return;
        setLoading(true);
      }
      setError("");
      try {
        const listFn =
          category === "MAN_RELATED"
            ? CmsApi.getManRelatedDefects
            : CmsApi.getTotalDefects;

        const [yearsRes, metricsRes, summaryRes] = await Promise.all([
          CmsApi.getFinancialYears(signal ? { signal } : {}),
          listFn(
            {
              financial_year: financialYear,
              include_empty_months: true,
            },
            signal ? { signal } : {}
          ),
          CmsApi.getDefectMetricsSummary(
            {
              financial_year: financialYear,
              defect_category: category,
            },
            signal ? { signal } : {}
          ),
        ]);

        if (signal?.aborted) return;

        const apiYears = Array.isArray(yearsRes?.financialYears)
          ? yearsRes.financialYears
          : Array.isArray(metricsRes?.availableFinancialYears)
            ? metricsRes.availableFinancialYears
            : [];

        const mergedYears = Array.from(
          new Set([...apiYears, financialYear].filter(Boolean))
        ).sort((a, b) => b.localeCompare(a));

        setFinancialYears(mergedYears);
        setInHouseData(
          Array.isArray(metricsRes?.inHouseRejection)
            ? metricsRes.inHouseRejection
            : []
        );
        setCustomerComplaintsData(
          Array.isArray(metricsRes?.customerComplaints)
            ? metricsRes.customerComplaints
            : []
        );
        setSummaryBreakdown(
          Array.isArray(summaryRes?.breakdown) ? summaryRes.breakdown : []
        );
      } catch (err) {
        if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
          return;
        }
        setError(getCmsApiErrorMessage(err));
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [category, financialYear]
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        fetchAll(controller.signal);
      }
    });
    return () => controller.abort();
  }, [fetchAll]);

  const saveMonthMetric = useCallback(
    async (defectType, { month, target, actual, metricId }) => {
      const payload = {
        defectType,
        financialYear,
        recordMonth: month,
        targetValue: target,
        actualValue: actual,
      };

      let saved;
      if (metricId != null) {
        saved = await CmsApi.updateDefectMetric(metricId, {
          targetValue: target,
          actualValue: actual,
        });
      } else if (category === "MAN_RELATED") {
        saved = await CmsApi.upsertManRelatedDefect(payload);
      } else {
        saved = await CmsApi.upsertTotalDefect(payload);
      }

      if (saved?.financialYear && saved.financialYear !== financialYear && setFinancialYear) {
        setFinancialYear(saved.financialYear);
      } else {
        await fetchAll();
      }
      return saved;
    },
    [category, financialYear, setFinancialYear, fetchAll]
  );

  const deleteMonthMetric = useCallback(
    async (metricId) => {
      if (metricId == null) return;
      await CmsApi.deleteDefectMetric(metricId);
      await fetchAll();
    },
    [fetchAll]
  );

  return {
    inHouseData,
    customerComplaintsData,
    financialYears,
    summaryBreakdown,
    loading,
    error,
    refresh: () => fetchAll(),
    saveMonthMetric,
    deleteMonthMetric,
  };
}
