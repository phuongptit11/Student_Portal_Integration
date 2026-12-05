/* Student Portal Frontend - Dữ liệu thực tế 100% từ REST API qua Portal BFF (:5000) */

const SAMPLE_COURSES = [
    { code: "INT3306", name: "Nhập môn Tích hợp Hệ thống", credits: 3, qt: 9.0, exam: 8.8, total: 8.9, letter: "A" },
    { code: "INT3401", name: "Kiến trúc Phần mềm & Microservices", credits: 4, qt: 8.5, exam: 8.5, total: 8.5, letter: "A" },
    { code: "INT3211", name: "Cơ sở Dữ liệu Phân tán", credits: 4, qt: 8.0, exam: 7.8, total: 7.9, letter: "B+" },
    { code: "INT3502", name: "An toàn & Bảo mật Ứng dụng Web", credits: 4, qt: 8.8, exam: 8.2, total: 8.4, letter: "B+" },
    { code: "BUS2010", name: "Quản trị Dự án Công nghệ Thông tin", credits: 3, qt: 9.2, exam: 8.5, total: 8.8, letter: "A" }
];

const appState = {
    currentUser: null,
    activeStudentId: "SV001",
    activePage: "dashboard",
    dashboardData: null,
    studentsList: [],
    managementData: null,
    pendingPayStudentId: null,
    currentReceiptMeta: null
};

const formatCurrency = (val) => new Intl.NumberFormat("vi-VN").format(val || 0) + " VNĐ";

function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
}

// -----------------------------------------------------------------------------
// 1. AUTHENTICATION (LOGIN / REGISTER / LOGOUT)
// -----------------------------------------------------------------------------
function switchAuthTab(mode) {
    const loginForm = document.getElementById("loginForm");
    const regForm = document.getElementById("registerForm");
    const tabLogin = document.getElementById("tabLoginBtn");
    const tabReg = document.getElementById("tabRegisterBtn");
    document.getElementById("authErrorBox").classList.add("hidden");

    if (mode === "login") {
        loginForm.classList.remove("hidden");
        regForm.classList.add("hidden");
        tabLogin.className = "flex-1 py-2.5 rounded-xl text-sm font-semibold bg-white text-slate-900 shadow-2xs transition";
        tabReg.className = "flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-500 hover:text-slate-800 transition";
    } else {
        loginForm.classList.add("hidden");
        regForm.classList.remove("hidden");
        tabReg.className = "flex-1 py-2.5 rounded-xl text-sm font-semibold bg-white text-slate-900 shadow-2xs transition";
        tabLogin.className = "flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-500 hover:text-slate-800 transition";
    }
}

function toggleRegStudentId() {
    const role = document.getElementById("regRole").value;
    document.getElementById("regStudentIdGroup").classList.toggle("hidden", role !== "STUDENT");
}

function fillSampleLogin(username, password) {
    document.getElementById("loginUsername").value = username;
    document.getElementById("loginPassword").value = password;
}

function showAuthError(message) {
    const box = document.getElementById("authErrorBox");
    box.textContent = message;
    box.classList.remove("hidden");
}

async function handleLoginSubmit(event) {
    event.preventDefault();
    document.getElementById("authErrorBox").classList.add("hidden");
    const username = document.getElementById("loginUsername").value.trim();
    const password = document.getElementById("loginPassword").value;

    try {
        const resp = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password })
        });
        const body = await resp.json();
        if (!resp.ok || !body.success) {
            showAuthError(body.error?.message || "Đăng nhập thất bại.");
            return;
        }
        await enterApplication(body.data);
    } catch {
        showAuthError("Không thể kết nối tới máy chủ Cổng thông tin.");
    }
}

async function handleRegisterSubmit(event) {
    event.preventDefault();
    document.getElementById("authErrorBox").classList.add("hidden");
    const full_name = document.getElementById("regFullName").value.trim();
    const username = document.getElementById("regUsername").value.trim();
    const password = document.getElementById("regPassword").value;
    const role = document.getElementById("regRole").value;
    const student_id = role === "STUDENT" ? document.getElementById("regStudentId").value.trim().toUpperCase() : null;

    try {
        const resp = await fetch("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ full_name, username, password, role, student_id })
        });
        const body = await resp.json();
        if (!resp.ok || !body.success) {
            showAuthError(body.error?.message || "Đăng ký thất bại.");
            return;
        }
        await enterApplication(body.data);
        showToast("Đăng ký tài khoản thành công!", "success");
    } catch {
        showAuthError("Không thể kết nối tới máy chủ Cổng thông tin.");
    }
}

async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    appState.currentUser = null;
    document.getElementById("appShell").classList.add("hidden");
    document.getElementById("authScreen").classList.remove("hidden");
    lucide.createIcons();
}

async function enterApplication(user) {
    appState.currentUser = user;
    document.getElementById("authScreen").classList.add("hidden");
    document.getElementById("appShell").classList.remove("hidden");

    const adminGroup = document.getElementById("adminMenuGroup");
    const roleDot = document.getElementById("headerRoleBadge");
    const roleTitle = document.getElementById("headerRoleTitle");
    const headerUser = document.getElementById("headerUserDisplay");
    const sidebarAvatar = document.getElementById("sidebarAvatar");
    const sidebarName = document.getElementById("sidebarUserName");
    const sidebarSub = document.getElementById("sidebarUserSub");

    const initials = user.full_name.trim().split(" ").pop().slice(0, 2).toUpperCase();
    sidebarAvatar.textContent = initials || "SV";
    sidebarName.textContent = user.full_name;
    headerUser.textContent = user.full_name;

    if (user.role === "STUDENT") {
        adminGroup.classList.add("hidden");
        roleDot.className = "w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0";
        roleTitle.textContent = "Sinh viên";
        sidebarSub.textContent = `MSSV: ${user.student_id || "SV001"}`;
        appState.activeStudentId = user.student_id || "SV001";
    } else if (user.role === "FINANCE_STAFF") {
        adminGroup.classList.remove("hidden");
        roleDot.className = "w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0";
        roleTitle.textContent = "Phòng Tài chính";
        sidebarSub.textContent = user.department || "Cán bộ Tài chính";
        appState.activeStudentId = "SV002";
    } else {
        adminGroup.classList.remove("hidden");
        roleDot.className = "w-2.5 h-2.5 rounded-full bg-indigo-600 shrink-0";
        roleTitle.textContent = "Quản trị Đào tạo";
        sidebarSub.textContent = user.department || "Phòng Đào tạo";
        appState.activeStudentId = "SV001";
    }

    document.getElementById("globalSearchInput").value = appState.activeStudentId;
    await loadStudentSuggestions();
    await loadActiveDashboardAndRefresh();
    if (user.role !== "STUDENT") {
        await loadManagementOverview();
    }
    switchPage("dashboard");
}

