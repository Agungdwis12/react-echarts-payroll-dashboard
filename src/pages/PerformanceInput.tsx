import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CalendarDays, Check, CheckCircle2, ClipboardList, Info, Loader2, Plus, Search, Trash2, Users, Pencil, X } from "lucide-react";
import FilterDropdown from "../components/dashboard/FilterDropdown";

const API = "/api/performance";
type Unit = {
  unit_id: number;
  unit_name: string;
};

type PerformanceRow = {
  employee_id: number;
  employee_name: string;
  position: string;
  unit_id: number;
  unit_name: string;
  input_id: number | null;
  late_frequency: number | "";
  attendance_days: number | "";
  attitude_score: number | "";
  total_sla_jobs: number | "";
  completed_on_time: number | "";
  total_payroll_processed: number | "";
  incorrect_payroll: number | "";
  additional_jobs: number | "";
};

type FieldKey = "late_frequency" | "attendance_days" | "attitude_score" | "total_sla_jobs" | "completed_on_time" | "total_payroll_processed" | "incorrect_payroll" | "additional_jobs";

const fields: {
  key: FieldKey;
  label: string;
  group: string;
  width: string;
}[] = [
  { key: "late_frequency", label: "Terlambat (kali)", group: "attendance", width: "112px" },
  { key: "attendance_days", label: "Hadir (hari)", group: "attendance", width: "112px" },
  { key: "attitude_score", label: "Skor sikap", group: "attendance", width: "112px" },
  { key: "total_sla_jobs", label: "Total SLA", group: "sla", width: "112px" },
  { key: "completed_on_time", label: "Tepat waktu", group: "sla", width: "112px" },
  { key: "total_payroll_processed", label: "Diproses", group: "payroll", width: "112px" },
  { key: "incorrect_payroll", label: "Salah", group: "payroll", width: "100px" },
  { key: "additional_jobs", label: "Pekerjaan tambahan", group: "other", width: "150px" },
];

const emptyValue = (value: unknown): number | "" => (value === null || value === undefined || value === "" ? "" : Number(value));

const mapApiRow = (item: any): PerformanceRow => ({
  employee_id: Number(item.employee_id),
  employee_name: item.employee_name,
  position: item.position || "-",
  unit_id: Number(item.unit_id),
  unit_name: item.unit_name,
  input_id: item.input_id ? Number(item.input_id) : null,
  late_frequency: emptyValue(item.late_frequency),
  attendance_days: emptyValue(item.attendance_days),
  attitude_score: emptyValue(item.attitude_score),
  total_sla_jobs: emptyValue(item.total_sla_jobs),
  completed_on_time: emptyValue(item.completed_on_time),
  total_payroll_processed: emptyValue(item.total_payroll_processed),
  incorrect_payroll: emptyValue(item.incorrect_payroll),
  additional_jobs: emptyValue(item.additional_jobs),
});

const isFilled = (row: PerformanceRow) => fields.every(({ key }) => row[key] !== "");

// True jika minimal ada satu parameter penilaian yang diisi.
// Baris yang seluruh parameternya kosong tidak perlu dibuat sebagai record baru.
const hasAnyInput = (row: PerformanceRow) => fields.some(({ key }) => row[key] !== "");

const getError = (row: PerformanceRow) => {
  if (row.completed_on_time !== "" && row.total_sla_jobs !== "" && Number(row.completed_on_time) > Number(row.total_sla_jobs)) {
    return "Tepat waktu melebihi total SLA";
  }

  if (row.attitude_score !== "" && (Number(row.attitude_score) < 0 || Number(row.attitude_score) > 100)) {
    return "Skor sikap harus 0–100";
  }

  if (row.attendance_days !== "" && Number(row.attendance_days) > 31) {
    return "Jumlah hari hadir tidak valid";
  }

  return "";
};

// Normalisasi nilai periode dari PostgreSQL menjadi YYYY-MM.
// Mendukung DATE ISO, timestamp ISO, YYYY-MM, dan DD/MM/YYYY atau DD-MM-YYYY.
const normalizePeriod = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "";
  const raw = String(value).trim();

  const isoMatch = raw.match(/^(\d{4})-(\d{2})(?:-\d{2})?(?:T.*)?$/);
  if (isoMatch) {
    const month = Number(isoMatch[2]);
    return month >= 1 && month <= 12 ? `${isoMatch[1]}-${isoMatch[2]}` : "";
  }

  const localMatch = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (localMatch) {
    const month = Number(localMatch[2]);
    return month >= 1 && month <= 12 ? `${localMatch[3]}-${String(month).padStart(2, "0")}` : "";
  }

  return "";
};

const formatMonth = (period: string) => {
  if (!/^\d{4}-\d{2}$/.test(period)) return "-";
  const [year, month] = period.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });
};

