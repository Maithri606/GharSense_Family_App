
// GharSense: Firebase-backed family household planner.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  sendPasswordResetEmail, onAuthStateChanged, updateProfile, signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, collection, addDoc,
  getDocs, query, orderBy, deleteDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Existing GharSense Firebase configuration — keep these values.
const firebaseConfig = {
  apiKey: "AIzaSyCPTVNQG56pUNOpxul3wBdaTOZnbpXDDpY",
  authDomain: "gharsense.firebaseapp.com",
  projectId: "gharsense",
  storageBucket: "gharsense.firebasestorage.app",
  messagingSenderId: "563605367343",
  appId: "1:563605367343:web:a0035b9a2d3dce033c34da",
  measurementId: "G-XRR8MJZTN2"
};

const firebaseConfigured =
  !firebaseConfig.apiKey.startsWith("PASTE_") &&
  !firebaseConfig.projectId.startsWith("PASTE_");

let auth, db, currentUser = null, household = null;
let items = [], activities = [], expenses = [];

if (firebaseConfigured) {
  const fb = initializeApp(firebaseConfig);
  auth = getAuth(fb);
  db = getFirestore(fb);
}

const $ = id => document.getElementById(id);

const money = n =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(n) || 0);

const roundQty = n =>
  Math.round((Number(n) || 0) * 100) / 100;

const qtyText = n => String(roundQty(n));

const localISO = (d = new Date()) => {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 10);
};

const todayISO = () => localISO();

const dateText = value => {
  if (!value) return "—";
  const d = value.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
      });
};

const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
};

const esc = s =>
  String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

const catEmoji = c => ({
  Groceries: "🛒",
  Dairy: "🥛",
  Vegetables: "🥬",
  Cleaning: "🧽",
  "Personal care": "🪥",
  "Other essentials": "🏠"
}[c] || "📦");

// Item-specific icons, with category icons as a fallback.
function itemEmoji(item) {
  const n = String(item?.name || "").toLowerCase();

  const byName = [
    [/(rice|atta|flour|dal|pulse|wheat)/, "🌾"],
    [/(milk|curd|yogurt|cheese|paneer|butter)/, "🥛"],
    [/(tomato|potato|onion|carrot|vegetable|spinach|fruit|apple|banana)/, "🥦"],
    [/(soap|detergent|dishwash|cleaner|phenyl|floor|toilet)/, "🧼"],
    [/(toothpaste|toothbrush|shampoo|conditioner|lotion|cream|sanitary)/, "🪥"],
    [/(oil|ghee)/, "🫙"],
    [/(tea|coffee)/, "☕"]
  ];

  return (byName.find(([re]) => re.test(n)) || [])[1]
    || catEmoji(item?.category);
}

function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2800);
}

function authError(msg) {
  $("authError").textContent = msg;
  $("authError").classList.remove("hidden");
}

function clearAuthError() {
  $("authError").classList.add("hidden");
}

function showAuth(mode) {
  ["signInForm", "signUpForm", "resetForm"].forEach(id => {
    $(id).classList.toggle("hidden", id !== mode);
  });

  $("authSwitch").classList.toggle("hidden", mode === "resetForm");
  $("authHeading").classList.toggle("hidden", mode === "resetForm");

  clearAuthError();

  if (mode === "signInForm") {
    $("authHeading").innerHTML =
      '<span class="eyebrow">WELCOME HOME</span>' +
      '<h2>Sign in to your home</h2>' +
      '<p class="muted">Your family’s household space is waiting.</p>';

    $("authSwitch").innerHTML =
      'New to GharSense? <button type="button" class="text-button" id="showSignUp">Create a family account</button>';

    $("showSignUp").onclick = () => showAuth("signUpForm");
  } else if (mode === "signUpForm") {
    $("authHeading").innerHTML =
      '<span class="eyebrow">LET’S MAKE A HOME FOR IT ALL</span>' +
      '<h2>Create your account</h2>' +
      '<p class="muted">Start a shared space for your family.</p>';

    $("authSwitch").innerHTML =
      'Already have an account? <button type="button" class="text-button" id="showSignIn">Sign in</button>';

    $("showSignIn").onclick = () => showAuth("signInForm");
  }
}

function requireFirebase() {
  if (!firebaseConfigured) {
    authError("Firebase is not configured. Check your Firebase configuration in app.js.");
    return false;
  }
  return true;
}

$("showSignUp").onclick = () => showAuth("signUpForm");

$("forgotLink").onclick = () => {
  showAuth("resetForm");
  $("authHeading").innerHTML =
    '<span class="eyebrow">ACCOUNT RECOVERY</span><h2>Reset your password</h2>';
};

$("backToSignIn").onclick = () => showAuth("signInForm");

$("signInForm").addEventListener("submit", async e => {
  e.preventDefault();
  clearAuthError();

  if (!requireFirebase()) return;

  try {
    await signInWithEmailAndPassword(
      auth,
      $("signInEmail").value.trim(),
      $("signInPassword").value
    );
  } catch (err) {
    authError(friendlyAuthError(err));
  }
});

$("signUpForm").addEventListener("submit", async e => {
  e.preventDefault();
  clearAuthError();

  if (!requireFirebase()) return;

  if ($("signUpPassword").value !== $("signUpConfirm").value) {
    authError("Your passwords do not match.");
    return;
  }

  try {
    const cred = await createUserWithEmailAndPassword(
      auth,
      $("signUpEmail").value.trim(),
      $("signUpPassword").value
    );

    await updateProfile(cred.user, {
      displayName: $("signUpName").value.trim()
    });
  } catch (err) {
    authError(friendlyAuthError(err));
  }
});

$("resetForm").addEventListener("submit", async e => {
  e.preventDefault();
  clearAuthError();

  if (!requireFirebase()) return;

  try {
    await sendPasswordResetEmail(auth, $("resetEmail").value.trim());
    toast("Password reset email sent. Please check your inbox.");
    showAuth("signInForm");
  } catch (err) {
    authError(friendlyAuthError(err));
  }
});

function friendlyAuthError(e) {
  const map = {
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/user-not-found": "No account was found with this email.",
    "auth/email-already-in-use": "An account already exists with this email.",
    "auth/weak-password": "Choose a stronger password (at least 6 characters).",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/too-many-requests": "Too many attempts. Please try again later."
  };

  return map[e.code] || e.message || "Something went wrong. Please try again.";
}

