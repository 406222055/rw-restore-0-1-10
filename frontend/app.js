const state = {
  dashboard: null,
  statusFilter: 'all',
  pendingSubmit: null,
  auth: {
    token: localStorage.getItem('rw_auth_token') || '',
    user: null
  },
  exportOptions: null
};

const money = new Intl.NumberFormat('zh-CN', {
  style: 'currency',
  currency: 'CNY',
  maximumFractionDigits: 0
});

const els = {
  statusFilter: document.querySelector('#statusFilter'),
  refreshBtn: document.querySelector('#refreshBtn'),
  exportBtn: document.querySelector('#exportBtn'),
  loginBtn: document.querySelector('#loginBtn'),
  logoutBtn: document.querySelector('#logoutBtn'),
  userInfo: document.querySelector('#userInfo'),
  userName: document.querySelector('#userName'),
  intakeForm: document.querySelector('#intakeForm'),
  formMessage: document.querySelector('#formMessage'),
  projectList: document.querySelector('#projectList'),
  totalProjects: document.querySelector('#totalProjects'),
  activeProjects: document.querySelector('#activeProjects'),
  waitingAssessment: document.querySelector('#waitingAssessment'),
  restoringCount: document.querySelector('#restoringCount'),
  archivedCount: document.querySelector('#archivedCount'),
  budgetAmount: document.querySelector('#budgetAmount'),
  hoursBadge: document.querySelector('#hoursBadge'),
  actionDialog: document.querySelector('#actionDialog'),
  actionForm: document.querySelector('#actionForm'),
  closeDialogBtn: document.querySelector('#closeDialogBtn'),
  dialogCancelBtn: document.querySelector('#dialogCancelBtn'),
  dialogTitle: document.querySelector('#dialogTitle'),
  dialogBody: document.querySelector('#dialogBody'),
  dialogSubmitBtn: document.querySelector('#dialogSubmitBtn'),
  loginDialog: document.querySelector('#loginDialog'),
  loginForm: document.querySelector('#loginForm'),
  closeLoginBtn: document.querySelector('#closeLoginBtn'),
  loginCancelBtn: document.querySelector('#loginCancelBtn'),
  loginSubmitBtn: document.querySelector('#loginSubmitBtn'),
  loginMessage: document.querySelector('#loginMessage'),
  exportDialog: document.querySelector('#exportDialog'),
  exportForm: document.querySelector('#exportForm'),
  closeExportBtn: document.querySelector('#closeExportBtn'),
  exportCancelBtn: document.querySelector('#exportCancelBtn'),
  exportSubmitBtn: document.querySelector('#exportSubmitBtn'),
  exportStatus: document.querySelector('#exportStatus'),
  exportOwnerUnit: document.querySelector('#exportOwnerUnit'),
  exportMaterialType: document.querySelector('#exportMaterialType'),
  exportStartDate: document.querySelector('#exportStartDate'),
  exportEndDate: document.querySelector('#exportEndDate'),
  exportMessage: document.querySelector('#exportMessage')
};

