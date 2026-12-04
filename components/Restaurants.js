
"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import "./Restaurants.css";

// =====================================
// NOTIFICATION HELPERS
// =====================================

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

export default function RestaurantsPage() {
  // =====================================
  // RESTAURANTS
  // =====================================

  const [restaurants, setRestaurants] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [cartCount, setCartCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
  // INITIAL LOAD
  // =====================================

  useEffect(() => {
    const savedCount = sessionStorage.getItem("cartCount");

    if (savedCount !== null) {
      setCartCount(Number(savedCount) || 0);
    }

    fetchRestaurants();
    fetchBasketCount();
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

        if (!currentCustomer?.id) return;

        const customerId = String(currentCustomer.id);

        setCustomer(currentCustomer);

        // Load customer-specific notifications
        if (customerIdRef.current !== customerId) {
          customerIdRef.current = customerId;
          previousStatuses.current = null;

          const savedNotifications = localStorage.getItem(
            getNotificationKey(customerId)
          );

          try {
            setNotifications(
              savedNotifications
                ? JSON.parse(savedNotifications)
                : []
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
            const savedStatuses = localStorage.getItem(
              statusStorageKey
            );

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
  // LOAD RESTAURANTS
  // =====================================

  async function fetchRestaurants() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/customer/restaurant", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to load restaurants."
        );
      }

      setRestaurants(data.restaurants || []);
    } catch (err) {
      console.error("Restaurant loading error:", err);
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  // =====================================
  // LOAD BASKET COUNT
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
    setLogoutError("");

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

    // Validate password fields only when changing password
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
        setProfileError(
          "New password and confirmation do not match."
        );
        return;
      }

      if (newPassword.length < 6) {
        setProfileError(
          "New password must be at least 6 characters."
        );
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
  // RESTAURANT FILTER
  // =====================================

  const filteredRestaurants = restaurants.filter((restaurant) => {
    const searchText = search.trim().toLowerCase();

    const shopName = (restaurant.shop_name || "").toLowerCase();
    const building = (restaurant.building || "").toLowerCase();

    const matchSearch =
      shopName.includes(searchText) ||
      building.includes(searchText);

    const isOpen = Number(restaurant.store_open) === 1;

    const matchFilter =
      filter === "All" ||
      (filter === "Open" && isOpen) ||
      (filter === "Closed" && !isOpen);

    return matchSearch && matchFilter;
  });

  // =====================================
  // SORT RESTAURANTS ALPHABETICALLY (A-Z)
  // =====================================

  const sortedRestaurants = [...filteredRestaurants].sort(
    (a, b) =>
      (a.shop_name || "").localeCompare(
        b.shop_name || "",
        undefined,
        { sensitivity: "base" }
      )
  );

  // =====================================
  // RESTAURANT STATISTICS
  // =====================================

  const openCount = restaurants.filter(
    (restaurant) => Number(restaurant.store_open) === 1
  ).length;

  const closedCount = restaurants.length - openCount;

  // =====================================
  // RENDER
  // =====================================

  return (
    <main className="restaurants-page">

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

          <Link href="/customer/restaurant" className="active">
            Restaurants
          </Link>

          <Link href="/customer/order">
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
                        onClick={() =>
                          markNotificationRead(item.id)
                        }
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
                      <label htmlFor="restaurantProfileUsername">
                        Username
                      </label>

                      <input
                        id="restaurantProfileUsername"
                        type="text"
                        maxLength={100}
                        value={profileUsername}
                        onChange={(event) =>
                          setProfileUsername(event.target.value)
                        }
                        required
                      />

                      <label htmlFor="restaurantProfileEmail">
                        Email
                      </label>

                      <input
                        id="restaurantProfileEmail"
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

                        <label htmlFor="restaurantCurrentPassword">
                          Current Password
                        </label>

                        <input
                          id="restaurantCurrentPassword"
                          type="password"
                          value={currentPassword}
                          onChange={(event) =>
                            setCurrentPassword(event.target.value)
                          }
                          placeholder="Enter current password"
                          autoComplete="current-password"
                        />

                        <label htmlFor="restaurantNewPassword">
                          New Password
                        </label>

                        <input
                          id="restaurantNewPassword"
                          type="password"
                          value={newPassword}
                          onChange={(event) =>
                            setNewPassword(event.target.value)
                          }
                          placeholder="Enter new password"
                          autoComplete="new-password"
                        />

                        <label htmlFor="restaurantConfirmNewPassword">
                          Confirm New Password
                        </label>

                        <input
                          id="restaurantConfirmNewPassword"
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
                          {savingProfile
                            ? "Saving..."
                            : "Save Changes"}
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

      {/* =====================================
          RESTAURANT CONTENT
      ===================================== */}

      <section className="restaurants-content">

        <div className="restaurant-welcome">
          <p className="small-title">
            EXPLORE RSU FOOD COURT
          </p>

          <h1>Discover Restaurants</h1>

          <p className="description">
            Find your favorite restaurants and explore delicious food around you.
          </p>
        </div>

        {/* RESTAURANT STATISTICS */}

        <div className="restaurant-stats">

          <div className="stat-card">
            <div className="stat-icon">🏪</div>
            <div>
              <h3>{restaurants.length}</h3>
              <p>Total Restaurants</p>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">🟢</div>
            <div>
              <h3>{openCount}</h3>
              <p>Currently Open</p>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">🔴</div>
            <div>
              <h3>{closedCount}</h3>
              <p>Currently Closed</p>
            </div>
          </div>

        </div>

        {/* SEARCH */}

        <div className="restaurant-search">
          <span>🔍</span>

          <input
            type="text"
            placeholder="Search restaurant or building..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
            >
              ✕
            </button>
          )}
        </div>

        {/* =====================================
            LARGE RESTAURANT CONTAINER
        ===================================== */}

        <section className="restaurant-list-section">

          <div className="restaurant-container">

            {/* CONTAINER HEADER */}

            <div className="restaurant-section-header">

              <div>
                <h2>All Restaurants</h2>
                <p>
                  Find a place to enjoy your favorite food.
                </p>
              </div>

              <div className="restaurant-header-actions">
                <div className="restaurant-filters">
                  {["All", "Open", "Closed"].map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={
                        filter === item
                          ? "restaurant-filter active"
                          : "restaurant-filter"
                      }
                      onClick={() => setFilter(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="restaurant-view-all"
                  onClick={() => {
                    setSearch("");
                    setFilter("All");
                  }}
                >
                  View All →
                </button>
              </div>

            </div>

            {/* RESTAURANT CONTENT */}

            {loading ? (
              <div className="restaurant-empty">
                <h3>Loading restaurants...</h3>
                <p>Please wait.</p>
              </div>
            ) : error ? (
              <div className="restaurant-empty">
                <h3>Unable to load restaurants</h3>
                <p>{error}</p>

                <button
                  type="button"
                  onClick={fetchRestaurants}
                  className="retry-button"
                >
                  Try Again
                </button>
              </div>
            ) : sortedRestaurants.length > 0 ? (

              <div className="restaurant-scroll-container">

                <div className="restaurant-grid">

                  {sortedRestaurants.map((restaurant) => {
                    const isOpen =
                      Number(restaurant.store_open) === 1;

                    return (
                      <article
                        className="restaurant-card"
                        key={restaurant.id}
                      >
                        <div className="restaurant-image">

                          <div className="restaurant-image-icon">
                            🏪
                          </div>

                          <span
                            className={
                              isOpen
                                ? "restaurant-status open"
                                : "restaurant-status closed"
                            }
                          >
                            <span className="status-dot"></span>
                            {isOpen ? "Open" : "Closed"}
                          </span>

                        </div>

                        <div className="restaurant-info">

                          <h3>{restaurant.shop_name}</h3>

                          <p className="restaurant-location">
                            📍 {restaurant.building || "Location not specified"}
                          </p>

                          <div className="restaurant-divider"></div>

                          <div className="restaurant-bottom">

                            <div className="food-count">
                              <span>🍽️</span>
                              <span>
                                {restaurant.available_foods ?? 0} Available Foods
                              </span>
                            </div>

                            <Link
                              href={`/customer/home?vendor=${restaurant.id}`}
                              className="restaurant-view-button"
                            >
                              View Foods →
                            </Link>

                          </div>

                        </div>
                      </article>
                    );
                  })}

                </div>

              </div>

            ) : (

              <div className="restaurant-empty">
                <div className="empty-icon">🔍</div>

                <h3>No restaurants found</h3>

                <p>
                  Try another restaurant name or change your filters.
                </p>

                <button
                  type="button"
                  className="retry-button"
                  onClick={() => {
                    setSearch("");
                    setFilter("All");
                  }}
                >
                  Clear Filters
                </button>
              </div>

            )}

          </div>

        </section>

      </section>
    </main>
  );
}
