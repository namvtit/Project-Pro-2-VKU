/**
 * ============================================================================
 * Nutrition & Tracking — Merged Calorie Tracker + Nutrition Analytics
 * ============================================================================
 *
 * Phase 1.3: Combines Calorie Tracker (input) and Nutrition Analytics (output)
 *            into a single page with tabbed interface.
 *
 * Phase 2.E: Meal Planner → Calorie Tracker
 *            Shows "Log Planned Meal" quick-action buttons for today's
 *            planned meals from the Meal Planner.
 *
 * Phase 2.F: Calorie Tracker → Nutrition Analytics
 *            Real-time reactive connection — logging food immediately
 *            updates the 7-day analytics charts below.
 *
 * Layout: Tabbed interface
 *   Tab 1: "Today's Log" — food logging (manual + photo + planned meals)
 *   Tab 2: "7-Day Analytics" — charts and breakdown table
 *
 * State: Uses Zustand store for all calorie entries and planned meals.
 * ============================================================================
 */

import React, { useState, useRef, useMemo, useEffect } from "react";
import Card from "components/card";
import LineChart from "components/charts/LineChart";
import BarChart from "components/charts/BarChart";
import useAppStore from "store/useAppStore";
import {
  useTranslation,
  translateRecipeName,
  translateMealType,
  translateDay,
} from "i18n/translations";
import { analyzeHybridFood, analyzeCloudFood, dishEntry } from "services/hybridFood.service";
import api from "services/api";
import { Link } from "react-router-dom";
import {
  MdOutlineLocalFireDepartment,
  MdOutlineCameraAlt,
  MdOutlineCloudUpload,
  MdOutlineAdd,
  MdClose,
  MdOutlineDelete,
  MdOutlineFileDownload,
  MdOutlineCalendarMonth,
  MdOutlineBarChart,
  MdOutlineFitnessCenter,
  MdOutlineTrackChanges,
  MdOutlinePlayArrow,
  MdOutlineAutoAwesome,
} from "react-icons/md";

// ─── Date Helpers ──────────────────────────────────────────────────────────
const formatDate = (date) => {
  const d = date instanceof Date ? date : new Date(date);
  return d.toLocaleDateString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
  });
};

const toInputDate = (date) => {
  const d = date instanceof Date ? date : new Date(date);
  return d.toISOString().split("T")[0];
};

const MEAL_TYPES = ["Breakfast", "Lunch", "Dinner", "Snack"];

const EMPTY_FORM = {
  mealType: "Breakfast",
  foodName: "",
  quantity: "",
  unit: "serving",
  calories: "",
  protein: "",
  carbs: "",
  fat: "",
};

