const API_BASE = '/api';
const DAY_MS = 24 * 60 * 60 * 1000;

let simulatedNow = new Date();
simulatedNow.setHours(12, 0, 0, 0);

const DEMO_HINTS = {
    owner: {
        email: 'arjun.a402@auragreens.in',
        pass: 'owner123',
        hint: 'Logging in as <strong>Arjun Mehta (Flat A-402)</strong>'
    },
    supervisor: {
        email: 'supervisor@auragreens.in',
        pass: 'super123',
        hint: 'Logging in as <strong>Rajesh Nair (Site Supervisor)</strong>'
    },
    admin: {
        email: 'admin@auragreens.in',
        pass: 'admin123',
        hint: 'Logging in as <strong>Priya Deshmukh (Admin Oversight)</strong>'
    }
};

let selectedLoginRole = 'owner';
let currentUser = null;
let currentTab = 'maintenance';
let visitorPhotoDataUrl = '';

let issues = [];
let visitors = [];
let bookings = [];
let flatOwnerAccounts = [];

function daysFromNow(n) {
    return new Date(simulatedNow.getTime() + n * DAY_MS).toISOString().split('T')[0];
}

function getAgeInDays(isoDate) {
    return Math.max(0, Math.floor((simulatedNow.getTime() - new Date(isoDate).getTime()) / DAY_MS));
}

function isEscalated(issue) {
    return issue.status !== 'Resolved' && getAgeInDays(issue.createdAt) > 7;
}

