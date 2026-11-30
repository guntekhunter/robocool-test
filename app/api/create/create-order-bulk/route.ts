import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

/**
 * Bulk order creation – replaces 10-15 sequential client→server round-trips
 * with a single request that does all inserts server-side in parallel.
 */

type ServiceInput = {
  service_id: string;
  unitId: string;
  brand: string;
  pk: string;
  unit_type: string;
  location: string;
  amount: number;
  price: number;
  warranty: string;
  isNewUnit: boolean;
};

type SparepartInput = {
  information: string;
  amount: number;
  price: number;
  capital_price: number;
};

type OtherCostInput = {
  information: string;
  amount: number;
  price: number;
  capital_price: number;
};

type ProductInput = {
  name: string;
  amount: number;
  price: number;
  capital_price: number;
};

type ScheduleInput = {
  date: string;
  time: string;
  complaint_schedule: string;
  notes: string | null;
};

type TechnicianInput = {
  id: string;
  role: number;
  commissionRate: number;
};

type BulkOrderPayload = {
  user_id: string;
  // Customer – either existing id or new customer data
  customer_id?: string;
  new_customer?: {
    name: string;
    phone: string;
    google_maps: string | null;
    label: string | null;
    type: string;
  };
  // Customer Address (for existing or new customer)
  selected_address_id?: string | null;
  new_address?: {
    address_detail: string;
    google_maps?: string | null;
  } | null;
  // Order
  order: {
    commission_mode: string;
    status: string;
    payment_type: string | null;
    payment_status: string;
    assign_to: string | null;
    paid_to: string | null;
  };
  // Items
  services: ServiceInput[];
  spareparts: SparepartInput[];
  other_costs: OtherCostInput[];
  products: ProductInput[];
  // Schedule
  schedule: ScheduleInput | null;
  // Technicians with their roles and commission rates
  technicians: TechnicianInput[];
  // Total for commission calculation
  total: number;
};