async function request(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (state.auth.token) {
    headers['Authorization'] = `Bearer ${state.auth.token}`;
  }
  const response = await fetch(url, {
    headers,
    ...options
  });
  if (response.status === 401) {
    clearAuth();
  }
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || '请求失败');
    }
    return data;
  }
  if (!response.ok) {
    throw new Error('请求失败');
  }
  return response;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatTime(value) {
  if (!value) return '';
  return new Date(value).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function setAuth(token, user) {
  state.auth.token = token;
  state.auth.user = user;
  if (token) {
    localStorage.setItem('rw_auth_token', token);
  } else {
    localStorage.removeItem('rw_auth_token');
  }
  renderAuth();
}

function clearAuth() {
  setAuth('', null);
}

function canExport() {
  return state.auth.user && ['admin', 'curator'].includes(state.auth.user.role);
}

function renderAuth() {
  if (state.auth.user) {
    els.loginBtn.classList.add('hidden');
    els.userInfo.classList.remove('hidden');
    els.userName.textContent = state.auth.user.name;
  } else {
    els.loginBtn.classList.remove('hidden');
    els.userInfo.classList.add('hidden');
  }
  els.exportBtn.disabled = !canExport();
}

async function checkAuth() {
  if (!state.auth.token) {
    clearAuth();
    return;
  }
  try {
    const data = await request('/api/auth/me');
    setAuth(state.auth.token, data.user);
  } catch {
    clearAuth();
  }
}

async function handleLogin(event) {
  event.preventDefault();
  els.loginMessage.textContent = '';
  els.loginSubmitBtn.disabled = true;
  try {
    const payload = formValues(els.loginForm);
    const data = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    setAuth(data.token, data.user);
    els.loginDialog.close();
    els.loginForm.reset();
  } catch (error) {
    els.loginMessage.textContent = error.message;
  } finally {
    els.loginSubmitBtn.disabled = false;
  }
}

async function handleLogout() {
  try {
    await request('/api/auth/logout', { method: 'POST' });
  } finally {
    clearAuth();
  }
}

async function loadExportOptions() {
  try {
    state.exportOptions = await request('/api/export/options');
    renderExportOptions();
  } catch (error) {
    els.exportMessage.textContent = error.message;
  }
}

function renderExportOptions() {
  if (!state.exportOptions) return;

  els.exportStatus.innerHTML = [
    '<option value="all">全部状态</option>',
    ...Object.entries(state.exportOptions.statuses).map(([value, label]) => `<option value="${value}">${label}</option>`)
  ].join('');

  els.exportOwnerUnit.innerHTML = [
    '<option value="all">全部单位</option>',
    ...state.exportOptions.ownerUnits.map(unit => `<option value="${escapeHtml(unit)}">${escapeHtml(unit)}</option>`)
  ].join('');

  els.exportMaterialType.innerHTML = [
    '<option value="all">全部类型</option>',
    ...state.exportOptions.materialTypes.map(type => `<option value="${escapeHtml(type)}">${escapeHtml(type)}</option>`)
  ].join('');
}

function openExportDialog() {
  if (!canExport()) {
    alert('请先使用管理员或馆务账号登录后再导出台账');
    return;
  }
  els.exportMessage.textContent = '';
  loadExportOptions();
  els.exportDialog.showModal();
}

async function handleExport(event) {
  event.preventDefault();
  els.exportMessage.textContent = '';
  els.exportSubmitBtn.disabled = true;
  try {
    const params = new URLSearchParams({
      status: els.exportStatus.value,
      ownerUnit: els.exportOwnerUnit.value,
      materialType: els.exportMaterialType.value,
      startDate: els.exportStartDate.value || '',
      endDate: els.exportEndDate.value || ''
    });

    const response = await request(`/api/export/projects?${params.toString()}`, {
      headers: { 'Content-Type': '' }
    });

    const blob = await response.blob();
    const disposition = response.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/);
    const filename = match ? decodeURIComponent(match[1]) : `修复项目台账_${new Date().toISOString().slice(0, 10)}.csv`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    els.exportDialog.close();
  } catch (error) {
    els.exportMessage.textContent = error.message;
  } finally {
    els.exportSubmitBtn.disabled = false;
  }
}

function badgeClass(project) {
  if (['archived', 'qc'].includes(project.status)) return 'done';
  if (['intake', 'assessed', 'approved'].includes(project.status)) return 'warning';
  if (project.status === 'paused') return 'danger';
  return '';
}

async function loadDashboard() {
  state.dashboard = await request('/api/dashboard');
  render();
}

function renderStatusOptions() {
  const current = state.statusFilter;
  els.statusFilter.innerHTML = [
    '<option value="all">全部状态</option>',
    ...Object.entries(state.dashboard.statuses).map(([value, label]) => `<option value="${value}">${label}</option>`)
  ].join('');
  els.statusFilter.value = current;
}

function renderStats() {
  const stats = state.dashboard.stats;
  els.totalProjects.textContent = stats.total;
  els.activeProjects.textContent = stats.active;
  els.waitingAssessment.textContent = stats.waitingAssessment;
  els.restoringCount.textContent = stats.restoring;
  els.archivedCount.textContent = stats.archived;
  els.budgetAmount.textContent = money.format(stats.budget);
  els.hoursBadge.textContent = `工时 ${stats.hours}h`;
}

