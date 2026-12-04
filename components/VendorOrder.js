
"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import "./VendorOrder.css";

export default function VendorOrder() {
  const router = useRouter();
  const pathname = usePathname();

  const [notifications, setNotifications] = useState([]);
  const [vendor, setVendor] = useState(null);
  const [orders, setOrders] = useState([]);
  const [completedCount, setCompletedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [processingOrder, setProcessingOrder] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const previousOrderIds = useRef(null);
  const isFetching = useRef(false);
  const notificationsRef = useRef([]);
  const activeVendorId = useRef(null);

  // =====================================
  // VENDOR-SPECIFIC NOTIFICATION KEY
  // =====================================

  function getNotificationStorageKey(vendorId) {
    return `vendorOrderNotifications_${vendorId}`;
  }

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
  // SAVE NOTIFICATIONS
  // =====================================

  function saveNotifications(newNotifications) {
    notificationsRef.current = newNotifications;
    setNotifications(newNotifications);

    const vendorId = activeVendorId.current;

    if (!vendorId) return;

    try {
      localStorage.setItem(
        getNotificationStorageKey(vendorId),
        JSON.stringify(newNotifications)
      );
    } catch (error) {
      console.error("Unable to save notifications:", error);
    }
  }

  // =====================================
  // MARK NOTIFICATION AS READ
  // AUTO REMOVE NOTIFICATION
  // =====================================

  function markNotificationAsRead(notificationId) {
    const updatedNotifications = notificationsRef.current.filter(
      (notification) =>
        Number(notification.id) !== Number(notificationId)
    );

    saveNotifications(updatedNotifications);

    setShowNotifications(false);

    const orderElement = document.getElementById(
      `vendor-order-${notificationId}`
    );

    if (orderElement) {
      orderElement.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });

      orderElement.classList.add("notification-order-highlight");

      setTimeout(() => {
        orderElement.classList.remove(
          "notification-order-highlight"
        );
      }, 2000);
    }
  }

  // =====================================
  // LOAD VENDOR AND ORDERS
  // =====================================

  async function fetchPageData(showLoading = true) {
    if (isFetching.current) return;

    isFetching.current = true;

    try {
      if (showLoading) {
        setLoading(true);
      }

      setError("");

      const [vendorResponse, orderResponse] = await Promise.all([
        fetch("/api/vendor/home", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }),

        fetch("/api/vendor/order", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }),
      ]);

      const vendorData = await readResponse(vendorResponse);
      const orderData = await readResponse(orderResponse);

      if (!vendorData.vendor) {
        throw new Error("Vendor information not found.");
      }

      const currentVendorId = String(vendorData.vendor.id);

      // =====================================
      // DETECT DIFFERENT LOGGED-IN VENDOR
      // =====================================

      if (activeVendorId.current !== currentVendorId) {
        activeVendorId.current = currentVendorId;

        // Reset order detection.
        previousOrderIds.current = null;

        // Restore this vendor's notifications only.
        try {
          const savedNotifications = JSON.parse(
            localStorage.getItem(
              getNotificationStorageKey(currentVendorId)
            ) || "[]"
          );

          const validNotifications = Array.isArray(
            savedNotifications
          )
            ? savedNotifications
            : [];

          notificationsRef.current = validNotifications;
          setNotifications(validNotifications);

        } catch (error) {
          console.error(
            "Unable to restore notifications:",
            error
          );

          notificationsRef.current = [];
          setNotifications([]);
        }
      }

      setVendor(vendorData.vendor);

      // =====================================
      // UPDATE COMPLETED PICKUP COUNT
      // =====================================

      setCompletedCount(
        Number(orderData.completedCount || 0)
      );

      // =====================================
      // ONLY SHOW ACTIVE ORDERS
      // =====================================

      const activeOrders = (orderData.orders || []).filter(
        (order) =>
          order.order_status === "Pending" ||
          order.order_status === "Confirmed"
      );

      setOrders(activeOrders);

      // =====================================
      // DETECT NEW PENDING ORDERS
      // =====================================

      const pendingOrders = activeOrders.filter(
        (order) => order.order_status === "Pending"
      );

      const currentIds = pendingOrders.map(
        (order) => Number(order.id)
      );

      // First load: remember existing orders.
      // Later loads: notify when a new Pending order appears.

      if (previousOrderIds.current === null) {
        previousOrderIds.current = currentIds;

      } else {
        const previousIds = previousOrderIds.current;

        const newOrders = pendingOrders.filter(
          (order) =>
            !previousIds.includes(Number(order.id))
        );

        if (newOrders.length > 0) {
          const existingNotifications =
            notificationsRef.current;

          const existingIds = existingNotifications.map(
            (notification) => Number(notification.id)
          );

          const newNotifications = newOrders
            .filter(
              (order) =>
                !existingIds.includes(Number(order.id))
            )
            .map((order) => ({
              id: Number(order.id),
              customer_name:
                order.customer_name || "A customer",
              created_at: order.created_at,
              message: `${
                order.customer_name || "A customer"
              } placed a new order.`,
            }));

          if (newNotifications.length > 0) {
            saveNotifications([
              ...newNotifications,
              ...existingNotifications,
            ]);
          }
        }

        previousOrderIds.current = currentIds;
      }

    } catch (err) {
      console.error("Vendor order page error:", err);
      setError(err.message);

    } finally {
      isFetching.current = false;

      if (showLoading) {
        setLoading(false);
      }
    }
  }

  // =====================================
  // INITIAL LOAD AND AUTO REFRESH
  // =====================================

  useEffect(() => {
    fetchPageData(true);

    // Check for new orders every 5 seconds.
    const interval = setInterval(() => {
      fetchPageData(false);
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  // =====================================
  // UPDATE ORDER STATUS
  // =====================================

  async function updateOrderStatus(orderId, requestedStatus) {
    const normalizedStatus = String(requestedStatus || "")
      .trim()
      .toLowerCase();

    let action = null;

    // ACCEPT
    if (
      normalizedStatus === "confirmed" ||
      normalizedStatus === "accept" ||
      normalizedStatus === "accepted"
    ) {
      action = "accept";
    }

    // REJECT
    else if (
      normalizedStatus === "cancelled" ||
      normalizedStatus === "canceled" ||
      normalizedStatus === "reject" ||
      normalizedStatus === "rejected"
    ) {
      action = "reject";
    }

    // COMPLETE PICKUP
    else if (
      normalizedStatus === "complete" ||
      normalizedStatus === "completed"
    ) {
      action = "complete";
    }

    if (!action) {
      alert("Invalid order action.");
      return;
    }

    try {
      setProcessingOrder(Number(orderId));

      const response = await fetch("/api/vendor/order", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({
          orderId: Number(orderId),
          action,
        }),
      });

      const data = await readResponse(response);

      if (!data.success) {
        throw new Error(
          data.message || "Failed to update order."
        );
      }

      // =====================================
      // REMOVE PROCESSED ORDER NOTIFICATION
      // =====================================

      const updatedNotifications =
        notificationsRef.current.filter(
          (notification) =>
            Number(notification.id) !== Number(orderId)
        );

      saveNotifications(updatedNotifications);

      // =====================================
      // REFRESH ORDERS AND COMPLETED COUNT
      // =====================================

      await fetchPageData(false);

      alert(
        data.message || "Order status updated successfully."
      );

    } catch (error) {
      console.error("Update order error:", error);

      alert(
        error.message || "Failed to update order."
      );

    } finally {
      setProcessingOrder(null);
    }
  }

  // =====================================
  // CLEAR ALL NOTIFICATIONS
  // =====================================

  function clearNotifications() {
    notificationsRef.current = [];
    setNotifications([]);

    const vendorId = activeVendorId.current;

    if (!vendorId) return;

    localStorage.removeItem(
      getNotificationStorageKey(vendorId)
    );
  }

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

      if (activeVendorId.current) {
        localStorage.removeItem(
          getNotificationStorageKey(
            activeVendorId.current
          )
        );
      }

      router.replace("/vendor");
      router.refresh();

    } catch (err) {
      alert(err.message);
    }
  }

  // =====================================
  // FORMAT DATE AND TIME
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

  function formatTime(dateValue) {
  if (!dateValue) return "-";

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Bangkok",
  });
}

  // =====================================
  // LOADING
  // =====================================

  if (loading) {
    return (
      <div className="vendor-page">
        <div className="vendor-content">
          <h2>Loading orders...</h2>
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
          <h2>Unable to load orders</h2>

          <p>{error || "Vendor information not found."}</p>

          <button
            className="save-button"
            onClick={() => fetchPageData(true)}
          >
            Try Again
          </button>

          <button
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
  // ORDER FILTERS
  // =====================================

  const pendingOrders = orders.filter(
    (order) => order.order_status === "Pending"
  );

  const confirmedOrders = orders.filter(
    (order) => order.order_status === "Confirmed"
  );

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
            className={
              pathname === "/vendor/home" ? "active" : ""
            }
          >
            Home
          </Link>

          <Link
            href="/vendor/order"
            className={
              pathname === "/vendor/order" ? "active" : ""
            }
          >
            Orders
          </Link>

          <Link
            href="/vendor/history"
            className={
              pathname === "/vendor/history" ? "active" : ""
            }
          >
            History
          </Link>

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
                notifications.map((notification) => (
                  <div
                    className="notification-item"
                    key={notification.id}
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      markNotificationAsRead(notification.id)
                    }
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" ||
                        event.key === " "
                      ) {
                        event.preventDefault();

                        markNotificationAsRead(
                          notification.id
                        );
                      }
                    }}
                  >
                    <div className="notification-icon order">
                      🔔
                    </div>

                    <div className="notification-details">
                      <strong>
                        {notification.customer_name ||
                          "A customer"}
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

            <h1>My Orders</h1>

            <p>
              Manage customer orders and confirm orders for pickup.
            </p>
          </div>

          <button
            type="button"
            className="refresh-orders-button"
            onClick={() => fetchPageData(true)}
          >
            ↻ Refresh Orders
          </button>
        </div>

        {/* ORDER SECTION */}

        <section className="vendor-orders-section">
          <div className="vendor-orders-header">
            <div>
              <h2>Current Orders</h2>

              <p>
                Review incoming orders and manage their status.
              </p>
            </div>
          </div>

          {/* ORDER SUMMARY */}

          <div className="order-summary-grid">
            <div className="order-summary-card">
              <span>Total Active Orders</span>
              <strong>{orders.length}</strong>
            </div>

            <div className="order-summary-card">
              <span>Pending Orders</span>
              <strong>{pendingOrders.length}</strong>
            </div>

            <div className="order-summary-card">
              <span>Confirmed Orders</span>
              <strong>{confirmedOrders.length}</strong>
            </div>

            <div className="order-summary-card">
              <span>Picked up Orders</span>
              <strong>{completedCount}</strong>
            </div>
          </div>

          {/* PENDING ORDERS */}

          <div className="order-group">
            <h3 className="order-group-title">
              New Orders
              <span>{pendingOrders.length}</span>
            </h3>

            {pendingOrders.length === 0 ? (
              <div className="orders-empty-state">
                <div className="orders-empty-icon">📥</div>

                <h3>No New Orders</h3>

                <p>
                  New customer orders will appear here.
                </p>
              </div>
            ) : (
              <div className="vendor-order-list">
                {pendingOrders.map((order) => {
                  const items =
                    order.items || order.order_items || [];

                  return (
                    <div
                      className="vendor-order-card"
                      key={order.id}
                      id={`vendor-order-${order.id}`}
                    >
                      <div className="vendor-order-top">
                        <div>
                          <strong>
                            Order #{order.order_number}
                          </strong>

                          <small>
                            Placed: {formatDate(order.created_at)}
                          </small>
                        </div>

                        <span className="order-status-badge pending">
                          Pending
                        </span>
                      </div>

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

                      {order.notes && (
                        <div className="vendor-order-notes">
                          <strong>Customer Notes</strong>
                          <p>{order.notes}</p>
                        </div>
                      )}

                      <div className="vendor-order-actions">
                        <button
                          type="button"
                          className="reject-order-button"
                          onClick={() =>
                            updateOrderStatus(
                              order.id,
                              "Cancelled"
                            )
                          }
                          disabled={
                            Number(processingOrder) ===
                            Number(order.id)
                          }
                        >
                          {Number(processingOrder) ===
                          Number(order.id)
                            ? "Processing..."
                            : "Reject Order"}
                        </button>

                        <button
                          type="button"
                          className="accept-order-button"
                          onClick={() =>
                            updateOrderStatus(
                              order.id,
                              "Confirmed"
                            )
                          }
                          disabled={
                            Number(processingOrder) ===
                            Number(order.id)
                          }
                        >
                          {Number(processingOrder) ===
                          Number(order.id)
                            ? "Processing..."
                            : "Accept Order"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* CONFIRMED ORDERS */}

          <div className="order-group">
            <h3 className="order-group-title">
              Confirmed Orders
              <span>{confirmedOrders.length}</span>
            </h3>

            {confirmedOrders.length === 0 ? (
              <div className="orders-empty-state">
                <div className="orders-empty-icon">✅</div>

                <h3>No Confirmed Orders</h3>

                <p>
                  Orders you accept will appear here.
                </p>
              </div>
            ) : (
              <div className="vendor-order-list">
                {confirmedOrders.map((order) => {
                  const items =
                    order.items || order.order_items || [];

                  return (
                    <div
                      className="vendor-order-card compact"
                      key={order.id}
                      id={`vendor-order-${order.id}`}
                    >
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
                          Confirmed
                        </span>
                      </div>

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

                      {order.notes && (
                        <div className="vendor-order-notes">
                          <strong>Customer Notes</strong>
                          <p>{order.notes}</p>
                        </div>
                      )}

                      <div className="vendor-order-footer">
                        <span>
                          Waiting for customer pickup
                        </span>

                        <strong>
                          ฿{Number(
                            order.total_amount || 0
                          ).toFixed(2)}
                        </strong>
                      </div>

                      {/* COMPLETE PICKUP BUTTON */}

                      <div className="vendor-order-actions">
                        <button
                          type="button"
                          className="accept-order-button"
                          onClick={() =>
                            updateOrderStatus(
                              order.id,
                              "Completed"
                            )
                          }
                          disabled={
                            Number(processingOrder) ===
                            Number(order.id)
                          }
                        >
                          {Number(processingOrder) ===
                          Number(order.id)
                            ? "Processing..."
                            : "Complete Pickup"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
