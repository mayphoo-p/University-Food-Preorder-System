
import { NextResponse } from "next/server";
import { mysqlPool } from "@/utils/db";

// =====================================
// GET ALL ACTIVE RESTAURANTS
// =====================================

export async function GET() {
  try {
    const [restaurants] = await mysqlPool.query(
      `SELECT
          v.id,
          v.shop_name,
          v.building,
          v.status,
          COALESCE(vs.store_open, 0) AS store_open,
          COALESCE(mc.available_foods, 0) AS available_foods

       FROM vendors v

       LEFT JOIN vendor_store_status vs
          ON v.id = vs.vendor_id

       LEFT JOIN (
          SELECT
            vendor_id,
            COUNT(*) AS available_foods
          FROM vendor_menus
          WHERE available = TRUE
          GROUP BY vendor_id
       ) mc
          ON v.id = mc.vendor_id

       WHERE v.status = 'Active'

       ORDER BY v.id DESC`
    );

    return NextResponse.json({
      success: true,
      restaurants,
    });

  } catch (error) {
    console.error("Restaurant API Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load restaurants.",
      },
      { status: 500 }
    );
  }
}