// AUTHENTICATION

onAuthStateChangedSafe();

function onAuthStateChangedSafe() {
  if (!firebaseConfigured) return;

  onAuthStateChanged(auth, async user => {
    currentUser = user;

    if (user) {
      $("authView").classList.add("hidden");
      $("appView").classList.remove("hidden");

      try {
        await loadFamilyData();
      } catch (err) {
        console.error(err);
        toast("Unable to load household data: " + err.message);
      }
    } else {
      household = null;
      items = [];
      activities = [];
      expenses = [];

      $("appView").classList.add("hidden");
      $("authView").classList.remove("hidden");
      showAuth("signInForm");
    }
  });
}

$("signOutButton").onclick = async () => {
  if (auth) await signOut(auth);
};

$("profileButton").onclick = openHouseholdSettings;

$("todayLabel").textContent = new Date().toLocaleDateString("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric"
});

// HOUSEHOLD DATA

async function loadFamilyData() {
  const profileRef = doc(db, "users", currentUser.uid);
  const profileSnap = await getDoc(profileRef);

  $("profileName").textContent =
    currentUser.displayName || currentUser.email.split("@")[0];

  $("profileEmail").textContent = currentUser.email;

  $("profileInitials").textContent =
    initials(currentUser.displayName || currentUser.email);

  $("topAvatar").textContent =
    initials(currentUser.displayName || currentUser.email);

  $("welcomeName").textContent =
    (currentUser.displayName || "there").split(" ")[0];

  if (!profileSnap.exists() || !profileSnap.data().householdId) {
    openSetupModal();
    return;
  }

  const householdId = profileSnap.data().householdId;
  const hSnap = await getDoc(doc(db, "households", householdId));

  if (!hSnap.exists()) {
    toast("Your household record could not be found.");
    return;
  }

  household = { id: householdId, ...hSnap.data() };

  await refreshCollections();
  renderAll();
}

function initials(s) {
  return String(s || "U")
    .split(/[\s@]/)
    .filter(Boolean)
    .slice(0, 2)
    .map(x => x[0].toUpperCase())
    .join("") || "U";
}

function householdCol(name) {
  return collection(db, "households", household.id, name);
}

async function refreshCollections() {
  const [i, a, e] = await Promise.all([
    getDocs(householdCol("items")),
    getDocs(query(householdCol("activities"), orderBy("date", "desc"))),
    getDocs(query(householdCol("expenses"), orderBy("date", "desc")))
  ]);

  items = i.docs.map(d => ({ id: d.id, ...d.data() }));
  activities = a.docs.map(d => ({ id: d.id, ...d.data() }));
  expenses = e.docs.map(d => ({ id: d.id, ...d.data() }));
}

function openSetupModal() {
  openModal("Create your family space", "A SHARED HOME", $("setupTemplate").innerHTML);

  $("setupForm").addEventListener("submit", async e => {
    e.preventDefault();

    const f = new FormData(e.target);
    const name = String(f.get("homeName") || "").trim();
    const members = Number(f.get("members"));
    const budget = Number(f.get("budget")) || 0;

    try {
      const hRef = doc(collection(db, "households"));

      await setDoc(hRef, {
        name,
        members,
        budget,
        ownerId: currentUser.uid,
        createdAt: serverTimestamp()
      });

      await setDoc(doc(db, "users", currentUser.uid), {
        name: currentUser.displayName || currentUser.email,
        householdId: hRef.id,
        role: "Admin",
        createdAt: serverTimestamp()
      });

      household = { id: hRef.id, name, members, budget };

      closeModal();
      await refreshCollections();
      renderAll();

      toast("Your family space is ready!");
    } catch (err) {
      toast("Could not create household: " + err.message);
    }
  });
}

// EDITABLE PROFILE AND HOUSEHOLD SETTINGS

