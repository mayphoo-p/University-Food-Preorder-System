
import { NextResponse } from "next/server";
import { mysqlPool } from "@/utils/db";

export async function POST(request) {
  try {
    const { email, password } = await request.json();

    const cleanEmail = email?.trim().toLowerCase();

    if (!cleanEmail || !password) {
      return NextResponse.json(
        {
          success: false,
          message: "Email and password are required."
        },
        { status: 400 }
      );
    }

    const [vendors] = await mysqlPool.execute(
      `SELECT id, shop_name, email, password, building, status
       FROM vendors
       WHERE email = ?
       LIMIT 1`,
      [cleanEmail]
    );

    if (vendors.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid email or password."
        },
        { status: 401 }
      );
    }

    const vendor = vendors[0];

    if (vendor.password !== password) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid email or password."
        },
        { status: 401 }
      );
    }

    if (vendor.status !== "Active") {
      return NextResponse.json(
        {
          success: false,
          message: "Your vendor account is inactive."
        },
        { status: 403 }
      );
    }

    // Create login response
    const response = NextResponse.json(
      {
        success: true,
        message: "Vendor login successful!",
        vendor: {
          id: vendor.id,
          shop_name: vendor.shop_name,
          email: vendor.email,
          building: vendor.building
        }
      },
      { status: 200 }
    );

    // SAVE VENDOR ID IN COOKIE
    response.cookies.set("vendorId", String(vendor.id), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24
    });

    return response;

  } catch (error) {
    console.error("Vendor Login Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Vendor login failed."
      },
      { status: 500 }
    );
  }
}