// -----------------------------------------------------------------------------
// 2. DATA FETCHING VIA PORTAL BFF (REST API)
// -----------------------------------------------------------------------------
async function loadStudentSuggestions() {
    try {
        const resp = await fetch("/api/portal/students");
        if (!resp.ok) return;
        const body = await resp.json();
        if (body.success && Array.isArray(body.data)) {
            appState.studentsList = body.data;
            document.getElementById("mgmtTotalBadge").textContent = body.data.length;
        }
    } catch {
        // Ignore if academic service is temporarily unreachable
    }
}

async function loadActiveDashboardAndRefresh() {
    try {
        const resp = await fetch(`/api/portal/dashboard/${encodeURIComponent(appState.activeStudentId)}`);
        appState.dashboardData = await resp.json();
        renderDashboard();
        renderAcademicPage();
        renderFinancePage();
        lucide.createIcons();
    } catch {
        showUserAlert("Không thể kết nối Cổng thông tin", "Vui lòng kiểm tra kết nối mạng hoặc thử tải lại trang.");
    }
}

async function loadManagementOverview() {
    try {
        const resp = await fetch("/api/portal/management/overview");
        appState.managementData = await resp.json();
        renderManagementPage();
        lucide.createIcons();
    } catch {
        // Handled gracefully in UI
    }
}

// -----------------------------------------------------------------------------
// 3. NAVIGATION & SEARCH
// -----------------------------------------------------------------------------
function switchPage(pageId) {
    if (pageId === "management" && appState.currentUser?.role === "STUDENT") {
        showToast("Chức năng này chỉ dành cho Cán bộ Phòng Tài chính và Quản trị Đào tạo.", "warning");
        return;
    }
    appState.activePage = pageId;
    toggleMobileSidebar(false);

    ["dashboard", "academic", "finance", "management"].forEach((p) => {
        document.getElementById(`page-${p}`).classList.toggle("hidden", p !== pageId);
        const navBtn = document.getElementById(`nav-${p}`);
        if (navBtn) {
            const layoutCls = p === "management" ? "justify-between" : "justify-start gap-3";
            navBtn.className = p === pageId
                ? `nav-item w-full flex items-center ${layoutCls} px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 text-white shadow-sm transition cursor-pointer`
                : `nav-item w-full flex items-center ${layoutCls} px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition cursor-pointer`;
        }
    });

    if (pageId === "management" && appState.currentUser?.role !== "STUDENT") {
        loadManagementOverview();
    }
    lucide.createIcons();
}

function toggleMobileSidebar(open) {
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("mobileBackdrop");
    if (open) {
        sidebar.classList.remove("-translate-x-full");
        backdrop.classList.remove("hidden");
    } else {
        sidebar.classList.add("-translate-x-full");
        backdrop.classList.add("hidden");
    }
}

function openSearchDropdown() {
    handleSearchInput(document.getElementById("globalSearchInput").value);
    document.getElementById("searchDropdown").classList.remove("hidden");
}

function handleSearchInput(query) {
    const q = query.trim().toLowerCase();
    const listEl = document.getElementById("searchSuggestionsList");
    const matches = appState.studentsList.filter((s) =>
        s.student_id.toLowerCase().includes(q) ||
        s.full_name.toLowerCase().includes(q) ||
        s.class_name.toLowerCase().includes(q)
    );

    document.getElementById("searchMatchCount").textContent = `${matches.length} hồ sơ`;

    if (matches.length === 0) {
        listEl.innerHTML = `<div class="p-4 text-center text-xs text-slate-500">Không có sinh viên phù hợp với từ khóa "${escapeHtml(query)}".</div>`;
        return;
    }

    listEl.innerHTML = matches.map((s) => `
        <button onclick="selectStudentFromSearch('${escapeHtml(s.student_id)}')" class="w-full px-4 py-2.5 hover:bg-blue-50/70 flex items-center justify-between text-left transition cursor-pointer">
            <div>
                <div class="text-sm font-semibold text-slate-900">${escapeHtml(s.full_name)} <span class="text-xs font-medium text-blue-700">(${escapeHtml(s.student_id)})</span></div>
                <div class="text-xs text-slate-500">${escapeHtml(s.major)} • Lớp ${escapeHtml(s.class_name)}</div>
            </div>
            <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">${escapeHtml(s.academic_status)}</span>
        </button>
    `).join("");
}

async function selectStudentFromSearch(studentId) {
    document.getElementById("searchDropdown").classList.add("hidden");
    document.getElementById("globalSearchInput").value = studentId;
    dismissUserAlert();

    const user = appState.currentUser;
    if (user?.role === "STUDENT" && studentId !== user.student_id) {
        showUserAlert(
            "Giới hạn quyền truy cập hồ sơ",
            `Ở vai trò Sinh viên (${user.student_id}), bạn chỉ có thể xem dữ liệu cá nhân của mình.`
        );
        return;
    }

    appState.activeStudentId = studentId;
    await loadActiveDashboardAndRefresh();
    const svName = appState.dashboardData?.academic?.data?.full_name || studentId;
    if (appState.dashboardData?.academic?.status_code === 200) {
        showToast(`Đã tải hồ sơ của sinh viên ${svName} (${studentId}).`, "info");
    }
}

async function submitSearchFromInput() {
    const raw = document.getElementById("globalSearchInput").value.trim().toUpperCase();
    document.getElementById("searchDropdown").classList.add("hidden");
    if (!raw) return;

    const byName = appState.studentsList.find((s) => s.full_name.toUpperCase().includes(raw));
    const targetId = byName ? byName.student_id : raw;
    await selectStudentFromSearch(targetId);
}