function openHouseholdSettings() {
  if (!household) return;

  openModal(
    "Household & profile settings",
    "EDIT YOUR HOME",
    `<form id="settingsForm" class="modal-form">
      <label>
        Your display name
        <input name="displayName" required maxlength="60"
          value="${esc(currentUser.displayName || currentUser.email.split("@")[0])}">
      </label>

      <label>
        Family / household name
        <input name="homeName" required maxlength="60"
          value="${esc(household.name || "")}">
      </label>

      <div class="form-two">
        <label>
          Family members
          <input name="members" type="number" min="1" max="30"
            required value="${Number(household.members) || 1}">
        </label>

        <label>
          Monthly budget (₹)
          <input name="budget" type="number" min="0" step="100"
            value="${Number(household.budget) || 0}">
        </label>
      </div>

      <p class="modal-help">
        Changes to the household name, member count and budget
        are shared across this family space.
      </p>

      <button class="btn btn-primary btn-wide" type="submit">
        Save household settings →
      </button>
    </form>`
  );

  $("settingsForm").onsubmit = async e => {
    e.preventDefault();

    const f = new FormData(e.target);
    const displayName = String(f.get("displayName")).trim();
    const name = String(f.get("homeName")).trim();
    const members = Number(f.get("members"));
    const budget = Number(f.get("budget")) || 0;

    try {
      await updateProfile(currentUser, { displayName });

      await setDoc(
        doc(db, "users", currentUser.uid),
        {
          name: displayName,
          householdId: household.id,
          role: "Admin",
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );

      await setDoc(
        doc(db, "households", household.id),
        {
          name,
          members,
          budget,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );

      currentUser = auth.currentUser;
      household = { ...household, name, members, budget };

      closeModal();
      await loadFamilyData();

      toast("Household settings updated.");
    } catch (err) {
      toast("Could not save settings: " + err.message);
    }
  };
}

// MODALS

function openModal(title, eyebrow, html) {
  $("modalTitle").textContent = title;
  $("modalEyebrow").textContent = eyebrow;
  $("modalBody").innerHTML = html;
  $("modalBackdrop").classList.remove("hidden");
}

function closeModal() {
  $("modalBackdrop").classList.add("hidden");
  $("modalBody").innerHTML = "";
}

$("modalClose").onclick = closeModal;

$("modalBackdrop").addEventListener("click", e => {
  if (e.target === $("modalBackdrop")) closeModal();
});

async function saveDoc(col, data) {
  return addDoc(householdCol(col), {
    ...data,
    createdBy: currentUser.displayName || currentUser.email,
    createdAt: serverTimestamp()
  });
}

// INVENTORY: ADD, EDIT, DUPLICATE PREVENTION

function itemForm(item = null) {
  openModal(
    item ? "Edit household item" : "Add household item",
    "HOME INVENTORY",
    `<form id="itemForm" class="modal-form">

      <label>
        Item name
        <input name="name" required maxlength="70"
          value="${esc(item?.name || "")}" placeholder="e.g. Rice">
      </label>

      <div class="form-two">
        <label>
          Category
          <select name="category" required>
            ${["Groceries", "Dairy", "Vegetables", "Cleaning", "Personal care", "Other essentials"]
              .map(c => `<option value="${esc(c)}" ${item?.category === c ? "selected" : ""}>${esc(c)}</option>`)
              .join("")}
          </select>
        </label>

        <label>
          Unit
          <select name="unit" required>
            ${["kg", "g", "L", "ml", "packets", "pieces", "bottles", "boxes"]
              .map(u => `<option value="${u}" ${item?.unit === u ? "selected" : ""}>${u}</option>`)
              .join("")}
          </select>
        </label>
      </div>

      <div class="form-two">
        <label>
          Current quantity
          <input name="quantity" type="number" min="0" step="0.01"
            required value="${item?.quantity ?? ""}" placeholder="e.g. 5">
        </label>

        <label>
          Minimum stock level
          <input name="minimum" type="number" min="0" step="0.01"
            value="${item?.minimum ?? 1}" required>
        </label>
      </div>

      <div class="form-two">
        <label>
          Last purchase date
          <input name="lastPurchase" type="date"
            value="${item?.lastPurchase || todayISO()}">
        </label>

        <label>
          Expiry date (optional)
          <input name="expiry" type="date" value="${item?.expiry || ""}">
        </label>
      </div>

      <label>
        Usual purchase price (₹)
        <input name="price" type="number" min="0" step="0.01"
          value="${item?.price ?? ""}" placeholder="Optional">
      </label>

      <button class="btn btn-primary btn-wide" type="submit">
        ${item ? "Save changes" : "Add to my home"} →
      </button>
    </form>`
  );

  $("itemForm").onsubmit = async e => {
    e.preventDefault();

    const f = new FormData(e.target);
    const name = String(f.get("name") || "").trim();
    const category = String(f.get("category") || "Other essentials");

    const data = {
      name,
      category,
      unit: String(f.get("unit")),
      quantity: roundQty(f.get("quantity")),
      minimum: roundQty(f.get("minimum")),
      lastPurchase: String(f.get("lastPurchase") || ""),
      expiry: String(f.get("expiry") || ""),
      price: roundQty(f.get("price"))
    };

    // Prevent duplicate item names in the same household.
    const duplicate = items.find(x =>
      x.id !== item?.id &&
      String(x.name || "").trim().toLowerCase() === name.toLowerCase()
    );

    if (duplicate) {
      toast(`“${duplicate.name}” is already in your inventory. Edit that entry instead.`);
      return;
    }

    try {
      if (item) {
        await setDoc(
          doc(db, "households", household.id, "items", item.id),
          { ...item, ...data, updatedAt: serverTimestamp() }
        );
      } else {
        await saveDoc("items", data);
      }

      closeModal();
      await refreshCollections();
      renderAll();

      toast(item ? "Item updated" : "Item added to your home");
    } catch (err) {
      toast("Could not save item: " + err.message);
    }
  };
}

// PURCHASE HISTORY

function purchaseForm() {
  if (!items.length) {
    toast("Add a household item first.");
    return;
  }

  openModal(
    "Record a purchase",
    "PURCHASE HISTORY",
    `<form id="purchaseForm" class="modal-form">

      <label>
        Household item
        <select name="itemId" required>
          ${items.map(i => `<option value="${i.id}">${esc(i.name)}</option>`).join("")}
        </select>
      </label>

      <div class="form-two">
        <label>
          Quantity purchased
          <input name="quantity" type="number" min="0.01"
            step="0.01" required placeholder="e.g. 2">
        </label>

        <label>
          Total amount (₹)
          <input name="amount" type="number" min="0"
            step="0.01" required placeholder="e.g. 180">
        </label>
      </div>

      <label>
        Purchase date
        <input name="date" type="date" value="${todayISO()}" required>
      </label>

      <label>
        Store / note (optional)
        <input name="note" placeholder="e.g. Weekly grocery shopping">
      </label>

      <button class="btn btn-primary btn-wide" type="submit">
        Save purchase →
      </button>
    </form>`
  );

  $("purchaseForm").onsubmit = async e => {
    e.preventDefault();

    const f = new FormData(e.target);
    const item = items.find(x => x.id === f.get("itemId"));
    const qty = Number(f.get("quantity"));
    const amount = Number(f.get("amount"));

    if (!item || qty <= 0 || amount < 0) {
      toast("Please check the purchase details.");
      return;
    }

    try {
      await saveDoc("activities", {
        itemId: item.id,
        itemName: item.name,
        type: "Purchase",
        quantity: roundQty(qty),
        unit: item.unit,
        amount: roundQty(amount),
        date: f.get("date"),
        note: f.get("note")
      });

      await setDoc(
        doc(db, "households", household.id, "items", item.id),
        {
          ...item,
          quantity: roundQty(Number(item.quantity) + qty),
          lastPurchase: f.get("date"),
          price: roundQty(amount / qty)
        }
      );

      closeModal();
      await refreshCollections();
      renderAll();

      toast("Purchase saved and stock updated");
    } catch (err) {
      toast(err.message);
    }
  };
}

// HOUSEHOLD CONSUMPTION

function usageForm() {
  if (!items.length) {
    toast("Add a household item first.");
    return;
  }

  openModal(
    "Record household usage",
    "CONSUMPTION HISTORY",
    `<form id="usageForm" class="modal-form">

      <label>
        Household item
        <select name="itemId" required>
          ${items.map(i =>
            `<option value="${i.id}">${esc(i.name)} · ${qtyText(i.quantity)} ${esc(i.unit)} available</option>`
          ).join("")}
        </select>
      </label>

      <div class="form-two">
        <label>
          Quantity used
          <input name="quantity" type="number" min="0.01"
            step="0.01" required placeholder="e.g. 0.5">
        </label>

        <label>
          Date used
          <input name="date" type="date" value="${todayISO()}" required>
        </label>
      </div>

      <label>
        Note (optional)
        <input name="note" placeholder="e.g. Family meal preparation">
      </label>

      <button class="btn btn-primary btn-wide" type="submit">
        Save usage →
      </button>
    </form>`
  );

  $("usageForm").onsubmit = async e => {
    e.preventDefault();

    const f = new FormData(e.target);
    const item = items.find(x => x.id === f.get("itemId"));
    const qty = Number(f.get("quantity"));

    if (!item || qty <= 0) {
      toast("Please enter a valid quantity.");
      return;
    }

    if (qty > Number(item.quantity)) {
      toast("Usage cannot exceed the available stock.");
      return;
    }

    try {
      await saveDoc("activities", {
        itemId: item.id,
        itemName: item.name,
        type: "Usage",
        quantity: roundQty(qty),
        unit: item.unit,
        amount: 0,
        date: f.get("date"),
        note: f.get("note")
      });

      await setDoc(
        doc(db, "households", household.id, "items", item.id),
        {
          ...item,
          quantity: roundQty(Number(item.quantity) - qty)
        }
      );

      closeModal();
      await refreshCollections();
      renderAll();

      toast("Usage saved and stock updated");
    } catch (err) {
      toast(err.message);
    }
  };
}

// FAMILY EXPENSES: ADD AND EDIT

function expenseForm(existing = null) {
  openModal(
    existing ? "Edit family expense" : "Add family expense",
    "HOUSEHOLD BUDGET",
    `<form id="expenseForm" class="modal-form">

      <label>
        Description
        <input name="description" required maxlength="100"
          value="${esc(existing?.description || "")}"
          placeholder="e.g. Monthly grocery shopping">
      </label>

      <div class="form-two">
        <label>
          Category
          <select name="category">
            ${["Groceries", "Utilities", "Household supplies", "Transport", "Education", "Other"]
              .map(x => `<option value="${x}" ${existing?.category === x ? "selected" : ""}>${x}</option>`)
              .join("")}
          </select>
        </label>

        <label>
          Amount (₹)
          <input name="amount" type="number" min="0.01" step="0.01"
            required value="${existing?.amount ?? ""}" placeholder="e.g. 1250">
        </label>
      </div>

      <label>
        Date
        <input name="date" type="date"
          value="${existing?.date || todayISO()}" required>
      </label>

      <button class="btn btn-primary btn-wide" type="submit">
        ${existing ? "Save changes" : "Save expense"} →
      </button>
    </form>`
  );

  $("expenseForm").onsubmit = async e => {
    e.preventDefault();

    const f = new FormData(e.target);

    const data = {
      description: String(f.get("description")).trim(),
      category: String(f.get("category")),
      amount: roundQty(f.get("amount")),
      date: String(f.get("date"))
    };

    try {
      if (existing) {
        await setDoc(
          doc(db, "households", household.id, "expenses", existing.id),
          { ...existing, ...data, updatedAt: serverTimestamp() }
        );
      } else {
        await saveDoc("expenses", data);
      }

      closeModal();
      await refreshCollections();
      renderAll();

      toast(existing ? "Expense updated" : "Family expense saved");
    } catch (err) {
      toast("Could not save expense: " + err.message);
    }
  };
}

// DASHBOARD AND INVENTORY

function currentMonthExpenses() {
  const start = monthStart();
  return expenses.filter(x => new Date(x.date + "T00:00:00") >= start);
}

function isLow(i) {
  return Number(i.quantity) <= Number(i.minimum);
}

function renderAll() {
  if (!household) return;

  $("sideHomeName").textContent = household.name || "Our Home";
  $("sideFamilyCount").textContent = `${household.members || 1} family members`;
  $("bannerHomeName").textContent = household.name || "Welcome to your home";

  $("metricItems").textContent = items.length;
  $("metricSpend").textContent =
    money(currentMonthExpenses().reduce((s, x) => s + Number(x.amount), 0));
  $("metricLow").textContent = items.filter(isLow).length;
  $("metricMembers").textContent = household.members || 1;
  $("inventoryNavCount").textContent = items.length;

  $("overviewSpend").textContent =
    money(currentMonthExpenses().reduce((s, x) => s + Number(x.amount), 0));

  $("spendEntryCount").textContent =
    `${currentMonthExpenses().length} entries`;

  renderLowStock();
  renderSpendChart();
  renderRecent();
  renderInventory();
  renderActivity();
  renderExpenses();
  renderForecastOptions();
  renderInsights();
}

function renderLowStock() {
  const low = items.filter(isLow);

  $("lowStockList").innerHTML = low.length
    ? low.slice(0, 5).map(i => `
        <div class="activity-line">
          <span class="item-emoji">${itemEmoji(i)}</span>
          <div class="activity-main">
            <strong>${esc(i.name)}</strong>
            <small>${qtyText(i.quantity)} ${esc(i.unit)} available · minimum ${qtyText(i.minimum)}</small>
          </div>
          <span class="status status-low">Low stock</span>
        </div>
      `).join("")
    : `
      <div class="empty-state compact-empty">
        <span>✳</span>
        <strong>${items.length ? "All looking good" : "Your inventory is waiting"}</strong>
        <p>${items.length
          ? "No items are below their minimum level."
          : "Add household items to start tracking stock."}</p>
      </div>
    `;
}

function renderSpendChart() {
  const data = [];

  for (let k = 5; k >= 0; k--) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - k);

    const key =
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

    data.push({
      label: d.toLocaleDateString("en-IN", { month: "short" }),
      value: expenses
        .filter(e => e.date?.startsWith(key))
        .reduce((s, e) => s + Number(e.amount), 0)
    });
  }

  const max = Math.max(...data.map(x => x.value), 1);

  $("spendMiniChart").innerHTML = data.some(x => x.value)
    ? data.map(x => `
        <div class="mini-bar"
          title="${x.label}: ${money(x.value)}"
          style="height:${Math.max(5, x.value / max * 78)}%">
        </div>
      `).join("")
    : `<div class="chart-empty">Add expenses to see your spending pattern.</div>`;
}