export async function POST(req: Request) {
  try {
    const body: BulkOrderPayload = await req.json();

    if (!body.user_id) {
      return NextResponse.json(
        { error: "user_id is required." },
        { status: 400 },
      );
    }

    const supabase = createSupabaseAdmin();

    // ── Step 1: Resolve customer (create if new) ──
    let customerId = body.customer_id;

    if (!customerId && body.new_customer) {
      const { data: cust, error: custErr } = await supabase
        .from("customers")
        .insert({
          name: body.new_customer.name.trim(),
          phone: body.new_customer.phone.trim(),
          google_maps: body.new_customer.google_maps || null,
          label: body.new_customer.label || null,
          type: body.new_customer.type || null,
        })
        .select("id")
        .single();

      if (custErr || !cust) {
        console.error("Failed to create customer:", custErr);
        return NextResponse.json(
          { error: "Gagal membuat pelanggan baru." },
          { status: 500 },
        );
      }
      customerId = cust.id;
    }

    if (!customerId) {
      return NextResponse.json(
        { error: "customer_id or new_customer is required." },
        { status: 400 },
      );
    }

    // ── Save new address into customer_addresses if provided ──
    if (body.new_address && body.new_address.address_detail?.trim()) {
      try {
        await supabase.from("customer_addresses").insert({
          customer_id: customerId,
          address_detail: body.new_address.address_detail.trim(),
          google_maps: body.new_address.google_maps?.trim() || null,
        });

        // Also update customer's primary label & google_maps for backwards compatibility
        await supabase
          .from("customers")
          .update({
            label: body.new_address.address_detail.trim(),
            google_maps: body.new_address.google_maps?.trim() || null,
          })
          .eq("id", customerId);
      } catch (addrErr) {
        console.warn("Failed to save to customer_addresses:", addrErr);
      }
    } else if (body.new_customer && body.new_customer.label?.trim()) {
      // If a brand new customer is created, also store their initial address in customer_addresses
      try {
        await supabase.from("customer_addresses").insert({
          customer_id: customerId,
          address_detail: body.new_customer.label.trim(),
          google_maps: body.new_customer.google_maps?.trim() || null,
        });
      } catch (addrErr) {
        console.warn("Failed to auto-save initial address:", addrErr);
      }
    }

    // ── Step 2: Create the order + order_history ──
    const orderStatus = body.order.status || "terjadwal";
    const { data: orderData, error: orderErr } = await supabase
      .from("orders")
      .insert({
        customer_id: customerId,
        user_id: body.user_id,
        commission_mode: body.order.commission_mode || null,
        status: orderStatus,
        payment_type: body.order.payment_type || null,
        payment_status: body.order.payment_status || "unpaid",
        assign_to: body.order.assign_to || null,
        paid_to: body.order.paid_to || null,
      })
      .select()
      .single();

    if (orderErr || !orderData) {
      console.error("Failed to create order:", orderErr);
      return NextResponse.json(
        { error: "Gagal membuat pesanan." },
        { status: 500 },
      );
    }

    const orderId = orderData.id;
    const nowIso = new Date().toISOString();

    // Insert order_history (fire-and-forget, non-blocking)
    const historyPromise = (async () => {
      await supabase.from("order_history").insert({
        order_id: orderId,
        date_start: nowIso,
        status: orderStatus,
        notes: "Order created",
      } as Record<string, unknown>);
    })();

    // ── Step 3: Parallel inserts for all sub-items ──
    const promises: Promise<unknown>[] = [historyPromise];

    // 3a. Service orders + units
    for (const srv of body.services) {
      if (!srv.service_id) continue;

      const srvPromise = (async () => {
        const { data: srvData } = await supabase
          .from("service_orders")
          .insert({
            order_id: orderId,
            services_id: srv.service_id,
            amount: Number(srv.amount) || 1,
            price: Number(srv.price) || 0,
            warranty: srv.warranty || null,
          })
          .select("id")
          .single();

        // Create unit if needed
        if (srv.isNewUnit && (srv.brand || srv.unit_type || srv.location || srv.pk)) {
          await supabase.from("units").insert({
            brand: srv.brand || "AC",
            type: srv.unit_type || "Split Wall",
            pk: srv.pk ? Number(srv.pk) || srv.pk : null,
            location: srv.location || null,
            service_order_id: srvData?.id || null,
            costumer_id: customerId,
          });
        }
      })();

      promises.push(srvPromise);
    }

    // 3b. Sparepart orders (batch insert)
    const validSpareparts = body.spareparts.filter(
      (sp) => sp.information && sp.information.trim(),
    );
    if (validSpareparts.length > 0) {
      promises.push(
        (async () => {
          await supabase.from("sparepart_orders").insert(
            validSpareparts.map((sp) => ({
              order_id: orderId,
              information: sp.information.trim(),
              amount: Number(sp.amount) || 1,
              price: Number(sp.price) || 0,
              capital_price: Number(sp.capital_price) || 0,
            })),
          );
        })(),
      );
    }

    // 3c. Other cost orders (batch insert)
    const validOtherCosts = body.other_costs.filter(
      (oc) => oc.information && oc.information.trim(),
    );
    if (validOtherCosts.length > 0) {
      promises.push(
        (async () => {
          await supabase.from("other_costs_orders").insert(
            validOtherCosts.map((oc) => ({
              order_id: orderId,
              information: oc.information.trim(),
              amount: Number(oc.amount) || 1,
              price: Number(oc.price) || 0,
              capital_price: Number(oc.capital_price) || 0,
            })),
          );
        })(),
      );
    }

    // 3d. Product orders (batch insert)
    const validProducts = body.products.filter(
      (pr) => pr.name && pr.name.trim(),
    );
    if (validProducts.length > 0) {
      promises.push(
        (async () => {
          await supabase.from("product_orders").insert(
            validProducts.map((pr) => ({
              order_id: orderId,
              name: pr.name.trim(),
              amount: Number(pr.amount) || 1,
              price: Number(pr.price) || 0,
              capital_price: Number(pr.capital_price) || 0,
            })),
          );
        })(),
      );
    }

    // 3e. Complaint schedule
    if (
      body.schedule &&
      body.schedule.date &&
      body.schedule.time &&
      body.schedule.complaint_schedule?.trim()
    ) {
      promises.push(
        (async () => {
          await supabase.from("complaint_schedules").insert({
            order_id: orderId,
            date: body.schedule!.date,
            time: body.schedule!.time,
            complaint_schedule: body.schedule!.complaint_schedule.trim(),
            notes: body.schedule!.notes || null,
          });
        })(),
      );
    }

    // 3f. Assignments + commissions
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
      .toISOString()
      .split("T")[0];
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0)
      .toISOString()
      .split("T")[0];

    // Batch insert assignments
    if (body.technicians.length > 0) {
      promises.push(
        (async () => {
          await supabase.from("order_assignments").insert(
            body.technicians.map((tech) => ({
              order_id: orderId,
              assigned_to: tech.id,
              status: "assigned",
            })),
          );
        })(),
      );

      // Commissions for mitra (role 4)
      const mitraTechs = body.technicians.filter((t) => t.role === 4);
      for (const mitra of mitraTechs) {
        const rate = mitra.commissionRate ?? 30;
        const commissionAmount = Math.round((body.total * rate) / 100);

        promises.push(
          (async () => {
            await supabase.from("partner_commissions").insert({
              user_id: mitra.id,
              order_id: orderId,
              base_amount: body.total,
              rate_applied: rate,
              commission_amount: commissionAmount,
              status: "unpaid",
              period_start: startOfMonth,
              period_end: endOfMonth,
              earned_at: nowIso,
              notes: `Komisi Pelaksana Order ${orderId}`,
            });
          })(),
        );
      }
    }

    // ── Execute all in parallel ──
    const results = await Promise.allSettled(promises);

    // Log any failures (non-fatal – the order itself was created)
    const failures = results.filter((r) => r.status === "rejected");
    if (failures.length > 0) {
      console.warn(
        "Some sub-inserts failed:",
        failures.map((f) => (f as PromiseRejectedResult).reason),
      );
    }

    return NextResponse.json(
      {
        message: "Order created successfully.",
        order: orderData,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Bulk create order API error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat membuat pesanan." },
      { status: 500 },
    );
  }
}
