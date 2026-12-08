 import React, { useState, useEffect } from "react";
const API_URL = "https://" + "vyora-backend-yey1" + ".onrender.com";
  const CATEGORY_BADGES = {
  Vegetables: { emoji: "🥬", bg: "#dcfce7" },
  Fruits: { emoji: "🥭", bg: "#fef3c7" },
  Grains: { emoji: "🌾", bg: "#fef9c3" },
  Dairy: { emoji: "🥛", bg: "#e0f2fe" }
};





export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem("vyora_token") || "");
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem("vyora_user");
    return saved ? JSON.parse(saved) : null;
  });

  const [authMode, setAuthMode] = useState("login");
  const [formData, setFormData] = useState({ user_id: "", name: "", role: "customer", village: "", password: "" });
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [cart, setCart] = useState([]);
  const [activeTab, setActiveTab] = useState("shop");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState("");

  const [newProd, setNewProd] = useState({
    name: "",
    category: "Vegetables",
    price: "",
    stock_qty: "",
    image: "https://unsplash.com"
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const fetchProducts = async (cat = selectedCategory) => {
    setLoading(true);
    try {
      const url = cat === "All" ? `${API_URL}/products` : `${API_URL}/products?category=${encodeURIComponent(cat)}`;
      const res = await fetch(url);
      const data = await res.json();
      if (Array.isArray(data)) setProducts(data);
    } catch (err) {
      console.error("Fetch products error:", err);
    }
    setLoading(false);
  };

  const fetchOrders = async (authToken = token) => {
    if (!authToken) return;
    try {
      const res = await fetch(`${API_URL}/orders`, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (Array.isArray(data)) setOrders(data);
    } catch (err) {
      console.error("Fetch orders error:", err);
    }
  };

  useEffect(() => {
    if (currentUser && token) {
      fetchProducts(selectedCategory);
      fetchOrders(token);
    }
  }, [currentUser, selectedCategory]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);

    const endpoint = authMode === "login" ? "/login" : "/signup";
    const payload =
      authMode === "login"
        ? { user_id: formData.user_id, password: formData.password }
        : formData;

    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (!res.ok) {
        setAuthError(data.error || "Authentication failed");
        setAuthLoading(false);
        return;
      }

      localStorage.setItem("vyora_token", data.token);
      localStorage.setItem("vyora_user", JSON.stringify(data.user));
      setToken(data.token);
      setCurrentUser(data.user);
      setActiveTab(data.user.role === "farmer" ? "farmer" : "shop");
      showToast(`Welcome, ${data.user.name}!`);
    } catch (err) {
      setAuthError("Server waking up—please wait 15 seconds and click again.");
    }
    setAuthLoading(false);
  };

  const handleLogout = () => {
    localStorage.removeItem("vyora_token");
    localStorage.removeItem("vyora_user");
    setToken("");
    setCurrentUser(null);
    setCart([]);
  };

  const addToCart = (product) => {
    if (product.stock_qty <= 0) return;
    const existing = cart.find((item) => item.product_id === product.product_id);
    if (existing) {
      if (existing.qty >= product.stock_qty) return showToast("Max available stock reached!");
      setCart(cart.map((item) => (item.product_id === product.product_id ? { ...item, qty: item.qty + 1 } : item)));
    } else {
      setCart([...cart, { ...product, qty: 1 }]);
    }
    showToast(`Added ${product.name} to basket`);
  };
  const updateCartQty = (id, change) => {
    setCart(
      cart
        .map((item) => {
          if (item.product_id !== id) return item;
          if (change > 0 && item.qty + change > item.stock_qty) {
            showToast(`Only ${item.stock_qty} available in stock!`);
            return item;
          }
          return { ...item, qty: item.qty + change };
        })
        .filter((item) => item.qty >= 1)
    );
  };

  

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          items: cart.map((i) => ({ product_id: i.product_id, name: i.name, qty: i.qty }))
        })
      });
      const data = await res.json();

      if (!res.ok) {
        showToast(`⚠️ ${data.error}`);
        await fetchProducts(selectedCategory);
        setLoading(false);
        return;
      }

      setCart([]);
      await fetchProducts(selectedCategory);
      await fetchOrders(token);
      setActiveTab("orders");
      showToast(`✅ Order #${data.order_id} Confirmed! Total: ₹${data.total}`);
    } catch (err) {
      showToast("Checkout failed. Please try again.");
    }
    setLoading(false);
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!newProd.name || !newProd.price || !newProd.stock_qty) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/products`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(newProd)
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(`❌ ${data.error}`);
      } else {
        setNewProd({ ...newProd, name: "", price: "", stock_qty: "" });
        await fetchProducts(selectedCategory);
        showToast("🌱 Harvest listed on Vyora!");
      }
    } catch (err) {
      showToast("Error adding harvest");
    }
    setLoading(false);
  };

  const handleUpdateStock = async (productId, change) => {
    try {
      const res = await fetch(`${API_URL}/products/${productId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ change })
      });
      if (res.ok) await fetchProducts(selectedCategory);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteProduct = async (productId) => {
    try {
      const res = await fetch(`${API_URL}/products/${productId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) return showToast(`🚫 ${data.error}`);
      await fetchProducts(selectedCategory);
      showToast("🗑️ Harvest removed");
    } catch (err) {
      console.error(err);
    }
  };
  if (!currentUser) {
    return (
      <div style={{ minHeight: "100vh", background: "#f0fdf4", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui, sans-serif", padding: 20 }}>
        <div style={{ background: "#fff", padding: 32, borderRadius: 16, boxShadow: "0 10px 25px rgba(0,0,0,0.08)", width: "100%", maxWidth: 420 }}>
          <h1 style={{ margin: "0 0 6px", color: "#15803d", fontSize: 28 }}>🌾 Vyora v2</h1>
          <p style={{ margin: "0 0 20px", color: "#64748b", fontSize: 14 }}>Direct Farm-to-Home Marketplace • Secured by JWT & PostgreSQL</p>

          <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
            <button
              onClick={() => { setAuthMode("login"); setAuthError(""); }}
              style={{ flex: 1, padding: 10, borderRadius: 8, border: "none", fontWeight: 600, cursor: "pointer", background: authMode === "login" ? "#16a34a" : "#e2e8f0", color: authMode === "login" ? "#fff" : "#334155" }}
            >
              Login
            </button>
            <button
              onClick={() => { setAuthMode("signup"); setAuthError(""); }}
              style={{ flex: 1, padding: 10, borderRadius: 8, border: "none", fontWeight: 600, cursor: "pointer", background: authMode === "signup" ? "#16a34a" : "#e2e8f0", color: authMode === "signup" ? "#fff" : "#334155" }}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <input
              placeholder="User ID (e.g., F101 or C201)"
              value={formData.user_id}
              onChange={(e) => setFormData({ ...formData, user_id: e.target.value })}
              required
              style={{ padding: 12, borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14 }}
            />

            {authMode === "signup" && (
              <>
                <input
                  placeholder="Full Name (e.g., Suresh)"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  style={{ padding: 12, borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14 }}
                />
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  style={{ padding: 12, borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14 }}
                >
                  <option value="customer">Customer (Buy Produce)</option>
                  <option value="farmer">Farmer (Sell Harvest)</option>
                </select>
                <input
                  placeholder="Village / City (e.g., Hyderabad)"
                  value={formData.village}
                  onChange={(e) => setFormData({ ...formData, village: e.target.value })}
                  required
                  style={{ padding: 12, borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14 }}
                />
              </>
            )}

            <input
              type="password"
              placeholder={authMode === "signup" ? "Strong Password (e.g., Vyora@123)" : "Password"}
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              required
              style={{ padding: 12, borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14 }}
            />

            {authMode === "signup" && (
              <small style={{ color: "#64748b", fontSize: 12 }}>
                Password Policy: 8+ chars, 1 uppercase, 1 number, 1 special symbol (@, #, $, !)
              </small>
            )}

            {authError && (
              <div style={{ background: "#fef2f2", color: "#dc2626", padding: 10, borderRadius: 8, fontSize: 13 }}>
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              style={{ padding: 12, borderRadius: 8, border: "none", background: "#15803d", color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer" }}
            >
              {authLoading ? "Connecting to Server..." : authMode === "login" ? "Login Securely" : "Create Account"}
            </button>
          </form>

          <div style={{ marginTop: 18, padding: 12, background: "#f8fafc", borderRadius: 8, fontSize: 12, color: "#475569" }}>
            <strong>Quick Test Credentials (Password: Vyora@123):</strong>
            <div>👨‍🌾 Farmer: F101 (Ramesh) or F102 (Lakshmi)</div>
            <div>🛒 Customer: C201 (Indira)</div>
          </div>
        </div>
      </div>
    );
  }
  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const myProducts = products.filter((p) => p.farmer_id === currentUser.user_id);

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", fontFamily: "system-ui, sans-serif" }}>
      {toast && (
        <div style={{ position: "fixed", bottom: 20, right: 20, background: "#0f172a", color: "#fff", padding: "12px 18px", borderRadius: 10, zIndex: 999, boxShadow: "0 8px 20px rgba(0,0,0,0.2)" }}>
          {toast}
        </div>
      )}

      <div style={{ background: "#15803d", color: "#fff", padding: "14px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <strong style={{ fontSize: 22 }}>🌾 Vyora v2</strong>
          <span style={{ marginLeft: 12, fontSize: 13, background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: 20 }}>
            {currentUser.role === "farmer" ? "👨‍🌾" : "🛒"} {currentUser.name} ({currentUser.user_id} • {currentUser.village})
          </span>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          {currentUser.role === "customer" ? (
            <>
              <button onClick={() => setActiveTab("shop")} style={{ padding: "8px 14px", borderRadius: 8, border: "none", cursor: "pointer", fontWeight: 600, background: activeTab === "shop" ? "#fff" : "rgba(255,255,255,0.2)", color: activeTab === "shop" ? "#15803d" : "#fff" }}>
                Market
              </button>
              <button onClick={() => setActiveTab("cart")} style={{ padding: "8px 14px", borderRadius: 8, border: "none", cursor: "pointer", fontWeight: 600, background: activeTab === "cart" ? "#fff" : "rgba(255,255,255,0.2)", color: activeTab === "cart" ? "#15803d" : "#fff" }}>
                Basket ({cart.reduce((s, i) => s + i.qty, 0)})
              </button>
              <button onClick={() => setActiveTab("orders")} style={{ padding: "8px 14px", borderRadius: 8, border: "none", cursor: "pointer", fontWeight: 600, background: activeTab === "orders" ? "#fff" : "rgba(255,255,255,0.2)", color: activeTab === "orders" ? "#15803d" : "#fff" }}>
                My Orders
              </button>
            </>
          ) : (
            <>
              <button onClick={() => setActiveTab("farmer")} style={{ padding: "8px 14px", borderRadius: 8, border: "none", cursor: "pointer", fontWeight: 600, background: activeTab === "farmer" ? "#fff" : "rgba(255,255,255,0.2)", color: activeTab === "farmer" ? "#15803d" : "#fff" }}>
                My Harvest
              </button>
              <button onClick={() => setActiveTab("sales")} style={{ padding: "8px 14px", borderRadius: 8, border: "none", cursor: "pointer", fontWeight: 600, background: activeTab === "sales" ? "#fff" : "rgba(255,255,255,0.2)", color: activeTab === "sales" ? "#15803d" : "#fff" }}>
                My Sales
              </button>
            </>
          )}
          <button onClick={handleLogout} style={{ padding: "8px 14px", borderRadius: 8, border: "none", cursor: "pointer", background: "#dc2626", color: "#fff", fontWeight: 600 }}>
            Logout
          </button>
        </div>
      </div>

      <div style={{ maxWidth: 1000, margin: "24px auto", padding: "0 16px" }}>
        {currentUser.role === "customer" && activeTab === "shop" && (
          <>
            <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
              {["All", "Vegetables", "Fruits", "Grains", "Dairy"].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  style={{ padding: "8px 16px", borderRadius: 20, border: "none", cursor: "pointer", fontWeight: 600, background: selectedCategory === cat ? "#16a34a" : "#e2e8f0", color: selectedCategory === cat ? "#fff" : "#334155" }}
                >
                  {cat}
                </button>
              ))}
            </div>

            {loading ? (
              <p>Loading fresh harvest from PostgreSQL...</p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 18 }}>
                {products.map((p) => (
                  <div key={p.product_id} style={{ background: "#fff", borderRadius: 12, overflow: "hidden", boxShadow: "0 4px 12px rgba(0,0,0,0.06)" }}>
                    <div style={{ width: "100%", height: 140, background: (CATEGORY_BADGES[p.category] || CATEGORY_BADGES.Vegetables).bg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 56 }}>
  {(CATEGORY_BADGES[p.category] || CATEGORY_BADGES.Vegetables).emoji}
</div>




                    <div style={{ padding: 14 }}>
                      <span style={{ fontSize: 11, background: "#dcfce7", color: "#166534", padding: "3px 8px", borderRadius: 12, fontWeight: 600 }}>{p.category}</span>
                      <h3 style={{ margin: "8px 0 4px" }}>{p.name}</h3>
                      <p style={{ margin: "0 0 10px", fontSize: 12, color: "#64748b" }}>By {p.farmer_name} ({p.farmer_village})</p>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                        <strong style={{ fontSize: 18, color: "#15803d" }}>₹{p.price}</strong>
                        <span style={{ fontSize: 12, color: p.stock_qty > 0 ? "#475569" : "#dc2626" }}>
                          {p.stock_qty > 0 ? `${p.stock_qty} in stock` : "Sold Out"}
                        </span>
                      </div>
                      <button
                        onClick={() => addToCart(p)}
                        disabled={p.stock_qty <= 0}
                        style={{ width: "100%", padding: 10, borderRadius: 8, border: "none", fontWeight: 600, cursor: p.stock_qty > 0 ? "pointer" : "not-allowed", background: p.stock_qty > 0 ? "#16a34a" : "#cbd5e1", color: "#fff" }}
                      >
                        {p.stock_qty > 0 ? "+ Add to Basket" : "Out of Stock"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {currentUser.role === "customer" && activeTab === "cart" && (
          <div style={{ background: "#fff", padding: 24, borderRadius: 12, boxShadow: "0 4px 12px rgba(0,0,0,0.06)" }}>
            <h2 style={{ marginTop: 0 }}>🛒 Your Basket</h2>
            {cart.length === 0 ? (
              <p style={{ color: "#64748b" }}>Your basket is empty.</p>
            ) : (
              <>
                {cart.map((item) => (
                  <div key={item.product_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #e2e8f0" }}>
                    <div>
                      <strong>{item.name}</strong>
                      <div style={{ fontSize: 13, color: "#64748b" }}>₹{item.price} each</div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <button onClick={() => updateCartQty(item.product_id, -1)} style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid #cbd5e1", cursor: "pointer" }}>-</button>
                      <strong>{item.qty}</strong>
                      <button onClick={() => updateCartQty(item.product_id, 1)} style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid #cbd5e1", cursor: "pointer" }}>+</button>
                      <strong style={{ minWidth: 60, textAlign: "right" }}>₹{item.price * item.qty}</strong>
                    </div>
                  </div>
                ))}
                <div style={{ marginTop: 20, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h3>Total: ₹{cartTotal}</h3>
                  <button onClick={handleCheckout} disabled={loading} style={{ padding: "12px 24px", borderRadius: 8, border: "none", background: "#15803d", color: "#fff", fontWeight: 700, fontSize: 16, cursor: "pointer" }}>
                    {loading ? "Processing Atomic Order..." : "Confirm & Pay"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {currentUser.role === "customer" && activeTab === "orders" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h2 style={{ margin: 0 }}>📦 My Orders</h2>
            {orders
              .filter((o) => o.customer_id === currentUser.user_id)
              .map((o) => {
                const parsedItems = typeof o.items === "string" ? JSON.parse(o.items) : o.items;
                return (
                  <div key={o.order_id} style={{ background: "#fff", padding: 18, borderRadius: 12, boxShadow: "0 4px 12px rgba(0,0,0,0.06)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                      <strong>Order #{o.order_id}</strong>
                      <strong style={{ color: "#15803d" }}>Total Paid: ₹{o.total}</strong>
                    </div>
                    {parsedItems.map((it, idx) => (
                      <div key={idx} style={{ fontSize: 14, color: "#475569" }}>
                        • {it.name} × {it.qty} (₹{it.price * it.qty})
                      </div>
                    ))}
                  </div>
                );
              })}
          </div>
        )}

        {currentUser.role === "farmer" && activeTab === "farmer" && (
          <>
            <form onSubmit={handleAddProduct} style={{ background: "#fff", padding: 20, borderRadius: 12, marginBottom: 24, boxShadow: "0 4px 12px rgba(0,0,0,0.06)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
              <input placeholder="Crop Name" value={newProd.name} onChange={(e) => setNewProd({ ...newProd, name: e.target.value })} required style={{ padding: 10, borderRadius: 8, border: "1px solid #cbd5e1" }} />
              <select value={newProd.category} onChange={(e) => setNewProd({ ...newProd, category: e.target.value })} style={{ padding: 10, borderRadius: 8, border: "1px solid #cbd5e1" }}>
                <option>Vegetables</option>
                <option>Fruits</option>
                <option>Grains</option>
                <option>Dairy</option>
              </select>
              <input type="number" placeholder="Price (₹)" value={newProd.price} onChange={(e) => setNewProd({ ...newProd, price: e.target.value })} required style={{ padding: 10, borderRadius: 8, border: "1px solid #cbd5e1" }} />
              <input type="number" placeholder="Stock Qty" value={newProd.stock_qty} onChange={(e) => setNewProd({ ...newProd, stock_qty: e.target.value })} required style={{ padding: 10, borderRadius: 8, border: "1px solid #cbd5e1" }} />
              <input placeholder="Image URL" value={newProd.image} onChange={(e) => setNewProd({ ...newProd, image: e.target.value })} style={{ padding: 10, borderRadius: 8, border: "1px solid #cbd5e1" }} />
              <button type="submit" style={{ padding: 10, borderRadius: 8, border: "none", background: "#15803d", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                + List Harvest
              </button>
            </form>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 18 }}>
              {myProducts.map((p) => (
                <div key={p.product_id} style={{ background: "#fff", borderRadius: 12, padding: 14, boxShadow: "0 4px 12px rgba(0,0,0,0.06)" }}>
                 <div style={{ width: "100%", height: 120, background: (CATEGORY_BADGES[p.category] || CATEGORY_BADGES.Vegetables).bg, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 48 }}>
  {(CATEGORY_BADGES[p.category] || CATEGORY_BADGES.Vegetables).emoji}
</div>




                  <h3 style={{ margin: "10px 0 4px" }}>{p.name}</h3>
                  <p style={{ margin: "0 0 10px", fontSize: 13, color: "#475569" }}>₹{p.price} • Stock: {p.stock_qty}</p>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => handleUpdateStock(p.product_id, 5)} style={{ flex: 1, padding: 8, borderRadius: 6, border: "none", background: "#dcfce7", color: "#166534", fontWeight: 600, cursor: "pointer" }}>+5 Stock</button>
                    <button onClick={() => handleDeleteProduct(p.product_id)} style={{ padding: 8, borderRadius: 6, border: "none", background: "#fee2e2", color: "#dc2626", fontWeight: 600, cursor: "pointer" }}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {currentUser.role === "farmer" && activeTab === "sales" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h2 style={{ margin: 0 }}>💰 My Sales & Earnings</h2>
            {orders.map((o) => {
              const parsedItems = typeof o.items === "string" ? JSON.parse(o.items) : o.items;
              const mine = parsedItems.filter((i) => i.farmer_id === currentUser.user_id);
              if (mine.length === 0) return null;
              const earned = mine.reduce((s, i) => s + i.price * i.qty, 0);
              return (
                <div key={o.order_id} style={{ background: "#fff", padding: 18, borderRadius: 12, boxShadow: "0 4px 12px rgba(0,0,0,0.06)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <strong>Order #{o.order_id} (Buyer: {o.customer_id})</strong>
                    <strong style={{ color: "#15803d" }}>Earned: ₹{earned}</strong>
                  </div>
                  {mine.map((it, idx) => (
                    <div key={idx} style={{ fontSize: 14, color: "#475569", marginTop: 4 }}>
                      • {it.name} × {it.qty} = ₹{it.price * it.qty}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
