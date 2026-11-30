"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";
import { StatCard } from "@/app/components/global";
import {
  getOrders,
  getCommissions,
  getExpenditures,
  getExpenditureCategories,
  getOtherIncomes,
  getCashDeposits,
} from "../fetch/get/fetch";
import {
  createExpenditure,
  deleteExpenditure,
  createOtherIncome,
  deleteOtherIncome,
  recordCashDeposit,
} from "../fetch/add/fetch";
import { updateOrderStatus } from "../fetch/update/fetch";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Plus,
  RefreshCw,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  Filter,
} from "lucide-react";

const tabs = [
  "Laba Rugi",
  "Pendapatan Lainnya",
  "Pengeluaran",
  "Setoran Kas",
  "Piutang",
  "Komisi",
] as const;

type TabType = (typeof tabs)[number];

type CashOrder = {
  id: string;
  invoice: string;
  customer: string;
  date: string;
  amount: number;
  rawDate: string;
};

type CashGroup = {
  id: string;
  name: string;
  orders: CashOrder[];
};

type CashDepositRecord = {
  id: string | number;
  technician_name: string;
  total_amount: number;
  order_count: number;
  received_by: string;
  notes?: string;
  created_at: string;
};

type CommissionItem = {
  id: string;
  invoice: string;
  customer: string;
  service: string;
  date: string;
  technicianName?: string;
  orderTotal: number;
  commissionRate: number;
  commissionAmount: number;
  status: "Dibayarkan" | "Menunggu" | "Diproses";
};

type ReceivableItem = {
  id: string;
  invoice: string;
  customer: string;
  phone?: string;
  date: string;
  status: string;
  technician: string;
  amount: number;
};

type ExpenditureItem = {
  id: string | number;
  title: string;
  amount: number;
  date: string;
  category_id?: string | number;
  category?: { id: number | string; name: string };
  description?: string;
  payment_method?: string;
};

type OtherIncomeItem = {
  id: string | number;
  title: string;
  amount: number;
  date: string;
  description?: string;
  source?: string;
};

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(value || 0)
    .replace(/\u00a0/g, " ");

function SummaryCard({
  title,
  value,
  subtitle,
  color = "text-slate-900",
}: {
  title: string;
  value: number;
  subtitle?: string;
  color?: string;
}) {
  return (
    <StatCard
      label={title}
      value={formatRupiah(value)}
      valueColor={color}
      subtitle={subtitle}
    />
  );
}

