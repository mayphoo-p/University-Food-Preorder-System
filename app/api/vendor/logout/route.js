
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { mysqlPool } from "@/utils/db";

export async function POST() {
  try {
    const cookieStore = await cookies();
    const vendorId = cookieStore.get("vendorId")?.value;

    if (vendorId && /^\d+$/.test(String(vendorId))) {
      await mysqlPool.execute(
        `INSERT INTO vendor_store_status
          (vendor_id, store_open)
         VALUES (?, 0)
         ON DUPLICATE KEY UPDATE
          store_open = 0`,
        [Number(vendorId)]
      );
    }

    cookieStore.set("vendorId", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: new Date(0),
    });

    return NextResponse.json({
      success: true,
      message: "Logged out successfully. Your shop is now closed.",
    });
  } catch (error) {
    console.error("Vendor logout error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to log out. Please try again.",
      },
      { status: 500 }
    );
  }
}