const getNextPeriod = (periods: string[]) => {
  if (periods.length > 0) {
    const sortedPeriods = [...periods].sort();
    const latest = sortedPeriods[sortedPeriods.length - 1];
    const [year, month] = latest.split("-").map(Number);
    const next = new Date(year, month, 1);
    return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
  }

  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

export default function PerformanceInput() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [selectedUnit, setSelectedUnit] = useState(""); // Kosong = semua karyawan
  // Periode dikosongkan dahulu sampai daftar periode database selesai dimuat.
  const [selectedMonth, setSelectedMonth] = useState("");
  const [selectedYear, setSelectedYear] = useState("");
  const [availablePeriods, setAvailablePeriods] = useState<string[]>([]);
  const period = `${selectedYear}-${selectedMonth}`;
  const [rows, setRows] = useState<PerformanceRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingEmployeeId, setEditingEmployeeId] = useState<number | null>(null);
  const [editingOriginal, setEditingOriginal] = useState<PerformanceRow | null>(null);
  const [deleteConfirmRow, setDeleteConfirmRow] = useState<PerformanceRow | null>(null);
  const [openMonthFilter, setOpenMonthFilter] = useState(false);
  const [openYearFilter, setOpenYearFilter] = useState(false);
  const [openUnitFilter, setOpenUnitFilter] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState<"success" | "error" | "info">("info");
  const [showAddPeriodModal, setShowAddPeriodModal] = useState(false);
  const [newPeriod, setNewPeriod] = useState("");
  const [creatingPeriod, setCreatingPeriod] = useState(false);
  const [showDeletePeriodConfirm, setShowDeletePeriodConfirm] = useState(false);
  const [deletingPeriod, setDeletingPeriod] = useState(false);
  const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState(false);
  const [isYearDropdownOpen, setIsYearDropdownOpen] = useState(false);

  const showNotice = (message: string, type: "success" | "error" | "info" = "info") => {
    setNotice(message);
    setNoticeType(type);
  };

  // =====================================================
  // LOAD AVAILABLE PERIODS FROM DATABASE
  // =====================================================
  const loadPeriods = useCallback(async (preferredPeriod?: string) => {
    try {
      const response = await fetch(`${API}/periode`);
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Gagal mengambil periode dari database.");
      }

      const periodRows: Record<string, unknown>[] = Array.isArray(result.data) ? (result.data as Record<string, unknown>[]) : [];

      // Semua periode aktif dari database ditampilkan, tanpa filter tahun hardcode.
      const periods = Array.from(new Set(periodRows.map((item) => normalizePeriod(item.period_month ?? item.period ?? item.month ?? item.period_bulan ?? item.periode_bulan)).filter((value): value is string => Boolean(value)))).sort();

      setAvailablePeriods(periods);

      const targetPeriod = preferredPeriod && periods.includes(preferredPeriod) ? preferredPeriod : periods[periods.length - 1] || "";

      if (targetPeriod) {
        const [year, month] = targetPeriod.split("-");
        setSelectedYear(year);
        setSelectedMonth(month);
      } else {
        setSelectedYear("");
        setSelectedMonth("");
      }

      return periods;
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Gagal mengambil periode.", "error");
      return [];
    }
  }, []);

  // =====================================================
  // LOAD MASTER UNIT
  // =====================================================
  const loadUnits = useCallback(async () => {
    try {
      const response = await fetch(`${API}/employees`);
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Gagal mengambil data unit.");
      }

      const unitMap = new Map<number, Unit>();

      (result.data as Unit[]).forEach((item: Unit) => {
        unitMap.set(Number(item.unit_id), {
          unit_id: Number(item.unit_id),
          unit_name: item.unit_name,
        });
      });

      const uniqueUnits: Unit[] = [...unitMap.values()];

      setUnits(uniqueUnits);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Gagal mengambil unit.", "error");
    }
  }, []);

  // =====================================================
  // LOAD PERFORMANCE INPUTS
  // =====================================================
  const loadInputs = useCallback(async () => {
    if (!period) return;

    setLoading(true);
    setNotice("");

    try {
      const params = new URLSearchParams({ period });
      if (selectedUnit) params.set("unit_id", selectedUnit);

      const response = await fetch(`${API}/inputs?${params.toString()}`);
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Gagal mengambil data input.");
      }

      setRows(result.data.map(mapApiRow));
    } catch (error) {
      setRows([]);
      showNotice(error instanceof Error ? error.message : "Gagal mengambil data.", "error");
    } finally {
      setLoading(false);
    }
  }, [period, selectedUnit]);

  useEffect(() => {
    loadUnits();
    loadPeriods();
  }, [loadUnits, loadPeriods]);

  useEffect(() => {
    if (selectedYear && selectedMonth) loadInputs();
  }, [loadInputs, selectedYear, selectedMonth]);

  // =====================================================
  // PROGRESS & FILTER
  // =====================================================
  const filledCount = rows.filter(isFilled).length;
  const errorCount = rows.filter(getError).length;
  const progress = rows.length ? Math.round((filledCount / rows.length) * 100) : 0;

  const filteredRows = useMemo(() => rows.filter((row) => row.employee_name.toLowerCase().includes(search.toLowerCase())), [rows, search]);

  // =====================================================
  // UPDATE INPUT
  // =====================================================
  const updateRow = (employeeId: number, key: FieldKey, value: string) => {
    setRows((current) => current.map((row) => (row.employee_id === employeeId ? { ...row, [key]: value === "" ? "" : Number(value) } : row)));
    setNotice("");
  };

  // =====================================================
  // SAVE ONE EMPLOYEE DIRECTLY TO DATABASE
  // =====================================================
  const handleSaveRow = async (row: PerformanceRow) => {
    const error = getError(row);
    if (error) {
      showNotice(`${row.employee_name}: ${error}`, "error");
      return;
    }

    if (!hasAnyInput(row)) {
      showNotice("Minimal satu parameter penilaian harus diisi.", "error");
      return;
    }

    setSaving(true);
    setNotice("");

    try {
      const payload = {
        period,
        // Endpoint POST mensyaratkan unit_id valid.
        // Saat filter "Semua Karyawan", gunakan unit asli milik karyawan ini.
        unit_id: Number(row.unit_id),
        employees: [
          {
            employee_id: row.employee_id,
            unit_id: row.unit_id,
            late_frequency: row.late_frequency,
            attendance_days: row.attendance_days,
            attitude_score: row.attitude_score,
            total_sla_jobs: row.total_sla_jobs,
            completed_on_time: row.completed_on_time,
            total_payroll_processed: row.total_payroll_processed,
            incorrect_payroll: row.incorrect_payroll,
            additional_jobs: row.additional_jobs,
          },
        ],
      };

      const response = await fetch(`${API}/inputs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Gagal menyimpan perubahan kinerja.");
      }

      setEditingEmployeeId(null);
      setEditingOriginal(null);
      await loadInputs();
      showNotice(`Perubahan data ${row.employee_name} berhasil disimpan.`, "success");
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Gagal menyimpan perubahan.", "error");
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // DELETE ONE EMPLOYEE DIRECTLY FROM DATABASE
  // =====================================================
  const handleDelete = (row: PerformanceRow) => {
    if (!row.input_id) {
      showNotice("Karyawan ini belum memiliki data penilaian yang tersimpan.", "info");
      return;
    }
    setDeleteConfirmRow(row);
  };

  const confirmDelete = async () => {
    if (!deleteConfirmRow) return;

    const row = deleteConfirmRow;
    setSaving(true);
    setNotice("");

    try {
      const response = await fetch(`${API}/inputs/${row.employee_id}?period=${encodeURIComponent(period)}`, { method: "DELETE" });
      const result = response.status === 404 ? { success: true } : await response.json();

      if (!response.ok && response.status !== 404) {
        throw new Error(result.message || "Gagal menghapus data penilaian.");
      }
      if (response.ok && !result.success) {
        throw new Error(result.message || "Gagal menghapus data penilaian.");
      }

      setDeleteConfirmRow(null);
      if (editingEmployeeId === row.employee_id) {
        setEditingEmployeeId(null);
        setEditingOriginal(null);
      }
      await loadInputs();
      showNotice(`Data penilaian ${row.employee_name} untuk ${formatMonth(period)} berhasil dihapus. Data master karyawan tetap tersimpan.`, "success");
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Gagal menghapus data.", "error");
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // CREATE PERFORMANCE PERIOD
  // =====================================================
  const openAddPeriodModal = () => {
    setNewPeriod(getNextPeriod(availablePeriods));
    setShowAddPeriodModal(true);
    setNotice("");
  };

  const handleCreatePeriod = async () => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(newPeriod)) {
      showNotice("Pilih bulan dan tahun periode yang valid.", "error");
      return;
    }

    setCreatingPeriod(true);
    setNotice("");

    try {
      const response = await fetch(`${API}/periode`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ period: newPeriod }),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(response.status === 409 ? "Periode tersebut sudah pernah dibuat." : result.message || "Gagal membuat periode baru.");
      }

      await loadPeriods(newPeriod);
      setShowAddPeriodModal(false);
      showNotice(`Periode ${formatMonth(newPeriod)} berhasil dibuat.`, "success");
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Gagal membuat periode.", "error");
    } finally {
      setCreatingPeriod(false);
    }
  };

  // =====================================================
  // DELETE EMPTY PERFORMANCE PERIOD
  // Backend wajib menolak penghapusan (HTTP 409) jika periode
  // masih memiliki data input kinerja.
  // =====================================================
  const handleDeletePeriod = async () => {
    if (!period || !availablePeriods.includes(period)) {
      showNotice("Pilih periode yang valid untuk dihapus.", "error");
      return;
    }

    setDeletingPeriod(true);
    setNotice("");

    try {
      const params = new URLSearchParams({ period });
      const response = await fetch(`${API}/periode?${params.toString()}`, {
        method: "DELETE",
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(response.status === 409 ? "Periode tidak dapat dihapus karena sudah memiliki data kinerja." : result.message || "Gagal menghapus periode.");
      }

      setShowDeletePeriodConfirm(false);
      setRows([]);
      await loadPeriods();
      showNotice(`Periode ${formatMonth(period)} berhasil dihapus.`, "success");
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Gagal menghapus periode.", "error");
    } finally {
      setDeletingPeriod(false);
    }
  };

  const activeUnit = units.find((unit) => String(unit.unit_id) === selectedUnit);
  const availableYears = [...new Set(availablePeriods.map((value) => value.slice(0, 4)))].sort();
  const availableMonths = availablePeriods.filter((value) => value.startsWith(`${selectedYear}-`)).map((value) => value.slice(5, 7));
  const monthOptions = availableMonths.map((monthValue) => ({
    value: monthValue,
    label: new Date(2000, Number(monthValue) - 1, 1).toLocaleDateString("id-ID", { month: "long" }),
  }));

  return (
    <div className="min-h-screen bg-[#071629] p-4 text-slate-100 md:p-7">
      <div className="mx-auto max-w-[1800px] space-y-5">
        {/* HEADER */}
        <div className="flex items-center gap-4">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">Input Kinerja Bulanan</h1>
            <p className="mt-1 text-[11px] text-[#AFC2D8]">Kelola penilaian karyawan; setiap perubahan langsung tersimpan ke database.</p>
          </div>
        </div>

        {/* FILTER & PROGRESS */}
        <section className="grid grid-cols-3 items-end gap-3 rounded-2xl border border-[#234466] bg-[#0D213A] p-4 shadow-xl shadow-black/10 xl:grid-cols-[0.8fr_0.7fr_1fr_1.25fr_auto]">
          {/* FILTER BULAN */}
          <div className="min-w-0">
            <span className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-300">
              <CalendarDays size={15} /> Bulan
            </span>
            <FilterDropdown
              open={openMonthFilter}
              onClick={() => {
                setOpenMonthFilter((value) => !value);
                setOpenYearFilter(false);
                setOpenUnitFilter(false);
              }}
              placeholder="Pilih bulan"
              displayValue={new Date(2000, Number(selectedMonth) - 1, 1).toLocaleDateString("id-ID", { month: "long" })}
              hasValue={Boolean(selectedMonth)}
            >
              <div className="max-h-56 overflow-y-auto p-1">
                {monthOptions.map((month) => (
                  <button
                    key={month.value}
                    type="button"
                    role="option"
                    aria-selected={selectedMonth === month.value}
                    onClick={() => {
                      setSelectedMonth(month.value);
                      setOpenMonthFilter(false);
                    }}
                    className={`w-full rounded-md px-2 py-1.5 text-left text-[11px] transition hover:bg-[#203650] ${selectedMonth === month.value ? "bg-blue-500/15 text-blue-200" : "text-slate-200"}`}
                  >
                    {month.label}
                  </button>
                ))}
                {monthOptions.length === 0 && <p className="px-2 py-1.5 text-[11px] text-slate-400">Tidak ada bulan tersedia untuk tahun ini.</p>}
              </div>
            </FilterDropdown>
          </div>

          {/* FILTER TAHUN */}
          <div className="min-w-0">
            <span className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-300">Tahun</span>
            <FilterDropdown
              open={openYearFilter}
              onClick={() => {
                setOpenYearFilter((value) => !value);
                setOpenMonthFilter(false);
                setOpenUnitFilter(false);
              }}
              placeholder="Pilih tahun"
              displayValue={selectedYear}
              hasValue={Boolean(selectedYear)}
            >
              <div className="max-h-56 overflow-y-auto p-1">
                {availableYears.map((year) => (
                  <button
                    key={year}
                    type="button"
                    role="option"
                    aria-selected={selectedYear === year}
                    onClick={() => {
                      setSelectedYear(year);
                      const monthsForYear = availablePeriods.filter((value) => value.startsWith(`${year}-`)).map((value) => value.slice(5, 7));
                      if (!monthsForYear.includes(selectedMonth) && monthsForYear.length > 0) {
                        setSelectedMonth(monthsForYear[monthsForYear.length - 1]);
                      }
                      setOpenYearFilter(false);
                    }}
                    className={`w-full rounded-md px-2 py-1.5 text-left text-[11px] transition hover:bg-[#203650] ${selectedYear === year ? "bg-blue-500/15 text-blue-200" : "text-slate-200"}`}
                  >
                    {year}
                  </button>
                ))}
                {availableYears.length === 0 && <p className="px-2 py-1.5 text-[11px] text-slate-400">Tidak ada tahun tersedia.</p>}
              </div>
            </FilterDropdown>
          </div>

          {/* FILTER UNIT */}
          <div className="min-w-0">
            <span className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-300">
              <Users size={15} /> Filter Unit
            </span>
            <FilterDropdown
              open={openUnitFilter}
              onClick={() => {
                setOpenUnitFilter((value) => !value);
                setOpenMonthFilter(false);
                setOpenYearFilter(false);
              }}
              disabled={loading && units.length === 0}
              placeholder="Semua Karyawan"
              displayValue={activeUnit?.unit_name || "Semua Karyawan"}
              hasValue={true}
            >
              <div className="max-h-56 overflow-y-auto p-1">
                <button
                  type="button"
                  role="option"
                  aria-selected={!selectedUnit}
                  onClick={() => {
                    setSelectedUnit("");
                    setOpenUnitFilter(false);
                  }}
                  className={`w-full rounded-md px-2 py-1.5 text-left text-[11px] transition hover:bg-[#203650] ${!selectedUnit ? "bg-blue-500/15 text-blue-200" : "text-slate-200"}`}
                >
                  Semua Karyawan
                </button>
                {units.map((unit) => (
                  <button
                    key={unit.unit_id}
                    type="button"
                    role="option"
                    aria-selected={selectedUnit === String(unit.unit_id)}
                    onClick={() => {
                      setSelectedUnit(String(unit.unit_id));
                      setOpenUnitFilter(false);
                    }}
                    className={`w-full rounded-md px-2 py-1.5 text-left text-[11px] transition hover:bg-[#203650] ${selectedUnit === String(unit.unit_id) ? "bg-blue-500/15 text-blue-200" : "text-slate-200"}`}
                  >
                    {unit.unit_name}
                  </button>
                ))}
                {units.length === 0 && <p className="px-2 py-1.5 text-[11px] text-slate-400">Tidak ada unit tersedia.</p>}
              </div>
            </FilterDropdown>
          </div>

          {/* PROGRESS */}
          <div className="col-span-3 min-w-0 xl:col-span-1">
            <div className="mb-2 flex items-center justify-between gap-3 text-[10pt]">
              <span className="font-medium text-slate-200">
                {filledCount} dari {rows.length} karyawan terisi
              </span>
              <span className="text-slate-400">{progress}%</span>
            </div>

            <div className="h-2.5 overflow-hidden rounded-full bg-[#234466]">
              <div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400 transition-all" style={{ width: `${progress}%` }} />
            </div>

            {errorCount > 0 && <p className="mt-2 text-[12pt] text-rose-300">{errorCount} baris perlu diperiksa</p>}
          </div>

          {/* ACTIONS */}
          <div className="col-span-3 flex flex-wrap gap-2 xl:col-span-1 xl:justify-end">
            <button
              type="button"
              onClick={openAddPeriodModal}
              disabled={creatingPeriod}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-[11pt] font-semibold text-white shadow-lg shadow-blue-950/30 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={16} />
              Tambah Periode
            </button>

            <button
              type="button"
              onClick={() => setShowDeletePeriodConfirm(true)}
              disabled={!period || !availablePeriods.includes(period) || deletingPeriod}
              title="Hapus periode yang sedang dipilih"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#DC2626] bg-[#B91C1C] px-3 py-2.5 text-[11pt] font-semibold text-white shadow-lg shadow-red-950/30 transition hover:border-[#F87171] hover:bg-[#991B1B] disabled:cursor-not-allowed disabled:border-[#3A506B] disabled:bg-[#263B54] disabled:text-[#8FA6BE] disabled:shadow-none"
            >
              <Trash2 size={15} />
              Hapus Periode
            </button>
          </div>
        </section>

        {/* TABLE */}
        <section className="overflow-hidden rounded-2xl border border-[#234466] bg-[#091B30] shadow-2xl shadow-black/20">
          <div className="flex flex-col gap-3 border-b border-[#234466] p-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-semibold text-white">Data Kinerja Karyawan</h2>
              <p className="mt-1 text-xs text-slate-400">
                {activeUnit?.unit_name || "Memuat unit"} · {formatMonth(period)}
              </p>
            </div>

            <div className="relative w-full md:max-w-xs">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama karyawan..."
                className="w-full rounded-lg border border-[#385575] bg-[#102944] py-2 pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-400"
              />
            </div>
          </div>

          <div className="max-h-[620px] overflow-auto">
            <table className="w-[1510px] min-w-[1510px] table-fixed border-separate border-spacing-0 text-left text-xs">
              <colgroup>
                <col style={{ width: "48px" }} />
                <col style={{ width: "220px" }} />
                {fields.map((field) => (
                  <col key={field.key} style={{ width: field.width }} />
                ))}
                <col style={{ width: "105px" }} />
                <col style={{ width: "120px" }} />
              </colgroup>
              <thead className="sticky top-0 z-20">
                <tr className="bg-[#102D4C] text-center text-[12px] font-semibold text-blue-100">
                  <th className="border-b border-r border-[#244565] bg-[#102D4C] px-2 py-2">No</th>
                  <th className="border-b border-r border-[#244565] bg-[#102D4C] px-3 py-2 text-left">Karyawan</th>
                  {fields.map((field) => (
                    <th key={field.key} style={{ minWidth: field.width }} className="whitespace-normal break-words border-b border-r border-[#244565] px-1.5 py-2 leading-tight">
                      {field.label}
                    </th>
                  ))}
                  <th className="border-b border-r border-[#244565] px-2 py-2">Status</th>
                  <th className="border-b border-[#244565] px-2 py-2">Aksi</th>
                </tr>
              </thead>

              <tbody className="font-sans">
                {loading ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-16 text-center text-slate-400">
                      <Loader2 className="mx-auto mb-2 animate-spin" size={24} />
                      Memuat data karyawan...
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, index) => {
                    const error = getError(row);
                    const filled = isFilled(row);
                    return (
                      <tr key={row.employee_id} className="bg-[#0A1E34] even:bg-[#0D233B] hover:bg-[#102A46] transition">
                        <td className="border-b border-r border-[#1B3855] bg-[#0A1E34] px-2 py-2 text-center text-[12px] text-slate-400 even:bg-[#0D233B]">{index + 1}</td>

                        <td className="border-b border-r border-[#1B3855] bg-[#0A1E34] px-3 py-2 even:bg-[#0D233B]">
                          <div className="font-sans text-[12px] font-medium leading-normal text-slate-100">{row.employee_name}</div>
                          <div className="mt-1 font-sans text-[12px] font-normal leading-normal text-slate-400">{row.position}</div>
                          {error && (
                            <div className="mt-1 flex items-center gap-1 text-[12px] text-rose-300">
                              <AlertCircle size={12} />
                              {error}
                            </div>
                          )}
                        </td>

                        {fields.map((field) => (
                          <td key={field.key} style={{ minWidth: field.width }} className="border-b border-r border-[#1B3855] px-2 py-2 text-center font-sans text-[12px] font-normal text-slate-300">
                            {row[field.key] === "" ? <span className="text-slate-600">-</span> : row[field.key]}
                          </td>
                        ))}

                        <td className="border-b border-[#1B3855] px-2 py-1.5 text-center">
                          {error ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-1 text-[10px] font-medium text-rose-300">
                              <AlertCircle size={12} /> Periksa data
                            </span>
                          ) : !row.input_id ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-1 text-[10px] font-medium text-amber-300">
                              <ClipboardList size={12} /> Belum Diinput
                            </span>
                          ) : filled ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-1 text-[10px] font-medium text-emerald-300">
                              <CheckCircle2 size={12} /> Terisi
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/15 px-2 py-1 text-[10px] font-medium text-slate-300">
                              <ClipboardList size={12} /> Belum lengkap
                            </span>
                          )}
                        </td>

                        <td className="border-b border-[#1B3855] px-2 py-1.5 text-center">
                          {row.input_id ? (
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingOriginal({ ...row });
                                  setEditingEmployeeId(row.employee_id);
                                  setNotice("");
                                }}
                                disabled={saving || editingEmployeeId !== null}
                                title="Edit data kinerja"
                                aria-label={`Edit data kinerja ${row.employee_name}`}
                                className="inline-flex items-center justify-center gap-1 rounded-md border border-blue-500/40 bg-blue-500/15 px-2 py-1.5 text-[11px] font-semibold text-blue-300 transition hover:bg-blue-500/25 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <Pencil size={12} /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(row)}
                                disabled={saving}
                                title="Hapus data penilaian"
                                aria-label={`Hapus data kinerja ${row.employee_name}`}
                                className="inline-flex items-center justify-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1.5 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <Trash2 size={12} />
                                Hapus
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingOriginal({ ...row });
                                setEditingEmployeeId(row.employee_id);
                                setNotice("");
                              }}
                              disabled={saving || editingEmployeeId !== null}
                              title="Input data kinerja"
                              aria-label={`Input data kinerja ${row.employee_name}`}
                              className="inline-flex items-center justify-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <ClipboardList size={12} /> Input
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}

                {!loading && filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={12} className="px-4 py-12 text-center text-slate-400">
                      {rows.length ? "Karyawan tidak ditemukan." : "Belum ada data karyawan pada unit ini."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* FOOTER */}
          <div className="border-t border-[#234466] bg-[#0D213A] p-4">
            <div className="flex items-start gap-2 text-sm text-slate-300">
              <Info size={17} className="mt-0.5 shrink-0 text-blue-400" />
              <span>
                Gunakan tombol <strong className="text-emerald-300">Input</strong> untuk karyawan yang belum memiliki data, atau <strong className="text-blue-300">Edit</strong> untuk memperbarui data yang sudah tersimpan. Setiap penyimpanan
                langsung masuk ke database. Tombol <strong className="text-rose-300">Hapus</strong> menghapus data penilaian pada periode terpilih; data master karyawan tetap aman dan dapat diinput kembali.
              </span>
            </div>
          </div>
        </section>

        {showDeletePeriodConfirm && (
          <div
            className="fixed inset-0 z-[130] flex items-center justify-center bg-[#020817]/90 p-4 lg:pl-64"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !deletingPeriod) {
                setShowDeletePeriodConfirm(false);
              }
            }}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-period-title"
              aria-describedby="delete-period-description"
              className="w-full max-w-sm overflow-hidden rounded-xl border border-[#8F3038] bg-[#0B192B] shadow-[0_20px_60px_rgba(0,0,0,0.65)]"
            >
              <div className="flex items-center gap-3 border-b border-[#71313A] bg-[#351C2A] px-4 py-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#A83B46] bg-[#7F1D1D] text-white">
                  <Trash2 size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 id="delete-period-title" className="text-sm font-bold text-white">
                    Hapus Periode?
                  </h2>
                  <p className="mt-0.5 text-xs text-[#F3B8BE]">{formatMonth(period)}</p>
                </div>
                <button
                  type="button"
                  disabled={deletingPeriod}
                  onClick={() => setShowDeletePeriodConfirm(false)}
                  className="rounded-lg border border-[#71313A] bg-[#4A2632] p-2 text-[#F3D5D8] transition hover:bg-[#63303B] disabled:opacity-50"
                  aria-label="Tutup konfirmasi hapus periode"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-3 px-4 py-4">
                <p id="delete-period-description" className="text-xs leading-relaxed text-[#D0DFEF]">
                  Kamu akan menghapus periode <strong className="text-white">{formatMonth(period)}</strong>. Tindakan ini hanya boleh dilakukan jika belum ada data kinerja yang tersimpan pada periode tersebut.
                </p>
                <div className="rounded-lg border border-[#8F3038] bg-[#351C2A] px-3 py-2.5 text-xs leading-relaxed text-[#F5C6CB]">
                  <AlertCircle size={14} className="mr-1.5 inline" />
                  Jika periode sudah memiliki data kinerja, sistem akan menolak penghapusan agar data tidak hilang.
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#345779] bg-[#10243B] px-4 py-3">
                <button
                  type="button"
                  disabled={deletingPeriod}
                  onClick={() => setShowDeletePeriodConfirm(false)}
                  className="rounded-lg border border-[#426487] bg-[#193653] px-3 py-2 text-xs font-semibold text-[#D7E5F3] transition hover:bg-[#254968] disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deletingPeriod}
                  onClick={handleDeletePeriod}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#DC2626] bg-[#B91C1C] px-3 py-2 text-xs font-bold text-white transition hover:border-[#F87171] hover:bg-[#991B1B] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {deletingPeriod ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  {deletingPeriod ? "Menghapus..." : "Ya, Hapus Periode"}
                </button>
              </div>
            </div>
          </div>
        )}

        {showAddPeriodModal && (
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-[#020817]/90 p-4 lg:pl-64"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !creatingPeriod) {
                setShowAddPeriodModal(false);
                setIsMonthDropdownOpen(false);
                setIsYearDropdownOpen(false);
              }
            }}
          >
            <div role="dialog" aria-modal="true" aria-labelledby="add-performance-period-title" className="w-full max-w-sm overflow-visible rounded-xl border border-[#345779] bg-[#0B192B] shadow-[0_20px_60px_rgba(0,0,0,0.65)]">
              {/* HEADER */}
              <div className="flex items-center justify-between rounded-t-xl border-b border-[#345779] bg-[#122B46] px-5 py-4">
                <div>
                  <h2 id="add-performance-period-title" className="text-base font-bold tracking-tight text-white">
                    Tambah Periode Kinerja
                  </h2>
                  <p className="mt-1 text-xs font-medium text-[#B5C9DF]">Periode baru akan tersedia di filter setelah disimpan.</p>
                </div>
                <button
                  type="button"
                  disabled={creatingPeriod}
                  onClick={() => {
                    setShowAddPeriodModal(false);
                    setIsMonthDropdownOpen(false);
                    setIsYearDropdownOpen(false);
                  }}
                  className="rounded-lg border border-[#345779] bg-[#193653] p-2 text-[#C7D8EA] transition-colors hover:border-[#5B91C4] hover:bg-[#254968] hover:text-white disabled:opacity-50"
                  aria-label="Tutup modal tambah periode"
                >
                  <X size={18} />
                </button>
              </div>

              {/* CONTENT */}
              <div className="space-y-5 px-5 py-5">
                <div>
                  <span className="mb-2 block text-sm font-semibold text-white">Periode</span>
                  <div className="grid grid-cols-[1fr_0.85fr] gap-3">
                    {/* CUSTOM MONTH DROPDOWN */}
                    <div className="relative">
                      <span className="mb-2 block text-xs font-semibold text-[#B8CBE0]">Bulan</span>
                      <button
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={isMonthDropdownOpen}
                        onClick={() => {
                          setIsMonthDropdownOpen((open) => !open);
                          setIsYearDropdownOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-lg border border-[#3976B9] bg-[#071426] px-3 py-2.5 text-left text-xs font-semibold text-white outline-none transition-colors hover:border-[#60A5FA] focus:border-[#60A5FA] focus:ring-2 focus:ring-[#2563EB]/40"
                      >
                        <span>{newPeriod.split("-")[1] ? new Date(2000, Number(newPeriod.split("-")[1]) - 1, 1).toLocaleDateString("id-ID", { month: "long" }) : "Pilih bulan"}</span>
                        <svg className={`h-4 w-4 shrink-0 text-[#B8D9FF] transition-transform ${isMonthDropdownOpen ? "rotate-180" : ""}`} viewBox="0 0 20 20" fill="none" aria-hidden="true">
                          <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>

                      {isMonthDropdownOpen && (
                        <div className="absolute left-0 right-0 top-full z-[140] mt-1 max-h-60 overflow-y-auto rounded-lg border border-[#3976B9] bg-[#071426] p-1 shadow-xl shadow-black/60 [scrollbar-color:#3976B9_#0B192B] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-[#0B192B] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#3976B9] [&::-webkit-scrollbar-thumb:hover]:bg-[#60A5FA]">
                          <div role="listbox" aria-label="Pilih bulan" className="space-y-0.5">
                            {Array.from({ length: 12 }, (_, index) => {
                              const month = String(index + 1).padStart(2, "0");
                              const monthName = new Date(2000, index, 1).toLocaleDateString("id-ID", { month: "long" });
                              const selected = newPeriod.split("-")[1] === month;
                              return (
                                <button
                                  key={month}
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  onClick={() => {
                                    setNewPeriod(`${newPeriod.split("-")[0] || new Date().getFullYear()}-${month}`);
                                    setIsMonthDropdownOpen(false);
                                  }}
                                  className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition-colors ${selected ? "bg-[#174875] font-bold text-white" : "bg-transparent font-medium text-[#DCEBFA] hover:bg-[#123B63] hover:text-white"}`}
                                >
                                  {monthName}
                                  {selected && <Check size={15} className="text-[#8CC4FF]" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* CUSTOM YEAR DROPDOWN */}
                    <div className="relative">
                      <span className="mb-2 block text-xs font-semibold text-[#B8CBE0]">Tahun</span>
                      <button
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={isYearDropdownOpen}
                        onClick={() => {
                          setIsYearDropdownOpen((open) => !open);
                          setIsMonthDropdownOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-lg border border-[#3976B9] bg-[#071426] px-3 py-2.5 text-left text-xs font-semibold text-white outline-none transition-colors hover:border-[#60A5FA] focus:border-[#60A5FA] focus:ring-2 focus:ring-[#2563EB]/40"
                      >
                        <span className="flex items-center gap-2">
                          <CalendarDays size={15} className="shrink-0 text-[#91BCE8]" />
                          {newPeriod.split("-")[0] || new Date().getFullYear()}
                        </span>
                        <svg className={`h-4 w-4 shrink-0 text-[#B8D9FF] transition-transform ${isYearDropdownOpen ? "rotate-180" : ""}`} viewBox="0 0 20 20" fill="none" aria-hidden="true">
                          <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>

                      {isYearDropdownOpen && (
                        <div className="absolute left-0 right-0 top-full z-[140] mt-1 max-h-60 overflow-y-auto rounded-lg border border-[#3976B9] bg-[#071426] p-1 shadow-xl shadow-black/60 [scrollbar-color:#3976B9_#0B192B] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-[#0B192B] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#3976B9] [&::-webkit-scrollbar-thumb:hover]:bg-[#60A5FA]">
                          <div role="listbox" aria-label="Pilih tahun" className="space-y-0.5">
                            {Array.from(new Set([new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1, new Date().getFullYear() + 2, ...availablePeriods.map((value) => Number(value.slice(0, 4)))]))
                              .sort((a, b) => a - b)
                              .map((year) => {
                                const selected = Number(newPeriod.split("-")[0]) === year;
                                return (
                                  <button
                                    key={year}
                                    type="button"
                                    role="option"
                                    aria-selected={selected}
                                    onClick={() => {
                                      setNewPeriod(`${year}-${newPeriod.split("-")[1] || "01"}`);
                                      setIsYearDropdownOpen(false);
                                    }}
                                    className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition-colors ${selected ? "bg-[#174875] font-bold text-white" : "bg-transparent font-medium text-[#DCEBFA] hover:bg-[#123B63] hover:text-white"}`}
                                  >
                                    {year}
                                    {selected && <Check size={15} className="text-[#8CC4FF]" />}
                                  </button>
                                );
                              })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-[#345779] bg-[#102740] px-3.5 py-3">
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 rounded-md bg-[#1D4770] p-1.5">
                      <Info size={15} className="text-[#B8D9FF]" />
                    </div>
                    <p className="text-xs font-medium leading-relaxed text-[#D0DFEF]">
                      Setelah periode dibuat, seluruh karyawan dari master karyawan akan muncul otomatis dengan status <span className="font-bold text-white">Belum Diinput</span>.
                    </p>
                  </div>
                </div>
              </div>

              {/* FOOTER */}
              <div className="flex justify-end gap-2 rounded-b-xl border-t border-[#345779] bg-[#10243B] px-5 py-4">
                <button
                  type="button"
                  disabled={creatingPeriod}
                  onClick={() => setShowAddPeriodModal(false)}
                  className="rounded-lg border border-[#426487] bg-[#193653] px-4 py-2.5 text-sm font-semibold text-[#D7E5F3] transition-colors hover:border-[#5B91C4] hover:bg-[#254968] hover:text-white disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={creatingPeriod || !newPeriod}
                  onClick={handleCreatePeriod}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#16A34A] bg-[#16A34A] px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-black/30 transition-all hover:border-[#22C55E] hover:bg-[#15803D] active:scale-[0.98] disabled:cursor-not-allowed disabled:border-[#3A506B] disabled:bg-[#263B54] disabled:text-[#8FA6BE] disabled:shadow-none"
                >
                  {creatingPeriod ? <Loader2 size={16} strokeWidth={2} className="animate-spin" /> : <CheckCircle2 size={16} strokeWidth={2.2} className="shrink-0" />}
                  {creatingPeriod ? "Menyimpan..." : "Simpan Periode"}
                </button>{" "}
              </div>
            </div>
          </div>
        )}

        {editingEmployeeId !== null &&
          (() => {
            const editingRow = rows.find((item) => item.employee_id === editingEmployeeId);
            if (!editingRow) return null;
            const modalGroups = [
              { title: "Kehadiran & Sikap", keys: ["late_frequency", "attendance_days", "attitude_score"] as FieldKey[] },
              { title: "Pencapaian SLA", keys: ["total_sla_jobs", "completed_on_time"] as FieldKey[] },
              { title: "Pemrosesan Payroll", keys: ["total_payroll_processed", "incorrect_payroll"] as FieldKey[] },
              { title: "Pekerjaan Tambahan", keys: ["additional_jobs"] as FieldKey[] },
            ];
            return (
              <div
                className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm lg:pl-64"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget && !saving) {
                    if (editingOriginal) setRows((current) => current.map((item) => (item.employee_id === editingEmployeeId ? editingOriginal : item)));
                    setEditingEmployeeId(null);
                    setEditingOriginal(null);
                  }
                }}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="edit-performance-title"
                  className="flex max-h-[78dvh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-blue-400/20 bg-[#0D1B2B] shadow-2xl shadow-black/50"
                >
                  <div className="sticky top-0 z-10 flex shrink-0 items-start justify-between gap-3 border-b border-[#29435E] bg-[#102944] px-4 py-3">
                    <div>
                      <h2 id="edit-performance-title" className="text-sm font-bold text-white">
                        {editingRow.input_id ? "Edit Kinerja Karyawan" : "Input Kinerja Karyawan"}
                      </h2>
                      <p className="mt-1 text-[10px] text-slate-400">
                        {editingRow.employee_name} · {editingRow.position} · {editingRow.unit_name}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-500">Periode {formatMonth(period)}</p>
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        if (editingOriginal) setRows((current) => current.map((item) => (item.employee_id === editingEmployeeId ? editingOriginal : item)));
                        setEditingEmployeeId(null);
                        setEditingOriginal(null);
                      }}
                      className="rounded-lg p-2 text-slate-400 hover:bg-[#292D33] hover:text-white disabled:opacity-50"
                      aria-label="Tutup form edit"
                    >
                      <X size={20} />
                    </button>
                  </div>
                  <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
                    {modalGroups.map((group) => (
                      <section key={group.title} className="rounded-lg border border-[#29435E] bg-[#10243A] p-2.5">
                        <h3 className="mb-2 text-xs font-semibold text-blue-100">{group.title}</h3>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {group.keys.map((key) => {
                            const field = fields.find((item) => item.key === key)!;
                            const invalid =
                              (key === "attitude_score" && editingRow.attitude_score !== "" && (Number(editingRow.attitude_score) < 0 || Number(editingRow.attitude_score) > 100)) ||
                              (key === "completed_on_time" && editingRow.completed_on_time !== "" && editingRow.total_sla_jobs !== "" && Number(editingRow.completed_on_time) > Number(editingRow.total_sla_jobs));
                            return (
                              <label key={key} className="block">
                                <span className="mb-1 block text-[11px] font-medium text-slate-300">{field.label}</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={key === "attitude_score" ? 100 : undefined}
                                  step={key === "attitude_score" ? "0.1" : "1"}
                                  value={editingRow[key]}
                                  onChange={(event) => updateRow(editingRow.employee_id, key, event.target.value)}
                                  className={`w-full rounded-md border bg-[#091827] px-2.5 py-2 text-xs text-white outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 ${invalid ? "border-rose-500" : "border-[#385575]"}`}
                                />
                                {invalid && <span className="mt-1 block text-[11px] text-rose-300">Periksa nilai ini.</span>}
                              </label>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                    {getError(editingRow) && (
                      <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                        <AlertCircle size={14} className="mr-1 inline" />
                        {getError(editingRow)}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[#29435E] bg-[#102944] px-4 py-2.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        if (editingOriginal) setRows((current) => current.map((item) => (item.employee_id === editingEmployeeId ? editingOriginal : item)));
                        setEditingEmployeeId(null);
                        setEditingOriginal(null);
                      }}
                      className="rounded-lg border border-slate-500/40 bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-100 transition hover:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSaveRow(editingRow)}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg shadow-emerald-950/30 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                      {editingRow.input_id ? "Simpan perubahan" : "Simpan input"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

        {deleteConfirmRow && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm lg:pl-64"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !saving) setDeleteConfirmRow(null);
            }}
          >
            <div role="dialog" aria-modal="true" aria-labelledby="delete-performance-title" className="w-full max-w-sm overflow-hidden rounded-xl border border-rose-400/20 bg-[#0D1B2B] shadow-2xl shadow-black/60">
              <div className="flex items-center gap-2.5 border-b border-rose-400/15 bg-rose-500/10 px-4 py-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-300">
                  <Trash2 size={21} />
                </div>
                <div>
                  <h2 id="delete-performance-title" className="text-base font-bold text-white">
                    Hapus data penilaian?
                  </h2>
                  <p className="mt-0.5 text-xs text-rose-200/80">Konfirmasi penghapusan data</p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setDeleteConfirmRow(null)}
                  className="ml-auto rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                  aria-label="Tutup konfirmasi"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="space-y-2.5 px-4 py-4">
                <p className="text-xs leading-relaxed text-slate-200">
                  Data kinerja <strong className="text-white">{deleteConfirmRow.employee_name}</strong> untuk periode
                  <strong className="text-white"> {formatMonth(period)}</strong> akan dihapus langsung dari database.
                </p>
                <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/5 px-4 py-3 text-xs leading-relaxed text-emerald-200">
                  <CheckCircle2 size={15} className="mr-1.5 inline" />
                  Data master karyawan, nama, jabatan, dan unit tidak akan dihapus.
                </div>
                <p className="text-xs text-slate-400">Tindakan ini hanya menghapus record penilaian pada bulan yang dipilih.</p>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#29435E] bg-[#102944] px-4 py-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setDeleteConfirmRow(null)}
                  className="rounded-lg border border-[#45617F] bg-[#18324D] px-4 py-2 text-sm font-semibold text-slate-200 transition hover:bg-[#234462] disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={confirmDelete}
                  className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-rose-950/30 transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                  Ya, hapus data
                </button>
              </div>
            </div>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-sm ${
              noticeType === "success" ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-100" : noticeType === "error" ? "border-rose-400/30 bg-rose-500/10 text-rose-100" : "border-blue-400/30 bg-blue-500/10 text-blue-100"
            }`}
          >
            {notice}
          </div>
        )}

        <p className="text-xs text-slate-500">Sumber data: PostgreSQL Performance Management · {activeUnit?.unit_name || "-"}</p>
      </div>
    </div>
  );
}
