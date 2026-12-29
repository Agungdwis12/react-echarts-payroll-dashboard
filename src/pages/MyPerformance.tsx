import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { getMyPerformanceData } from "../services/dashboardService";
import Chart from "react-apexcharts";
import type { ApexOptions } from "apexcharts";
import type { LucideIcon } from "lucide-react";
import { GradientCard } from "@/components/ui/gradient-card";
import { Award, CalendarDays, Clock3, Database, Heart, History, Layers, TrendingUp, Trophy, Users, BriefcaseBusiness, Target, RefreshCw, ChevronDown, ChevronUp, Crown, TrendingDown, CheckCircle2 } from "lucide-react";

// =====================================================
// FILTER DROPDOWN
// Komponen UI filter bulan dan tahun
// =====================================================

interface FilterDropdownProps {
  children: ReactNode;
  open: boolean;
  disabled?: boolean;
  onClick: () => void;
  placeholder: string;
  displayValue: string;
  hasValue: boolean;
}

function FilterDropdown({ children, open, disabled = false, onClick, placeholder, displayValue, hasValue }: FilterDropdownProps) {
  return (
    <div className="relative w-full min-w-0">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={displayValue || placeholder}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex h-9 w-full items-center justify-between gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-left text-[10px] leading-tight outline-none transition-colors ${
          disabled ? "cursor-not-allowed opacity-50" : open ? "border-cyan-400/70 ring-2 ring-cyan-400/20" : "hover:border-white/25 focus-visible:border-cyan-400/70"
        }`}
      >
        <span className={`min-w-0 flex-1 truncate text-[11px] leading-tight ${hasValue ? "text-slate-200" : "text-slate-400"}`}>{displayValue || placeholder}</span>
        <ChevronDown size={14} className={`shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && !disabled && <div className="absolute left-0 top-full z-[100] mt-1.5 w-full min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#0F1B30] shadow-2xl">{children}</div>}
    </div>
  );
}

// =====================================================
// TYPES - MENGIKUTI TEAM PERFORMANCE
// =====================================================

type PerformanceAssessment = {
  input_id?: number;
  employee_id?: number | string;
  employee_name: string;
  image_url?: string | null;
  position?: string;
  unit_name: string;
  period_month: string;

  score_lateness: number;
  score_attendance: number;
  score_attitude: number;
  score_sla: number;
  score_payroll_accuracy: number;
  score_additional_work: number;

  lateness?: number | string;
  attendance?: number | string;
  attitude?: number | string;
  sla?: number | string;
  late_frequency?: number | string;
  attendance_days?: number | string;
  attitude_score?: number | string;
  total_sla_jobs?: number | string;
  completed_on_time?: number | string;
  total_payroll_processed?: number | string;
  incorrect_payroll?: number | string;
  additional_jobs?: number | string;

  discipline_subtotal: number;
  productivity_subtotal: number;
  final_score: number;
  predicate: string;
  ranking: number;
  top_position?: number;
};

type Parameter = {
  key: "score_lateness" | "score_attendance" | "score_attitude" | "score_sla" | "score_payroll_accuracy" | "score_additional_work";
  label: string;
  weight: number;
  icon: LucideIcon;
  color: string;
};

// =====================================================
// CONFIGURATION
// =====================================================

const TARGET_SCORE = 90; // Ganti jika perusahaan punya target resmi.

const parameters: Parameter[] = [
  {
    key: "score_lateness",
    label: "Keterlambatan",
    weight: 20,
    icon: Clock3,
    color: "#F472B6",
  },
  {
    key: "score_attendance",
    label: "Kehadiran",
    weight: 20,
    icon: CalendarDays,
    color: "#60A5FA",
  },
  {
    key: "score_attitude",
    label: "Sikap",
    weight: 10,
    icon: Heart,
    color: "#FB7185",
  },
  {
    key: "score_sla",
    label: "SLA Tepat Waktu",
    weight: 20,
    icon: Clock3,
    color: "#38BDF8",
  },
  {
    key: "score_payroll_accuracy",
    label: "Akurasi Payroll",
    weight: 20,
    icon: Database,
    color: "#C084FC",
  },
  {
    key: "score_additional_work",
    label: "Tugas Tambahan",
    weight: 10,
    icon: Users,
    color: "#FBBF24",
  },
];

const monthNames: Record<string, string> = {
  "01": "Januari",
  "02": "Februari",
  "03": "Maret",
  "04": "April",
  "05": "Mei",
  "06": "Juni",
  "07": "Juli",
  "08": "Agustus",
  "09": "September",
  "10": "Oktober",
  "11": "November",
  "12": "Desember",
};

const shortMonths: Record<string, string> = {
  "01": "Jan",
  "02": "Feb",
  "03": "Mar",
  "04": "Apr",
  "05": "Mei",
  "06": "Jun",
  "07": "Jul",
  "08": "Agu",
  "09": "Sep",
  "10": "Okt",
  "11": "Nov",
  "12": "Des",
};

// =====================================================
// HELPERS
// =====================================================

const toNumber = (value: unknown): number => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const toPercent = (value: unknown): number => {
  const number = toNumber(value);
  return Math.abs(number) <= 1 ? number * 100 : number;
};

const formatPercent = (value: unknown) => {
  const percentage = toPercent(value);
  const formatted = percentage.toFixed(2).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",");
  return `${formatted}%`;
};

const formatScore = (value: number) => formatPercent(value);

const formatContribution = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2).replace(".", ","));

