"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import "./Vendor.css";
 
function getNotificationStorageKey(vendorId) {
  return `vendorOrderNotifications_${vendorId}`;
}

export default function Vendor() {
  const router = useRouter();
  const pathname = usePathname();

  const [vendor, setVendor] = useState(null);
  const [menus, setMenus] = useState([]);
  const [storeOpen, setStoreOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showAddForm, setShowAddForm] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const [notifications, setNotifications] = useState([]);

  const notificationsRef = useRef([]);
const previousPendingOrderIds = useRef(null);
const activeVendorId = useRef(null);

  const [saving, setSaving] = useState(false);
  const [updatingStore, setUpdatingStore] = useState(false);
  const [editingMenu, setEditingMenu] = useState(null);

  const [newMenu, setNewMenu] = useState({
    name: "",
    category: "",
    price: "",
    image: "",
  });

  // =====================================
  // API RESPONSE HANDLER
  // =====================================

  async function readResponse(response) {
    const text = await response.text();

    let data;

    try {
      data = JSON.parse(text);
    } catch {
      console.error("API returned non-JSON response:", text);

      throw new Error(
        `Server returned an invalid response (HTTP ${response.status}). Check your API route and terminal.`
      );
    }

    if (!response.ok) {
      throw new Error(data.message || "Request failed.");
    }

    return data;
  }

  // =====================================
  // NOTIFICATION HELPERS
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
  } catch (err) {
    console.error("Unable to save notifications:", err);
  }
}