function formatDate(isoOrDate) {
    return new Date(isoOrDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const colors = {
        success: 'bg-tealSlate text-white border-teal-400',
        warning: 'bg-copper text-white border-amber-300',
        danger: 'bg-red-600 text-white border-red-400',
        info: 'bg-gray-900 text-white border-gray-700'
    };
    const toast = document.createElement('div');
    toast.className = `pointer-events-auto px-4 py-3 rounded-xl border shadow-lg text-xs sm:text-sm font-medium flex items-center gap-2.5 fade-in ${colors[type] || colors.info}`;
    toast.innerHTML = `<span class="flex-1">${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.3s ease';
        setTimeout(() => toast.remove(), 300);
    }, 3400);
}

async function apiFetch(path, options = {}) {
    const res = await fetch(`${API_BASE}${path}`, {
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
        ...options
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Request failed' }));
        throw new Error(err.detail || 'Request failed');
    }
    return res.json();
}

async function loadData() {
    const flatQuery = currentUser.role === 'owner' ? `?flat=${encodeURIComponent(currentUser.flat)}` : '';
    const [issData, visData, bookData] = await Promise.all([
        apiFetch(`/issues${flatQuery}`),
        apiFetch(`/visitors${flatQuery}`),
        apiFetch(`/bookings${flatQuery}`)
    ]);
    issues = issData;
    visitors = visData;
    bookings = bookData;

    if (currentUser.role === 'admin') {
        flatOwnerAccounts = await apiFetch('/owners');
    }
}

function selectLoginRole(role) {
    selectedLoginRole = role;
    const acc = DEMO_HINTS[role];
    if (!acc) return;

    document.querySelectorAll('.role-tab').forEach(btn => {
        btn.className = 'role-tab py-2.5 px-2 rounded-lg text-xs sm:text-sm font-semibold transition flex flex-col items-center gap-1 text-gray-600 hover:text-tealSlate hover:bg-white/60';
    });
    document.getElementById(`role-btn-${role}`).className =
        'role-tab py-2.5 px-2 rounded-lg text-xs sm:text-sm font-semibold transition flex flex-col items-center gap-1 bg-tealSlate text-white shadow-sm';

    document.getElementById('login-email').value = acc.email;
    document.getElementById('login-password').value = acc.pass;
    document.getElementById('login-hint-text').innerHTML = acc.hint;
    document.getElementById('login-btn-label').textContent =
        role === 'owner' ? 'Enter Flat Owner Portal' :
        role === 'supervisor' ? 'Enter Supervisor Portal' :
        'Enter Admin Portal';
}

async function handleLogin(event) {
    event.preventDefault();
    try {
        currentUser = await apiFetch('/auth/login', {
            method: 'POST',
            body: JSON.stringify({
                role: selectedLoginRole,
                email: document.getElementById('login-email').value.trim(),
                password: document.getElementById('login-password').value
            })
        });

        await loadData();
        document.getElementById('login-screen').classList.add('hidden');
        const appShell = document.getElementById('app-shell');
        appShell.classList.remove('hidden');
        appShell.classList.add('flex');

        document.getElementById('header-role-badge').textContent = currentUser.label;
        document.getElementById('tab-owners').classList.toggle('hidden', currentUser.role !== 'admin');
        document.getElementById('tab-visitors-label').textContent =
            currentUser.role === 'supervisor' ? 'Gate Entry Log' : 'Visitor Gate Passes';

        currentTab = 'maintenance';
        updateDateDisplay();
        renderAll();
        showToast(`Welcome back, ${currentUser.name}!`, 'success');
    } catch (err) {
        showToast(err.message, 'danger');
    }
}

function logout() {
    currentUser = null;
    visitorPhotoDataUrl = '';
    document.getElementById('app-shell').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('flex');
    document.getElementById('login-screen').classList.remove('hidden');
    selectLoginRole(selectedLoginRole);
    showToast('Logged out successfully.', 'info');
}

function updateDateDisplay() {
    const text = simulatedNow.toLocaleDateString('en-IN', {
        weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
    });
    const d = document.getElementById('sim-date-display');
    const m = document.getElementById('sim-date-display-mobile');
    if (d) d.textContent = text;
    if (m) m.textContent = text;
}

function simulateTimeJump(days) {
    const prevEscalated = issues.filter(isEscalated).length;
    simulatedNow = new Date(simulatedNow.getTime() + days * DAY_MS);
    updateDateDisplay();
    renderAll();
    const delta = issues.filter(isEscalated).length - prevEscalated;
    showToast(
        delta > 0 ? `+${days} days simulated — ${delta} new ticket(s) breached 7-day SLA!` : `Simulated date advanced by +${days} days.`,
        delta > 0 ? 'danger' : 'warning'
    );
}

function openPhotoModal(id) {
    const v = visitors.find(x => x.id === id);
    if (!v) return;
    document.getElementById('photo-modal-title').textContent = `${v.name} — Flat ${v.flat}`;
    document.getElementById('photo-modal-img').src = v.photo;
    document.getElementById('photo-modal-meta').textContent = `${v.purpose} • Logged ${formatDate(v.loggedAt)} by ${v.loggedBy}`;
    const modal = document.getElementById('photo-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closePhotoModal() {
    const modal = document.getElementById('photo-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function switchTab(tab) {
    if (tab === 'owners' && currentUser?.role !== 'admin') return;
    currentTab = tab;
    renderAll();
}

function updateBadgesAndBanner() {
    const escalated = issues.filter(isEscalated);
    const mBadge = document.getElementById('badge-maintenance');
    const mCount = currentUser.role === 'owner' ? issues.filter(i => i.status !== 'Resolved').length : escalated.length;
    mBadge.textContent = mCount;
    mBadge.classList.toggle('hidden', mCount === 0);

    const vBadge = document.getElementById('badge-visitors');
    const vCount = visitors.filter(v => v.status === 'Pending').length;
    vBadge.textContent = vCount;
    vBadge.classList.toggle('hidden', vCount === 0);

    const cBadge = document.getElementById('badge-clubhouse');
    const cCount = bookings.filter(b => b.status === 'Pending').length;
    cBadge.textContent = cCount;
    cBadge.classList.toggle('hidden', cCount === 0);

    const banner = document.getElementById('admin-sla-banner');
    if (currentUser.role === 'admin' && escalated.length > 0) {
        banner.classList.remove('hidden');
        document.getElementById('admin-sla-banner-text').textContent =
            `${escalated.length} active complaint(s) have crossed the 7-day SLA threshold and require immediate oversight.`;
    } else {
        banner.classList.add('hidden');
    }
}

function renderKPIs() {
    const openCount = issues.filter(i => i.status !== 'Resolved').length;
    const escalatedCount = issues.filter(isEscalated).length;
    const pendingVisitors = visitors.filter(v => v.status === 'Pending').length;
    const pendingBookings = bookings.filter(b => b.status === 'Pending').length;

    document.getElementById('kpi-row').innerHTML = `
        <div class="bg-white p-4 rounded-2xl border border-warmSand-border shadow-sm">
            <div class="text-xs font-medium text-gray-500">Active Complaints</div>
            <div class="text-2xl font-bold text-tealSlate mt-1">${openCount}</div>
        </div>
        <div class="bg-white p-4 rounded-2xl border ${escalatedCount > 0 ? 'border-red-300 bg-red-50/40' : 'border-warmSand-border'} shadow-sm">
            <div class="text-xs font-medium ${escalatedCount > 0 ? 'text-red-700' : 'text-gray-500'}">7-Day SLA Breaches</div>
            <div class="text-2xl font-bold ${escalatedCount > 0 ? 'text-red-600' : 'text-gray-800'} mt-1">${escalatedCount}</div>
        </div>
        <div class="bg-white p-4 rounded-2xl border border-warmSand-border shadow-sm">
            <div class="text-xs font-medium text-gray-500">Pending Gate Passes</div>
            <div class="text-2xl font-bold text-copper mt-1">${pendingVisitors}</div>
        </div>
        <div class="bg-white p-4 rounded-2xl border border-warmSand-border shadow-sm">
            <div class="text-xs font-medium text-gray-500">Pending Clubhouse</div>
            <div class="text-2xl font-bold text-gray-800 mt-1">${pendingBookings}</div>
        </div>
    `;
}

function renderAll() {
    if (!currentUser) return;
    document.querySelectorAll('.nav-tab').forEach(btn => {
        btn.classList.remove('border-amber-300', 'text-white', 'bg-white/10');
        btn.classList.add('border-transparent', 'text-teal-100/80', 'hover:text-white', 'hover:bg-white/5');
    });
    const activeTab = document.getElementById(`tab-${currentTab}`);
    if (activeTab) {
        activeTab.classList.add('border-amber-300', 'text-white', 'bg-white/10');
        activeTab.classList.remove('border-transparent', 'text-teal-100/80');
    }

    updateBadgesAndBanner();
    renderKPIs();

    const container = document.getElementById('view-container');
    if (currentTab === 'maintenance') container.innerHTML = renderMaintenanceView();
    else if (currentTab === 'visitors') container.innerHTML = renderVisitorsView();
    else if (currentTab === 'clubhouse') container.innerHTML = renderClubhouseView();
    else if (currentTab === 'owners') container.innerHTML = renderOwnersView();
}

function renderMaintenanceView() {
    const sorted = [...issues].sort((a, b) => Number(isEscalated(b)) - Number(isEscalated(a)));
    const formHtml = currentUser.role === 'owner' ? `
        <div class="bg-white rounded-2xl border border-warmSand-border shadow-sm p-5 sm:p-6 mb-6">
            <h3 class="font-bold text-gray-900 text-base mb-1">Raise a Maintenance Complaint</h3>
            <p class="text-xs text-gray-500 mb-4">Unresolved tickets older than 7 days auto-escalate to the Admin portal.</p>
            <form onsubmit="submitIssue(event)" class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input id="iss-title" required placeholder="Short issue title" class="px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm focus:outline-none focus:ring-2 focus:ring-tealSlate">
                <select id="iss-category" class="px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-tealSlate">
                    <option>Plumbing</option><option>Electrical</option><option>Carpentry</option><option>Security</option><option>Housekeeping</option>
                </select>
                <textarea id="iss-desc" required rows="2" placeholder="Describe the issue..." class="md:col-span-2 px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm focus:outline-none focus:ring-2 focus:ring-tealSlate"></textarea>
                <div class="md:col-span-2 flex justify-end">
                    <button type="submit" class="px-5 py-2.5 rounded-xl bg-tealSlate hover:bg-tealSlate-dark text-white text-sm font-semibold transition shadow-sm">Submit Complaint</button>
                </div>
            </form>
        </div>` : '';

    const cards = sorted.map(issue => {
        const age = getAgeInDays(issue.createdAt);
        const breached = isEscalated(issue);
        const statusColors = { Open: 'bg-amber-100 text-amber-800', 'In Progress': 'bg-blue-100 text-blue-800', Resolved: 'bg-emerald-100 text-emerald-800' };
        const canUpdate = currentUser.role === 'supervisor' || currentUser.role === 'admin';
        return `
            <div class="bg-white rounded-2xl border-2 ${breached ? 'border-red-500 sla-breach-card' : 'border-warmSand-border'} p-5 shadow-sm flex flex-col gap-3">
                <div class="flex flex-wrap items-start justify-between gap-2">
                    <div>
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="text-xs font-mono font-semibold text-gray-500">${issue.id}</span>
                            <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-warmSand-muted text-gray-700">${escapeHtml(issue.category)}</span>
                            <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusColors[issue.status] || 'bg-gray-100 text-gray-700'}">${escapeHtml(issue.status)}</span>
                            ${breached ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white">SLA Escalated • ${age}d</span>` : `<span class="text-[11px] text-gray-500">${age} day(s) old</span>`}
                        </div>
                        <h4 class="font-bold text-gray-900 text-base mt-1.5">${escapeHtml(issue.title)}</h4>
                    </div>
                    <div class="text-right text-xs text-gray-500">
                        <div class="font-semibold text-gray-800">Flat ${escapeHtml(issue.flat)}</div>
                        <div>${escapeHtml(issue.ownerName)}</div>
                    </div>
                </div>
                <p class="text-sm text-gray-600">${escapeHtml(issue.description)}</p>
                ${issue.notes ? `<div class="text-xs bg-warmSand-muted px-3 py-2 rounded-xl text-gray-700"><strong>Latest Note:</strong> ${escapeHtml(issue.notes)}</div>` : ''}
                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-warmSand-border">
                    <span class="text-xs text-gray-500">Raised ${formatDate(issue.createdAt)} • Assigned: <strong>${escapeHtml(issue.assignedTo)}</strong></span>
                    ${canUpdate && issue.status !== 'Resolved' ? `
                        <div class="flex items-center gap-2">
                            ${issue.status === 'Open' ? `<button onclick="updateIssueStatus('${issue.id}', 'In Progress')" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition">Start Work</button>` : ''}
                            <button onclick="updateIssueStatus('${issue.id}', 'Resolved')" class="px-3 py-1.5 rounded-lg bg-tealSlate hover:bg-tealSlate-dark text-white text-xs font-semibold transition">Mark Resolved</button>
                        </div>` : ''}
                </div>
            </div>`;
    }).join('');
    return `${formHtml}<div class="space-y-4">${cards || '<div class="bg-white rounded-2xl border border-warmSand-border p-8 text-center text-sm text-gray-500">No complaints found.</div>'}</div>`;
}