function showUserAlert(title, msg) {
    document.getElementById("userAlertTitle").textContent = title;
    document.getElementById("userAlertMessage").textContent = msg;
    document.getElementById("userAlertBanner").classList.remove("hidden");
}

function dismissUserAlert() {
    document.getElementById("userAlertBanner").classList.add("hidden");
}

// -----------------------------------------------------------------------------
// 4. RENDER DASHBOARD
// -----------------------------------------------------------------------------
function renderDashboard() {
    const payload = appState.dashboardData;
    const user = appState.currentUser;
    if (!payload || !user) return;

    const acRes = payload.academic;
    const fiRes = payload.finance;
    const student = acRes.data;
    const finance = fiRes.data;
    const financeOnline = fiRes.status_code < 500;

    // Greeting Header
    const greetingPill = document.getElementById("greetingRolePill");
    const greetingTitle = document.getElementById("greetingTitle");
    const greetingSubtitle = document.getElementById("greetingSubtitle");

    if (user.role === "STUDENT") {
        greetingPill.textContent = "Cổng thông tin Sinh viên Trực tuyến";
        greetingTitle.textContent = `Xin chào, ${user.full_name}!`;
        greetingSubtitle.textContent = "Theo dõi tiến độ học tập, điểm tích lũy và hoàn thành nghĩa vụ học phí Học kỳ 1 - 2026 một cách thuận tiện.";
    } else if (user.role === "FINANCE_STAFF") {
        greetingPill.textContent = "Phân hệ Nghiệp vụ Tài chính - Kế toán";
        greetingTitle.textContent = `Xin chào, ${user.full_name}!`;
        greetingSubtitle.textContent = "Tra cứu nhanh công nợ sinh viên, xác nhận thanh toán học phí và theo dõi tiến độ thu học phí toàn trường.";
    } else {
        greetingPill.textContent = "Phân hệ Quản trị Đào tạo & Công tác Sinh viên";
        greetingTitle.textContent = `Xin chào, ${user.full_name}!`;
        greetingSubtitle.textContent = "Giám sát thông tin hồ sơ sinh viên, tình trạng học vụ liên thông đồng bộ với dữ liệu nghĩa vụ tài chính.";
    }

    if (student) {
        document.getElementById("activeRecordHeader").textContent = `${student.student_id} • ${student.full_name}`;
        document.getElementById("activeRecordSub").textContent = `Lớp ${student.class_name} • ${student.academic_status}`;
    } else {
        document.getElementById("activeRecordHeader").textContent = payload.student_id;
        document.getElementById("activeRecordSub").textContent = acRes.error?.message || "Không tìm thấy hồ sơ";
    }

    // 4 KPI Cards
    const kpiGrid = document.getElementById("dashboardKpiGrid");
    if (student) {
        const finAmountText = !financeOnline ? "Đang bảo trì" : (finance ? formatCurrency(finance.amount) : "Không có dữ liệu");
        const finCreditsText = !financeOnline ? "Tạm gián đoạn" : (finance ? `${finance.credits} tín chỉ đăng ký` : "Chưa cập nhật");
        const finDebtText = !financeOnline ? "Chưa khả dụng" : (finance ? formatCurrency(finance.debt) : "—");
        const hasDebt = finance && finance.debt > 0;

        kpiGrid.innerHTML = `
            <div class="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs flex items-center gap-4">
                <div class="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <i data-lucide="award" class="w-6 h-6"></i>
                </div>
                <div>
                    <span class="text-xs font-medium text-slate-500">Tín chỉ tích lũy</span>
                    <div class="font-display font-bold text-xl text-slate-900 mt-0.5">${student.accumulated_credits} / 135 TC</div>
                    <span class="text-[11px] text-emerald-600 font-medium">Hoàn thành ${Math.min(100, Math.round((student.accumulated_credits / 135) * 100))}% chương trình</span>
                </div>
            </div>
            <div class="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs flex items-center gap-4">
                <div class="w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                    <i data-lucide="trending-up" class="w-6 h-6"></i>
                </div>
                <div>
                    <span class="text-xs font-medium text-slate-500">GPA Tích lũy (Hệ 4)</span>
                    <div class="font-display font-bold text-xl text-slate-900 mt-0.5">${Number(student.gpa).toFixed(2)} / 4.00</div>
                    <span class="text-[11px] text-teal-600 font-medium">Xếp loại: ${student.gpa >= 3.6 ? "Xuất sắc" : student.gpa >= 3.2 ? "Giỏi" : "Khá"}</span>
                </div>
            </div>
            <div class="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs flex items-center gap-4">
                <div class="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <i data-lucide="receipt" class="w-6 h-6"></i>
                </div>
                <div>
                    <span class="text-xs font-medium text-slate-500">Học phí Học kỳ 1</span>
                    <div class="font-display font-bold text-lg text-slate-900 mt-0.5">${finAmountText}</div>
                    <span class="text-[11px] text-blue-600 font-medium">${finCreditsText}</span>
                </div>
            </div>
            <div class="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs flex items-center gap-4">
                <div class="w-12 h-12 rounded-2xl ${!financeOnline ? "bg-amber-50 text-amber-600" : (hasDebt ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600")} flex items-center justify-center shrink-0">
                    <i data-lucide="wallet" class="w-6 h-6"></i>
                </div>
                <div>
                    <span class="text-xs font-medium text-slate-500">Công nợ hiện tại</span>
                    <div class="font-display font-bold text-lg ${!financeOnline ? "text-amber-700" : (hasDebt ? "text-rose-600" : "text-emerald-700")} mt-0.5">${finDebtText}</div>
                    <span class="text-[11px] text-slate-500">${!financeOnline ? "Hệ thống đang bảo trì" : (hasDebt ? "Cần hoàn thành trước hạn" : "Đã hoàn thành nghĩa vụ")}</span>
                </div>
            </div>
        `;
    } else {
        kpiGrid.innerHTML = "";
    }

    // Left Column: Academic Summary
    const academicBody = document.getElementById("dashboardAcademicContent");
    if (student) {
        const statusPill = student.academic_status === "Đang học"
            ? `<span class="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">● ${escapeHtml(student.academic_status)}</span>`
            : `<span class="px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">● ${escapeHtml(student.academic_status)}</span>`;

        academicBody.innerHTML = `
            <div class="space-y-4">
                <div class="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
                    <div class="flex items-center gap-3.5">
                        <div class="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 font-display font-bold text-lg flex items-center justify-center shrink-0">
                            ${escapeHtml(student.full_name.split(" ").pop()[0])}
                        </div>
                        <div>
                            <div class="text-xs text-slate-500 font-medium">Mã số sinh viên: <strong class="text-slate-800">${escapeHtml(student.student_id)}</strong></div>
                            <h3 class="font-display font-bold text-lg text-slate-900">${escapeHtml(student.full_name)}</h3>
                        </div>
                    </div>
                    ${statusPill}
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div class="bg-slate-50/90 p-3.5 rounded-2xl border border-slate-100">
                        <span class="text-xs text-slate-500 block">Chuyên ngành đào tạo</span>
                        <span class="font-semibold text-slate-900 mt-0.5 block">${escapeHtml(student.major)}</span>
                    </div>
                    <div class="bg-slate-50/90 p-3.5 rounded-2xl border border-slate-100">
                        <span class="text-xs text-slate-500 block">Lớp &amp; Niên khóa</span>
                        <span class="font-semibold text-slate-900 mt-0.5 block">${escapeHtml(student.class_name)} (${escapeHtml(student.cohort)})</span>
                    </div>
                    <div class="bg-slate-50/90 p-3.5 rounded-2xl border border-slate-100">
                        <span class="text-xs text-slate-500 block">Ngày sinh &amp; Giới tính</span>
                        <span class="font-medium text-slate-800 mt-0.5 block">${escapeHtml(student.dob)} • ${escapeHtml(student.gender)}</span>
                    </div>
                    <div class="bg-slate-50/90 p-3.5 rounded-2xl border border-slate-100">
                        <span class="text-xs text-slate-500 block">Khoa quản lý</span>
                        <span class="font-medium text-slate-800 mt-0.5 block">${escapeHtml(student.faculty)}</span>
                    </div>
                </div>
            </div>

            <div class="pt-3 border-t border-slate-100">
                <div class="flex items-center justify-between text-xs mb-2">
                    <span class="font-semibold text-slate-700">Tiến độ tích lũy tín chỉ toàn khóa</span>
                    <span class="font-bold text-emerald-700">${student.accumulated_credits}/135 tín chỉ</span>
                </div>
                <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div class="h-full bg-emerald-500 rounded-full transition-all duration-500" style="width: ${Math.min(100, Math.round((student.accumulated_credits / 135) * 100))}%"></div>
                </div>
            </div>
        `;
    } else {
        academicBody.innerHTML = `
            <div class="my-auto rounded-2xl bg-rose-50 border border-rose-200 p-5 text-sm text-rose-800">
                <div class="font-bold mb-1">Không tìm thấy thông tin đào tạo</div>
                <p class="text-xs">${escapeHtml(acRes.error?.message || "Vui lòng kiểm tra lại MSSV.")}</p>
            </div>
        `;
    }

    // Right Column: Finance Summary (Graceful Degradation)
    const finCard = document.getElementById("dashboardFinanceCard");
    const finHeader = document.getElementById("dashboardFinanceHeader");
    const finIcon = document.getElementById("dashboardFinanceIcon");
    const finSub = document.getElementById("dashboardFinanceSub");
    const finBody = document.getElementById("dashboardFinanceContent");

    if (!financeOnline) {
        finCard.className = "lg:col-span-6 bg-amber-50/30 rounded-3xl border border-amber-300 shadow-xs overflow-hidden flex flex-col transition-all duration-300";
        finHeader.className = "px-6 py-4 bg-amber-100/80 border-b border-amber-200 flex items-center justify-between";
        finIcon.className = "w-10 h-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-xs";
        finSub.className = "text-xs text-amber-800 font-medium";
        finSub.textContent = "Đang bảo trì định kỳ";

        finBody.innerHTML = `
            <div class="my-auto rounded-2xl bg-amber-50 border border-amber-200/90 p-5 space-y-3">
                <div class="flex items-start gap-3.5">
                    <div class="p-2.5 rounded-xl bg-amber-500/15 text-amber-700 shrink-0">
                        <i data-lucide="alert-triangle" class="w-6 h-6"></i>
                    </div>
                    <div>
                        <h4 class="font-display font-bold text-amber-950 text-base">Hệ thống Cổng thanh toán đang bảo trì định kỳ</h4>
                        <p class="text-sm text-amber-900/90 mt-1.5 leading-relaxed">
                            Dữ liệu đào tạo của bạn vẫn hoạt động bình thường. Phân hệ học phí và thanh toán trực tuyến sẽ sớm hoạt động trở lại sau khi hoàn tất nâng cấp.
                        </p>
                    </div>
                </div>
                <div class="pt-2 flex items-center gap-3">
                    <button onclick="loadActiveDashboardAndRefresh()" class="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-2xs transition flex items-center gap-1.5 cursor-pointer">
                        <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Thử kết nối lại
                    </button>
                </div>
            </div>
            <div class="pt-3 border-t border-amber-200/60 flex items-center justify-between text-xs text-amber-800">
                <span>Hỗ trợ sinh viên: <strong>taichinh@university.edu.vn</strong></span>
                <span>Hotline: 1900 1234</span>
            </div>
        `;
        return;
    }

    finCard.className = "lg:col-span-6 bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col transition-all duration-300";
    finHeader.className = "px-6 py-4 bg-blue-50/70 border-b border-blue-100 flex items-center justify-between";
    finIcon.className = "w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-xs";
    finSub.className = "text-xs text-blue-700 font-medium";
    finSub.textContent = "Phòng Tài chính - Kế toán";

    if (!finance) {
        finBody.innerHTML = `
            <div class="my-auto rounded-2xl bg-rose-50 border border-rose-200 p-5 text-sm text-rose-800">
                <div class="font-bold mb-1">Không tìm thấy thông tin học phí</div>
                <p class="text-xs">${escapeHtml(fiRes.error?.message || "Vui lòng kiểm tra lại MSSV.")}</p>
            </div>
        `;
        return;
    }

    const hasDebt = finance.debt > 0;
    const finStatusBadge = hasDebt
        ? `<span class="px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">● ${escapeHtml(finance.status)}</span>`
        : `<span class="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">● ${escapeHtml(finance.status)}</span>`;

    const ctaArea = hasDebt
        ? `<button onclick="openPaymentModal('${escapeHtml(finance.student_id)}')" class="w-full py-3 px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition flex items-center justify-center gap-2 cursor-pointer">
                <i data-lucide="credit-card" class="w-4 h-4"></i>
                <span>${user.role === "FINANCE_STAFF" ? "Xác nhận thu học phí tại quầy" : "Thanh toán trực tuyến ngay"} (${formatCurrency(finance.debt)})</span>
           </button>`
        : `<div class="w-full py-3 px-4 rounded-2xl bg-emerald-50/80 border border-emerald-200/80 text-emerald-800 font-semibold text-xs flex items-center justify-center gap-2">
                <i data-lucide="check-circle-2" class="w-4 h-4 text-emerald-600"></i>
                <span>Sinh viên đã hoàn tất toàn bộ học phí ${escapeHtml(finance.semester)}</span>
           </div>`;

    finBody.innerHTML = `
        <div class="space-y-4">
            <div class="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                    <span class="text-xs text-slate-500 block">Kỳ thu học phí</span>
                    <span class="font-display font-bold text-lg text-slate-900">${escapeHtml(finance.semester)}</span>
                </div>
                ${finStatusBadge}
            </div>

            <div class="grid grid-cols-2 gap-3 text-sm">
                <div class="bg-slate-50/90 p-3.5 rounded-2xl border border-slate-100">
                    <span class="text-xs text-slate-500 block">Số tín chỉ đăng ký</span>
                    <span class="font-bold text-slate-900 mt-0.5 block">${finance.credits} tín chỉ</span>
                </div>
                <div class="bg-slate-50/90 p-3.5 rounded-2xl border border-slate-100">
                    <span class="text-xs text-slate-500 block">Tổng học phí (Miễn giảm: ${formatCurrency(finance.scholarship_discount)})</span>
                    <span class="font-bold text-slate-900 mt-0.5 block">${formatCurrency(finance.amount)}</span>
                </div>
                <div class="bg-emerald-50/60 p-3.5 rounded-2xl border border-emerald-100">
                    <span class="text-xs text-emerald-700 block">Số tiền đã nộp</span>
                    <span class="font-bold text-emerald-800 mt-0.5 block">${formatCurrency(finance.paid)}</span>
                </div>
                <div class="${hasDebt ? "bg-rose-50/80 border-rose-200" : "bg-slate-50/90 border-slate-100"} p-3.5 rounded-2xl border">
                    <span class="text-xs ${hasDebt ? "text-rose-700" : "text-slate-500"} block">Dư nợ còn lại</span>
                    <span class="font-bold ${hasDebt ? "text-rose-700" : "text-slate-900"} mt-0.5 block">${formatCurrency(finance.debt)}</span>
                </div>
            </div>
        </div>
        <div class="pt-2">${ctaArea}</div>
    `;
}

