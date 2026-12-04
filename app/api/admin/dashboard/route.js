
import { NextResponse } from "next/server";
import { mysqlPool } from "@/utils/db";

// =====================================
// REPORT DATE FILTER HELPERS
// =====================================

function isValidDate(value) {
  if (!value) return false;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function getDateFilter(searchParams) {
  const startDate = searchParams.get("startDate")?.trim() || null;
  const endDate = searchParams.get("endDate")?.trim() || null;

  if (startDate && !isValidDate(startDate)) {
    return {
      error: `Invalid start date: ${startDate}`,
    };
  }

  if (endDate && !isValidDate(endDate)) {
    return {
      error: `Invalid end date: ${endDate}`,
    };
  }

  if (startDate && endDate && startDate > endDate) {
    return {
      error: "Start date cannot be after end date.",
    };
  }

  const conditions = [];
  const values = [];

  if (startDate) {
    conditions.push("created_at >= ?");
    values.push(`${startDate} 00:00:00`);
  }

  if (endDate) {
    conditions.push("created_at < DATE_ADD(?, INTERVAL 1 DAY)");
    values.push(endDate);
  }

  return {
    startDate,
    endDate,
    conditions,
    values,
    where: conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "",
  };
}

// =====================================
// GET: DASHBOARD DATA AND ANALYTICS
// =====================================

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    // =====================================
    // REPORTS & ANALYTICS
    // =====================================

    if (searchParams.get("report") === "analytics") {
      const dateFilter = getDateFilter(searchParams);

      if (dateFilter.error) {
        return NextResponse.json(
          {
            success: false,
            message: dateFilter.error,
          },
          { status: 400 }
        );
      }

      const groupBy = searchParams.get("groupBy") || "month";

      const allowedGroups = {
        day: "DATE_FORMAT(created_at, '%Y-%m-%d')",
        month: "DATE_FORMAT(created_at, '%Y-%m')",
        year: "DATE_FORMAT(created_at, '%Y')",
      };

      if (!allowedGroups[groupBy]) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid report grouping.",
          },
          { status: 400 }
        );
      }

      const where = dateFilter.where;
      const dateValues = dateFilter.values;

      // =====================================
      // ORDER SUMMARY
      // =====================================

      const [summaryRows] = await mysqlPool.execute(
        `
        SELECT
          COUNT(*) AS total_orders,

          COALESCE(SUM(order_status = 'Pending'), 0)
            AS pending_orders,

          COALESCE(SUM(order_status = 'Confirmed'), 0)
            AS confirmed_orders,

          COALESCE(SUM(order_status = 'Completed'), 0)
            AS completed_orders,

          COALESCE(SUM(order_status = 'Cancelled'), 0)
            AS cancelled_orders,

          COALESCE(
            SUM(
              CASE
                WHEN order_status = 'Completed'
                THEN total_amount
                ELSE 0
              END
            ),
            0
          ) AS cash_collected

        FROM orders
        ${where}
        `,
        dateValues
      );

      // =====================================
      // UNIQUE CUSTOMERS WHO PLACED ORDERS
      // =====================================

      const [[customerCount]] = await mysqlPool.execute(
        `
        SELECT
          COUNT(DISTINCT customer_id) AS total_customers
        FROM orders
        ${where}
        `,
        dateValues
      );

      // =====================================
      // TOTAL VENDORS
      // =====================================

      const [[vendorCount]] = await mysqlPool.execute(
        `
        SELECT COUNT(*) AS total_vendors
        FROM vendors
        `
      );

      // =====================================
      // OPEN AND CLOSED SHOPS
      // =====================================

      const [[storeCounts]] = await mysqlPool.execute(
        `
        SELECT
          COALESCE(
            SUM(
              CASE
                WHEN COALESCE(vss.store_open, 0) = 1
                THEN 1
                ELSE 0
              END
            ),
            0
          ) AS open_shops,

          COALESCE(
            SUM(
              CASE
                WHEN COALESCE(vss.store_open, 0) = 0
                THEN 1
                ELSE 0
              END
            ),
            0
          ) AS closed_shops

        FROM vendors v

        LEFT JOIN vendor_store_status vss
          ON v.id = vss.vendor_id
        `
      );

      // =====================================
      // SALES TREND
      // COMPLETED ORDERS ONLY
      // =====================================

      const [salesTrend] = await mysqlPool.execute(
        `
        SELECT
          ${allowedGroups[groupBy]} AS period,

          COUNT(*) AS completed_orders,

          COALESCE(SUM(total_amount), 0)
            AS cash_collected

        FROM orders

        ${where ? `${where} AND` : "WHERE"}
          order_status = 'Completed'

        GROUP BY period
        ORDER BY period ASC
        `,
        dateValues
      );

      // =====================================
      // ORDER STATUS DISTRIBUTION
      // =====================================

      const [statusRows] = await mysqlPool.execute(
        `
        SELECT
          order_status,
          COUNT(*) AS total

        FROM orders

        ${where}

        GROUP BY order_status
        `,
        dateValues
      );

      // =====================================
      // VENDOR PERFORMANCE
      // =====================================

      const vendorDateConditions = [];
      const vendorDateValues = [];

      if (dateFilter.startDate) {
        vendorDateConditions.push("o.created_at >= ?");
        vendorDateValues.push(`${dateFilter.startDate} 00:00:00`);
      }

      if (dateFilter.endDate) {
        vendorDateConditions.push(
          "o.created_at < DATE_ADD(?, INTERVAL 1 DAY)"
        );
        vendorDateValues.push(dateFilter.endDate);
      }

      const vendorDateClause = vendorDateConditions.length
        ? `AND ${vendorDateConditions.join(" AND ")}`
        : "";

      const [vendorPerformance] = await mysqlPool.execute(
        `
        SELECT
          v.id AS vendor_id,
          v.shop_name,
          v.building,
          v.status AS account_status,

          COUNT(DISTINCT o.customer_id) AS total_customers,

          COUNT(
            CASE
              WHEN o.order_status = 'Completed'
              THEN o.id
            END
          ) AS completed_orders,

          COALESCE(
            SUM(
              CASE
                WHEN o.order_status = 'Completed'
                THEN o.total_amount
                ELSE 0
              END
            ),
            0
          ) AS cash_collected

        FROM vendors v

        LEFT JOIN orders o
          ON v.id = o.vendor_id
          ${vendorDateClause}

        GROUP BY
          v.id,
          v.shop_name,
          v.building,
          v.status

        ORDER BY
          cash_collected DESC,
          completed_orders DESC,
          v.shop_name ASC
        `,
        vendorDateValues
      );

      // =====================================
      // TOP-SELLING FOOD ITEMS
      // COMPLETED ORDERS ONLY
      // =====================================

      const topItemConditions = [
        "o.order_status = 'Completed'",
      ];

      const topItemValues = [];

      if (dateFilter.startDate) {
        topItemConditions.push("o.created_at >= ?");
        topItemValues.push(`${dateFilter.startDate} 00:00:00`);
      }

      if (dateFilter.endDate) {
        topItemConditions.push(
          "o.created_at < DATE_ADD(?, INTERVAL 1 DAY)"
        );
        topItemValues.push(dateFilter.endDate);
      }

      const [topItems] = await mysqlPool.execute(
        `
        SELECT
          oi.food_name,

          SUM(oi.quantity) AS quantity_sold,

          COALESCE(SUM(oi.subtotal), 0)
            AS sales_amount

        FROM order_items oi

        INNER JOIN orders o
          ON oi.order_id = o.id

        WHERE ${topItemConditions.join(" AND ")}

        GROUP BY oi.food_name

        ORDER BY
          quantity_sold DESC,
          sales_amount DESC

        LIMIT 10
        `,
        topItemValues
      );

      // =====================================
      // RETURN ANALYTICS DATA
      // =====================================

      return NextResponse.json({
        success: true,

        summary: {
          ...summaryRows[0],

          total_customers:
            customerCount.total_customers || 0,

          total_vendors:
            vendorCount.total_vendors || 0,

          open_shops:
            storeCounts.open_shops || 0,

          closed_shops:
            storeCounts.closed_shops || 0,
        },

        statusRows,
        salesTrend,
        vendorPerformance,
        topItems,

        filters: {
          startDate: dateFilter.startDate,
          endDate: dateFilter.endDate,
          groupBy,
        },
      });
    }

    // =====================================
    // EXISTING DASHBOARD DATA
    // =====================================

    const [vendors] = await mysqlPool.execute(
      `
      SELECT
        v.id,
        v.shop_name,
        v.email,
        v.building,
        v.status,
        COALESCE(vss.store_open, 0) AS store_open

      FROM vendors v

      LEFT JOIN vendor_store_status vss
        ON v.id = vss.vendor_id

      ORDER BY v.id DESC
      `
    );

    const [customers] = await mysqlPool.execute(
      `
      SELECT
        id,
        username,
        email,
        status,
        created_at

      FROM customers

      ORDER BY id DESC
      `
    );

    return NextResponse.json({
      success: true,
      vendors,
      customers,
    });

    } catch (error) {
    console.error("Dashboard GET error:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to load dashboard data.",
      },
      { status: 500 }
    );
  }
}


