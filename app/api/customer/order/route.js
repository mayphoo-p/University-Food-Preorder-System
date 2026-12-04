
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { mysqlPool } from "@/utils/db";

// =====================================
// GET LOGGED-IN CUSTOMER ID
// =====================================

async function getCustomerId() {
  const cookieStore = await cookies();
  const customerId = cookieStore.get("customerId")?.value;

  if (!customerId || !/^\d+$/.test(String(customerId))) {
    return null;
  }

  return customerId;
}

// =====================================
// GET: LOAD CUSTOMER PROFILE AND ORDERS
// =====================================

export async function GET() {
  try {
    const customerId = await getCustomerId();

    if (!customerId) {
      return NextResponse.json(
        {
          success: false,
          message: "Please log in to view your orders.",
        },
        { status: 401 }
      );
    }

    // Load customer profile
    const [customers] = await mysqlPool.execute(
      `SELECT id, username, email
       FROM customers
       WHERE id = ?`,
      [customerId]
    );

    if (customers.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Customer account not found.",
        },
        { status: 404 }
      );
    }

    // Load ALL order statuses for notifications and order history
    const [orders] = await mysqlPool.execute(
      `SELECT
          o.id,
          o.order_number,
          o.total_amount,
          o.order_status,
          o.pickup_time,
          o.created_at,
          v.shop_name
       FROM orders o
       LEFT JOIN vendors v ON o.vendor_id = v.id
       WHERE o.customer_id = ?
       ORDER BY o.created_at DESC`,
      [customerId]
    );

    for (const order of orders) {
      const [items] = await mysqlPool.execute(
        `SELECT
            id,
            food_name,
            price,
            quantity,
            subtotal
         FROM order_items
         WHERE order_id = ?
         ORDER BY id ASC`,
        [order.id]
      );

      order.items = items;
    }

    return NextResponse.json({
      success: true,
      customer: customers[0],
      orders,
    });

  } catch (error) {
    console.error("GET CUSTOMER ORDERS ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to load customer information.",
      },
      { status: 500 }
    );
  }
}

// =====================================
// PATCH: UPDATE CUSTOMER PROFILE
// =====================================

