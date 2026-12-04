
"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import "./Basket.css";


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

  if (Number.isNaN(parsedDate.getTime())) return "";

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

export default function BasketPage() {
  const router = useRouter();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [notes, setNotes] = useState("");
  const [completedOrders, setCompletedOrders] = useState([]);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [totalQuantity, setTotalQuantity] = useState(0);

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
  // INITIAL LOAD
  // =====================================

  useEffect(() => {
    const savedCount = sessionStorage.getItem("cartCount");

    if (savedCount !== null) {
      setTotalQuantity(Number(savedCount) || 0);
    }

    fetchBasket();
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
          throw new Error(data.message || "Unable to load customer orders.");
        }

        const currentCustomer = data.customer;

        if (!currentCustomer?.id) return;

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

        // First visit: save existing statuses without creating old notifications.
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
            newNotifications.push({
              id: `${orderId}-${currentOrder.status}`,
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
  // READ API RESPONSE
  // =====================================

  async function readResponse(response) {
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || "Something went wrong.");
    }

    return data;
  }

  // =====================================
  // UPDATE BASKET COUNT
  // =====================================

  function updateBasketCount(basketItems) {
    const count = (basketItems || []).reduce(
      (total, item) => total + Number(item.quantity || 0),
      0
    );

    setTotalQuantity(count);
    sessionStorage.setItem("cartCount", String(count));
  }

  // =====================================
  // FETCH BASKET
  // =====================================

  async function fetchBasket() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/customer/basket", {
        method: "GET",
        cache: "no-store",
      });

      const data = await readResponse(response);
      const basketItems = data.items || [];

      setItems(basketItems);
      updateBasketCount(basketItems);
    } catch (err) {
      setError(err.message || "Unable to load your basket.");
    } finally {
      setLoading(false);
    }
  }

  // =====================================
  // UPDATE ITEM QUANTITY
  // =====================================

  async function updateQuantity(menuId, quantity) {
    try {
      setError("");
      setMessage("");

      const response = await fetch("/api/customer/basket", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ menuId, quantity }),
      });

      await readResponse(response);
      await fetchBasket();
    } catch (err) {
      setError(err.message || "Unable to update quantity.");
    }
  }

  // =====================================
  // REMOVE ITEM
  // =====================================

  async function removeItem(menuId) {
    try {
      setError("");
      setMessage("");

      const response = await fetch(
        `/api/customer/basket?menuId=${encodeURIComponent(menuId)}`,
        { method: "DELETE" }
      );

      await readResponse(response);
      await fetchBasket();
    } catch (err) {
      setError(err.message || "Unable to remove this item.");
    }
  }

  // =====================================
  // GROUP ITEMS BY RESTAURANT
  // =====================================

  const groupedItems = items.reduce((groups, item) => {
    const vendorId = item.vendor_id;

    if (!groups[vendorId]) {
      groups[vendorId] = {
        vendorId,
        shopName: item.shop_name,
        items: [],
      };
    }

    groups[vendorId].items.push(item);

    return groups;
  }, {});

  const vendorGroups = Object.values(groupedItems);

  // =====================================
  // CALCULATE TOTAL AMOUNT
  // =====================================

  const totalAmount = items.reduce(
    (total, item) =>
      total +
      Number(item.price || 0) * Number(item.quantity || 0),
    0
  );

  // =====================================
  // PLACE ORDER
  // =====================================

  async function placeOrder() {
    if (items.length === 0) {
      setError("Your basket is empty.");
      return;
    }

    const unavailableItem = items.find(
      (item) => Number(item.available) !== 1
    );

    if (unavailableItem) {
      setError(
        `${unavailableItem.food_name} is unavailable. Please remove it before checkout.`
      );
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to place your order?"
    );

    if (!confirmed) return;

    try {
      setProcessing(true);
      setError("");
      setMessage("");

      const response = await fetch("/api/customer/order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ notes }),
      });

      const data = await readResponse(response);

      setCompletedOrders(data.orders || []);
      setItems([]);
      setTotalQuantity(0);

      sessionStorage.setItem("cartCount", "0");

      setNotes("");
      setOrderPlaced(true);

      setMessage(
        data.message || "Your order has been placed successfully."
      );
    } catch (err) {
      setError(err.message || "Unable to place your order.");
    } finally {
      setProcessing(false);
    }
  }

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
      credentials: "include",
      cache: "no-store",
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || "Unable to log out.");
    }

    // Clear customer information
    setCustomer(null);
    setNotifications([]);
    setTotalQuantity(0);

    // Clear saved login and basket information
    localStorage.removeItem("user");
    sessionStorage.removeItem("cartCount");

    // Close profile popup
    setShowProfile(false);

    // Return to customer login page
    router.replace("/customer");
    router.refresh();

  } catch (err) {
    console.error("Customer logout error:", err);
    setLogoutError(err.message || "Unable to log out.");
  } finally {
    setLoggingOut(false);
  }
}


  // =====================================
  // FORMAT PRICE AND DATE
  // =====================================

  function formatPrice(value) {
    return `฿${Number(value || 0).toFixed(2)}`;
  }

  function formatDate(value) {
    if (!value) return "Not available";

    const date = new Date(String(value).replace(" ", "T"));

    if (Number.isNaN(date.getTime())) return String(value);

    return date.toLocaleString("en-TH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function isValidImage(image) {
    return (
      typeof image === "string" &&
      /^https?:\/\//i.test(image)
    );
  }

  // =====================================
  // RENDER PAGE
  // =====================================

  return (
    <main className="basket-page">

      {/* NAVBAR */}
      <nav className="basket-navbar">

        <Link href="/customer/home" className="basket-brand">
          <div className="basket-logo">🍴</div>

          <div>
            <h2>RSU Food Court</h2>
            <span>University Food Pre-Order System</span>
          </div>
        </Link>

        <div className="basket-nav-links">
          <Link href="/customer/home">Home</Link>
          <Link href="/customer/restaurant">Restaurants</Link>
          <Link href="/customer/order">My Orders</Link>
          <Link href="/customer/history">History</Link>
        </div>

        <div className="basket-nav-icons">

          {/* BASKET ICON */}
          <Link
            href="/customer/basket"
            className="basket-icon-button"
            title="Basket"
            aria-label={`Basket with ${totalQuantity} items`}
          >
            🛒
            <span className="badge">{totalQuantity}</span>
          </Link>

          {/* NOTIFICATIONS */}
          <div className="nav-popup-container">
            <button
              type="button"
              className="basket-icon-button"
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
                            <strong>Order {item.status}</strong>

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
              className="basket-icon-button"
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
                      <label htmlFor="basketProfileUsername">
                        Username
                      </label>

                      <input
                        id="basketProfileUsername"
                        type="text"
                        maxLength={100}
                        value={profileUsername}
                        onChange={(event) =>
                          setProfileUsername(event.target.value)
                        }
                        required
                      />

                      <label htmlFor="basketProfileEmail">
                        Email
                      </label>

                      <input
                        id="basketProfileEmail"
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

                        <label htmlFor="basketCurrentPassword">
                          Current Password
                        </label>

                        <input
                          id="basketCurrentPassword"
                          type="password"
                          value={currentPassword}
                          onChange={(event) =>
                            setCurrentPassword(event.target.value)
                          }
                          placeholder="Enter current password"
                          autoComplete="current-password"
                        />

                        <label htmlFor="basketNewPassword">
                          New Password
                        </label>

                        <input
                          id="basketNewPassword"
                          type="password"
                          value={newPassword}
                          onChange={(event) =>
                            setNewPassword(event.target.value)
                          }
                          placeholder="Enter new password"
                          autoComplete="new-password"
                        />

                        <label htmlFor="basketConfirmNewPassword">
                          Confirm New Password
                        </label>

                        <input
                          id="basketConfirmNewPassword"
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

      <section className="basket-content">

        {/* PAGE HEADER */}
        <div className="basket-heading">
          <p className="basket-small-title">YOUR SELECTION</p>
          <h1>My Basket</h1>
          <p>
            Review your food items before placing your order.
          </p>
        </div>

        {/* ERROR */}
        {error && (
          <div className="basket-alert error" role="alert">
            {error}
          </div>
        )}

        {/* ORDER SUCCESS */}
        {orderPlaced && (
          <div className="order-success">

            <div className="success-icon">✓</div>

            <h2>Order Placed Successfully!</h2>

            <p>{message}</p>

            <p className="success-description">
              Your order has been sent to the restaurants.
            </p>

            {completedOrders.length > 0 && (
              <div className="completed-order-list">
                {completedOrders.map((order) => (
                  <div className="completed-order" key={order.id}>
                    <div className="completed-order-header">
                      <strong>{order.order_number}</strong>
                      <span>{formatPrice(order.total_amount)}</span>
                    </div>

                    <p>
                      Pickup time: {formatDate(order.pickup_time)}
                    </p>

                    <small>
                      Status: {order.order_status || "Pending"}
                    </small>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              className="place-order-button"
              onClick={() => router.push("/customer/order")}
            >
              View My Orders →
            </button>

            <button
              type="button"
              className="continue-shopping"
              onClick={() => router.push("/customer/home")}
            >
              Continue Shopping
            </button>
          </div>
        )}

        {/* LOADING / EMPTY / BASKET */}
        {loading ? (
          <div className="basket-empty">
            <h3>Loading your basket...</h3>
            <p>Please wait.</p>
          </div>
        ) : orderPlaced ? null : items.length === 0 ? (
          <div className="basket-empty">
            <div className="empty-basket-icon">🛒</div>

            <h2>Your basket is empty</h2>

            <p>
              Add your favorite food to start ordering.
            </p>

            <Link
              href="/customer/home"
              className="continue-shopping-link"
            >
              Browse Food
            </Link>
          </div>
        ) : (
          <div className="basket-layout">

            {/* BASKET ITEMS */}
            <div className="basket-items-section">

              <div className="basket-section-heading">
                <h2>Basket Items</h2>
                <span>{totalQuantity} items</span>
              </div>

              {vendorGroups.map((group) => {
                const vendorTotal = group.items.reduce(
                  (total, item) =>
                    total +
                    Number(item.price || 0) *
                      Number(item.quantity || 0),
                  0
                );

                return (
                  <section
                    className="vendor-basket"
                    key={group.vendorId}
                  >
                    <div className="vendor-basket-heading">
                      <div>
                        <span>🏪</span>
                        <h3>{group.shopName}</h3>
                      </div>

                      <span>
                        {group.items.length} food items
                      </span>
                    </div>

                    {group.items.map((item) => (
                      <article
                        className="basket-item"
                        key={item.menu_id}
                      >
                        <div className="basket-item-image">
                          {isValidImage(item.image) ? (
                            <img
                              src={item.image}
                              alt={item.food_name}
                            />
                          ) : (
                            <span>{item.image || "🍽️"}</span>
                          )}
                        </div>

                        <div className="basket-item-info">
                          <h4>{item.food_name}</h4>
                          <p>{item.category}</p>

                          <strong>
                            {formatPrice(item.price)}
                          </strong>

                          {Number(item.available) !== 1 && (
                            <small className="unavailable-label">
                              Currently unavailable
                            </small>
                          )}
                        </div>

                        <div className="basket-item-actions">

                          <div className="quantity-control">
                            <button
                              type="button"
                              aria-label={`Decrease quantity of ${item.food_name}`}
                              disabled={
                                processing ||
                                Number(item.quantity) <= 1
                              }
                              onClick={() =>
                                updateQuantity(
                                  item.menu_id,
                                  Number(item.quantity) - 1
                                )
                              }
                            >
                              −
                            </button>

                            <span>{item.quantity}</span>

                            <button
                              type="button"
                              aria-label={`Increase quantity of ${item.food_name}`}
                              disabled={
                                processing ||
                                Number(item.quantity) >= 99
                              }
                              onClick={() =>
                                updateQuantity(
                                  item.menu_id,
                                  Number(item.quantity) + 1
                                )
                              }
                            >
                              +
                            </button>
                          </div>

                          <strong className="item-subtotal">
                            {formatPrice(
                              Number(item.price) *
                                Number(item.quantity)
                            )}
                          </strong>

                          <button
                            type="button"
                            className="remove-item"
                            disabled={processing}
                            onClick={() => removeItem(item.menu_id)}
                          >
                            Remove
                          </button>
                        </div>
                      </article>
                    ))}

                    <div className="vendor-subtotal">
                      <span>Restaurant subtotal</span>
                      <strong>{formatPrice(vendorTotal)}</strong>
                    </div>
                  </section>
                );
              })}

              <Link
                href="/customer/home"
                className="back-shopping"
              >
                ← Continue Shopping
              </Link>
            </div>

            {/* ORDER SUMMARY */}
            <aside className="basket-summary">

              <h2>Order Summary</h2>

              <div className="summary-row">
                <span>Total food items</span>
                <strong>{totalQuantity}</strong>
              </div>

              <div className="summary-row">
                <span>Number of restaurants</span>
                <strong>{vendorGroups.length}</strong>
              </div>

              <div className="summary-divider" />

              <div className="summary-total">
                <span>Total Amount</span>
                <strong>{formatPrice(totalAmount)}</strong>
              </div>

              <div className="pickup-information">
                <span>⏰</span>

                <div>
                  <strong>Automatic Pickup Time</strong>
                  <p>
                    Your pickup time will be 30 minutes after placing
                    your order.
                  </p>
                </div>
              </div>

              <label
                className="notes-label"
                htmlFor="order-notes"
              >
                Order Notes (Optional)
              </label>

              <textarea
                id="order-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Any special instructions..."
                rows={3}
                maxLength={500}
                disabled={processing}
              />

              <button
                type="button"
                className="place-order-button"
                onClick={placeOrder}
                disabled={processing || items.length === 0}
              >
                {processing ? "Placing Order..." : "Place Order"}
              </button>
            </aside>
          </div>
        )}
      </section>
    </main>
  );
}