function renderRecent() {
  const recent = activities.slice(0, 5);

  $("recentActivity").innerHTML = recent.length
    ? `
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>DATE</th>
              <th>ITEM</th>
              <th>ACTIVITY</th>
              <th>QUANTITY</th>
              <th>AMOUNT</th>
            </tr>
          </thead>
          <tbody>${recent.map(activityRow).join("")}</tbody>
        </table>
      </div>
    `
    : `
      <div class="empty-state">
        <span>↗</span>
        <strong>Your family activity will appear here</strong>
        <p>Record a purchase or usage entry to get started.</p>
      </div>
    `;
}

function activityRow(a) {
  return `
    <tr>
      <td>${dateText(a.date)}</td>
      <td>
        <span class="item-name">
          ${itemEmoji(items.find(i => i.id === a.itemId) || { name: a.itemName })}
          ${esc(a.itemName)}
        </span>
      </td>
      <td>
        <span class="status ${a.type === "Purchase" ? "status-good" : "status-low"}">
          ${esc(a.type)}
        </span>
      </td>
      <td>${qtyText(a.quantity)} ${esc(a.unit || "")}</td>
      <td>${a.amount ? money(a.amount) : "—"}</td>
    </tr>
  `;
}

function renderInventory() {
  const term = ($("inventorySearch").value || "").toLowerCase();
  const cat = $("categoryFilter").value;
  const stock = $("stockFilter").value;

  const filtered = items.filter(i =>
    (i.name || "").toLowerCase().includes(term) &&
    (cat === "all" || i.category === cat) &&
    (
      stock === "all" ||
      (stock === "low" ? isLow(i) : !isLow(i))
    )
  );

  $("inventoryRows").innerHTML = filtered.map(i => `
    <tr>
      <td>
        <span class="item-name">
          <span class="item-emoji">${itemEmoji(i)}</span>
          ${esc(i.name)}
        </span>
      </td>
      <td>${esc(i.category)}</td>
      <td><strong>${qtyText(i.quantity)} ${esc(i.unit)}</strong></td>
      <td>${qtyText(i.minimum)} ${esc(i.unit)}</td>
      <td>${dateText(i.lastPurchase)}</td>
      <td>
        <span class="status ${isLow(i) ? "status-low" : "status-good"}">
          ${isLow(i) ? "Low stock" : "In stock"}
        </span>
      </td>
      <td>
        <button class="row-action" data-edit="${i.id}" title="Edit item">···</button>
      </td>
    </tr>
  `).join("");

  $("inventoryEmpty").classList.toggle("hidden", filtered.length > 0);
  $("inventoryRows").closest("table").classList.toggle("hidden", filtered.length === 0);

  document.querySelectorAll("[data-edit]").forEach(b => {
    b.onclick = () => {
      const item = items.find(i => i.id === b.dataset.edit);
      if (item) itemForm(item);
    };
  });
}

