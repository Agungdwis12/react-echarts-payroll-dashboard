import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { getPerformanceAssessment, getPerformancePeriod } from "../services/dashboardService";
import Chart from "react-apexcharts";
import type { ApexOptions } from "apexcharts";
import type { LucideIcon } from "lucide-react";
import { Award, CalendarDays, ChartNoAxesCombined, Clock3, AlertTriangle, Database, Heart, History, Layers, TrendingUp, Trophy, Users, BriefcaseBusiness, Target, RefreshCw, ChevronDown, ChevronUp, Crown } from "lucide-react";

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
        className={`flex h-7 w-full items-center justify-between gap-1.5 rounded-lg border border-[#2B3D52] bg-[#142238] px-2.5 text-left text-[10px] leading-tight outline-none transition-colors ${
          disabled ? "cursor-not-allowed opacity-50" : open ? "border-blue-500 ring-1 ring-blue-500/30" : "hover:border-slate-500 focus:border-blue-500"
        }`}
      >
        <span className={`min-w-0 flex-1 truncate text-[11px] leading-tight ${hasValue ? "text-slate-200" : "text-slate-400"}`}>{displayValue || placeholder}</span>
        <ChevronDown size={14} className={`shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && !disabled && <div className="absolute left-0 top-full z-[100] mt-1 w-full min-w-0 overflow-hidden rounded-lg border border-[#2B3D52] bg-[#142238] shadow-xl">{children}</div>}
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
};

type PerformancePeriod = {
  period_month: string;
  jumlah_data?: number;
  nilai_akhir_tim?: number;
  nilai_akhir_unit_a?: number;
  nilai_akhir_unit_b?: number;
  nilai_akhir_unit_c?: number;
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

const EMPLOYEE_NAME = "Andi Pratama";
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

const getPredicate = (score: number) => {
  if (score >= 90) return "Sangat Baik";
  if (score >= 80) return "Baik";
  if (score >= 70) return "Cukup";
  return "Kurang";
};

const getScoreColor = (score: number) => {
  if (score >= 90) {
    return { background: "#DDF3EC", text: "#087F68", label: "Sangat Baik" };
  }
  if (score >= 80) {
    return { background: "#DCE8F8", text: "#245B9B", label: "Baik" };
  }
  if (score >= 70) {
    return { background: "#FFF0D6", text: "#9A6700", label: "Cukup" };
  }
  return { background: "#FCE4E4", text: "#B42318", label: "Kurang" };
};

const getInitials = (name: string) =>
  name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const normalizeName = (value?: string) => (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const isMe = (item: PerformanceAssessment) => normalizeName(item.employee_name) === normalizeName(EMPLOYEE_NAME);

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
  { color: "#C98A59", label: "Outstanding Performer", photo: "h-16 w-16 sm:h-24 sm:w-24", step: "h-14 sm:h-[68px]" },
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

function TopThree({ employees, allRows, periodLabel }: { employees: PerformanceAssessment[]; allRows: PerformanceAssessment[]; periodLabel: string }) {
  // Urutan podium: juara 2, juara 1, juara 3.
  const podium = [1, 0, 2].filter((index) => employees[index]);

  return (
    <section className="relative isolate overflow-hidden rounded-xl border border-[#E6B93D]/40 bg-gradient-to-b from-[#1B2F5C] via-[#183A5A] to-[#0F2038] px-2 pt-5 shadow-lg sm:px-6">
      <PodiumBackground />

      <div className="relative text-center">
        <h3 className="mt-2 text-base font-extrabold sm:text-xl">Top 3 Karyawan Payroll Operation</h3>
        <p className="mt-1 text-[11px] text-[#AFC2D8] sm:text-xs">Periode {periodLabel}</p>
      </div>

      <div className="relative mx-auto mt-5 flex max-w-3xl items-end justify-center gap-2 sm:gap-4">
        {podium.map((index) => {
          const employee = employees[index];
          // Skor sama mendapat peringkat yang sama.
          const rank = 1 + allRows.filter((item) => toPercent(item.final_score) > toPercent(employee.final_score)).length;
          const style = RANK_STYLES[rank - 1];

          return (
            <div key={employee.employee_id ?? employee.employee_name} className="flex min-w-0 flex-1 flex-col items-center text-center">
              {rank === 1 && <Crown size={34} color={style.color} fill={style.color} className="mb-1" />}

              <div
                className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border-4 bg-[#203D5B] text-xl font-bold ${style.photo}`}
                style={{ borderColor: style.color, boxShadow: `0 0 24px ${style.color}55` }}
              >
                {getInitials(employee.employee_name)}
                {employee.image_url && (
                  <img key={employee.image_url} src={employee.image_url} alt={`Foto ${employee.employee_name}`} className="absolute inset-0 h-full w-full object-cover" onError={(event) => (event.currentTarget.style.display = "none")} />
                )}
              </div>

              <p className="mt-2 w-full break-words text-xs font-bold leading-tight sm:text-sm">{employee.employee_name}</p>
              <p className="mt-0.5 w-full break-words text-[10px] text-[#AFC2D8]">
                {employee.position || "Payroll"} · {employee.unit_name}
              </p>
              <p className="mt-1 text-lg font-extrabold sm:text-2xl" style={{ color: style.color }}>
                {formatPercent(employee.final_score)}
              </p>

              <div
                className={`mt-2 flex w-full flex-col items-center justify-center rounded-t-xl border border-b-0 ${style.step}`}
                style={{ borderColor: `${style.color}66`, background: `linear-gradient(${style.color}40, ${style.color}0D)` }}
              >
                <span className="text-2xl font-extrabold sm:text-2xl" style={{ color: style.color }}>
                  {rank}
                </span>
                <span className="text-xs font-bold text-white">{style.label}</span>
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

  // Data seluruh karyawan per periode yang ada di database.
  const [rowsByPeriod, setRowsByPeriod] = useState<Record<string, PerformanceAssessment[]>>({});
  const [periods, setPeriods] = useState<string[]>([]);
  const [failedPeriods, setFailedPeriods] = useState<string[]>([]);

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

  // Jika periode terpilih tidak ada di database, pilih periode terbaru.
  useEffect(() => {
    if (!periods.length || periods.includes(selectedPeriod)) return;
    const latestPeriod = periods[periods.length - 1];
    setSelectedYear(latestPeriod.slice(0, 4));
    setSelectedMonth(latestPeriod.slice(5, 7));
  }, [periods, selectedPeriod]);

  // ===================================================
  // FETCH ALL MONTHS ONCE
  // Mengubah bulan tidak memanggil API lagi.
  // ===================================================

  const fetchPerformanceData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const periodResponse = await getPerformancePeriod();
      const safePeriods: PerformancePeriod[] = Array.isArray(periodResponse) ? periodResponse : [];

      const listedPeriods = [...new Set(safePeriods.filter((item) => item.period_month && Number(item.jumlah_data ?? 1) > 0).map((item) => getPeriodKey(item.period_month)))].sort();

      const result: Record<string, PerformanceAssessment[]> = {};
      const failed: string[] = [];
      const batchSize = 2;

      for (let i = 0; i < listedPeriods.length; i += batchSize) {
        await Promise.all(
          listedPeriods.slice(i, i + batchSize).map(async (period) => {
            try {
              const response = await getPerformanceAssessment(period);
              result[period] = Array.isArray(response) ? response : [];
            } catch (err) {
              console.warn(`Performance ${period} gagal dimuat:`, err);
              failed.push(period);
            }
          }),
        );
      }

      setRowsByPeriod(result);
      setFailedPeriods(failed.sort());
      // Bulan tanpa data tidak ditampilkan di filter.
      // Bulan yang gagal dimuat tetap ada agar tidak dianggap kosong.
      setPeriods(listedPeriods.filter((period) => failed.includes(period) || result[period]?.length));
    } catch (err) {
      console.error("My Performance dashboard error:", err);
      setError(err instanceof Error ? err.message : "Gagal mengambil data performa karyawan.");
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

  // Satu record per bulan untuk karyawan ini (input_id terbaru).
  const performanceData = useMemo(
    () =>
      periods.flatMap((period) => {
        const mine = (rowsByPeriod[period] ?? []).filter(isMe).sort((a, b) => toNumber(b.input_id) - toNumber(a.input_id));
        return mine.length ? [{ ...mine[0], period_key: period }] : [];
      }),
    [periods, rowsByPeriod],
  );

  const selectedRows = rowsByPeriod[selectedPeriod] ?? [];
  const selected = performanceData.find((item) => item.period_key === selectedPeriod) ?? null;

  // Pembanding selalu bulan kalender sebelumnya.
  const previousKey = selectedYear && selectedMonth ? getPreviousPeriod(selectedPeriod) : "";
  const previous = performanceData.find((item) => item.period_key === previousKey) ?? null;

  const score = selected ? toPercent(selected.final_score) : 0;
  const scoreChange = selected && previous ? score - toPercent(previous.final_score) : null;
  const scoreColor = getScoreColor(score);

  const myRank = 1 + selectedRows.filter((item) => toPercent(item.final_score) > score).length;
  const topThree = [...selectedRows].sort((a, b) => toPercent(b.final_score) - toPercent(a.final_score)).slice(0, 3);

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
    },
    colors: ["#35D6B0"],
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
      colors: ["#D9FFF4"],
      strokeColors: "#35D6B0",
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
        color: "#42617F",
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
      borderColor: "#294663",
      strokeDashArray: 4,
      padding: {
        top: 14,
        right: 12,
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

  const card = "rounded-xl border border-[#294663] bg-[#142B46] shadow-[0_8px_24px_rgba(2,12,27,0.16)]";

  // ===================================================
  // LOADING
  // ===================================================

  if (loading) {
    return (
      <div className="flex min-h-[350px] flex-col items-center justify-center gap-3 text-[#AFC2D8]">
        <RefreshCw size={28} className="animate-spin text-[#36B99A]" />
        <p className="text-sm">Memuat data kinerja...</p>
      </div>
    );
  }

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="w-full min-w-0 max-w-none space-y-3 overflow-x-hidden pb-5 text-white">
      {/* HEADER */}
      <div className="flex min-w-0 flex-col justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">Kinerja Saya</h1>

          <p className="mt-1 text-[11px] text-[#AFC2D8]">Dashboard performa individu Departemen Payroll Operation.</p>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2 md:justify-end">
          <span className="mr-1 text-[10px] text-[#AFC2D8]">Periode Penilaian</span>

          {/* FILTER BULAN */}
          <div className="w-[132px] max-w-full">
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
                    className={`w-full rounded-md px-2.5 py-2 text-left text-[11px] transition-colors ${selectedMonth === month ? "bg-blue-600/25 font-semibold text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}
                  >
                    {monthNames[month]}
                  </button>
                ))}
              </div>
            </FilterDropdown>
          </div>

          {/* FILTER TAHUN */}
          <div className="w-[88px] max-w-full">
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
                    className={`w-full rounded-md px-2.5 py-2 text-left text-[11px] transition-colors ${selectedYear === year ? "bg-blue-600/25 font-semibold text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}
                  >
                    {year}
                  </button>
                ))}
              </div>
            </FilterDropdown>
          </div>

          {/* REFRESH */}
          <button
            type="button"
            onClick={() => void fetchPerformanceData()}
            disabled={loading}
            className="inline-flex h-7 items-center justify-center gap-1.5 rounded-lg border border-[#2B3D52] bg-[#142238] px-2.5 text-[10px] font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      {failedPeriods.length > 0 && (
        <p className="flex items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
          <AlertTriangle size={14} className="shrink-0" />
          Data gagal dimuat: {failedPeriods.map((period) => `${getMonthName(period)} ${period.slice(0, 4)}`).join(", ")}. Tekan Refresh untuk mencoba lagi.
        </p>
      )}

      {error || !selected ? (
        <div className={`${card} flex min-h-[300px] flex-col items-center justify-center p-6 text-center`}>
          <Database size={32} className="mb-3 text-[#AFC2D8]" />
          <h2 className="text-base font-bold text-white">Data Kinerja Tidak Tersedia</h2>
          <p className="mt-2 max-w-md text-xs text-[#AFC2D8]">{error || (periods.length ? `Belum ada data penilaian ${EMPLOYEE_NAME} pada ${getMonthName(selectedPeriod)} ${selectedYear}.` : "Belum ada data penilaian di database.")}</p>
        </div>
      ) : (
        <>
          {/* 1. PROFILE / FINAL SCORE / PERUBAHAN + PERINGKAT */}
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_0.85fr]">
            <div className={`${card} flex min-h-[130px] min-w-0 items-center gap-4 p-4`}>
              <div className="relative flex h-[78px] w-[78px] shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#35D6B0] bg-gradient-to-br from-[#315D7D] to-[#142B46] text-2xl font-bold text-white shadow-lg">
                {getInitials(selected.employee_name)}
                {selected.image_url && (
                  <img key={selected.image_url} src={selected.image_url} alt={selected.employee_name} className="absolute inset-0 h-full w-full object-cover" onError={(event) => (event.currentTarget.style.display = "none")} />
                )}
              </div>

              <div className="min-w-0">
                <h2 className="truncate text-base font-bold">{selected.employee_name}</h2>
                <span className="mt-1 inline-block rounded-full bg-[#4EA9E8]/15 px-3 py-1 text-[10px] text-[#A9D8F5]">{selected.position || "Payroll"}</span>
                <div className="mt-2 space-y-1 text-[10px] text-[#C6D5E5]">
                  <p className="flex items-center gap-2">
                    <BriefcaseBusiness size={12} />
                    Departemen Payroll Operation
                  </p>
                  <p className="flex items-center gap-2">
                    <Users size={12} />
                    Unit: {selected.unit_name ?? "-"}
                  </p>
                </div>
              </div>
            </div>

            <div className="relative flex min-h-[130px] min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl border border-[#35C9D8]/80 bg-gradient-to-br from-[#1C4260] to-[#142B46] p-4 shadow-lg shadow-cyan-950/20">
              <div>
                <p className="text-xs font-semibold text-[#D5E6F7]">
                  Final Score {getMonthName(selectedPeriod)} {selectedYear}
                </p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight">{formatScore(selected.final_score)}</h2>
                <span className="mt-2 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[10px] font-bold" style={{ color: scoreColor.text, backgroundColor: scoreColor.background }}>
                  {selected.predicate || getPredicate(score)}
                </span>
                <p className="mt-2 text-[11px] text-[#D5E6F7]">{score >= TARGET_SCORE ? `Target ${TARGET_SCORE} tercapai` : `Kurang ${formatNumber(TARGET_SCORE - score)} poin menuju target ${TARGET_SCORE}`}</p>
              </div>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-yellow-400/10 text-yellow-300">
                <Trophy size={35} strokeWidth={1.5} />
              </div>
            </div>

            <div className={`${card} min-h-[130px] min-w-0 p-4 sm:col-span-2 lg:col-span-1`}>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#D5E6F7]">Perubahan Skor</p>
                <ChartNoAxesCombined size={22} className="text-emerald-400" />
              </div>
              <p className={`mt-1 text-xl font-extrabold ${scoreChange === null ? "text-[#AFC2D8]" : changeColor(scoreChange)}`}>{scoreChange === null ? "-" : formatChange(scoreChange)}</p>
              <p className="mt-1 text-[10px] text-[#AFC2D8]">{previous ? `Bulan sebelumnya: ${formatScore(previous.final_score)}` : "Belum ada data bulan sebelumnya"}</p>
              <div className="mt-2 border-t border-[#294663] pt-2">
                <p className="text-[10px] text-[#AFC2D8]">Peringkat Saya (Payroll Operation)</p>
                <p className="text-lg font-bold text-white">
                  #{myRank} <span className="text-[11px] font-normal text-[#AFC2D8]">dari {selectedRows.length} karyawan</span>
                </p>
              </div>
            </div>
          </div>

          {/* 2. PARAMETER */}
          <section className={`${card} p-4`}>
            <div className="mb-4 flex items-center gap-2">
              <Layers size={20} className="text-[#66C9F2]" />
              <div>
                <h3 className="text-sm font-bold">Rincian Parameter Kinerja</h3>
                <p className="text-[10px] text-[#AFC2D8]">Nilai kontribusi setiap parameter terhadap Final Score</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {parameterDetails.map((item) => {
                const contribution = (item.value * item.weight) / 100;

                const scoreStyle =
                  item.value >= 90
                    ? {
                        text: "text-[#6FC6A8]",
                        bar: "bg-[#4DAD88]",
                      }
                    : item.value >= 80
                      ? {
                          text: "text-[#79A9D8]",
                          bar: "bg-[#568FC5]",
                        }
                      : item.value >= 70
                        ? {
                            text: "text-[#D6B66F]",
                            bar: "bg-[#B99548]",
                          }
                        : {
                            text: "text-[#D98282]",
                            bar: "bg-[#BD6262]",
                          };

                return (
                  <div key={item.key} className="min-w-0 rounded-xl border border-l-[3px] border-[#294663] bg-[#193652] p-3" style={{ borderLeftColor: item.color }}>
                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        style={{
                          color: item.color,
                          backgroundColor: `${item.color}20`,
                        }}
                      >
                        <item.icon size={16} />
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-semibold">{item.label}</p>
                        <p className="text-[10px] text-[#AFC2D8]">Bobot {item.weight}%</p>
                      </div>

                      <div className="text-right">
                        <p className={`text-lg font-bold ${scoreStyle.text}`}>
                          {formatContribution(contribution)}/{item.weight}
                        </p>
                        <p className="text-[9px] text-[#8294AD]">{item.value >= 100 ? "100%" : `${item.value.toFixed(2).replace(".", ",")}%`}</p>
                      </div>
                    </div>

                    <div className="mt-2.5 h-[7px] overflow-hidden rounded-full bg-[#294663]">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${scoreStyle.bar}`}
                        style={{
                          width: `${Math.max(0, Math.min(item.value, 100))}%`,
                        }}
                      />
                    </div>

                    <p className="mt-2 text-[11px] text-[#DCE6F4]">{item.raw ?? "Rincian angka belum tersedia"}</p>

                    <p className={`mt-1 text-[10px] font-semibold ${item.change === null ? "text-[#8294AD]" : changeColor(item.change)}`}>{item.change === null ? "Belum ada pembanding" : formatChange(item.change)}</p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. EVALUASI */}
          <section className={`${card} p-4`}>
            <div className="mb-4 flex items-center gap-2">
              <Target size={20} className="text-[#66C9F2]" />
              <h3 className="text-sm font-bold">Evaluasi dan Rekomendasi</h3>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* SUDAH BAIK */}
              <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3">
                <div className="flex items-center gap-2 text-[#55E4C0]">
                  <Award size={20} />
                  <span className="text-xs font-bold">Sudah Baik</span>
                </div>

                <p className="mb-3 mt-2 text-[10px] leading-relaxed text-[#AFC2D8]"> Parameter yang sudah mencapai target. Pertahankan performanya.</p>

                <ul className="space-y-2 text-[11px] text-[#C7D5E6]">
                  {achievements.map((item) => (
                    <li key={item.key}>
                      <b className="text-white">
                        {item.label} ({formatNumber(item.value)}%)
                      </b>
                      {item.raw && <span className="block">{item.raw}</span>}
                    </li>
                  ))}

                  {!achievements.length && <li>Belum ada parameter yang mencapai {TARGET_SCORE}%.</li>}
                </ul>
              </div>

              {/* PERBAIKI BULAN DEPAN */}
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3">
                <div className="flex items-center gap-2 text-amber-300">
                  <Target size={20} />
                  <span className="text-xs font-bold">Perbaiki Bulan Depan</span>
                </div>

                <p className="mb-3 mt-2 text-[10px] leading-relaxed text-[#AFC2D8]"> Parameter yang perlu ditingkatkan untuk memperbaiki skor kinerja.</p>

                <ol className="space-y-2 text-[11px] text-[#C7D5E6]">
                  {improvements.map((item, index) => (
                    <li key={item.key}>
                      <b className="text-white">
                        {index + 1}. {item.label} ({formatNumber(item.value)}%)
                      </b>
                      <span className="block">
                        {item.raw ? `${item.raw}. ` : ""}
                        Potensi hingga +{formatNumber(item.potential)} poin.
                      </span>
                    </li>
                  ))}

                  {!improvements.length && <li>Semua parameter sudah 100%. Pertahankan.</li>}
                </ol>
              </div>
            </div>
          </section>

          {/* 4. TREN + RIWAYAT */}
          <div className="grid min-w-0 grid-cols-1 items-stretch gap-3 lg:grid-cols-2">
            {/* TREND CHART */}
            <section className={`${card} flex min-w-0 flex-col p-4`}>
              <div className="mb-1 flex items-center gap-2">
                <TrendingUp size={20} className="text-[#66C9F2]" />

                <div>
                  <h3 className="text-sm font-bold">Tren Final Score</h3>
                  <p className="text-[10px] text-[#AFC2D8]">Perkembangan nilai akhir berdasarkan data yang tersedia</p>
                </div>
              </div>

              <div className="relative min-h-[250px] flex-1">
                <div className="absolute inset-0">
                  <Chart type="area" height="100%" options={chartOptions} series={chartSeries} />
                </div>
              </div>
            </section>

            {/* HISTORY */}
            <section className={`${card} flex min-w-0 flex-col p-4`}>
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <History size={20} className="text-[#66C9F2]" />
                  <h3 className="text-sm font-bold">Riwayat Penilaian</h3>
                </div>

                <div className="flex items-center gap-3">
                  {performanceData.length > 6 && (
                    <button
                      type="button"
                      onClick={() => setShowAllHistory((current) => !current)}
                      className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[11px] font-semibold text-[#60A5FA] underline-offset-4 transition hover:text-[#93C5FD] hover:underline focus:outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-[#60A5FA]/60"
                      aria-expanded={showAllHistory}
                    >
                      {showAllHistory ? "Tampilkan Ringkas" : "Lihat Semua"}
                      {showAllHistory ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid flex-1 auto-rows-fr grid-cols-3 gap-2">
               {historyItems.map((item) => {
                const period = item.period_key;
                const active = period === selectedPeriod;
                const historyScore = toPercent(item.final_score);
                const historyColor = historyScore >= 90 ? { text: "#6FC6A8" } : historyScore >= 80 ? { text: "#79A9D8" } : historyScore >= 70 ? { text: "#D6B66F" } : { text: "#D98282" };
                return (
                  <button
                    key={period}
                    type="button"
                    onClick={() => {
                      setSelectedYear(period.slice(0, 4));
                      setSelectedMonth(period.slice(5, 7));
                    }}
                    className="rounded-xl border border-[#294663] bg-[#193652] px-2 py-3 text-center transition-all hover:border-[#66C9F2]/60"
                    style={active ? { borderColor: historyColor.text, backgroundColor: `${historyColor.text}20` } : undefined}
                  >
                    <p className="text-xs text-[#C6D5E5]">
                      {getShortMonth(period)} {period.slice(2, 4)}
                    </p>

                    <p className="mt-2 text-xs font-bold" style={{ color: historyColor.text }}>
                      {formatPercent(item.final_score)}
                    </p>
                  </button>
                );
                })}
              </div>
            </section>
          </div>

          {/* 5. TOP 3 */}
          <TopThree employees={topThree} allRows={selectedRows} periodLabel={`${getMonthName(selectedPeriod)} ${selectedYear}`} />
        </>
      )}
    </div>
  );
}
