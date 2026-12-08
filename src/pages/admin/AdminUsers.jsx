
import {
  useEffect,
  useState,
  useMemo,
  useCallback,
} from "react";
import { Link } from "react-router-dom";

import { toast } from "react-toastify";

import {
  getAdminUsers,
  toggleBlockUser,
  getAllOrders,
} from "../../services/admin/adminService";

import Pagination from "../../components/Pagination";
import Loader from "../../components/Loader";

// Match orders belonging to a specific user
const getUserOrders = (user, ordersList) => {
  const userEmail = String(user.email || "")
    .trim()
    .toLowerCase();
  const userId = String(user.id || "")
    .trim()
    .toLowerCase();

  return ordersList.filter((order) => {
    const orderUserId = String(
      order.userId ??
        order.user_id ??
        order.user?.id ??
        order.customer?.id ??
        ""
    )
      .trim()
      .toLowerCase();

    const orderEmail = String(
      order.email ??
        order.userEmail ??
        order.customerEmail ??
        order.customer?.email ??
        order.user?.email ??
        ""
    )
      .trim()
      .toLowerCase();

    return (
      (userId && orderUserId === userId) ||
      (userEmail && orderEmail === userEmail)
    );
  });
};

const getOrderStatusBadge = (status) => {
  switch (status) {
    case "Delivered":
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
    case "Shipped":
      return "bg-blue-500/10 text-blue-400 border-blue-500/30";
    case "Cancelled":
    case "Canceled":
      return "bg-red-500/10 text-red-400 border-red-500/30";
    case "Placed":
    default:
      return "bg-amber-500/10 text-amber-400 border-amber-500/30";
  }
};

// Convert currency values into numbers
const getAmount = (value) => {
  const amount = Number(
    String(value ?? 0).replace(/[₹,\s]/g, "")
  );

  return Number.isFinite(amount) ? amount : 0;
};

// Calculate amount from products inside an order
const calculateOrderAmount = (order) => {
  // First check whether the order already has a total
  const orderTotal =
    order.totalAmount ??
    order.totalPrice ??
    order.grandTotal ??
    order.orderTotal ??
    order.total ??
    order.amount;

  if (orderTotal !== undefined && orderTotal !== null) {
    return getAmount(orderTotal);
  }

  // Otherwise calculate using individual products
  const items = order.items || order.products || [];

  return items.reduce((sum, item) => {
    const price = getAmount(
      item.price ??
      item.product?.price ??
      item.unitPrice ??
      item.productPrice ??
      0
    );

    const quantity = Number(
      item.quantity ?? item.qty ?? 1
    );

    return sum + price * (
      Number.isFinite(quantity) ? quantity : 1
    );
  }, 0);
};