export async function PATCH(request) {
  try {
    const customerId = await getCustomerId();

    if (!customerId) {
      return NextResponse.json(
        {
          success: false,
          message: "Please log in to update your profile.",
        },
        { status: 401 }
      );
    }

    const body = await request.json();

    const username = String(body.username || "").trim();
    const email = String(body.email || "").trim().toLowerCase();

    const currentPassword =
      typeof body.currentPassword === "string"
        ? body.currentPassword
        : "";

    const newPassword =
      typeof body.newPassword === "string"
        ? body.newPassword
        : "";

    // Validate username and email
    if (!username || !email) {
      return NextResponse.json(
        {
          success: false,
          message: "Username and email are required.",
        },
        { status: 400 }
      );
    }

    if (username.length > 100) {
      return NextResponse.json(
        {
          success: false,
          message: "Username must not exceed 100 characters.",
        },
        { status: 400 }
      );
    }

    if (
      email.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Please enter a valid email address.",
        },
        { status: 400 }
      );
    }

    // =====================================
    // LOAD CURRENT CUSTOMER
    // =====================================

    const [customers] = await mysqlPool.execute(
      `SELECT id, username, email, password
       FROM customers
       WHERE id = ?
       LIMIT 1`,
      [customerId]
    );

    if (customers.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Customer account not found.",
        },
        { status: 404 }
      );
    }

    const existingCustomer = customers[0];

    // =====================================
    // CHECK DUPLICATE EMAIL
    // =====================================

    const [existingEmails] = await mysqlPool.execute(
      `SELECT id
       FROM customers
       WHERE email = ?
         AND id <> ?
       LIMIT 1`,
      [email, customerId]
    );

    if (existingEmails.length > 0) {
      return NextResponse.json(
        {
          success: false,
          message: "This email address is already being used.",
        },
        { status: 409 }
      );
    }

    // =====================================
    // CHECK PASSWORD CHANGE
    // =====================================

    if (newPassword || currentPassword) {

      if (!currentPassword) {
        return NextResponse.json(
          {
            success: false,
            message: "Please enter your current password.",
          },
          { status: 400 }
        );
      }

      if (!newPassword) {
        return NextResponse.json(
          {
            success: false,
            message: "Please enter your new password.",
          },
          { status: 400 }
        );
      }

      if (currentPassword !== existingCustomer.password) {
        return NextResponse.json(
          {
            success: false,
            message: "Your current password is incorrect.",
          },
          { status: 400 }
        );
      }

      if (newPassword.length < 6) {
        return NextResponse.json(
          {
            success: false,
            message: "New password must be at least 6 characters.",
          },
          { status: 400 }
        );
      }

      if (newPassword.length > 255) {
        return NextResponse.json(
          {
            success: false,
            message: "New password is too long.",
          },
          { status: 400 }
        );
      }

      // Update username, email, and password
      await mysqlPool.execute(
        `UPDATE customers
         SET username = ?,
             email = ?,
             password = ?
         WHERE id = ?`,
        [
          username,
          email,
          newPassword,
          customerId,
        ]
      );

    } else {

      // Update username and email only
      await mysqlPool.execute(
        `UPDATE customers
         SET username = ?,
             email = ?
         WHERE id = ?`,
        [
          username,
          email,
          customerId,
        ]
      );
    }

    return NextResponse.json({
      success: true,
      message: "Profile updated successfully.",
      customer: {
        id: Number(customerId),
        username,
        email,
      },
    });

  } catch (error) {
    console.error("UPDATE CUSTOMER PROFILE ERROR:", error);

    // Handle duplicate email constraint
    if (error.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        {
          success: false,
          message: "This email address is already being used.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update your profile.",
      },
      { status: 500 }
    );
  }
}

// =====================================
// POST: CHECKOUT / PLACE ORDER
// =====================================

