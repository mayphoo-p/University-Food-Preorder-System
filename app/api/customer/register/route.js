
import { NextResponse } from "next/server";
import { mysqlPool } from "@/utils/db";

export async function POST(request) {
  try {
    const body = await request.json();

    const username = body.username?.trim();
    const email = body.email?.trim().toLowerCase();
    const password = body.password;
    const confirmPassword = body.confirmPassword;

    if (!username || !email || !password || !confirmPassword) {
      return NextResponse.json(
        { success: false, message: "All fields are required." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@rsu\.ac\.th$/i.test(email)) {
      return NextResponse.json(
        { success: false, message: "Only @rsu.ac.th emails are allowed." },
        { status: 400 }
      );
    }

    if (password !== confirmPassword) {
      return NextResponse.json(
        { success: false, message: "Passwords do not match." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { success: false, message: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const [existing] = await mysqlPool.execute(
      "SELECT id FROM customers WHERE email = ? LIMIT 1",
      [email]
    );

    if (existing.length > 0) {
      return NextResponse.json(
        { success: false, message: "Email already registered." },
        { status: 409 }
      );
    }

    const [result] = await mysqlPool.execute(
      `INSERT INTO customers
       (username, email, password, status)
       VALUES (?, ?, ?, 'Pending')`,
      [username, email, password]
    );

    return NextResponse.json(
      {
        success: true,
        message: "Registration successful. Please wait for admin approval.",
        customerId: result.insertId,
      },
      { status: 201 }
    );

  } catch (error) {
    console.error("Customer registration error:", error);

    return NextResponse.json(
      { success: false, message: "Registration failed." },
      { status: 500 }
    );
  }
}