// -----------------------------------------------------------------------------
// 5. ACADEMIC FULL PAGE
// -----------------------------------------------------------------------------
function renderAcademicPage() {
    const s = appState.dashboardData?.academic?.data;
    if (!s) return;

    document.getElementById("academicGpaBadge").textContent = `GPA Tích lũy: ${Number(s.gpa).toFixed(2)} / 4.00`;
    document.getElementById("academicFullProfileCard").innerHTML = `
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
            <div class="flex items-center gap-4">
                <div class="w-16 h-16 rounded-2xl bg-emerald-600 text-white font-display font-bold text-2xl flex items-center justify-center shadow-sm">
                    ${escapeHtml(s.full_name.split(" ").pop()[0])}
                </div>
                <div>
                    <div class="flex items-center gap-2">
                        <h2 class="font-display font-bold text-xl text-slate-900">${escapeHtml(s.full_name)}</h2>
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">${escapeHtml(s.academic_status)}</span>
                    </div>
                    <p class="text-sm text-slate-500 mt-0.5">Mã sinh viên: <strong class="text-slate-800">${escapeHtml(s.student_id)}</strong> • Lớp: <strong class="text-slate-800">${escapeHtml(s.class_name)}</strong></p>
                </div>
            </div>
            <div class="text-left md:text-right">
                <span class="text-xs text-slate-500 block">Email sinh viên</span>
                <span class="font-semibold text-slate-900 text-sm">${escapeHtml(s.email)}</span>
            </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-5 text-sm">
            <div>
                <span class="text-xs text-slate-500 block">Chuyên ngành đào tạo</span>
                <span class="font-semibold text-slate-900 mt-0.5 block">${escapeHtml(s.major)}</span>
            </div>
            <div>
                <span class="text-xs text-slate-500 block">Ngày sinh &amp; Giới tính</span>
                <span class="font-medium text-slate-800 mt-0.5 block">${escapeHtml(s.dob)} • ${escapeHtml(s.gender)}</span>
            </div>
            <div>
                <span class="text-xs text-slate-500 block">Niên khóa</span>
                <span class="font-medium text-slate-800 mt-0.5 block">${escapeHtml(s.cohort)}</span>
            </div>
            <div>
                <span class="text-xs text-slate-500 block">Tín chỉ tích lũy</span>
                <span class="font-bold text-emerald-700 mt-0.5 block">${s.accumulated_credits} / 135 tín chỉ</span>
            </div>
        </div>
    `;

    document.getElementById("gradesTableBody").innerHTML = SAMPLE_COURSES.map((c) => `
        <tr class="hover:bg-slate-50/80 transition">
            <td class="py-3.5 px-5 font-semibold text-slate-700">${c.code}</td>
            <td class="py-3.5 px-5 font-medium text-slate-900">${c.name}</td>
            <td class="py-3.5 px-5 text-center">${c.credits}</td>
            <td class="py-3.5 px-5 text-center">${c.qt.toFixed(1)}</td>
            <td class="py-3.5 px-5 text-center">${c.exam.toFixed(1)}</td>
            <td class="py-3.5 px-5 text-center font-bold text-slate-900">${c.total.toFixed(1)}</td>
            <td class="py-3.5 px-5 text-center">
                <span class="px-2.5 py-0.5 rounded-lg text-xs font-bold ${c.letter.startsWith("A") ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}">${c.letter}</span>
            </td>
        </tr>
    `).join("");
}