function renderActivity() {
  $("activityRows").innerHTML = activities.map(a => `
    <tr>
      <td>${dateText(a.date)}</td>
      <td>${esc(a.itemName)}</td>
      <td>
        <span class="status ${a.type === "Purchase" ? "status-good" : "status-low"}">
          ${esc(a.type)}
        </span>
      </td>
      <td>${qtyText(a.quantity)} ${esc(a.unit || "")}</td>
      <td>${a.amount ? money(a.amount) : "—"}</td>
      <td>${esc(a.createdBy || "Family member")}</td>
    </tr>
  `).join("");

  $("activityEmpty").classList.toggle("hidden", activities.length > 0);
  $("activityRows").closest("table").classList.toggle("hidden", activities.length === 0);
}

// EXPENSE HISTORY, EDITING AND BUDGET FORECAST

function renderExpenses() {
  const month = currentMonthExpenses();
  const total = month.reduce((s, x) => s + Number(x.amount), 0);
  const budget = Number(household.budget) || 0;

  $("expenseMonthTotal").textContent = money(total);
  $("expenseBudget").textContent = budget ? money(budget) : "Not set";
  $("expenseRemaining").textContent = budget ? money(budget - total) : "—";

  $("expenseRows").innerHTML = expenses.map(x => `
    <tr>
      <td>${dateText(x.date)}</td>
      <td>${esc(x.description)}</td>
      <td>${esc(x.category)}</td>
      <td><strong>${money(x.amount)}</strong></td>
      <td>${esc(x.createdBy || "Family member")}</td>
      <td>
        <button class="row-action" data-edit-expense="${x.id}" title="Edit expense">✎</button>
        <button class="danger-button" data-delete-expense="${x.id}">Delete</button>
      </td>
    </tr>
  `).join("");

  $("expenseEmpty").classList.toggle("hidden", expenses.length > 0);
  $("expenseRows").closest("table").classList.toggle("hidden", expenses.length === 0);

  document.querySelectorAll("[data-edit-expense]").forEach(b => {
    b.onclick = () => {
      const x = expenses.find(e => e.id === b.dataset.editExpense);
      if (x) expenseForm(x);
    };
  });

  document.querySelectorAll("[data-delete-expense]").forEach(b => {
    b.onclick = async () => {
      if (!confirm("Delete this expense record?")) return;

      try {
        await deleteDoc(
          doc(db, "households", household.id, "expenses", b.dataset.deleteExpense)
        );

        await refreshCollections();
        renderAll();
        toast("Expense deleted");
      } catch (err) {
        toast("Could not delete expense: " + err.message);
      }
    };
  });

  let panel = $("budgetForecastPanel");

  if (!panel) {
    panel = document.createElement("article");
    panel.id = "budgetForecastPanel";
    panel.className = "surface-card";
    panel.style.marginBottom = "17px";

    const summary = document.querySelector(".expense-summary");
    summary?.insertAdjacentElement("afterend", panel);
  }

  if (panel) {
    const monthly = monthlyExpenseSeries();
    const estimate = forecastBudget(monthly);

    panel.innerHTML = `
      <div class="card-heading">
        <div>
          <h3>Budget forecast</h3>
          <p class="muted">A projection based on your recorded monthly expenses.</p>
        </div>
        <span class="subtle-tag">TIME SERIES</span>
      </div>

      ${estimate ? `
        <div class="forecast-kpis">
          <div class="forecast-kpi">
            <small>NEXT MONTH ESTIMATE</small>
            <strong>${money(estimate.next)}</strong>
          </div>
          <div class="forecast-kpi">
            <small>MONTHLY BUDGET</small>
            <strong>${budget ? money(budget) : "Not set"}</strong>
          </div>
          <div class="forecast-kpi">
            <small>PROJECTED DIFFERENCE</small>
            <strong>${budget ? money(budget - estimate.next) : "Set a budget"}</strong>
          </div>
        </div>
        <p class="forecast-caption">
          ${estimate.n} month(s) of recorded expense data used. ${estimate.note}
        </p>
      ` : `
        <p class="modal-help">
          Record expenses across at least two different months to generate
          a meaningful monthly budget forecast. Set or edit your budget
          from the profile button.
        </p>
      `}
    `;
  }
}