async function submitIssue(event) {
    event.preventDefault();
    try {
        await apiFetch('/issues', {
            method: 'POST',
            body: JSON.stringify({
                title: document.getElementById('iss-title').value.trim(),
                category: document.getElementById('iss-category').value,
                description: document.getElementById('iss-desc').value.trim(),
                flat: currentUser.flat,
                ownerName: currentUser.name,
                createdAt: simulatedNow.toISOString()
            })
        });
        await loadData();
        renderAll();
        showToast('Complaint submitted successfully.', 'success');
    } catch (err) {
        showToast(err.message, 'danger');
    }
}

async function updateIssueStatus(id, newStatus) {
    try {
        const notes = newStatus === 'Resolved'
            ? `Resolved by ${currentUser.name} on ${formatDate(simulatedNow)}.`
            : `Work started by ${currentUser.name} on ${formatDate(simulatedNow)}.`;
        await apiFetch(`/issues/${id}`, { method: 'PATCH', body: JSON.stringify({ status: newStatus, notes }) });
        await loadData();
        renderAll();
        showToast(`${id} marked as ${newStatus}.`, 'success');
    } catch (err) {
        showToast(err.message, 'danger');
    }
}

function renderVisitorsView() {
    const logForm = currentUser.role === 'supervisor' ? `
        <div class="bg-white rounded-2xl border border-warmSand-border shadow-sm p-5 sm:p-6 mb-6">
            <h3 class="font-bold text-gray-900 text-base mb-1">Log Gate Visitor Entry</h3>
            <p class="text-xs text-gray-500 mb-4">Capture visitor details and snapshot photo for instant owner approval.</p>
            <form onsubmit="submitVisitor(event)" class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input id="vis-name" required placeholder="Visitor full name" class="px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm focus:outline-none focus:ring-2 focus:ring-tealSlate">
                <input id="vis-flat" required placeholder="Target flat (e.g., A-402)" class="px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm focus:outline-none focus:ring-2 focus:ring-tealSlate">
                <input id="vis-purpose" required placeholder="Purpose" class="px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm focus:outline-none focus:ring-2 focus:ring-tealSlate">
                <input id="vis-photo" type="file" accept="image/*" onchange="handleVisitorPhoto(event)" class="px-3 py-2 rounded-xl border border-warmSand-border text-xs bg-warmSand-muted">
                <div class="md:col-span-2 flex justify-end">
                    <button type="submit" class="px-5 py-2.5 rounded-xl bg-copper hover:bg-copper-hover text-white text-sm font-semibold transition shadow-sm">Send Approval Request</button>
                </div>
            </form>
        </div>` : '';

    const cards = visitors.map(v => {
        const badgeClass = v.status === 'Approved' ? 'bg-emerald-100 text-emerald-800' : v.status === 'Denied' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800';
        const canDecide = currentUser.role === 'owner' && v.flat === currentUser.flat && v.status === 'Pending';
        return `
            <div class="bg-white rounded-2xl border border-warmSand-border shadow-sm overflow-hidden flex flex-col">
                <div class="relative h-44 bg-gray-100 cursor-pointer" onclick="openPhotoModal('${v.id}')">
                    <img src="${v.photo}" alt="${escapeHtml(v.name)}" class="w-full h-full object-cover">
                    <span class="absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-bold shadow ${badgeClass}">${escapeHtml(v.status)}</span>
                </div>
                <div class="p-4 flex-1 flex flex-col gap-2">
                    <div class="flex items-center justify-between">
                        <h4 class="font-bold text-gray-900">${escapeHtml(v.name)}</h4>
                        <span class="text-xs font-semibold text-tealSlate">Flat ${escapeHtml(v.flat)}</span>
                    </div>
                    <p class="text-xs text-gray-600">${escapeHtml(v.purpose)}</p>
                    <p class="text-[11px] text-gray-400 mt-auto">${formatDate(v.loggedAt)} • ${escapeHtml(v.loggedBy)}</p>
                    ${canDecide ? `
                        <div class="grid grid-cols-2 gap-2 pt-2 border-t border-warmSand-border">
                            <button onclick="updateVisitorStatus('${v.id}', 'Approved')" class="py-2 rounded-xl bg-tealSlate hover:bg-tealSlate-dark text-white text-xs font-semibold transition">Approve</button>
                            <button onclick="updateVisitorStatus('${v.id}', 'Denied')" class="py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition">Deny</button>
                        </div>` : ''}
                </div>
            </div>`;
    }).join('');
    return `${logForm}<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">${cards || '<div class="sm:col-span-2 lg:col-span-3 bg-white rounded-2xl border border-warmSand-border p-8 text-center text-sm text-gray-500">No visitor entries found.</div>'}</div>`;
}