export async function POST() {
  let connection;

  try {
    const customerId = await getCustomerId();

    if (!customerId) {
      return NextResponse.json(
        {
          success: false,
          message: "Please log in before placing an order.",
        },
        { status: 401 }
      );
    }

    connection = await mysqlPool.getConnection();

    await connection.beginTransaction();

    // Load customer's basket and lock its rows
    const [basketItems] = await connection.execute(
      `SELECT
          cb.menu_id,
          cb.quantity,
          vm.vendor_id,
          vm.name AS food_name,
          vm.price,
          vm.available
       FROM customer_baskets cb
       JOIN vendor_menus vm ON cb.menu_id = vm.id
       WHERE cb.customer_id = ?
       ORDER BY vm.vendor_id, vm.id
       FOR UPDATE`,
      [customerId]
    );

    if (basketItems.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        {
          success: false,
          message: "Your basket is empty.",
        },
        { status: 400 }
      );
    }


// =====================================
// CHECK SHOP OPEN/CLOSED STATUS
// =====================================

const vendorIds = [
  ...new Set(
    basketItems.map((item) => Number(item.vendor_id))
  ),
];

const placeholders = vendorIds.map(() => "?").join(",");

// Lock vendor records during checkout.
await connection.execute(
  `SELECT id
   FROM vendors
   WHERE id IN (${placeholders})
   FOR UPDATE`,
  vendorIds
);

// Get shop opening status.
const [storeStatuses] = await connection.execute(
  `SELECT vendor_id, store_open
   FROM vendor_store_status
   WHERE vendor_id IN (${placeholders})
   FOR UPDATE`,
  vendorIds
);

const storeStatusMap = new Map(
  storeStatuses.map((store) => [
    Number(store.vendor_id),
    Number(store.store_open),
  ])
);

// A missing status record is treated as closed.
const closedVendorIds = vendorIds.filter(
  (id) => storeStatusMap.get(id) !== 1
);

if (closedVendorIds.length > 0) {
  const [closedVendors] = await connection.execute(
    `SELECT shop_name
     FROM vendors
     WHERE id IN (${closedVendorIds.map(() => "?").join(",")})`,
    closedVendorIds
  );

  await connection.rollback();

  const closedShopNames = closedVendors.map(
    (vendor) => vendor.shop_name
  );

  return NextResponse.json(
    {
      success: false,
      message:
        closedShopNames.length === 1
          ? `${closedShopNames[0]} is currently closed. You can't place order now. Please remove its items from your basket before checkout.`
          : `${closedShopNames.join(", ")} are currently closed. You can't place order now. Please remove their items from your basket before checkout.`,
    },
    { status: 400 }
  );
}


    // Check food availability
    const unavailableItems = basketItems.filter(
      (item) => Number(item.available) !== 1
    );

    if (unavailableItems.length > 0) {
      await connection.rollback();

      return NextResponse.json(
        {
          success: false,
          message: `${unavailableItems.map((item) => item.food_name).join(", ")} is currently unavailable.`,
        },
        { status: 400 }
      );
    }

    // Group basket items by vendor
    const vendorGroups = {};

    for (const item of basketItems) {
      const vendorId = item.vendor_id;

      if (!vendorGroups[vendorId]) {
        vendorGroups[vendorId] = [];
      }

      vendorGroups[vendorId].push(item);
    }

    const createdOrders = [];

    // Pickup time = exactly 30 minutes from checkout (Thailand time)
const pickupTime = new Date(Date.now() + 30 * 60 * 1000);

const pickupTimeSQL = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
})
  .format(pickupTime)
  .replace(",", "");

    // Create one order for each vendor
    for (const vendorId of Object.keys(vendorGroups)) {
      const items = vendorGroups[vendorId];

      let totalAmount = 0;

      for (const item of items) {
        const price = Number(item.price);
        const quantity = Number(item.quantity);

        totalAmount += price * quantity;
      }

      // Generate unique order number
      const orderNumber =
        `ORD-${Date.now()}-${vendorId}-${Math.floor(Math.random() * 10000)}`;

      // Create order
      const [orderResult] = await connection.execute(
        `INSERT INTO orders
          (
            customer_id,
            vendor_id,
            order_number,
            total_amount,
            order_status,
            pickup_time
          )
         VALUES (?, ?, ?, ?, 'Pending', ?)`,
        [
          Number(customerId),
          Number(vendorId),
          orderNumber,
          totalAmount.toFixed(2),
          pickupTimeSQL,
        ]
      );

      const orderId = orderResult.insertId;

      // Insert order items
      for (const item of items) {
        const price = Number(item.price);
        const quantity = Number(item.quantity);
        const subtotal = price * quantity;

        await connection.execute(
          `INSERT INTO order_items
            (
              order_id,
              vendor_id,
              menu_id,
              food_name,
              price,
              quantity,
              subtotal
            )
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            orderId,
            Number(vendorId),
            item.menu_id,
            item.food_name,
            price.toFixed(2),
            quantity,
            subtotal.toFixed(2),
          ]
        );
      }

      createdOrders.push({
        id: orderId,
        order_number: orderNumber,
        vendor_id: Number(vendorId),
        total_amount: totalAmount.toFixed(2),
        pickup_time: pickupTimeSQL,
      });
    }

    // Clear basket only after all orders are created
    await connection.execute(
      `DELETE FROM customer_baskets
       WHERE customer_id = ?`,
      [customerId]
    );

    await connection.commit();

    return NextResponse.json({
      success: true,
      message: "Your order has been placed successfully!",
      orders: createdOrders,
    });

  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("PLACE ORDER ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to place your order. Please try again.",
      },
      { status: 500 }
    );

  } finally {
    if (connection) {
      connection.release();
    }
  }
}