// =====================================
// POST: CREATE VENDOR ACCOUNT
// =====================================

export async function POST(request) {
  try {
    const body = await request.json();

    const name = (body.shop_name ?? body.name ?? "").trim();
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password;
    const building = (body.building ?? "").trim();

    if (!name || !email || !password || !building) {
      return NextResponse.json(
        {
          success: false,
          message: "All vendor fields are required.",
        },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@rsu\.ac\.th$/i.test(email)) {
      return NextResponse.json(
        {
          success: false,
          message: "Only @rsu.ac.th emails are allowed.",
        },
        { status: 400 }
      );
    }

    if (typeof password !== "string" || password.length < 8) {
      return NextResponse.json(
        {
          success: false,
          message: "Password must be at least 8 characters.",
        },
        { status: 400 }
      );
    }

    const [existing] = await mysqlPool.execute(
      "SELECT id FROM vendors WHERE email = ? LIMIT 1",
      [email]
    );

    if (existing.length > 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Vendor email already exists.",
        },
        { status: 409 }
      );
    }

    const [result] = await mysqlPool.execute(
      `
      INSERT INTO vendors
        (shop_name, email, password, building, status)
      VALUES (?, ?, ?, ?, 'Active')
      `,
      [name, email, password, building]
    );

    return NextResponse.json(
      {
        success: true,
        message: "Vendor account created successfully.",
        vendorId: result.insertId,
      },
      { status: 201 }
    );

  } catch (error) {
    console.error("Create vendor error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create vendor account.",
      },
      { status: 500 }
    );
  }
}