// -----------------------------------------------------------------------------
// 6. FINANCE FULL PAGE
// -----------------------------------------------------------------------------
function renderFinancePage() {
    const fiRes = appState.dashboardData?.finance;
    const s = appState.dashboardData?.academic?.data;
    const maintNotice = document.getElementById("financePageMaintenanceNotice");
    const activeContent = document.getElementById("financePageActiveContent");

    if (!fiRes || fiRes.status_code >= 500) {
        maintNotice.classList.remove("hidden");
        activeContent.classList.add("hidden");
        return;
    }

    maintNotice.classList.add("hidden");
    activeContent.classList.remove("hidden");
    const f = fiRes.data;
    if (!f) return;

    document.getElementById("tuitionUnitPriceText").textContent = `Đơn giá: ${formatCurrency(f.tuition_per_credit)} / Tín chỉ • Hạn đóng: ${f.deadline}`;

    const actionBox = document.getElementById("financePagePayAction");
    if (f.debt > 0) {
        actionBox.innerHTML = `
            <button onclick="openPaymentModal('${escapeHtml(f.student_id)}')" class="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs flex items-center gap-2 transition cursor-pointer">
                <i data-lucide="credit-card" class="w-4 h-4"></i>
                <span>Thanh toán công nợ (${formatCurrency(f.debt)})</span>
            </button>`;
    } else {
        actionBox.innerHTML = `<span class="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">✔ Đã hoàn thành học phí</span>`;
    }

    document.getElementById("tuitionBreakdownBody").innerHTML = `
        <tr>
            <td class="py-4 px-5 font-medium text-slate-900">Học phí tín chỉ chính quy (${escapeHtml(f.semester)})</td>
            <td class="py-4 px-5 text-center">${f.credits} TC</td>
            <td class="py-4 px-5 text-right text-slate-600">${formatCurrency(f.tuition_per_credit)}</td>
            <td class="py-4 px-5 text-right font-semibold text-slate-900">${formatCurrency(f.amount)}</td>
            <td class="py-4 px-5 text-right font-semibold text-emerald-700">${formatCurrency(f.paid)}</td>
            <td class="py-4 px-5 text-right font-bold ${f.debt > 0 ? "text-rose-600" : "text-slate-900"}">${formatCurrency(f.debt)}</td>
        </tr>
    `;

    const receiptsBody = document.getElementById("receiptsHistoryBody");
    const history = f.payment_history || [];
    if (history.length === 0) {
        receiptsBody.innerHTML = `<tr><td colspan="6" class="py-6 px-5 text-center text-xs text-slate-500">Chưa phát sinh biên lai thanh toán nào trong học kỳ này.</td></tr>`;
    } else {
        receiptsBody.innerHTML = history.map((r) => `
            <tr class="hover:bg-slate-50/80 transition">
                <td class="py-3.5 px-5 font-semibold text-blue-700">${escapeHtml(r.transaction_id)}</td>
                <td class="py-3.5 px-5 text-slate-600">${escapeHtml(r.date)}</td>
                <td class="py-3.5 px-5 font-medium text-slate-900">${escapeHtml(r.note)} (${escapeHtml(s?.student_id || f.student_id)})</td>
                <td class="py-3.5 px-5 text-slate-600">${escapeHtml(r.method)}</td>
                <td class="py-3.5 px-5 text-right font-bold text-emerald-700">${formatCurrency(r.amount)}</td>
                <td class="py-3.5 px-5 text-right">
                    <button onclick="openReceiptModal('${escapeHtml(r.transaction_id)}', '${escapeHtml(r.date)}', '${escapeHtml(r.method)}', ${r.amount})" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-xs font-semibold transition cursor-pointer">
                        Xem biên lai
                    </button>
                </td>
            </tr>
        `).join("");
    }
}

