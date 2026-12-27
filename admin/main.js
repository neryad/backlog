const config = window.PLAYLOGGED_ADMIN_CONFIG;
const loginView = document.querySelector("#loginView");
const dashboardView = document.querySelector("#dashboardView");
const loginForm = document.querySelector("#loginForm");
const loginButton = document.querySelector("#loginButton");
const loginMessage = document.querySelector("#loginMessage");
const accountBar = document.querySelector("#accountBar");
const dashboardMessage = document.querySelector("#dashboardMessage");
let accessToken = null;

const statusLabels = {
  backlog: "Backlog",
  playing: "Playing",
  "playing-social": "Playing with friends",
  paused: "Paused",
  completed: "Completed",
  dropped: "Dropped",
  wishlist: "Wishlist",
};

function configured() {
  return Boolean(
    config?.supabaseUrl &&
      config?.supabaseAnonKey &&
      !config.supabaseUrl.includes("YOUR_PROJECT_REF") &&
      !config.supabaseAnonKey.includes("YOUR_SUPABASE"),
  );
}

function setMessage(node, text = "") {
  node.textContent = text;
}

async function api(path, { method = "GET", token, body } = {}) {
  const response = await fetch(`${config.supabaseUrl.replace(/\/$/, "")}${path}`, {
    method,
    headers: {
      apikey: config.supabaseAnonKey,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.msg ?? data.message ?? data.error_description ?? data.error ?? "Request failed");
    error.status = response.status;
    throw error;
  }
  return data;
}

function formatDate(value) {
  if (!value) return "Never signed in";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
}

function showDashboard(email) {
  loginView.hidden = true;
  dashboardView.hidden = false;
  accountBar.hidden = false;
  document.querySelector("#accountLabel").textContent = email;
}

function showLogin() {
  accessToken = null;
  dashboardView.hidden = true;
  loginView.hidden = false;
  accountBar.hidden = true;
}

function formatNumber(value) {
  return new Intl.NumberFormat().format(value ?? 0);
}

function renderActivity(days) {
  const chart = document.querySelector("#activityChart");
  const maximum = Math.max(1, ...days.flatMap((day) => [day.signups, day.entries]));
  chart.replaceChildren(
    ...days.map((day) => {
      const column = document.createElement("div");
      column.className = "day-column";
      column.title = `${day.date}: ${day.signups} signups, ${day.entries} game entries`;
      for (const [value, className] of [
        [day.signups, "bar bar-user"],
        [day.entries, "bar bar-games"],
      ]) {
        const bar = document.createElement("span");
        bar.className = className;
        bar.style.height = `${Math.max(value > 0 ? 5 : 2, (value / maximum) * 100)}%`;
        column.append(bar);
      }
      return column;
    }),
  );
}

function renderStatuses(statuses) {
  const list = document.querySelector("#statusList");
  const max = Math.max(1, ...statuses.map((status) => status.count));
  list.replaceChildren(
    ...statuses.map((status) => {
      const row = document.createElement("div");
      row.className = "status-row";
      const name = document.createElement("span");
      name.className = "status-name";
      name.textContent = statusLabels[status.status] ?? status.status;
      const value = document.createElement("span");
      value.className = "status-value";
      value.textContent = formatNumber(status.count);
      const track = document.createElement("div");
      track.className = "status-track";
      const fill = document.createElement("div");
      fill.className = "status-fill";
      fill.style.width = `${(status.count / max) * 100}%`;
      track.append(fill);
      row.append(name, value, track);
      return row;
    }),
  );
}

function renderMetrics(data) {
  document.querySelector("#totalUsers").textContent = formatNumber(data.users.total);
  document.querySelector("#activeUsers").textContent = formatNumber(data.users.active30d);
  document.querySelector("#newUsers").textContent = formatNumber(data.users.new30d);
  document.querySelector("#totalEntries").textContent = formatNumber(data.library.totalEntries);
  document.querySelector("#recentEntries").textContent = `${formatNumber(data.library.added30d)} added in 30 days`;
  document.querySelector("#updatedAt").textContent = `Updated ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(data.generatedAt))}`;
  renderActivity(data.daily);
  renderStatuses(data.library.byStatus);
  renderInactiveAccounts(data.users.inactive);
}

function renderInactiveAccounts(inactive) {
  const list = document.querySelector("#inactiveList");
  const summary = document.querySelector("#inactiveSummary");
  const count = inactive.total;
  summary.textContent = count > inactive.items.length
    ? `${formatNumber(count)} accounts match · showing the oldest ${inactive.items.length}`
    : `${formatNumber(count)} accounts have not signed in for ${inactive.days} days or more.`;
  if (inactive.items.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.className = "empty-row";
    cell.colSpan = 5;
    cell.textContent = "No inactive accounts in this range.";
    row.append(cell);
    list.replaceChildren(row);
    return;
  }

  list.replaceChildren(...inactive.items.map((account) => {
    const row = document.createElement("tr");
    const accountCell = document.createElement("td");
    accountCell.className = "account-cell";
    const email = document.createElement("span");
    email.textContent = account.email ?? "No email";
    accountCell.append(email);
    const accountId = document.createElement("span");
    accountId.className = "account-id";
    accountId.textContent = account.id;
    accountCell.append(accountId);
    if (account.neverSignedIn) {
      const tag = document.createElement("span");
      tag.className = "account-tag";
      tag.textContent = "Never signed in";
      accountCell.append(tag);
    }
    const created = document.createElement("td");
    created.textContent = formatDate(account.createdAt);
    const lastSignIn = document.createElement("td");
    lastSignIn.textContent = formatDate(account.lastSignInAt);
    const entries = document.createElement("td");
    entries.textContent = formatNumber(account.entryCount);
    const verification = document.createElement("td");
    const verifiedTag = document.createElement("span");
    verifiedTag.className = account.emailConfirmed ? "account-tag" : "account-tag unverified";
    verifiedTag.textContent = account.emailConfirmed ? "Verified" : "Unverified";
    verification.append(verifiedTag);
    row.append(accountCell, created, lastSignIn, entries, verification);
    return row;
  }));
}

async function loadMetrics() {
  const refreshButton = document.querySelector("#refreshButton");
  refreshButton.disabled = true;
  setMessage(dashboardMessage);
  try {
    const metrics = await api("/functions/v1/admin-metrics", {
      method: "POST",
      token: accessToken,
      body: { inactiveDays: Number(document.querySelector("#inactiveDays").value) },
    });
    renderMetrics(metrics);
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      showLogin();
      setMessage(loginMessage, "Your admin session is invalid or no longer authorized. Sign in again.");
    } else {
      setMessage(dashboardMessage, error.message || "Could not load metrics.");
    }
  } finally {
    refreshButton.disabled = false;
  }
}

if (!configured()) {
  loginButton.disabled = true;
  setMessage(loginMessage, "Set your Supabase URL and publishable/anon key in admin/config.js first.");
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!configured()) return;
  loginButton.disabled = true;
  loginButton.textContent = "Signing in…";
  setMessage(loginMessage);
  const form = new FormData(loginForm);
  try {
    const session = await api("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: { email: form.get("email"), password: form.get("password") },
    });
    if (session.user?.app_metadata?.role !== "admin") {
      await api("/auth/v1/logout", { method: "POST", token: session.access_token }).catch(() => {});
      throw new Error("This account does not have the admin role.");
    }
    accessToken = session.access_token;
    showDashboard(session.user.email ?? "Admin");
    await loadMetrics();
  } catch (error) {
    setMessage(loginMessage, error.message || "Sign in failed.");
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = "Open dashboard";
  }
});

document.querySelector("#refreshButton").addEventListener("click", loadMetrics);
document.querySelector("#inactiveDays").addEventListener("change", loadMetrics);
document.querySelector("#signOutButton").addEventListener("click", async () => {
  if (accessToken) await api("/auth/v1/logout", { method: "POST", token: accessToken }).catch(() => {});
  loginForm.reset();
  showLogin();
});