const getPeriodKey = (value: string): string => {
  if (!value) return "";

  // PostgreSQL mengirim timestamp awal bulan WIB sebagai UTC hari sebelumnya,
  // misalnya 2026-09-30T17:00:00.000Z = 1 Oktober 2026 00:00 WIB.
  // Karena periode dashboard mengikuti kalender Indonesia, normalisasi ke Asia/Jakarta.
  const date = new Date(value);

  if (!Number.isNaN(date.getTime())) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
    }).formatToParts(date);

    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;

    if (year && month) return `${year}-${month}`;
  }

  // Fallback untuk format tanggal/periode yang tidak dapat diparse sebagai Date.
  return value.slice(0, 7);
};

const getMonthName = (period: string) => {
  const month = period.slice(5, 7);
  return monthNames[month] ?? month;
};

const getShortMonth = (period: string) => {
  const month = period.slice(5, 7);
  return shortMonths[month] ?? month;
};

const getScoreColor = (score: number) => {
  if (score >= 90) return "#34D399";
  if (score >= 80) return "#60A5FA";
  if (score >= 70) return "#FBBF24";
  return "#F87171";
};

const getInitials = (name: string) =>
  name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const formatNumber = (value: number) => value.toLocaleString("id-ID", { maximumFractionDigits: 2 });
const formatChange = (value: number) => `${value > 0.004 ? "▲ +" : value < -0.004 ? "▼ " : "– "}${formatNumber(Math.abs(value) < 0.005 ? 0 : value)} poin`;
const changeColor = (value: number) => (value > 0.004 ? "text-[#55E4C0]" : value < -0.004 ? "text-rose-400" : "text-[#AFC2D8]");

// Angka asli di balik skor. null jika datanya tidak dikirim API.
const getRawDetail = (key: Parameter["key"], row: PerformanceAssessment): string | null => {
  const has = (...values: unknown[]) => values.every((v) => v !== undefined && v !== null && v !== "");
  const n = (v: unknown) => formatNumber(toNumber(v));

  switch (key) {
    case "score_lateness":
      return has(row.late_frequency) ? `${n(row.late_frequency)}× terlambat` : null;
    case "score_attendance":
      return has(row.attendance_days) ? `${n(row.attendance_days)} hari hadir` : null;
    case "score_attitude":
      return has(row.attitude_score) ? `Nilai sikap: ${n(row.attitude_score)}` : null;
    case "score_sla":
      return has(row.completed_on_time, row.total_sla_jobs) ? `${n(row.completed_on_time)} dari ${n(row.total_sla_jobs)} tugas tepat waktu` : null;
    case "score_payroll_accuracy":
      return has(row.incorrect_payroll, row.total_payroll_processed) ? `${n(row.incorrect_payroll)} salah dari ${n(row.total_payroll_processed)} data payroll` : null;
    case "score_additional_work":
      return has(row.additional_jobs) ? `${n(row.additional_jobs)} tugas tambahan` : null;
  }
};

const getPreviousPeriod = (period: string): string => {
  const [year, month] = period.split("-").map(Number);
  const date = new Date(year, month - 2, 1);

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

// =====================================================
// TOP 3 (PODIUM BERFOTO)
// =====================================================

const RANK_STYLES = [
  { color: "#E6B93D", label: "Best Performer", photo: "h-20 w-20 sm:h-32 sm:w-32", step: "h-24 sm:h-28" },
  { color: "#A7B4C6", label: "Excellent Performer", photo: "h-16 w-16 sm:h-24 sm:w-24", step: "h-[72px] sm:h-[88px]" },
  { color: "#C98A59", label: "Outstanding Performer", photo: "h-16 w-16 sm:h-24 sm:w-24", step: "h-16 sm:h-[68px]" },
];

// Posisi konfeti dan bintang dibuat tetap agar tampilan tidak berubah saat render ulang.
const CONFETTI = [
  [4, 12, 25],
  [11, 34, -40],
  [17, 8, 60],
  [23, 52, 15],
  [29, 20, -20],
  [8, 62, 45],
  [34, 6, -55],
  [15, 76, -15],
  [66, 7, 35],
  [72, 24, -30],
  [78, 50, 55],
  [83, 11, -10],
  [89, 37, 40],
  [95, 18, -50],
  [92, 66, 20],
  [85, 78, -35],
];
const STARS = [
  [7, 26, 14],
  [20, 40, 9],
  [31, 33, 11],
  [69, 35, 10],
  [80, 28, 15],
  [94, 50, 9],
  [13, 54, 8],
  [87, 60, 11],
];
const CONFETTI_COLORS = ["#E6B93D", "#35D6B0", "#60A5FA", "#F472B6", "#C084FC"];

// Dekorasi latar tanpa file gambar tambahan.
function PodiumBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Sinar dari belakang Juara 1 */}
      <div
        className="absolute left-1/2 top-[48%] h-[900px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background: "repeating-conic-gradient(rgba(255,222,130,0.11) 0deg 7deg, transparent 7deg 18deg)",
          maskImage: "radial-gradient(circle, black 10%, transparent 68%)",
          WebkitMaskImage: "radial-gradient(circle, black 10%, transparent 68%)",
        }}
      />
      {/* Cahaya warna */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 46%, rgba(230,185,61,0.28), transparent 38%), radial-gradient(circle at 0% 100%, rgba(53,214,176,0.22), transparent 42%), radial-gradient(circle at 100% 0%, rgba(192,132,252,0.22), transparent 42%)",
        }}
      />
      {CONFETTI.map(([x, y, angle], index) => (
        <span
          key={`c${index}`}
          className={`absolute h-3 w-1.5 rounded-sm opacity-80 ${y > 45 ? "hidden sm:block" : ""}`}
          style={{ left: `${x}%`, top: `${y}%`, transform: `rotate(${angle}deg)`, backgroundColor: CONFETTI_COLORS[index % CONFETTI_COLORS.length] }}
        />
      ))}
      {STARS.map(([x, y, size], index) => (
        <svg key={`s${index}`} viewBox="0 0 24 24" width={size} height={size} className="absolute opacity-70" style={{ left: `${x}%`, top: `${y}%` }}>
          <path d="M12 0l2.8 9.2L24 12l-9.2 2.8L12 24l-2.8-9.2L0 12l9.2-2.8z" fill="#FFE08A" />
        </svg>
      ))}
    </div>
  );
}