function monthlyExpenseSeries() {
  const map = new Map();

  expenses.forEach(e => {
    if (!e.date) return;

    const key = e.date.slice(0, 7);
    map.set(key, (map.get(key) || 0) + Number(e.amount || 0));
  });

  if (!map.size) return [];

  const keys = [...map.keys()].sort();
  const start = new Date(keys[0] + "-01T00:00:00");
  const end = new Date(keys[keys.length - 1] + "-01T00:00:00");
  const out = [];

  for (let d = new Date(start); d <= end; d.setMonth(d.getMonth() + 1)) {
    const k =
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

    out.push(map.get(k) || 0);
  }

  return out;
}

function forecastBudget(y) {
  if (y.length < 2) return null;

  const recent = y.slice(-Math.min(6, y.length));
  const n = recent.length;
  const x = recent.map((_, i) => i);
  const mx = (n - 1) / 2;
  const my = recent.reduce((a, b) => a + b, 0) / n;

  let num = 0;
  let den = 0;

  for (let i = 0; i < n; i++) {
    num += (x[i] - mx) * (recent[i] - my);
    den += (x[i] - mx) ** 2;
  }

  const slope = den ? num / den : 0;
  const linear = my + slope * (n - mx);
  const avg = recent.reduce((a, b) => a + b, 0) / n;
  const next = Math.max(0, 0.65 * linear + 0.35 * avg);

  return {
    next,
    n,
    note: "Blends a short linear trend with the recent average to reduce overreaction to one unusual month."
  };
}

// FORECAST STUDIO

function renderForecastOptions() {
  const sel = $("forecastItem");
  const old = sel.value;

  sel.innerHTML =
    '<option value="">Select an item</option>' +
    items.map(i => `<option value="${i.id}">${esc(i.name)}</option>`).join("");

  if (items.some(i => i.id === old)) sel.value = old;
}

const methodDescriptions = {
  ma: "Moving Average smooths short-term fluctuations by averaging recent observations.",
  ses: "Simple Exponential Smoothing gives more weight to recent observations and estimates a stable level.",
  holt: "Holt’s method models both the current level and a linear trend in consumption.",
  hw: "Additive Holt-Winters models level, trend and repeating seasonal patterns. It needs sufficient history.",
  regression: "Linear regression estimates the overall direction of consumption over time."
};

$("forecastMethod").onchange = () => {
  $("methodNote").textContent = methodDescriptions[$("forecastMethod").value];
};

// Daily observations are built from dated usage records.
// Dates without a recorded usage entry are treated as zero usage.
function dailyUsage(item) {
  const rows = activities
    .filter(a => a.itemId === item.id && a.type === "Usage" && a.date)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (!rows.length) return [];

  const start = new Date(rows[0].date + "T00:00:00");
  const end = new Date(rows[rows.length - 1].date + "T00:00:00");

  const days = Math.max(
    1,
    Math.round((end - start) / 86400000) + 1
  );

  const map = {};

  rows.forEach(r => {
    map[r.date] = (map[r.date] || 0) + Number(r.quantity);
  });

  return Array.from({ length: days }, (_, n) => {
    const d = new Date(start);
    d.setDate(d.getDate() + n);
    return map[d.toISOString().slice(0, 10)] || 0;
  });
}

// 1. Moving Average: recursively averages the latest observations.
function movingAverage(y, window = 3, h = 30) {
  const hist = y.slice();
  const out = [];

  for (let i = 0; i < h; i++) {
    const w = hist.slice(-Math.min(window, hist.length));
    const v = w.reduce((a, b) => a + b, 0) / w.length;

    out.push(Math.max(0, v));
    hist.push(v);
  }

  return out;
}

// 2. SES: select alpha using in-sample one-step-ahead squared error.
function sesFit(y) {
  let best = {
    sse: Infinity,
    alpha: 0.3,
    level: y[0]
  };

  for (let a = 0.05; a <= 0.95; a += 0.05) {
    let level = y[0];
    let sse = 0;

    for (let t = 1; t < y.length; t++) {
      sse += (y[t] - level) ** 2;
      level = a * y[t] + (1 - a) * level;
    }

    if (sse < best.sse) {
      best = { sse, alpha: a, level };
    }
  }

  return best;
}

function ses(y, h = 30) {
  const fit = sesFit(y);
  return Array(h).fill(Math.max(0, fit.level));
}

// 3. Holt's Linear Trend: grid-search alpha and beta.
function holtFit(y) {
  let best = {
    sse: Infinity,
    alpha: 0.3,
    beta: 0.1,
    level: y[0],
    trend: y.length > 1 ? y[1] - y[0] : 0
  };

  for (let a = 0.1; a <= 0.9; a += 0.1) {
    for (let b = 0.1; b <= 0.9; b += 0.1) {
      let level = y[0];
      let trend = y.length > 1 ? y[1] - y[0] : 0;
      let sse = 0;

      for (let t = 1; t < y.length; t++) {
        const pred = level + trend;
        sse += (y[t] - pred) ** 2;

        const old = level;
        level = a * y[t] + (1 - a) * pred;
        trend = b * (level - old) + (1 - b) * trend;
      }

      if (sse < best.sse) {
        best = { sse, alpha: a, beta: b, level, trend };
      }
    }
  }

  return best;
}

