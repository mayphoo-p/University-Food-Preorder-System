
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { mysqlPool } from "@/utils/db";

// =====================================
// GET LOGGED-IN VENDOR ID
// =====================================

async function getVendorId() {
  const cookieStore = await cookies();
  return cookieStore.get("vendorId")?.value;
}

// =====================================
// VERIFY VENDOR
// =====================================

async function verifyVendor(vendorId) {
  if (!vendorId || !/^\d+$/.test(String(vendorId))) {
    return null;
  }

  const [vendors] = await mysqlPool.execute(
    `SELECT id, shop_name, status
     FROM vendors
     WHERE id = ?`,
    [vendorId]
  );

  return vendors.length > 0 ? vendors[0] : null;
}

// =====================================
// GET: LOAD COMPLETED ORDERS
// =====================================

export async function GET() {
  try {
    const vendorId = await getVendorId();
    const vendor = await verifyVendor(vendorId);

    if (!vendor) {
      return NextResponse.json(
        {
          success: false,
          message: "Please login first.",
        },
        { status: 401 }
      );
    }

    if (vendor.status !== "Active") {
      return NextResponse.json(
        {
          success: false,
          message: "Your vendor account is not active.",
        },
        { status: 403 }
      );
    }

    // =====================================
    // GET COMPLETED ORDERS
    // =====================================

    const [orders] = await mysqlPool.execute(
      `SELECT
          o.id,
          o.order_number,
          o.customer_id,
          c.username AS customer_name,
          o.total_amount,
          o.order_status,
          o.pickup_time,
          o.notes,
          o.created_at
       FROM orders o
       JOIN customers c ON o.customer_id = c.id
       WHERE o.vendor_id = ?
         AND o.order_status = 'Completed'
       ORDER BY o.created_at DESC`,
      [vendorId]
    );

    // =====================================
    // GET ORDER ITEMS
    // =====================================

    const orderIds = orders.map((order) => order.id);

    let items = [];

    if (orderIds.length > 0) {
      const placeholders = orderIds.map(() => "?").join(",");

      const [orderItems] = await mysqlPool.execute(
        `SELECT
            id,
            order_id,
            menu_id,
            food_name,
            price,
            quantity,
            subtotal
         FROM order_items
         WHERE vendor_id = ?
           AND order_id IN (${placeholders})
         ORDER BY id ASC`,
        [vendorId, ...orderIds]
      );

      items = orderItems;
    }

    // =====================================
    // FORMAT ORDERS
    // =====================================

    const formattedOrders = orders.map((order) => ({
      ...order,
      display_status: "Completed",
      items: items.filter(
        (item) => Number(item.order_id) === Number(order.id)
      ),
    }));

    // =====================================
    // HISTORY SUMMARY
    // =====================================

    const totalOrders = formattedOrders.length;

    const totalSales = formattedOrders.reduce(
      (total, order) =>
        total + Number(order.total_amount || 0),
      0
    );

    // =====================================
    // RETURN RESPONSE
    // =====================================

    return NextResponse.json({
      success: true,
      orders: formattedOrders,
      totalOrders,
      totalSales,
    });

  } catch (error) {
    console.error("Vendor History GET Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load order history.",
      },
      { status: 500 }
    );
  }
}
