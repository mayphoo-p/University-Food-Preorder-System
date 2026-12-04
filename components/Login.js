
"use client";

import { useState } from "react";
import "./Login.css";

export default function CustomerAuth() {
  const [isRegister, setIsRegister] = useState(false);

  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);

  const [loginMessage, setLoginMessage] = useState("");
  const [loginMessageType, setLoginMessageType] = useState("");

  const [registerMessage, setRegisterMessage] = useState("");
  const [registerMessageType, setRegisterMessageType] = useState("");

  const [loginData, setLoginData] = useState({
    email: "",
    password: "",
  });

  const [registerData, setRegisterData] = useState({
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const handleLoginChange = (e) => {
    setLoginData({
      ...loginData,
      [e.target.name]: e.target.value,
    });

    setLoginMessage("");
  };

  const handleRegisterChange = (e) => {
    setRegisterData({
      ...registerData,
      [e.target.name]: e.target.value,
    });

    setRegisterMessage("");
  };

  const isRsuEmail = (email) => {
    const emailRegex = /^[^\s@]+@rsu\.ac\.th$/i;
    return emailRegex.test(email.trim());
  };

  // CUSTOMER LOGIN
  const handleLogin = async (e) => {
    e.preventDefault();

    setLoginMessage("");

    if (!isRsuEmail(loginData.email)) {
      setLoginMessageType("error");
      setLoginMessage("Only @rsu.ac.th email addresses are allowed.");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch("/api/customer/login", {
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
        setLoginMessageType("error");
        setLoginMessage(data.message || "Login failed.");
        return;
      }

      localStorage.setItem("user", JSON.stringify(data.user));

      setLoginMessageType("success");
      setLoginMessage("Login successful! Redirecting...");

      window.location.href = "/customer/home";
    } catch (error) {
      console.error("Customer login error:", error);

      setLoginMessageType("error");
      setLoginMessage("Cannot connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // CUSTOMER REGISTRATION
  const handleRegister = async (e) => {
    e.preventDefault();

    setRegisterMessage("");

    if (!isRsuEmail(registerData.email)) {
      setRegisterMessageType("error");
      setRegisterMessage("Only @rsu.ac.th email addresses are allowed.");
      return;
    }

    if (registerData.password !== registerData.confirmPassword) {
      setRegisterMessageType("error");
      setRegisterMessage("Passwords do not match!");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch("/api/customer/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: registerData.username.trim(),
          email: registerData.email.trim().toLowerCase(),
          password: registerData.password,
          confirmPassword: registerData.confirmPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setRegisterMessageType("error");
        setRegisterMessage(data.message || "Registration failed.");
        return;
      }

      setRegisterMessageType("success");
      setRegisterMessage(
        "Registration successful! Please wait for admin approval before logging in."
      );

      setRegisterData({
        username: "",
        email: "",
        password: "",
        confirmPassword: "",
      });

      setIsRegister(false);
      setLoginMessage("");
    } catch (error) {
      console.error("Customer registration error:", error);

      setRegisterMessageType("error");
      setRegisterMessage("Cannot connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <div className="background-overlay"></div>

      <div className={`auth-container ${isRegister ? "register-mode" : ""}`}>
        <div className="info-panel">
          <div className="info-content">
            <div className="food-icon">🍴</div>

            <h1>University Food</h1>
            <h2>Pre-Order System</h2>

            <p>
              Order your favorite food in advance and skip the queue.
            </p>

            <div className="features">
              <div>✓ Browse Food</div>
              <div>✓ Pre-Order Easily</div>
              <div>✓ Save Your Time</div>
            </div>
          </div>
        </div>

        <div className="form-panel">

          {/* LOGIN FORM */}

          <div
            className={`form-content login-content ${
              isRegister ? "hide-form" : "show-form"
            }`}
          >
            <h1>Welcome Back!</h1>

            {loginMessage && !isRegister && (
              <div
                className={`auth-message ${loginMessageType}`}
                role="status"
                aria-live="polite"
              >
                {loginMessage}
              </div>
            )}

            <form onSubmit={handleLogin}>
              <label>Email Address</label>

              <input
                type="email"
                name="email"
                placeholder="example@rsu.ac.th"
                value={loginData.email}
                onChange={handleLoginChange}
                required
              />

              <label>Password</label>

              <div className="password-box">
                <input
                  type={showLoginPassword ? "text" : "password"}
                  name="password"
                  placeholder="Enter your password"
                  value={loginData.password}
                  onChange={handleLoginChange}
                  required
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowLoginPassword(!showLoginPassword)
                  }
                >
                  {showLoginPassword ? "Hide" : "Show"}
                </button>
              </div>

              <div className="login-options">
                <label className="remember">
                  <input type="checkbox" />
                  Remember me
                </label>

                <a href="#">Forgot Password?</a>
              </div>

              <button
                type="submit"
                className="main-button"
                disabled={loading}
              >
                {loading ? "Logging in..." : "Login"}
              </button>
            </form>

            <p className="switch-text">
              Don't have an account?

              <button
                type="button"
                className="switch-button"
                onClick={() => {
                  setLoginMessage("");
                  setRegisterMessage("");
                  setIsRegister(true);
                }}
              >
                Register
              </button>
            </p>
          </div>

          {/* REGISTER FORM */}

          <div
            className={`form-content register-content ${
              isRegister ? "show-form" : "hide-form"
            }`}
          >
            <h1>Create Account</h1>

            <p className="subtitle">Customer Registration</p>

            {registerMessage && isRegister && (
              <div
                className={`auth-message ${registerMessageType}`}
                role="status"
                aria-live="polite"
              >
                {registerMessage}
              </div>
            )}

            <form onSubmit={handleRegister}>
              <label>User Name</label>

              <input
                type="text"
                name="username"
                placeholder="Enter your user name"
                value={registerData.username}
                onChange={handleRegisterChange}
                required
              />

              <label>Email Address</label>

              <input
                type="email"
                name="email"
                placeholder="example@rsu.ac.th"
                value={registerData.email}
                onChange={handleRegisterChange}
                required
              />

              <label>Password</label>

              <div className="password-box">
                <input
                  type={showRegisterPassword ? "text" : "password"}
                  name="password"
                  placeholder="Enter your password"
                  value={registerData.password}
                  onChange={handleRegisterChange}
                  required
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowRegisterPassword(!showRegisterPassword)
                  }
                >
                  {showRegisterPassword ? "Hide" : "Show"}
                </button>
              </div>

              <label>Confirm Password</label>

              <div className="password-box">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  name="confirmPassword"
                  placeholder="Confirm your password"
                  value={registerData.confirmPassword}
                  onChange={handleRegisterChange}
                  required
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword(!showConfirmPassword)
                  }
                >
                  {showConfirmPassword ? "Hide" : "Show"}
                </button>
              </div>

              <button
                type="submit"
                className="main-button"
                disabled={loading}
              >
                {loading ? "Registering..." : "Register"}
              </button>
            </form>

            <p className="switch-text">
              Already have an account?

              <button
                type="button"
                className="switch-button"
                onClick={() => {
                  setRegisterMessage("");
                  setLoginMessage("");
                  setIsRegister(false);
                }}
              >
                Login
              </button>
            </p>
          </div>

        </div>
      </div>
    </main>
  );
}