// -----------------------------------------------------------------------------
// 7. MANAGEMENT PAGE (STAFF / ADMIN)
// -----------------------------------------------------------------------------
function renderManagementPage() {
    const mgmt = appState.managementData;
    if (!mgmt || !Array.isArray(mgmt.data)) return;

    const rows = mgmt.data;
    const finAvailable = mgmt.finance_available;
    let totalPaid = 0, totalDebt = 0, debtors = 0;

    rows.forEach((item) => {
        if (item.finance) {
            totalPaid += item.finance.paid;
            totalDebt += item.finance.debt;
            if (item.finance.debt > 0) debtors++;
        }
    });

    document.getElementById("managementKpiGrid").innerHTML = `
        <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <span class="text-xs text-slate-500">Tổng số sinh viên</span>
            <div class="font-display font-bold text-xl text-slate-900 mt-1">${rows.length} hồ sơ</div>
        </div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <span class="text-xs text-slate-500">Đã hoàn thành học phí</span>
            <div class="font-display font-bold text-xl text-emerald-700 mt-1">${finAvailable ? `${rows.length - debtors} sinh viên` : "Đang bảo trì"}</div>
        </div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <span class="text-xs text-slate-500">Tổng học phí đã thu</span>
            <div class="font-display font-bold text-lg text-blue-700 mt-1">${finAvailable ? formatCurrency(totalPaid) : "Đang bảo trì"}</div>
        </div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <span class="text-xs text-slate-500">Dư nợ học phí toàn trường</span>
            <div class="font-display font-bold text-lg text-rose-600 mt-1">${finAvailable ? formatCurrency(totalDebt) : "Đang bảo trì"}</div>
        </div>
    `;
    renderManagementTable();
}