function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Total spending and orders per user state
  const [totalSpent, setTotalSpent] = useState({});
  const [ordersByUser, setOrdersByUser] = useState({});

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // User modals
  const [selectedUser, setSelectedUser] = useState(null);
  const [userToToggle, setUserToToggle] = useState(null);
  const [isUpdating, setIsUpdating] = useState(false);

  // Load users and calculate total spending
  const loadUsers = useCallback(async () => {
    try {
      const [usersData, ordersData] = await Promise.all([
        getAdminUsers(),
        getAllOrders(),
      ]);

      const usersList = Array.isArray(usersData)
        ? usersData
        : [];

      const ordersList = Array.isArray(ordersData)
        ? ordersData
        : [];

      setUsers(usersList);

      const spending = {};
      const groupedOrders = {};

      // Calculate orders and spending separately for each user
      usersList.forEach((user) => {
        const userOrders = getUserOrders(user, ordersList).sort(
          (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
        );

        groupedOrders[user.id] = userOrders;

        // Exclude cancelled orders
        const validOrders = userOrders.filter((order) => {
          const status = String(
            order.status || ""
          ).trim().toLowerCase();

          return status !== "cancelled" &&
                 status !== "canceled";
        });

        // Add all order amounts
        const userTotal = validOrders.reduce(
          (total, order) => {
            return total + calculateOrderAmount(order);
          },
          0
        );

        spending[user.id] = userTotal;
      });

      setOrdersByUser(groupedOrders);
      setTotalSpent(spending);

      console.log("Users:", usersList);
      console.log("Orders:", ordersList);
      console.log("Total Spending:", spending);

    } catch (error) {
      console.error("Error loading users:", error);
      toast.error("Failed to load registered users");
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial loading
  useEffect(() => {
    let ignore = false;
    const fetchInitial = async () => {
      if (!ignore) {
        await loadUsers();
      }
    };
    fetchInitial();
    return () => {
      ignore = true;
    };
  }, [loadUsers]);

  // Close open modals on Escape
  useEffect(() => {
    if (!selectedUser && !userToToggle) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        if (selectedUser) setSelectedUser(null);
        if (userToToggle && !isUpdating) setUserToToggle(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedUser, userToToggle, isUpdating]);

  // Refresh users and spending
  const handleRefresh = async () => {
    setLoading(true);
    await loadUsers();
  };

  const handleSearchChange = (value) => {
    setSearch(value);
    setCurrentPage(1);
  };

  const handleStatusFilterChange = (filter) => {
    setStatusFilter(filter);
    setCurrentPage(1);
  };

  // Block / Unblock user
  const handleConfirmToggle = async () => {
    if (!userToToggle) return;

    const newBlockedState = !userToToggle.isBlocked;

    const actionLabel = newBlockedState
      ? "blocked"
      : "unblocked";

    try {
      setIsUpdating(true);

      await toggleBlockUser(
        userToToggle.id,
        newBlockedState
      );

      setUsers((prev) =>
        prev.map((u) =>
          String(u.id) === String(userToToggle.id)
            ? { ...u, isBlocked: newBlockedState }
            : u
        )
      );

      toast.success(
        `User ${
          userToToggle.name || userToToggle.email
        } has been ${actionLabel}`
      );

      setUserToToggle(null);

    } catch (error) {
      console.error(
        "Error toggling user block status:",
        error
      );

      toast.error(`Failed to ${actionLabel} user`);

    } finally {
      setIsUpdating(false);
    }
  };

  // Filtered users
  const filteredUsers = useMemo(() => {
    let result = [...users];

    // Search
    if (search.trim()) {
      const q = search.toLowerCase().trim();

      result = result.filter(
        (u) =>
          (u.name &&
            u.name.toLowerCase().includes(q)) ||
          (u.email &&
            u.email.toLowerCase().includes(q)) ||
          (u.phone &&
            u.phone.includes(q)) ||
          (u.address?.city &&
            u.address.city.toLowerCase().includes(q))
      );
    }

    // Status filter
    if (statusFilter === "active") {
      result = result.filter((u) => !u.isBlocked);
    } else if (statusFilter === "blocked") {
      result = result.filter((u) => u.isBlocked);
    }

    return result;
  }, [users, search, statusFilter]);

  // Pagination
  const totalItems = filteredUsers.length;

  const totalPages =
    Math.ceil(totalItems / itemsPerPage) || 1;

  const startIndex =
    (currentPage - 1) * itemsPerPage;

  const endIndex = Math.min(
    startIndex + itemsPerPage,
    totalItems
  );

  const paginatedUsers = filteredUsers.slice(
    startIndex,
    endIndex
  );

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            User Management
          </h1>

          <p className="text-zinc-400 text-sm mt-1">
            Monitor registered athletes and manage account access (
            {users.length} accounts total)
          </p>
        </div>

        <button
          onClick={handleRefresh}
          title="Refresh users"
          className="p-2.5 self-start sm:self-auto rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800 transition flex items-center gap-2 text-xs font-semibold"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>

          Refresh
        </button>
      </div>

      {/* Filters and Search */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">

        {/* Status Filter */}
        <div className="flex items-center gap-2">
          {["all", "active", "blocked"].map((type) => {
            const isActive = statusFilter === type;

            const count =
              type === "all"
                ? users.length
                : type === "active"
                ? users.filter((u) => !u.isBlocked).length
                : users.filter((u) => u.isBlocked).length;

            return (
              <button
                key={type}
                onClick={() =>
                  handleStatusFilterChange(type)
                }
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold capitalize transition flex items-center gap-1.5 ${
                  isActive
                    ? "bg-red-600 text-white shadow-md shadow-red-600/30"
                    : "bg-zinc-800/80 text-zinc-400 hover:text-white hover:bg-zinc-800"
                }`}
              >
                <span>{type}</span>

                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-zinc-700 text-zinc-300"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative min-w-[240px] sm:min-w-[280px]">
          <input
            type="text"
            value={search}
            onChange={(e) =>
              handleSearchChange(e.target.value)
            }
            placeholder="Search by name, email, phone..."
            className="w-full bg-zinc-800/80 border border-zinc-700 rounded-xl px-4 py-2 pl-9 text-xs sm:text-sm text-white placeholder-zinc-500 outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500"
          />

          <svg
            className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>

          {search && (
            <button
              onClick={() => handleSearchChange("")}
              className="absolute right-3 top-2.5 text-xs text-zinc-400 hover:text-white"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-xl">

        {loading ? (
          <div className="py-20">
            <Loader />
          </div>
        ) : paginatedUsers.length === 0 ? (
          <div className="text-center py-20 px-4">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-zinc-800/80 flex items-center justify-center text-zinc-500">
              <svg
                className="w-8 h-8"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                />
              </svg>
            </div>

            <h3 className="text-lg font-bold text-white">
              No users found
            </h3>

            <p className="text-zinc-400 text-sm mt-1 max-w-sm mx-auto">
              No registered user accounts match your search or filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">

              <thead className="bg-zinc-950/60 border-b border-zinc-800 text-xs text-zinc-400 uppercase tracking-wider">
                <tr>
                  <th className="py-4 px-6 font-semibold">
                    User
                  </th>

                  <th className="py-4 px-4 font-semibold">
                    Email
                  </th>

                  <th className="py-4 px-4 font-semibold">
                    Phone
                  </th>

                  <th className="py-4 px-4 font-semibold">
                    Location
                  </th>

                  <th className="py-4 px-4 font-semibold">
                    Status
                  </th>

                  <th className="py-4 px-4 font-semibold">
                    Total Spent
                  </th>

                  <th className="py-4 px-6 font-semibold text-right">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                {paginatedUsers.map((user) => {
                  const initial = (
                    user.name || user.email || "U"
                  ).charAt(0).toUpperCase();

                  const isBlocked = Boolean(user.isBlocked);

                  return (
                    <tr
                      key={user.id}
                      className="hover:bg-zinc-800/30 transition group"
                    >

                      {/* Name & Avatar */}
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold flex items-center justify-center shrink-0">
                            {initial}
                          </div>

                          <div>
                            <p className="font-bold text-white">
                              {user.name || "Nameless User"}
                            </p>

                            <p className="text-[11px] text-zinc-500 font-mono">
                              ID: {String(user.id).slice(0, 10)}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Email */}
                      <td className="py-4 px-4 text-xs font-mono text-zinc-300">
                        {user.email}
                      </td>

                      {/* Phone */}
                      <td className="py-4 px-4 text-xs text-zinc-300">
                        {user.phone || "Not provided"}
                      </td>

                      {/* Location */}
                      <td className="py-4 px-4 text-xs text-zinc-400 capitalize">
                        {user.address?.city ||
                          user.address?.street ||
                          "Not specified"}
                      </td>

                      {/* Status */}
                      <td className="py-4 px-4">
                        {isBlocked ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/10 text-red-400 border border-red-500/30">
                            <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                            Blocked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            Active
                          </span>
                        )}
                      </td>

                      {/* Total Spent */}
                      <td className="py-4 px-4">
                        <span className="text-emerald-400 font-bold text-sm">
                          ₹
                          {(totalSpent[user.id] || 0).toLocaleString(
                            "en-IN",
                            {
                              maximumFractionDigits: 2,
                            }
                          )}
                        </span>
                      </td>

                      {/* Actions: View & Block / Unblock */}
                      <td className="py-4 px-6 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedUser(user)}
                            className="px-3 py-1.5 rounded-xl text-xs font-semibold transition bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white border border-zinc-700/80 inline-flex items-center gap-1.5"
                          >
                            <svg
                              className="w-3.5 h-3.5"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                              />
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                              />
                            </svg>
                            View
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setUserToToggle(user)
                            }
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition border whitespace-nowrap ${
                              isBlocked
                                ? "bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white border-emerald-500/30 shadow-emerald-500/20"
                                : "bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white border-red-500/30 shadow-red-500/20"
                            }`}
                          >
                            {isBlocked
                              ? "Unblock Account"
                              : "Block Account"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-zinc-800">
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={(page) =>
                setCurrentPage(page)
              }
              totalItems={totalItems}
              startIndex={startIndex}
              endIndex={endIndex}
              itemsPerPage={itemsPerPage}
              onItemsPerPageChange={(val) => {
                setItemsPerPage(val);
                setCurrentPage(1);
              }}
            />
          </div>
        )}
      </div>

      {/* View User Orders Modal */}
      {selectedUser && (() => {
        const userOrders = ordersByUser[selectedUser.id] || [];
        const totalOrdersCount = userOrders.length;
        const userInitial = (
          selectedUser.name || selectedUser.email || "U"
        ).charAt(0).toUpperCase();

        return (
          <div
            onClick={() => setSelectedUser(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5"
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-zinc-800 border border-zinc-700 text-zinc-100 font-bold text-lg flex items-center justify-center shrink-0">
                    {userInitial}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-white">
                        {selectedUser.name || "Nameless User"}
                      </h3>
                      {selectedUser.isBlocked ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-500/10 text-red-400 border border-red-500/30">
                          Blocked
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono text-zinc-400 mt-0.5">
                      {selectedUser.email}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  aria-label="Close user details modal"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
                >
                  ✕
                </button>
              </div>

              {/* Order Summary Cards */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-4">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-400">
                    Total Orders Placed
                  </p>
                  <p className="text-3xl font-extrabold text-white mt-1">
                    {totalOrdersCount}
                  </p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {totalOrdersCount === 1 ? "Order" : "Orders"} by this user
                  </p>
                </div>

                <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-4">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-400">
                    Total Spent
                  </p>
                  <p className="text-2xl font-extrabold text-emerald-400 mt-1">
                    ₹
                    {(totalSpent[selectedUser.id] || 0).toLocaleString(
                      "en-IN",
                      {
                        maximumFractionDigits: 2,
                      }
                    )}
                  </p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Excludes cancelled orders
                  </p>
                </div>
              </div>

              {/* Contact Info */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-zinc-800/40 border border-zinc-800 rounded-xl p-3.5">
                <div>
                  <span className="text-zinc-500 block">Phone</span>
                  <span className="text-zinc-200 font-medium">
                    {selectedUser.phone || "Not provided"}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Location</span>
                  <span className="text-zinc-200 font-medium capitalize">
                    {selectedUser.address?.city ||
                      selectedUser.address?.street ||
                      "Not specified"}
                  </span>
                </div>
              </div>

              {/* Orders List */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2.5">
                  Order History ({totalOrdersCount})
                </h4>

                {totalOrdersCount === 0 ? (
                  <div className="text-center py-6 px-4 rounded-xl bg-zinc-950/50 border border-zinc-800/80 text-xs text-zinc-500">
                    This user has not placed any orders yet.
                  </div>
                ) : (
                  <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                    {userOrders.map((order) => {
                      const itemsCount = Array.isArray(order.items)
                        ? order.items.reduce(
                            (sum, item) =>
                              sum + (Number(item.quantity ?? item.qty) || 1),
                            0
                          )
                        : 0;
                      const orderDate = order.createdAt
                        ? new Date(order.createdAt).toLocaleDateString(
                            "en-IN",
                            {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            }
                          )
                        : "Recent";

                      return (
                        <div
                          key={order.id}
                          className="flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-950/60 border border-zinc-800/80 hover:border-zinc-700 transition"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <Link
                                to={`/admin/orders/${order.id}`}
                                onClick={() => setSelectedUser(null)}
                                className="font-mono text-xs font-bold text-red-400 hover:text-red-300 underline"
                              >
                                #{String(order.id).slice(0, 8)}
                              </Link>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getOrderStatusBadge(
                                  order.status
                                )}`}
                              >
                                {order.status || "Placed"}
                              </span>
                            </div>
                            <p className="text-[11px] text-zinc-500 mt-1">
                              {orderDate} · {itemsCount}{" "}
                              {itemsCount === 1 ? "item" : "items"}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="text-sm font-bold text-white">
                              ₹
                              {calculateOrderAmount(order).toLocaleString(
                                "en-IN",
                                {
                                  maximumFractionDigits: 2,
                                }
                              )}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white text-sm font-semibold transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Confirmation Modal */}
      {userToToggle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">

            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center ${
                userToToggle.isBlocked
                  ? "bg-emerald-600/10 border border-emerald-500/20 text-emerald-400"
                  : "bg-red-600/10 border border-red-500/20 text-red-400"
              }`}
            >
              <svg
                className="w-6 h-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
            </div>

            <div>
              <h3 className="text-lg font-bold text-white">
                {userToToggle.isBlocked
                  ? "Unblock User"
                  : "Block User"}
              </h3>

              <p className="text-zinc-400 text-sm mt-1">
                Are you sure you want to{" "}

                <span className="font-semibold text-white">
                  {userToToggle.isBlocked
                    ? "restore access for"
                    : "restrict access for"}
                </span>{" "}

                <span className="text-white font-bold">
                  "{userToToggle.name || userToToggle.email}"
                </span>

                ?{" "}

                {userToToggle.isBlocked
                  ? "This user will regain ability to sign in and place orders."
                  : "This user will be prevented from logging into their account."}
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => setUserToToggle(null)}
                className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-sm font-semibold transition"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={isUpdating}
                onClick={handleConfirmToggle}
                className={`px-4 py-2 rounded-xl text-white text-sm font-bold shadow-lg transition disabled:opacity-50 ${
                  userToToggle.isBlocked
                    ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/30"
                    : "bg-red-600 hover:bg-red-700 shadow-red-600/30"
                }`}
              >
                {isUpdating
                  ? "Processing..."
                  : userToToggle.isBlocked
                  ? "Yes, Unblock"
                  : "Yes, Block Account"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminUsers;
