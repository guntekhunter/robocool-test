"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Search,
  RefreshCw,
  MapPin,
  Clock,
  Users,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Download,
  Eye,
  Filter,
  CalendarCheck,
  CalendarDays,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { getAttendance, getUsers } from "@/app/fetch/get/fetch";
import { APP_TIMEZONE, getTimezoneLabel } from "@/lib/config/timezone";

// ── Types ────────────────────────────────────────────────────────────────────

export type RawAttendance = {
  id: string;
  user_id: string;
  attendance_date: string;
  check_in_at: string | null;
  check_in_latitude: number | null;
  check_in_longitude: number | null;
  check_in_accuracy: number | null;
  check_in_proof?: string | null;
  check_out_at: string | null;
  check_out_latitude: number | null;
  check_out_longitude: number | null;
  check_out_accuracy: number | null;
  check_out_proof?: string | null;
  status: string;
  created_at?: string;
  updated_at?: string;
  user?: {
    id: string;
    name: string;
    email?: string;
    role?: number;
  } | null;
};

export type UserItem = {
  id: string;
  name: string;
  email?: string;
  role?: number;
};

export type CustomFreeDate = {
  date: string;
  name: string;
};

export type AttendanceItem = {
  id: string;
  userId: string;
  name: string;
  role: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  checkInLocation: string;
  checkOutLocation: string;
  checkInProof?: string | null;
  checkOutProof?: string | null;
  rawStatus: string;
  status: "Hadir" | "Terlambat" | "Belum Check Out" | "Tidak Hadir" | "Libur / Izin";
};

// ── Helpers ──────────────────────────────────────────────────────────────────

const mapRoleName = (role?: number): string => {
  if (role === 1) return "Owner";
  if (role === 2) return "Admin";
  if (role === 3) return "Karyawan";
  if (role === 4) return "Mitra";
  return "Karyawan";
};

const mapDisplayStatus = (
  rawStatus: string | null | undefined,
  checkIn: string | null,
  checkOut: string | null
): "Hadir" | "Terlambat" | "Belum Check Out" | "Tidak Hadir" => {
  const s = (rawStatus || "").toLowerCase();
  if (s === "late" || s === "terlambat") {
    return checkIn && !checkOut ? "Belum Check Out" : "Terlambat";
  }
  if (checkIn && !checkOut) {
    return "Belum Check Out";
  }
  if (checkIn) {
    return "Hadir";
  }
  return "Tidak Hadir";
};

