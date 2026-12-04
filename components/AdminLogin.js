
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import "./AdminLogin.css";

export default function AdminLogin() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  const showNotification = (text, type = "error") => {
    setMessage(text);
    setMessageType(type);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setMessage("");

    if (!email.trim() || !password) {
      showNotification("Please enter your email and password.", "error");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      const responseText = await response.text();

      let data;

      try {
        data = JSON.parse(responseText);
      } catch (parseError) {
        console.error("Invalid API response:", responseText);

        showNotification(
          "Server returned an invalid response. Please check your API route.",
          "error"
        );
        return;
      }

      if (!response.ok) {
        showNotification(data.message || "Login failed.", "error");
        return;
      }

      // Save admin information
      localStorage.setItem("admin", JSON.stringify(data.admin));

      showNotification("Admin login successful!", "success");

      // Redirect to admin dashboard
      router.push("/admin/dashboard");

    } catch (error) {
      console.error("Admin login error:", error);

      showNotification(
        "Cannot connect to the server. Please try again.",
        "error"
      );

    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="admin-login-page">
      <div className="admin-login-card">

        <div className="admin-login-icon">🍴</div>

        <h1>Admin Login</h1>

        <p className="admin-login-subtitle">
          University Food Pre-Order System
        </p>

        {/* INLINE NOTIFICATION */}
        {message && (
          <div
            className={`admin-login-message ${messageType}`}
            role="alert"
            aria-live="polite"
          >
            <span className="admin-login-message-text">
              {message}
            </span>

            <button
              type="button"
              className="admin-login-message-close"
              onClick={() => setMessage("")}
              aria-label="Close notification"
            >
              ×
            </button>
          </div>
        )}

        <form onSubmit={handleLogin}>

          <label>Email Address</label>

          <input
            type="email"
            placeholder="Enter admin email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setMessage("");
            }}
            required
            disabled={loading}
          />

          <label>Password</label>

          <div className="admin-password-box">
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setMessage("");
              }}
              required
              disabled={loading}
            />

            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              disabled={loading}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>

          <button
            type="submit"
            className="admin-login-button"
            disabled={loading}
          >
            {loading ? "Logging in..." : "Login"}
          </button>

        </form>

      </div>
    </main>
  );
}
