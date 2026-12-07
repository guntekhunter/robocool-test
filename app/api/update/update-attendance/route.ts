import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { NextRequest, NextResponse } from "next/server";
import { APP_TIMEZONE } from "@/lib/config/timezone";

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      id,
      user_id,
      check_out_latitude,
      check_out_longitude,
      check_out_accuracy,
      check_out_proof,
      status,
    } = body;

    if (!id && !user_id) {
      return NextResponse.json(
        { error: "id or user_id is required." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdmin();

    // 1. Enforce SERVER TIME in configured timezone
    const serverNow = new Date();
    const serverIso = serverNow.toISOString();
    const serverDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: APP_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(serverNow);

    const updateFields: Record<string, any> = {
      check_out_at: serverIso,
      updated_at: serverIso,
    };

    if (check_out_latitude !== undefined) {
      updateFields.check_out_latitude = check_out_latitude;
    }
    if (check_out_longitude !== undefined) {
      updateFields.check_out_longitude = check_out_longitude;
    }
    if (check_out_accuracy !== undefined) {
      updateFields.check_out_accuracy = check_out_accuracy;
    }
    if (check_out_proof !== undefined) {
      updateFields.check_out_proof = check_out_proof;
    }
    if (status) {
      updateFields.status = status;
    }

    // If check-out is after 16:59 in APP_TIMEZONE, set status to "present"
    const timeParts = new Intl.DateTimeFormat("en-US", {
      timeZone: APP_TIMEZONE,
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(serverNow);
    const serverHour = Number(
      timeParts.find((p) => p.type === "hour")?.value ?? 0
    );
    if (serverHour >= 17) {
      updateFields.status = "present";
    }

    let query = supabase.from("attendance").update(updateFields);

    if (id) {
      query = query.eq("id", id);
    } else {
      query = query
        .eq("user_id", user_id)
        .eq("attendance_date", serverDate);
    }

    const { data, error } = await query.select().single();

    if (error) {
      console.error("Failed to update check-out attendance:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      message: "Check-out berhasil dicatat.",
      data,
    });
  } catch (err: any) {
    console.error("update-attendance error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
