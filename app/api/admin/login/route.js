
import { NextResponse } from "next/server";
import { mysqlPool } from "@/utils/db";

export async function POST(request) {
  try {
    const body = await request.json();

    const email = body.email?.trim().toLowerCase();
    const password = body.password;

    if (!email || !password) {
      return NextResponse.json(
        { message: "Email and password are required." },
        { status: 400 }
      );
    }

    // Find admin account
    const [admins] = await mysqlPool.execute(
      "SELECT id, email, password FROM admins WHERE email = ? LIMIT 1",
      [email]
    );

    if (admins.length === 0) {
      return NextResponse.json(
        { message: "Admin account not found." },
        { status: 401 }
      );
    }

    const admin = admins[0];

    // Check password
    if (admin.password !== password) {
      return NextResponse.json(
        { message: "Incorrect password." },
        { status: 401 }
      );
    }

    // Successful login
    return NextResponse.json(
      {
        message: "Login successful.",
        admin: {
          id: admin.id,
          email: admin.email,
        },
      },
      { status: 200 }
    );

  } catch (error) {
    console.error("Admin login error:", error);

    return NextResponse.json(
      { message: "Internal server error." },
      { status: 500 }
    );
  }
}
