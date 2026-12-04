
import { NextResponse } from "next/server";
import { mysqlPool } from "@/utils/db";

// =====================================
// GET: DISPLAY ALL AVAILABLE FOOD
// FOR CUSTOMERS
// =====================================

export async function GET() {
  try {
    const [menus] = await mysqlPool.query(
      `SELECT
          vm.id,
          vm.vendor_id,
          v.shop_name AS vendor_name,
          v.building,
          vm.category,
          vm.name,
          vm.price,
          vm.image,
          vm.available
       FROM vendor_menus vm
       INNER JOIN vendors v
          ON vm.vendor_id = v.id
       WHERE
          v.status = 'Active'
          AND vm.available = TRUE
       ORDER BY vm.created_at DESC`
    );

    return NextResponse.json({
      success: true,
      menus,
    });

  } catch (error) {
    console.error("Customer Menu API Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load food menus.",
      },
      { status: 500 }
    );
  }
}