// =====================================
// PATCH: APPROVE OR REJECT CUSTOMER
// =====================================

export async function PATCH(request) {
  try {
    const { id, status } = await request.json();

    if (!id || !["Accepted", "Rejected"].includes(status)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid customer ID or status.",
        },
        { status: 400 }
      );
    }

    const [result] = await mysqlPool.execute(
      `
      UPDATE customers
      SET status = ?
      WHERE id = ? AND status = 'Pending'
      `,
      [status, id]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Customer not found or already processed.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Customer ${status.toLowerCase()} successfully.`,
    });

  } catch (error) {
    console.error("Customer approval error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update customer status.",
      },
      { status: 500 }
    );
  }
}

// =====================================
// DELETE: DELETE VENDOR ACCOUNT
// =====================================

export async function DELETE(request) {
  try {
    const { id } = await request.json();

    if (!id || !Number.isInteger(Number(id))) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid vendor ID.",
        },
        { status: 400 }
      );
    }

    const [existing] = await mysqlPool.execute(
      `
      SELECT id, shop_name
      FROM vendors
      WHERE id = ?
      LIMIT 1
      `,
      [id]
    );

    if (existing.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Vendor account not found.",
        },
        { status: 404 }
      );
    }

    const [result] = await mysqlPool.execute(
      "DELETE FROM vendors WHERE id = ?",
      [id]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Failed to delete vendor account.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `${existing[0].shop_name} vendor account deleted successfully.`,
    });

  } catch (error) {
    console.error("Delete vendor API error:", error);

    if (
      error.code === "ER_ROW_IS_REFERENCED_2" ||
      error.code === "ER_ROW_IS_REFERENCED"
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Cannot delete this vendor because related menu or order records exist. Please check your database relationships.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to delete vendor account.",
      },
      { status: 500 }
    );
  }
}
