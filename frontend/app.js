const API = '/api';

const state = {
  token: localStorage.getItem('o2a_token') || '',
  user: JSON.parse(localStorage.getItem('o2a_user') || 'null'),
  page: '',
};

const $ = (id) => document.getElementById(id);

function toast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('toastContainer').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function fmtINR(n) {
  return '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(d) {
  return new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && state.token) signOut();
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function setSession(user, token) {
  state.user = user;
  state.token = token;
  localStorage.setItem('o2a_user', JSON.stringify(user));
  localStorage.setItem('o2a_token', token);
  const role = user.role?.name || 'Salesman';
  const defaultPage = getDefaultPage(role);
  window.location.hash = `#/${defaultPage}`;
  renderShell();
}

function signOut() {
  state.user = null;
  state.token = '';
  state.page = '';
  localStorage.removeItem('o2a_user');
  localStorage.removeItem('o2a_token');
  window.location.hash = '';
  renderShell();
}

function openModal(title, html, onMount) {
  $('modalTitle').textContent = title;
  $('modalBody').innerHTML = html;
  $('modalOverlay').classList.remove('hidden');
  if (onMount) onMount();
}

function closeModal() {
  $('modalOverlay').classList.add('hidden');
  $('modalBody').innerHTML = '';
}

function renderSidebar(role) {
  const menu = getRoleMenu(role);
  const nav = $('sidebarNav');
  nav.innerHTML = menu
    .map(
      (item) =>
        `<button class="nav-item ${state.page === item.id ? 'active' : ''}" data-page="${item.id}">
          <span class="nav-item-main">
            <i data-lucide="${item.icon}"></i>
            <span>${item.label}</span>
          </span>
        </button>`
    )
    .join('');

  nav.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => loadPage(btn.dataset.page));
  });

  if (window.lucide) {
    window.lucide.createIcons();
  }
}

function renderShell() {
  if (!state.token || !state.user) {
    $('authView').classList.remove('hidden');
    $('appView').classList.add('hidden');
    return;
  }

  const role = state.user.role?.name || 'Salesman';
  const meta = ROLE_META[role] || ROLE_META.Salesman;

  $('authView').classList.add('hidden');
  $('appView').classList.remove('hidden');
  $('userName').textContent = state.user.name;
  $('userRole').textContent = role;
  $('roleBadge').textContent = role;
  $('workspaceLabel').textContent = meta.workspace;
  $('pageSubtitle').textContent = meta.welcome;
  $('userAvatar').textContent = (state.user.name || 'U').charAt(0).toUpperCase();

  const hashPage = window.location.hash.replace(/^#\/?/, '');
  const targetPage = hashPage || getDefaultPage(role);
  loadPage(targetPage);
}

async function renderMultiSection(container, renderers) {
  container.innerHTML = '';
  for (const fn of renderers) {
    const sec = document.createElement('div');
    sec.className = 'page-section';
    container.appendChild(sec);
    await fn(sec);
  }
}

async function loadPage(page) {
  if (!state.user) return;
  const role = state.user.role?.name || 'Salesman';
  state.page = page;
  if (window.location.hash !== `#/${page}`) {
    window.location.hash = `#/${page}`;
  }

  renderSidebar(role);
  $('workspaceTabs').classList.add('hidden');
  const container = $('pageContent');

  // Strict frontend RBAC route guard
  if (!canAccessPage(role, page)) {
    $('pageTitle').textContent = '403 — Access Denied';
    container.innerHTML = `
      <div class="denied-card">
        <h3>Access Denied (403)</h3>
        <p>Your role (<strong>${role}</strong>) does not have permission to access <code>#/${page}</code>.</p>
        <button class="btn btn-primary" onclick="loadPage('${getDefaultPage(role)}')">Return to My Workspace</button>
      </div>
    `;
    return;
  }

  const activeItem = getRoleMenu(role).find((m) => m.id === page);
  $('pageTitle').textContent = activeItem ? activeItem.label : 'Dashboard';
  container.innerHTML = '<div class="card"><p class="muted">Loading live workspace data...</p></div>';

  try {
    if (page.startsWith('owner-') || page.startsWith('admin-')) {
      await renderOwnerAdminPage(page, container);
    } else {
      await renderRolePage(page, container);
    }
  } catch (err) {
    container.innerHTML = `<div class="card"><p style="color:var(--danger)">${err.message}</p></div>`;
  }
}

window.addEventListener('hashchange', () => {
  if (!state.token || !state.user) return;
  const hashPage = window.location.hash.replace(/^#\/?/, '');
  if (hashPage && hashPage !== state.page) {
    loadPage(hashPage);
  }
});

// Auth Event Listeners
document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-auth-tab]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const isLogin = btn.dataset.authTab === 'login';
    $('loginForm').classList.toggle('hidden', !isLogin);
    $('registerForm').classList.toggle('hidden', isLogin);
  });
});

document.querySelectorAll('[data-demo]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const [email, password] = btn.dataset.demo.split('|');
    $('loginEmail').value = email;
    $('loginPassword').value = password;
    $('loginForm').requestSubmit();
  });
});

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: $('loginEmail').value, password: $('loginPassword').value }),
    });
    toast(`Welcome back, ${data.user.name} (${data.user.role?.name})`);
    setSession(data.user, data.token);
  } catch (err) {
    toast(err.message, 'error');
  }
});

$('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: $('regName').value,
        email: $('regEmail').value,
        password: $('regPassword').value,
        role: $('regRole').value,
      }),
    });
    toast(`Account created for ${data.user.name}`);
    setSession(data.user, data.token);
  } catch (err) {
    toast(err.message, 'error');
  }
});

$('logoutBtn').addEventListener('click', signOut);
$('refreshBtn').addEventListener('click', () => loadPage(state.page));
$('modalClose').addEventListener('click', closeModal);
$('modalOverlay').addEventListener('click', (e) => {
  if (e.target === $('modalOverlay')) closeModal();
});

renderShell();