export default function FinancePage() {
  const [activeTab, setActiveTab] = useState<TabType>("Laba Rugi");
  const [loading, setLoading] = useState(true);

  // Raw data from database
  const [rawOrders, setRawOrders] = useState<any[]>([]);
  const [commissions, setCommissions] = useState<CommissionItem[]>([]);
  const [expenditures, setExpenditures] = useState<ExpenditureItem[]>([]);
  const [expenditureCategories, setExpenditureCategories] = useState<any[]>([]);
  const [otherIncomes, setOtherIncomes] = useState<OtherIncomeItem[]>([]);
  const [cashDeposits, setCashDeposits] = useState<CashDepositRecord[]>([]);

  // Filter dates
  const [month, setMonth] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Cash deposit action state
  const [selectedOrders, setSelectedOrders] = useState<string[]>([]);
  const [cashNotes, setCashNotes] = useState<Record<string, string>>({});
  const [receivingGroup, setReceivingGroup] = useState<string | null>(null);

  // Modals for creating items
  const [showExpenditureModal, setShowExpenditureModal] = useState(false);
  const [expForm, setExpForm] = useState({
    title: "",
    amount: "",
    category_id: "",
    date: "",
    description: "",
    payment_method: "Tunai",
  });
  const [submittingExp, setSubmittingExp] = useState(false);

  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [incomeForm, setIncomeForm] = useState({
    title: "",
    amount: "",
    date: "",
    description: "",
    source: "Operasional",
  });
  const [submittingIncome, setSubmittingIncome] = useState(false);

  // Commission tab filter
  const [commFilter, setCommFilter] = useState("Semua");

  // Init current month on client
  useEffect(() => {
    const now = new Date();
    const curMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    setMonth(curMonth);
    const todayStr = now.toISOString().split("T")[0];
    setExpForm((prev) => ({ ...prev, date: todayStr }));
    setIncomeForm((prev) => ({ ...prev, date: todayStr }));
  }, []);

  // Fetch all finance data
  const fetchData = async () => {
    try {
      setLoading(true);
      const [
        resOrders,
        resCommissions,
        resCategories,
        resExpenditures,
        resIncomes,
        resDeposits,
      ] = await Promise.all([
        getOrders(),
        getCommissions(),
        getExpenditureCategories(),
        getExpenditures(),
        getOtherIncomes(),
        getCashDeposits(),
      ]);

      if (resOrders?.data && Array.isArray(resOrders.data)) {
        setRawOrders(resOrders.data);
      }

      if (resCategories?.data && Array.isArray(resCategories.data)) {
        setExpenditureCategories(resCategories.data);
      }

      if (resExpenditures?.data?.expenditures) {
        setExpenditures(resExpenditures.data.expenditures);
      }

      if (resIncomes?.data?.other_incomes) {
        setOtherIncomes(resIncomes.data.other_incomes);
      }

      if (resDeposits?.data?.cash_deposits) {
        setCashDeposits(resDeposits.data.cash_deposits);
      }

      // Map commissions
      if (resCommissions?.data?.commissions) {
        const mappedComms: CommissionItem[] =
          resCommissions.data.commissions.map((item: any) => {
            let statusLabel: "Dibayarkan" | "Menunggu" | "Diproses" =
              "Menunggu";
            const lowerStatus = String(item.status || "").toLowerCase();
            if (lowerStatus === "paid" || lowerStatus === "dibayarkan") {
              statusLabel = "Dibayarkan";
            } else if (
              lowerStatus === "approved" ||
              lowerStatus === "processing" ||
              lowerStatus === "diproses"
            ) {
              statusLabel = "Diproses";
            }

            const serviceName =
              item.order?.service_orders?.[0]?.service?.name ||
              item.notes ||
              "Layanan AC";

            return {
              id: String(item.id),
              invoice: item.order?.id
                ? `INV-${String(item.order.id).slice(0, 8)}`
                : `COM-${String(item.id).slice(0, 6)}`,
              customer: item.order?.customer?.name || "Pelanggan",
              service: serviceName,
              technicianName: item.user?.name || "Teknisi",
              date: item.earned_at
                ? item.earned_at.split("T")[0]
                : item.period_start || "",
              orderTotal: Number(item.base_amount || 0),
              commissionRate: Number(item.rate_applied || 0),
              commissionAmount: Number(item.commission_amount || 0),
              status: statusLabel,
            };
          });
        setCommissions(mappedComms);
      }
    } catch (error) {
      console.error("Failed to load finance data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Helper date parsing for an order
  const getOrderDate = (item: any): Date | null => {
    const schedule =
      Array.isArray(item.complaint_schedules) &&
      item.complaint_schedules.length > 0
        ? item.complaint_schedules[0]
        : null;

    if (schedule?.date) {
      const d = new Date(`${schedule.date}T${schedule.time || "00:00:00"}`);
      if (!isNaN(d.getTime())) return d;
    }
    if (item.created_at) {
      const d = new Date(item.created_at);
      if (!isNaN(d.getTime())) return d;
    }
    return null;
  };

  // Filter orders according to date / month filter
  const filteredOrders = useMemo(() => {
    return rawOrders.filter((order) => {
      const date = getOrderDate(order);
      if (!date) return !startDate && !endDate && !month;
      const orderDateStr = date.toISOString().split("T")[0];
      const orderMonthStr = orderDateStr.substring(0, 7);

      if (startDate && endDate) {
        return orderDateStr >= startDate && orderDateStr <= endDate;
      } else if (startDate) {
        return orderDateStr >= startDate;
      } else if (endDate) {
        return orderDateStr <= endDate;
      } else if (month) {
        return orderMonthStr === month;
      }
      return true;
    });
  }, [rawOrders, month, startDate, endDate]);

  // Filter expenditures
  const filteredExpenditures = useMemo(() => {
    return expenditures.filter((exp) => {
      if (!exp.date) return true;
      const dateStr = exp.date.substring(0, 10);
      const mStr = dateStr.substring(0, 7);
      if (startDate && endDate) {
        return dateStr >= startDate && dateStr <= endDate;
      } else if (startDate) {
        return dateStr >= startDate;
      } else if (endDate) {
        return dateStr <= endDate;
      } else if (month) {
        return mStr === month;
      }
      return true;
    });
  }, [expenditures, month, startDate, endDate]);

  // Filter other incomes
  const filteredOtherIncomes = useMemo(() => {
    return otherIncomes.filter((inc) => {
      if (!inc.date) return true;
      const dateStr = inc.date.substring(0, 10);
      const mStr = dateStr.substring(0, 7);
      if (startDate && endDate) {
        return dateStr >= startDate && dateStr <= endDate;
      } else if (startDate) {
        return dateStr >= startDate;
      } else if (endDate) {
        return dateStr <= endDate;
      } else if (month) {
        return mStr === month;
      }
      return true;
    });
  }, [otherIncomes, month, startDate, endDate]);

  // Completed & Paid orders for revenue
  const completedAndPaidOrders = useMemo(() => {
    return filteredOrders.filter((item) => {
      const st = (item.status || "").toLowerCase();
      const ps = (item.payment_status || "").toLowerCase();
      const isCompleted = st === "completed" || st === "selesai";
      const isPaid = ps === "paid" || ps === "lunas";
      return isCompleted && isPaid;
    });
  }, [filteredOrders]);

  // Breakdown metrics for Laba Rugi
  const financeBreakdown = useMemo(() => {
    let serviceRevenue = 0;
    let sparepartRevenue = 0;
    let sparepartCost = 0;
    let productRevenue = 0;
    let productCost = 0;
    let otherCost = 0;

    completedAndPaidOrders.forEach((item) => {
      if (Array.isArray(item.service_orders)) {
        item.service_orders.forEach((s: any) => {
          const amt = Number(s.amount) || Number(s.amounth) || 1;
          const prc = Number(s.price) || 0;
          serviceRevenue += amt * prc;
        });
      }

      if (Array.isArray(item.sparepart_orders)) {
        item.sparepart_orders.forEach((sp: any) => {
          const amt = Number(sp.amount) || 1;
          const prc = Number(sp.price) || 0;
          const cap = Number(sp.capital_price) || 0;
          sparepartRevenue += amt * prc;
          sparepartCost += amt * cap;
        });
      }

      if (Array.isArray(item.product_orders)) {
        item.product_orders.forEach((p: any) => {
          const amt = Number(p.amount) || 1;
          const prc = Number(p.price) || 0;
          const cap = Number(p.capital_price) || 0;
          productRevenue += amt * prc;
          productCost += amt * cap;
        });
      }

      if (Array.isArray(item.other_costs_orders)) {
        item.other_costs_orders.forEach((oc: any) => {
          const amt = Number(oc.amount) || 1;
          const cap = Number(oc.capital_price) || Number(oc.price) || 0;
          otherCost += amt * cap;
        });
      }
    });

    const totalOtherIncome = filteredOtherIncomes.reduce(
      (sum, inc) => sum + Number(inc.amount || 0),
      0,
    );

    const totalOperationalExpenditure = filteredExpenditures.reduce(
      (sum, exp) => sum + Number(exp.amount || 0),
      0,
    );

    // Commission from commissions table matching this filter period
    const totalCommissions = commissions.reduce(
      (sum, c) => sum + Number(c.commissionAmount || 0),
      0,
    );

    const totalIncome =
      serviceRevenue + sparepartRevenue + productRevenue + totalOtherIncome;
    const totalExpense =
      sparepartCost +
      productCost +
      otherCost +
      totalCommissions +
      totalOperationalExpenditure;
    const netProfit = totalIncome - totalExpense;

    return {
      serviceRevenue,
      sparepartRevenue,
      sparepartCost,
      productRevenue,
      productCost,
      otherCost,
      totalOtherIncome,
      totalOperationalExpenditure,
      totalCommissions,
      totalIncome,
      totalExpense,
      netProfit,
      paidCount: completedAndPaidOrders.length,
    };
  }, [
    completedAndPaidOrders,
    filteredOtherIncomes,
    filteredExpenditures,
    commissions,
  ]);

  // 1. SETORAN KAS GROUPS:
  // Cash paid orders where money is still held by employees/partners
  const cashGroups = useMemo<CashGroup[]>(() => {
    const groupsMap = new Map<string, CashGroup>();

    rawOrders.forEach((item) => {
      const pType = (item.payment_type || "").toLowerCase();
      const pStatus = (item.payment_status || "").toLowerCase();
      const isCash = pType === "tunai" || pType === "cash";
      const isPaid = pStatus === "paid" || pStatus === "lunas";

      const isDeposited =
        Boolean(item.paid_to) &&
        (item.paid_to_user?.role === 1 ||
          item.paid_to_user?.role === 2 ||
          item.paid_to === "admin" ||
          item.paid_to === "kasir" ||
          String(item.paid_to).toLowerCase().includes("admin") ||
          String(item.paid_to).toLowerCase().includes("disetor"));

      if (isCash && isPaid && !isDeposited) {
        const techName =
          item.assigned_user?.name ||
          item.creator?.name ||
          (item.paid_to_user?.name
            ? `${item.paid_to_user.name}`
            : "Teknisi / Karyawan");
        const techId = item.assign_to || item.user_id || "holder";

        const date = getOrderDate(item);
        const months = [
          "Jan",
          "Feb",
          "Mar",
          "Apr",
          "Mei",
          "Jun",
          "Jul",
          "Agu",
          "Sep",
          "Okt",
          "Nov",
          "Des",
        ];
        const dateStr = date
          ? `${String(date.getDate()).padStart(2, "0")} ${months[date.getMonth()]}`
          : "-";
        const invoice = date
          ? `INV/${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(item.id).slice(-4).toUpperCase()}`
          : `INV/${String(item.id).slice(-4).toUpperCase()}`;

        let total = 0;
        if (Array.isArray(item.service_orders)) {
          item.service_orders.forEach((s: any) => {
            total +=
              (Number(s.price) || 0) *
              (Number(s.amount) || Number(s.amounth) || 1);
          });
        }
        if (Array.isArray(item.sparepart_orders)) {
          item.sparepart_orders.forEach((sp: any) => {
            total += (Number(sp.price) || 0) * (Number(sp.amount) || 1);
          });
        }
        if (Array.isArray(item.other_costs_orders)) {
          item.other_costs_orders.forEach((oc: any) => {
            total += (Number(oc.price) || 0) * (Number(oc.amount) || 1);
          });
        }
        if (Array.isArray(item.product_orders)) {
          item.product_orders.forEach((po: any) => {
            total += (Number(po.price) || 0) * (Number(po.amount) || 1);
          });
        }

        const orderItem: CashOrder = {
          id: String(item.id),
          invoice,
          customer: item.customer?.name || "Pelanggan",
          date: dateStr,
          amount: total,
          rawDate: date ? date.toISOString().split("T")[0] : "",
        };

        if (!groupsMap.has(techId)) {
          groupsMap.set(techId, {
            id: techId,
            name: techName,
            orders: [],
          });
        }
        groupsMap.get(techId)!.orders.push(orderItem);
      }
    });

    return Array.from(groupsMap.values());
  }, [rawOrders]);

  // 2. PIUTANG (RECEIVABLES):
  const receivables = useMemo<ReceivableItem[]>(() => {
    return filteredOrders
      .filter((item) => {
        const ps = (item.payment_status || "unpaid").toLowerCase();
        const st = (item.status || "").toLowerCase();
        const isUnpaid = ps !== "paid" && ps !== "lunas";
        const isNotCancelled =
          st !== "cancelled" && st !== "canceled" && st !== "batal";
        return isUnpaid && isNotCancelled;
      })
      .map((item) => {
        const date = getOrderDate(item);
        const months = [
          "Jan",
          "Feb",
          "Mar",
          "Apr",
          "Mei",
          "Jun",
          "Jul",
          "Agu",
          "Sep",
          "Okt",
          "Nov",
          "Des",
        ];
        const dateStr = date
          ? `${String(date.getDate()).padStart(2, "0")} ${months[date.getMonth()]} ${date.getFullYear()}`
          : "-";
        const invoice = date
          ? `INV/${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(item.id).slice(-4).toUpperCase()}`
          : `INV/${String(item.id).slice(-4).toUpperCase()}`;

        let total = 0;
        if (Array.isArray(item.service_orders)) {
          item.service_orders.forEach((s: any) => {
            total +=
              (Number(s.price) || 0) *
              (Number(s.amount) || Number(s.amounth) || 1);
          });
        }
        if (Array.isArray(item.sparepart_orders)) {
          item.sparepart_orders.forEach((sp: any) => {
            total += (Number(sp.price) || 0) * (Number(sp.amount) || 1);
          });
        }
        if (Array.isArray(item.other_costs_orders)) {
          item.other_costs_orders.forEach((oc: any) => {
            total += (Number(oc.price) || 0) * (Number(oc.amount) || 1);
          });
        }
        if (Array.isArray(item.product_orders)) {
          item.product_orders.forEach((po: any) => {
            total += (Number(po.price) || 0) * (Number(po.amount) || 1);
          });
        }

        return {
          id: String(item.id),
          invoice,
          customer: item.customer?.name || "Pelanggan",
          phone: item.customer?.phone || "",
          date: dateStr,
          status: item.status || "Berjalan",
          technician: item.assigned_user?.name || "Belum ditugaskan",
          amount: total,
        };
      });
  }, [filteredOrders]);

  // Handle Cash Deposit Receive
  const toggleOrder = (orderId: string) => {
    setSelectedOrders((curr) =>
      curr.includes(orderId)
        ? curr.filter((id) => id !== orderId)
        : [...curr, orderId],
    );
  };

  const receiveCashDeposit = async (group: CashGroup) => {
    const ordersToReceive = group.orders.filter((order) =>
      selectedOrders.includes(order.id),
    );

    if (ordersToReceive.length === 0) {
      alert("Pilih minimal satu order untuk menerima setoran.");
      return;
    }

    const total = ordersToReceive.reduce((sum, order) => sum + order.amount, 0);
    const confirmed = window.confirm(
      `Terima setoran uang tunai dari ${group.name} sebesar ${formatRupiah(total)}?`,
    );
    if (!confirmed) return;

    try {
      setReceivingGroup(group.id);
      const note = cashNotes[group.id]?.trim() || "Diterima admin kasir";

      // 1. Update orders in DB: set paid_to = note/admin
      await Promise.all(
        ordersToReceive.map((ord) =>
          updateOrderStatus({
            id: ord.id,
            paid_to: note,
            notes: `Setoran kas tunai diterima oleh ${note}`,
          }),
        ),
      );

      // 2. Insert into cash_deposits table
      await recordCashDeposit({
        technician_name: group.name,
        technician_id: group.id !== "holder" ? group.id : null,
        total_amount: total,
        order_count: ordersToReceive.length,
        received_by: note,
        order_ids: ordersToReceive.map((o) => o.id),
        notes: `Penerimaan setoran kas tunai untuk ${ordersToReceive.length} order.`,
      });

      alert(`Setoran kas dari ${group.name} berhasil diterima dan dicatat!`);
      setSelectedOrders((curr) =>
        curr.filter((id) => !ordersToReceive.some((o) => o.id === id)),
      );
      setCashNotes((curr) => ({ ...curr, [group.id]: "" }));
      await fetchData();
    } catch (err) {
      console.error("Gagal memproses setoran kas:", err);
      alert("Gagal memproses setoran kas. Silakan coba lagi.");
    } finally {
      setReceivingGroup(null);
    }
  };

  // Add Expenditure
  const handleAddExpenditure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expForm.title || !expForm.amount) {
      alert("Judul dan nominal pengeluaran wajib diisi.");
      return;
    }

    try {
      setSubmittingExp(true);
      await createExpenditure({
        title: expForm.title,
        amount: Number(expForm.amount),
        category_id: expForm.category_id || null,
        date: expForm.date || new Date().toISOString().split("T")[0],
        description: expForm.description || null,
        payment_method: expForm.payment_method || "Tunai",
      });

      alert("Pengeluaran berhasil disimpan!");
      setShowExpenditureModal(false);
      setExpForm({
        title: "",
        amount: "",
        category_id: "",
        date: new Date().toISOString().split("T")[0],
        description: "",
        payment_method: "Tunai",
      });
      await fetchData();
    } catch (err: any) {
      console.error("Failed to add expenditure:", err);
      alert(err?.response?.data?.error || "Gagal menambahkan pengeluaran.");
    } finally {
      setSubmittingExp(false);
    }
  };

  const handleDeleteExpenditure = async (id: string | number) => {
    if (!confirm("Hapus catatan pengeluaran ini?")) return;
    try {
      await deleteExpenditure(id);
      setExpenditures((curr) =>
        curr.filter((item) => String(item.id) !== String(id)),
      );
    } catch (err) {
      console.error("Failed to delete expenditure:", err);
      alert("Gagal menghapus pengeluaran.");
    }
  };

  // Add Other Income
  const handleAddOtherIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incomeForm.title || !incomeForm.amount) {
      alert("Keterangan dan nominal pendapatan wajib diisi.");
      return;
    }

    try {
      setSubmittingIncome(true);
      await createOtherIncome({
        title: incomeForm.title,
        amount: Number(incomeForm.amount),
        date: incomeForm.date || new Date().toISOString().split("T")[0],
        description: incomeForm.description || null,
        source: incomeForm.source || null,
      });

      alert("Pendapatan lainnya berhasil disimpan!");
      setShowIncomeModal(false);
      setIncomeForm({
        title: "",
        amount: "",
        date: new Date().toISOString().split("T")[0],
        description: "",
        source: "Operasional",
      });
      await fetchData();
    } catch (err: any) {
      console.error("Failed to add other income:", err);
      alert(err?.response?.data?.error || "Gagal menambahkan pendapatan.");
    } finally {
      setSubmittingIncome(false);
    }
  };

  const handleDeleteOtherIncome = async (id: string | number) => {
    if (!confirm("Hapus catatan pendapatan ini?")) return;
    try {
      await deleteOtherIncome(id);
      setOtherIncomes((curr) =>
        curr.filter((item) => String(item.id) !== String(id)),
      );
    } catch (err) {
      console.error("Failed to delete other income:", err);
      alert("Gagal menghapus pendapatan lainnya.");
    }
  };

  // Subtitles for header
  const subtitles: Record<TabType, string> = {
    "Laba Rugi": "Laporan pendapatan, biaya, dan laba bersih perusahaan",
    "Pendapatan Lainnya": "Kelola pendapatan non-order operasional",
    Pengeluaran: "Kelola pengeluaran operasional dan biaya modal",
    "Setoran Kas":
      "Penerimaan uang tunai dari teknisi/karyawan ke administrasi",
    Piutang: "Daftar tagihan yang belum dilunasi oleh pelanggan",
    Komisi: "Data komisi pelaksana dari seluruh order yang telah selesai",
  };

  // Commission filtered by status
  const visibleCommissions = useMemo(() => {
    if (commFilter === "Semua") return commissions;
    return commissions.filter((c) => c.status === commFilter);
  }, [commissions, commFilter]);

  return (
    <PageContainer
      title="Keuangan"
      subtitle={subtitles[activeTab]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={fetchData}
            disabled={loading}
            title="Segarkan Data"
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            <span className="hidden sm:inline">Segarkan</span>
          </button>

          {activeTab === "Pengeluaran" && (
            <button
              onClick={() => setShowExpenditureModal(true)}
              className="flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-2 text-xs text-white shadow-sm transition hover:bg-rose-700"
            >
              <Plus size={14} />+ Tambah Pengeluaran
            </button>
          )}

          {activeTab === "Pendapatan Lainnya" && (
            <button
              onClick={() => setShowIncomeModal(true)}
              className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs text-white shadow-sm transition hover:bg-emerald-700"
            >
              <Plus size={14} />+ Pendapatan Baru
            </button>
          )}
        </div>
      }
      controls={
        <nav className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`rounded-full px-3.5 py-1.5 text-xs transition ${
                activeTab === tab
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-white text-slate-600 border border-slate-200 hover:border-blue-400 hover:text-blue-600"
              }`}
            >
              {tab}
            </button>
          ))}
        </nav>
      }
    >
      {/* Date Filter Bar */}
      <section className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-slate-500">
            Filter Bulan
          </label>
          <input
            type="month"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setStartDate("");
              setEndDate("");
            }}
            className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-slate-500">
              Dari Tanggal
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (e.target.value) setMonth("");
              }}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 outline-none focus:border-blue-500"
            />
          </div>
          <span className="self-center pt-4 text-xs text-slate-400">s/d</span>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-slate-500">
              Sampai Tanggal
            </label>
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => {
                setEndDate(e.target.value);
                if (e.target.value) setMonth("");
              }}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {(startDate || endDate || month) && (
          <button
            onClick={() => {
              setStartDate("");
              setEndDate("");
              const now = new Date();
              setMonth(
                `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`,
              );
            }}
            className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            Reset
          </button>
        )}
      </section>

      {/* ========================================================================= */}
      {/* 1. LABA RUGI TAB */}
      {/* ========================================================================= */}
      {activeTab === "Laba Rugi" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <SummaryCard
              title="Pendapatan Order"
              value={
                financeBreakdown.totalIncome - financeBreakdown.totalOtherIncome
              }
              subtitle={`${financeBreakdown.paidCount} order lunas`}
              color="text-emerald-700"
            />
            <SummaryCard
              title="Pendapatan Lainnya"
              value={financeBreakdown.totalOtherIncome}
              subtitle={`${filteredOtherIncomes.length} transaksi non-order`}
              color="text-emerald-700"
            />
            <SummaryCard
              title="Komisi Pelaksana"
              value={financeBreakdown.totalCommissions}
              subtitle="Dari komisi mitra & teknisi"
              color="text-orange-600"
            />
            <SummaryCard
              title="Total Pengeluaran"
              value={financeBreakdown.totalExpense}
              subtitle="Operasional & modal"
              color="text-rose-600"
            />
            <SummaryCard
              title="Laba Bersih"
              value={financeBreakdown.netProfit}
              subtitle="Pendapatan − Biaya"
              color={
                financeBreakdown.netProfit >= 0
                  ? "text-emerald-700"
                  : "text-rose-600"
              }
            />
          </div>

          <div className="max-w-3xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-3.5 bg-slate-50/50">
              <h2 className="text-sm font-bold text-slate-900">
                Rincian Laporan Laba Rugi
              </h2>
              <p className="text-xs text-slate-500">
                Perhitungan pendapatan bersih dikurangi biaya modal &
                operasional
              </p>
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              <div className="bg-emerald-50/50 px-5 py-2.5 font-bold uppercase tracking-wider text-emerald-800">
                A. Pendapatan
              </div>
              <div className="flex justify-between px-5 py-2.5 text-slate-700">
                <span>Pendapatan Jasa Servis AC</span>
                <span className="font-medium">
                  {formatRupiah(financeBreakdown.serviceRevenue)}
                </span>
              </div>
              <div className="flex justify-between px-5 py-2.5 text-slate-700">
                <span>Pendapatan Sparepart / Freon</span>
                <span className="font-medium">
                  {formatRupiah(financeBreakdown.sparepartRevenue)}
                </span>
              </div>
              <div className="flex justify-between px-5 py-2.5 text-slate-700">
                <span>Pendapatan Unit / Produk AC</span>
                <span className="font-medium">
                  {formatRupiah(financeBreakdown.productRevenue)}
                </span>
              </div>
              <div className="flex justify-between px-5 py-2.5 text-slate-700">
                <span>Pendapatan Non-Order Lainnya</span>
                <span className="font-medium">
                  {formatRupiah(financeBreakdown.totalOtherIncome)}
                </span>
              </div>
              <div className="flex justify-between bg-emerald-50/70 px-5 py-3 font-bold text-emerald-900">
                <span>Total Pendapatan</span>
                <span>{formatRupiah(financeBreakdown.totalIncome)}</span>
              </div>

              <div className="bg-rose-50/50 px-5 py-2.5 font-bold uppercase tracking-wider text-rose-800">
                B. Biaya & Pengeluaran
              </div>
              <div className="flex justify-between px-5 py-2.5 text-slate-700">
                <span>Modal Sparepart & Bahan</span>
                <span className="font-medium">
                  − {formatRupiah(financeBreakdown.sparepartCost)}
                </span>
              </div>
              <div className="flex justify-between px-5 py-2.5 text-slate-700">
                <span>Modal Produk / Unit</span>
                <span className="font-medium">
                  − {formatRupiah(financeBreakdown.productCost)}
                </span>
              </div>
              <div className="flex justify-between px-5 py-2.5 text-slate-700">
                <span>Biaya Lain-lain Order</span>
                <span className="font-medium">
                  − {formatRupiah(financeBreakdown.otherCost)}
                </span>
              </div>
              <div className="flex justify-between px-5 py-2.5 text-slate-700">
                <span>Komisi Pelaksana (Mitra / Teknisi)</span>
                <span className="font-medium">
                  − {formatRupiah(financeBreakdown.totalCommissions)}
                </span>
              </div>
              <div className="flex justify-between px-5 py-2.5 text-slate-700">
                <span>Pengeluaran Operasional Perusahaan</span>
                <span className="font-medium">
                  − {formatRupiah(financeBreakdown.totalOperationalExpenditure)}
                </span>
              </div>
              <div className="flex justify-between bg-rose-50/70 px-5 py-3 font-bold text-rose-900">
                <span>Total Biaya & Pengeluaran</span>
                <span>− {formatRupiah(financeBreakdown.totalExpense)}</span>
              </div>

              <div className="flex items-center justify-between bg-slate-900 px-5 py-4 text-white">
                <div>
                  <h3 className="text-sm font-bold">
                    LABA BERSIH (NET PROFIT)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Total Pendapatan − Total Pengeluaran
                  </p>
                </div>
                <span
                  className={`text-base font-bold ${financeBreakdown.netProfit >= 0 ? "text-emerald-400" : "text-rose-400"}`}
                >
                  {formatRupiah(financeBreakdown.netProfit)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. PENDAPATAN LAINNYA TAB */}
      {/* ========================================================================= */}
      {activeTab === "Pendapatan Lainnya" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <SummaryCard
              title="Total Pendapatan Lainnya"
              value={filteredOtherIncomes.reduce(
                (s, i) => s + Number(i.amount || 0),
                0,
              )}
              subtitle={`${filteredOtherIncomes.length} entri pendapatan`}
              color="text-emerald-700"
            />
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-3.5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Daftar Pendapatan Di Luar Order
                </h3>
                <p className="text-xs text-slate-500">
                  Pendapatan penjualan barang bekas, konsultasi, bonus, dll
                </p>
              </div>
              <button
                onClick={() => setShowIncomeModal(true)}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                + Tambah Pendapatan
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Keterangan / Judul</th>
                    <th className="px-4 py-3">Sumber / Kategori</th>
                    <th className="px-4 py-3">Catatan</th>
                    <th className="px-4 py-3 text-right">Nominal</th>
                    <th className="px-4 py-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOtherIncomes.length > 0 ? (
                    filteredOtherIncomes.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {item.date}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {item.title}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-100">
                            {item.source || "Umum"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {item.description || "-"}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-700 whitespace-nowrap">
                          {formatRupiah(Number(item.amount))}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => handleDeleteOtherIncome(item.id)}
                            className="text-slate-400 hover:text-rose-600"
                            title="Hapus"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-12 text-center text-slate-400"
                      >
                        Belum ada data pendapatan lainnya pada periode ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. PENGELUARAN TAB (uses expenditures & expenditure_categories) */}
      {/* ========================================================================= */}
      {activeTab === "Pengeluaran" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SummaryCard
              title="Total Pengeluaran Operasional"
              value={filteredExpenditures.reduce(
                (s, e) => s + Number(e.amount || 0),
                0,
              )}
              subtitle={`${filteredExpenditures.length} pengeluaran tercatat`}
              color="text-rose-600"
            />
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-3.5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Catatan Pengeluaran & Biaya Operasional
                </h3>
                <p className="text-xs text-slate-500">
                  Data pengeluaran dari tabel <code>expenditures</code> &{" "}
                  <code>expenditure_categories</code>
                </p>
              </div>
              <button
                onClick={() => setShowExpenditureModal(true)}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700"
              >
                + Tambah Pengeluaran
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Keperluan / Judul</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3">Metode Bayar</th>
                    <th className="px-4 py-3">Keterangan</th>
                    <th className="px-4 py-3 text-right">Nominal</th>
                    <th className="px-4 py-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredExpenditures.length > 0 ? (
                    filteredExpenditures.map((item) => {
                      const catName =
                        item.category?.name ||
                        expenditureCategories.find(
                          (c) => String(c.id) === String(item.category_id),
                        )?.name ||
                        "Umum";

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                            {item.date}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {item.title}
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700 border border-slate-200">
                              {catName}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {item.payment_method || "Tunai"}
                          </td>
                          <td className="px-4 py-3 text-slate-500">
                            {item.description || "-"}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-rose-600 whitespace-nowrap">
                            − {formatRupiah(Number(item.amount))}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <button
                              onClick={() => handleDeleteExpenditure(item.id)}
                              className="text-slate-400 hover:text-rose-600"
                              title="Hapus"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-12 text-center text-slate-400"
                      >
                        Belum ada catatan pengeluaran di periode ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. SETORAN KAS TAB */}
      {/* ========================================================================= */}
      {activeTab === "Setoran Kas" && (
        <div className="space-y-5">
          {/* Active held cash alert */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 text-amber-600 shrink-0" />
              <div>
                <h4 className="text-sm font-semibold text-amber-900">
                  Uang Kas Tunai Yang Masih Dipegang Karyawan / Teknisi
                </h4>
                <p className="mt-0.5 text-xs text-amber-700">
                  Uang tunai hasil pembayaran langsung dari pelanggan yang belum
                  disetor ke admin / kasir kantor. Centang order dan klik{" "}
                  <b>Terima Setoran</b> untuk mencatat serah terima kas.
                </p>
              </div>
            </div>
          </div>

          {/* Pending Groups */}
          {cashGroups.length > 0 ? (
            cashGroups.map((group) => {
              const selectedGroupOrders = group.orders.filter((order) =>
                selectedOrders.includes(order.id),
              );
              const selectedTotal = selectedGroupOrders.reduce(
                (sum, order) => sum + order.amount,
                0,
              );
              const groupTotal = group.orders.reduce(
                (sum, order) => sum + order.amount,
                0,
              );

              return (
                <div
                  key={group.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        {group.name}
                      </h3>
                      <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-800">
                        {group.orders.length} order tunai
                      </span>
                    </div>
                    <span className="text-sm font-bold text-orange-600">
                      Total: {formatRupiah(groupTotal)}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {group.orders.map((order) => (
                      <label
                        key={order.id}
                        className="flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 transition hover:bg-slate-50"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={selectedOrders.includes(order.id)}
                            onChange={() => toggleOrder(order.id)}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="truncate text-xs text-slate-700">
                            <span className="font-semibold text-slate-900">
                              {order.invoice}
                            </span>
                            <span className="ml-1 text-slate-500">
                              · {order.customer} ({order.date})
                            </span>
                          </span>
                        </span>
                        <span className="shrink-0 text-xs font-bold text-slate-900">
                          {formatRupiah(order.amount)}
                        </span>
                      </label>
                    ))}
                  </div>

                  <div className="flex flex-col gap-2 border-t border-slate-100 bg-slate-50/30 p-3 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={cashNotes[group.id] || ""}
                      onChange={(e) =>
                        setCashNotes((curr) => ({
                          ...curr,
                          [group.id]: e.target.value,
                        }))
                      }
                      placeholder="Nama admin penerima setoran (contoh: Admin Kasir)"
                      className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs outline-none focus:border-blue-500"
                    />

                    <button
                      onClick={() => receiveCashDeposit(group)}
                      disabled={
                        selectedGroupOrders.length === 0 ||
                        receivingGroup === group.id
                      }
                      className="h-9 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {receivingGroup === group.id
                        ? "Menyimpan..."
                        : `Terima Setoran (${selectedGroupOrders.length})`}
                    </button>
                  </div>

                  {selectedGroupOrders.length > 0 && (
                    <div className="border-t border-slate-100 bg-emerald-50/40 px-4 py-2 text-right text-xs font-semibold text-emerald-800">
                      Total Disetor: {formatRupiah(selectedTotal)}
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="mt-2 text-sm font-semibold text-slate-700">
                Semua uang kas tunai telah disetorkan ke admin!
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Tidak ada pembayaran tunai yang sedang dipegang oleh teknisi
                atau karyawan.
              </p>
            </div>
          )}

          {/* Cash Deposit History */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">
                Riwayat Setoran Kas Tunai
              </h3>
              <p className="text-xs text-slate-500">
                Catatan serah terima kas tunai dari teknisi ke administrasi
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Waktu Terima</th>
                    <th className="px-4 py-3">Disetor Oleh</th>
                    <th className="px-4 py-3 text-center">Jml Order</th>
                    <th className="px-4 py-3 text-right">Nominal Setoran</th>
                    <th className="px-4 py-3">Diterima Oleh</th>
                    <th className="px-4 py-3">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cashDeposits.length > 0 ? (
                    cashDeposits.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {item.created_at
                            ? new Date(item.created_at).toLocaleString("id-ID")
                            : "-"}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {item.technician_name}
                        </td>
                        <td className="px-4 py-3 text-center font-medium">
                          {item.order_count}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-700 whitespace-nowrap">
                          {formatRupiah(Number(item.total_amount))}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">
                          {item.received_by}
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {item.notes || "-"}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-slate-400"
                      >
                        Belum ada riwayat setoran kas yang tersimpan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. PIUTANG TAB (receivables - money not paid off yet) */}
      {/* ========================================================================= */}
      {activeTab === "Piutang" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SummaryCard
              title="Total Piutang Belum Lunas"
              value={receivables.reduce((s, r) => s + r.amount, 0)}
              subtitle={`${receivables.length} tagihan belum lunas`}
              color="text-rose-600"
            />
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">
                Daftar Piutang & Tagihan Pelanggan
              </h3>
              <p className="text-xs text-slate-500">
                Order yang belum lunas (status pembayaran unpaid / belum lunas)
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Invoice</th>
                    <th className="px-4 py-3">Pelanggan</th>
                    <th className="px-4 py-3">Kontak</th>
                    <th className="px-4 py-3">Teknisi</th>
                    <th className="px-4 py-3">Status Order</th>
                    <th className="px-4 py-3 text-right">Total Tagihan</th>
                    <th className="px-4 py-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receivables.length > 0 ? (
                    receivables.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {r.date}
                        </td>
                        <td className="px-4 py-3 font-semibold text-blue-600">
                          {r.invoice}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {r.customer}
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {r.phone || "-"}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {r.technician}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 border border-amber-200">
                            {r.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-rose-600 whitespace-nowrap">
                          {formatRupiah(r.amount)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Link
                            href={`/order/${r.id}`}
                            className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 font-semibold"
                          >
                            Lihat <ArrowUpRight size={12} />
                          </Link>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-12 text-center text-slate-400"
                      >
                        Semua tagihan lunas! Tidak ada piutang pada periode ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. KOMISI TAB (shows all commission data from commissions table) */}
      {/* ========================================================================= */}
      {activeTab === "Komisi" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SummaryCard
              title="Total Seluruh Komisi"
              value={commissions.reduce((s, c) => s + c.commissionAmount, 0)}
              subtitle={`${commissions.length} transaksi komisi`}
              color="text-orange-600"
            />
            <SummaryCard
              title="Komisi Sudah Dibayarkan"
              value={commissions
                .filter((c) => c.status === "Dibayarkan")
                .reduce((s, c) => s + c.commissionAmount, 0)}
              subtitle="Telah disalurkan"
              color="text-emerald-700"
            />
            <SummaryCard
              title="Komisi Menunggu / Diproses"
              value={commissions
                .filter((c) => c.status !== "Dibayarkan")
                .reduce((s, c) => s + c.commissionAmount, 0)}
              subtitle="Perlu penyelesaian"
              color="text-amber-700"
            />
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Daftar Komisi Pelaksana & Mitra
                </h3>
                <p className="text-xs text-slate-500">
                  Data komisi real-time dari tabel{" "}
                  <code>partner_commissions</code>
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {["Semua", "Dibayarkan", "Menunggu", "Diproses"].map((st) => (
                  <button
                    key={st}
                    onClick={() => setCommFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      commFilter === st
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Invoice / ID</th>
                    <th className="px-4 py-3">Pelaksana</th>
                    <th className="px-4 py-3">Layanan</th>
                    <th className="px-4 py-3 text-right">Nilai Order</th>
                    <th className="px-4 py-3 text-center">Bagi Hasil</th>
                    <th className="px-4 py-3 text-right">Nominal Komisi</th>
                    <th className="px-4 py-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleCommissions.length > 0 ? (
                    visibleCommissions.map((c) => {
                      const badgeClass =
                        c.status === "Dibayarkan"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : c.status === "Diproses"
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : "bg-amber-50 text-amber-700 border-amber-200";

                      return (
                        <tr key={c.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                            {c.date || "-"}
                          </td>
                          <td className="px-4 py-3 font-medium text-blue-600">
                            {c.invoice}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {c.technicianName}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {c.service}
                          </td>
                          <td className="px-4 py-3 text-right text-slate-700">
                            {formatRupiah(c.orderTotal)}
                          </td>
                          <td className="px-4 py-3 text-center text-slate-500">
                            {c.commissionRate > 0
                              ? `${c.commissionRate}%`
                              : "-"}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-orange-600 whitespace-nowrap">
                            {formatRupiah(c.commissionAmount)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold border ${badgeClass}`}
                            >
                              {c.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-12 text-center text-slate-400"
                      >
                        Tidak ada data komisi untuk filter ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: Tambah Pengeluaran */}
      {/* ========================================================================= */}
      {showExpenditureModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className=" text-slate-900">Catat Pengeluaran Baru</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Disimpan ke database tabel <code>expenditures</code>
            </p>

            <form onSubmit={handleAddExpenditure} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Judul / Keperluan <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Bensin Operasional Motor 1"
                  value={expForm.title}
                  onChange={(e) =>
                    setExpForm({ ...expForm, title: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Nominal (Rp) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    placeholder="Contoh: 50000"
                    value={expForm.amount}
                    onChange={(e) =>
                      setExpForm({ ...expForm, amount: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    value={expForm.date}
                    onChange={(e) =>
                      setExpForm({ ...expForm, date: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Kategori
                  </label>
                  <select
                    value={expForm.category_id}
                    onChange={(e) =>
                      setExpForm({ ...expForm, category_id: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-500"
                  >
                    <option value="">Pilih Kategori...</option>
                    {expenditureCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Metode Bayar
                  </label>
                  <select
                    value={expForm.payment_method}
                    onChange={(e) =>
                      setExpForm({ ...expForm, payment_method: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-500"
                  >
                    <option value="Tunai">Tunai / Cash</option>
                    <option value="Transfer Bank">Transfer Bank</option>
                    <option value="Kartu Debit">Kartu Debit</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Keterangan Tambahan
                </label>
                <textarea
                  rows={2}
                  placeholder="Catatan tambahan (opsional)"
                  value={expForm.description}
                  onChange={(e) =>
                    setExpForm({ ...expForm, description: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-500"
                />
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowExpenditureModal(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingExp}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-50"
                >
                  {submittingExp ? "Menyimpan..." : "Simpan Pengeluaran"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: Tambah Pendapatan Lainnya */}
      {/* ========================================================================= */}
      {showIncomeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className=" text-slate-900">Catat Pendapatan Lainnya</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Disimpan ke database tabel <code>other_incomes</code>
            </p>

            <form onSubmit={handleAddOtherIncome} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Judul / Keterangan <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Penjualan Tembaga Pipa Bekas"
                  value={incomeForm.title}
                  onChange={(e) =>
                    setIncomeForm({ ...incomeForm, title: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Nominal (Rp) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    placeholder="Contoh: 150000"
                    value={incomeForm.amount}
                    onChange={(e) =>
                      setIncomeForm({ ...incomeForm, amount: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    value={incomeForm.date}
                    onChange={(e) =>
                      setIncomeForm({ ...incomeForm, date: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Sumber / Asal
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Barang Bekas / Bonus Vendor"
                  value={incomeForm.source}
                  onChange={(e) =>
                    setIncomeForm({ ...incomeForm, source: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Catatan
                </label>
                <textarea
                  rows={2}
                  placeholder="Catatan tambahan (opsional)"
                  value={incomeForm.description}
                  onChange={(e) =>
                    setIncomeForm({
                      ...incomeForm,
                      description: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-500"
                />
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowIncomeModal(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingIncome}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {submittingIncome ? "Menyimpan..." : "Simpan Pendapatan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
