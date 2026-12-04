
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

    const [customers] = await mysqlPool.execute(
      `SELECT id, username, email, password, status
       FROM customers
       WHERE email = ?
       LIMIT 1`,
      [cleanEmail]
    );

    if (customers.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid email or password."
        },
        { status: 401 }
      );
    }

    const customer = customers[0];

    if (customer.password !== password) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid email or password."
        },
        { status: 401 }
      );
    }

    if (customer.status === "Pending") {
      return NextResponse.json(
        {
          success: false,
          message: "Your account is waiting for admin approval."
        },
        { status: 403 }
      );
    }

    if (customer.status === "Rejected") {
      return NextResponse.json(
        {
          success: false,
          message: "Your registration was rejected."
        },
        { status: 403 }
      );
    }

    const response = NextResponse.json(
      {
        success: true,
        message: "Customer login successful!",
        customer: {
          id: customer.id,
          username: customer.username,
          email: customer.email
        }
      },
      { status: 200 }
    );

    response.cookies.set("customerId", String(customer.id), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7
    });

    return response;

  } catch (error) {
    console.error("Customer Login Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Login failed."
      },
      { status: 500 }
    );
  }
}
