
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import "./Order.css";

const NOTIFICATION_STATUSES = [
  "Confirmed",
  "Completed",
  "Cancelled",
];

function getNotificationKey(customerId) {
  return `customerOrderNotifications_${customerId}`;
}

function getOrderStatusKey(customerId) {
  return `customerOrderStatuses_${customerId}`;
}

function formatNotificationDate(date) {
  if (!date) return "";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "";
  }

  return parsedDate.toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getNotificationMessage(status) {
  switch (status) {
    case "Confirmed":
      return "Your order has been confirmed by the restaurant.";

    case "Completed":
      return "Your order has been completed. Thank you!";

    case "Cancelled":
      return "Your order has been cancelled.";

    default:
      return "Your order status has been updated.";
  }
}

export default function OrderPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("All");
  const [cartCount, setCartCount] = useState(0);

  // =====================================
  // CUSTOMER PROFILE
  // =====================================

  const [customer, setCustomer] = useState(null);

  const [editingProfile, setEditingProfile] = useState(false);

  const [profileUsername, setProfileUsername] = useState("");
  const [profileEmail, setProfileEmail] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");

  const [loggingOut, setLoggingOut] = useState(false);
const [logoutError, setLogoutError] = useState("");
  // =====================================
  // POPUPS
  // =====================================

  const [showProfile, setShowProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  // =====================================
  // NOTIFICATIONS
  // =====================================

  const [notifications, setNotifications] = useState([]);

  const previousStatuses = useRef(null);
  const customerIdRef = useRef(null);

  // =====================================
  // INITIAL LOAD AND AUTOMATIC REFRESH
  // =====================================

  useEffect(() => {
    const savedCount = sessionStorage.getItem("cartCount");

    if (savedCount !== null) {
      setCartCount(Number(savedCount) || 0);
    }

    fetchOrders(true);
    fetchBasketCount();

    const interval = setInterval(() => {
      fetchOrders(false);
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  // =====================================
  // FETCH CURRENT ORDERS AND NOTIFICATIONS
  // =====================================

  async function fetchOrders(showLoading = true) {
    try {
      if (showLoading) {
        setLoading(true);
      }

      setError("");

      const response = await fetch("/api/customer/order", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load orders.");
      }

      // Update customer profile
      const currentCustomer = data.customer;

      if (currentCustomer?.id) {
        const customerId = String(currentCustomer.id);

        setCustomer(currentCustomer);

        // Load customer-specific notification data
        if (customerIdRef.current !== customerId) {
          customerIdRef.current = customerId;
          previousStatuses.current = null;

          const savedNotifications = localStorage.getItem(
            getNotificationKey(customerId)
          );

          try {
            setNotifications(
              savedNotifications ? JSON.parse(savedNotifications) : []
            );
          } catch {
            setNotifications([]);
          }
        }

        // Get current order statuses
        const currentStatuses = {};

        for (const order of data.orders || []) {
          currentStatuses[String(order.id)] = {
            status: order.order_status,
            orderNumber: order.order_number,
            shopName: order.shop_name || "Restaurant",
          };
        }

        const statusStorageKey = getOrderStatusKey(customerId);

        let oldStatuses = previousStatuses.current;

        if (!oldStatuses) {
          try {
            const savedStatuses = localStorage.getItem(statusStorageKey);
            oldStatuses = savedStatuses
              ? JSON.parse(savedStatuses)
              : null;
          } catch {
            oldStatuses = null;
          }
        }

        // First visit: save existing statuses as baseline.
        // Do not create notifications for old orders.
        if (!oldStatuses) {
          previousStatuses.current = currentStatuses;

          localStorage.setItem(
            statusStorageKey,
            JSON.stringify(currentStatuses)
          );
        } else {
          const newNotifications = [];

          for (const orderId of Object.keys(currentStatuses)) {
            const currentOrder = currentStatuses[orderId];
            const previousOrder = oldStatuses[orderId];

            if (
              previousOrder &&
              previousOrder.status !== currentOrder.status &&
              NOTIFICATION_STATUSES.includes(currentOrder.status)
            ) {
              const notificationId = `${orderId}-${currentOrder.status}`;

              newNotifications.push({
                id: notificationId,
                orderId,
                orderNumber: currentOrder.orderNumber,
                shopName: currentOrder.shopName,
                status: currentOrder.status,
                message: getNotificationMessage(currentOrder.status),
                date: new Date().toISOString(),
                read: false,
              });
            }
          }

          previousStatuses.current = currentStatuses;

          localStorage.setItem(
            statusStorageKey,
            JSON.stringify(currentStatuses)
          );

          if (newNotifications.length > 0) {
            setNotifications((previous) => {
              const existingIds = new Set(
                previous.map((item) => item.id)
              );

              const uniqueNotifications = newNotifications.filter(
                (item) => !existingIds.has(item.id)
              );

              const updated = [
                ...uniqueNotifications,
                ...previous,
              ];

              localStorage.setItem(
                getNotificationKey(customerId),
                JSON.stringify(updated)
              );

              return updated;
            });
          }
        }
      }

      // Only show Pending and Confirmed orders on this page.
      // Completed and Cancelled orders remain in History.
      const activeOrders = (data.orders || []).filter(
        (order) =>
          order.order_status === "Pending" ||
          order.order_status === "Confirmed"
      );

      setOrders(activeOrders);

    } catch (err) {
      console.error("Fetch current orders error:", err);

      if (showLoading || orders.length === 0) {
        setError(err.message || "Something went wrong.");
      }

    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }

  // =====================================
  // FETCH BASKET COUNT
  // =====================================

  async function fetchBasketCount() {
    try {
      const response = await fetch("/api/customer/basket", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load basket.");
      }

      const count = (data.items || []).reduce(
        (sum, item) => sum + Number(item.quantity || 0),
        0
      );

      setCartCount(count);

      sessionStorage.setItem("cartCount", String(count));

    } catch (err) {
      console.error("Basket count error:", err);
    }
  }

  // =====================================
  // FILTER ORDERS
  // =====================================

  const filteredOrders = orders.filter((order) => {
    return filter === "All" || order.order_status === filter;
  });

  // =====================================
  // FORMAT PRICE AND DATE
  // =====================================

  const formatPrice = (price) =>
    `฿${Number(price || 0).toFixed(2)}`;

  const formatDate = (date) => {
    if (!date) return "Not available";

    return new Date(date).toLocaleString("en-TH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  // =====================================
  // ORDER STATUS STYLE
  // =====================================

  function getStatusClass(status) {
    switch (status) {
      case "Pending":
        return "pending";

      case "Confirmed":
        return "confirmed";

      default:
        return "";
    }
  }

  // =====================================
  // ORDER STATISTICS
  // =====================================

  const pendingCount = orders.filter(
    (order) => order.order_status === "Pending"
  ).length;

  const confirmedCount = orders.filter(
    (order) => order.order_status === "Confirmed"
  ).length;

  // =====================================
  // NOTIFICATION FUNCTIONS
  // =====================================

  const unreadCount = notifications.filter(
    (item) => !item.read
  ).length;

  function saveNotifications(updatedNotifications) {
    setNotifications(updatedNotifications);

    const customerId = customerIdRef.current;

    if (customerId) {
      localStorage.setItem(
        getNotificationKey(customerId),
        JSON.stringify(updatedNotifications)
      );
    }
  }

  function markNotificationRead(notificationId) {
    const updated = notifications.map((item) =>
      item.id === notificationId
        ? { ...item, read: true }
        : item
    );

    saveNotifications(updated);
  }

  function clearNotifications() {
    saveNotifications([]);
  }

  // =====================================
  // PROFILE FUNCTIONS
  // =====================================

  function resetPasswordFields() {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmNewPassword("");
  }

  function openProfile() {
    setShowNotifications(false);
    setShowProfile((previous) => !previous);

    setEditingProfile(false);
    setProfileMessage("");
    setProfileError("");

    resetPasswordFields();

    if (customer) {
      setProfileUsername(customer.username || "");
      setProfileEmail(customer.email || "");
    }
  }

  function startEditingProfile() {
    setProfileUsername(customer?.username || "");
    setProfileEmail(customer?.email || "");

    resetPasswordFields();

    setProfileError("");
    setProfileMessage("");

    setEditingProfile(true);
  }

  function cancelEditingProfile() {
    setEditingProfile(false);

    setProfileUsername(customer?.username || "");
    setProfileEmail(customer?.email || "");

    resetPasswordFields();

    setProfileError("");
  }

  async function saveProfile(event) {
    event.preventDefault();

    if (!profileUsername.trim() || !profileEmail.trim()) {
      setProfileError("Username and email are required.");
      return;
    }

    const changingPassword =
      currentPassword || newPassword || confirmNewPassword;

    if (changingPassword) {
      if (!currentPassword) {
        setProfileError("Please enter your current password.");
        return;
      }

      if (!newPassword) {
        setProfileError("Please enter your new password.");
        return;
      }

      if (!confirmNewPassword) {
        setProfileError("Please confirm your new password.");
        return;
      }

      if (newPassword !== confirmNewPassword) {
        setProfileError("New password and confirmation do not match.");
        return;
      }

      if (newPassword.length < 6) {
        setProfileError("New password must be at least 6 characters.");
        return;
      }

      if (newPassword.length > 255) {
        setProfileError("New password is too long.");
        return;
      }
    }

    try {
      setSavingProfile(true);
      setProfileMessage("");
      setProfileError("");

      const response = await fetch("/api/customer/order", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: profileUsername,
          email: profileEmail,
          currentPassword,
          newPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to update profile.");
      }

      setCustomer(data.customer);

      setProfileUsername(data.customer.username);
      setProfileEmail(data.customer.email);

      resetPasswordFields();

      setEditingProfile(false);
      setProfileMessage("Profile updated successfully.");

    } catch (err) {
      setProfileError(err.message || "Unable to update profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  // =====================================
// CUSTOMER LOGOUT
// =====================================

async function handleLogout() {
  try {
    setLoggingOut(true);
    setLogoutError("");

    const response = await fetch("/api/customer/logout", {
      method: "POST",
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Unable to log out.");
    }

    // Reset customer-related page state.
    setCustomer(null);
    setNotifications([]);
    setCartCount(0);

    sessionStorage.removeItem("cartCount");

    // Stop showing the profile popup.
    setShowProfile(false);

    // Redirect to customer login page.
    window.location.href = "/customer";

  } catch (err) {
    console.error("CUSTOMER LOGOUT ERROR:", err);
    setLogoutError(err.message || "Unable to log out.");
  } finally {
    setLoggingOut(false);
  }
}
  // =====================================
  // RENDER PAGE
  // =====================================

  return (
    <main className="order-page">

      {/* NAVBAR */}
      <nav className="navbar">

        <Link href="/customer/home" className="brand">
          <div className="logo">🍴</div>

          <div className="brand-text">
            <h2>RSU Food Court</h2>
            <span>University Food Pre-Order System</span>
          </div>
        </Link>

        <div className="nav-links">
          <Link href="/customer/home">
            Home
          </Link>

          <Link href="/customer/restaurant">
            Restaurants
          </Link>

          <Link href="/customer/order" className="active">
            My Orders
          </Link>

          <Link href="/customer/history">
            History
          </Link>
        </div>

        <div className="nav-icons">

          {/* BASKET ICON */}

          <Link
            href="/customer/basket"
            className="icon-button"
            title="Basket"
          >
            🛒
            <span className="badge">{cartCount}</span>
          </Link>

          {/* NOTIFICATIONS ICON */}

          <div className="nav-popup-container">
            <button
              type="button"
              className="icon-button"
              title="Notifications"
              aria-label="Notifications"
              onClick={() => {
                setShowProfile(false);
                setShowNotifications((previous) => !previous);
              }}
            >
              ✉

              {unreadCount > 0 && (
                <span className="badge">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="notification-popup">

                <div className="popup-header">
                  <div>
                    <h3>Notifications</h3>

                    <span>
                      {unreadCount} unread notification
                      {unreadCount !== 1 ? "s" : ""}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="popup-close"
                    onClick={() => setShowNotifications(false)}
                    aria-label="Close notifications"
                  >
                    ×
                  </button>
                </div>

                <div className="notification-items">

                  {notifications.length > 0 ? (
                    notifications.map((item) => (
                      <div
                        key={item.id}
                        className={
                          item.read
                            ? "notification-item read"
                            : "notification-item unread"
                        }
                        onClick={() => markNotificationRead(item.id)}
                      >
                        <div className="notification-icon">
                          {item.status === "Confirmed"
                            ? "✓"
                            : item.status === "Completed"
                            ? "🍴"
                            : "✕"}
                        </div>

                        <div className="notification-content">

                          <div className="notification-title-row">
                            <strong>
                              Order {item.status}
                            </strong>

                            {!item.read && (
                              <span className="new-dot"></span>
                            )}
                          </div>

                          <p>{item.message}</p>

                          <span className="notification-order">
                            {item.orderNumber} · {item.shopName}
                          </span>

                          <small>
                            {formatNotificationDate(item.date)}
                          </small>

                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="empty-notifications">
                      <span>✉️</span>
                      <p>No notifications yet.</p>
                    </div>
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
          </div>

          {/* PROFILE ICON */}

          <div className="nav-popup-container">
            <button
              type="button"
              className="icon-button"
              title="My Profile"
              aria-label="My Profile"
              onClick={openProfile}
            >
              👤
            </button>

            {showProfile && (
              <div className="user-popup">

                {/* PROFILE HEADER */}

                <div className="user-popup-top">

                  <div className="large-user-icon">👤</div>

                  <div className="profile-header-info">
                    <span className="profile-header-username">
                      {customer?.username || ""}
                    </span>

                    <span className="profile-header-email">
                      {customer?.email || ""}
                    </span>
                  </div>

                  <div className="profile-header-actions">

                    {!editingProfile && customer && (
                      <button
                        type="button"
                        className="profile-edit-icon"
                        onClick={startEditingProfile}
                        title="Edit Profile"
                        aria-label="Edit Profile"
                      >
                        ✏️
                      </button>
                    )}

                    <button
                      type="button"
                      className="popup-close"
                      onClick={() => setShowProfile(false)}
                      aria-label="Close profile"
                    >
                      ×
                    </button>

                  </div>
                </div>

                {/* PROFILE CONTENT */}

                {customer ? (
                  editingProfile ? (
                    <form
                      className="profile-form"
                      onSubmit={saveProfile}
                    >

                      <label htmlFor="orderProfileUsername">
                        Username
                      </label>

                      <input
                        id="orderProfileUsername"
                        type="text"
                        maxLength={100}
                        value={profileUsername}
                        onChange={(event) =>
                          setProfileUsername(event.target.value)
                        }
                        required
                      />

                      <label htmlFor="orderProfileEmail">
                        Email
                      </label>

                      <input
                        id="orderProfileEmail"
                        type="email"
                        maxLength={255}
                        value={profileEmail}
                        onChange={(event) =>
                          setProfileEmail(event.target.value)
                        }
                        required
                      />

                      {/* CHANGE PASSWORD */}

                      <div className="profile-password-section">

                        <h4>Change Password</h4>

                        <label htmlFor="orderCurrentPassword">
                          Current Password
                        </label>

                        <input
                          id="orderCurrentPassword"
                          type="password"
                          value={currentPassword}
                          onChange={(event) =>
                            setCurrentPassword(event.target.value)
                          }
                          placeholder="Enter current password"
                          autoComplete="current-password"
                        />

                        <label htmlFor="orderNewPassword">
                          New Password
                        </label>

                        <input
                          id="orderNewPassword"
                          type="password"
                          value={newPassword}
                          onChange={(event) =>
                            setNewPassword(event.target.value)
                          }
                          placeholder="Enter new password"
                          autoComplete="new-password"
                        />

                        <label htmlFor="orderConfirmNewPassword">
                          Confirm New Password
                        </label>

                        <input
                          id="orderConfirmNewPassword"
                          type="password"
                          value={confirmNewPassword}
                          onChange={(event) =>
                            setConfirmNewPassword(event.target.value)
                          }
                          placeholder="Confirm new password"
                          autoComplete="new-password"
                        />

                      </div>

                      {profileError && (
                        <p className="profile-error">
                          {profileError}
                        </p>
                      )}

                      <div className="profile-actions">

                        <button
                          type="button"
                          className="profile-cancel-button"
                          disabled={savingProfile}
                          onClick={cancelEditingProfile}
                        >
                          Cancel
                        </button>

                        <button
                          type="submit"
                          className="profile-save-button"
                          disabled={savingProfile}
                        >
                          {savingProfile ? "Saving..." : "Save Changes"}
                        </button>

                      </div>

                    </form>
                  ) : (
                    <div className="profile-view-content">

                      {profileMessage && (
                        <p className="profile-success">
                          {profileMessage}
                        </p>
                      )}

                      <button
                        type="button"
                        className="edit-profile-button"
                        onClick={handleLogout}
                        disabled={loggingOut}
                      >
                        {loggingOut ? "Logging out..." : "Logout"}
                      </button>

                    </div>
                  )
                ) : (
                  <div className="profile-loading">
                    Loading profile...
                  </div>
                )}

              </div>
            )}
          </div>

        </div>
      </nav>

      {/* MAIN CONTENT */}

      <section className="order-content">

        {/* PAGE HEADER */}

        <div className="order-heading">

          <p className="small-title">YOUR CURRENT ORDERS</p>

          <div className="order-title-row">

            <div>
              <h1>My Orders</h1>

              <p className="order-description">
                Track your orders and get ready for pickup.
              </p>
            </div>

            <button
              className="order-refresh-button"
              onClick={() => fetchOrders(true)}
              disabled={loading}
            >
              ↻ Refresh
            </button>

          </div>
        </div>

        {/* ORDER STATISTICS */}

        <div className="order-statistics">

          <div className="order-stat-card">
            <span className="order-stat-icon">📦</span>

            <div>
              <h3>{orders.length}</h3>
              <p>Current Orders</p>
            </div>
          </div>

          <div className="order-stat-card">
            <span className="order-stat-icon">⏳</span>

            <div>
              <h3>{pendingCount}</h3>
              <p>Waiting for Confirmation</p>
            </div>
          </div>

          <div className="order-stat-card">
            <span className="order-stat-icon">✓</span>

            <div>
              <h3>{confirmedCount}</h3>
              <p>Confirmed Orders</p>
            </div>
          </div>

        </div>

        {/* CURRENT ORDERS SECTION */}

        <section className="current-order-section">

          <div className="current-order-toolbar">

            <div>
              <h2>My Orders</h2>

              <p>
                Orders waiting to be picked up.
              </p>
            </div>

            <div className="order-filters">

              {["All", "Pending", "Confirmed"].map((status) => (
                <button
                  key={status}
                  type="button"
                  className={
                    filter === status
                      ? "order-filter active"
                      : "order-filter"
                  }
                  onClick={() => setFilter(status)}
                >
                  {status}
                </button>
              ))}

            </div>

          </div>

          {/* LOADING */}

          {loading && (
            <div className="order-empty">
              <div className="order-spinner"></div>

              <h3>Loading your orders...</h3>

              <p>Please wait a moment.</p>
            </div>
          )}

          {/* ERROR */}

          {!loading && error && (
            <div className="order-empty">

              <div className="order-empty-icon">⚠️</div>

              <h3>Unable to load orders</h3>

              <p>{error}</p>

              <button
                onClick={() => fetchOrders(true)}
                className="order-action-button"
              >
                Try Again
              </button>

            </div>
          )}

          {/* ORDER LIST */}

          {!loading && !error && filteredOrders.length > 0 && (
            <div className="current-order-list">

              {filteredOrders.map((order) => (
                <article
                  className="current-order-card"
                  key={order.id}
                >

                  {/* ORDER HEADER */}

                  <div className="current-order-header">

                    <div>
                      <span className="order-number-label">
                        ORDER NUMBER
                      </span>

                      <h3>{order.order_number}</h3>

                      <p>{formatDate(order.created_at)}</p>
                    </div>

                    <span
                      className={`order-status ${getStatusClass(
                        order.order_status
                      )}`}
                    >
                      {order.order_status}
                    </span>

                  </div>

                  {/* RESTAURANT */}

                  <div className="order-restaurant">

                    <div className="order-restaurant-icon">
                      🏪
                    </div>

                    <div>
                      <strong>
                        {order.shop_name || "Restaurant"}
                      </strong>

                      <p>
                        {order.items?.length || 0} food items
                      </p>
                    </div>

                  </div>

                  {/* ORDER ITEMS */}

                  <div className="current-order-items">

                    <h4>Ordered Items</h4>

                    {(order.items || []).map((item) => (
                      <div
                        className="current-order-item"
                        key={item.id}
                      >

                        <div>
                          <strong>{item.food_name}</strong>

                          <span>
                            {item.quantity} × {formatPrice(item.price)}
                          </span>
                        </div>

                        <strong>
                          {formatPrice(item.subtotal)}
                        </strong>

                      </div>
                    ))}

                  </div>

                  {/* PICKUP TIME */}

                  <div className="order-pickup">

                    <div className="pickup-icon">🕒</div>

                    <div>
                      <span>Estimated Pickup Time</span>

                      <strong>
                        {formatDate(order.pickup_time)}
                      </strong>
                    </div>

                  </div>

                  {/* ORDER FOOTER */}

                  <div className="current-order-footer">

                    <div>
                      <span>Total Amount</span>

                      <strong>
                        {formatPrice(order.total_amount)}
                      </strong>
                    </div>

                    <span className="pickup-reminder">
                      Please collect your order at the restaurant.
                    </span>

                  </div>

                </article>
              ))}

            </div>
          )}

          {/* EMPTY STATE */}

          {!loading && !error && filteredOrders.length === 0 && (
            <div className="order-empty">

              <div className="order-empty-icon">📦</div>

              <h3>
                {orders.length === 0
                  ? "No Current Orders"
                  : "No Orders Found"}
              </h3>

              <p>
                {orders.length === 0
                  ? "You don't have any orders waiting for pickup."
                  : "Try selecting another order status."}
              </p>

              {orders.length === 0 && (
                <Link
                  href="/customer/home"
                  className="order-action-button"
                >
                  Browse Foods
                </Link>
              )}

            </div>
          )}

        </section>

        {/* HISTORY LINK */}

        <div className="order-history-link">

          <div>
            <h3>Looking for your previous orders?</h3>

            <p>
              View all orders you have already picked up.
            </p>
          </div>

          <Link href="/customer/history">
            View Order History →
          </Link>

        </div>

      </section>
    </main>
  );
}
