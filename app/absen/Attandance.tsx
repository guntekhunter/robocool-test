"use client";

import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  LogIn,
  LogOut,
  RefreshCw,
  MapPinned,
  History,
  ShieldCheck,
  AlertCircle,
  X,
  Camera,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser-client";
import { getAttendance, getServerTime } from "@/app/fetch/get/fetch";
import { createAttendance } from "@/app/fetch/add/fetch";
import { updateAttendance, uploadOrderImage } from "@/app/fetch/update/fetch";
import { APP_TIMEZONE, getTimezoneLabel } from "@/lib/config/timezone";

export type AttendanceRecord = {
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
};

// Helper format date: "26 Nov 2026"
const formatHistoryDate = (dateStr: string) => {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

// Helper format time: "07:55"
const formatTimeOnly = (isoStr: string | null | undefined) => {
  if (!isoStr) return "--:--";
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return "--:--";
  return d.toLocaleTimeString("id-ID", {
    timeZone: APP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
};

// Map DB status to friendly UI display
const mapDisplayStatus = (rawStatus: string | null | undefined): string => {
  const s = (rawStatus || "").toLowerCase();
  if (s === "present" || s === "hadir" || s === "on_time") return "Hadir";
  if (s === "late" || s === "terlambat") return "Terlambat";
  if (s === "absent" || s === "alfa" || s === "alpha") return "Alpa";
  if (s === "permission" || s === "izin") return "Izin";
  if (s === "sick" || s === "sakit") return "Sakit";
  return rawStatus || "Hadir";
};

export default function AttendancePage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(true);

  // Today's attendance state
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null);

  // Recent attendance history list
  const [historyList, setHistoryList] = useState<AttendanceRecord[]>([]);

  // GPS state
  const [currentLocation, setCurrentLocation] = useState<{
    latitude: number;
    longitude: number;
    accuracy: number;
  } | null>(null);
  const [addressName, setAddressName] = useState<string>("");
  const [locationStatus, setLocationStatus] = useState<string>(
    "Mendeteksi lokasi...",
  );
  const [detectingGps, setDetectingGps] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const proofInputRef = useRef<HTMLInputElement | null>(null);
  // Notification banner state (replaces popup alert)
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Auto-dismiss notification after 4 seconds
  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => {
      setNotification(null);
    }, 4000);
    return () => clearTimeout(timer);
  }, [notification]);

  // Server Time Synchronization
  // serverOffsetMs = serverTimestamp - localDeviceTimestamp
  const serverOffsetRef = useRef<number>(0);
  const [currentTime, setCurrentTime] = useState("");
  const [currentDate, setCurrentDate] = useState("");
  const [serverSynced, setServerSynced] = useState(false);

  // Fetch true server time and calculate offset against local clock
  const syncServerTime = async () => {
    try {
      const res = await getServerTime();
      if (res?.data) {
        const clientNow = Date.now();
        const serverTimestamp = res.data.timestamp;
        serverOffsetRef.current = serverTimestamp - clientNow;
        setServerSynced(true);
      }
    } catch (err) {
      console.warn("Gagal menyinkronkan waktu server:", err);
    }
  };

  // Live clock that runs on true Server Time (tamper-proof)
  useEffect(() => {
    syncServerTime();

    const timer = setInterval(() => {
      // Current synchronized server time = local time + server offset
      const currentServerNow = new Date(Date.now() + serverOffsetRef.current);

      setCurrentDate(
        currentServerNow.toLocaleDateString("id-ID", {
          timeZone: APP_TIMEZONE,
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
      );
      setCurrentTime(
        currentServerNow.toLocaleTimeString("id-ID", {
          timeZone: APP_TIMEZONE,
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
    }, 1000);

    // Re-sync with server every 2 minutes
    const syncInterval = setInterval(syncServerTime, 120000);

    return () => {
      clearInterval(timer);
      clearInterval(syncInterval);
    };
  }, []);

  // Fetch address name using free OpenStreetMap Nominatim reverse geocoding
  const fetchAddressName = async (lat: number, lng: number) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.display_name) {
          setAddressName(data.display_name);
        }
      }
    } catch (err) {
      console.warn("Reverse geocode warning:", err);
    }
  };

  // Start real-time GPS watch
  const startGpsWatch = () => {
    if (!navigator.geolocation) {
      setLocationStatus("GPS tidak didukung oleh browser Anda.");
      return;
    }

    setDetectingGps(true);

    // Clear existing watch if any
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const loc = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        };
        setCurrentLocation(loc);
        setLocationStatus("Lokasi realtime terhubung");
        setDetectingGps(false);
        fetchAddressName(loc.latitude, loc.longitude);
      },
      (err) => {
        console.warn("Geolocation watch error:", err.message);
        if (err.code === 1) {
          setLocationStatus(
            "Izin akses lokasi ditolak. Harap izinkan akses lokasi pada browser/HP Anda.",
          );
        } else if (err.code === 2) {
          setLocationStatus("Lokasi tidak tersedia atau sinyal GPS lemah.");
        } else {
          setLocationStatus(
            "Batas waktu deteksi lokasi habis. Silakan coba lagi.",
          );
        }
        setDetectingGps(false);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 15000,
      },
    );
  };

  // One-time prompt / refresh GPS
  const requestLocation = (): Promise<{
    latitude: number;
    longitude: number;
    accuracy: number;
  } | null> => {
    setDetectingGps(true);
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        setLocationStatus("GPS tidak didukung oleh browser Anda.");
        setDetectingGps(false);
        resolve(null);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const loc = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy),
          };
          setCurrentLocation(loc);
          setLocationStatus("Lokasi realtime terhubung");
          setDetectingGps(false);
          fetchAddressName(loc.latitude, loc.longitude);
          resolve(loc);
        },
        (err) => {
          console.warn("Geolocation error:", err.message);
          setLocationStatus(
            err.code === 1
              ? "Izin akses lokasi ditolak. Harap izinkan akses lokasi di browser/HP."
              : "Gagal mendeteksi lokasi GPS perangkat.",
          );
          setDetectingGps(false);
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
      );
    });
  };

  // Fetch attendance data for the current user
  const loadAttendanceData = async (uid: string) => {
    try {
      setFetchingData(true);

      // Compute server date in configured timezone
      const serverNow = new Date(Date.now() + serverOffsetRef.current);
      const serverDateStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: APP_TIMEZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(serverNow);

      const res = await getAttendance({ user_id: uid, limit: 10 });
      if (res?.data?.data && Array.isArray(res.data.data)) {
        const records: AttendanceRecord[] = res.data.data;
        setHistoryList(records);

        // Find today's attendance record based on server date
        const today = records.find((r) => r.attendance_date === serverDateStr);
        setTodayRecord(today || null);
      }
    } catch (err) {
      console.error("Gagal memuat data absensi:", err);
    } finally {
      setFetchingData(false);
    }
  };

  // 1. Initial auth check & GPS request
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data?.user?.id) {
        setUserId(data.user.id);
        loadAttendanceData(data.user.id);
      } else {
        setFetchingData(false);
      }
    });

    startGpsWatch();

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const checkedIn = Boolean(todayRecord?.check_in_at);
  const checkedOut = Boolean(todayRecord?.check_out_at);

  // Check In / Check Out Handler
  const compressImage = (file: File, maxDim = 1280, quality = 0.8): Promise<File> => {
    return new Promise((resolve) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const compressed = new File([blob], file.name.replace(/\.\w+$/, ".jpg"), {
              type: "image/jpeg",
              lastModified: Date.now(),
            });
            resolve(compressed);
          },
          "image/jpeg",
          quality,
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };
      img.src = objectUrl;
    });
  };

  const handleProofChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (proofPreview) {
      URL.revokeObjectURL(proofPreview);
    }
    setProofPreview(URL.createObjectURL(file));

    // Pre-fetch location if not yet available
    if (!currentLocation || !addressName) {
      requestLocation();
    }

    const compressed = await compressImage(file);
    setProofFile(compressed);
  };

  const clearProof = () => {
    if (proofPreview) {
      URL.revokeObjectURL(proofPreview);
    }
    setProofFile(null);
    setProofPreview(null);
    if (proofInputRef.current) {
      proofInputRef.current.value = "";
    }
  };

  const handleAttendance = async () => {
    if (!userId) {
      setNotification({
        type: "error",
        message: "Harap login terlebih dahulu untuk melakukan absensi.",
      });
      return;
    }

    if (!proofFile) {
      setNotification({
        type: "error",
        message: "Harap unggah foto bukti absensi terlebih dahulu.",
      });
      return;
    }

    try {
      setLoading(true);

      // Gunakan lokasi realtime yang sudah di-cache oleh startGpsWatch jika ada
      // Jika belum ada, ambil lokasi dengan timeout cepat (3 detik)
      let loc = currentLocation;
      if (!loc) {
        loc = await Promise.race([
          requestLocation(),
          new Promise<{
            latitude: number;
            longitude: number;
            accuracy: number;
          } | null>((resolve) => setTimeout(() => resolve(null), 3000)),
        ]);
      }

      // Pastikan nama lokasi tepat (bukan koordinat lat/lng)
      let locationName = addressName.trim();
      if (!locationName && loc) {
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${loc.latitude}&lon=${loc.longitude}`,
            { headers: { "Accept-Language": "id" } },
          );
          if (res.ok) {
            const data = await res.json();
            if (data?.display_name) {
              locationName = data.display_name;
              setAddressName(data.display_name);
            }
          }
        } catch {
          // Abaikan jika gagal reverse geocode
        }
      }
      if (!locationName) {
        locationName = "Lokasi tidak diketahui";
      }

      const timestamp = new Intl.DateTimeFormat("id-ID", {
        timeZone: APP_TIMEZONE,
        dateStyle: "full",
        timeStyle: "medium",
      }).format(new Date(Date.now() + serverOffsetRef.current));

      const uploadType = checkedIn ? "check_out" : "check_in";
      const label = checkedIn ? "BUKTI CHECK-OUT | ROBOCOOL" : "BUKTI CHECK-IN | ROBOCOOL";

      // Stamp watermark on client canvas so text always renders cleanly without server font issues
      const stampedFile = await new Promise<File>((resolve) => {
        const img = new Image();
        const url = URL.createObjectURL(proofFile);
        img.onload = () => {
          URL.revokeObjectURL(url);
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(proofFile);
            return;
          }
          ctx.drawImage(img, 0, 0);

          const barHeight = Math.max(70, Math.round(img.height * 0.1));
          const fontSizeTitle = Math.max(14, Math.round(barHeight * 0.24));
          const fontSizeSub = Math.max(11, Math.round(barHeight * 0.19));

          const grad = ctx.createLinearGradient(0, img.height - barHeight, 0, img.height);
          grad.addColorStop(0, "rgba(15, 23, 42, 0.72)");
          grad.addColorStop(1, "rgba(15, 23, 42, 0.92)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, img.height - barHeight, img.width, barHeight);

          ctx.fillStyle = "#2563eb";
          ctx.fillRect(0, img.height - barHeight, img.width, 3);

          const padX = 16;
          ctx.fillStyle = "#38bdf8";
          ctx.font = `bold ${fontSizeTitle}px sans-serif`;
          ctx.fillText(label, padX, img.height - barHeight + Math.round(barHeight * 0.32));

          ctx.fillStyle = "#f8fafc";
          ctx.font = `500 ${fontSizeSub}px sans-serif`;
          ctx.fillText(`WAKTU : ${timestamp}`, padX, img.height - barHeight + Math.round(barHeight * 0.6));

          ctx.fillStyle = "#cbd5e1";
          ctx.font = `400 ${fontSizeSub}px sans-serif`;
          ctx.fillText(`LOKASI: ${locationName}`, padX, img.height - barHeight + Math.round(barHeight * 0.86), img.width - padX * 2);

          canvas.toBlob(
            (blob) => {
              if (!blob) {
                resolve(proofFile);
                return;
              }
              resolve(
                new File([blob], proofFile.name.replace(/\.\w+$/, ".jpg"), {
                  type: "image/jpeg",
                  lastModified: Date.now(),
                }),
              );
            },
            "image/jpeg",
            0.85,
          );
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(proofFile);
        };
        img.src = url;
      });

      const uploadRes = await uploadOrderImage(stampedFile, uploadType, {
        location: locationName,
        timestamp,
        skipWatermark: true,
      });
      const proofUrl = uploadRes.data.url;

      if (!checkedIn) {
        // Perform CHECK IN (Server automatically sets time & date from server clock)
        const res = await createAttendance({
          user_id: userId,
          attendance_date: "", // Server will overwrite with server date
          check_in_latitude: loc?.latitude ?? null,
          check_in_longitude: loc?.longitude ?? null,
          check_in_accuracy: loc?.accuracy ?? null,
          check_in_proof: proofUrl,
        });

        // Optimistic UI update: jika respons data ada, langsung set state tanpa tunggu re-fetch
        if (res?.data?.data) {
          setTodayRecord(res.data.data);
          setHistoryList((prev) => [
            res.data.data,
            ...prev.filter((p) => p.id !== res.data.data.id),
          ]);
        } else {
          await loadAttendanceData(userId);
        }

        clearProof();
        setNotification({
          type: "success",
          message: "Check-in berhasil dicatat!",
        });
      } else if (!checkedOut) {
        // Perform CHECK OUT (Server automatically sets check_out_at from server clock)
        const res = await updateAttendance({
          id: todayRecord?.id,
          user_id: userId,
          check_out_latitude: loc?.latitude ?? null,
          check_out_longitude: loc?.longitude ?? null,
          check_out_accuracy: loc?.accuracy ?? null,
          check_out_proof: proofUrl,
        });

        if (res?.data?.data) {
          setTodayRecord(res.data.data);
          setHistoryList((prev) => [
            res.data.data,
            ...prev.filter((p) => p.id !== res.data.data.id),
          ]);
        } else {
          await loadAttendanceData(userId);
        }

        clearProof();
        setNotification({
          type: "success",
          message: "Check-out berhasil dicatat!",
        });
      }
    } catch (err: any) {
      console.error("Gagal menyimpan absensi:", err);
      setNotification({
        type: "error",
        message:
          err?.response?.data?.error ||
          "Gagal memproses absensi. Silakan coba lagi.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f8fc] px-4 py-6 sm:px-6 lg:px-8">
      {/* Toast Notification Banner (replaces popup alert) */}
      {notification && (
        <div className="fixed top-4 right-4 left-4 z-50 mx-auto max-w-md animate-in fade-in slide-in-from-top-2">
          <div
            className={`flex items-center justify-between gap-2 rounded-xl p-3.5 shadow-lg border ${
              notification.type === "success"
                ? "bg-emerald-600 text-white border-emerald-700"
                : "bg-rose-600 text-white border-rose-700"
            }`}
          >
            <div className="flex items-center gap-2">
              {notification.type === "success" ? (
                <CheckCircle2 size={18} className="shrink-0" />
              ) : (
                <AlertCircle size={18} className="shrink-0" />
              )}
              <span className="text-xs font-semibold">
                {notification.message}
              </span>
            </div>
            <button
              onClick={() => setNotification(null)}
              className="rounded p-1 text-white/80 hover:text-white"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-[1400px] space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Absensi
              </h1>
              {serverSynced && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-semibold text-emerald-700">
                  <ShieldCheck size={11} />
                  Waktu Server Terverifikasi ({getTimezoneLabel(APP_TIMEZONE)})
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Absensi terproteksi dengan pencatatan waktu otomatis dari server.
            </p>
          </div>

          <button
            onClick={() => {
              syncServerTime();
              if (userId) loadAttendanceData(userId);
              requestLocation();
            }}
            disabled={fetchingData}
            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              size={13}
              className={fetchingData ? "animate-spin" : ""}
            />
            <span>Segarkan</span>
          </button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
            <p className="text-[9px] font-medium uppercase tracking-wide text-slate-500">
              STATUS HARI INI
            </p>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              {checkedOut
                ? "Selesai"
                : checkedIn
                  ? `Sudah Check In (${mapDisplayStatus(todayRecord?.status)})`
                  : "Belum Absen"}
            </h2>
            <p className="mt-1 text-[9px] text-slate-500">
              Status kehadiran kamu
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
            <p className="text-[9px] font-medium uppercase tracking-wide text-slate-500">
              JAM MASUK
            </p>
            <h2 className="mt-1 text-lg font-bold text-emerald-700">
              {formatTimeOnly(todayRecord?.check_in_at)}
            </h2>
            <p className="mt-1 text-[9px] text-slate-500">
              Waktu check in (Waktu Server)
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
            <p className="text-[9px] font-medium uppercase tracking-wide text-slate-500">
              JAM PULANG
            </p>
            <h2 className="mt-1 text-lg font-bold text-blue-600">
              {formatTimeOnly(todayRecord?.check_out_at)}
            </h2>
            <p className="mt-1 text-[9px] text-slate-500">
              Waktu check out (Waktu Server)
            </p>
          </div>
        </div>

        {/* Main Attendance */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
          {/* Check In Card */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h3 className="text-xs font-semibold text-slate-800">
                Absensi Hari Ini
              </h3>
              <span className="flex items-center gap-1 rounded-full bg-blue-50 px-2 py-1 text-[9px] font-medium text-blue-700">
                <Calendar size={11} />
                {currentDate || "Hari ini"}
              </span>
            </div>

            <div className="space-y-4 p-4">
              {/* Time */}
              <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-5 text-center">
                <Clock className="mx-auto mb-2 h-6 w-6 text-blue-600" />

                <h2 className="text-3xl font-bold tracking-tight text-slate-900">
                  {currentTime || "--:--:--"}
                </h2>

                <p className="mt-1 text-[10px] text-slate-500">
                  Waktu Server ({getTimezoneLabel(APP_TIMEZONE)}) · Terproteksi
                  dari manipulasi jam perangkat
                </p>
              </div>

              {/* Photo Proof Upload */}
              {!checkedOut && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Foto Bukti {checkedIn ? "Check Out" : "Check In"}
                    </span>
                    {proofPreview && (
                      <button
                        type="button"
                        onClick={clearProof}
                        className="flex items-center gap-1 text-[10px] font-medium text-red-600 hover:text-red-700 cursor-pointer"
                      >
                        <X size={12} />
                        Hapus
                      </button>
                    )}
                  </div>

                  <input
                    ref={proofInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleProofChange}
                    className="hidden"
                  />

                  {proofPreview ? (
                    <div
                      onClick={() => proofInputRef.current?.click()}
                      className="relative overflow-hidden rounded-lg border border-slate-200 bg-white cursor-pointer"
                    >
                      <img
                        src={proofPreview}
                        alt="Preview bukti absensi"
                        className="h-44 w-full object-cover"
                      />
                      <div className="bg-slate-900/70 px-2.5 py-1.5 text-[10px] text-white">
                        Lokasi: {addressName || locationStatus}
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => proofInputRef.current?.click()}
                      className="flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white py-5 text-slate-500 transition hover:border-blue-400 hover:text-blue-600 cursor-pointer"
                    >
                      <Camera size={22} />
                      <span className="text-xs font-medium">
                        Ambil / Unggah Foto Bukti
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Tanggal & nama lokasi akan otomatis tertera pada foto
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Attendance Button */}
              <button
                onClick={handleAttendance}
                disabled={loading || checkedOut || fetchingData || !proofFile}
                className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-xs font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
                  checkedIn
                    ? "bg-orange-500 hover:bg-orange-600"
                    : "bg-blue-600 hover:bg-blue-700"
                }`}
              >
                {loading || fetchingData ? (
                  <RefreshCw size={15} className="animate-spin" />
                ) : checkedIn ? (
                  <LogOut size={15} />
                ) : (
                  <LogIn size={15} />
                )}

                {loading
                  ? "Menyimpan ke Database..."
                  : fetchingData
                    ? "Memuat status..."
                    : checkedOut
                      ? "Absensi Hari Ini Selesai"
                      : checkedIn
                        ? "Check Out (Pulang)"
                        : "Check In (Masuk)"}
              </button>

              {checkedOut && (
                <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-[11px] text-emerald-700">
                  <CheckCircle2 size={16} />
                  Absensi hari ini telah selesai dicatat di database.
                </div>
              )}

              <p className="text-center text-[9px] text-slate-400">
                Waktu dan tanggal otomatis dicatat oleh server untuk menjamin
                keabsahan data.
              </p>
            </div>
          </div>
        </div>

        {/* Attendance History */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <History size={14} />
              Riwayat Absensi
            </h3>

            <span className="text-[10px] text-slate-500">
              {historyList.length} catatan tersimpan
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {historyList.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                {fetchingData
                  ? "Memuat riwayat absensi..."
                  : "Belum ada riwayat absensi di database."}
              </div>
            ) : (
              historyList.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3 transition hover:bg-slate-50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100">
                      <Calendar size={16} className="text-slate-500" />
                    </div>

                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-slate-800">
                        {formatHistoryDate(item.attendance_date)}
                      </h4>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-[9px] text-slate-400">Masuk</p>
                      <p className="text-[11px] font-medium text-slate-700">
                        {formatTimeOnly(item.check_in_at)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-[9px] text-slate-400">Pulang</p>
                      <p className="text-[11px] font-medium text-slate-700">
                        {formatTimeOnly(item.check_out_at)}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-2 py-1 text-[9px] font-medium ${
                        mapDisplayStatus(item.status) === "Hadir"
                          ? "bg-emerald-50 text-emerald-700"
                          : mapDisplayStatus(item.status) === "Terlambat"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {mapDisplayStatus(item.status)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
