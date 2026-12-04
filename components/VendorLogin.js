
"use client";

import { useState } from "react";
import "./VendorLogin.css";

export default function VendorLogin() {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  const [loginData, setLoginData] = useState({
    email: "",
    password: "",
  });

  const handleChange = (e) => {
    setLoginData({
      ...loginData,
      [e.target.name]: e.target.value,
    });

    // Clear previous notification when editing
    setMessage("");
    setMessageType("");
  };

  const showInlineMessage = (text, type = "error") => {
    setMessage(text);
    setMessageType(type);
  };

  // Check RSU email address
  const isRsuEmail = (email) => {
    const emailRegex = /^[^\s@]+@rsu\.ac\.th$/i;
    return emailRegex.test(email.trim());
  };

  const handleLogin = async (e) => {
    e.preventDefault();

    setMessage("");
    setMessageType("");

    if (!isRsuEmail(loginData.email)) {
      showInlineMessage(
        "Only @rsu.ac.th email addresses are allowed.",
        "error"
      );
      return;
    }

    try {
      setLoading(true);

      const response = await fetch("/api/vendor/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: loginData.email.trim().toLowerCase(),
          password: loginData.password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        showInlineMessage(data.message || "Login failed.", "error");
        return;
      }

      // Save vendor information
      localStorage.setItem("vendor", JSON.stringify(data.vendor));

      // Show success notification
      showInlineMessage("Vendor login successful!", "success");

      // Redirect after displaying the message
      setTimeout(() => {
        window.location.href = "/vendor/home";
      }, 800);

    } catch (error) {
      console.error("Vendor login error:", error);

      showInlineMessage(
        "Cannot connect to the server. Please try again.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">

      <div className="background-overlay"></div>

      <div className="auth-container">

        {/* LEFT INFORMATION PANEL */}

        <div className="info-panel">
          <div className="info-content">

            <div className="food-icon">🍴</div>

            <h1>University Food</h1>

            <h2>Pre-Order System</h2>

            <p>
              Manage your food shop and receive customer
              pre-orders easily.
            </p>

            <div className="features">
              <div>✓ Manage Your Menu</div>
              <div>✓ Receive Orders</div>
              <div>✓ Update Food Availability</div>
              <div>✓ Manage Your Shop</div>
            </div>

          </div>
        </div>

        {/* RIGHT LOGIN PANEL */}

        <div className="form-panel">

          <div className="form-content show-form">

            <h1>Welcome Back!</h1>

            <form onSubmit={handleLogin}>

              <label>Email Address</label>

              <input
                type="email"
                name="email"
                placeholder="example@rsu.ac.th"
                value={loginData.email}
                onChange={handleChange}
                required
                disabled={loading}
              />

              <label>Password</label>

              <div className="password-box">

                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  placeholder="Enter your password"
                  value={loginData.password}
                  onChange={handleChange}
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

              <div className="login-options">

                <label className="remember">
                  <input type="checkbox" />
                  Remember me
                </label>

                <a href="#">Forgot Password?</a>

              </div>

              {/* INLINE NOTIFICATION */}

              {message && (
                <div
                  className={`login-message ${messageType}`}
                  role="alert"
                  aria-live="polite"
                >

                  <span className="message-icon">
                    {messageType === "success" ? "✓" : "!"}
                  </span>

                  <span className="login-message-text">
                    {message}
                  </span>

                  <button
                    type="button"
                    className="login-message-close"
                    onClick={() => {
                      setMessage("");
                      setMessageType("");
                    }}
                    aria-label="Close notification"
                  >
                    ×
                  </button>

                </div>
              )}

              <button
                type="submit"
                className="main-button"
                disabled={loading}
              >
                {loading ? "Logging in..." : "Login"}
              </button>

            </form>

            <p className="switch-text">
              Don't have a vendor account? Please contact the
              administrator.
            </p>

          </div>

        </div>

      </div>

    </main>
  );
}
