
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import "./AdminDashboard.css";

const API_URL = "/api/admin/dashboard";

function getLocalDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getPresetDates(preset) {
  const today = new Date();
  const end = getLocalDate(today);
  const startDate = new Date(today);

  if (preset === "today") {
    return { startDate: end, endDate: end };
  }

  if (preset === "week") {
    const day = today.getDay();
    const difference = day === 0 ? 6 : day - 1;
    startDate.setDate(today.getDate() - difference);
  } else if (preset === "month") {
    startDate.setDate(1);
  } else if (preset === "year") {
    startDate.setMonth(0, 1);
  }

  return {
    startDate: getLocalDate(startDate),
    endDate: end,
  };
}

function money(value) {
  return `฿${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function number(value) {
  return Number(value || 0).toLocaleString("en-US");
}

export default function AdminDashboard() {
  const router = useRouter();

  const [customerSearch, setCustomerSearch] = useState("");
  const [customerStatusFilter, setCustomerStatusFilter] = useState("All");

  const [activePage, setActivePage] = useState("dashboard");
  const [vendors, setVendors] = useState([]);
  const [customers, setCustomers] = useState([]);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");

  const [vendorSearch, setVendorSearch] = useState("");
  const [buildingFilter, setBuildingFilter] = useState("All");
  const [accountStatusFilter, setAccountStatusFilter] = useState("All");
  const [shopStatusFilter, setShopStatusFilter] = useState("All");
  const [selectedVendor, setSelectedVendor] = useState(null);

  const [vendorForm, setVendorForm] = useState({
    shop_name: "",
    email: "",
    password: "",
    building: "",
  });

  // =====================================
  // REPORT STATE
  // =====================================

  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");

  const [datePreset, setDatePreset] = useState("today");
  const [startDate, setStartDate] = useState(
    getPresetDates("today").startDate
  );
  const [endDate, setEndDate] = useState(
    getPresetDates("today").endDate
  );
  const [groupBy, setGroupBy] = useState("day");

  // =====================================
  // LOAD DASHBOARD DATA
  // =====================================

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(API_URL);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to load dashboard data.");
      }

      setVendors(data.vendors || []);
      setCustomers(data.customers || []);
    } catch (err) {
      console.error("Dashboard loading error:", err);
      setError(err.message || "Cannot connect to the server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  // =====================================
  // LOAD REPORT DATA
  // =====================================

  const fetchReportData = async () => {
    try {
      setReportLoading(true);
      setReportError("");

      const params = new URLSearchParams({
        report: "analytics",
        groupBy,
      });

      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      const response = await fetch(`${API_URL}?${params.toString()}`);
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to load reports.");
      }

      setReport(data);
    } catch (err) {
      console.error("Report loading error:", err);
      setReportError(err.message || "Cannot load report data.");
    } finally {
      setReportLoading(false);
    }
  };

  useEffect(() => {
    if (activePage === "reports") {
      fetchReportData();
    }
  }, [activePage, startDate, endDate, groupBy]);

  // =====================================
  // REPORT DATE PRESETS
  // =====================================

  const handleDatePreset = (preset) => {
    setDatePreset(preset);

    if (preset === "custom") return;

    const dates = getPresetDates(preset);
    setStartDate(dates.startDate);
    setEndDate(dates.endDate);
  };

  const handleCustomStartDate = (value) => {
    setDatePreset("custom");
    setStartDate(value);
  };

  const handleCustomEndDate = (value) => {
    setDatePreset("custom");
    setEndDate(value);
  };

  // =====================================
  // REPORT VALUES
  // =====================================

  const summary = report?.summary || {};

  const reportStatuses = [
    {
      label: "Pending",
      value: Number(summary.pending_orders || 0),
      color: "report-pending",
    },
    {
      label: "Confirmed",
      value: Number(summary.confirmed_orders || 0),
      color: "report-confirmed",
    },
    {
      label: "Completed",
      value: Number(summary.completed_orders || 0),
      color: "report-completed",
    },
    {
      label: "Cancelled",
      value: Number(summary.cancelled_orders || 0),
      color: "report-cancelled",
    },
  ];

  const maxSales = Math.max(
    1,
    ...(report?.salesTrend || []).map((item) =>
      Number(item.cash_collected || 0)
    )
  );

  const maxStatus = Math.max(
    1,
    ...reportStatuses.map((item) => item.value)
  );

  // =====================================
  // VENDOR FILTERING
  // =====================================

  const buildings = useMemo(() => {
    return [
      ...new Set(
        vendors.map((vendor) => vendor.building).filter(Boolean)
      ),
    ].sort((a, b) => a.localeCompare(b));
  }, [vendors]);

  const filteredVendors = useMemo(() => {
    const search = vendorSearch.trim().toLowerCase();

    return vendors.filter((vendor) => {
      const matchesSearch =
        !search ||
        String(vendor.shop_name || "").toLowerCase().includes(search) ||
        String(vendor.email || "").toLowerCase().includes(search);

      const matchesBuilding =
        buildingFilter === "All" ||
        vendor.building === buildingFilter;

      const matchesAccountStatus =
        accountStatusFilter === "All" ||
        vendor.status === accountStatusFilter;

      const isOpen = Number(vendor.store_open) === 1;

      const matchesShopStatus =
        shopStatusFilter === "All" ||
        (shopStatusFilter === "Open" && isOpen) ||
        (shopStatusFilter === "Closed" && !isOpen);

      return (
        matchesSearch &&
        matchesBuilding &&
        matchesAccountStatus &&
        matchesShopStatus
      );
    });
  }, [
    vendors,
    vendorSearch,
    buildingFilter,
    accountStatusFilter,
    shopStatusFilter,
  ]);

  const activeVendors = vendors.filter(
    (vendor) => vendor.status === "Active"
  );

  const inactiveVendors = vendors.filter(
    (vendor) => vendor.status === "Inactive"
  );

  const openShops = vendors.filter(
    (vendor) => Number(vendor.store_open) === 1
  );

  const resetVendorFilters = () => {
    setVendorSearch("");
    setBuildingFilter("All");
    setAccountStatusFilter("All");
    setShopStatusFilter("All");
  };

  // =====================================
  // VENDOR FORM
  // =====================================

  const handleVendorChange = (e) => {
    setVendorForm({
      ...vendorForm,
      [e.target.name]: e.target.value,
    });
  };

  // =====================================
  // CREATE VENDOR
  // =====================================

  const handleCreateVendor = async (e) => {
    e.preventDefault();

    const shopName = vendorForm.shop_name.trim();
    const email = vendorForm.email.trim().toLowerCase();
    const building = vendorForm.building.trim();

    if (!shopName || !email || !vendorForm.password || !building) {
      alert("Please fill in all fields.");
      return;
    }

    if (!/^[^\s@]+@rsu\.ac\.th$/i.test(email)) {
      alert("Only @rsu.ac.th email addresses are allowed.");
      return;
    }

    if (vendorForm.password.length < 8) {
      alert("Password must be at least 8 characters.");
      return;
    }

    try {
      setActionLoading(true);

      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shop_name: shopName,
          email,
          password: vendorForm.password,
          building,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not create vendor account.");
      }

      alert(data.message || "Vendor account created successfully!");

      setVendorForm({
        shop_name: "",
        email: "",
        password: "",
        building: "",
      });

      await fetchDashboardData();
      setActivePage("vendors");
    } catch (err) {
      console.error("Create vendor error:", err);
      alert(err.message || "Cannot connect to the server.");
    } finally {
      setActionLoading(false);
    }
  };

  // =====================================
  // DELETE VENDOR
  // =====================================

  const handleDeleteVendor = async (id, shopName) => {
    const confirmDelete = window.confirm(
      `Are you sure you want to delete "${shopName}" vendor account?\n\nThis action cannot be undone.`
    );

    if (!confirmDelete) return;

    try {
      setActionLoading(true);

      const response = await fetch(API_URL, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to delete vendor.");
      }

      if (selectedVendor?.id === id) {
        setSelectedVendor(null);
      }

      alert(data.message || "Vendor deleted successfully.");
      await fetchDashboardData();
    } catch (err) {
      console.error("Delete vendor error:", err);
      alert(err.message || "Cannot connect to the server.");
    } finally {
      setActionLoading(false);
    }
  };

  // =====================================
  // APPROVE OR REJECT CUSTOMER
  // =====================================

  const handleCustomerStatus = async (id, status) => {
    const action = status === "Accepted" ? "approve" : "reject";

    if (!window.confirm(`Are you sure you want to ${action} this customer?`)) {
      return;
    }

    try {
      setActionLoading(true);

      const response = await fetch(API_URL, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || `Could not ${action} customer.`);
      }

      alert(
        status === "Accepted"
          ? "Customer approved successfully!"
          : "Customer rejected successfully!"
      );

      await fetchDashboardData();
    } catch (err) {
      console.error("Customer status error:", err);
      alert(err.message || "Cannot connect to the server.");
    } finally {
      setActionLoading(false);
    }
  };

  // =====================================
  // LOGOUT
  // =====================================

  const handleLogout = () => {
    localStorage.removeItem("admin");
    router.push("/admin");
  };

  // =====================================
  // CUSTOMER STATISTICS
  // =====================================

  const pendingCustomers = customers.filter(
    (customer) => customer.status === "Pending"
  );

  const acceptedCustomers = customers.filter(
    (customer) => customer.status === "Accepted"
  );

  const getStatusClass = (status) => {
    if (status === "Pending") return "pending";
    if (status === "Accepted" || status === "Active") return "accepted";
    return "rejected";
  };

  // =====================================
  // RENDER
  // =====================================

  return (
    <div className="admin-dashboard">
      <aside className="admin-sidebar">
        <div className="admin-logo">
          <div className="admin-logo-icon">🍴</div>
          <div>
            <h2>University Food Pre-Order System</h2>
            <p>ADMIN PANEL</p>
          </div>
        </div>

        <p className="sidebar-section-title">MAIN MENU</p>

        <nav className="admin-nav">
          <button
            className={`admin-nav-item ${activePage === "dashboard" ? "active" : ""}`}
            onClick={() => setActivePage("dashboard")}
          >
            <span>📊</span> Dashboard
          </button>

          <button
            className={`admin-nav-item ${activePage === "vendors" ? "active" : ""}`}
            onClick={() => setActivePage("vendors")}
          >
            <span>🏪</span> Vendor Accounts
          </button>

          <button
            className={`admin-nav-item ${activePage === "customers" ? "active" : ""}`}
            onClick={() => setActivePage("customers")}
          >
            <span>👥</span>
            Customer Requests
            {pendingCustomers.length > 0 && (
              <span className="admin-notification">
                {pendingCustomers.length}
              </span>
            )}
          </button>

          <button
            className={`admin-nav-item ${activePage === "reports" ? "active" : ""}`}
            onClick={() => setActivePage("reports")}
          >
            <span>📈</span> Reports & Analytics
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="admin-profile">
            <div className="admin-avatar">A</div>
            <div>
              <h4>Administrator</h4>
              <p>System Admin</p>
            </div>
          </div>

          <button className="admin-logout" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-header">
          <div>
            <h1>
              {activePage === "dashboard" && "Dashboard"}
              {activePage === "vendors" && "Vendor Accounts"}
              {activePage === "customers" && "Customer Requests"}
              {activePage === "reports" && "Reports & Analytics"}
            </h1>
            <p>Welcome to the University Food Admin Panel</p>
          </div>

          <div className="admin-header-right">
            <div className="admin-admin-label">
              <span className="online-dot"></span>
              Administrator
            </div>

            <button
              className="admin-refresh"
              onClick={
                activePage === "reports" ? fetchReportData : fetchDashboardData
              }
              disabled={loading || actionLoading || reportLoading}
            >
              ↻ Refresh
            </button>
          </div>
        </header>

        {error && activePage !== "reports" && (
          <div className="admin-error">
            <span>{error}</span>
            <button onClick={fetchDashboardData}>Try again</button>
          </div>
        )}

        {loading && activePage !== "reports" ? (
          <div className="admin-loading">
            <div className="loading-spinner"></div>
            Loading dashboard...
          </div>
        ) : (
          <>
            {/* =====================================
                DASHBOARD PAGE
            ===================================== */}

            {activePage === "dashboard" && (
              <section className="admin-content">
                {/* <div className="admin-welcome">
                  <div>
                    <span className="welcome-tag">UNIVERSITY FOOD SYSTEM</span>
                    <h2>Welcome Back, Administrator! 👋</h2>
                    <p>
                      Manage your university food ordering platform.
                      Monitor vendors, review customer registrations,
                      and keep everything running smoothly.
                    </p>
                  </div>
                  <div className="welcome-illustration">🍱</div>
                </div> */}

                <div className="admin-stats">
                  <div className="admin-stat-card">
                    <div className="stat-top">
                      <span className="stat-label">TOTAL VENDORS</span>
                      <div className="stat-icon orange">🏪</div>
                    </div>
                    <h2>{vendors.length}</h2>
                    <p>Registered food shops</p>
                  </div>

                  <div className="admin-stat-card">
                    <div className="stat-top">
                      <span className="stat-label">TOTAL REGISTERED CUSTOMERS</span>
                      <div className="stat-icon purple">👥</div>
                    </div>
                    <h2>{customers.length}</h2>
                    <p>Registered customers</p>
                  </div>

                  <div className="admin-stat-card">
                    <div className="stat-top">
                      <span className="stat-label">PENDING REQUESTS</span>
                      <div className="stat-icon yellow">⏳</div>
                    </div>
                    <h2>{pendingCustomers.length}</h2>
                    <p>Waiting for approval</p>
                  </div>

                  <div className="admin-stat-card">
                    <div className="stat-top">
                      <span className="stat-label">APPROVED CUSTOMERS</span>
                      <div className="stat-icon green">✓</div>
                    </div>
                    <h2>{acceptedCustomers.length}</h2>
                    <p>Successfully approved</p>
                  </div>
                </div>

                <div className="admin-section">
                  <div className="admin-section-header">
                    <div>
                      <h2>Recent Customer Requests</h2>
                      <p>Review customer registration applications</p>
                    </div>
                    <button onClick={() => setActivePage("customers")}>
                      View All →
                    </button>
                  </div>

                  {pendingCustomers.length === 0 ? (
                    <p className="admin-empty">
                      There are no pending customer requests.
                    </p>
                  ) : (
                    <div className="admin-table-wrapper">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Customer Name</th>
                            <th>Email</th>
                            <th>Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pendingCustomers.slice(0, 5).map((customer) => (
                            <tr key={customer.id}>
                              <td>
                                <div className="table-user">
                                  <div className="table-user-avatar customer-avatar">👤</div>
                                  <strong>{customer.username}</strong>
                                </div>
                              </td>
                              <td>{customer.email}</td>
                              <td>
                                <span className={`status ${getStatusClass(customer.status)}`}>
                                  {customer.status}
                                </span>
                              </td>
                              <td>
                                <div className="admin-actions">
                                  <button
                                    className="approve-button"
                                    disabled={actionLoading}
                                    onClick={() => handleCustomerStatus(customer.id, "Accepted")}
                                  >
                                    Approve
                                  </button>
                                  <button
                                    className="reject-button"
                                    disabled={actionLoading}
                                    onClick={() => handleCustomerStatus(customer.id, "Rejected")}
                                  >
                                    Reject
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="admin-section">
                  <div className="admin-section-header">
                    <div>
                      <h2>Registered Vendors</h2>
                      <p>Overview of food shops on the platform</p>
                    </div>
                    <button onClick={() => setActivePage("vendors")}>
                      View All →
                    </button>
                  </div>

                  {vendors.length === 0 ? (
                    <p className="admin-empty">No vendors have been created.</p>
                  ) : (
                    <div className="admin-table-wrapper">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Shop Name</th>
                            <th>Email</th>
                            <th>Building</th>
                            <th>Account Status</th>
                            <th>Shop Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {vendors.slice(0, 5).map((vendor) => (
                            <tr key={vendor.id}>
                              <td>
                                <div className="table-user">
                                  <div className="table-user-avatar">🏪</div>
                                  <strong>{vendor.shop_name}</strong>
                                </div>
                              </td>
                              <td>{vendor.email}</td>
                              <td>{vendor.building}</td>
                              <td>
                                <span className={`status ${getStatusClass(vendor.status)}`}>
                                  {vendor.status}
                                </span>
                              </td>
                              <td>
                                <span className={`shop-status ${Number(vendor.store_open) === 1 ? "shop-open" : "shop-closed"}`}>
                                  {Number(vendor.store_open) === 1 ? "Open" : "Closed"}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* =====================================
                VENDOR ACCOUNTS PAGE
            ===================================== */}

            {activePage === "vendors" && (
              <section className="admin-content">
                <div className="vendor-overview-grid">
                  <div className="vendor-overview-card">
                    <span className="vendor-overview-icon">🏪</span>
                    <div><p>Total Vendors</p><h3>{vendors.length}</h3></div>
                  </div>
                  <div className="vendor-overview-card">
                    <span className="vendor-overview-icon active-icon">✓</span>
                    <div><p>Active Accounts</p><h3>{activeVendors.length}</h3></div>
                  </div>
                  <div className="vendor-overview-card">
                    <span className="vendor-overview-icon inactive-icon">!</span>
                    <div><p>Inactive Accounts</p><h3>{inactiveVendors.length}</h3></div>
                  </div>
                  <div className="vendor-overview-card">
                    <span className="vendor-overview-icon open-icon">●</span>
                    <div><p>Shops Currently Open</p><h3>{openShops.length}</h3></div>
                  </div>
                </div>

                <div className="admin-section">
                  <div className="admin-section-header">
                    <div>
                      <h2>Create Vendor Account</h2>
                      <p>Create an account for a food shop. Vendors cannot register themselves.</p>
                    </div>
                  </div>

                  <form className="vendor-form" onSubmit={handleCreateVendor}>
                    <div className="vendor-form-grid">
                      <div className="form-group">
                        <label>Shop Name</label>
                        <input
                          type="text"
                          name="shop_name"
                          placeholder="Enter shop name"
                          value={vendorForm.shop_name}
                          onChange={handleVendorChange}
                          required
                        />
                      </div>
                      <div className="form-group">
                        <label>Vendor Email</label>
                        <input
                          type="email"
                          name="email"
                          placeholder="example@rsu.ac.th"
                          value={vendorForm.email}
                          onChange={handleVendorChange}
                          required
                        />
                      </div>
                      <div className="form-group">
                        <label>Password</label>
                        <input
                          type="password"
                          name="password"
                          placeholder="At least 8 characters"
                          value={vendorForm.password}
                          onChange={handleVendorChange}
                          minLength={8}
                          required
                        />
                      </div>
                      <div className="form-group">
                        <label>Building</label>
                        <input
                          type="text"
                          name="building"
                          placeholder="Enter building name"
                          value={vendorForm.building}
                          onChange={handleVendorChange}
                          required
                        />
                      </div>
                    </div>

                    <button type="submit" className="create-vendor-button" disabled={actionLoading}>
                      {actionLoading ? "Creating..." : "+ Create Vendor"}
                    </button>
                  </form>
                </div>

                <div className="admin-section">
                  <div className="admin-section-header">
                    <div>
                      <h2>All Vendor Accounts</h2>
                      <p>Search, filter and manage registered food shops</p>
                    </div>
                    <span className="section-count">
                      {filteredVendors.length} of {vendors.length} Vendors
                    </span>
                  </div>

                  <div className="vendor-filter-panel">
                    <div className="vendor-search-group">
                      <label htmlFor="vendor-search">Search Vendors</label>
                      <div className="vendor-search-box">
                        <span>⌕</span>
                        <input
                          id="vendor-search"
                          type="text"
                          placeholder="Search shop name or email..."
                          value={vendorSearch}
                          onChange={(e) => setVendorSearch(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="vendor-filter-group">
                      <label htmlFor="vendor-building-filter">Building</label>
                      <select id="vendor-building-filter" value={buildingFilter} onChange={(e) => setBuildingFilter(e.target.value)}>
                        <option value="All">All Buildings</option>
                        {buildings.map((building) => <option key={building} value={building}>{building}</option>)}
                      </select>
                    </div>

                    <div className="vendor-filter-group">
                      <label htmlFor="vendor-account-filter">Account Status</label>
                      <select id="vendor-account-filter" value={accountStatusFilter} onChange={(e) => setAccountStatusFilter(e.target.value)}>
                        <option value="All">All Accounts</option>
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                      </select>
                    </div>

                    <div className="vendor-filter-group">
                      <label htmlFor="vendor-shop-filter">Shop Status</label>
                      <select id="vendor-shop-filter" value={shopStatusFilter} onChange={(e) => setShopStatusFilter(e.target.value)}>
                        <option value="All">All Shops</option>
                        <option value="Open">Open</option>
                        <option value="Closed">Closed</option>
                      </select>
                    </div>

                    <button type="button" className="vendor-reset-filter" onClick={resetVendorFilters}>Reset</button>
                  </div>

                  {filteredVendors.length === 0 ? (
                    <div className="admin-empty vendor-empty">
                      {vendors.length === 0 ? "No vendor accounts found." : "No vendors match your search or filters."}
                      {vendors.length > 0 && (
                        <button type="button" className="vendor-clear-filter" onClick={resetVendorFilters}>Clear filters</button>
                      )}
                    </div>
                  ) : (
                    <div className="admin-table-wrapper">
                      <table className="admin-table vendor-management-table">
                        <thead>
                          <tr>
                            <th>Shop Name</th><th>Email</th><th>Building</th><th>Account</th><th>Shop</th><th>Details</th><th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredVendors.map((vendor) => (
                            <tr key={vendor.id}>
                              <td><div className="table-user"><div className="table-user-avatar">🏪</div><strong>{vendor.shop_name}</strong></div></td>
                              <td>{vendor.email}</td>
                              <td>{vendor.building}</td>
                              <td><span className={`status ${getStatusClass(vendor.status)}`}>{vendor.status}</span></td>
                              <td><span className={`shop-status ${Number(vendor.store_open) === 1 ? "shop-open" : "shop-closed"}`}>{Number(vendor.store_open) === 1 ? "Open" : "Closed"}</span></td>
                              <td><button type="button" className="vendor-details-button" onClick={() => setSelectedVendor(vendor)}>View</button></td>
                              <td><button className="delete-vendor-button" disabled={actionLoading} onClick={() => handleDeleteVendor(vendor.id, vendor.shop_name)}>Delete</button></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* =====================================
    CUSTOMER REQUESTS PAGE
===================================== */}

{activePage === "customers" && (
  <section className="admin-content">
    <div className="admin-section">
      <div className="admin-section-header">
        <div>
          <h2>Customer Registration Requests</h2>
          <p>Manage customer registrations and approval requests.</p>
        </div>

        <span className="section-count">
          {pendingCustomers.length} Pending
        </span>
      </div>

      {/* Search and Filter */}
      <div className="customer-request-toolbar">
        <input
          type="text"
          className="customer-search-input"
          placeholder="Search customer name or email..."
          value={customerSearch}
          onChange={(e) => setCustomerSearch(e.target.value)}
        />

        <select
          className="customer-filter-select"
          value={customerStatusFilter}
          onChange={(e) => setCustomerStatusFilter(e.target.value)}
        >
          <option value="All">All Customers</option>
          <option value="Pending">Pending</option>
          <option value="Accepted">Accepted</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      {customers.length === 0 ? (
        <p className="admin-empty">
          No customer registrations found.
        </p>
      ) : (
        <>
          {(() => {
            const filteredCustomers = customers.filter((customer) => {
              const search = customerSearch.toLowerCase();

              const matchesSearch =
                (customer.username || "").toLowerCase().includes(search) ||
                (customer.email || "").toLowerCase().includes(search);

              const matchesStatus =
                customerStatusFilter === "All" ||
                customer.status === customerStatusFilter;

              return matchesSearch && matchesStatus;
            });

            return filteredCustomers.length === 0 ? (
              <p className="admin-empty">
                No customers match your search or filter.
              </p>
            ) : (
              <div className="admin-table-wrapper">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Customer Name</th>
                      <th>Email</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredCustomers.map((customer) => (
                      <tr key={customer.id}>
                        <td>
                          <div className="table-user">
                            <div className="table-user-avatar customer-avatar">
                              👤
                            </div>
                            <strong>{customer.username}</strong>
                          </div>
                        </td>

                        <td>{customer.email}</td>

                        <td>
                          <span
                            className={`status ${getStatusClass(
                              customer.status
                            )}`}
                          >
                            {customer.status}
                          </span>
                        </td>

                        <td>
                          {customer.status === "Pending" ? (
                            <div className="admin-actions">
                              <button
                                className="approve-button"
                                disabled={actionLoading}
                                onClick={() =>
                                  handleCustomerStatus(
                                    customer.id,
                                    "Accepted"
                                  )
                                }
                              >
                                Approve
                              </button>

                              <button
                                className="reject-button"
                                disabled={actionLoading}
                                onClick={() =>
                                  handleCustomerStatus(
                                    customer.id,
                                    "Rejected"
                                  )
                                }
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="admin-no-action">
                              Completed
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </>
      )}
    </div>
  </section>
)}

            {/* =====================================
                REPORTS & ANALYTICS PAGE
            ===================================== */}

            {activePage === "reports" && (
              <section className="admin-content reports-content">
                {/* <div className="reports-intro">
                  <div>
                    <span className="welcome-tag">RSU FOOD COURT</span>
                    <h2>Reports & Analytics 📈</h2>
                    <p>Monitor orders, completed sales, and vendor performance.</p>
                  </div>
                </div> */}

                <div className="admin-section report-filter-section">
                  <div className="admin-section-header">
                    <div>
                      <h2>Report Filters</h2>
                      <p>Select the period for your report.</p>
                    </div>
                  </div>

                  <div className="report-preset-buttons">
                    {[
                      ["today", "Today"],
                      ["week", "This Week"],
                      ["month", "This Month"],
                      ["year", "This Year"],
                      ["custom", "Custom Range"],
                    ].map(([value, label]) => (
                      <button
                        key={value}
                        className={datePreset === value ? "selected" : ""}
                        onClick={() => handleDatePreset(value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="report-date-fields">
                    <div className="form-group">
                      <label htmlFor="report-start-date">Start Date</label>
                      <input
                        id="report-start-date"
                        type="date"
                        value={startDate}
                        max={endDate || undefined}
                        onChange={(e) => handleCustomStartDate(e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="report-end-date">End Date</label>
                      <input
                        id="report-end-date"
                        type="date"
                        value={endDate}
                        min={startDate || undefined}
                        max={getLocalDate()}
                        onChange={(e) => handleCustomEndDate(e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="report-group">Sales Grouping</label>
                      <select
                        id="report-group"
                        value={groupBy}
                        onChange={(e) => setGroupBy(e.target.value)}
                      >
                        <option value="day">Daily</option>
                        <option value="month">Monthly</option>
                        <option value="year">Yearly</option>
                      </select>
                    </div>
                  </div>

                  <p className="report-filter-note">
                    Showing orders created between {startDate} and {endDate}.
                  </p>
                </div>

                {reportError && (
                  <div className="admin-error">
                    <span>{reportError}</span>
                    <button onClick={fetchReportData}>Try again</button>
                  </div>
                )}

                {reportLoading ? (
                  <div className="admin-loading">
                    <div className="loading-spinner"></div>
                    Loading reports...
                  </div>
                ) : report ? (
                  <>
                    
                    <div className="report-stat-grid">
                      <div className="report-stat-card">
                        <span className="report-stat-icon">🧾</span>
                        <p>Total Orders</p>
                        <h3>{number(summary.total_orders)}</h3>
                        <small>All order statuses</small>
                      </div>
                      <div className="report-stat-card">
                        <span className="report-stat-icon">✓</span>
                        <p>Completed Orders</p>
                        <h3>{number(summary.completed_orders)}</h3>
                        <small>Picked up orders</small>
                      </div>
                      <div className="report-stat-card report-cash-card">
                        <span className="report-stat-icon">💵</span>
                        <p>Total Sales Revenue</p>
                        <h3>{money(summary.cash_collected)}</h3>
                        <small>Completed orders only</small>
                      </div>
                      <div className="report-stat-card">
                        <span className="report-stat-icon">✕</span>
                        <p>Cancelled Orders</p>
                        <h3>{number(summary.cancelled_orders)}</h3>
                        <small>Cancelled orders</small>
                      </div>
                      <div className="report-stat-card">
                        <span className="report-stat-icon">👥</span>
                        <p>Total Customers</p>
                        <h3>{number(summary.total_customers)}</h3>
                        <small>Unique customers who ordered</small>
                      </div>
                      <div className="report-stat-card">
                        <span className="report-stat-icon">🏪</span>
                        <p>Total Vendors</p>
                        <h3>{number(summary.total_vendors)}</h3>
                        <small>Registered vendors</small>
                      </div>
                    </div>

                    <div className="report-chart-grid">
                      <div className="admin-section report-chart-section">
                        <div className="admin-section-header">
                          <div>
                            <h2>Sales Trends</h2>
                            <p>Cash collected from completed orders</p>
                          </div>
                        </div>

                        {(report.salesTrend || []).length === 0 ? (
                          <p className="admin-empty">No completed sales in this period.</p>
                        ) : (
                          <div className="report-bar-chart">
                            {report.salesTrend.map((item) => {
                              const amount = Number(item.cash_collected || 0);
                              const height = Math.max(3, (amount / maxSales) * 100);

                              return (
                                <div className="report-bar-item" key={item.period}>
                                  <div className="report-bar-value">{money(amount)}</div>
                                  <div className="report-bar-track">
                                    <div className="report-bar-fill" style={{ height: `${height}%` }}></div>
                                  </div>
                                  <span>{item.period}</span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="admin-section report-chart-section">
                        <div className="admin-section-header">
                          <div>
                            <h2>Order Status Distribution</h2>
                            <p>Orders by current status</p>
                          </div>
                        </div>

                        <div className="report-status-list">
                          {reportStatuses.map((item) => (
                            <div className="report-status-item" key={item.label}>
                              <div className="report-status-heading">
                                <span>{item.label}</span>
                                <strong>{number(item.value)}</strong>
                              </div>
                              <div className="report-status-track">
                                <div
                                  className={`report-status-fill ${item.color}`}
                                  style={{ width: `${(item.value / maxStatus) * 100}%` }}
                                ></div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="admin-section">
                      <div className="admin-section-header">
                        <div>
                          <h2>Vendor Performance</h2>
                          <p>Completed orders and cash collected by food shop</p>
                        </div>
                      </div>

                      {(report.vendorPerformance || []).length === 0 ? (
                        <p className="admin-empty">No vendor data available.</p>
                      ) : (
                        <div className="admin-table-wrapper">
                          <table className="admin-table report-table">
                            <thead>
                              <tr>
                                <th>Rank</th>
                                <th>Shop Name</th>
                                <th>Building</th>
                                <th>Account</th>
                                <th>Total Customers</th>
                                <th>Completed Orders</th>
                                <th>Total Sales Revenue</th>
                              </tr>
                            </thead>
                            <tbody>
                              {report.vendorPerformance.map((vendor, index) => (
                                <tr key={vendor.vendor_id}>
                                  <td><strong>#{index + 1}</strong></td>
                                  <td><strong>{vendor.shop_name}</strong></td>
                                  <td>{vendor.building || "-"}</td>
                                  <td>
                                    <span className={`status ${getStatusClass(vendor.account_status)}`}>
                                      {vendor.account_status}
                                    </span>
                                  </td>
                                  <td>
                                    <strong>{number(vendor.total_customers)}</strong>
                                  </td>
                                  <td>{number(vendor.completed_orders)}</td>
                                  <td><strong>{money(vendor.cash_collected)}</strong></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    <div className="admin-section">
                      <div className="admin-section-header">
                        <div>
                          <h2>Top Selling Food</h2>
                          <p>Food items ranked by quantity sold in completed orders</p>
                        </div>
                      </div>

                      {(report.topItems || []).length === 0 ? (
                        <p className="admin-empty">No completed food sales in this period.</p>
                      ) : (
                        <div className="admin-table-wrapper">
                          <table className="admin-table report-table">
                            <thead>
                              <tr><th>Rank</th><th>Food Name</th><th>Quantity Sold</th><th>Sales Amount</th></tr>
                            </thead>
                            <tbody>
                              {report.topItems.map((item, index) => (
                                <tr key={`${item.food_name}-${index}`}>
                                  <td><strong>#{index + 1}</strong></td>
                                  <td><strong>{item.food_name}</strong></td>
                                  <td>{number(item.quantity_sold)}</td>
                                  <td><strong>{money(item.sales_amount)}</strong></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="admin-empty">No report data available.</p>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {/* =====================================
          VENDOR DETAILS POPUP
      ===================================== */}

      {selectedVendor && (
        <div className="vendor-modal-overlay" onClick={() => setSelectedVendor(null)}>
          <div className="vendor-modal" onClick={(e) => e.stopPropagation()}>
            <div className="vendor-modal-header">
              <div>
                <span className="vendor-modal-icon">🏪</span>
                <div>
                  <h2>{selectedVendor.shop_name}</h2>
                  <p>Vendor account details</p>
                </div>
              </div>
              <button
                type="button"
                className="vendor-modal-close"
                onClick={() => setSelectedVendor(null)}
                aria-label="Close vendor details"
              >
                ×
              </button>
            </div>

            <div className="vendor-details-list">
              <div><span>Vendor ID</span><strong>#{selectedVendor.id}</strong></div>
              <div><span>Shop Name</span><strong>{selectedVendor.shop_name}</strong></div>
              <div><span>Email Address</span><strong>{selectedVendor.email}</strong></div>
              <div><span>Building</span><strong>{selectedVendor.building || "Not specified"}</strong></div>
              <div>
                <span>Account Status</span>
                <span className={`status ${getStatusClass(selectedVendor.status)}`}>{selectedVendor.status}</span>
              </div>
              <div>
                <span>Shop Status</span>
                <span className={`shop-status ${Number(selectedVendor.store_open) === 1 ? "shop-open" : "shop-closed"}`}>
                  {Number(selectedVendor.store_open) === 1 ? "Open" : "Closed"}
                </span>
              </div>
            </div>

            <button type="button" className="vendor-modal-done" onClick={() => setSelectedVendor(null)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