function TopThree({ employees, periodLabel }: { employees: PerformanceAssessment[]; periodLabel: string }) {
  // Urutan podium: juara 2, juara 1, juara 3.
  const podium = [1, 0, 2].filter((index) => employees[index]);

  return (
    <section className="relative isolate overflow-hidden rounded-3xl border border-[#E6B93D]/30 bg-gradient-to-b from-[#17264A] via-[#102341] to-[#0B1424] px-2 pt-6 shadow-[0_20px_50px_-20px_rgba(230,185,61,0.3)] sm:px-6">
      <PodiumBackground />

      <div className="relative text-center">
        <h3 className="mt-2 text-sm font-extrabold sm:text-lg">Top 3 Karyawan Payroll Operation</h3>
        <p className="mt-1 text-[11px] text-[#AFC2D8] sm:text-[11px]">Periode {periodLabel}</p>
      </div>

      <div className="relative mx-auto mt-5 flex max-w-3xl items-end justify-center gap-2 sm:gap-4">
        {podium.map((index) => {
          const employee = employees[index];
          // Posisi Top 3 sudah dihitung oleh backend per periode.
          const rank = toNumber(employee.top_position) || toNumber(employee.ranking) || index + 1;
          const style = RANK_STYLES[rank - 1] ?? RANK_STYLES[2];

          return (
            <div key={employee.employee_id ?? employee.employee_name} className="flex min-w-0 flex-1 flex-col items-center text-center">
              {rank === 1 && <Crown size={34} color={style.color} fill={style.color} className="mb-1" />}

              <div
                className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border-4 bg-[#203D5B] text-lg font-bold ${style.photo}`}
                style={{ borderColor: style.color, boxShadow: `0 0 24px ${style.color}55` }}
              >
                {getInitials(employee.employee_name)}
                {employee.image_url && (
                  <img key={employee.image_url} src={employee.image_url} alt={`Foto ${employee.employee_name}`} className="absolute inset-0 h-full w-full object-cover" onError={(event) => (event.currentTarget.style.display = "none")} />
                )}
              </div>

              <p className="mt-2 w-full break-words text-[11px] font-bold leading-tight sm:text-xs">{employee.employee_name}</p>
              <p className="mt-0.5 w-full break-words text-[10px] text-[#AFC2D8]">
                {employee.position || "Payroll"} · {employee.unit_name}
              </p>
              <p className="mt-1 text-base font-extrabold sm:text-xl" style={{ color: style.color }}>
                {formatPercent(employee.final_score)}
              </p>

              <div
                className={`mt-2 flex w-full flex-col items-center justify-center rounded-t-xl border border-b-0 ${style.step}`}
                style={{ borderColor: `${style.color}66`, background: `linear-gradient(${style.color}40, ${style.color}0D)` }}
              >
                <span className="text-xl font-extrabold sm:text-xl" style={{ color: style.color }}>
                  {rank}
                </span>
                <span className="px-0.5 text-[10px] font-bold leading-tight text-white sm:text-[11px]">{style.label}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function MyPerformance() {
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("");
  const selectedPeriod = `${selectedYear}-${selectedMonth}`;

  // Data personal per periode dari endpoint khusus employee.
  const [rowsByPeriod, setRowsByPeriod] = useState<Record<string, PerformanceAssessment[]>>({});

  // Top 3 seluruh karyawan untuk setiap periode.
  const [topThreeByPeriod, setTopThreeByPeriod] = useState<Record<string, PerformanceAssessment[]>>({});

  const [periods, setPeriods] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [monthFilterOpen, setMonthFilterOpen] = useState(false);
  const [yearFilterOpen, setYearFilterOpen] = useState(false);

  const availableYears = useMemo(() => [...new Set(periods.map((period) => period.slice(0, 4)))].sort(), [periods]);

  const availableMonths = useMemo(
    () =>
      periods
        .filter((period) => period.startsWith(`${selectedYear}-`))
        .map((period) => period.slice(5, 7))
        .sort(),
    [periods, selectedYear],
  );

  // Jika periode terpilih tidak tersedia, pilih periode terbaru.
  useEffect(() => {
    if (!periods.length || periods.includes(selectedPeriod)) return;

    const latestPeriod = periods[periods.length - 1];
    setSelectedYear(latestPeriod.slice(0, 4));
    setSelectedMonth(latestPeriod.slice(5, 7));
  }, [periods, selectedPeriod]);

  // ===================================================
  // FETCH MY PERFORMANCE
  // Data personal, Top 3, dan total karyawan diambil
  // sekaligus dari endpoint khusus employee.
  // ===================================================

  const fetchPerformanceData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await getMyPerformanceData();

      // Kelompokkan data personal berdasarkan periode.
      const personalResult: Record<string, PerformanceAssessment[]> = {};

      for (const row of response.personal ?? []) {
        const period = getPeriodKey(row.period_month);

        if (!personalResult[period]) {
          personalResult[period] = [];
        }

        personalResult[period].push(row);
      }

      // Periode yang tersedia untuk filter.
      const listedPeriods = [...new Set((response.periods ?? []).map((period) => period.slice(0, 7)))].sort();

      // Normalisasi Top 3 per periode.
      const topThreeResult: Record<string, PerformanceAssessment[]> = {};

      for (const [period, employees] of Object.entries(response.topThreeByPeriod ?? {})) {
        topThreeResult[period.slice(0, 7)] = employees;
      }

      setRowsByPeriod(personalResult);
      setTopThreeByPeriod(topThreeResult);
      setPeriods(listedPeriods);
    } catch (err) {
      console.error("My Performance dashboard error:", err);

      setError(err instanceof Error ? err.message : "Gagal mengambil data performa karyawan.");

      setRowsByPeriod({});
      setTopThreeByPeriod({});
      setPeriods([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPerformanceData();
  }, [fetchPerformanceData]);

  // ===================================================
  // SELECTED DATA
  // ===================================================

  // Satu record personal untuk setiap periode.
  const performanceData = useMemo(
    () =>
      periods.flatMap((period) => {
        const mine = rowsByPeriod[period] ?? [];
        return mine.length ? [{ ...mine[0], period_key: period }] : [];
      }),
    [periods, rowsByPeriod],
  );

  // Data Top 3 periode terpilih (seluruh karyawan).
  const selectedRows = topThreeByPeriod[selectedPeriod] ?? [];
  const selected = performanceData.find((item) => item.period_key === selectedPeriod) ?? null;

  // Pembanding selalu bulan kalender sebelumnya.
  const previousKey = selectedYear && selectedMonth ? getPreviousPeriod(selectedPeriod) : "";
  const previous = performanceData.find((item) => item.period_key === previousKey) ?? null;

  const score = selected ? toPercent(selected.final_score) : 0;
  const scoreChange = selected && previous ? score - toPercent(previous.final_score) : null;

  // Ranking personal dan jumlah karyawan dihitung di backend.
  const myRank = selected ? toNumber(selected.ranking) : 0;
  const topThree = selectedRows;

  const parameterDetails = selected
    ? parameters.map((parameter) => {
        const value = toPercent(selected[parameter.key]);
        return {
          ...parameter,
          value,
          raw: getRawDetail(parameter.key, selected),
          change: previous ? value - toPercent(previous[parameter.key]) : null,
          // Estimasi tambahan Final Score jika parameter ini mencapai 100%.
          potential: (Math.max(0, 100 - value) * parameter.weight) / 100,
        };
      })
    : [];

  const achievements = parameterDetails
    .filter((item) => item.value >= TARGET_SCORE)
    .sort((a, b) => b.value - a.value || b.weight - a.weight)
    .slice(0, 3);
  const improvements = parameterDetails
    .filter((item) => item.potential > 0.004)
    .sort((a, b) => b.potential - a.potential)
    .slice(0, 3);

  // ===================================================
  // CHART
  // ===================================================

  const chartData = performanceData;

  const latestFirst = [...chartData].reverse();
  const historyItems = showAllHistory ? latestFirst : latestFirst.slice(0, 6);

  const chartOptions: ApexOptions = {
    chart: {
      type: "area",
      background: "transparent",
      toolbar: { show: false },
      zoom: { enabled: false },
      fontFamily: "inherit",
      foreColor: "#AFC2D8",
      animations: { enabled: true },
      dropShadow: { enabled: true, top: 8, blur: 8, color: "#22D3EE", opacity: 0.25 },
    },
    colors: ["#22D3EE"],
    stroke: {
      curve: "smooth",
      width: 3,
    },
    fill: {
      type: "gradient",
      gradient: {
        shadeIntensity: 1,
        opacityFrom: 0.35,
        opacityTo: 0.02,
        stops: [0, 100],
      },
    },
    markers: {
      size: 4,
      colors: ["#0B1424"],
      strokeColors: "#22D3EE",
      strokeWidth: 2,
      hover: { size: 7 },
    },
    dataLabels: {
      enabled: true,
      formatter: (value) => formatPercent(value),
      offsetY: -9,
      style: {
        fontSize: "10px",
        fontWeight: "bold",
        colors: ["#E7EEFF"],
      },
      background: { enabled: false },
    },
    xaxis: {
      categories: chartData.map((item) => `${getShortMonth(item.period_key)} ${item.period_key.slice(2, 4)}`),
      axisBorder: {
        show: true,
        color: "rgba(255,255,255,0.12)",
      },
      axisTicks: { show: false },
      labels: {
        style: {
          colors: "#A9B8CE",
          fontSize: "10px",
        },
      },
    },
    yaxis: {
      min: 0,
      max: 100,
      tickAmount: 5,
      labels: {
        formatter: (value) => `${value.toFixed(0)}%`,
        style: {
          colors: "#A9B8CE",
          fontSize: "10px",
        },
      },
    },
    grid: {
      borderColor: "rgba(255,255,255,0.08)",
      strokeDashArray: 4,
      padding: {
        top: 14,
        right: 24,
        bottom: 0,
        left: 4,
      },
    },
    tooltip: {
      theme: "dark",
      y: {
        formatter: (value) => (value == null ? "-" : formatPercent(value)),
      },
    },
    legend: { show: false },
    // Optimasi khusus layar kecil agar label skor tidak saling bertumpuk.
    responsive: [
      {
        breakpoint: 640,
        options: {
          dataLabels: {
            enabled: false,
          },
          markers: {
            size: 3,
            hover: { size: 5 },
          },
          stroke: {
            width: 2.5,
          },
          xaxis: {
            labels: {
              rotate: -45,
              rotateAlways: true,
              hideOverlappingLabels: true,
              trim: true,
              style: {
                colors: "#A9B8CE",
                fontSize: "8px",
              },
            },
          },
          yaxis: {
            labels: {
              style: {
                colors: "#A9B8CE",
                fontSize: "9px",
              },
            },
          },
          grid: {
            padding: {
              top: 8,
              right: 8,
              bottom: 0,
              left: 0,
            },
          },
        },
      },
    ],
  };

  const chartSeries = [
    {
      name: "Final Score",
      data: chartData.map((item) => toPercent(item.final_score)),
    },
  ];

  // ===================================================
  // STYLE
  // ===================================================

  const card =
    "group relative overflow-hidden rounded-2xl border border-blue-300/15 bg-gradient-to-br from-[#132F5C] via-[#0C1D3B] to-[#060D1F] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_16px_40px_-20px_rgba(0,0,0,0.6)] transition-all duration-300 hover:border-blue-300/30 hover:shadow-[0_18px_40px_-18px_rgba(37,99,235,0.35)] motion-reduce:transition-none";

  // ===================================================
  // LOADING
  // ===================================================

  if (loading) {
    return (
      <div className="space-y-4 pb-5" role="status" aria-label="Memuat data kinerja">
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <RefreshCw size={16} className="animate-spin text-cyan-400" />
          Memuat data kinerja...
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${card} h-[150px] animate-pulse`} />
          ))}
        </div>
        <div className={`${card} h-[280px] animate-pulse`} />
      </div>
    );
  }

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="min-h-full w-full min-w-0 space-y-3 overflow-x-hidden bg-transparent px-0 pb-5 pt-1 font-sans text-[#e9f0f7] sm:space-y-4 max-[768px]:pt-0">
      {/* HEADER - TANPA WRAPPER BACKGROUND, SAMA SEPERTI TEAM PERFORMANCE */}
      <header className="relative z-20 mb-3 flex min-w-0 flex-col justify-between gap-3 border-0 bg-transparent p-0 shadow-none sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="bg-gradient-to-r from-white to-cyan-200 bg-clip-text text-lg font-extrabold tracking-tight text-transparent">My Performance</h1>
            <p className="mt-0.5 text-[11px] text-slate-400">Dashboard performa individu Departemen Payroll Operation.</p>
          </div>
        </div>

        {/* Filter: satu baris di HP, dengan label tiap field */}
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,0.72fr)_auto] items-end gap-2 sm:flex sm:flex-wrap sm:items-end lg:justify-end">
          <div className="min-w-0 sm:w-[150px]">
            <label className="mb-1 block text-[10px] font-semibold text-slate-400">Bulan</label>
            <FilterDropdown
              open={monthFilterOpen}
              onClick={() => {
                setMonthFilterOpen((open) => !open);
                setYearFilterOpen(false);
              }}
              placeholder="Pilih bulan"
              displayValue={monthNames[selectedMonth] ?? ""}
              hasValue={Boolean(selectedMonth)}
              disabled={availableMonths.length === 0}
            >
              <div className="max-h-56 overflow-y-auto p-1" role="listbox" aria-label="Pilih bulan">
                {availableMonths.map((month) => (
                  <button
                    key={month}
                    type="button"
                    role="option"
                    aria-selected={selectedMonth === month}
                    onClick={() => {
                      setSelectedMonth(month);
                      setMonthFilterOpen(false);
                    }}
                    className={`w-full rounded-md px-2.5 py-2 text-left text-[11px] transition-colors ${selectedMonth === month ? "bg-cyan-500/20 font-semibold text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}
                  >
                    {monthNames[month]}
                  </button>
                ))}
              </div>
            </FilterDropdown>
          </div>

          <div className="min-w-0 sm:w-[100px]">
            <label className="mb-1 block text-[10px] font-semibold text-slate-400">Tahun</label>
            <FilterDropdown
              open={yearFilterOpen}
              onClick={() => {
                setYearFilterOpen((open) => !open);
                setMonthFilterOpen(false);
              }}
              placeholder="Tahun"
              displayValue={selectedYear}
              hasValue={Boolean(selectedYear)}
              disabled={availableYears.length === 0}
            >
              <div className="max-h-56 overflow-y-auto p-1" role="listbox" aria-label="Pilih tahun">
                {availableYears.map((year) => (
                  <button
                    key={year}
                    type="button"
                    role="option"
                    aria-selected={selectedYear === year}
                    onClick={() => {
                      const monthsInYear = periods
                        .filter((period) => period.startsWith(`${year}-`))
                        .map((period) => period.slice(5, 7))
                        .sort();

                      setSelectedYear(year);

                      if (!monthsInYear.includes(selectedMonth)) {
                        setSelectedMonth(monthsInYear[monthsInYear.length - 1] ?? "01");
                      }

                      setYearFilterOpen(false);
                    }}
                    className={`w-full rounded-md px-2.5 py-2 text-left text-[11px] transition-colors ${selectedYear === year ? "bg-cyan-500/20 font-semibold text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}
                  >
                    {year}
                  </button>
                ))}
              </div>
            </FilterDropdown>
          </div>

          <div className="min-w-0">
            <label className="mb-1 block text-[10px] font-semibold text-slate-400">Reset</label>
            <button
              type="button"
              onClick={() => {
                const latestPeriod = periods[periods.length - 1];
                if (latestPeriod) {
                  setSelectedYear(latestPeriod.slice(0, 4));
                  setSelectedMonth(latestPeriod.slice(5, 7));
                }
                setMonthFilterOpen(false);
                setYearFilterOpen(false);
              }}
              disabled={periods.length === 0}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 transition hover:border-cyan-400/40 hover:bg-cyan-400/10 hover:text-cyan-200 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto sm:gap-1.5 sm:px-3"
              aria-label="Reset filter ke periode terbaru"
              title="Reset ke periode terbaru"
            >
              <RefreshCw size={13} />
              <span className="hidden text-[11px] font-semibold sm:inline">Reset</span>
            </button>
          </div>
        </div>
      </header>

      {error || !selected ? (
        <div className={`${card} flex min-h-[300px] flex-col items-center justify-center p-6 text-center`}>
          <Database size={32} className="mb-3 text-[#AFC2D8]" />
          <h2 className="text-sm font-bold text-white">Data Kinerja Tidak Tersedia</h2>
          <p className="mt-2 max-w-md text-[11px] text-[#AFC2D8]">{error || (periods.length ? `Belum ada data penilaian kamu pada ${getMonthName(selectedPeriod)} ${selectedYear}.` : "Belum ada data penilaian untuk akun ini.")}</p>
        </div>
      ) : (
        <>
          {/* 1. PROFILE / 3 KPI SUMMARY */}

          {/* PROFILE / FINAL SCORE / SCORE CHANGE */}
          <div className="grid min-w-0 grid-cols-1 items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-[1.35fr_0.9fr_1fr]">
            {/* PROFILE */}
            <div
              className={[
                "group relative flex min-h-[128px] min-w-0 items-center gap-4 overflow-hidden rounded-3xl p-4",
                "border border-blue-300/15",
                "bg-gradient-to-br from-[#132F5C] via-[#0C1D3B] to-[#060D1F]",
                "shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_16px_40px_-20px_rgba(0,0,0,0.6)]",
                "transition-all duration-300 hover:-translate-y-0.5",
                "hover:border-blue-300/30 hover:shadow-[0_18px_40px_-18px_rgba(37,99,235,0.55)]",
                "motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                "sm:col-span-2 lg:col-span-1 lg:min-h-[140px]",
              ].join(" ")}
            >
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-blue-200/60 to-transparent" />

              {/* FOTO */}
              <div className="shrink-0 rounded-full bg-gradient-to-br from-cyan-300 via-blue-500 to-violet-500 p-[3px] shadow-[0_0_18px_rgba(59,130,246,0.3)]">
                <div className="relative flex h-[64px] w-[64px] items-center justify-center overflow-hidden rounded-full border-[3px] border-[#0B1424] bg-[#172A47] text-lg font-bold text-white sm:h-[72px] sm:w-[72px]">
                  {getInitials(selected.employee_name)}
                  {selected.image_url && (
                    <img key={selected.image_url} src={selected.image_url} alt={selected.employee_name} className="absolute inset-0 h-full w-full object-cover" onError={(event) => (event.currentTarget.style.display = "none")} />
                  )}
                </div>
              </div>

              {/* INFORMASI KARYAWAN */}
              <div className="min-w-0 flex-1">
                <h2 className="break-words text-base font-bold leading-tight text-white sm:text-lg" title={selected.employee_name}>
                  {selected.employee_name}
                </h2>

                <span className="mt-1.5 inline-block max-w-full truncate rounded-full border border-cyan-300/25 bg-cyan-400/10 px-3 py-1 text-[10px] font-semibold text-cyan-200">{selected.position || "Payroll"}</span>

                <div className="mt-2 space-y-1 text-[10px] leading-snug text-slate-300">
                  <p className="flex items-center gap-2">
                    <BriefcaseBusiness size={13} className="shrink-0 text-slate-400" />
                    <span>Departemen Payroll Operation</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Users size={13} className="shrink-0 text-slate-400" />
                    <span className="truncate">Unit: {selected.unit_name ?? "-"}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* FINAL SCORE */}
            <GradientCard title={`Final Score ${getMonthName(selectedPeriod)} ${selectedYear}`} value={formatScore(selected.final_score)} icon={<Trophy size={30} />} valueClassName="text-white" className="h-full min-h-[128px] !p-3.5">
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                    score >= 90
                      ? "border-emerald-300/25 bg-emerald-400/20 text-white"
                      : score >= 80
                        ? "border-sky-300/25 bg-sky-400/20 text-white"
                        : score >= 70
                          ? "border-amber-300/25 bg-amber-400/20 text-white"
                          : "border-rose-300/25 bg-rose-400/20 text-white"
                  }`}
                >
                  {score >= 90 ? "Sangat Baik" : score >= 80 ? "Baik" : score >= 70 ? "Cukup" : "Kurang"}
                </span>
              </div>

              <p className="mt-2 text-[10px] font-medium leading-snug text-white">{score >= TARGET_SCORE ? `Target ${TARGET_SCORE} tercapai` : `Kurang ${formatNumber(TARGET_SCORE - score)} poin menuju target ${TARGET_SCORE}`}</p>
            </GradientCard>

            {/* PERUBAHAN SKOR + RANKING */}
            <GradientCard
              title="Perubahan Skor"
              value={scoreChange === null ? "-" : formatChange(scoreChange)}
              description={previous ? `Bulan sebelumnya: ${formatScore(previous.final_score)}` : "Belum ada data bulan sebelumnya"}
              icon={
                scoreChange === null || Math.abs(scoreChange) <= 0.004 ? (
                  <TrendingUp size={30} className="text-sky-300" />
                ) : scoreChange > 0 ? (
                  <TrendingUp size={30} className="text-emerald-300" />
                ) : (
                  <TrendingDown size={30} className="text-rose-300" />
                )
              }
              valueClassName={scoreChange === null || Math.abs(scoreChange) <= 0.004 ? "text-sky-200" : scoreChange > 0 ? "text-emerald-300" : "text-rose-300"}
              className="h-full min-h-[128px] !p-3.5"
            >
              <div className="mt-1 flex items-center justify-between gap-3 border-t border-white/10 pt-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Award size={19} className="shrink-0 text-amber-300" />
                  <span className="text-[11px] font-semibold text-slate-300">Ranking</span>
                </div>

                <span className="text-xl font-extrabold leading-none tabular-nums text-white">#{myRank}</span>
              </div>
            </GradientCard>
          </div>

          {/* 2. PARAMETER */}
          <section className="group relative min-w-0 overflow-hidden rounded-3xl border border-blue-300/15 bg-gradient-to-br from-[#132F5C] via-[#0C1D3B] to-[#060D1F] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_16px_40px_-20px_rgba(0,0,0,0.6)] transition-all duration-300 hover:border-blue-300/30 hover:shadow-[0_18px_40px_-18px_rgba(37,99,235,0.35)] motion-reduce:transition-none">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-blue-200/60 to-transparent" />
            <div className="relative z-10">
              <div className="mb-4 flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-300 ring-1 ring-inset ring-cyan-300/20">
                  <Layers size={18} />
                </span>
                <div>
                  <h3 className="text-xs font-bold">Rincian Parameter Kinerja</h3>
                  <p className="text-[10px] text-slate-400">Nilai kontribusi setiap parameter terhadap Final Score</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {parameterDetails.map((item) => {
                  const contribution = (item.value * item.weight) / 100;
                  const scoreColor = getScoreColor(item.value);

                  return (
                    <div
                      key={item.key}
                      className="group relative isolate min-w-0 overflow-hidden rounded-2xl border border-blue-100/10 bg-gradient-to-br from-[#1B3455] via-[#152B48] to-[#10223B] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.045),0_10px_24px_-16px_rgba(0,0,0,0.75)] transition duration-300 hover:-translate-y-0.5 hover:border-blue-200/25 hover:shadow-[0_12px_26px_-16px_rgba(59,130,246,0.3)]"
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 -z-10 opacity-70 transition-opacity group-hover:opacity-100"
                        style={{ background: `radial-gradient(circle at 100% 0%, ${item.color}26, transparent 55%)` }}
                      />

                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ color: item.color, backgroundColor: `${item.color}1F`, boxShadow: `inset 0 0 0 1px ${item.color}40` }}>
                          <item.icon size={18} />
                        </span>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-semibold">{item.label}</p>
                          <p className="text-[10px] text-slate-400">Bobot {item.weight}%</p>
                        </div>

                        <div className="text-right tabular-nums">
                          <p className="text-lg font-extrabold leading-tight">
                            {formatContribution(contribution)}
                            <span className="text-[11px] font-medium text-slate-500">/{item.weight}</span>
                          </p>
                          <p className="mt-1 inline-flex rounded-md border px-2 py-0.5 text-[10px] font-bold text-white" style={{ backgroundColor: `${scoreColor}26`, borderColor: `${scoreColor}55` }}>
                            {formatNumber(item.value)}%
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.07]">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: `${Math.max(0, Math.min(item.value, 100))}%`,
                            background: `linear-gradient(90deg, ${scoreColor}80, ${scoreColor})`,
                            boxShadow: `0 0 10px ${scoreColor}80`,
                          }}
                        />
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] text-slate-300">{item.raw ?? "Rincian angka belum tersedia"}</p>
                        <p className={`rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-semibold ${item.change === null ? "text-slate-500" : changeColor(item.change)}`}>
                          {item.change === null ? "Belum ada pembanding" : formatChange(item.change)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 3. EVALUASI */}
          <section className="group relative min-w-0 overflow-hidden rounded-3xl border border-blue-300/15 bg-gradient-to-br from-[#132F5C] via-[#0C1D3B] to-[#060D1F] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_16px_40px_-20px_rgba(0,0,0,0.6)] transition-all duration-300 hover:border-blue-300/30 hover:shadow-[0_18px_40px_-18px_rgba(37,99,235,0.35)] motion-reduce:transition-none">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-blue-200/60 to-transparent" />
            <div className="relative z-10">
              <div className="mb-4 flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-300 ring-1 ring-inset ring-cyan-300/20">
                  <Target size={18} />
                </span>
                <h3 className="text-xs font-bold">Evaluasi dan Rekomendasi</h3>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* SUDAH BAIK */}
                <div className="rounded-2xl border border-emerald-300/20 bg-gradient-to-br from-[#092B32] via-[#081D2B] to-[#071326] p-4">
                  <div className="flex items-center gap-2 text-emerald-300">
                    <Award size={20} />
                    <span className="text-[11px] font-bold">Sudah Baik</span>
                  </div>
                  <p className="mb-3 mt-1 text-[10px] leading-relaxed text-slate-400">Parameter yang sudah mencapai target. Pertahankan performanya.</p>

                  <ul className="space-y-2 text-[11px] text-slate-300">
                    {achievements.map((item) => (
                      <li key={item.key} className="flex gap-2.5 rounded-xl border border-white/[0.08] bg-[#10243D]/90 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.025)]">
                        <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" />
                        <div className="min-w-0">
                          <b className="text-white">
                            {item.label} ({formatNumber(item.value)}%)
                          </b>
                          {item.raw && <span className="block">{item.raw}</span>}
                        </div>
                      </li>
                    ))}

                    {!achievements.length && <li className="rounded-xl border border-white/[0.06] bg-[#071326]/75 p-3">Belum ada parameter yang mencapai {TARGET_SCORE}%.</li>}
                  </ul>
                </div>

                {/* PERBAIKI BULAN DEPAN */}
                <div className="rounded-2xl border border-amber-300/20 bg-gradient-to-br from-[#302711] via-[#1B1B25] to-[#071326] p-4">
                  <div className="flex items-center gap-2 text-amber-300">
                    <Target size={20} />
                    <span className="text-[11px] font-bold">Perbaiki Bulan Depan</span>
                  </div>
                  <p className="mb-3 mt-1 text-[10px] leading-relaxed text-slate-400">Parameter yang perlu ditingkatkan untuk memperbaiki skor kinerja.</p>

                  <ol className="space-y-2 text-[11px] text-slate-300">
                    {improvements.map((item, index) => (
                      <li key={item.key} className="flex gap-2.5 rounded-xl border border-white/[0.08] bg-[#10243D]/90 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.025)]">
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-amber-400/20 text-[10px] font-bold text-amber-200">{index + 1}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <b className="text-white">
                              {item.label} ({formatNumber(item.value)}%)
                            </b>
                            <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">Potensi +{formatNumber(item.potential)} poin</span>
                          </div>
                          {item.raw && <span className="block">{item.raw}</span>}
                        </div>
                      </li>
                    ))}

                    {!improvements.length && <li className="rounded-xl border border-white/[0.06] bg-[#071326]/75 p-3">Semua parameter sudah 100%. Pertahankan.</li>}
                  </ol>
                </div>
              </div>
            </div>
          </section>

          {/* 4. TREN + RIWAYAT */}
          <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 border-t border-white/10 pt-4 lg:grid-cols-2">
            {/* TREND CHART */}
            <section className="flex min-w-0 flex-col group relative min-w-0 overflow-hidden rounded-3xl border border-blue-300/15 bg-gradient-to-br from-[#132F5C] via-[#0C1D3B] to-[#060D1F] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_16px_40px_-20px_rgba(0,0,0,0.6)] transition-all duration-300 hover:border-blue-300/30 hover:shadow-[0_18px_40px_-18px_rgba(37,99,235,0.35)] motion-reduce:transition-none sm:p-5">
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-blue-200/60 to-transparent" />
              <div className="relative z-10 flex min-w-0 flex-1 flex-col">
                <div className="mb-3 flex min-w-0 items-center gap-2 border-b border-white/10 pb-3">
                  <TrendingUp size={20} className="text-[#66C9F2]" />

                  <div>
                    <h3 className="text-xs font-bold">Tren Final Score</h3>
                    <p className="text-[10px] text-[#AFC2D8]">Perkembangan nilai akhir berdasarkan data yang tersedia</p>
                  </div>
                </div>

                <div className="relative min-h-0 w-full min-w-0 rounded-2xl border border-white/[0.07] bg-[#071426]/45 px-2 py-3 sm:px-3">
                  <Chart type="area" height={260} width="100%" options={chartOptions} series={chartSeries} />
                </div>
              </div>
            </section>

            {/* HISTORY */}
            <section className="flex min-w-0 flex-col group relative min-w-0 overflow-hidden rounded-3xl border border-blue-300/15 bg-gradient-to-br from-[#132F5C] via-[#0C1D3B] to-[#060D1F] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_16px_40px_-20px_rgba(0,0,0,0.6)] transition-all duration-300 hover:border-blue-300/30 hover:shadow-[0_18px_40px_-18px_rgba(37,99,235,0.35)] motion-reduce:transition-none sm:p-5">
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-blue-200/60 to-transparent" />
              <div className="relative z-10 flex min-w-0 flex-1 flex-col">
                <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <History size={20} className="text-[#66C9F2]" />
                    <h3 className="text-xs font-bold">Riwayat Penilaian</h3>
                  </div>

                  <div className="flex items-center gap-3">
                    {performanceData.length > 6 && (
                      <button
                        type="button"
                        onClick={() => setShowAllHistory((current) => !current)}
                        className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[11px] font-semibold text-cyan-300 underline-offset-4 transition hover:text-cyan-200 hover:underline focus:outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-[#60A5FA]/60"
                        aria-expanded={showAllHistory}
                      >
                        {showAllHistory ? "Tampilkan Ringkas" : "Lihat Semua"}
                        {showAllHistory ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 content-start items-start gap-2.5 sm:grid-cols-3">
                  {historyItems.map((item) => {
                    const period = item.period_key;
                    const active = period === selectedPeriod;
                    const historyScore = toPercent(item.final_score);
                    const historyColor = getScoreColor(historyScore);
                    return (
                      <button
                        key={period}
                        type="button"
                        onClick={() => {
                          setSelectedYear(period.slice(0, 4));
                          setSelectedMonth(period.slice(5, 7));
                        }}
                        aria-pressed={active}
                        className={`group/history relative flex min-h-[76px] flex-col items-center justify-center overflow-hidden rounded-2xl border bg-[#0A1729] px-2.5 py-3 text-center transition-all duration-300 motion-reduce:transition-none ${
                          active ? "scale-[1.02] bg-[#10213A]" : "hover:-translate-y-0.5 hover:bg-[#10213A]"
                        }`}
                        style={{
                          borderColor: `${historyColor}${active ? "FF" : "B8"}`,
                          boxShadow: active ? `0 0 0 1px ${historyColor}55, 0 0 18px ${historyColor}55, inset 0 0 16px ${historyColor}18` : `0 0 10px ${historyColor}30, inset 0 0 10px ${historyColor}0D`,
                        }}
                        title={`${getMonthName(period)} ${period.slice(0, 4)} — ${formatPercent(item.final_score)}`}
                      >
                        <p className="text-[11px] text-slate-400">
                          {getShortMonth(period)} {period.slice(2, 4)}
                        </p>

                        <span aria-hidden="true" className="my-1 h-px w-8 rounded-full opacity-80" style={{ backgroundColor: historyColor, boxShadow: `0 0 8px ${historyColor}` }} />
                        <p className="text-sm font-extrabold tabular-nums text-white">{formatPercent(item.final_score)}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* 5. TOP 3 */}
          <div className="border-t border-white/10 pt-4">
            <TopThree employees={topThree} periodLabel={`${getMonthName(selectedPeriod)} ${selectedYear}`} />
          </div>
        </>
      )}
    </div>
  );
}