function holt(y, h = 30) {
  const f = holtFit(y);

  return Array.from(
    { length: h },
    (_, i) => Math.max(0, f.level + (i + 1) * f.trend)
  );
}

// 4. Linear Regression: fit a straight line against the time index.
function regression(y, h = 30) {
  const n = y.length;
  const x = Array.from({ length: n }, (_, i) => i);
  const mx = (n - 1) / 2;
  const my = y.reduce((a, b) => a + b, 0) / n;

  let num = 0;
  let den = 0;

  for (let i = 0; i < n; i++) {
    num += (x[i] - mx) * (y[i] - my);
    den += (x[i] - mx) ** 2;
  }

  const slope = den ? num / den : 0;
  const intercept = my - slope * mx;

  return Array.from(
    { length: h },
    (_, i) => Math.max(0, intercept + slope * (n + i))
  );
}

// 5. Additive Holt-Winters: weekly seasonality (period = 7).
// Requires at least two complete seasonal cycles.
function holtWinters(y, h = 30, period = 7) {
  if (y.length < period * 2) return null;

  const alpha = 0.3;
  const beta = 0.1;
  const gamma = 0.2;

  let level =
    y.slice(0, period).reduce((a, b) => a + b, 0) / period;

  let trend =
    (y.slice(period, period * 2).reduce((a, b) => a + b, 0) / period - level)
    / period;

  const season = y.slice(0, period).map(v => v - level);

  for (let t = period; t < y.length; t++) {
    const idx = t % period;
    const oldLevel = level;
    const oldSeason = season[idx];

    level =
      alpha * (y[t] - oldSeason) +
      (1 - alpha) * (level + trend);

    trend =
      beta * (level - oldLevel) +
      (1 - beta) * trend;

    season[idx] =
      gamma * (y[t] - level) +
      (1 - gamma) * oldSeason;
  }

  return Array.from({ length: h }, (_, i) =>
    Math.max(0, level + (i + 1) * trend + season[(y.length + i) % period])
  );
}

function forecastModel(y, method, h) {
  if (!y.length) return [];

  if (method === "ma") {
    return movingAverage(y, Math.min(7, y.length), h);
  }

  if (method === "ses") return ses(y, h);
  if (method === "holt") return holt(y, h);
  if (method === "hw") return holtWinters(y, h);

  return regression(y, h);
}

// Chronological holdout evaluation.
function evaluate(y, method) {
  if (y.length < 6) return null;

  const testN = Math.min(7, Math.max(2, Math.floor(y.length * 0.2)));
  const train = y.slice(0, -testN);
  const actual = y.slice(-testN);

  if (method === "hw" && train.length < 14) return null;

  const pred = forecastModel(train, method, testN);
  if (!pred) return null;

  const errors = actual.map((v, i) => v - pred[i]);

  const mae =
    errors.reduce((s, e) => s + Math.abs(e), 0) / testN;

  const rmse =
    Math.sqrt(errors.reduce((s, e) => s + e * e, 0) / testN);

  const nonzero = actual
    .map((v, i) => v === 0 ? null : Math.abs((v - pred[i]) / v) * 100)
    .filter(v => v !== null);

  const mape = nonzero.length
    ? nonzero.reduce((a, b) => a + b, 0) / nonzero.length
    : null;

  return { mae, rmse, mape, n: testN };
}

$("runForecastButton").onclick = () => {
  const item = items.find(i => i.id === $("forecastItem").value);

  if (!item) {
    toast("Please select a household item.");
    return;
  }

  const y = dailyUsage(item);
  const method = $("forecastMethod").value;
  const h = Number($("forecastHorizon").value);

  if (y.length < 3) {
    $("forecastResult").innerHTML = `
      <div class="forecast-placeholder">
        <div class="forecast-icon">⌁</div>
        <h3>We need a little more history</h3>
        <p>Record usage on at least 3 different dates. Longer, regular history gives more meaningful results.</p>
      </div>
    `;

    $("evaluationCard").innerHTML = `
      <div class="evaluation-placeholder">
        Add more dated usage records to evaluate forecast accuracy.
      </div>
    `;

    return;
  }

  if (method === "hw" && y.length < 14) {
    $("forecastResult").innerHTML = `
      <div class="forecast-placeholder">
        <div class="forecast-icon">⌁</div>
        <h3>More seasonal history is needed</h3>
        <p>
          Add at least 14 daily observations (two complete weekly cycles)
          before using additive Holt-Winters. This model will not silently
          fall back to another method.
        </p>
      </div>
    `;

    $("evaluationCard").innerHTML = `
      <div class="evaluation-placeholder">
        Holt-Winters evaluation requires enough training observations
        after the holdout period.
      </div>
    `;

    return;
  }

  const forecast = forecastModel(y, method, h);
  const avg = forecast.reduce((a, b) => a + b, 0) / h;
  const daysToRunout =
    avg > 0 ? Math.ceil(Number(item.quantity) / avg) : null;

  const evals = evaluate(y, method);

  renderForecast(item, y, forecast, method, h, daysToRunout, evals);
};