function renderProjects() {
  const projects = state.dashboard.projects.filter(project => {
    return state.statusFilter === 'all' || project.status === state.statusFilter;
  });

  if (!projects.length) {
    els.projectList.innerHTML = '<div class="empty">当前筛选下没有项目</div>';
    return;
  }

  els.projectList.innerHTML = projects.map(project => {
    const taskText = project.tasks.length
      ? project.tasks.map(item => `${escapeHtml(item.stage)}：${escapeHtml(item.operator)} ${escapeHtml(item.notes)} (${item.hours}h)`).join('；')
      : '尚未登记修复工序';
    const qcText = project.qc
      ? `${project.qc.result === 'pass' ? '复核通过' : '复核退回'}：${escapeHtml(project.qc.notes || '无备注')}`
      : '尚未复核';

    return `
      <article class="project-card">
        <div class="card-main">
          <div>
            <div class="badge-row">
              <span class="badge ${badgeClass(project)}">${escapeHtml(project.statusLabel)}</span>
              <span class="badge">${project.priority === 'urgent' ? '加急' : project.priority === 'low' ? '低优先级' : '普通'}</span>
              <span class="badge">${escapeHtml(project.source)}</span>
            </div>
            <h3>${escapeHtml(project.projectNo)} · ${escapeHtml(project.item.title)}</h3>
            <p class="meta">
              ${escapeHtml(project.item.materialType)} · ${escapeHtml(project.item.era)} · ${project.item.volumeCount} 件/册 · ${escapeHtml(project.item.damageLevel)}<br>
              ${escapeHtml(project.ownerUnit)} · ${escapeHtml(project.contactName)} ${escapeHtml(project.contactPhone || '')}
            </p>
          </div>
          <div class="quote-row">
            <span class="quote-chip">预算<strong>${money.format(project.approval?.budget || 0)}</strong></span>
            <span class="quote-chip">周期<strong>${project.approval?.expectedDays || 0}天</strong></span>
            <span class="quote-chip">工时<strong>${project.totalHours}h</strong></span>
          </div>
        </div>

        <div class="info-row">
          <span class="info-chip">馆藏号：${escapeHtml(project.item.code || '未填')}</span>
          <span class="info-chip">位置：${escapeHtml(project.item.storagePlace || '未分配')}</span>
          <span class="info-chip">${qcText}</span>
        </div>

        <div class="timeline">
          <p><strong>损伤评估：</strong>${escapeHtml(project.assessment?.damageSummary || '等待评估')}</p>
          <p><strong>修复方案：</strong>${escapeHtml(project.assessment?.plan || '尚未制定')}</p>
          <p><strong>工序记录：</strong>${taskText}</p>
          <p><strong>更新：</strong>${formatTime(project.updatedAt)}</p>
        </div>

        <div class="card-actions">
          <button class="secondary-btn" data-action="assessment" data-id="${project.id}" ${!project.canAssess ? 'disabled' : ''}>评估</button>
          <button class="primary-btn" data-action="approve" data-id="${project.id}" ${!project.canApprove ? 'disabled' : ''}>立项</button>
          <button class="secondary-btn" data-action="task" data-id="${project.id}" ${!project.canTask ? 'disabled' : ''}>修复工序</button>
          <button class="secondary-btn" data-action="quality-check" data-id="${project.id}" ${!project.canQc ? 'disabled' : ''}>复核</button>
          <button class="primary-btn" data-action="archive" data-id="${project.id}" ${!project.canArchive ? 'disabled' : ''}>入库</button>
          <button class="danger-btn" data-action="pause" data-id="${project.id}" ${project.status === 'archived' || project.status === 'paused' ? 'disabled' : ''}>暂停</button>
        </div>
      </article>
    `;
  }).join('');
}

function render() {
  if (!state.dashboard) return;
  renderStatusOptions();
  renderStats();
  renderProjects();
}

function formValues(form) {
  return Object.fromEntries(new FormData(form).entries());
}

async function submitIntake(event) {
  event.preventDefault();
  els.formMessage.textContent = '';
  try {
    await request('/api/projects', {
      method: 'POST',
      body: JSON.stringify(formValues(els.intakeForm))
    });
    els.formMessage.textContent = '项目已创建';
    els.intakeForm.reset();
    await loadDashboard();
  } catch (error) {
    els.formMessage.textContent = error.message;
  }
}

function findProject(id) {
  return state.dashboard.projects.find(project => project.id === id);
}

function openDialog(title, bodyHtml, submitText, onSubmit) {
  els.dialogTitle.textContent = title;
  els.dialogBody.innerHTML = bodyHtml;
  els.dialogSubmitBtn.textContent = submitText;
  state.pendingSubmit = onSubmit;
  els.actionDialog.showModal();
}

function assessmentDialog(project) {
  openDialog(`评估 ${project.projectNo}`, `
    <label class="full">损伤情况<textarea name="damageSummary" required>${escapeHtml(project.assessment?.damageSummary || '')}</textarea></label>
    <label class="full">修复方案<textarea name="plan" required>${escapeHtml(project.assessment?.plan || '')}</textarea></label>
    <label>评估人<input name="assessor" required value="${escapeHtml(project.assessment?.assessor || '周岚')}" /></label>
    <label>风险等级
      <select name="riskLevel">
        <option ${project.assessment?.riskLevel === '低' ? 'selected' : ''}>低</option>
        <option ${!project.assessment || project.assessment?.riskLevel === '中' ? 'selected' : ''}>中</option>
        <option ${project.assessment?.riskLevel === '高' ? 'selected' : ''}>高</option>
      </select>
    </label>
  `, '保存评估', async payload => {
    await request(`/api/projects/${project.id}/assessment`, { method: 'POST', body: JSON.stringify(payload) });
  });
}

function approveDialog(project) {
  openDialog(`立项 ${project.projectNo}`, `
    <label>预算金额<input name="budget" type="number" min="0" required value="${project.approval?.budget || 6800}" /></label>
    <label>预计天数<input name="expectedDays" type="number" min="1" required value="${project.approval?.expectedDays || 10}" /></label>
    <label class="full">审批人/部门<input name="approver" required value="${escapeHtml(project.approval?.approver || '保护修复室')}" /></label>
  `, '确认立项', async payload => {
    await request(`/api/projects/${project.id}/approve`, { method: 'POST', body: JSON.stringify(payload) });
  });
}

