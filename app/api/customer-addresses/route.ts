import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const customerId = searchParams.get("customer_id");

    if (!customerId) {
      return NextResponse.json(
        { error: "customer_id is required" },
        { status: 400 },
      );
    }

    const supabase = createSupabaseAdmin();

    const { data, error } = await supabase
      .from("customer_addresses")
      .select("id, customer_id, address_detail, google_maps, created_at, updated_at")
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Failed to fetch customer addresses:", error);
      return NextResponse.json(
        { error: "Failed to fetch addresses" },
        { status: 500 },
      );
    }

    return NextResponse.json(data || []);
  } catch (err: any) {
    console.error("Customer addresses GET error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { customer_id, address_detail, google_maps } = body;

    if (!customer_id || !address_detail?.trim()) {
      return NextResponse.json(
        { error: "customer_id and address_detail are required" },
        { status: 400 },
      );
    }

    const supabase = createSupabaseAdmin();

    const { data, error } = await supabase
      .from("customer_addresses")
      .insert({
        customer_id,
        address_detail: address_detail.trim(),
        google_maps: typeof google_maps === "string" ? google_maps.trim() || null : null,
      })
      .select("id, customer_id, address_detail, google_maps, created_at, updated_at")
      .single();

    if (error) {
      console.error("Failed to create customer address:", error);
      return NextResponse.json(
        { error: "Failed to create address" },
        { status: 500 },
      );
    }

    return NextResponse.json(data, { status: 201 });
  } catch (err: any) {
    console.error("Customer addresses POST error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