function handleVisitorPhoto(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => { visitorPhotoDataUrl = e.target.result; };
    reader.readAsDataURL(file);
}

async function submitVisitor(event) {
    event.preventDefault();
    const name = document.getElementById('vis-name').value.trim();
    const flat = document.getElementById('vis-flat').value.trim().toUpperCase();
    try {
        await apiFetch('/visitors', {
            method: 'POST',
            body: JSON.stringify({
                name,
                flat,
                purpose: document.getElementById('vis-purpose').value.trim(),
                photo: visitorPhotoDataUrl || `https://placehold.co/400x300/115e59/fdfbf7?text=${encodeURIComponent(name)}`,
                loggedBy: `${currentUser.name} (Gate 1)`,
                loggedAt: simulatedNow.toISOString()
            })
        });
        visitorPhotoDataUrl = '';
        await loadData();
        renderAll();
        showToast(`Gate pass request sent to Flat ${flat}.`, 'success');
    } catch (err) {
        showToast(err.message, 'danger');
    }
}

async function updateVisitorStatus(id, status) {
    try {
        await apiFetch(`/visitors/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
        await loadData();
        renderAll();
        showToast(`Visitor marked as ${status}.`, status === 'Approved' ? 'success' : 'danger');
    } catch (err) {
        showToast(err.message, 'danger');
    }
}

function renderClubhouseView() {
    const bookingForm = currentUser.role === 'owner' ? `
        <div class="bg-white rounded-2xl border border-warmSand-border shadow-sm p-5 sm:p-6 mb-6">
            <h3 class="font-bold text-gray-900 text-base mb-1">Request Clubhouse Booking</h3>
            <p class="text-xs text-gray-500 mb-4">Submit event details for Supervisor & Admin approval.</p>
            <form onsubmit="submitBooking(event)" class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input id="clb-date" type="date" required value="${daysFromNow(7)}" class="px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm focus:outline-none focus:ring-2 focus:ring-tealSlate">
                <select id="clb-slot" class="px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-tealSlate">
                    <option>Morning (8:00 AM – 11:30 AM)</option>
                    <option>Afternoon (12:00 PM – 4:00 PM)</option>
                    <option>Evening (5:00 PM – 9:30 PM)</option>
                </select>
                <input id="clb-guests" type="number" min="5" max="150" required placeholder="Expected guests" class="px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm focus:outline-none focus:ring-2 focus:ring-tealSlate">
                <input id="clb-purpose" required placeholder="Occasion" class="px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm focus:outline-none focus:ring-2 focus:ring-tealSlate">
                <div class="md:col-span-2 flex justify-end">
                    <button type="submit" class="px-5 py-2.5 rounded-xl bg-tealSlate hover:bg-tealSlate-dark text-white text-sm font-semibold transition shadow-sm">Request Slot</button>
                </div>
            </form>
        </div>` : '';

    const cards = bookings.map(b => {
        const badgeClass = b.status === 'Approved' ? 'bg-emerald-100 text-emerald-800' : b.status === 'Rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800';
        const canReview = (currentUser.role === 'supervisor' || currentUser.role === 'admin') && b.status === 'Pending';
        return `
            <div class="bg-white rounded-2xl border border-warmSand-border p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div class="space-y-1">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="text-xs font-mono font-semibold text-gray-500">${b.id}</span>
                        <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${badgeClass}">${escapeHtml(b.status)}</span>
                    </div>
                    <h4 class="font-bold text-gray-900">${escapeHtml(b.purpose)}</h4>
                    <p class="text-xs text-gray-600">${formatDate(b.eventDate)} • ${escapeHtml(b.timeSlot)} • ${b.guests} guests</p>
                    <p class="text-xs text-gray-500">Flat ${escapeHtml(b.flat)} (${escapeHtml(b.ownerName)})</p>
                </div>
                ${canReview ? `
                    <div class="flex items-center gap-2 shrink-0">
                        <button onclick="updateBookingStatus('${b.id}', 'Approved')" class="px-3.5 py-2 rounded-xl bg-tealSlate hover:bg-tealSlate-dark text-white text-xs font-semibold transition">Approve</button>
                        <button onclick="updateBookingStatus('${b.id}', 'Rejected')" class="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition">Reject</button>
                    </div>` : ''}
            </div>`;
    }).join('');
    return `${bookingForm}<div class="space-y-4">${cards || '<div class="bg-white rounded-2xl border border-warmSand-border p-8 text-center text-sm text-gray-500">No clubhouse bookings found.</div>'}</div>`;
}

async function submitBooking(event) {
    event.preventDefault();
    try {
        await apiFetch('/bookings', {
            method: 'POST',
            body: JSON.stringify({
                flat: currentUser.flat,
                ownerName: currentUser.name,
                eventDate: document.getElementById('clb-date').value,
                timeSlot: document.getElementById('clb-slot').value,
                guests: Number(document.getElementById('clb-guests').value),
                purpose: document.getElementById('clb-purpose').value.trim(),
                createdAt: simulatedNow.toISOString()
            })
        });
        await loadData();
        renderAll();
        showToast('Clubhouse booking request submitted.', 'success');
    } catch (err) {
        showToast(err.message, 'danger');
    }
}

async function updateBookingStatus(id, status) {
    try {
        await apiFetch(`/bookings/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
        await loadData();
        renderAll();
        showToast(`Booking ${id} marked as ${status}.`, status === 'Approved' ? 'success' : 'danger');
    } catch (err) {
        showToast(err.message, 'danger');
    }
}

function renderOwnersView() {
    const rows = flatOwnerAccounts.map(o => `
        <tr class="border-t border-warmSand-border text-sm">
            <td class="py-3 px-4 font-mono text-xs text-gray-500">${o.id}</td>
            <td class="py-3 px-4 font-semibold text-gray-900">${escapeHtml(o.name)}</td>
            <td class="py-3 px-4 text-tealSlate font-semibold">${escapeHtml(o.flat)}</td>
            <td class="py-3 px-4 text-gray-600">${escapeHtml(o.email)}</td>
            <td class="py-3 px-4 font-mono text-xs text-gray-500">${escapeHtml(o.pass)}</td>
        </tr>`).join('');

    return `
        <div class="bg-white rounded-2xl border border-warmSand-border shadow-sm p-5 sm:p-6 mb-6">
            <h3 class="font-bold text-gray-900 text-base mb-1">Create Flat Owner Account</h3>
            <p class="text-xs text-gray-500 mb-4">New owners can sign in immediately using the Flat Owner tab on the login screen.</p>
            <form onsubmit="addFlatOwner(event)" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input id="own-name" required placeholder="Owner full name" class="px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm focus:outline-none focus:ring-2 focus:ring-tealSlate">
                <input id="own-flat" required placeholder="Flat (e.g., D-302)" class="px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm focus:outline-none focus:ring-2 focus:ring-tealSlate">
                <input id="own-email" type="email" required placeholder="Email ID" class="px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm focus:outline-none focus:ring-2 focus:ring-tealSlate">
                <input id="own-pass" required placeholder="Password" class="px-3.5 py-2.5 rounded-xl border border-warmSand-border text-sm focus:outline-none focus:ring-2 focus:ring-tealSlate">
                <div class="sm:col-span-2 lg:col-span-4 flex justify-end">
                    <button type="submit" class="px-5 py-2.5 rounded-xl bg-tealSlate hover:bg-tealSlate-dark text-white text-sm font-semibold transition shadow-sm">Add Flat Owner</button>
                </div>
            </form>
        </div>
        <div class="bg-white rounded-2xl border border-warmSand-border shadow-sm overflow-x-auto">
            <table class="w-full text-left border-collapse">
                <thead>
                    <tr class="bg-warmSand-muted text-xs uppercase tracking-wider text-gray-500">
                        <th class="py-3 px-4">ID</th><th class="py-3 px-4">Name</th><th class="py-3 px-4">Flat</th><th class="py-3 px-4">Email</th><th class="py-3 px-4">Password</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        </div>`;
}

async function addFlatOwner(event) {
    event.preventDefault();
    try {
        await apiFetch('/owners', {
            method: 'POST',
            body: JSON.stringify({
                name: document.getElementById('own-name').value.trim(),
                flat: document.getElementById('own-flat').value.trim().toUpperCase(),
                email: document.getElementById('own-email').value.trim().toLowerCase(),
                password: document.getElementById('own-pass').value
            })
        });
        await loadData();
        renderAll();
        showToast('Flat Owner created!', 'success');
    } catch (err) {
        showToast(err.message, 'danger');
    }
}

selectLoginRole('owner');
updateDateDisplay();
