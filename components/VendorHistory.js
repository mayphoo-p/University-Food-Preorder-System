
"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import "./VendorHistory.css";

export default function VendorHistory() {
  const router = useRouter();
  const pathname = usePathname();

  const [vendor, setVendor] = useState(null);
  const [orders, setOrders] = useState([]);
  const [totalOrders, setTotalOrders] = useState(0);
  const [totalSales, setTotalSales] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showProfile, setShowProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState([]);

  const [selectedDate, setSelectedDate] = useState("");

  // =====================================
  // READ API RESPONSE
  // =====================================

  async function readResponse(response) {
    const text = await response.text();

    let data;

    try {
      data = JSON.parse(text);
    } catch {
      console.error("Invalid API response:", text);
      throw new Error(
        `Server returned an invalid response (${response.status}).`
      );
    }

    if (!response.ok) {
      throw new Error(data.message || "Request failed.");
    }

    return data;
  }

  // =====================================
  // VENDOR-SPECIFIC NOTIFICATION STORAGE
  // =====================================

  function getNotificationStorageKey(vendorId) {
    return `vendorOrderNotifications_${vendorId}`;
  }

  // =====================================
  // LOAD NOTIFICATIONS
  // =====================================

  const loadNotifications = useCallback((vendorId) => {
    if (!vendorId) return;

    try {
      const savedNotifications = localStorage.getItem(
        getNotificationStorageKey(vendorId)
      );

      const parsed = savedNotifications
        ? JSON.parse(savedNotifications)
        : [];

      setNotifications(Array.isArray(parsed) ? parsed : []);
    } catch (error) {
      console.error("Unable to load notifications:", error);
      setNotifications([]);
    }
  }, []);

  // =====================================
  // SAVE NOTIFICATIONS
  // =====================================

  function saveNotifications(updatedNotifications) {
    setNotifications(updatedNotifications);

    if (!vendor?.id) return;

    try {
      localStorage.setItem(
        getNotificationStorageKey(vendor.id),
        JSON.stringify(updatedNotifications)
      );
    } catch (error) {
      console.error("Unable to save notifications:", error);
    }
  }

  // =====================================
  // MARK NOTIFICATION AS READ
  // =====================================

  function markNotificationAsRead(notificationId) {
    const updatedNotifications = notifications.filter(
      (notification) =>
        Number(notification.id) !== Number(notificationId)
    );

    saveNotifications(updatedNotifications);
    setShowNotifications(false);
  }

  // =====================================
  // CLEAR ALL NOTIFICATIONS
  // =====================================

  function clearNotifications() {
    if (!vendor?.id) return;

    localStorage.removeItem(
      getNotificationStorageKey(vendor.id)
    );

    setNotifications([]);
  }

  // =====================================
  // LOAD VENDOR AND HISTORY
  // =====================================

  async function fetchHistory(showLoading = true) {
    try {
      if (showLoading) {
        setLoading(true);
      }

      setError("");

      const [vendorResponse, historyResponse] = await Promise.all([
        fetch("/api/vendor/home", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }),

        fetch("/api/vendor/history", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }),
      ]);

      const vendorData = await readResponse(vendorResponse);
      const historyData = await readResponse(historyResponse);

      if (!vendorData.vendor) {
        throw new Error("Vendor information not found.");
      }

      setVendor(vendorData.vendor);

      setOrders(
        Array.isArray(historyData.orders)
          ? historyData.orders
          : []
      );

      setTotalOrders(Number(historyData.totalOrders || 0));
      setTotalSales(Number(historyData.totalSales || 0));

      loadNotifications(vendorData.vendor.id);
    } catch (err) {
      console.error("Vendor history error:", err);
      setError(err.message);
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }

  // =====================================
  // INITIAL LOAD
  // =====================================

  useEffect(() => {
    fetchHistory(true);
  }, []);

  // =====================================
  // AUTO REFRESH NOTIFICATIONS
  // =====================================

  useEffect(() => {
    if (!vendor?.id) return;

    const interval = setInterval(() => {
      loadNotifications(vendor.id);
    }, 5000);

    return () => clearInterval(interval);
  }, [vendor?.id, loadNotifications]);

  // =====================================
  // LOGOUT
  // =====================================

  async function handleLogout() {
    const confirmed = window.confirm(
      "Are you sure you want to log out?"
    );

    if (!confirmed) return;

    try {
      const response = await fetch("/api/vendor/logout", {
        method: "POST",
        credentials: "include",
      });

      await readResponse(response);

      router.replace("/vendor");
      router.refresh();
    } catch (err) {
      alert(err.message);
    }
  }

  // =====================================
  // FORMAT DATE
  // =====================================

  function formatDate(dateValue) {
    if (!dateValue) return "-";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) return "-";

    return date.toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // =====================================
  // FORMAT TIME
  // =====================================

  function formatTime(dateValue) {
    if (!dateValue) return "-";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) return "-";

    return date.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // =====================================
  // GET LOCAL DATE FOR FILTER
  // =====================================

  function getOrderDate(dateValue) {
    if (!dateValue) return "";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) return "";

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  // =====================================
  // FILTER ORDERS BY DATE
  // =====================================

  const filteredOrders = orders.filter((order) => {
    if (!selectedDate) return true;

    return getOrderDate(order.created_at) === selectedDate;
  });

  // =====================================
  // CALCULATE FILTERED SUMMARY
  // =====================================

  const filteredTotalOrders = filteredOrders.length;

  const filteredTotalSales = filteredOrders.reduce(
    (total, order) => {
      return total + Number(order.total_amount || 0);
    },
    0
  );

  // =====================================
  // DISPLAY SUMMARY BASED ON DATE FILTER
  // =====================================

  const displayedTotalOrders = selectedDate
    ? filteredTotalOrders
    : totalOrders;

  const displayedTotalSales = selectedDate
    ? filteredTotalSales
    : totalSales;

  // =====================================
  // LOADING
  // =====================================

  if (loading) {
    return (
      <div className="vendor-page">
        <div className="vendor-content">
          <h2>Loading order history...</h2>
        </div>
      </div>
    );
  }

  // =====================================
  // ERROR
  // =====================================

  if (error || !vendor) {
    return (
      <div className="vendor-page">
        <div className="vendor-content">
          <h2>Unable to load history</h2>

          <p>{error || "Vendor information not found."}</p>

          <button
            type="button"
            className="save-button"
            onClick={() => fetchHistory(true)}
          >
            Try Again
          </button>

          <button
            type="button"
            className="cancel-button"
            onClick={() => router.push("/vendor/login")}
          >
            Back to Login
          </button>
        </div>
      </div>
    );
  }

  // =====================================
  // MAIN PAGE
  // =====================================

  return (
    <div className="vendor-page">

      {/* NAVBAR */}

      <nav className="vendor-navbar">

        <div className="vendor-brand">
          <div className="vendor-logo">🍜</div>

          <div>
            <h2>{vendor.shop_name}</h2>
            <span>RSU Food Court</span>
          </div>
        </div>

        {/* NAVIGATION */}

        <div className="vendor-nav-links">

          <Link
            href="/vendor/home"
            className={pathname === "/vendor/home" ? "active" : ""}
          >
            Home
          </Link>

          <Link
            href="/vendor/order"
            className={pathname === "/vendor/order" ? "active" : ""}
          >
            Orders
          </Link>
 
          <Link
            href="/vendor/history"
            className={pathname === "/vendor/history" ? "active" : ""}
          >
            History
          </Link>

          {/* NOTIFICATIONS BUTTON */}

          <button
            type="button"
            className="notification-link"
            onClick={() => {
              setShowNotifications(!showNotifications);
              setShowProfile(false);
            }}
          >
            Notifications

            {notifications.length > 0 && (
              <span className="notification-count">
                {notifications.length > 99
                  ? "99+"
                  : notifications.length}
              </span>
            )}
          </button>

          {/* PROFILE BUTTON */}

          <button
            type="button"
            className="user-button"
            onClick={() => {
              setShowProfile(!showProfile);
              setShowNotifications(false);
            }}
          >
            <span className="user-circle">
              {vendor.shop_name.charAt(0).toUpperCase()}
            </span>

            <span className="user-name">
              {vendor.shop_name}
            </span>
          </button>

        </div>

        {/* NOTIFICATION POPUP */}

        {showNotifications && (
          <div className="notification-popup">

            <div className="popup-header">
              <h3>Notifications</h3>

              <button
                type="button"
                onClick={() => setShowNotifications(false)}
              >
                ×
              </button>
            </div>

            <div className="notification-list">

              {notifications.length === 0 ? (
                <p className="no-notifications">
                  No new notifications.
                </p>
              ) : (
                notifications.map((notification, index) => (
                  <div
                    className="notification-item"
                    key={notification.id || index}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      markNotificationAsRead(notification.id);
                      router.push("/vendor/order");
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" ||
                        event.key === " "
                      ) {
                        event.preventDefault();

                        markNotificationAsRead(notification.id);
                        router.push("/vendor/order");
                      }
                    }}
                  >
                    <div className="notification-icon order">
                      🔔
                    </div>

                    <div className="notification-details">
                      <strong>
                        {notification.customer_name || "A customer"}
                      </strong>

                      <p>Placed a new order.</p>

                      <small>
                        {formatDate(notification.created_at)}
                      </small>
                    </div>

                    <span className="new-dot" />
                  </div>
                ))
              )}

            </div>

            {notifications.length > 0 && (
              <button
                type="button"
                className="clear-notifications-button"
                onClick={clearNotifications}
              >
                Clear Notifications
              </button>
            )}

          </div>
        )}

        {/* PROFILE POPUP */}

        {showProfile && (
          <div className="user-popup">

            <div className="user-popup-top">
              <div className="large-user-icon">
                {vendor.shop_name.charAt(0).toUpperCase()}
              </div>

              <div>
                <h3>{vendor.shop_name}</h3>
                <p>{vendor.email}</p>
              </div>
            </div>

            <div className="user-details">

              <div>
                <span>Shop Name</span>
                <strong>{vendor.shop_name}</strong>
              </div>

              <div>
                <span>Email</span>
                <strong>{vendor.email}</strong>
              </div>

              <div>
                <span>Building</span>
                <strong>{vendor.building}</strong>
              </div>

            </div>

            <button
              type="button"
              className="logout-button"
              onClick={handleLogout}
            >
              Log Out
            </button>

          </div>
        )}

      </nav>

      {/* MAIN CONTENT */}

      <main className="vendor-content">

        {/* PAGE HEADER */}

        <div className="page-header">

          <div>
            <div className="welcome-text">
              Order Management
            </div>

            <h1>Order History</h1>

            <p>
              View all successfully completed customer pickups.
            </p>
          </div>

          {/* DATE FILTER */}

          <div className="history-date-filter">

            <label htmlFor="history-date">
              <span className="history-date-icon">📅</span>
              Filter by Date
            </label>

            <div className="history-date-controls">

              <input
                id="history-date"
                type="date"
                value={selectedDate}
                onChange={(event) => setSelectedDate(event.target.value)}
              />

              {selectedDate && (
                <button
                  type="button"
                  className="clear-date-filter"
                  onClick={() => setSelectedDate("")}
                >
                  Clear
                </button>
              )}

            </div>

          </div>

        </div>

        {/* HISTORY SECTION */}

        <section className="vendor-orders-section">

          {/* SUMMARY CARDS - OUTSIDE WHITE CONTAINER */}

          <div className="order-summary-grid">

            <div className="order-summary-card">
              <span>Total Orders</span>

              <strong>
                {displayedTotalOrders}
              </strong>
            </div>

            <div className="order-summary-card">
              <span>Total Sales</span>

              <strong>
                ฿{displayedTotalSales.toFixed(2)}
              </strong>
            </div>

          </div>

          {/* LARGE COMPLETED ORDERS CONTAINER */}

          <div className="completed-orders-container">

            {/* COMPLETED ORDER GROUP */}

            <div className="order-group">

              <h3 className="order-group-title">
                {selectedDate
                  ? `Orders on ${new Date(`${selectedDate}T00:00:00`).toLocaleDateString(
                      "en-GB",
                      {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      }
                    )}`
                  : "Completed Orders"}

                <span>{filteredOrders.length}</span>
              </h3>

              {/* ONLY THIS AREA SCROLLS */}

              <div className="completed-orders-scroll">

                {/* NO HISTORY AT ALL */}

                {orders.length === 0 ? (

                  <div className="orders-empty-state">
                    <div className="orders-empty-icon">📋</div>

                    <h3>No Order History</h3>

                    <p>
                      Completed customer orders will appear here.
                    </p>
                  </div>

                ) : filteredOrders.length === 0 ? (

                  /* NO ORDERS FOR SELECTED DATE */

                  <div className="orders-empty-state">
                    <div className="orders-empty-icon">📅</div>

                    <h3>No Orders Found</h3>

                    <p>
                      There are no completed orders on the selected date.
                    </p>

                    <button
                      type="button"
                      className="clear-date-filter empty-clear-button"
                      onClick={() => setSelectedDate("")}
                    >
                      Show All Orders
                    </button>
                  </div>

                ) : (

                  /* FILTERED ORDER LIST */

                  <div className="vendor-order-list">

                    {filteredOrders.map((order) => {

                      const items = order.items || [];

                      return (
                        <div
                          className="vendor-order-card compact"
                          key={order.id}
                        >

                          {/* ORDER HEADER */}

                          <div className="vendor-order-top">

                            <div>
                              <strong>
                                Order #{order.order_number}
                              </strong>

                              <small>
                                Placed: {formatDate(order.created_at)}
                              </small>
                            </div>

                            <span className="order-status-badge confirmed">
                              Completed
                            </span>

                          </div>

                          {/* ORDER INFORMATION */}

                          <div className="vendor-order-info">

                            <div>
                              <span>Customer</span>

                              <strong>
                                {order.customer_name || "Customer"}
                              </strong>
                            </div>

                            <div>
                              <span>Pickup Time</span>

                              <strong>
                                {formatTime(order.pickup_time)}
                              </strong>
                            </div>

                            <div>
                              <span>Total Amount</span>

                              <strong className="order-total">
                                ฿{Number(
                                  order.total_amount || 0
                                ).toFixed(2)}
                              </strong>
                            </div>

                          </div>

                          {/* ORDER ITEMS */}

                          <div className="vendor-order-items">

                            <h4>Order Items</h4>

                            {items.length === 0 ? (

                              <p>No item details available.</p>

                            ) : (

                              items.map((item, index) => (
                                <div
                                  className="vendor-order-item"
                                  key={item.id || index}
                                >

                                  <span>
                                    {item.food_name} × {item.quantity}
                                  </span>

                                  <strong>
                                    ฿{Number(
                                      item.subtotal || 0
                                    ).toFixed(2)}
                                  </strong>

                                </div>
                              ))

                            )}

                          </div>

                          {/* CUSTOMER NOTES */}

                          {order.notes && (
                            <div className="vendor-order-notes">
                              <strong>Customer Notes</strong>
                              <p>{order.notes}</p>
                            </div>
                          )}

                          {/* ORDER FOOTER */}

                          <div className="vendor-order-footer">

                            <span>
                              <strong>Pickup Completed</strong>
                            </span>

                            <strong>
                              ฿{Number(
                                order.total_amount || 0
                              ).toFixed(2)}
                            </strong>

                          </div>

                        </div>
                      );
                    })}

                  </div>

                )}

              </div>

            </div>

          </div>

        </section>

      </main>

    </div>
  );
}
