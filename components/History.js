
"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import "./History.css";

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

export default function HistoryPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cartCount, setCartCount] = useState(0);

  // DATE FILTER
  const [selectedDate, setSelectedDate] = useState("");

  // CUSTOMER PROFILE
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

  // POPUPS
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  // NOTIFICATIONS
  const [notifications, setNotifications] = useState([]);

  const previousStatuses = useRef(null);
  const customerIdRef = useRef(null);

  // =====================================
  // INITIAL LOAD AND AUTO REFRESH
  // =====================================

  useEffect(() => {
    const savedCount = sessionStorage.getItem("cartCount");

    if (savedCount !== null) {
      setCartCount(Number(savedCount) || 0);
    }

    fetchHistory(true);
    fetchBasketCount();

    const interval = setInterval(() => {
      fetchHistory(false);
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  // =====================================
  // CUSTOMER ORDERS AND NOTIFICATIONS
  // =====================================

  useEffect(() => {
    let interval;

    async function loadCustomerOrders() {
      try {
        const response = await fetch("/api/customer/order", {
          method: "GET",
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Unable to load customer orders."
          );
        }

        const currentCustomer = data.customer;

        if (!currentCustomer?.id) {
          return;
        }

        const customerId = String(currentCustomer.id);

        setCustomer(currentCustomer);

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
        if (!oldStatuses) {
          previousStatuses.current = currentStatuses;

          localStorage.setItem(
            statusStorageKey,
            JSON.stringify(currentStatuses)
          );

          return;
        }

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
      } catch (err) {
        console.error("Customer notification error:", err);
      }
    }

    loadCustomerOrders();

    interval = setInterval(loadCustomerOrders, 5000);

    return () => clearInterval(interval);
  }, []);

  // =====================================
  // FETCH COMPLETED ORDER HISTORY
  // =====================================

  const fetchHistory = async (showLoading = true) => {
    try {
      if (showLoading) {
        setLoading(true);
      }

      setError("");

      const response = await fetch("/api/customer/history", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load order history."
        );
      }

      const completedOrders = (data.orders || []).filter(
        (order) => order.order_status === "Completed"
      );

      setOrders(completedOrders);

    } catch (err) {
      console.error("Fetch history error:", err);

      if (showLoading || orders.length === 0) {
        setError(err.message || "Something went wrong.");
      }

    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  // =====================================
  // FETCH BASKET COUNT
  // =====================================

  const fetchBasketCount = async () => {
    try {
      const response = await fetch("/api/customer/basket", {
        credentials: "include",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to load basket."
        );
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
  };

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
        throw new Error(
          data.message || "Unable to update profile."
        );
      }

      setCustomer(data.customer);
      setProfileUsername(data.customer.username);
      setProfileEmail(data.customer.email);

      resetPasswordFields();

      setEditingProfile(false);
      setProfileMessage("Profile updated successfully.");

    } catch (err) {
      setProfileError(
        err.message || "Unable to update profile."
      );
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

      setCustomer(null);
      setNotifications([]);
      setCartCount(0);

      sessionStorage.removeItem("cartCount");

      setShowProfile(false);

      window.location.href = "/customer";

    } catch (err) {
      console.error("CUSTOMER LOGOUT ERROR:", err);
      setLogoutError(err.message || "Unable to log out.");
    } finally {
      setLoggingOut(false);
    }
  }

  // =====================================
  // FORMAT PRICE AND DATE
  // =====================================

  const formatPrice = (price) => {
    return `฿${Number(price || 0).toFixed(2)}`;
  };

  const formatDate = (date) => {
    if (!date) return "N/A";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "N/A";
    }

    return parsedDate.toLocaleString("en-TH", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Bangkok",
    });
  };

  // =====================================
  // FILTER ORDERS BY DATE
  // =====================================

  const filteredOrders = selectedDate
    ? orders.filter((order) => {
        if (!order.created_at) return false;

        const orderDate = new Date(order.created_at);

        if (Number.isNaN(orderDate.getTime())) return false;

        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Bangkok",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).formatToParts(orderDate);

        const values = {};

        parts.forEach((part) => {
          if (part.type !== "literal") {
            values[part.type] = part.value;
          }
        });

        const formattedOrderDate =
          `${values.year}-${values.month}-${values.day}`;

        return formattedOrderDate === selectedDate;
      })
    : orders;

  // =====================================
  // RENDER PAGE
  // =====================================

  return (
    <div className="history-page">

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
          <Link href="/customer/home">Home</Link>
          <Link href="/customer/restaurant">Restaurants</Link>
          <Link href="/customer/order">My Orders</Link>
          <Link href="/customer/history" className="active">
            History
          </Link>
        </div>

        {/* NAV ICONS */}

        <div className="nav-icons">

          {/* BASKET */}

          <Link
            href="/customer/basket"
            className="icon-button"
            title="Basket"
          >
            🛒
            <span className="badge">{cartCount}</span>
          </Link>

          {/* NOTIFICATIONS */}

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

          {/* PROFILE */}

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

                {customer ? (
                  editingProfile ? (
                    <form
                      className="profile-form"
                      onSubmit={saveProfile}
                    >

                      <label htmlFor="profileUsername">
                        Username
                      </label>

                      <input
                        id="profileUsername"
                        type="text"
                        maxLength={100}
                        value={profileUsername}
                        onChange={(event) =>
                          setProfileUsername(event.target.value)
                        }
                        required
                      />

                      <label htmlFor="profileEmail">
                        Email
                      </label>

                      <input
                        id="profileEmail"
                        type="email"
                        maxLength={255}
                        value={profileEmail}
                        onChange={(event) =>
                          setProfileEmail(event.target.value)
                        }
                        required
                      />

                      <div className="profile-password-section">

                        <h4>Change Password</h4>

                        <label htmlFor="currentPassword">
                          Current Password
                        </label>

                        <input
                          id="currentPassword"
                          type="password"
                          value={currentPassword}
                          onChange={(event) =>
                            setCurrentPassword(event.target.value)
                          }
                          placeholder="Enter current password"
                          autoComplete="current-password"
                        />

                        <label htmlFor="newPassword">
                          New Password
                        </label>

                        <input
                          id="newPassword"
                          type="password"
                          value={newPassword}
                          onChange={(event) =>
                            setNewPassword(event.target.value)
                          }
                          placeholder="Enter new password"
                          autoComplete="new-password"
                        />

                        <label htmlFor="confirmNewPassword">
                          Confirm New Password
                        </label>

                        <input
                          id="confirmNewPassword"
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

                      {logoutError && (
                        <p className="profile-error">
                          {logoutError}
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

      <main className="history-content">

        {/* HEADER */}

        <section className="history-welcome">

          <p className="history-small-title">
            YOUR PREVIOUS ORDERS
          </p>

          <div className="history-title-row">

            <div>
              <h1>Order History</h1>

              <p className="history-description">
                All your delicious moments in one place.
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

        </section>

        {/* SUMMARY */}

        <section className="history-summary">

          <div className="history-summary-card">

            <div className="history-summary-icon">📦</div>

            <div>
              <p>Total Completed Orders</p>
              <h2>{filteredOrders.length}</h2>
            </div>

          </div>

          <div className="history-summary-card">

            <div className="history-summary-icon">✓</div>

            <div>
              <p>Order Status</p>
              <h2>Picked Up</h2>
            </div>

          </div>

        </section>

        {/* LOADING */}

        {loading && (
          <div className="history-state">
            <div className="history-spinner"></div>
            <p>Loading your order history...</p>
          </div>
        )}

        {/* ERROR */}

        {!loading && error && (
          <div className="history-state history-error">

            <div className="history-state-icon">⚠️</div>

            <h3>Unable to load history</h3>

            <p>{error}</p>

            <button onClick={() => fetchHistory(true)}>
              Try Again
            </button>

          </div>
        )}

        {/* EMPTY */}

        {!loading && !error && filteredOrders.length === 0 && (
          <div className="history-state">

            <div className="history-state-icon">🧾</div>

            <h2>
              {selectedDate
                ? "No Orders Found on This Date"
                : "No Order History Yet"}
            </h2>

            <p>
              {selectedDate
                ? "You don't have any orders on the selected date. Try another date or clear date filter."
                : "Your picked-up orders will appear here."}
            </p>

            {selectedDate ? (
              <button
                type="button"
                className="history-clear-empty-button"
                onClick={() => setSelectedDate("")}
              >
                Clear
              </button>
            ) : (
              <Link
                href="/customer/home"
                className="history-shop-button"
              >
                Browse Foods
              </Link>
            )}

          </div>
        )}

        {/* COMPLETED ORDER DETAILS - LARGE SCROLLABLE CONTAINER */}

        {!loading && !error && filteredOrders.length > 0 && (
          <section className="history-orders-section">

            <div className="history-section-header">

              <div>
                <h2>Completed Orders</h2>

                <p className="history-container-description">
                  View all your previous completed orders.
                </p>
              </div>

              <span>
                {filteredOrders.length} orders
              </span>

            </div>

            <div className="history-order-list">

              {filteredOrders.map((order) => (
                <article
                  className="history-order-card"
                  key={order.id}
                >

                  {/* CARD HEADER */}

                  <div className="history-card-header">

                    <div className="history-restaurant">

                      <div className="history-restaurant-icon">
                        🍽️
                      </div>

                      <div>
                        <h3>
                          {order.shop_name || "Restaurant"}
                        </h3>

                        <span>
                          Order #{order.order_number}
                        </span>
                      </div>

                    </div>

                    <span className="history-status">
                      ✓ Picked Up
                    </span>

                  </div>

                  {/* ORDER DETAILS */}

                  <div className="history-details">

                    <div className="history-detail-item">
                      <span>Order Date</span>

                      <strong>
                        {formatDate(order.created_at)}
                      </strong>
                    </div>

                    <div className="history-detail-item">
                      <span>Pickup Time</span>

                      <strong>
                        {formatDate(order.pickup_time)}
                      </strong>
                    </div>

                  </div>

                  {/* FOOD ITEMS */}

                  <div className="history-food-section">

                    <h4>Ordered Items</h4>

                    {(order.items || []).map((item) => (
                      <div
                        className="history-food-item"
                        key={item.id}
                      >

                        <div className="history-food-info">

                          <span className="history-food-name">
                            {item.food_name}
                          </span>

                          <span className="history-food-quantity">
                            {item.quantity} × {formatPrice(item.price)}
                          </span>

                        </div>

                        <strong>
                          {formatPrice(item.subtotal)}
                        </strong>

                      </div>
                    ))}

                  </div>

                  {/* TOTAL */}

                  <div className="history-card-footer">

                    <div>
                      <span>Total Amount</span>

                      <strong>
                        {formatPrice(order.total_amount)}
                      </strong>
                    </div>

                    <span className="history-completed-text">
                      Successfully Completed
                    </span>

                  </div>

                </article>
              ))}

            </div>

          </section>
        )}

      </main>
    </div>
  );
}
