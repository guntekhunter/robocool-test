import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id, status = "paid", paid_at, notes } = body;

    if (!id) {
      return NextResponse.json(
        { error: "Commission id is required" },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdmin();

    const updatePayload: Record<string, any> = {
      status,
      updated_at: new Date().toISOString(),
    };

    if (status === "paid") {
      updatePayload.paid_at = paid_at || new Date().toISOString();
    } else if (paid_at !== undefined) {
      updatePayload.paid_at = paid_at;
    }

    if (notes !== undefined) {
      updatePayload.notes = notes;
    }

    const { data, error } = await supabase
      .from("partner_commissions")
      .update(updatePayload)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      console.error("Failed to update partner_commissions status:", error);
      return NextResponse.json(
        { error: "Failed to update commission", details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message: "Commission status updated successfully",
      commission: data,
    });
  } catch (err: any) {
    console.error("Server error updating commission:", err);
    return NextResponse.json(
      { error: "Internal server error", details: err?.message },
      { status: 500 }
    );
  }
}