const formatTimeOnly = (isoStr: string | null | undefined): string => {
  if (!isoStr) return "--:--";
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return "--:--";
  return d.toLocaleTimeString("id-ID", {
    timeZone: APP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatDate = (date: string) => {
  if (!date) return "-";
  const d = new Date(`${date}T00:00:00`);
  if (isNaN(d.getTime())) return date;
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getDayName = (dateStr: string) => {
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toLocaleDateString("id-ID", { weekday: "short" });
};

// Generate list of date strings (YYYY-MM-DD) between start and end
const getDatesInRange = (startDate: string, endDate: string): string[] => {
  if (!startDate || !endDate || startDate > endDate) return [];
  const dates: string[] = [];
  const curr = new Date(`${startDate}T00:00:00`);
  const stop = new Date(`${endDate}T00:00:00`);

  while (curr <= stop) {
    const yr = curr.getFullYear();
    const mo = String(curr.getMonth() + 1).padStart(2, "0");
    const da = String(curr.getDate()).padStart(2, "0");
    dates.push(`${yr}-${mo}-${da}`);
    curr.setDate(curr.getDate() + 1);
  }
  return dates;
};

export default function AttendanceData() {
  // Filter States
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua Status");
  const [roleFilter, setRoleFilter] = useState("Semua Role");
  const [activeTab, setActiveTab] = useState<"daily" | "summary">("daily");

  // Free Days / Holidays configuration
  // default: Sunday is free day (0 = Sunday, 1 = Monday, ... 6 = Saturday)
  const [weeklyFreeDay, setWeeklyFreeDay] = useState<number>(0); // 0 = Minggu
  const [customFreeDates, setCustomFreeDates] = useState<CustomFreeDate[]>([
    { date: "2026-12-25", name: "Hari Raya Natal" },
  ]);
  const [showHolidaySettings, setShowHolidaySettings] = useState<boolean>(false);

  // Calendar Picker State (allowing future months navigation)
  const [calYear, setCalYear] = useState<number>(2026);
  const [calMonth, setCalMonth] = useState<number>(11); // 0-indexed: 11 = December
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [editingHolidayName, setEditingHolidayName] = useState<string>("");
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  // Initialize dates strictly on client to avoid prerendering errors
  useEffect(() => {
    const now = new Date();
    const yr = now.getFullYear();
    const mo = String(now.getMonth() + 1).padStart(2, "0");
    const da = String(now.getDate()).padStart(2, "0");
    setStartDate(`${yr}-${mo}-01`);
    setEndDate(`${yr}-${mo}-${da}`);
    setCalYear(yr);
    setCalMonth(now.getMonth());
  }, []);

  // Data States
  const [rawRecords, setRawRecords] = useState<RawAttendance[]>([]);
  const [usersList, setUsersList] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRecord, setSelectedRecord] = useState<AttendanceItem | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<
    (typeof employeeSummaryList)[number] | null
  >(null);

  // Fetch both attendance and users from backend API
  const fetchData = async () => {
    if (!startDate || !endDate) return;
    try {
      setLoading(true);
      const [attRes, usersRes] = await Promise.all([
        getAttendance({
          start_date: startDate,
          end_date: endDate,
        }),
        getUsers(),
      ]);

      if (attRes?.data?.data && Array.isArray(attRes.data.data)) {
        setRawRecords(attRes.data.data);
      } else {
        setRawRecords([]);
      }

      if (usersRes?.data && Array.isArray(usersRes.data)) {
        setUsersList(usersRes.data);
      }
    } catch (err) {
      console.error("Gagal memuat data absensi & karyawan:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [startDate, endDate]);

  // Check if a given date is a configured free day / holiday
  const isDateFreeDay = (dateStr: string): boolean => {
    // 1. Custom specified free dates (with holiday/cuti name)
    if (customFreeDates.some((h) => h.date === dateStr)) return true;

    // 2. Weekly default free day (e.g. Sunday)
    if (weeklyFreeDay !== -1) {
      const d = new Date(`${dateStr}T00:00:00`);
      if (d.getDay() === weeklyFreeDay) return true;
    }

    return false;
  };

  const getHolidayName = (dateStr: string): string | null => {
    const match = customFreeDates.find((h) => h.date === dateStr);
    return match ? match.name : null;
  };

  // Build complete list of attendance entries for the DAILY records view
  // Combines recorded attendances from DB with scheduled workdays
  const processedAttendanceItems = useMemo(() => {
    const items: AttendanceItem[] = [];

    // Map existing DB attendance records
    for (const r of rawRecords) {
      const user =
        r.user || usersList.find((u) => String(u.id) === String(r.user_id));
      const userName = user?.name || "Karyawan";
      const userRole = mapRoleName(user?.role);
      const checkInTime = formatTimeOnly(r.check_in_at);
      const checkOutTime = formatTimeOnly(r.check_out_at);

      const checkInLoc =
        r.check_in_latitude && r.check_in_longitude
          ? `${r.check_in_latitude.toFixed(6)}, ${r.check_in_longitude.toFixed(6)}`
          : "";
      const checkOutLoc =
        r.check_out_latitude && r.check_out_longitude
          ? `${r.check_out_latitude.toFixed(6)}, ${r.check_out_longitude.toFixed(6)}`
          : "";

      const status = mapDisplayStatus(r.status, r.check_in_at, r.check_out_at);

      items.push({
        id: r.id,
        userId: r.user_id,
        name: userName,
        role: userRole,
        date: r.attendance_date,
        checkIn: checkInTime !== "--:--" ? checkInTime : null,
        checkOut: checkOutTime !== "--:--" ? checkOutTime : null,
        checkInLocation: checkInLoc,
        checkOutLocation: checkOutLoc,
        checkInProof: r.check_in_proof ?? null,
        checkOutProof: r.check_out_proof ?? null,
        rawStatus: r.status,
        status,
      });
    }

    return items;
  }, [rawRecords, usersList]);

  // Daily filtered records based on search, status filter, and role filter
  const filteredDailyRecords = useMemo(() => {
    return processedAttendanceItems.filter((item) => {
      const matchesSearch =
        item.name.toLowerCase().includes(search.toLowerCase()) ||
        item.role.toLowerCase().includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "Semua Status" || item.status === statusFilter;

      const matchesRole =
        roleFilter === "Semua Role" || item.role === roleFilter;

      return matchesSearch && matchesStatus && matchesRole;
    });
  }, [processedAttendanceItems, search, statusFilter, roleFilter]);

  // ── Employee Summary Tab Calculations ──────────────────────────────────────
  // Accurately calculates workdays, attendances, and absences
  // ONLY counting non-holiday workdays!
  const allDateStrings = useMemo(
    () => getDatesInRange(startDate, endDate),
    [startDate, endDate]
  );

  const employeeSummaryList = useMemo(() => {
    // Determine active workdays in the period
    const scheduledWorkdays = allDateStrings.filter(
      (d) => !isDateFreeDay(d)
    );
    const totalScheduledWorkdays = scheduledWorkdays.length;

    return usersList
      .filter((user) => {
        const roleName = mapRoleName(user.role);
        const matchesSearch =
          user.name.toLowerCase().includes(search.toLowerCase()) ||
          roleName.toLowerCase().includes(search.toLowerCase());
        const matchesRole =
          roleFilter === "Semua Role" || roleName === roleFilter;
        return matchesSearch && matchesRole;
      })
      .map((user) => {
        const userAttendances = rawRecords.filter(
          (r) => String(r.user_id) === String(user.id)
        );

        // Map dates user actually attended
        const attendedDates = new Set(
          userAttendances
            .filter((r) => r.check_in_at)
            .map((r) => r.attendance_date)
        );

        let presentCount = 0;
        let lateCount = 0;
        let incompleteCount = 0;

        for (const att of userAttendances) {
          const s = mapDisplayStatus(
            att.status,
            att.check_in_at,
            att.check_out_at
          );
          if (s === "Hadir") presentCount++;
          else if (s === "Terlambat") lateCount++;
          else if (s === "Belum Check Out") incompleteCount++;
        }

        const totalAttended = attendedDates.size;

        // Absences calculated ONLY on scheduled workdays!
        let absentDays = 0;
        for (const workday of scheduledWorkdays) {
          if (!attendedDates.has(workday)) {
            absentDays++;
          }
        }

        const attendanceRate =
          totalScheduledWorkdays > 0
            ? Math.min(
                100,
                Math.round((totalAttended / totalScheduledWorkdays) * 100)
              )
            : 100;

        return {
          id: user.id,
          name: user.name,
          email: user.email || "-",
          role: mapRoleName(user.role),
          totalScheduledWorkdays,
          presentCount,
          lateCount,
          incompleteCount,
          totalAttended,
          absentDays,
          attendanceRate,
        };
      });
  }, [
    usersList,
    rawRecords,
    allDateStrings,
    search,
    roleFilter,
    weeklyFreeDay,
    customFreeDates,
  ]);

  // Summary Metrics Bar
  const summaryMetrics = useMemo(() => {
    let present = 0;
    let late = 0;
    let incomplete = 0;

    for (const item of filteredDailyRecords) {
      if (item.status === "Hadir") present++;
      if (item.status === "Terlambat") late++;
      if (item.status === "Belum Check Out") incomplete++;
    }

    const scheduledWorkdaysCount = allDateStrings.filter(
      (d) => !isDateFreeDay(d)
    ).length;

    return {
      totalRecords: filteredDailyRecords.length,
      present,
      late,
      incomplete,
      scheduledWorkdaysCount,
      totalFreeDays: allDateStrings.length - scheduledWorkdaysCount,
    };
  }, [filteredDailyRecords, allDateStrings, weeklyFreeDay, customFreeDates]);

  // Handlers for free dates calendar interaction
  const handleDayClick = (dateStr: string) => {
    const existing = customFreeDates.find((h) => h.date === dateStr);
    setEditingDate(dateStr);
    setEditingHolidayName(existing ? existing.name : "");
  };

  const handleSaveHoliday = () => {
    if (!editingDate) return;
    const name = editingHolidayName.trim();
    if (!name) {
      // Remove holiday if name is cleared
      setCustomFreeDates((prev) => prev.filter((h) => h.date !== editingDate));
    } else {
      // Add or update holiday
      setCustomFreeDates((prev) => {
        const filtered = prev.filter((h) => h.date !== editingDate);
        return [...filtered, { date: editingDate, name }];
      });
    }
    setEditingDate(null);
    setEditingHolidayName("");
  };

  const handleRemoveHolidayFromDate = (dateStr: string) => {
    setCustomFreeDates((prev) => prev.filter((h) => h.date !== dateStr));
    if (editingDate === dateStr) {
      setEditingDate(null);
      setEditingHolidayName("");
    }
  };

  // Navigate calendar month
  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
    setEditingDate(null);
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
    setEditingDate(null);
  };

  // Generate calendar grid cells for (calYear, calMonth)
  const calendarCells = useMemo(() => {
    const firstDayIndex = new Date(calYear, calMonth, 1).getDay(); // 0 = Sun, 1 = Mon ...
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

    const cells: Array<{
      dayNumber: number | null;
      dateStr: string | null;
      isCustomHoliday: boolean;
      holidayName: string | null;
      isWeeklyFreeDay: boolean;
    }> = [];

    // Blank prefix cells
    for (let i = 0; i < firstDayIndex; i++) {
      cells.push({
        dayNumber: null,
        dateStr: null,
        isCustomHoliday: false,
        holidayName: null,
        isWeeklyFreeDay: false,
      });
    }

    // Month days
    for (let d = 1; d <= daysInMonth; d++) {
      const moStr = String(calMonth + 1).padStart(2, "0");
      const daStr = String(d).padStart(2, "0");
      const dateStr = `${calYear}-${moStr}-${daStr}`;
      const holiday = customFreeDates.find((h) => h.date === dateStr);
      const dayOfWeek = new Date(calYear, calMonth, d).getDay();
      const isWeekly = weeklyFreeDay !== -1 && dayOfWeek === weeklyFreeDay;

      cells.push({
        dayNumber: d,
        dateStr,
        isCustomHoliday: Boolean(holiday),
        holidayName: holiday ? holiday.name : null,
        isWeeklyFreeDay: isWeekly,
      });
    }

    return cells;
  }, [calYear, calMonth, customFreeDates, weeklyFreeDay]);

  const resetFilters = () => {
    setSearch("");
    const now = new Date();
    const yr = now.getFullYear();
    const mo = String(now.getMonth() + 1).padStart(2, "0");
    const da = String(now.getDate()).padStart(2, "0");
    setStartDate(`${yr}-${mo}-01`);
    setEndDate(`${yr}-${mo}-${da}`);
    setStatusFilter("Semua Status");
    setRoleFilter("Semua Role");
  };

  const openMap = (coordinates: string) => {
    if (!coordinates) return;
    window.open(
      `https://www.google.com/maps?q=${encodeURIComponent(coordinates)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const exportCSV = () => {
    const escapeCSV = (value: string | number | null) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    let headers: string[] = [];
    let rows: string[][] = [];

    if (activeTab === "daily") {
      headers = [
        "Nama",
        "Role",
        "Tanggal",
        "Check In",
        "Check Out",
        "Lokasi Masuk",
        "Lokasi Pulang",
        "Status",
      ];
      rows = filteredDailyRecords.map((item) => [
        item.name,
        item.role,
        item.date,
        item.checkIn || "--:--",
        item.checkOut || "--:--",
        item.checkInLocation,
        item.checkOutLocation,
        item.status,
      ]);
    } else {
      headers = [
        "Nama Karyawan",
        "Role",
        "Email",
        "Hari Kerja Terjadwal",
        "Total Hadir",
        "Tepat Waktu",
        "Terlambat",
        "Belum Check Out",
        "Hari Tidak Hadir (Absen)",
        "Persentase Kehadiran (%)",
      ];
      rows = employeeSummaryList.map((emp) => [
        emp.name,
        emp.role,
        emp.email,
        String(emp.totalScheduledWorkdays),
        String(emp.totalAttended),
        String(emp.presentCount),
        String(emp.lateCount),
        String(emp.incompleteCount),
        String(emp.absentDays),
        `${emp.attendanceRate}%`,
      ]);
    }

    const csv = [
      headers.map((h) => escapeCSV(h)).join(","),
      ...rows.map((row) => row.map((cell) => escapeCSV(cell)).join(",")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `absensi-${activeTab}-${startDate || "semua"}-${endDate || "data"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const statusStyle: Record<AttendanceItem["status"], string> = {
    Hadir: "bg-emerald-50 text-emerald-700",
    Terlambat: "bg-amber-50 text-amber-700",
    "Belum Check Out": "bg-blue-50 text-blue-700",
    "Tidak Hadir": "bg-rose-50 text-rose-700",
    "Libur / Izin": "bg-slate-100 text-slate-600",
  };

  return (
    <div className="min-h-screen bg-[#f6f8fc] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1400px] space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Data Absensi
              </h1>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-semibold text-slate-600">
                {getTimezoneLabel(APP_TIMEZONE)}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Pantau laporan kehadiran harian, ringkasan kinerja karyawan, dan lokasi absensi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowHolidaySettings(!showHolidaySettings)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 cursor-pointer"
            >
              <CalendarDays size={13} className="text-blue-600" />
              <span>Hari Libur ({allDateStrings.length - summaryMetrics.scheduledWorkdaysCount} hari)</span>
            </button>

            <button
              onClick={fetchData}
              disabled={loading}
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              <span>Segarkan</span>
            </button>

            <button
              onClick={exportCSV}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-[11px] font-semibold text-white shadow-sm transition hover:bg-blue-700 cursor-pointer"
            >
              <Download size={13} />
              Export CSV ({activeTab === "daily" ? "Harian" : "Ringkasan"})
            </button>
          </div>
        </div>

        {/* Holiday / Free Day Settings Interactive Calendar UI (Matches Mockup) */}
        {showHolidaySettings && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg transition">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-xs font-bold text-slate-900">
                  Kalender Pengaturan Hari Libur (Klik Tanggal untuk Menandai Hari Libur)
                </h4>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  Klik tanggal pada kalender untuk menandai hari libur / cuti dan memberi nama (contoh: <em>Hari Kemerdekaan Simabwe</em>).
                </p>
              </div>

              <div className="flex items-center gap-3">
                {/* Default Weekly Free Day Selector */}
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[10px] font-semibold text-slate-600">
                    Libur Rutin Mingguan:
                  </span>
                  <select
                    value={weeklyFreeDay}
                    onChange={(e) => setWeeklyFreeDay(Number(e.target.value))}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value={0}>Minggu (Default)</option>
                    <option value={6}>Sabtu</option>
                    <option value={5}>Jumat</option>
                    <option value={1}>Senin</option>
                    <option value={-1}>Tidak Ada (7 Hari Kerja)</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setShowHolidaySettings(false)}
                  className="rounded-full bg-slate-100 p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
                  title="Tutup Kalender Libur"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {/* Left Column: Visual Calendar Box (Matching Mockup Style) */}
              <div className="lg:col-span-8 flex flex-col items-center">
                {/* Month & Year Navigation (Future months supported) */}
                <div className="flex items-center justify-between w-full max-w-[480px] mb-3 px-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      className="rounded-md border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 cursor-pointer"
                      title="Bulan sebelumnya"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextMonth}
                      className="rounded-md border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 cursor-pointer"
                      title="Bulan berikutnya (Masa Mendatang)"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>

                  <h3 className="text-sm font-bold text-slate-800">
                    {new Date(calYear, calMonth, 1).toLocaleDateString("id-ID", {
                      month: "long",
                      year: "numeric",
                    })}
                  </h3>

                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      setCalYear(now.getFullYear());
                      setCalMonth(now.getMonth());
                    }}
                    className="text-[10px] font-medium text-blue-600 hover:underline cursor-pointer"
                  >
                    Bulan Ini
                  </button>
                </div>

                {/* The Grey Rounded Frame matching user mockup */}
                <div className="relative w-full max-w-[480px] rounded-2xl bg-[#cfd4dc] p-3 sm:p-4 shadow-inner">
                  {/* Calendar Grid 7 columns */}
                  <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center text-[10px] font-bold text-slate-600 mb-2">
                    {["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"].map((dow, idx) => (
                      <div
                        key={dow}
                        className={weeklyFreeDay === idx ? "text-rose-600" : "text-slate-600"}
                      >
                        {dow}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                    {calendarCells.map((cell, idx) => {
                      if (!cell.dayNumber || !cell.dateStr) {
                        return (
                          <div
                            key={`empty-${idx}`}
                            className="aspect-square rounded-lg bg-transparent"
                          />
                        );
                      }

                      const isSelectedHoliday = cell.isCustomHoliday;
                      const isWeekly = cell.isWeeklyFreeDay;
                      const isEditing = editingDate === cell.dateStr;

                      return (
                        <div
                          key={cell.dateStr}
                          className="relative group"
                          onMouseEnter={() => setHoveredDate(cell.dateStr)}
                          onMouseLeave={() => setHoveredDate(null)}
                        >
                          <button
                            type="button"
                            onClick={() => handleDayClick(cell.dateStr!)}
                            className={`flex aspect-square w-full items-center justify-center rounded-lg text-xs font-bold transition cursor-pointer shadow-xs ${
                              isSelectedHoliday
                                ? "bg-[#ea3829] text-white hover:bg-rose-700 ring-2 ring-rose-400"
                                : isWeekly
                                  ? "bg-rose-50 text-rose-700 hover:bg-rose-100"
                                  : isEditing
                                    ? "bg-blue-600 text-white ring-2 ring-blue-400"
                                    : "bg-white text-slate-800 hover:bg-blue-50 hover:text-blue-600"
                            }`}
                          >
                            {cell.dayNumber}
                          </button>

                          {/* Hover Tooltip showing holiday name (like the blue bubble in the image) */}
                          {isSelectedHoliday && cell.holidayName && hoveredDate === cell.dateStr && (
                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-30 pointer-events-none">
                              <div className="relative rounded-md bg-[#7c9df8] px-3 py-1.5 text-center text-[11px] font-semibold text-white shadow-lg whitespace-nowrap">
                                {cell.holidayName}
                                {/* Downward arrow tip */}
                                <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#7c9df8]" />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-2 flex items-center gap-4 text-[10px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded bg-[#ea3829]" />
                    Hari Libur Khusus (Merah)
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded bg-rose-50 border border-rose-200" />
                    Hari Libur Rutin Mingguan
                  </span>
                </div>
              </div>

              {/* Right Column: Interactive Editor / Inspector Panel */}
              <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-100 lg:pl-5 pt-3 lg:pt-0">
                {editingDate ? (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-slate-800">
                        {formatDate(editingDate)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingDate(null)}
                        className="text-slate-400 hover:text-slate-600 text-xs"
                      >
                        ✕
                      </button>
                    </div>

                    <label className="block text-[10px] font-semibold text-slate-700 mb-1">
                      Nama Hari Libur / Cuti:
                    </label>
                    <input
                      type="text"
                      autoFocus
                      placeholder="Contoh: Hari kemerdekaan simabwe..."
                      value={editingHolidayName}
                      onChange={(e) => setEditingHolidayName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSaveHoliday();
                        }
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-500"
                    />

                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSaveHoliday}
                        className="flex-1 rounded-md bg-blue-600 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer shadow-xs"
                      >
                        {editingHolidayName.trim() ? "Simpan Hari Libur" : "Hapus Status Libur"}
                      </button>

                      {customFreeDates.some((h) => h.date === editingDate) && (
                        <button
                          type="button"
                          onClick={() => handleRemoveHolidayFromDate(editingDate)}
                          className="rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center">
                    <CalendarDays className="mx-auto mb-1 h-5 w-5 text-slate-400" />
                    <p className="text-xs font-semibold text-slate-700">
                      Pilih Tanggal pada Kalender
                    </p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      Klik salah satu kotak angka tanggal untuk menandai hari libur dan memberi nama keterangan.
                    </p>
                  </div>
                )}

                {/* List of active holidays */}
                <div className="mt-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold text-slate-700">
                      Semua Hari Libur Khusus ({customFreeDates.length})
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto pr-1">
                    {customFreeDates.length === 0 ? (
                      <span className="text-[10px] text-slate-400 py-1 italic">
                        Belum ada hari libur khusus yang ditambahkan.
                      </span>
                    ) : (
                      customFreeDates
                        .slice()
                        .sort((a, b) => a.date.localeCompare(b.date))
                        .map((h) => (
                          <div
                            key={h.date}
                            className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[10px] hover:bg-white transition"
                          >
                            <div
                              onClick={() => {
                                setEditingDate(h.date);
                                setEditingHolidayName(h.name);
                                const d = new Date(`${h.date}T00:00:00`);
                                setCalYear(d.getFullYear());
                                setCalMonth(d.getMonth());
                              }}
                              className="min-w-0 pr-1 cursor-pointer"
                            >
                              <span className="font-bold text-rose-600">
                                {formatDate(h.date)}
                              </span>
                              <span className="text-slate-700 font-medium ml-1.5">
                                · {h.name}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRemoveHolidayFromDate(h.date)}
                              className="text-slate-400 hover:text-rose-600 transition p-0.5 cursor-pointer"
                              title="Hapus hari libur ini"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {selectedEmployee && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
            onClick={() => setSelectedEmployee(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="employee-attendance-detail-title"
              className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-3">
                <div>
                  <h3
                    id="employee-attendance-detail-title"
                    className="text-sm font-semibold text-slate-800"
                  >
                    Riwayat Kehadiran — {selectedEmployee.name}
                  </h3>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    {selectedEmployee.role}
                    {selectedEmployee.email ? ` · ${selectedEmployee.email}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEmployee(null)}
                  className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  Tutup
                </button>
              </div>

              <div className="grid shrink-0 grid-cols-4 gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2.5 text-center">
                <div className="rounded-lg bg-white p-2 border border-slate-100">
                  <p className="text-[9px] text-slate-500">Tepat Waktu</p>
                  <p className="text-xs font-bold text-emerald-600">
                    {selectedEmployee.presentCount}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2 border border-slate-100">
                  <p className="text-[9px] text-slate-500">Terlambat</p>
                  <p className="text-xs font-bold text-amber-600">
                    {selectedEmployee.lateCount}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2 border border-slate-100">
                  <p className="text-[9px] text-slate-500">Belum Check Out</p>
                  <p className="text-xs font-bold text-blue-600">
                    {selectedEmployee.incompleteCount}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2 border border-slate-100">
                  <p className="text-[9px] text-slate-500">Tidak Hadir</p>
                  <p className="text-xs font-bold text-rose-600">
                    {selectedEmployee.absentDays}
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain">
                <table className="w-full text-left">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-2.5 text-[9px] font-semibold tracking-wide text-slate-500">
                        TANGGAL
                      </th>
                      <th className="px-4 py-2.5 text-[9px] font-semibold tracking-wide text-slate-500">
                        CHECK IN
                      </th>
                      <th className="px-4 py-2.5 text-[9px] font-semibold tracking-wide text-slate-500">
                        CHECK OUT
                      </th>
                      <th className="px-4 py-2.5 text-[9px] font-semibold tracking-wide text-slate-500">
                        STATUS
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allDateStrings.map((dateStr) => {
                      const rec = rawRecords.find(
                        (r) =>
                          String(r.user_id) === String(selectedEmployee.id) &&
                          r.attendance_date === dateStr
                      );
                      const dayStatus: AttendanceItem["status"] = rec
                        ? mapDisplayStatus(
                            rec.status,
                            rec.check_in_at,
                            rec.check_out_at
                          )
                        : isDateFreeDay(dateStr)
                          ? "Libur / Izin"
                          : "Tidak Hadir";

                      return (
                        <tr key={dateStr} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 text-[11px] text-slate-700">
                            <span className="font-medium text-slate-800">
                              {formatDate(dateStr)}
                            </span>{" "}
                            <span className="text-[10px] text-slate-400">
                              ({getDayName(dateStr)})
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-[11px] font-medium text-slate-700">
                            {formatTimeOnly(rec?.check_in_at)}
                          </td>
                          <td className="px-4 py-2.5 text-[11px] font-medium text-slate-700">
                            {formatTimeOnly(rec?.check_out_at)}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${statusStyle[dayStatus]}`}
                            >
                              {dayStatus}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Summary Metrics Bar */}
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-[9px] font-medium uppercase tracking-wide text-slate-500">
                TOTAL CATATAN ABSEN
              </p>
              <Users size={15} className="text-slate-400" />
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              {summaryMetrics.totalRecords}
            </h2>
            <p className="mt-1 text-[9px] text-slate-500">
              Dari {summaryMetrics.scheduledWorkdaysCount} hari kerja terjadwal
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-[9px] font-medium uppercase tracking-wide text-slate-500">
                HADIR TEPAT WAKTU
              </p>
              <CheckCircle2 size={15} className="text-emerald-600" />
            </div>
            <h2 className="mt-1 text-lg font-bold text-emerald-700">
              {summaryMetrics.present}
            </h2>
            <p className="mt-1 text-[9px] text-slate-500">
              Check in sebelum 08:15
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-[9px] font-medium uppercase tracking-wide text-slate-500">
                TERLAMBAT
              </p>
              <Clock size={15} className="text-amber-600" />
            </div>
            <h2 className="mt-1 text-lg font-bold text-amber-600">
              {summaryMetrics.late}
            </h2>
            <p className="mt-1 text-[9px] text-slate-500">
              Datang melewati batas masuk
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-[9px] font-medium uppercase tracking-wide text-slate-500">
                BELUM CHECK OUT
              </p>
              <AlertCircle size={15} className="text-blue-600" />
            </div>
            <h2 className="mt-1 text-lg font-bold text-blue-600">
              {summaryMetrics.incomplete}
            </h2>
            <p className="mt-1 text-[9px] text-slate-500">
              Masih aktif atau belum absen pulang
            </p>
          </div>
        </div>

        {/* Global Filter Bar */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-3">
            <div className="flex items-center gap-2">
              <Filter size={14} className="text-slate-500" />
              <h3 className="text-xs font-semibold text-slate-800">
                Filter Rentang Tanggal &amp; Staf
              </h3>
            </div>
            <span className="text-[10px] text-slate-500">
              Periode: {formatDate(startDate)} – {formatDate(endDate)}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 xl:grid-cols-5">
            <div className="xl:col-span-1">
              <label className="mb-1.5 block text-[10px] font-medium text-slate-600">
                Cari Karyawan / Role
              </label>
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-blue-400">
                <Search size={13} className="shrink-0 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Nama karyawan..."
                  className="w-full bg-transparent text-[11px] text-slate-700 outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[10px] font-medium text-slate-600">
                Dari Tanggal (Filter Laporan)
              </label>
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
                <Calendar size={13} className="shrink-0 text-slate-400" />
                <input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full min-w-0 bg-transparent text-[11px] text-slate-700 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[10px] font-medium text-slate-600">
                Sampai Tanggal (Filter Laporan)
              </label>
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
                <Calendar size={13} className="shrink-0 text-slate-400" />
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full min-w-0 bg-transparent text-[11px] text-slate-700 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[10px] font-medium text-slate-600">
                Status Absensi
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                disabled={activeTab === "summary"}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-700 outline-none focus:border-blue-400 disabled:opacity-50"
              >
                <option>Semua Status</option>
                <option>Hadir</option>
                <option>Terlambat</option>
                <option>Belum Check Out</option>
                <option>Tidak Hadir</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-[10px] font-medium text-slate-600">
                Role Karyawan
              </label>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-700 outline-none focus:border-blue-400"
              >
                <option>Semua Role</option>
                <option>Owner</option>
                <option>Admin</option>
                <option>Karyawan</option>
                <option>Mitra</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-2.5">
            <p className="text-[10px] text-slate-500">
              {activeTab === "daily" ? (
                <>
                  Menampilkan{" "}
                  <span className="font-semibold text-slate-700">
                    {filteredDailyRecords.length}
                  </span>{" "}
                  catatan absensi harian
                </>
              ) : (
                <>
                  Mengevaluasi{" "}
                  <span className="font-semibold text-slate-700">
                    {employeeSummaryList.length}
                  </span>{" "}
                  staf pada periode terpilih
                </>
              )}
            </p>

            <button
              onClick={resetFilters}
              className="text-[10px] font-medium text-blue-600 hover:text-blue-800 cursor-pointer"
            >
              Reset filter rentang tanggal
            </button>
          </div>
        </div>

        {/* ── TABS: Daily Records VS Employee Summary ── */}
        <div className="border-b border-slate-200">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("daily")}
              className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === "daily"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <Clock size={14} />
              <span>Catatan Harian (Daily Records)</span>
              <span className="ml-1 rounded-full bg-slate-100 px-1.5 py-0.2 text-[9px]">
                {filteredDailyRecords.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("summary")}
              className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === "summary"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <Users size={14} />
              <span>Ringkasan Staf (Employee Summary)</span>
              <span className="ml-1 rounded-full bg-slate-100 px-1.5 py-0.2 text-[9px]">
                {employeeSummaryList.length}
              </span>
            </button>
          </div>
        </div>

        {/* ── TAB 1: DAILY RECORDS TABLE ── */}
        {activeTab === "daily" && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-3">
              <h3 className="text-xs font-semibold text-slate-800">
                Daftar Rincian Absensi Harian
              </h3>
              <span className="text-[10px] text-slate-500">
                Pemeriksaan individual &amp; bukti GPS setiap kehadiran
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead className="bg-slate-50">
                  <tr className="border-b border-slate-100">
                    {[
                      "KARYAWAN",
                      "TANGGAL",
                      "CHECK IN",
                      "CHECK OUT",
                      "STATUS",
                      "AKSI",
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="px-3 py-3 text-[9px] font-semibold tracking-wide text-slate-500"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredDailyRecords.map((item) => (
                    <tr
                      key={item.id}
                      className="transition hover:bg-slate-50/70"
                    >
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[10px] font-bold text-blue-600">
                            {item.name
                              .split(" ")
                              .map((word) => word[0])
                              .slice(0, 2)
                              .join("")}
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-slate-800">
                              {item.name}
                            </p>
                            <p className="mt-0.5 text-[9px] text-slate-500">
                              {item.role}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3 text-[10px] text-slate-600">
                        <div className="flex items-center gap-1">
                          <span className="font-medium text-slate-800">
                            {formatDate(item.date)}
                          </span>
                          <span className="text-[9px] text-slate-400">
                            ({getDayName(item.date)})
                          </span>
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <span className="flex items-center gap-1 text-[11px] font-medium text-slate-700">
                          <CheckCircle2 size={11} className="text-emerald-600" />
                          {item.checkIn || "--:--"}
                        </span>
                      </td>

                      <td className="px-3 py-3">
                        <span className="flex items-center gap-1 text-[11px] font-medium text-slate-700">
                          <Clock size={11} className="text-slate-400" />
                          {item.checkOut || "--:--"}
                        </span>
                      </td>

                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full px-2 py-1 text-[9px] font-medium ${statusStyle[item.status]}`}
                        >
                          {item.status}
                        </span>
                      </td>

                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedRecord(item)}
                          title="Detail absensi"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-blue-600 cursor-pointer"
                        >
                          <Eye size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}

                  {filteredDailyRecords.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-3 py-12 text-center">
                        <Calendar className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                        <p className="text-xs font-medium text-slate-600">
                          {loading ? "Memuat data absensi..." : "Data absensi tidak ditemukan"}
                        </p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          Coba ubah tanggal atau filter pencarian.
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t border-slate-100 px-3 py-3 text-[10px] text-slate-500">
              Total {filteredDailyRecords.length} catatan kehadiran harian ditampilkan
            </div>
          </div>
        )}

        {/* ── TAB 2: EMPLOYEE SUMMARY TABLE ── */}
        {activeTab === "summary" && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-800">
                  Ringkasan Kehadiran Karyawan (Staff Attendance Evaluation)
                </h3>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  Ketidakhadiran hanya dihitung pada {allDateStrings.filter((d) => !isDateFreeDay(d)).length} hari kerja terjadwal (tidak menandai cuti/hari libur sebagai absen).
                </p>
              </div>
              <span className="text-[10px] text-slate-500">
                {employeeSummaryList.length} Karyawan Terdaftar
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-left">
                <thead className="bg-slate-50">
                  <tr className="border-b border-slate-100">
                    <th className="px-3 py-3 text-[9px] font-semibold tracking-wide text-slate-500">
                      KARYAWAN
                    </th>
                    <th className="px-3 py-3 text-[9px] font-semibold tracking-wide text-slate-500">
                      ROLE
                    </th>
                    <th className="px-3 py-3 text-center text-[9px] font-semibold tracking-wide text-slate-500">
                      HARI KERJA JADWAL
                    </th>
                    <th className="px-3 py-3 text-center text-[9px] font-semibold tracking-wide text-emerald-600">
                      TOTAL HADIR
                    </th>
                    <th className="px-3 py-3 text-center text-[9px] font-semibold tracking-wide text-emerald-600">
                      TEPAT WAKTU
                    </th>
                    <th className="px-3 py-3 text-center text-[9px] font-semibold tracking-wide text-amber-600">
                      TERLAMBAT
                    </th>
                    <th className="px-3 py-3 text-center text-[9px] font-semibold tracking-wide text-blue-600">
                      BELUM CHECKOUT
                    </th>
                    <th className="px-3 py-3 text-center text-[9px] font-semibold tracking-wide text-rose-600">
                      TIDAK HADIR (ABSEN)
                    </th>
                    <th className="px-3 py-3 text-center text-[9px] font-semibold tracking-wide text-slate-700">
                      TINGKAT KEHADIRAN
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {employeeSummaryList.map((emp) => (
                    <tr
                      key={emp.id}
                      onClick={() => setSelectedEmployee(emp)}
                      className="cursor-pointer transition hover:bg-slate-50/70"
                    >
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[10px] font-bold text-blue-600">
                            {emp.name
                              .split(" ")
                              .map((word) => word[0])
                              .slice(0, 2)
                              .join("")}
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-slate-800">
                              {emp.name}
                            </p>
                            <p className="mt-0.5 text-[9px] text-slate-500">
                              {emp.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-medium text-slate-700">
                          {emp.role}
                        </span>
                      </td>

                      <td className="px-3 py-3 text-center text-xs font-semibold text-slate-700">
                        {emp.totalScheduledWorkdays} hari
                      </td>

                      <td className="px-3 py-3 text-center text-xs font-bold text-emerald-700">
                        {emp.totalAttended}
                      </td>

                      <td className="px-3 py-3 text-center text-xs font-semibold text-emerald-600">
                        {emp.presentCount}
                      </td>

                      <td className="px-3 py-3 text-center text-xs font-semibold text-amber-600">
                        {emp.lateCount}
                      </td>

                      <td className="px-3 py-3 text-center text-xs font-semibold text-blue-600">
                        {emp.incompleteCount}
                      </td>

                      <td className="px-3 py-3 text-center text-xs font-bold text-rose-600">
                        {emp.absentDays > 0 ? (
                          <span className="rounded bg-rose-50 px-2 py-0.5 text-rose-700 font-bold">
                            {emp.absentDays} hari
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <div className="w-16 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-full ${
                                emp.attendanceRate >= 90
                                  ? "bg-emerald-500"
                                  : emp.attendanceRate >= 75
                                    ? "bg-amber-500"
                                    : "bg-rose-500"
                              }`}
                              style={{ width: `${emp.attendanceRate}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-bold text-slate-800">
                            {emp.attendanceRate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {employeeSummaryList.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-3 py-12 text-center">
                        <Users className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                        <p className="text-xs font-medium text-slate-600">
                          {loading ? "Memuat data staf..." : "Tidak ada data karyawan yang cocok"}
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t border-slate-100 px-3 py-3 text-[10px] text-slate-500">
              Menampilkan {employeeSummaryList.length} karyawan terdaftar
            </div>
          </div>
        )}

        {/* Detail Modal */}
        {selectedRecord && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
            onClick={() => setSelectedRecord(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="attendance-detail-title"
              className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-3">
                <h3
                  id="attendance-detail-title"
                  className="text-sm font-semibold text-slate-800"
                >
                  Detail Absensi
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  Tutup
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {selectedRecord.name}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {selectedRecord.role} · {formatDate(selectedRecord.date)} ({getDayName(selectedRecord.date)})
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-[10px] text-slate-500">Check In</p>
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {selectedRecord.checkIn || "--:--"}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-[10px] text-slate-500">Check Out</p>
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {selectedRecord.checkOut || "--:--"}
                    </p>
                  </div>
                </div>

                {[
                  {
                    label: "Lokasi Check In (GPS)",
                    location: selectedRecord.checkInLocation,
                    time: selectedRecord.checkIn,
                    proof: selectedRecord.checkInProof,
                  },
                  {
                    label: "Lokasi Check Out (GPS)",
                    location: selectedRecord.checkOutLocation,
                    time: selectedRecord.checkOut,
                    proof: selectedRecord.checkOutProof,
                  },
                ].map((loc) => (
                  <div
                    key={loc.label}
                    className="rounded-lg border border-slate-200 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-medium text-slate-600">
                        {loc.label}
                      </p>
                      <span className="text-[10px] font-semibold text-slate-700">
                        {loc.time || "--:--"}
                      </span>
                    </div>
                    <p className="mt-1 break-all text-[10px] text-slate-500">
                      {loc.location || "Lokasi belum tercatat"}
                    </p>
                    {loc.location && (
                      <button
                        type="button"
                        onClick={() => openMap(loc.location)}
                        className="mt-2 flex items-center gap-1 text-[10px] font-medium text-blue-600 hover:underline"
                      >
                        <MapPin size={12} />
                        Buka di Google Maps
                      </button>
                    )}
                    {loc.proof && (
                      <div className="mt-2.5 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                        <a
                          href={loc.proof}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block"
                          title="Klik untuk lihat ukuran penuh"
                        >
                          <img
                            src={loc.proof}
                            alt={`Bukti ${loc.label}`}
                            className="max-h-72 w-full object-contain transition hover:opacity-90"
                          />
                        </a>
                      </div>
                    )}
                  </div>
                ))}

                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-500">
                    Status Absensi
                  </span>
                  <span
                    className={`rounded-full px-2 py-1 text-[10px] font-medium ${statusStyle[selectedRecord.status]}`}
                  >
                    {selectedRecord.status}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {selectedEmployee && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
            onClick={() => setSelectedEmployee(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="employee-attendance-detail-title"
              className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-3">
                <div>
                  <h3
                    id="employee-attendance-detail-title"
                    className="text-sm font-semibold text-slate-800"
                  >
                    Riwayat Kehadiran — {selectedEmployee.name}
                  </h3>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    {selectedEmployee.role}
                    {selectedEmployee.email ? ` · ${selectedEmployee.email}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEmployee(null)}
                  className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  Tutup
                </button>
              </div>

              <div className="grid shrink-0 grid-cols-4 gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2.5 text-center">
                <div className="rounded-lg bg-white p-2 border border-slate-100">
                  <p className="text-[9px] text-slate-500">Tepat Waktu</p>
                  <p className="text-xs font-bold text-emerald-600">
                    {selectedEmployee.presentCount}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2 border border-slate-100">
                  <p className="text-[9px] text-slate-500">Terlambat</p>
                  <p className="text-xs font-bold text-amber-600">
                    {selectedEmployee.lateCount}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2 border border-slate-100">
                  <p className="text-[9px] text-slate-500">Belum Check Out</p>
                  <p className="text-xs font-bold text-blue-600">
                    {selectedEmployee.incompleteCount}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2 border border-slate-100">
                  <p className="text-[9px] text-slate-500">Tidak Hadir</p>
                  <p className="text-xs font-bold text-rose-600">
                    {selectedEmployee.absentDays}
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain">
                <table className="w-full text-left">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-2.5 text-[9px] font-semibold tracking-wide text-slate-500">
                        TANGGAL
                      </th>
                      <th className="px-4 py-2.5 text-[9px] font-semibold tracking-wide text-slate-500">
                        CHECK IN
                      </th>
                      <th className="px-4 py-2.5 text-[9px] font-semibold tracking-wide text-slate-500">
                        CHECK OUT
                      </th>
                      <th className="px-4 py-2.5 text-[9px] font-semibold tracking-wide text-slate-500">
                        STATUS
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allDateStrings.map((dateStr) => {
                      const rec = rawRecords.find(
                        (r) =>
                          String(r.user_id) === String(selectedEmployee.id) &&
                          r.attendance_date === dateStr
                      );
                      const dayStatus: AttendanceItem["status"] = rec
                        ? mapDisplayStatus(
                            rec.status,
                            rec.check_in_at,
                            rec.check_out_at
                          )
                        : isDateFreeDay(dateStr)
                          ? "Libur / Izin"
                          : "Tidak Hadir";

                      return (
                        <tr key={dateStr} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 text-[11px] text-slate-700">
                            <span className="font-medium text-slate-800">
                              {formatDate(dateStr)}
                            </span>{" "}
                            <span className="text-[10px] text-slate-400">
                              ({getDayName(dateStr)})
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-[11px] font-medium text-slate-700">
                            {formatTimeOnly(rec?.check_in_at)}
                          </td>
                          <td className="px-4 py-2.5 text-[11px] font-medium text-slate-700">
                            {formatTimeOnly(rec?.check_out_at)}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${statusStyle[dayStatus]}`}
                            >
                              {dayStatus}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