const NutritionTracking = () => {
  const { t, language } = useTranslation();
  const today = new Date();
  const [activeTab, setActiveTab] = useState("log"); // "log" | "analytics"
  const [selectedDate, setSelectedDate] = useState(toInputDate(today));
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [photoPreview, setPhotoPreview] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [loggedPlannedMeals, setLoggedPlannedMeals] = useState(new Set());
  const photoInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [scanFile, setScanFile] = useState(null);
  const [scan, setScan] = useState(null);
  const [scanError, setScanError] = useState("");
  const [diaryError, setDiaryError] = useState("");
  const [exportStatus, setExportStatus] = useState("idle");
  const diarySyncError = useAppStore((state) => state.diarySyncError);
  useEffect(() => () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  useEffect(() => {
    if (exportStatus !== "success") return;
    const timer = window.setTimeout(() => setExportStatus("idle"), 5000);
    return () => window.clearTimeout(timer);
  }, [exportStatus]);

  const exportFhir = async () => {
    setExportStatus("loading");
    try {
      const file = await api.get("/export/fhir", { responseType: "blob" });
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = "nutrition-fhir-bundle.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportStatus("success");
    } catch {
      setExportStatus("error");
    }
  };

  // ─── Read from global Zustand store ──────────────────────────────────────
  // BUG FIX: Only subscribe to RAW state (primitives/collections), NOT
  // store methods that return new objects/arrays — those cause infinite
  // re-render loops because Zustand uses reference equality on selectors.
  const calorieEntries = useAppStore((s) => s.calorieEntries);
  const addCalorieEntry = useAppStore((s) => s.addCalorieEntry);
  const removeCalorieEntry = useAppStore((s) => s.removeCalorieEntry);
  const logPlannedMeal = useAppStore((s) => s.logPlannedMeal);
  const calorieGoals = useAppStore((s) => s.calorieGoals);
  const weeklyPlan = useAppStore((s) => s.weeklyPlan);

  // Phase 2.E: Compute today's planned meals via useMemo (not selector)
  const todayPlannedMeals = useMemo(() => {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const dayKey = days[new Date().getDay()];
    const meals = [];
    MEAL_TYPES.forEach((mt) => {
      const slot = weeklyPlan[`${dayKey}-${mt}`];
      if (slot) meals.push({ ...slot, mealType: mt, dayKey });
    });
    return meals;
  }, [weeklyPlan]);

  // Phase 2.F: Compute 7-day analytics via useMemo (not selector)
  const analytics = useMemo(() => {
    const entries = calorieEntries;
    const today = new Date();
    const labels = [];
    const calorieData = [];
    const proteinData = [];
    const carbsData = [];
    const fatData = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      const rawDay = d.toLocaleDateString("en-US", { weekday: "short" });
      labels.push(translateDay(rawDay, language));

      const dayEntries = entries.filter((e) => e.date === dateStr);
      const totals = dayEntries.reduce(
        (acc, e) => ({
          calories: acc.calories + (Number(e.calories) || 0),
          protein: acc.protein + (Number(e.protein) || 0),
          carbs: acc.carbs + (Number(e.carbs) || 0),
          fat: acc.fat + (Number(e.fat) || 0),
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 }
      );

      calorieData.push(totals.calories);
      proteinData.push(totals.protein);
      carbsData.push(totals.carbs);
      fatData.push(totals.fat);
    }

    return { labels, calorieData, proteinData, carbsData, fatData };
  }, [calorieEntries, language]);

  // ─── Computed values ─────────────────────────────────────────────────────
  const dayEntries = calorieEntries.filter((e) => e.date === selectedDate);

  const totals = dayEntries.reduce(
    (acc, e) => ({
      calories: acc.calories + (Number(e.calories) || 0),
      protein: acc.protein + (Number(e.protein) || 0),
      carbs: acc.carbs + (Number(e.carbs) || 0),
      fat: acc.fat + (Number(e.fat) || 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  const caloriesRemaining = Math.max(0, calorieGoals.calories - totals.calories);
  const caloriePercent = Math.min(
    100,
    Math.round((totals.calories / calorieGoals.calories) * 100)
  );

  // ─── Analytics chart data (Phase 2.F: reactive to calorie entries) ──────
  const calorieLineChartData = useMemo(
    () => [
      {
        name: language === "vi" ? "Calo" : "Calories",
        data: analytics.calorieData,
      },
      {
        name: language === "vi" ? "Mục tiêu" : "Goal",
        data: Array(7).fill(calorieGoals.calories),
      },
    ],
    [analytics.calorieData, calorieGoals.calories, language]
  );

  const calorieLineChartOptions = useMemo(
    () => ({
      chart: {
        toolbar: { show: false },
        type: "line",
        fontFamily: "Plus Jakarta Sans, DM Sans, sans-serif",
      },
      colors: ["#4A7C59", "#D5CEC2"],
      stroke: {
        curve: "smooth",
        width: [3, 2],
        dashArray: [0, 6],
      },
      markers: {
        size: 4,
        colors: ["#4A7C59"],
        strokeColors: "#fff",
        strokeWidth: 2,
      },
      xaxis: {
        categories: analytics.labels,
        labels: { style: { colors: "#736B60", fontSize: "12px" } },
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: {
        labels: {
          style: { colors: "#736B60", fontSize: "12px" },
          formatter: (v) => `${v} kcal`,
        },
      },
      grid: {
        borderColor: "#E6E1D8",
        strokeDashArray: 5,
        yaxis: { lines: { show: true } },
        xaxis: { lines: { show: false } },
      },
      tooltip: {
        theme: "dark",
        y: { formatter: (v) => `${v} kcal` },
      },
      legend: {
        show: true,
        position: "top",
        labels: { colors: "#736B60" },
      },
    }),
    [analytics.labels]
  );

  const macroBarChartData = useMemo(
    () => [
      {
        name: language === "vi" ? "Chất đạm" : "Protein",
        data: analytics.proteinData,
      },
      {
        name: language === "vi" ? "Tinh bột" : "Carbs",
        data: analytics.carbsData,
      },
      {
        name: language === "vi" ? "Chất béo" : "Fat",
        data: analytics.fatData,
      },
    ],
    [analytics.proteinData, analytics.carbsData, analytics.fatData, language]
  );

  const macroBarChartOptions = useMemo(
    () => ({
      chart: {
        toolbar: { show: false },
        stacked: false,
        fontFamily: "Plus Jakarta Sans, DM Sans, sans-serif",
      },
      colors: ["#4A7C59", "#D99B26", "#DF7540"],
      plotOptions: {
        bar: { borderRadius: 6, columnWidth: "55%" },
      },
      xaxis: {
        categories: analytics.labels,
        labels: { style: { colors: "#736B60", fontSize: "12px" } },
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: {
        labels: {
          style: { colors: "#736B60", fontSize: "12px" },
          formatter: (v) => `${v}g`,
        },
      },
      grid: {
        borderColor: "#E6E1D8",
        strokeDashArray: 5,
        yaxis: { lines: { show: true } },
        xaxis: { lines: { show: false } },
      },
      tooltip: {
        theme: "dark",
        y: { formatter: (v) => `${v}g` },
      },
      legend: {
        show: true,
        position: "top",
        labels: { colors: "#736B60" },
      },
    }),
    [analytics.labels]
  );

  // ─── Summary stats for analytics ────────────────────────────────────────
  const analyticsSummary = useMemo(() => {
    const calData = analytics.calorieData;
    const total = calData.reduce((a, b) => a + b, 0);
    const days = calData.filter((c) => c > 0).length || 1;
    const avgCalories = Math.round(total / days);
    const avgProtein = Math.round(
      analytics.proteinData.reduce((a, b) => a + b, 0) / days
    );
    const goalDays = calData.filter((c) => c > 0 && c <= calorieGoals.calories).length;
    const totalTrackedDays = calData.filter((c) => c > 0).length;
    const goalCompliance =
      totalTrackedDays > 0 ? Math.round((goalDays / totalTrackedDays) * 100) : 0;
    return { avgCalories, avgProtein, goalCompliance };
  }, [analytics, calorieGoals.calories]);

  // ─── Form Handlers ──────────────────────────────────────────────────────
  const validate = () => {
    const errs = {};
    if (!form.foodName.trim())
      errs.foodName =
        language === "vi" ? "Vui lòng nhập tên món ăn" : "Food name is required";
    if (!form.quantity || isNaN(form.quantity) || Number(form.quantity) <= 0)
      errs.quantity =
        language === "vi" ? "Nhập số lượng hợp lệ" : "Enter a valid quantity";
    if (!form.calories || !Number.isFinite(Number(form.calories)) || Number(form.calories) < 0 || Number(form.calories) > 10000)
      errs.calories =
        language === "vi" ? "Nhập số calo hợp lệ" : "Enter valid calories";
    for (const macro of ["protein", "carbs", "fat"]) {
      const amount = Number(form[macro]);
      if (!Number.isFinite(amount) || amount < 0 || amount > 10000) {
        errs.calories = language === "vi" ? "Nhập giá trị dinh dưỡng hợp lệ" : "Enter valid nutrition values";
      }
    }
    return errs;
  };

  const handleAddEntry = (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    const newEntry = {
      date: selectedDate,
      mealType: form.mealType,
      foodName: form.foodName,
      quantity: Number(form.quantity),
      unit: form.unit,
      calories: Number(form.calories),
      protein: Number(form.protein) || 0,
      carbs: Number(form.carbs) || 0,
      fat: Number(form.fat) || 0,
      fromPhoto: !!photoPreview,
    };
    try {
      addCalorieEntry(newEntry);
      setDiaryError("");
    } catch {
      setDiaryError("Could not save this entry on this device.");
      return;
    }
    clearScan();
    setForm(EMPTY_FORM);
    setErrors({});
  };

  const handleDeleteEntry = (id) => {
    try {
      removeCalorieEntry(id);
      setDiaryError("");
    } catch {
      setDiaryError("Could not remove the entry from this device.");
    }
  };

  /**
   * Phase 2.E: Log a planned meal from the Meal Planner instantly.
   * One-click action that logs the meal's predefined nutritional data.
   */
  const handleLogPlannedMeal = (meal) => {
    try {
      logPlannedMeal(meal);
      setLoggedPlannedMeals((prev) => new Set([...prev, `${meal.dayKey}-${meal.mealType}`]));
      setDiaryError("");
    } catch {
      setDiaryError("Could not save the planned meal on this device.");
    }
  };

  const [detectedDishes, setDetectedDishes] = useState([]);
  const [showDetectedModal, setShowDetectedModal] = useState(false);
  const assignMeal = useAppStore((s) => s.assignMeal);

  const clearScan = () => {
    setPhotoPreview(null);
    setScanFile(null);
    setScan(null);
    setScanError("");
    setShowDetectedModal(false);
  };

  const showResult = (result, final = true) => {
    setScan(result);
    const dishes = result?.dishes || [];
    setDetectedDishes(dishes);
    if (final) setShowDetectedModal(dishes.length > 1);
    if (dishes.length === 1) {
      const entry = dishEntry(dishes[0], selectedDate);
      delete entry.date;
      delete entry.fromPhoto;
      setForm(Object.fromEntries(Object.entries(entry).map(([key, value]) => [key, String(value)])));
    }
    if (final) setScanError(result?.cloudError || (dishes.length ? "" : "No food identified. You can log the meal manually."));
  };

  const runScan = async (file, cloud = false) => {
    if (!file || isAnalyzing) return;
    setIsAnalyzing(true);
    setScanError("");
    try {
      const result = cloud ? await analyzeCloudFood(file, "vietnamese-meal") :
        await analyzeHybridFood(file, (edge) => showResult(edge, false));
      if (!result?.dishes?.length && cloud) {
        setScanError("Cloud analysis found no dishes. You can review the previous result.");
      } else showResult(result);
    } catch (error) {
      setScanError(error.error || error.message || "Photo analysis failed.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handlePhotoUpload = (file) => {
    if (!file?.type.startsWith("image/") || isAnalyzing) return;
    setForm(EMPTY_FORM);
    setScan(null);
    setScanFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    void runScan(file);
  };

  const handleLogDetectedDishes = () => {
    const day = new Date(`${selectedDate}T12:00:00`);
    const dayKey = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day.getDay()];
    const grouped = {};
    for (const dish of detectedDishes) {
      const entry = dishEntry(dish, selectedDate);
      try {
        addCalorieEntry(entry);
      } catch {
        setDiaryError("Could not save all dishes on this device.");
        clearScan();
        return;
      }
      (grouped[entry.mealType] ??= []).push({
        customName: entry.foodName, calories: entry.calories,
        protein: entry.protein, carbs: entry.carbs, fat: entry.fat,
      });
    }
    for (const [mealType, dishes] of Object.entries(grouped)) {
      const key = `${dayKey}-${mealType}`;
      assignMeal(key, [...(weeklyPlan[key]?.dishes || []), ...dishes]);
    }
    setForm(EMPTY_FORM);
    clearScan();
  };

  const mealTypeColor = {
    Breakfast: "bg-amber-50 text-amber-600",
    Lunch: "bg-blue-50 text-blue-600",
    Dinner: "bg-brand-50 text-brand-600",
    Snack: "bg-green-50 text-green-600",
  };

  const macroBar = (label, current, goal, color) => {
    const pct = Math.min(100, Math.round((current / goal) * 100));
    return (
      <div className="mb-3">
        <div className="mb-1 flex justify-between text-xs font-medium text-gray-600 dark:text-gray-400">
          <span>{label}</span>
          <span>
            {current}g &nbsp;<span className="text-gray-400">({pct}%)</span>
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-navy-700">
          <div
            className={`h-2 rounded-full transition-all ${color}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  };

  // Filter today's planned meals that haven't been logged yet
  const unloggedPlannedMeals = todayPlannedMeals.filter(
    (m) => !loggedPlannedMeals.has(`${m.dayKey}-${m.mealType}`)
  );

  return (
    <div>
      {/* ─── Header ──────────────────────────────────────────────────────── */}
      <div className="mt-3 mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-700 dark:text-white">
            {t.pages.nutrition.title}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {t.pages.nutrition.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <label htmlFor="nutrition-date" className="text-sm font-medium text-gray-600 dark:text-gray-400">
              {language === "vi" ? "Ngày:" : "Date:"}
            </label>
            <input
              id="nutrition-date"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none transition focus:border-brand-500 dark:border-white/10 dark:bg-navy-700 dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={exportFhir}
            disabled={exportStatus === "loading"}
            className="inline-flex items-center gap-2 rounded-xl border border-brand-500 px-3 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-50 disabled:opacity-60 dark:border-brand-300 dark:text-white dark:hover:bg-white/10"
          >
            <MdOutlineFileDownload aria-hidden="true" className="h-5 w-5" />
            Export HL7 FHIR (.json)
          </button>
        </div>
      </div>

      <div role="status" className="mb-3 text-sm text-brand-700 empty:hidden dark:text-brand-300">
        {exportStatus === "loading" && (language === "vi" ? "Đang chuẩn bị tệp FHIR…" : "Preparing FHIR download…")}
        {exportStatus === "success" && (language === "vi" ? "Đã bắt đầu tải tệp FHIR." : "FHIR download started.")}
      </div>
      {exportStatus === "error" && (
        <p role="alert" className="mb-3 text-sm text-red-600">
          {language === "vi" ? "Không thể tải tệp FHIR. Vui lòng thử lại." : "Could not download the FHIR file. Please try again."}
        </p>
      )}

      {/* ─── Tab Navigation ──────────────────────────────────────────────── */}
      <div className="mb-5 flex gap-2">
        <button
          onClick={() => setActiveTab("log")}
          className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition ${
            activeTab === "log"
              ? "bg-brand-500 text-white shadow-md"
              : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-navy-700 dark:text-white dark:hover:bg-navy-600"
          }`}
        >
          <MdOutlineLocalFireDepartment className="h-4 w-4" />
          {t.pages.nutrition.tabLog}
        </button>
        <button
          onClick={() => setActiveTab("analytics")}
          className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition ${
            activeTab === "analytics"
              ? "bg-brand-500 text-white shadow-md"
              : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-navy-700 dark:text-white dark:hover:bg-navy-600"
          }`}
        >
          <MdOutlineBarChart className="h-4 w-4" />
          {t.pages.nutrition.tabAnalytics}
        </button>
      </div>

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: TODAY'S LOG                                                  */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === "log" && (
        <>
          {/* ─── Phase 2.E: Log Planned Meals Quick Actions ──────────────── */}
          {unloggedPlannedMeals.length > 0 && (
            <Card extra="mb-5 p-5">
              <div className="mb-3 flex items-center gap-2">
                <MdOutlineCalendarMonth className="h-5 w-5 text-brand-500" />
                <h2 className="text-base font-bold text-navy-700 dark:text-white">
                  {language === "vi"
                    ? "Bữa ăn đã lên lịch hôm nay"
                    : "Today's Planned Meals"}
                </h2>
                <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-500">
                  {language === "vi" ? "Từ Kế hoạch bữa ăn" : "From Meal Planner"}
                </span>
              </div>
              <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">
                {language === "vi"
                  ? "Nhấn một chạm để ghi nhận nhanh lượng calo các món trong thực đơn hôm nay."
                  : "Quick-log your planned meals with one click — no manual entry needed."}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {unloggedPlannedMeals.map((meal) => {
                  const dishNames = (meal.dishes || [])
                    .map((d) =>
                      translateRecipeName(
                        d.name || d.customName || "Món ăn",
                        language
                      )
                    )
                    .join(", ");
                  const mealCals = (meal.dishes || []).reduce(
                    (s, d) => s + (d.calories || 0),
                    0
                  );
                  return (
                    <button
                      key={`${meal.dayKey}-${meal.mealType}`}
                      onClick={() => handleLogPlannedMeal(meal)}
                      className="flex items-center gap-3 rounded-xl border border-gray-200 p-3 text-left transition hover:border-brand-400 hover:bg-brand-50 dark:border-white/10 dark:hover:bg-navy-700"
                    >
                      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-brand-50 dark:bg-navy-600">
                        <MdOutlinePlayArrow className="h-5 w-5 text-brand-500" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="truncate text-sm font-semibold text-navy-700 dark:text-white">
                          {dishNames || translateMealType(meal.mealType, language)}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-gray-500">
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              mealTypeColor[meal.mealType]
                            }`}
                          >
                            {translateMealType(meal.mealType, language)}
                          </span>
                          <span>🔥 {mealCals} kcal</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {/* AI Photo Analysis */}
            <Card extra="p-5">
              <div className="mb-3 flex items-center gap-2">
                <MdOutlineCameraAlt className="h-5 w-5 text-brand-500" />
                <h2 className="text-base font-bold text-navy-700 dark:text-white">
                  {language === "vi"
                    ? "Phân tích món ăn bằng ảnh AI"
                    : "AI Photo Analysis"}
                </h2>
              </div>
              <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
                {language === "vi"
                  ? "Chụp hoặc tải ảnh bữa ăn để AI nhận diện món và tính lượng calo, dinh dưỡng tức thì."
                  : "Take a photo of your food for instant calorie and nutrition analysis."}
              </p>

              {photoPreview ? (
                <div className="relative mb-4 overflow-hidden rounded-2xl">
                  <img
                    src={photoPreview}
                    alt="Food"
                    className="h-40 w-full object-cover"
                  />
                  {isAnalyzing && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60">
                      <svg
                        className="mb-2 h-8 w-8 animate-spin text-white"
                        viewBox="0 0 24 24"
                        fill="none"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8v8H4z"
                        />
                      </svg>
                      <p className="text-sm font-semibold text-white">
                        {language === "vi"
                          ? "Đang phân tích bữa ăn của bạn..."
                          : "Analysing your meal..."}
                      </p>
                    </div>
                  )}
                  {!isAnalyzing && (
                    <button onClick={clearScan} aria-label="Remove photo"
                      className="absolute right-2 top-2 rounded-full bg-black/50 p-2 text-white">
                      <MdClose />
                    </button>
                  )}
                </div>
              ) : null}

              {scan && (
                <div role="status" className="mb-3 text-sm text-navy-700 dark:text-white">
                  <span className="rounded-full bg-brand-50 px-3 py-1 font-semibold text-brand-700">
                    {scan.source === "edge-onnx" ? `Edge AI • Offline • ${Math.round(scan.confidence * 100)}%` : "Cloud AI"}
                  </span>
                  {scan.dishes?.length > 0 && (
                    <ul className="mt-2">
                      {scan.dishes.map((dish, index) => (
                        <li key={index}>{dish.name} · {dish.calories} kcal · {dish.servingSize}</li>
                      ))}
                    </ul>
                  )}
                  {(scan.nutritionDisclaimer || scan.dishes?.length > 0) && (
                    <p>{scan.nutritionDisclaimer || (scan.preliminary ? "Preliminary estimate for a typical serving." : "Portions and nutrition are estimates.")}</p>
                  )}
                  {scan.warnings?.map((warning) => <p key={warning} className="text-amber-700">{warning}</p>)}
                </div>
              )}
              {scanError && <p role="alert" className="mb-3 text-sm text-red-600">{scanError}</p>}
              <div className="flex flex-wrap gap-3">
                <button disabled={isAnalyzing} onClick={() => photoInputRef.current?.click()}
                  className="flex items-center gap-2 rounded-xl bg-brand-500 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                  <MdOutlineCloudUpload />
                  {language === "vi" ? "Tải ảnh lên" : "Upload Photo"}
                </button>
                <button disabled={isAnalyzing} onClick={() => cameraInputRef.current?.click()}
                  className="flex items-center gap-2 rounded-xl border border-brand-500 px-3 py-2 text-sm font-semibold text-brand-500 disabled:opacity-50">
                  <MdOutlineCameraAlt />
                  {language === "vi" ? "Chụp ảnh" : "Take Photo"}
                </button>
                {scanFile && (
                  <button disabled={isAnalyzing} onClick={() => runScan(scanFile, true)}
                    className="rounded-xl border border-brand-500 px-3 py-2 text-sm font-semibold text-brand-500 disabled:opacity-50">
                    Analyze Vietnamese Meal (Cloud AI)
                  </button>
                )}
                {detectedDishes.length > 1 && scan && !isAnalyzing && (
                  <button onClick={() => setShowDetectedModal(true)} className="text-sm font-semibold text-brand-500">
                    Review dishes
                  </button>
                )}
              </div>
              <input ref={photoInputRef} type="file" accept="image/*" className="hidden"
                onChange={(e) => { handlePhotoUpload(e.target.files[0]); e.target.value = ""; }} />
              <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden"
                onChange={(e) => { handlePhotoUpload(e.target.files[0]); e.target.value = ""; }} />
              {(diaryError || diarySyncError) && <p role="alert" className="mt-3 text-sm text-red-600">{diaryError || diarySyncError}</p>}
              {calorieEntries.some((entry) => entry.pending) && (
                <p className="mt-3 text-sm text-gray-600">
                  Diary entries are pending sync.{" "}
                  {!localStorage.getItem("chefone_token") && <Link to="/auth/sign-in">Sign in to sync</Link>}
                </p>
              )}
            </Card>

            {/* Daily Progress */}
            <Card extra="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-navy-700 dark:text-white">
                  {language === "vi" ? "Tiến độ trong ngày" : "Daily Progress"}
                </h2>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {formatDate(selectedDate)}
                </span>
              </div>

              {/* Calories bar */}
              <div className="mb-4 rounded-2xl bg-gray-50 p-4 dark:bg-navy-700">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MdOutlineLocalFireDepartment className="h-5 w-5 text-red-500" />
                    <span className="text-sm font-semibold text-navy-700 dark:text-white">
                      {language === "vi" ? "Năng lượng (Calo)" : "Calories"}
                    </span>
                  </div>
                  <span className="text-sm font-bold text-navy-700 dark:text-white">
                    {totals.calories}{" "}
                    <span className="font-normal text-gray-500">
                      / {calorieGoals.calories} kcal
                    </span>
                  </span>
                </div>
                <div className="mb-2 h-3 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-navy-600">
                  <div
                    className={`h-3 rounded-full transition-all ${
                      caloriePercent >= 100 ? "bg-red-500" : "bg-brand-500"
                    }`}
                    style={{ width: `${caloriePercent}%` }}
                  />
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  <span className="font-semibold text-brand-500">
                    {caloriesRemaining} kcal
                  </span>{" "}
                  {language === "vi" ? "còn lại trong ngày" : "Remaining"}
                </p>
              </div>

              {/* Macros */}
              <div className="mb-2">
                <p className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {language === "vi"
                    ? "Chỉ số dinh dưỡng (Macros)"
                    : "Macros"}
                </p>
                {macroBar(
                  language === "vi" ? "Chất đạm (Protein)" : "Protein",
                  totals.protein,
                  calorieGoals.protein,
                  "bg-brand-500"
                )}
                {macroBar(
                  language === "vi" ? "Tinh bột (Carbs)" : "Carbs",
                  totals.carbs,
                  calorieGoals.carbs,
                  "bg-amber-400"
                )}
                {macroBar(
                  language === "vi" ? "Chất béo (Fat)" : "Fat",
                  totals.fat,
                  calorieGoals.fat,
                  "bg-orange-400"
                )}
              </div>

              {/* Today's Entries */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {language === "vi"
                    ? "Món ăn đã ghi nhận hôm nay"
                    : "Today's Entries"}
                </p>
                {dayEntries.length === 0 ? (
                  <p className="text-center text-sm text-gray-400 py-4">
                    {language === "vi"
                      ? "Chưa có món ăn nào được ghi nhận trong ngày này."
                      : "No entries for this date."}
                  </p>
                ) : (
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {dayEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between rounded-xl bg-gray-50 px-3 py-2 dark:bg-navy-700"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              mealTypeColor[entry.mealType]
                            }`}
                          >
                            {translateMealType(entry.mealType, language)}
                          </span>
                          <span className="text-sm font-medium text-navy-700 dark:text-white">
                            {translateRecipeName(entry.foodName, language)}
                          </span>
                          {entry.fromPlannedMeal && (
                            <span className="rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-600">
                              📅 {language === "vi" ? "Từ thực đơn" : "Planned"}
                            </span>
                          )}
                          {entry.fromPhoto && (
                            <span className="rounded-full bg-green-50 px-1.5 py-0.5 text-[10px] font-semibold text-green-600">
                              📷 {language === "vi" ? "Từ ảnh" : "Photo"}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-red-500">
                            🔥 {entry.calories} kcal
                          </span>
                          <button
                            onClick={() => handleDeleteEntry(entry.id)}
                            className="flex h-6 w-6 items-center justify-center rounded-full text-gray-400 hover:bg-red-50 hover:text-red-500"
                          >
                            <MdOutlineDelete className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Manual Entry Form */}
          <div className="mt-5">
            <Card extra="p-5">
              <div className="mb-4">
                <h2 className="text-base font-bold text-navy-700 dark:text-white">
                  {language === "vi" ? "Nhập món ăn thủ công" : "Manual Entry"}
                </h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {language === "vi"
                    ? "Tự ghi nhận món ăn hoặc chỉnh sửa thông số dinh dưỡng do AI nhận diện."
                    : "Log food entries manually or edit AI-detected values."}
                </p>
              </div>

              <form onSubmit={handleAddEntry}>
                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-400">
                      {language === "vi" ? "Bữa ăn" : "Meal Type"}
                    </label>
                    <select
                      value={form.mealType}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, mealType: e.target.value }))
                      }
                      className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-navy-700 outline-none transition focus:border-brand-500 dark:border-white/10 dark:bg-navy-700 dark:text-white"
                    >
                      {MEAL_TYPES.map((m) => (
                        <option key={m} value={m}>
                          {translateMealType(m, language)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-2 md:col-span-1">
                    <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-400">
                      {language === "vi" ? "Tên món ăn" : "Food Name"}
                    </label>
                    <input
                      type="text"
                      placeholder={
                        language === "vi"
                          ? "VD: Ức gà áp chảo, Phở bò..."
                          : "e.g. Grilled Chicken"
                      }
                      value={form.foodName}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, foodName: e.target.value }))
                      }
                      className={`w-full rounded-xl border px-3 py-2 text-sm text-navy-700 outline-none transition dark:bg-navy-700 dark:text-white ${
                        errors.foodName
                          ? "border-red-500"
                          : "border-gray-200 focus:border-brand-500 dark:border-white/10"
                      }`}
                    />
                    {errors.foodName && (
                      <p className="mt-1 text-xs text-red-500">{errors.foodName}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-400">
                      {language === "vi" ? "Số lượng" : "Quantity"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="1"
                      value={form.quantity}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, quantity: e.target.value }))
                      }
                      className={`w-full rounded-xl border px-3 py-2 text-sm text-navy-700 outline-none transition dark:bg-navy-700 dark:text-white ${
                        errors.quantity
                          ? "border-red-500"
                          : "border-gray-200 focus:border-brand-500 dark:border-white/10"
                      }`}
                    />
                    {errors.quantity && (
                      <p className="mt-1 text-xs text-red-500">{errors.quantity}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-400">
                      {language === "vi" ? "Đơn vị" : "Unit"}
                    </label>
                    <input
                      type="text"
                      placeholder={
                        language === "vi" ? "VD: khẩu phần, bát" : "e.g. serving"
                      }
                      value={form.unit}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, unit: e.target.value }))
                      }
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-navy-700 outline-none transition focus:border-brand-500 dark:border-white/10 dark:bg-navy-700 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-400">
                      {language === "vi" ? "Năng lượng (Calo)" : "Calories"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="kcal"
                      value={form.calories}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, calories: e.target.value }))
                      }
                      className={`w-full rounded-xl border px-3 py-2 text-sm text-navy-700 outline-none transition dark:bg-navy-700 dark:text-white ${
                        errors.calories
                          ? "border-red-500"
                          : "border-gray-200 focus:border-brand-500 dark:border-white/10"
                      }`}
                    />
                    {errors.calories && (
                      <p className="mt-1 text-xs text-red-500">{errors.calories}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-400">
                      {language === "vi" ? "Chất đạm (g)" : "Protein (g)"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="g"
                      value={form.protein}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, protein: e.target.value }))
                      }
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-navy-700 outline-none transition focus:border-brand-500 dark:border-white/10 dark:bg-navy-700 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-400">
                      {language === "vi" ? "Tinh bột (g)" : "Carbs (g)"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="g"
                      value={form.carbs}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, carbs: e.target.value }))
                      }
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-navy-700 outline-none transition focus:border-brand-500 dark:border-white/10 dark:bg-navy-700 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-400">
                      {language === "vi" ? "Chất béo (g)" : "Fat (g)"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="g"
                      value={form.fat}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, fat: e.target.value }))
                      }
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-navy-700 outline-none transition focus:border-brand-500 dark:border-white/10 dark:bg-navy-700 dark:text-white"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="mt-4 flex items-center gap-2 rounded-xl bg-brand-500 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-600"
                >
                  <MdOutlineAdd className="h-5 w-5" />
                  {language === "vi" ? "Thêm vào nhật ký" : "Add Food Entry"}
                </button>
              </form>
            </Card>
          </div>
        </>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: 7-DAY ANALYTICS (Phase 2.F — reactive to calorie entries)   */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === "analytics" && (
        <>
          {/* Summary Widgets */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Card extra="!flex-row items-center rounded-[20px] p-4">
              <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full bg-red-50 dark:bg-navy-700">
                <MdOutlineLocalFireDepartment className="h-7 w-7 text-red-500" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">
                  {language === "vi"
                    ? "Calo trung bình / ngày"
                    : "Avg. Calories / Day"}
                </p>
                <h4 className="text-2xl font-bold text-navy-700 dark:text-white">
                  {analyticsSummary.avgCalories} kcal
                </h4>
              </div>
            </Card>
            <Card extra="!flex-row items-center rounded-[20px] p-4">
              <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full bg-brand-50 dark:bg-navy-700">
                <MdOutlineFitnessCenter className="h-7 w-7 text-brand-500" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">
                  {language === "vi"
                    ? "Đạm trung bình / ngày"
                    : "Avg. Protein / Day"}
                </p>
                <h4 className="text-2xl font-bold text-navy-700 dark:text-white">
                  {analyticsSummary.avgProtein}g
                </h4>
              </div>
            </Card>
            <Card extra="!flex-row items-center rounded-[20px] p-4">
              <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full bg-green-50 dark:bg-navy-700">
                <MdOutlineTrackChanges className="h-7 w-7 text-green-500" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">
                  {language === "vi"
                    ? "Tỷ lệ đạt mục tiêu"
                    : "Goal Compliance"}
                </p>
                <h4 className="text-2xl font-bold text-navy-700 dark:text-white">
                  {analyticsSummary.goalCompliance}%
                </h4>
              </div>
            </Card>
          </div>

          {/* Charts Row */}
          <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
            {/* Calorie Trend Line Chart */}
            <Card extra="p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-navy-700 dark:text-white">
                    {language === "vi"
                      ? "Lượng Calo nạp vào — 7 ngày qua"
                      : "Calorie Intake — 7 Days"}
                  </h2>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {language === "vi"
                      ? `Hằng ngày so với mục tiêu ${calorieGoals.calories} kcal`
                      : `Daily vs. ${calorieGoals.calories} kcal goal`}
                  </p>
                </div>
                <span className="rounded-xl bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-500">
                  {language === "vi" ? "Trực tiếp" : "Live Data"}
                </span>
              </div>
              <div className="h-[260px]">
                <LineChart
                  series={calorieLineChartData}
                  options={calorieLineChartOptions}
                />
              </div>
            </Card>

            {/* Macro Breakdown Bar Chart */}
            <Card extra="p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-navy-700 dark:text-white">
                    {language === "vi"
                      ? "Phân bổ dinh dưỡng — 7 ngày qua"
                      : "Macro Breakdown — 7 Days"}
                  </h2>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {language === "vi"
                      ? "Chất đạm, Tinh bột & Chất béo (gam)"
                      : "Protein, Carbs & Fat (grams)"}
                  </p>
                </div>
                <div className="flex gap-3">
                  {[
                    {
                      label: language === "vi" ? "Chất đạm" : "Protein",
                      color: "bg-brand-500",
                    },
                    {
                      label: language === "vi" ? "Tinh bột" : "Carbs",
                      color: "bg-amber-400",
                    },
                    {
                      label: language === "vi" ? "Chất béo" : "Fat",
                      color: "bg-orange-500",
                    },
                  ].map(({ label, color }) => (
                    <div key={label} className="flex items-center gap-1">
                      <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="h-[260px]">
                <BarChart
                  chartData={macroBarChartData}
                  chartOptions={macroBarChartOptions}
                />
              </div>
            </Card>
          </div>

          {/* Daily Detail Table */}
          <div className="mt-5">
            <Card extra="p-5">
              <h2 className="mb-4 text-lg font-bold text-navy-700 dark:text-white">
                {language === "vi"
                  ? "Chi tiết dinh dưỡng từng ngày"
                  : "Daily Nutrition Breakdown"}
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr>
                      {(language === "vi"
                        ? [
                            "Ngày",
                            "Năng lượng",
                            "So với mục tiêu",
                            "Chất đạm",
                            "Tinh bột",
                            "Chất béo",
                            "Trạng thái",
                          ]
                        : [
                            "Day",
                            "Calories",
                            "vs Goal",
                            "Protein",
                            "Carbs",
                            "Fat",
                            "Status",
                          ]
                      ).map((col) => (
                        <th
                          key={col}
                          className="border-b border-gray-200 py-3 pr-4 text-left text-xs font-bold uppercase tracking-wide text-gray-600 dark:border-white/10"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.labels.map((day, idx) => {
                      const cal = analytics.calorieData[idx];
                      const diff = cal - calorieGoals.calories;
                      const underGoal = cal <= calorieGoals.calories;
                      return (
                        <tr
                          key={`${day}-${idx}`}
                          className="hover:bg-gray-50 dark:hover:bg-navy-700"
                        >
                          <td className="py-3 pr-4 text-sm font-bold text-navy-700 dark:text-white">
                            {day}
                          </td>
                          <td className="py-3 pr-4 text-sm text-gray-600 dark:text-white">
                            🔥 {cal.toLocaleString()} kcal
                          </td>
                          <td className="py-3 pr-4 text-sm">
                            <span
                              className={`font-medium ${
                                underGoal ? "text-green-600" : "text-red-500"
                              }`}
                            >
                              {cal === 0 ? "—" : `${underGoal ? "" : "+"}${diff} kcal`}
                            </span>
                          </td>
                          <td className="py-3 pr-4 text-sm text-gray-600 dark:text-white">
                            {analytics.proteinData[idx]}g
                          </td>
                          <td className="py-3 pr-4 text-sm text-gray-600 dark:text-white">
                            {analytics.carbsData[idx]}g
                          </td>
                          <td className="py-3 pr-4 text-sm text-gray-600 dark:text-white">
                            {analytics.fatData[idx]}g
                          </td>
                          <td className="py-3">
                            {cal === 0 ? (
                              <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-500">
                                {language === "vi" ? "Chưa có dữ liệu" : "No Data"}
                              </span>
                            ) : (
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  underGoal
                                    ? "bg-green-50 text-green-600"
                                    : "bg-red-50 text-red-600"
                                }`}
                              >
                                {underGoal
                                  ? language === "vi"
                                    ? "Đạt mục tiêu"
                                    : "On Track"
                                  : language === "vi"
                                  ? "Vượt mục tiêu"
                                  : "Over Goal"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      )}

      {/* ─── Phase 9: Multi-Dish Detection Modal (Auto-log to Meal Planner) ── */}
      {showDetectedModal && detectedDishes.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl dark:bg-navy-800">
            <div className="flex items-center justify-between border-b border-gray-100 p-5 dark:border-white/10">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-green-50 dark:bg-green-900/20">
                  <MdOutlineAutoAwesome className="h-5 w-5 text-green-500" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-navy-700 dark:text-white">
                    {language === "vi"
                      ? "Đã nhận diện món ăn! 🍲"
                      : "Dishes Detected! 🍲"}
                  </h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {language === "vi"
                      ? `AI tìm thấy ${detectedDishes.length} món`
                      : `AI found ${detectedDishes.length} dishes`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => { setShowDetectedModal(false); setDetectedDishes([]); }}
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-navy-700"
              >
                <MdClose className="h-5 w-5 text-gray-600 dark:text-white" />
              </button>
            </div>

            <div className="p-5">
              <div className="mb-4 space-y-2">
                {scan?.warnings?.map((warning) => (
                  <p key={warning} role="alert" className="text-sm text-amber-700">{warning}</p>
                ))}
                {detectedDishes.map((dish, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-xl bg-gray-50 px-4 py-3 dark:bg-navy-700"
                  >
                    <div>
                      <p className="text-sm font-semibold text-navy-700 dark:text-white">
                        {translateRecipeName(dish.name, language)}
                      </p>
                      <div className="mt-0.5 flex gap-3 text-xs text-gray-500">
                        <span>🔥 {dish.calories} kcal</span>
                        <span>P: {dish.protein}g</span>
                        <span>C: {dish.carbs}g</span>
                        <span>F: {dish.fat}g</span>
                      </div>
                    </div>
                    <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-semibold text-green-600">
                      {Math.round((dish.confidence || 0.9) * 100)}%
                    </span>
                  </div>
                ))}
              </div>

              {/* Total nutrition */}
              <div className="mb-4 rounded-xl bg-brand-50 p-3 dark:bg-brand-900/20">
                <p className="mb-1 text-xs font-bold uppercase text-brand-600">
                  {language === "vi" ? "Tổng dinh dưỡng" : "Total Nutrition"}
                </p>
                <div className="flex gap-4 text-sm font-semibold text-navy-700 dark:text-white">
                  <span>🔥 {detectedDishes.reduce((s, d) => s + (d.calories || 0), 0)} kcal</span>
                  <span>P: {detectedDishes.reduce((s, d) => s + (d.protein || 0), 0)}g</span>
                  <span>C: {detectedDishes.reduce((s, d) => s + (d.carbs || 0), 0)}g</span>
                  <span>F: {detectedDishes.reduce((s, d) => s + (d.fat || 0), 0)}g</span>
                </div>
              </div>

              <p className="mb-4 text-xs text-gray-500 dark:text-gray-400">
                {language === "vi" ? (
                  <>
                    ✅ Ghi nhận sẽ thêm tất cả món vào{" "}
                    <strong>Nhật ký Calo</strong> và tự động cập nhật vào{" "}
                    <strong>Kế hoạch bữa ăn</strong>.
                  </>
                ) : (
                  <>
                    ✅ Logging will add all dishes to{" "}
                    <strong>Calorie Tracker</strong> and auto-create entries in
                    your <strong>Meal Planner</strong>.
                  </>
                )}
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => { setShowDetectedModal(false); setDetectedDishes([]); }}
                  className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50 dark:border-white/10 dark:text-white"
                >
                  {language === "vi" ? "Hủy" : "Cancel"}
                </button>
                <button
                  onClick={handleLogDetectedDishes}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-green-500 py-2.5 text-sm font-semibold text-white hover:bg-green-600"
                >
                  <MdOutlineCalendarMonth className="h-4 w-4" />
                  {language === "vi"
                    ? "Ghi nhận & Thêm vào lịch"
                    : "Log All & Add to Meal Plan"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NutritionTracking;