function renderForecast(item, y, fc, method, h, runout, ev) {
  const total = fc.reduce((a, b) => a + b, 0);
  const peak = Math.max(...y, ...fc, 1);
  const hist = y.slice(-Math.min(20, y.length));

  const points = hist
    .map((v, i) => [i, v])
    .concat(fc.map((v, i) => [hist.length + i, v]));

  const W = 640;
  const H = 150;
  const pad = 12;
  const step = (W - pad * 2) / (points.length - 1 || 1);

  const coords = points.map((p, i) => [
    pad + i * step,
    H - pad - (p[1] / peak) * (H - pad * 2)
  ]);

  const histPath = coords
    .slice(0, hist.length)
    .map((p, i) => (i ? "L" : "M") + p[0] + "," + p[1])
    .join(" ");

  const fcPath = coords
    .slice(hist.length - 1)
    .map((p, i) => (i ? "L" : "M") + p[0] + "," + p[1])
    .join(" ");

  $("forecastResult").innerHTML = `
    <div class="forecast-output-head">
      <div>
        <span class="eyebrow">FORECAST FOR ${esc(item.name.toUpperCase())}</span>
        <h3>Expected consumption pattern</h3>
        <p class="muted">${methodDescriptions[method]}</p>
      </div>
      <span class="subtle-tag">${h} DAYS</span>
    </div>

    <div class="forecast-kpis">
      <div class="forecast-kpi">
        <small>EST. CONSUMPTION</small>
        <strong>${qtyText(total)} ${esc(item.unit)}</strong>
      </div>

      <div class="forecast-kpi">
        <small>AVG. PER DAY</small>
        <strong>${qtyText(total / h)} ${esc(item.unit)}</strong>
      </div>

      <div class="forecast-kpi">
        <small>EST. STOCK RUN-OUT</small>
        <strong>
          ${runout === null ? "—" : runout > 365 ? "365+ days" : runout + " days"}
        </strong>
      </div>
    </div>

    <div class="forecast-chart">
      <svg viewBox="0 0 ${W} ${H}" role="img"
        aria-label="Historical and forecast consumption chart">

        <line x1="${pad}" y1="${H - pad}"
          x2="${W - pad}" y2="${H - pad}" stroke="#e6e9e1"/>

        <line
          x1="${coords[hist.length - 1][0]}"
          y1="8"
          x2="${coords[hist.length - 1][0]}"
          y2="${H - pad}"
          stroke="#c8d4c5"
          stroke-dasharray="4 4"
        />

        <path d="${histPath}" fill="none" stroke="#6d8b70"
          stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>

        <path d="${fcPath}" fill="none" stroke="#c48d69"
          stroke-width="3" stroke-dasharray="6 5"
          stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>

    <div class="chart-legend">
      <span><i></i> Historical usage</span>
      <span><i style="background:#c48d69"></i> Forecast</span>
    </div>

    <p class="forecast-caption">
      Daily usage is aggregated from the records you entered.
      Missing dates are treated as zero recorded usage.
      Forecast horizon: ${h} days.
    </p>
  `;

  $("evaluationCard").innerHTML = ev
    ? `
      <div class="evaluation-table">
        <div class="evaluation-metric">
          <small>MAE · MEAN ABSOLUTE ERROR</small>
          <strong>${ev.mae.toFixed(3)}</strong>
        </div>

        <div class="evaluation-metric">
          <small>RMSE · ROOT MEAN SQUARED ERROR</small>
          <strong>${ev.rmse.toFixed(3)}</strong>
        </div>

        <div class="evaluation-metric">
          <small>MAPE · MEAN ABSOLUTE % ERROR</small>
          <strong>${ev.mape === null ? "N/A" : ev.mape.toFixed(2) + "%"}</strong>
        </div>
      </div>

      <p class="forecast-caption">
        Chronological holdout evaluation using the last ${ev.n} observed days.
        MAPE excludes zero-usage observations.
      </p>
    `
    : `
      <div class="evaluation-placeholder">
        The selected model needs more training history for a reliable
        chronological holdout evaluation. Add more dated usage records
        and try again.
      </div>
    `;
}

// FAMILY INSIGHTS

function renderInsights() {
  const low = items.filter(isLow);

  const expiring = items.filter(i =>
    i.expiry &&
    new Date(i.expiry + "T00:00:00") >= new Date(todayISO() + "T00:00:00") &&
    (new Date(i.expiry) - new Date()) / 86400000 <= 14
  );

  const month = currentMonthExpenses();
  const total = month.reduce((s, e) => s + Number(e.amount), 0);
  const budget = Number(household.budget) || 0;

  const cards = [];

  if (low.length) {
    cards.push([
      "!",
      `${low.length} item${low.length > 1 ? "s need" : " needs"} replenishing`,
      low.map(x => x.name).join(", ") +
        " " + (low.length === 1 ? "is" : "are") +
        " at or below the minimum stock level."
    ]);
  }

  if (expiring.length) {
    cards.push([
      "◷",
      "Expiry dates to check",
      expiring.map(x => x.name).join(", ") +
        " may expire within the next 14 days."
    ]);
  }

  if (budget && total > budget) {
    cards.push([
      "₹",
      "Monthly budget exceeded",
      `Recorded expenses are ${money(total - budget)} above your household budget this month.`
    ]);
  } else if (budget) {
    cards.push([
      "₹",
      "Monthly budget check",
      `${money(Math.max(0, budget - total))} remains from your recorded monthly budget.`
    ]);
  }

  const usageItems = items.filter(i =>
    activities.some(a => a.itemId === i.id && a.type === "Usage")
  );

  if (usageItems.length) {
    cards.push([
      "⌁",
      "Forecasting data is building",
      `${usageItems.length} item${usageItems.length > 1 ? "s have" : " has"} usage history. Keep recording consumption to improve time-series analysis.`
    ]);
  }

  if (!cards.length) {
    cards.push([
      "✳",
      "Your family space is ready to learn",
      "Add inventory, record purchases and log usage. GharSense will turn those records into practical household insights."
    ]);
  }

  $("insightsList").innerHTML = cards.map(c => `
    <article class="surface-card insight-card">
      <span class="insight-symbol">${c[0]}</span>
      <div>
        <h3>${esc(c[1])}</h3>
        <p>${esc(c[2])}</p>
      </div>
    </article>
  `).join("");
}

// NAVIGATION AND BUTTONS

function navigate(page) {
  document.querySelectorAll(".page").forEach(p => {
    p.classList.toggle("active", p.id === "page-" + page);
  });

  document.querySelectorAll(".nav-item").forEach(b => {
    b.classList.toggle("active", b.dataset.page === page);
  });

  $("breadcrumbPage").textContent = page.toUpperCase();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll(".nav-item").forEach(b => {
  b.onclick = () => navigate(b.dataset.page);
});

document.querySelectorAll("[data-goto]").forEach(b => {
  b.onclick = () => navigate(b.dataset.goto);
});

["addItemButton", "overviewAddButton", "quickAddButton", "emptyAddItem"]
  .forEach(id => {
    $(id).onclick = () => itemForm();
  });

$("recordPurchaseButton").onclick = purchaseForm;
$("recordUsageButton").onclick = usageForm;
$("addExpenseButton").onclick = expenseForm;

$("inventorySearch").oninput = renderInventory;
$("categoryFilter").onchange = renderInventory;
$("stockFilter").onchange = renderInventory;
