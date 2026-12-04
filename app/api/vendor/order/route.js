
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
// GET CURRENT DATE IN BANGKOK TIME
// =====================================

function getBangkokDate() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = {};

  parts.forEach((part) => {
    if (part.type !== "literal") {
      values[part.type] = part.value;
    }
  });

  return `${values.year}-${values.month}-${values.day}`;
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
// GET: LOAD TODAY'S ACTIVE ORDERS
// AND COMPLETED COUNT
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
    // GET TODAY'S DATE
    // =====================================

    const today = getBangkokDate();

    // =====================================
    // GET TODAY'S PENDING AND CONFIRMED
    // ORDERS ONLY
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
         AND DATE(o.pickup_time) = ?
         AND o.order_status IN ('Pending', 'Confirmed')
       ORDER BY
         CASE
           WHEN o.order_status = 'Pending' THEN 0
           ELSE 1
         END,
         o.created_at DESC`,
      [vendorId, today]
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
    // FORMAT ORDERS WITH THEIR ITEMS
    // =====================================

    const formattedOrders = orders.map((order) => ({
      ...order,
      items: items.filter(
        (item) => Number(item.order_id) === Number(order.id)
      ),
    }));

    // =====================================
    // COUNT TODAY'S COMPLETED ORDERS ONLY
    // =====================================

    const [completedResult] = await mysqlPool.execute(
      `SELECT COUNT(*) AS completedCount
       FROM orders
       WHERE vendor_id = ?
         AND DATE(pickup_time) = ?
         AND order_status = 'Completed'`,
      [vendorId, today]
    );

    const completedCount = Number(
      completedResult[0]?.completedCount || 0
    );

    // =====================================
    // RETURN RESPONSE
    // =====================================

    return NextResponse.json({
      success: true,
      today,
      orders: formattedOrders,
      completedCount,
    });

  } catch (error) {
    console.error("Vendor Orders GET Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load orders.",
      },
      { status: 500 }
    );
  }
}

// =====================================
// PATCH: ACCEPT, REJECT OR COMPLETE ORDER
// =====================================

export async function PATCH(request) {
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

    const body = await request.json();

    const orderId = body.orderId ?? body.id;

    const requestedAction =
      body.action ??
      body.status ??
      body.order_status ??
      body.orderStatus;

    // =====================================
    // VALIDATE ORDER ID
    // =====================================

    if (
      orderId === undefined ||
      orderId === null ||
      !/^\d+$/.test(String(orderId)) ||
      Number(orderId) <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid order ID.",
        },
        { status: 400 }
      );
    }

    const normalizedAction = String(requestedAction || "")
      .trim()
      .toLowerCase();

    let newStatus;
    let requiredCurrentStatus;
    let successMessage;

    // =====================================
    // ACCEPT ORDER
    // Pending -> Confirmed
    // =====================================

    if (
      ["accept", "accepted", "confirm", "confirmed"].includes(
        normalizedAction
      )
    ) {
      newStatus = "Confirmed";
      requiredCurrentStatus = "Pending";
      successMessage = "Order accepted successfully.";
    }

    // =====================================
    // REJECT ORDER
    // Pending -> Cancelled
    // =====================================

    else if (
      [
        "reject",
        "rejected",
        "cancel",
        "cancelled",
        "canceled",
      ].includes(normalizedAction)
    ) {
      newStatus = "Cancelled";
      requiredCurrentStatus = "Pending";
      successMessage = "Order rejected successfully.";
    }

    // =====================================
    // COMPLETE PICKUP
    // Confirmed -> Completed
    // =====================================

    else if (
      [
        "complete",
        "completed",
        "pickup",
        "picked up",
      ].includes(normalizedAction)
    ) {
      newStatus = "Completed";
      requiredCurrentStatus = "Confirmed";
      successMessage = "Order pickup completed successfully.";
    }

    else {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid order action or status.",
          received: requestedAction ?? null,
        },
        { status: 400 }
      );
    }

    // =====================================
    // UPDATE ORDER STATUS
    // =====================================

    const [result] = await mysqlPool.execute(
      `UPDATE orders
       SET order_status = ?
       WHERE id = ?
         AND vendor_id = ?
         AND order_status = ?`,
      [
        newStatus,
        Number(orderId),
        vendorId,
        requiredCurrentStatus,
      ]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Order not found or its status has already changed.",
        },
        { status: 404 }
      );
    }

    // =====================================
    // RETURN SUCCESS
    // =====================================

    return NextResponse.json({
      success: true,
      message: successMessage,
      orderId: Number(orderId),
      orderStatus: newStatus,
      displayStatus: newStatus,
    });

  } catch (error) {
    console.error("Vendor Orders PATCH Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update order.",
      },
      { status: 500 }
    );
  }
}