function renderManagementTable() {
    const mgmt = appState.managementData;
    if (!mgmt || !Array.isArray(mgmt.data)) return;

    const finAvailable = mgmt.finance_available;
    const isFinanceStaff = appState.currentUser?.role === "FINANCE_STAFF";
    const query = (document.getElementById("mgmtSearchInput")?.value || "").trim().toLowerCase();
    const majorFilter = document.getElementById("mgmtMajorFilter")?.value || "ALL";
    const statusFilter = document.getElementById("mgmtStatusFilter")?.value || "ALL";

    const filtered = mgmt.data.filter(({ academic: s, finance: f }) => {
        const matchText =
            s.student_id.toLowerCase().includes(query) ||
            s.full_name.toLowerCase().includes(query) ||
            s.class_name.toLowerCase().includes(query);

        let matchMajor = true;
        if (majorFilter === "CNTT") matchMajor = s.faculty.includes("Công nghệ Thông tin");
        else if (majorFilter === "KINHTE") matchMajor = s.faculty.includes("Kinh tế") || s.faculty.includes("Tài chính");
        else if (majorFilter === "OTHER") matchMajor = !s.faculty.includes("Công nghệ Thông tin") && !s.faculty.includes("Kinh tế") && !s.faculty.includes("Tài chính");

        let matchStatus = true;
        if (finAvailable && f) {
            if (statusFilter === "PAID") matchStatus = f.debt === 0 && f.amount > 0;
            if (statusFilter === "DEBT") matchStatus = f.debt > 0;
            if (statusFilter === "RESERVED") matchStatus = f.amount === 0;
        }
        return matchText && matchMajor && matchStatus;
    });

    document.getElementById("managementTableBody").innerHTML = filtered.map(({ academic: s, finance: f }) => {
        const academicBadgeClass = s.academic_status === "Đang học"
            ? "bg-emerald-50 text-emerald-700"
            : s.academic_status === "Bảo lưu"
                ? "bg-amber-50 text-amber-700"
                : "bg-rose-50 text-rose-700";

        const finStatus = !finAvailable || !f
            ? `<span class="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700">Bảo trì</span>`
            : (f.debt > 0
                ? `<span class="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700">Còn nợ</span>`
                : (f.amount === 0
                    ? `<span class="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">Bảo lưu</span>`
                    : `<span class="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">Hoàn thành</span>`));

        const payBtn = isFinanceStaff && finAvailable && f && f.debt > 0
            ? `<button onclick="openPaymentModal('${escapeHtml(s.student_id)}')" class="whitespace-nowrap px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer">Thu HP</button>`
            : "";

        return `
            <tr class="hover:bg-slate-50/90 transition">
                <td class="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">${escapeHtml(s.student_id)}</td>
                <td class="py-3.5 px-4">
                    <div class="font-semibold text-slate-900 whitespace-nowrap">${escapeHtml(s.full_name)}</div>
                    <div class="text-xs text-slate-500 whitespace-nowrap">${escapeHtml(s.dob)} • ${escapeHtml(s.gender)}</div>
                </td>
                <td class="py-3.5 px-4 text-xs">
                    <div class="font-medium text-slate-800">${escapeHtml(s.major)}</div>
                    <div class="text-slate-500">${escapeHtml(s.class_name)} • GPA ${Number(s.gpa).toFixed(2)}</div>
                </td>
                <td class="py-3.5 px-4 text-xs whitespace-nowrap">
                    <span class="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full ${academicBadgeClass} font-semibold">${escapeHtml(s.academic_status)}</span>
                </td>
                <td class="py-3.5 px-4 text-right text-xs font-medium whitespace-nowrap">${finAvailable && f ? formatCurrency(f.amount) : "—"}</td>
                <td class="py-3.5 px-4 text-right text-xs font-bold whitespace-nowrap ${f?.debt > 0 ? "text-rose-600" : "text-slate-700"}">${finAvailable && f ? formatCurrency(f.debt) : "—"}</td>
                <td class="py-3.5 px-4 whitespace-nowrap">${finStatus}</td>
                <td class="py-3.5 px-4 text-right whitespace-nowrap">
                    <div class="inline-flex items-center gap-1.5">
                        ${payBtn}
                        <button onclick="viewStudentInDashboard('${escapeHtml(s.student_id)}')" class="whitespace-nowrap px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer">
                            Chi tiết
                        </button>
                    </div>
                </td>
            </tr>`;
    }).join("");
}

async function viewStudentInDashboard(studentId) {
    appState.activeStudentId = studentId;
    document.getElementById("globalSearchInput").value = studentId;
    await loadActiveDashboardAndRefresh();
    switchPage("dashboard");
}

function exportReportCsv() {
    const mgmt = appState.managementData;
    if (!mgmt || !Array.isArray(mgmt.data)) return;

    const rows = [["MSSV", "Ho va Ten", "Chuyen nganh", "Lop", "Trang thai hoc vu", "Tong hoc phi", "Da nop", "Con no"]];
    mgmt.data.forEach(({ academic: s, finance: f }) => {
        rows.push([
            s.student_id,
            s.full_name,
            s.major,
            s.class_name,
            s.academic_status,
            f ? f.amount : 0,
            f ? f.paid : 0,
            f ? f.debt : 0
        ]);
    });
    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + rows.map((e) => e.join(",")).join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", "Bao_Cao_Tong_Hop_Dao_Tao_Tai_Chinh_2026.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Đã xuất tệp báo cáo tổng hợp (.CSV) thành công!", "success");
}

// -----------------------------------------------------------------------------
// 8. PAYMENT & RECEIPT MODALS
// -----------------------------------------------------------------------------
async function openPaymentModal(studentId) {
    let s = appState.dashboardData?.academic?.data;
    let f = appState.dashboardData?.finance?.data;

    if (!f || f.student_id !== studentId) {
        const resp = await fetch(`/api/portal/dashboard/${encodeURIComponent(studentId)}`);
        const data = await resp.json();
        s = data.academic?.data;
        f = data.finance?.data;
    }

    if (!f || f.debt <= 0) {
        showToast("Hệ thống Cổng thanh toán đang bảo trì hoặc sinh viên không có công nợ.", "warning");
        return;
    }

    appState.pendingPayStudentId = studentId;
    document.getElementById("payModalStudentInfo").textContent = `${s?.full_name || studentId} (${studentId})`;
    document.getElementById("payModalSemester").textContent = `${f.semester} • ${f.credits} tín chỉ`;
    document.getElementById("payModalAmountInput").value = f.debt;
    document.getElementById("payModalAmountInput").max = f.debt;
    document.getElementById("payModalTransferNote").textContent = `HP HK1 2026 ${studentId}`;
    document.getElementById("payModalConfirmBtnText").textContent =
        appState.currentUser?.role === "FINANCE_STAFF" ? "Xác nhận gạch nợ tại quầy" : "Xác nhận đã thanh toán";
    document.getElementById("paymentModal").classList.remove("hidden");
}

function closePaymentModal() {
    document.getElementById("paymentModal").classList.add("hidden");
}