function clearNotifications() {
  saveNotifications([]);
}

  function formatNotificationDate(dateValue) {
    if (!dateValue) return "";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function markNotificationAsRead(notificationId) {
    const updatedNotifications = notifications.filter(
      (notification) =>
        Number(notification.id) !== Number(notificationId)
    );

    saveNotifications(updatedNotifications);
    setShowNotifications(false);
  }

// =====================================
// CHECK NEW ORDERS FOR NOTIFICATIONS
// =====================================

useEffect(() => {
  if (!vendor?.id) return;

  let isMounted = true;
  let isFetchingOrders = false;

  const vendorId = Number(vendor.id);

  // Set the current vendor ID.
  activeVendorId.current = vendorId;

  // Reset the previous order IDs for this vendor.
  previousPendingOrderIds.current = null;

  // Restore notifications belonging to this vendor only.
  try {
    const savedNotifications = localStorage.getItem(
      getNotificationStorageKey(vendorId)
    );

    const parsedNotifications = savedNotifications
      ? JSON.parse(savedNotifications)
      : [];

    const validNotifications = Array.isArray(parsedNotifications)
      ? parsedNotifications
      : [];

    notificationsRef.current = validNotifications;
    setNotifications(validNotifications);
  } catch (err) {
    console.error("Unable to load saved notifications:", err);

    notificationsRef.current = [];
    setNotifications([]);
  }

  async function checkNewOrders() {
    if (isFetchingOrders) return;

    isFetchingOrders = true;

    try {
      const response = await fetch("/api/vendor/order", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const data = await readResponse(response);

      if (!isMounted) return;

      const orders = Array.isArray(data.orders)
        ? data.orders
        : [];

      const pendingOrders = orders.filter(
        (order) => order.order_status === "Pending"
      );

      const currentPendingIds = pendingOrders.map((order) =>
        Number(order.id)
      );

      // First request only establishes the baseline.
      if (previousPendingOrderIds.current === null) {
        previousPendingOrderIds.current = currentPendingIds;
        return;
      }

      const previousIds = previousPendingOrderIds.current;

      const newOrders = pendingOrders.filter(
        (order) => !previousIds.includes(Number(order.id))
      );

      previousPendingOrderIds.current = currentPendingIds;

      if (newOrders.length === 0) return;

      const existingNotifications = notificationsRef.current;

      const newNotifications = newOrders
        .filter(
          (order) =>
            !existingNotifications.some(
              (notification) =>
                Number(notification.id) === Number(order.id)
            )
        )
        .map((order) => ({
          id: Number(order.id),
          customer_name: order.customer_name || "A customer",
          created_at: order.created_at,
          message: `${order.customer_name || "A customer"} placed a new order.`,
          read: false,
        }));

      if (newNotifications.length > 0) {
        saveNotifications([
          ...newNotifications,
          ...existingNotifications,
        ]);
      }
    } catch (err) {
      console.error("Notification check error:", err);
    } finally {
      isFetchingOrders = false;
    }
  }

  checkNewOrders();

  const interval = setInterval(checkNewOrders, 5000);

  return () => {
    isMounted = false;
    clearInterval(interval);
  };
}, [vendor?.id]);

  // =====================================
  // RESET MENU FORM
  // =====================================

  function resetMenuForm() {
    setNewMenu({
      name: "",
      category: "",
      price: "",
      image: "",
    });

    setEditingMenu(null);
    setShowAddForm(false);
  }

  // =====================================
  // LOAD VENDOR DASHBOARD
  // =====================================

  useEffect(() => {
    fetchDashboard();
  }, []);

  async function fetchDashboard() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/vendor/home", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const data = await readResponse(response);

      if (!data.vendor) {
        throw new Error("Vendor information not found.");
      }

      setVendor(data.vendor);
      setMenus(data.menus || []);
      setStoreOpen(Boolean(data.storeOpen));
    } catch (err) {
      console.error("Dashboard error:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // =====================================
  // HANDLE INPUT
  // =====================================

  function handleInputChange(event) {
    const { name, value } = event.target;

    setNewMenu((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  // =====================================
  // OPEN ADD MENU FORM
  // =====================================

  function openAddForm() {
    resetMenuForm();
    setShowAddForm(true);
  }

  // =====================================
  // EDIT MENU
  // =====================================

  function handleEditMenu(menu) {
    setEditingMenu(menu);

    setNewMenu({
      name: menu.name || "",
      category: menu.category || "",
      price: menu.price ?? "",
      image: menu.image || "",
    });

    setShowAddForm(true);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  // =====================================
  // ADD / UPDATE MENU
  // =====================================

  async function handleAddMenu(event) {
    event.preventDefault();

    if (
      !newMenu.name.trim() ||
      !newMenu.category.trim() ||
      !newMenu.price ||
      !newMenu.image.trim()
    ) {
      alert("Please fill in all required fields.");
      return;
    }

    if (
      !Number.isFinite(Number(newMenu.price)) ||
      Number(newMenu.price) <= 0
    ) {
      alert("Please enter a valid price.");
      return;
    }

    try {
      setSaving(true);

      const isEditing = Boolean(editingMenu);

      const response = await fetch("/api/vendor/home", {
        method: isEditing ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(
          isEditing
            ? {
                type: "menu-update",
                id: editingMenu.id,
                name: newMenu.name.trim(),
                category: newMenu.category.trim(),
                price: Number(newMenu.price),
                image: newMenu.image.trim(),
              }
            : {
                name: newMenu.name.trim(),
                category: newMenu.category.trim(),
                price: Number(newMenu.price),
                image: newMenu.image.trim(),
              }
        ),
      });

      await readResponse(response);

      resetMenuForm();
      await fetchDashboard();

      // alert(
      //   isEditing
      //     ? "Menu updated successfully!"
      //     : "Menu added successfully!"
      // );
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  // =====================================
  // UPDATE MENU AVAILABILITY
  // =====================================

  async function handleAvailability(menu) {
    try {
      const nextAvailability = !Boolean(menu.available);

      const response = await fetch("/api/vendor/home", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          type: "menu",
          id: menu.id,
          available: nextAvailability,
        }),
      });

      await readResponse(response);

      setMenus((previous) =>
        previous.map((item) =>
          item.id === menu.id
            ? {
                ...item,
                available: nextAvailability,
              }
            : item
        )
      );
    } catch (err) {
      alert(err.message);
    }
  }

  // =====================================
  // OPEN / CLOSE STORE
  // =====================================

  async function handleStoreToggle() {
    const nextStatus = !storeOpen;

    try {
      setUpdatingStore(true);

      const response = await fetch("/api/vendor/home", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          type: "store",
          storeOpen: nextStatus,
        }),
      });

      await readResponse(response);

      setStoreOpen(nextStatus);
    } catch (err) {
      alert(err.message);
    } finally {
      setUpdatingStore(false);
    }
  }

  // =====================================
  // DELETE MENU
  // =====================================

  async function handleDeleteMenu(id) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this menu?"
    );

    if (!confirmed) return;

    try {
      const response = await fetch("/api/vendor/home", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ id }),
      });

      await readResponse(response);

      setMenus((previous) =>
        previous.filter((menu) => menu.id !== id)
      );

      if (editingMenu?.id === id) {
        resetMenuForm();
      }

      alert("Menu deleted successfully!");
    } catch (err) {
      alert(err.message);
    }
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
    getNotificationStorageKey(activeVendorId.current)
  );
}

      router.replace("/vendor");
      router.refresh();
    } catch (err) {
      alert(err.message);
    }
  }

  // =====================================
  // LOADING
  // =====================================

  if (loading) {
    return (
      <div className="vendor-page">
        <div className="vendor-content">
          <h2>Loading vendor dashboard...</h2>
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
          <h2>Unable to load dashboard</h2>
          <p>{error || "Vendor not found."}</p>

          <button className="save-button" onClick={fetchDashboard}>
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
  // MAIN DASHBOARD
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

          <button
            type="button"
            className="notification-link"
            onClick={() => {
              setShowNotifications(!showNotifications);
              setShowProfile(false);
            }}
          >
            Notifications

            {notifications.filter((notification) => !notification.read).length > 0 && (
  <span className="notification-count">
    {notifications.filter((notification) => !notification.read).length > 99
      ? "99+"
      : notifications.filter((notification) => !notification.read).length}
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

            <span className="user-name">{vendor.shop_name}</span>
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

            {notifications.length === 0 ? (
              <div className="notification-list">
                <p>No new notifications.</p>
              </div>
            ) : (
              <>
                <div className="notification-items">
                  {notifications.map((notification) => (
                    <button
                      type="button"
                      className={`notification-item ${
                        notification.read ? "read" : "unread"
                      }`}
                      key={notification.id}
                      onClick={() => {
                        markNotificationAsRead(notification.id);
                        setShowNotifications(false);
                        router.push("/vendor/order");
                      }}
                    >
  <div className="notification-icon order">
    🔔
  </div>

  <div className="notification-content">
    <strong>
      {notification.customer_name || "A customer"}
    </strong>

    <p>Placed a new order.</p>

    <span>
      {formatNotificationDate(notification.created_at)}
    </span>
  </div>

  {!notification.read && <span className="new-dot" />}
</button>
                  ))}
                </div>

                <button
                  type="button"
                  className="clear-notifications-button"
                  onClick={clearNotifications}
                >
                  Clear Notifications
                </button>
              </>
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
            <div className="welcome-text">Vendor Dashboard</div>

            <h1>Welcome back, {vendor.shop_name}!</h1>

            <p>
              Manage your shop information, food menu, and
              store availability.
            </p>
          </div>

          {/* STORE STATUS */}

          <div className="store-status">
            <span
              className={`status-dot ${
                storeOpen ? "open" : "closed"
              }`}
            />

            <div>
              <strong>
                {storeOpen ? "Store Open" : "Store Closed"}
              </strong>

              <small>
                {storeOpen
                  ? "Accepting orders"
                  : "Not accepting orders"}
              </small>
            </div>

            <button
              type="button"
              className={`store-toggle ${
                storeOpen ? "open" : "closed"
              }`}
              onClick={handleStoreToggle}
              disabled={updatingStore}
            >
              {updatingStore
                ? "Updating..."
                : storeOpen
                ? "OPEN"
                : "CLOSED"}
            </button>
          </div>
        </div>

        {/* MENU SECTION */}

        <section className="menu-section">
          <div className="section-header">
            <div>
              <h2>My Menu</h2>
              <p>Total menu: {menus.length}</p>
            </div>

            <button
              type="button"
              className="save-button"
              onClick={() => {
                if (showAddForm && !editingMenu) {
                  resetMenuForm();
                } else {
                  openAddForm();
                }
              }}
            >
              {showAddForm && !editingMenu
                ? "Close Form"
                : "+ Add New Menu"}
            </button>
          </div>

          {/* ADD / EDIT MENU FORM */}

          {showAddForm && (
            <form
              className="add-menu-form"
              onSubmit={handleAddMenu}
            >
              <div className="form-top">
                <div>
                  <h2>
                    {editingMenu ? "Edit Menu" : "Add New Menu"}
                  </h2>

                  <p>
                    {editingMenu
                      ? "Update your food and drink information."
                      : "Add your own food and drinks to your shop."}
                  </p>
                </div>

                <button
                  type="button"
                  className="close-button"
                  onClick={resetMenuForm}
                >
                  ×
                </button>
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label htmlFor="foodName">Food Name *</label>

                  <input
                    id="foodName"
                    type="text"
                    name="name"
                    placeholder="Enter food name"
                    value={newMenu.name}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="category">Category *</label>

                  <input
                    id="category"
                    type="text"
                    name="category"
                    placeholder="e.g. Noodles, Drinks, Rice"
                    value={newMenu.category}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="price">Price *</label>

                  <div className="price-input">
                    <span>฿</span>

                    <input
                      id="price"
                      type="number"
                      name="price"
                      min="0.01"
                      step="0.01"
                      placeholder="Enter price"
                      value={newMenu.price}
                      onChange={handleInputChange}
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="image">Food Image URL *</label>

                  <input
                    id="image"
                    type="url"
                    name="image"
                    placeholder="Paste food image URL"
                    value={newMenu.image}
                    onChange={handleInputChange}
                    required
                  />
                </div>
              </div>

              {/* IMAGE PREVIEW */}

              {newMenu.image.trim() && (
                <div className="menu-image-preview">
                  <p>Food Image Preview</p>

                  <div className="preview-image-box">
                    <img
                      key={newMenu.image}
                      src={newMenu.image}
                      alt="Food preview"
                      onError={(event) => {
                        event.currentTarget.style.display = "none";
                      }}
                      onLoad={(event) => {
                        event.currentTarget.style.display = "block";
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="form-buttons">
                <button
                  type="button"
                  className="cancel-button"
                  onClick={resetMenuForm}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="save-button"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingMenu
                    ? "Update Menu"
                    : "Add Menu"}
                </button>
              </div>
            </form>
          )}

          {/* MENU GRID */}

          <div className="menu-grid">
            {menus.length === 0 ? (
              <div className="empty-menu-state">
                <div className="empty-menu-icon">🍽️</div>

                <h3>No Menu Items Yet</h3>

                <p>
                  You haven't added any food items yet.
                  Start by creating your first menu so customers
                  can discover your delicious food.
                </p>

                <button
                  type="button"
                  className="save-button"
                  onClick={openAddForm}
                >
                  + Add Your Menu
                </button>
              </div>
            ) : (
              menus.map((menu) => (
                <div
                  className={`menu-card ${
                    Boolean(menu.available) ? "" : "unavailable"
                  }`}
                  key={menu.id}
                >
                  <div className="menu-image">
                    {menu.image ? (
                      <img
                        src={menu.image}
                        alt={menu.name}
                      />
                    ) : (
                      <span>🍽️</span>
                    )}
                  </div>

                  <span className="menu-category">
                    {menu.category}
                  </span>

                  <h3>{menu.name}</h3>

                  <div className="menu-price">
                    ฿{Number(menu.price).toFixed(2)}
                  </div>

                  <div className="availability-row">
                    <span
                      className={`availability ${
                        Boolean(menu.available)
                          ? "available"
                          : "unavailable-status"
                      }`}
                    >
                      {Boolean(menu.available)
                        ? "Available"
                        : "Unavailable"}
                    </span>

                    <button
                      type="button"
                      className="availability-button"
                      onClick={() => handleAvailability(menu)}
                    >
                      {Boolean(menu.available) ? "Hide" : "Show"}
                    </button>
                  </div>

                  <button
                    type="button"
                    className="edit-menu-button"
                    onClick={() => handleEditMenu(menu)}
                  >
                    Edit Menu
                  </button>

                  <button
                    type="button"
                    className="delete-menu-button"
                    onClick={() => handleDeleteMenu(menu.id)}
                  >
                    Delete Menu
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}