function taskDialog(project) {
  openDialog(`修复工序 ${project.projectNo}`, `
    <label>工序
      <select name="stage">
        <option>除尘杀虫</option>
        <option>拆除金属件</option>
        <option>纸张加固</option>
        <option>补纸接页</option>
        <option>平整装订</option>
        <option>函套制作</option>
      </select>
    </label>
    <label>操作人<input name="operator" required value="陈一" /></label>
    <label>工时<input name="hours" type="number" min="0" step="0.5" value="2" /></label>
    <label class="full">记录<textarea name="notes" required>完成本阶段处理，已拍照留存处理前后状态。</textarea></label>
  `, '保存工序', async payload => {
    await request(`/api/projects/${project.id}/task`, { method: 'POST', body: JSON.stringify(payload) });
  });
}

function qualityCheckDialog(project) {
  openDialog(`复核 ${project.projectNo}`, `
    <label>结果
      <select name="result">
        <option value="pass">通过</option>
        <option value="fail">退回修复</option>
      </select>
    </label>
    <label>复核人<input name="inspector" required value="秦望" /></label>
    <label class="full">备注<textarea name="notes">页序、编号、修复记录和外观检查通过。</textarea></label>
  `, '保存复核', async payload => {
    await request(`/api/projects/${project.id}/quality-check`, { method: 'POST', body: JSON.stringify(payload) });
  });
}

function archiveDialog(project) {
  openDialog(`入库 ${project.projectNo}`, `
    <label>入库位置<input name="location" required value="${escapeHtml(project.item.storagePlace || '修复回库架 R-01')}" /></label>
    <label>经办人<input name="handler" required value="秦望" /></label>
    <label class="full">备注<textarea name="notes">已归还库房，修复记录随项目归档。</textarea></label>
  `, '确认入库', async payload => {
    await request(`/api/projects/${project.id}/archive`, { method: 'POST', body: JSON.stringify(payload) });
  });
}

function pauseDialog(project) {
  openDialog(`暂停 ${project.projectNo}`, `
    <label class="full">暂停原因<textarea name="reason" required>等待送修单位确认后续处理范围。</textarea></label>
  `, '确认暂停', async payload => {
    await request(`/api/projects/${project.id}/pause`, { method: 'POST', body: JSON.stringify(payload) });
  });
}

function handleProjectAction(event) {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  const project = findProject(button.dataset.id);
  if (!project) return;

  const dialogs = {
    assessment: assessmentDialog,
    approve: approveDialog,
    task: taskDialog,
    'quality-check': qualityCheckDialog,
    archive: archiveDialog,
    pause: pauseDialog
  };
  dialogs[button.dataset.action]?.(project);
}

async function submitAction(event) {
  event.preventDefault();
  if (!state.pendingSubmit) return;
  const payload = formValues(els.actionForm);
  els.dialogSubmitBtn.disabled = true;
  try {
    await state.pendingSubmit(payload);
    els.actionDialog.close();
    await loadDashboard();
  } catch (error) {
    alert(error.message);
  } finally {
    els.dialogSubmitBtn.disabled = false;
  }
}

els.refreshBtn.addEventListener('click', loadDashboard);
els.statusFilter.addEventListener('change', event => {
  state.statusFilter = event.target.value;
  renderProjects();
});
els.intakeForm.addEventListener('submit', submitIntake);
els.projectList.addEventListener('click', handleProjectAction);
els.actionForm.addEventListener('submit', submitAction);
els.closeDialogBtn.addEventListener('click', () => els.actionDialog.close());
els.dialogCancelBtn.addEventListener('click', () => els.actionDialog.close());

els.loginBtn.addEventListener('click', () => {
  els.loginMessage.textContent = '';
  els.loginDialog.showModal();
});
els.closeLoginBtn.addEventListener('click', () => els.loginDialog.close());
els.loginCancelBtn.addEventListener('click', () => els.loginDialog.close());
els.loginForm.addEventListener('submit', handleLogin);
els.logoutBtn.addEventListener('click', handleLogout);

els.exportBtn.addEventListener('click', openExportDialog);
els.closeExportBtn.addEventListener('click', () => els.exportDialog.close());
els.exportCancelBtn.addEventListener('click', () => els.exportDialog.close());
els.exportForm.addEventListener('submit', handleExport);

(async function init() {
  renderAuth();
  await checkAuth();
  await loadDashboard().catch(error => {
    els.projectList.innerHTML = `<div class="empty">${escapeHtml(error.message)}</div>`;
  });
})();
