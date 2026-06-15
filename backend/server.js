const http = require('http');
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const PORT = Number(process.env.PORT || 4210);
const DATA_FILE = path.join(__dirname, 'data', 'store.json');
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');
const TOKEN_TTL = 24 * 60 * 60 * 1000;

const statusLabels = {
  intake: '待建档',
  assessed: '待立项',
  approved: '待修复',
  restoring: '修复中',
  qc: '待复核',
  archived: '已入库',
  paused: '已暂停'
};

const materialTypes = ['古籍', '档案', '手稿', '拓片', '地图'];

const defaultUsers = [
  { username: 'admin', password: 'admin123', name: '系统管理员', role: 'admin' },
  { username: 'curator', password: 'curator123', name: '馆务办公室', role: 'curator' },
  { username: 'restorer', password: 'restorer123', name: '修复师', role: 'restorer' }
];

const activeTokens = new Map();

const defaultStore = {
  projects: [
    {
      id: 'prj-demo-001',
      projectNo: 'RW20260615001',
      status: 'restoring',
      priority: 'urgent',
      source: '馆藏抢救',
      ownerUnit: '地方文献馆',
      contactName: '许老师',
      contactPhone: '13800001111',
      createdAt: '2026-06-15T01:20:00.000Z',
      updatedAt: '2026-06-15T04:30:00.000Z',
      item: {
        title: '清代地方志残卷',
        materialType: '古籍',
        era: '清代',
        volumeCount: 3,
        code: 'GJ-QL-009',
        damageLevel: '重度',
        storagePlace: '古籍库 A-03'
      },
      assessment: {
        damageSummary: '书脊断裂，前后护叶霉斑明显，部分页角缺损，局部有虫蛀孔。',
        plan: '先做除尘、杀虫和纸张稳定处理，再补纸、接书脊、重装函套。',
        assessor: '周岚',
        riskLevel: '高',
        assessedAt: '2026-06-15T02:10:00.000Z'
      },
      approval: {
        budget: 12800,
        expectedDays: 18,
        approver: '馆务办公室',
        approvedAt: '2026-06-15T02:45:00.000Z'
      },
      tasks: [
        {
          id: 'tsk-demo-001',
          stage: '除尘杀虫',
          operator: '陈一',
          hours: 3,
          notes: '完成封面、书口和内页逐页低吸力除尘，已送入低温杀虫柜。',
          createdAt: '2026-06-15T04:30:00.000Z'
        }
      ],
      qc: null,
      archive: null
    },
    {
      id: 'prj-demo-002',
      projectNo: 'RW20260615002',
      status: 'archived',
      priority: 'normal',
      source: '展陈借调前处理',
      ownerUnit: '市档案馆',
      contactName: '林主任',
      contactPhone: '13900002222',
      createdAt: '2026-06-14T01:10:00.000Z',
      updatedAt: '2026-06-15T03:00:00.000Z',
      item: {
        title: '民国商会往来函件',
        materialType: '档案',
        era: '民国',
        volumeCount: 42,
        code: 'DA-MG-217',
        damageLevel: '中度',
        storagePlace: '档案库 B-12'
      },
      assessment: {
        damageSummary: '折痕处脆裂，局部墨迹晕染，金属钉锈蚀造成纸面污染。',
        plan: '拆除锈蚀金属件，局部加固脆裂折痕，完成平整和无酸夹存放。',
        assessor: '周岚',
        riskLevel: '中',
        assessedAt: '2026-06-14T02:00:00.000Z'
      },
      approval: {
        budget: 5600,
        expectedDays: 7,
        approver: '档案保护科',
        approvedAt: '2026-06-14T03:00:00.000Z'
      },
      tasks: [
        {
          id: 'tsk-demo-002',
          stage: '拆钉除锈',
          operator: '罗立',
          hours: 2.5,
          notes: '拆除 19 处锈蚀金属钉，锈斑处已做隔离处理。',
          createdAt: '2026-06-14T07:00:00.000Z'
        },
        {
          id: 'tsk-demo-003',
          stage: '局部加固',
          operator: '罗立',
          hours: 4,
          notes: '完成 31 页折痕加固，入无酸夹。',
          createdAt: '2026-06-14T10:20:00.000Z'
        }
      ],
      qc: {
        result: 'pass',
        inspector: '秦望',
        notes: '页序完整，加固处无明显翘边，夹存编号和目录一致。',
        checkedAt: '2026-06-15T02:20:00.000Z'
      },
      archive: {
        location: '修复回库架 R-02',
        handler: '秦望',
        notes: '已归还档案库，移交单号 JH-20260615-02。',
        archivedAt: '2026-06-15T03:00:00.000Z'
      }
    }
  ]
};

