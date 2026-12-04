
"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import "./Home.css";

const defaultCategories = [
  "All",
  "Rice",
  "Noodles",
  "Drinks",
  "Snacks",
  "Desserts",
];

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

export default function Home() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");

  const [cartCount, setCartCount] = useState(0);

  const [foods, setFoods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [addingId, setAddingId] = useState(null);
  const [message, setMessage] = useState("");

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

  const vendorFilter = searchParams.get("vendor");

  // =====================================
  // INITIAL LOAD
  // =====================================

  useEffect(() => {
    const savedCount = sessionStorage.getItem("cartCount");

    if (savedCount !== null) {
      setCartCount(Number(savedCount) || 0);
    }

    fetchFoods();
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

        if (!currentCustomer?.id) {
          return;
        }

        const customerId = String(currentCustomer.id);

        setCustomer(currentCustomer);

        // Initialize customer-specific notification storage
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
        // Do not notify customers about old orders.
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
  // LOAD FOODS
  // =====================================

  async function fetchFoods() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/customer/menu", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load food.");
      }

      setFoods(data.menus || []);
    } catch (err) {
      console.error(err);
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
  // ADD FOOD TO BASKET
  // =====================================

  async function addToBasket(food) {
    try {
      setAddingId(food.id);
      setMessage("");

      const response = await fetch("/api/customer/basket", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          menuId: food.id,
          quantity: 1,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to add food to basket."
        );
      }

      await fetchBasketCount();

      setMessage(`${food.name} added to your basket.`);
    } catch (err) {
      setMessage(err.message || "Unable to add food.");
    } finally {
      setAddingId(null);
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
  // VIEW ALL MENUS
  // =====================================

  function handleViewAll() {
    setCategory("All");
    setSearch("");
    setMessage("");

    // Remove vendor filter from the URL as well.
    router.push("/customer/home");
  }

  // =====================================
  // FOOD FILTER
  // =====================================

  const databaseCategories = [
    ...new Set(
      foods.map((food) => food.category).filter(Boolean)
    ),
  ];

  const categories = [
    "All",
    ...databaseCategories.filter((item) => item !== "All"),
  ];

  const filteredFoods = foods.filter((food) => {
    const matchCategory =
      category === "All" || food.category === category;

    const searchText = search.trim().toLowerCase();

    const matchSearch =
      (food.name || "").toLowerCase().includes(searchText) ||
      (food.vendor_name || "").toLowerCase().includes(searchText) ||
      (food.category || "").toLowerCase().includes(searchText);

    const matchVendor =
      !vendorFilter ||
      String(food.vendor_id) === String(vendorFilter);

    return matchCategory && matchSearch && matchVendor;
  });

  // =====================================
  // SORT FOODS ALPHABETICALLY (A-Z)
  // =====================================

  const sortedFoods = [...filteredFoods].sort((a, b) =>
    (a.name || "").localeCompare(
      b.name || "",
      undefined,
      { sensitivity: "base" }
    )
  );

  function isValidImage(image) {
    return (
      typeof image === "string" &&
      /^https?:\/\//i.test(image)
    );
  }

  // =====================================
  // RENDER
  // =====================================

  return (
    <main className="home-page">
      <nav className="navbar">
        <Link href="/customer/home" className="brand">
          <div className="logo">🍴</div>

          <div className="brand-text">
            <h2>RSU Food Court</h2>
            <span>University Food Pre-Order System</span>
          </div>
        </Link>

        <div className="nav-links">
          <Link href="/customer/home" className="active">
            Home
          </Link>

          <Link href="/customer/restaurant">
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

                      {/* CHANGE PASSWORD */}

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

      <section className="home-content">
        {/* WELCOME SECTION */}

        <div className="welcome-section">
          <p className="small-title">
            Welcome to RSU Food Court
          </p>

          <h1>
            What would you like
            <br />
            to eat today?
          </h1>

          <p className="description">
            Choose your favorite food and pre-order before you arrive.
          </p>
        </div>

        {/* VENDOR FILTER MESSAGE */}

        {vendorFilter && (
          <div className="vendor-filter-message">
            <span>
              Showing food from the selected restaurant.
            </span>

            <Link href="/customer/home">
              Show all foods
            </Link>
          </div>
        )}

        {/* SEARCH */}

        <div className="search-box">
          <span className="search-icon">🔍</span>

          <input
            type="text"
            placeholder="Search food or restaurant..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {/* CATEGORIES */}

        <section className="category-section">
          <div className="section-header">
            <h2>Categories</h2>
          </div>

          <div className="categories">
            {(foods.length > 0
              ? categories
              : defaultCategories
            ).map((item) => (
              <button
                key={item}
                type="button"
                className={
                  category === item
                    ? "category active"
                    : "category"
                }
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </section>

        {/* =====================================
            MENUS LARGE CONTAINER
        ===================================== */}

        <section className="food-section">
          <div className="food-menu-container">
            {/* MENU HEADER INSIDE CONTAINER */}

            <div className="section-header food-menu-header">
              <h2>Menus</h2>

              <button
                className="view-all"
                type="button"
                onClick={handleViewAll}
              >
                View All →
              </button>
            </div>

            {message && (
              <div className="basket-message">
                {message}
              </div>
            )}

            {loading ? (
              <div className="no-food">
                <h3>Loading food menus...</h3>
                <p>Please wait.</p>
              </div>
            ) : error ? (
              <div className="no-food">
                <h3>Unable to load food</h3>
                <p>{error}</p>

                <button
                  className="view-all"
                  type="button"
                  onClick={fetchFoods}
                >
                  Try Again
                </button>
              </div>
            ) : sortedFoods.length > 0 ? (
              /* ONLY FOOD CARDS SCROLL INSIDE THIS AREA */

              <div className="food-scroll-container">
                <div className="food-grid">
                  {sortedFoods.map((food) => (
                    <article
                      className="food-card"
                      key={food.id}
                    >
                      <div className="food-image">
                        {isValidImage(food.image) ? (
                          <img
                            src={food.image}
                            alt={food.name}
                          />
                        ) : (
                          <div className="food-placeholder">
                            {food.image || "🍽️"}
                          </div>
                        )}
                      </div>

                      <div className="food-info">
                        <p className="food-category">
                          {food.category}
                        </p>

                        <h3>{food.name}</h3>

                        <p className="vendor-name">
                          🏪 {food.vendor_name}
                        </p>

                        <div className="food-bottom">
                          <span className="price">
                            ฿{Number(food.price).toFixed(2)}
                          </span>

                          <button
                            className="add-button"
                            type="button"
                            disabled={addingId === food.id}
                            onClick={() => addToBasket(food)}
                            aria-label={`Add ${food.name} to basket`}
                          >
                            {addingId === food.id ? "..." : "+"}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ) : (
              <div className="no-food">
                <div className="no-food-icon">🔍</div>

                <h3>No food found</h3>

                <p>
                  {foods.length === 0
                    ? "No available food at the moment."
                    : "Try another food name or category."}
                </p>
              </div>
            )}
          </div>
        </section>
      </section>
    </main>
  );
}
