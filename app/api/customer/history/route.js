
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { mysqlPool } from "@/utils/db";

// Get logged-in customer ID
async function getCustomerId() {
  const cookieStore = await cookies();
  return cookieStore.get("customerId")?.value;
}

// GET: CUSTOMER COMPLETED ORDER HISTORY
export async function GET() {
  try {
    const customerId = await getCustomerId();

    if (!customerId) {
      return NextResponse.json(
        {
          success: false,
          message: "Please log in to view your order history.",
        },
        { status: 401 }
      );
    }

    // Get completed orders belonging to this customer
    const [orders] = await mysqlPool.execute(
      `SELECT
          o.id,
          o.order_number,
          o.vendor_id,
          o.total_amount,
          o.order_status,
          o.pickup_time,
          o.created_at,
          v.shop_name
       FROM orders o
       INNER JOIN vendors v
          ON o.vendor_id = v.id
       WHERE o.customer_id = ?
         AND o.order_status = 'Completed'
       ORDER BY o.created_at DESC`,
      [customerId]
    );

    // Get items for each completed order
    const history = await Promise.all(
      orders.map(async (order) => {
        const [items] = await mysqlPool.execute(
          `SELECT
              oi.id,
              oi.menu_id,
              oi.food_name,
              oi.price,
              oi.quantity,
              oi.subtotal
           FROM order_items oi
           WHERE oi.order_id = ?
           ORDER BY oi.id ASC`,
          [order.id]
        );

        return {
          ...order,
          items,
        };
      })
    );

    return NextResponse.json({
      success: true,
      total: history.length,
      orders: history,
    });
  } catch (error) {
    console.error("GET CUSTOMER HISTORY ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load order history.",
      },
      { status: 500 }
    );
  }
}
