import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { mysqlPool } from "@/utils/db";

// Get logged-in customer
async function getCustomerId() {
  const cookieStore = await cookies();
  const id = cookieStore.get("customerId")?.value;

  if (!id || !/^\d+$/.test(id)) return null;

  return Number(id);
}

// GET: Load basket
export async function GET() {
  try {
    const customerId = await getCustomerId();

    if (!customerId) {
      return NextResponse.json(
        { message: "Please log in first." },
        { status: 401 }
      );
    }

    const [items] = await mysqlPool.execute(
      `SELECT
          cb.id AS basket_id,
          cb.menu_id,
          cb.quantity,
          vm.vendor_id,
          vm.name AS food_name,
          vm.category,
          vm.price,
          vm.image,
          vm.available,
          v.shop_name
       FROM customer_baskets cb
       JOIN vendor_menus vm ON cb.menu_id = vm.id
       JOIN vendors v ON vm.vendor_id = v.id
       WHERE cb.customer_id = ?
       ORDER BY v.shop_name, vm.name`,
      [customerId]
    );

    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET basket error:", error);

    return NextResponse.json(
      { message: "Unable to load basket." },
      { status: 500 }
    );
  }
}

// POST: Add food to basket
export async function POST(request) {
  try {
    const customerId = await getCustomerId();

    if (!customerId) {
      return NextResponse.json(
        { message: "Please log in first." },
        { status: 401 }
      );
    }

    const { menuId, quantity = 1 } = await request.json();

    const id = Number(menuId);
    const qty = Number(quantity);

    if (
      !Number.isInteger(id) ||
      id <= 0 ||
      !Number.isInteger(qty) ||
      qty <= 0
    ) {
      return NextResponse.json(
        { message: "Invalid food or quantity." },
        { status: 400 }
      );
    }

    const [menus] = await mysqlPool.execute(
      `SELECT id, available
       FROM vendor_menus
       WHERE id = ?
       LIMIT 1`,
      [id]
    );

    if (menus.length === 0) {
      return NextResponse.json(
        { message: "Food item not found." },
        { status: 404 }
      );
    }

    if (Number(menus[0].available) !== 1) {
      return NextResponse.json(
        { message: "This food is currently unavailable." },
        { status: 400 }
      );
    }

    await mysqlPool.execute(
      `INSERT INTO customer_baskets
        (customer_id, menu_id, quantity)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
        quantity = quantity + VALUES(quantity)`,
      [customerId, id, qty]
    );

    return NextResponse.json({
      success: true,
      message: "Food added to basket."
    });
  } catch (error) {
    console.error("POST basket error:", error);

    return NextResponse.json(
      { message: "Unable to add food to basket." },
      { status: 500 }
    );
  }
}

// PATCH: Update quantity
export async function PATCH(request) {
  try {
    const customerId = await getCustomerId();

    if (!customerId) {
      return NextResponse.json(
        { message: "Please log in first." },
        { status: 401 }
      );
    }

    const { menuId, quantity } = await request.json();

    const id = Number(menuId);
    const qty = Number(quantity);

    if (
      !Number.isInteger(id) ||
      id <= 0 ||
      !Number.isInteger(qty) ||
      qty < 1 ||
      qty > 99
    ) {
      return NextResponse.json(
        { message: "Invalid quantity." },
        { status: 400 }
      );
    }

    const [result] = await mysqlPool.execute(
      `UPDATE customer_baskets
       SET quantity = ?
       WHERE customer_id = ? AND menu_id = ?`,
      [qty, customerId, id]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Basket item not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Basket updated."
    });
  } catch (error) {
    console.error("PATCH basket error:", error);

    return NextResponse.json(
      { message: "Unable to update basket." },
      { status: 500 }
    );
  }
}

// DELETE: Remove food from basket
export async function DELETE(request) {
  try {
    const customerId = await getCustomerId();

    if (!customerId) {
      return NextResponse.json(
        { message: "Please log in first." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const menuId = Number(searchParams.get("menuId"));

    if (!Number.isInteger(menuId) || menuId <= 0) {
      return NextResponse.json(
        { message: "Invalid food item." },
        { status: 400 }
      );
    }

    await mysqlPool.execute(
      `DELETE FROM customer_baskets
       WHERE customer_id = ? AND menu_id = ?`,
      [customerId, menuId]
    );

    return NextResponse.json({
      success: true,
      message: "Food removed from basket."
    });
  } catch (error) {
    console.error("DELETE basket error:", error);

    return NextResponse.json(
      { message: "Unable to remove food." },
      { status: 500 }
    );
  }
}