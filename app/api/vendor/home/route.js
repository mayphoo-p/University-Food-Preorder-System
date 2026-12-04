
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

  const [vendors] = await mysqlPool.query(
    `SELECT id, shop_name, email, building, status
     FROM vendors
     WHERE id = ?`,
    [vendorId]
  );

  return vendors.length > 0 ? vendors[0] : null;
}

// =====================================
// VALIDATE MENU ID
// =====================================

function validMenuId(id) {
  return (
    id !== undefined &&
    id !== null &&
    /^\d+$/.test(String(id)) &&
    Number(id) > 0
  );
}

// =====================================
// VALIDATE IMAGE URL
// =====================================

function validImageUrl(image) {
  if (typeof image !== "string" || !image.trim()) {
    return false;
  }

  try {
    const url = new URL(image.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

// =====================================
// GET: VENDOR PROFILE AND MENUS
// =====================================

export async function GET() {
  try {
    const vendorId = await getVendorId();
    const vendor = await verifyVendor(vendorId);

    if (!vendor) {
      return NextResponse.json(
        { message: "Please login first." },
        { status: 401 }
      );
    }

    if (vendor.status !== "Active") {
      return NextResponse.json(
        { message: "Your vendor account is not active." },
        { status: 403 }
      );
    }

    const [menus] = await mysqlPool.query(
      `SELECT id, category, name, price, image, available
       FROM vendor_menus
       WHERE vendor_id = ?
       ORDER BY created_at DESC`,
      [vendorId]
    );

    const [storeStatus] = await mysqlPool.query(
      `SELECT store_open
       FROM vendor_store_status
       WHERE vendor_id = ?`,
      [vendorId]
    );

    const storeOpen =
      storeStatus.length > 0
        ? Boolean(storeStatus[0].store_open)
        : false;

    return NextResponse.json({
      vendor,
      menus,
      storeOpen,
    });

  } catch (error) {
    console.error("Vendor GET Error:", error);

    return NextResponse.json(
      { message: "Failed to load vendor dashboard." },
      { status: 500 }
    );
  }
}

// =====================================
// POST: ADD NEW MENU
// =====================================

export async function POST(request) {
  try {
    const vendorId = await getVendorId();
    const vendor = await verifyVendor(vendorId);

    if (!vendor) {
      return NextResponse.json(
        { message: "Please login first." },
        { status: 401 }
      );
    }

    if (vendor.status !== "Active") {
      return NextResponse.json(
        { message: "Your vendor account is not active." },
        { status: 403 }
      );
    }

    const { category, name, price, image } =
      await request.json();

    if (
      typeof category !== "string" ||
      !category.trim() ||
      typeof name !== "string" ||
      !name.trim() ||
      price === undefined ||
      price === null ||
      price === ""
    ) {
      return NextResponse.json(
        { message: "Please fill in all required fields." },
        { status: 400 }
      );
    }

    if (
      !Number.isFinite(Number(price)) ||
      Number(price) <= 0
    ) {
      return NextResponse.json(
        { message: "Please enter a valid price." },
        { status: 400 }
      );
    }

    if (!validImageUrl(image)) {
      return NextResponse.json(
        { message: "Please provide a valid food image URL." },
        { status: 400 }
      );
    }

    const [result] = await mysqlPool.query(
      `INSERT INTO vendor_menus
       (vendor_id, category, name, price, image, available)
       VALUES (?, ?, ?, ?, ?, TRUE)`,
      [
        vendorId,
        category.trim(),
        name.trim(),
        Number(price),
        image.trim(),
      ]
    );

    return NextResponse.json(
      {
        message: "Menu added successfully.",
        id: result.insertId,
      },
      { status: 201 }
    );

  } catch (error) {
    console.error("Vendor POST Error:", error);

    return NextResponse.json(
      { message: "Failed to add menu." },
      { status: 500 }
    );
  }
}

// =====================================
// PATCH: UPDATE MENU / AVAILABILITY / STORE
// =====================================

export async function PATCH(request) {
  try {
    const vendorId = await getVendorId();
    const vendor = await verifyVendor(vendorId);

    if (!vendor) {
      return NextResponse.json(
        { message: "Please login first." },
        { status: 401 }
      );
    }

    if (vendor.status !== "Active") {
      return NextResponse.json(
        { message: "Your vendor account is not active." },
        { status: 403 }
      );
    }

    const body = await request.json();

    // =====================================
    // UPDATE STORE OPEN/CLOSED STATUS
    // =====================================

    if (body.type === "store") {
      if (typeof body.storeOpen !== "boolean") {
        return NextResponse.json(
          { message: "Invalid store status." },
          { status: 400 }
        );
      }

      await mysqlPool.query(
        `INSERT INTO vendor_store_status
         (vendor_id, store_open)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE
         store_open = VALUES(store_open)`,
        [vendorId, body.storeOpen]
      );

      return NextResponse.json({
        message: "Store status updated successfully.",
        storeOpen: body.storeOpen,
      });
    }

    // =====================================
    // UPDATE MENU DETAILS
    // =====================================

    if (body.type === "menu-update") {
      const { id, name, category, price, image } = body;

      if (!validMenuId(id)) {
        return NextResponse.json(
          { message: "Invalid menu ID." },
          { status: 400 }
        );
      }

      if (
        typeof name !== "string" ||
        !name.trim() ||
        typeof category !== "string" ||
        !category.trim() ||
        price === undefined ||
        price === null ||
        price === ""
      ) {
        return NextResponse.json(
          { message: "Please fill in all required fields." },
          { status: 400 }
        );
      }

      if (
        !Number.isFinite(Number(price)) ||
        Number(price) <= 0
      ) {
        return NextResponse.json(
          { message: "Please enter a valid price." },
          { status: 400 }
        );
      }

      if (!validImageUrl(image)) {
        return NextResponse.json(
          { message: "Please provide a valid food image URL." },
          { status: 400 }
        );
      }

      // Confirm that this menu belongs to this vendor.
      const [existingMenu] = await mysqlPool.query(
        `SELECT id
         FROM vendor_menus
         WHERE id = ? AND vendor_id = ?`,
        [id, vendorId]
      );

      if (existingMenu.length === 0) {
        return NextResponse.json(
          { message: "Menu not found." },
          { status: 404 }
        );
      }

      await mysqlPool.query(
        `UPDATE vendor_menus
         SET name = ?,
             category = ?,
             price = ?,
             image = ?
         WHERE id = ? AND vendor_id = ?`,
        [
          name.trim(),
          category.trim(),
          Number(price),
          image.trim(),
          id,
          vendorId,
        ]
      );

      return NextResponse.json({
        message: "Menu updated successfully.",
      });
    }

    // =====================================
    // UPDATE MENU AVAILABILITY
    // =====================================

    if (body.type === "menu") {
      const { id, available } = body;

      if (
        !validMenuId(id) ||
        typeof available !== "boolean"
      ) {
        return NextResponse.json(
          { message: "Invalid menu information." },
          { status: 400 }
        );
      }

      const [result] = await mysqlPool.query(
        `UPDATE vendor_menus
         SET available = ?
         WHERE id = ? AND vendor_id = ?`,
        [available, id, vendorId]
      );

      if (result.affectedRows === 0) {
        return NextResponse.json(
          { message: "Menu not found." },
          { status: 404 }
        );
      }

      return NextResponse.json({
        message: "Menu availability updated successfully.",
      });
    }

    return NextResponse.json(
      { message: "Invalid update type." },
      { status: 400 }
    );

  } catch (error) {
    console.error("Vendor PATCH Error:", error);

    return NextResponse.json(
      { message: "Failed to update information." },
      { status: 500 }
    );
  }
}

// =====================================
// DELETE: DELETE MENU
// =====================================

export async function DELETE(request) {
  try {
    const vendorId = await getVendorId();
    const vendor = await verifyVendor(vendorId);

    if (!vendor) {
      return NextResponse.json(
        { message: "Please login first." },
        { status: 401 }
      );
    }

    if (vendor.status !== "Active") {
      return NextResponse.json(
        { message: "Your vendor account is not active." },
        { status: 403 }
      );
    }

    const { id } = await request.json();

    if (!validMenuId(id)) {
      return NextResponse.json(
        { message: "Invalid menu ID." },
        { status: 400 }
      );
    }

    const [result] = await mysqlPool.query(
      `DELETE FROM vendor_menus
       WHERE id = ? AND vendor_id = ?`,
      [id, vendorId]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Menu not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "Menu deleted successfully.",
    });

  } catch (error) {
    console.error("Vendor DELETE Error:", error);

    return NextResponse.json(
      { message: "Failed to delete menu." },
      { status: 500 }
    );
  }
}