function ensureStore() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultStore, null, 2), 'utf8');
  }
}

function readStore() {
  ensureStore();
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeStore(store) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: message });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error('请求内容过大'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error('JSON 格式不正确'));
      }
    });
  });
}

function required(payload, fields) {
  const missing = fields.filter(field => !String(payload[field] || '').trim());
  if (missing.length) {
    throw new Error(`缺少必填字段：${missing.join(', ')}`);
  }
}

function asNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function nowIso() {
  return new Date().toISOString();
}

function nextProjectNo(store) {
  const day = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const count = store.projects.filter(item => item.projectNo.startsWith(`RW${day}`)).length + 1;
  return `RW${day}${String(count).padStart(3, '0')}`;
}

function getProject(store, id) {
  return store.projects.find(item => item.id === id);
}

function totalHours(project) {
  return project.tasks.reduce((sum, task) => sum + asNumber(task.hours), 0);
}

function buildProjectView(project) {
  return {
    ...project,
    statusLabel: statusLabels[project.status] || project.status,
    totalHours: totalHours(project),
    canAssess: !['archived', 'paused'].includes(project.status),
    canApprove: project.status === 'assessed' && project.assessment && !project.approval,
    canTask: ['approved', 'restoring'].includes(project.status),
    canQc: ['restoring', 'qc'].includes(project.status) && project.tasks.length > 0,
    canArchive: project.status === 'qc' && project.qc?.result === 'pass'
  };
}

function getDashboard(store) {
  const projects = store.projects
    .slice()
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .map(buildProjectView);
  const active = projects.filter(item => !['archived', 'paused'].includes(item.status));
  return {
    statuses: statusLabels,
    materialTypes,
    stats: {
      total: projects.length,
      active: active.length,
      waitingAssessment: projects.filter(item => item.status === 'intake').length,
      restoring: projects.filter(item => ['approved', 'restoring', 'qc'].includes(item.status)).length,
      archived: projects.filter(item => item.status === 'archived').length,
      budget: projects.reduce((sum, item) => sum + (item.approval?.budget || 0), 0),
      hours: projects.reduce((sum, item) => sum + item.totalHours, 0)
    },
    active,
    projects
  };
}

function createProject(store, payload) {
  required(payload, ['title', 'materialType', 'ownerUnit', 'contactName', 'damageLevel']);
  const now = nowIso();
  const project = {
    id: `prj-${randomUUID()}`,
    projectNo: nextProjectNo(store),
    status: 'intake',
    priority: payload.priority || 'normal',
    source: String(payload.source || '馆藏修复').trim(),
    ownerUnit: String(payload.ownerUnit).trim(),
    contactName: String(payload.contactName).trim(),
    contactPhone: String(payload.contactPhone || '').trim(),
    createdAt: now,
    updatedAt: now,
    item: {
      title: String(payload.title).trim(),
      materialType: String(payload.materialType).trim(),
      era: String(payload.era || '年代待核').trim(),
      volumeCount: Math.max(1, asNumber(payload.volumeCount, 1)),
      code: String(payload.code || '').trim(),
      damageLevel: String(payload.damageLevel).trim(),
      storagePlace: String(payload.storagePlace || '待分配').trim()
    },
    assessment: null,
    approval: null,
    tasks: [],
    qc: null,
    archive: null
  };
  store.projects.push(project);
  return buildProjectView(project);
}

function assessProject(project, payload) {
  required(payload, ['damageSummary', 'plan', 'assessor', 'riskLevel']);
  project.assessment = {
    damageSummary: String(payload.damageSummary).trim(),
    plan: String(payload.plan).trim(),
    assessor: String(payload.assessor).trim(),
    riskLevel: String(payload.riskLevel).trim(),
    assessedAt: nowIso()
  };
  if (project.status === 'intake') {
    project.status = 'assessed';
  }
  project.updatedAt = nowIso();
}

