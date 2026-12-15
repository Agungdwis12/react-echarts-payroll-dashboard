const API_URL = "/api";

/**
 * Fetch data dari backend.
 * Menggunakan Vite proxy dan cookie session authentication.
 */
const fetchDashboardData = async (endpoint: string) => {
  const response = await fetch(`${API_URL}/${endpoint}`, {
    method: "GET",
    cache: "no-store",
    credentials: "include",
    headers: {
      Accept: "application/json",
    },
  });

  // Session tidak valid atau belum login
  if (response.status === 401) {
    throw new Error("Session berakhir atau kamu belum login.");
  }

  // Forbidden: user tidak memiliki hak akses
  if (response.status === 403) {
    throw new Error("Kamu tidak memiliki akses ke data ini.");
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch ${endpoint}: ${response.status}`);
  }

  const result = await response.json();

  if (result.success === false) {
    throw new Error(result.message || `Failed to fetch ${endpoint}`);
  }

  return result.data;
};

/* =========================================
   DASHBOARD PAYROLL
========================================= */

export const getMasterDetailDivisi = () => fetchDashboardData("master-detail-divisi");

/* =========================================
   DASHBOARD BAPP
========================================= */

// Master Bulanan
export const getMasterBappBulanan = () => fetchDashboardData("master-bapp-bulanan");

// Detail BAPP
export const getMasterDetailBapp = () => fetchDashboardData("master-detail-bapp");

/* =========================================
   DASHBOARD TARGET & COST
========================================= */

export const getGpm = () => fetchDashboardData("gpm");

export const getTarget = () => fetchDashboardData("target");

export const getDetailCost = () => fetchDashboardData("detail-cost");

/* =========================================
   DASHBOARD TEAM PERFORMANCE
========================================= */

// Performance Assessment
export const getPerformanceAssessment = (period: string) => fetchDashboardData(`performance/assessment?period=${encodeURIComponent(period)}`);

// Performance Unit
export const getPerformanceUnit = (period: string) => fetchDashboardData(`performance/unit?period=${encodeURIComponent(period)}`);

// Performance Period
export const getPerformancePeriod = () => fetchDashboardData("performance/periode");


/* =========================================
   EMPLOYEE MY PERFORMANCE
========================================= */

export interface MyPerformanceResponse {
  success: boolean;
  personal: any[];
  periods: string[];
  topThreeByPeriod: Record<string, any[]>;
  totalByPeriod: Record<string, number>;
}

export const getMyPerformanceData =
  async (): Promise<MyPerformanceResponse> => {
    const response = await fetch(`${API_URL}/employee/my-performance`, {
      method: "GET",
      cache: "no-store",
      credentials: "include",
      headers: {
        Accept: "application/json",
      },
    });

    if (response.status === 401) {
      throw new Error("Session berakhir atau kamu belum login.");
    }

    if (response.status === 403) {
      throw new Error("Kamu tidak memiliki akses ke data ini.");
    }

    if (!response.ok) {
      throw new Error(
        `Failed to fetch employee performance: ${response.status}`
      );
    }

    const result: MyPerformanceResponse = await response.json();

    if (result.success === false) {
      throw new Error("Gagal mengambil data My Performance.");
    }

    return result;
  };