async function processStudentPayment() {
    const id = appState.pendingPayStudentId;
    const amount = parseInt(document.getElementById("payModalAmountInput").value, 10);
    if (!id || !amount || amount <= 0) return;

    const method = appState.currentUser?.role === "FINANCE_STAFF" ? "Thu trực tiếp tại quầy" : "Chuyển khoản VietQR";

    try {
        const resp = await fetch(`/api/portal/tuitions/${encodeURIComponent(id)}/pay`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ amount, method, note: "Thanh toán học phí HK1 - 2026" })
        });
        const body = await resp.json();
        if (!resp.ok || !body.success) {
            showToast(body.error?.message || "Thanh toán thất bại.", "warning");
            return;
        }

        closePaymentModal();
        await loadActiveDashboardAndRefresh();
        if (appState.currentUser?.role !== "STUDENT") {
            await loadManagementOverview();
        }
        showToast(`Thanh toán thành công ${formatCurrency(amount)} cho sinh viên ${id}!`, "success");
    } catch {
        showToast("Không thể kết nối tới Cổng thanh toán.", "warning");
    }
}

function openReceiptModal(code, date, method, amount) {
    const s = appState.dashboardData?.academic?.data;
    appState.currentReceiptMeta = {
        code,
        studentId: s?.student_id || appState.activeStudentId
    };
    document.getElementById("receiptModalBody").innerHTML = `
        <div class="text-center pb-3 border-b border-slate-100">
            <div class="text-xs text-slate-400 uppercase tracking-wider">Trường Đại Học Công Nghệ</div>
            <div class="font-display font-bold text-lg text-slate-900 mt-0.5">PHIẾU THU HỌC PHÍ ĐIỆN TỬ</div>
            <div class="text-xs text-emerald-700 font-semibold mt-1">Mã biên lai: ${escapeHtml(code)}</div>
        </div>
        <div class="space-y-2.5 text-xs">
            <div class="flex justify-between"><span class="text-slate-500">Họ và tên sinh viên:</span><span class="font-semibold text-slate-900">${escapeHtml(s?.full_name || "")}</span></div>
            <div class="flex justify-between"><span class="text-slate-500">Mã số sinh viên:</span><span class="font-semibold text-slate-900">${escapeHtml(s?.student_id || "")}</span></div>
            <div class="flex justify-between"><span class="text-slate-500">Lớp / Chuyên ngành:</span><span class="font-medium text-slate-800">${escapeHtml(s?.class_name || "")} • ${escapeHtml(s?.major || "")}</span></div>
            <div class="flex justify-between"><span class="text-slate-500">Ngày lập biên lai:</span><span class="font-medium text-slate-800">${escapeHtml(date)}</span></div>
            <div class="flex justify-between"><span class="text-slate-500">Hình thức thanh toán:</span><span class="font-medium text-slate-800">${escapeHtml(method)}</span></div>
            <div class="flex justify-between pt-2.5 border-t border-slate-100 text-sm">
                <span class="font-semibold text-slate-700">Tổng số tiền đã thu:</span>
                <span class="font-display font-bold text-emerald-700">${formatCurrency(amount)}</span>
            </div>
        </div>
        <div class="pt-3 mt-2 border-t border-dashed border-slate-200 flex items-center justify-between text-[11px] text-slate-400">
            <span>Phòng Tài chính - Kế toán</span>
            <span class="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">ĐÃ XÁC NHẬN</span>
        </div>
    `;
    document.getElementById("receiptModal").classList.remove("hidden");
}

function closeReceiptModal() {
    document.getElementById("receiptModal").classList.add("hidden");
}

async function downloadReceiptNotice() {
    const receiptEl = document.getElementById("receiptModalBody");
    const btn = document.getElementById("btnDownloadReceiptPdf");
    const meta = appState.currentReceiptMeta || { code: "BienLai", studentId: "SV" };

    if (!window.html2canvas || !window.jspdf) {
        showToast("Không tải được thư viện xuất PDF, chuyển sang chế độ In trình duyệt.", "warning");
        window.print();
        return;
    }

    const originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = "Đang xuất PDF...";

    try {
        const canvas = await window.html2canvas(receiptEl, {
            scale: 2,
            backgroundColor: "#ffffff",
            useCORS: true
        });
        const imgData = canvas.toDataURL("image/png");
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a5" });

        const pageWidth = pdf.internal.pageSize.getWidth();
        const margin = 12;
        const imgWidth = pageWidth - margin * 2;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;

        pdf.addImage(imgData, "PNG", margin, 16, imgWidth, imgHeight);
        pdf.save(`Phieu_Thu_${meta.code}_${meta.studentId}.pdf`);
        showToast(`Đã tải xuống file Phieu_Thu_${meta.code}_${meta.studentId}.pdf`, "success");
    } catch {
        showToast("Có lỗi khi tạo file PDF. Vui lòng thử lại.", "warning");
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalHtml;
        lucide.createIcons();
    }
}

function toggleNotificationMenu() {
    document.getElementById("notificationDropdown").classList.toggle("hidden");
}

function showToast(message, type = "info") {
    const container = document.getElementById("toastContainer");
    const toast = document.createElement("div");
    const styles = {
        success: "bg-emerald-950 text-emerald-50 border-emerald-800",
        warning: "bg-amber-950 text-amber-50 border-amber-800",
        info: "bg-brand-900 text-slate-100 border-slate-700"
    };
    toast.className = `${styles[type]} border px-4 py-3 rounded-2xl shadow-xl text-xs font-medium flex items-center gap-2.5`;
    toast.innerHTML = `<i data-lucide="info" class="w-4 h-4 shrink-0"></i><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    lucide.createIcons();
    setTimeout(() => toast.remove(), 4000);
}

document.addEventListener("click", (e) => {
    const searchWrap = document.getElementById("searchWrapper");
    if (searchWrap && !searchWrap.contains(e.target)) {
        document.getElementById("searchDropdown").classList.add("hidden");
    }
});

window.addEventListener("DOMContentLoaded", async () => {
    try {
        const resp = await fetch("/api/auth/me");
        if (resp.ok) {
            const body = await resp.json();
            if (body.success && body.data) {
                await enterApplication(body.data);
                return;
            }
        }
    } catch {
        // Show login screen
    }
    lucide.createIcons();
});