function approveProject(project, payload) {
  if (!project.assessment) {
    throw new Error('请先完成损伤评估再立项');
  }
  required(payload, ['approver']);
  project.approval = {
    budget: Math.max(0, asNumber(payload.budget)),
    expectedDays: Math.max(1, asNumber(payload.expectedDays, 1)),
    approver: String(payload.approver).trim(),
    approvedAt: nowIso()
  };
  project.status = 'approved';
  project.updatedAt = nowIso();
}

function addTask(project, payload) {
  if (!project.approval) {
    throw new Error('立项后才能登记修复工序');
  }
  required(payload, ['stage', 'operator', 'notes']);
  project.tasks.push({
    id: `tsk-${randomUUID()}`,
    stage: String(payload.stage).trim(),
    operator: String(payload.operator).trim(),
    hours: Math.max(0, asNumber(payload.hours)),
    notes: String(payload.notes).trim(),
    createdAt: nowIso()
  });
  project.status = 'restoring';
  project.updatedAt = nowIso();
}

function qualityCheck(project, payload) {
  if (!project.tasks.length) {
    throw new Error('请先登记修复工序再复核');
  }
  required(payload, ['result', 'inspector']);
  project.qc = {
    result: payload.result === 'fail' ? 'fail' : 'pass',
    inspector: String(payload.inspector).trim(),
    notes: String(payload.notes || '').trim(),
    checkedAt: nowIso()
  };
  project.status = project.qc.result === 'pass' ? 'qc' : 'restoring';
  project.updatedAt = nowIso();
}

function archiveProject(project, payload) {
  if (project.status !== 'qc' || project.qc?.result !== 'pass') {
    throw new Error('复核通过后才能入库');
  }
  required(payload, ['location', 'handler']);
  project.archive = {
    location: String(payload.location).trim(),
    handler: String(payload.handler).trim(),
    notes: String(payload.notes || '').trim(),
    archivedAt: nowIso()
  };
  project.status = 'archived';
  project.updatedAt = nowIso();
}

function pauseProject(project, payload) {
  if (project.status === 'archived') {
    throw new Error('已入库项目不能暂停');
  }
  project.status = 'paused';
  project.pauseReason = String(payload.reason || '手动暂停').trim();
  project.updatedAt = nowIso();
}

function login(payload) {
  required(payload, ['username', 'password']);
  const user = defaultUsers.find(
    u => u.username === String(payload.username).trim() && u.password === String(payload.password).trim()
  );
  if (!user) {
    throw new Error('用户名或密码错误');
  }
  const token = randomUUID();
  const expiresAt = Date.now() + TOKEN_TTL;
  activeTokens.set(token, { username: user.username, name: user.name, role: user.role, expiresAt });
  return {
    token,
    user: { username: user.username, name: user.name, role: user.role }
  };
}

function logout(token) {
  if (token && activeTokens.has(token)) {
    activeTokens.delete(token);
  }
}

function authenticate(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token || !activeTokens.has(token)) {
    return null;
  }
  const session = activeTokens.get(token);
  if (session.expiresAt < Date.now()) {
    activeTokens.delete(token);
    return null;
  }
  return { token, session };
}

function canExport(session) {
  if (!session) return false;
  return ['admin', 'curator'].includes(session.role);
}

function parseCsvValue(value) {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function getOwnerUnits(store) {
  return [...new Set(store.projects.map(p => p.ownerUnit).filter(Boolean))].sort();
}

function filterProjects(store, filters) {
  let result = store.projects.slice();

  if (filters.status && filters.status !== 'all') {
    result = result.filter(p => p.status === filters.status);
  }

  if (filters.ownerUnit && filters.ownerUnit !== 'all') {
    result = result.filter(p => p.ownerUnit === filters.ownerUnit);
  }

  if (filters.materialType && filters.materialType !== 'all') {
    result = result.filter(p => p.item?.materialType === filters.materialType);
  }

  if (filters.startDate) {
    const start = new Date(filters.startDate).getTime();
    result = result.filter(p => new Date(p.createdAt).getTime() >= start);
  }

  if (filters.endDate) {
    const end = new Date(filters.endDate).getTime() + 24 * 60 * 60 * 1000 - 1;
    result = result.filter(p => new Date(p.createdAt).getTime() <= end);
  }

  return result.sort((a, b) => String(a.projectNo).localeCompare(String(b.projectNo)));
}

function buildExportCsv(projects) {
  const headers = ['项目编号', '题名', '预算(元)', '工时(小时)', '当前状态', '入库位置'];
  const rows = projects.map(p => [
    p.projectNo,
    p.item?.title || '',
    p.approval?.budget || 0,
    totalHours(p),
    statusLabels[p.status] || p.status,
    p.archive?.location || p.item?.storagePlace || ''
  ]);

  const lines = [headers, ...rows].map(row => row.map(parseCsvValue).join(','));
  return '\uFEFF' + lines.join('\r\n');
}

async function handleApi(req, res, pathname) {
  const store = readStore();

  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const payload = await readBody(req);
    try {
      const result = login(payload);
      sendJson(res, 200, result);
    } catch (error) {
      sendError(res, 401, error.message);
    }
    return;
  }

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const auth = authenticate(req);
    if (auth) {
      logout(auth.token);
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const auth = authenticate(req);
    if (!auth) {
      sendError(res, 401, '未登录');
      return;
    }
    sendJson(res, 200, { user: auth.session });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/export/options') {
    const auth = authenticate(req);
    if (!auth) {
      sendError(res, 401, '未登录');
      return;
    }
    if (!canExport(auth.session)) {
      sendError(res, 403, '无导出权限');
      return;
    }
    sendJson(res, 200, {
      statuses: statusLabels,
      materialTypes,
      ownerUnits: getOwnerUnits(store)
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/export/projects') {
    const auth = authenticate(req);
    if (!auth) {
      sendError(res, 401, '未登录');
      return;
    }
    if (!canExport(auth.session)) {
      sendError(res, 403, '无导出权限');
      return;
    }
    const url = new URL(req.url, `http://${req.headers.host}`);
    const filters = {
      status: url.searchParams.get('status') || 'all',
      ownerUnit: url.searchParams.get('ownerUnit') || 'all',
      materialType: url.searchParams.get('materialType') || 'all',
      startDate: url.searchParams.get('startDate') || '',
      endDate: url.searchParams.get('endDate') || ''
    };
    const filtered = filterProjects(store, filters);
    const csv = buildExportCsv(filtered);
    const filename = `修复项目台账_${new Date().toISOString().slice(0, 10)}.csv`;
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
      'Content-Length': Buffer.byteLength(csv)
    });
    res.end(csv);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/dashboard') {
    sendJson(res, 200, getDashboard(store));
    return;
  }

  if (req.method === 'POST' && pathname === '/api/projects') {
    const payload = await readBody(req);
    const project = createProject(store, payload);
    writeStore(store);
    sendJson(res, 201, project);
    return;
  }

  const match = pathname.match(/^\/api\/projects\/([^/]+)(?:\/([^/]+))?$/);
  if (!match) {
    sendError(res, 404, '接口不存在');
    return;
  }

  const [, id, action] = match;
  const project = getProject(store, id);
  if (!project) {
    sendError(res, 404, '项目不存在');
    return;
  }

  if (req.method === 'GET' && !action) {
    sendJson(res, 200, buildProjectView(project));
    return;
  }

  if (req.method !== 'POST') {
    sendError(res, 405, '请求方法不支持');
    return;
  }

  const payload = await readBody(req);
  if (action === 'assessment') assessProject(project, payload);
  else if (action === 'approve') approveProject(project, payload);
  else if (action === 'task') addTask(project, payload);
  else if (action === 'quality-check') qualityCheck(project, payload);
  else if (action === 'archive') archiveProject(project, payload);
  else if (action === 'pause') pauseProject(project, payload);
  else {
    sendError(res, 404, '项目动作不存在');
    return;
  }

  writeStore(store);
  sendJson(res, 200, buildProjectView(project));
}

function contentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml; charset=utf-8'
  }[ext] || 'application/octet-stream';
}

function serveStatic(req, res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.normalize(path.join(FRONTEND_DIR, safePath));
  if (!filePath.startsWith(FRONTEND_DIR)) {
    sendError(res, 403, '访问被拒绝');
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      sendError(res, 404, '页面不存在');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType(filePath) });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url.pathname);
      return;
    }
    serveStatic(req, res, url.pathname);
  } catch (error) {
    sendError(res, 400, error.message || '请求处理失败');
  }
});

ensureStore();
server.listen(PORT, () => {
  console.log(`rw-restore server running at http://localhost:${PORT}`);
});
