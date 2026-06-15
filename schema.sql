CREATE TABLE restoration_projects (
  id TEXT PRIMARY KEY,
  project_no TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal',
  source TEXT NOT NULL,
  owner_unit TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_phone TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  pause_reason TEXT
);

CREATE TABLE restoration_items (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,
  material_type TEXT NOT NULL,
  era TEXT,
  volume_count INTEGER NOT NULL DEFAULT 1,
  code TEXT,
  damage_level TEXT NOT NULL,
  storage_place TEXT,
  FOREIGN KEY (project_id) REFERENCES restoration_projects(id)
);

CREATE TABLE assessments (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  damage_summary TEXT NOT NULL,
  plan TEXT NOT NULL,
  assessor TEXT NOT NULL,
  risk_level TEXT NOT NULL,
  assessed_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES restoration_projects(id)
);

CREATE TABLE approvals (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  budget NUMERIC NOT NULL DEFAULT 0,
  expected_days INTEGER NOT NULL DEFAULT 1,
  approver TEXT NOT NULL,
  approved_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES restoration_projects(id)
);

CREATE TABLE restoration_tasks (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  stage TEXT NOT NULL,
  operator TEXT NOT NULL,
  hours NUMERIC NOT NULL DEFAULT 0,
  notes TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES restoration_projects(id)
);

CREATE TABLE quality_checks (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  result TEXT NOT NULL,
  inspector TEXT NOT NULL,
  notes TEXT,
  checked_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES restoration_projects(id)
);

CREATE TABLE archive_records (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  location TEXT NOT NULL,
  handler TEXT NOT NULL,
  notes TEXT,
  archived_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES restoration_projects(id)
);

CREATE INDEX idx_restoration_projects_status ON restoration_projects(status);
CREATE INDEX idx_restoration_projects_updated_at ON restoration_projects(updated_at);
CREATE INDEX idx_restoration_items_type ON restoration_items(material_type);
CREATE INDEX idx_restoration_tasks_project_id ON restoration_tasks(project_id);

INSERT INTO restoration_projects (
  id, project_no, status, priority, source, owner_unit, contact_name, contact_phone, created_at, updated_at
) VALUES (
  'prj-demo-001', 'RW20260615001', 'restoring', 'urgent', '馆藏抢救', '地方文献馆', '许老师', '13800001111', '2026-06-15T01:20:00.000Z', '2026-06-15T04:30:00.000Z'
);

INSERT INTO restoration_items (
  id, project_id, title, material_type, era, volume_count, code, damage_level, storage_place
) VALUES (
  'itm-demo-001', 'prj-demo-001', '清代地方志残卷', '古籍', '清代', 3, 'GJ-QL-009', '重度', '古籍库 A-03'
);

INSERT INTO assessments (
  id, project_id, damage_summary, plan, assessor, risk_level, assessed_at
) VALUES (
  'ass-demo-001', 'prj-demo-001', '书脊断裂，前后护叶霉斑明显，部分页角缺损，局部有虫蛀孔。', '先做除尘、杀虫和纸张稳定处理，再补纸、接书脊、重装函套。', '周岚', '高', '2026-06-15T02:10:00.000Z'
);

INSERT INTO approvals (
  id, project_id, budget, expected_days, approver, approved_at
) VALUES (
  'apr-demo-001', 'prj-demo-001', 12800, 18, '馆务办公室', '2026-06-15T02:45:00.000Z'
);

INSERT INTO restoration_tasks (
  id, project_id, stage, operator, hours, notes, created_at
) VALUES (
  'tsk-demo-001', 'prj-demo-001', '除尘杀虫', '陈一', 3, '完成封面、书口和内页逐页低吸力除尘，已送入低温杀虫柜。', '2026-06-15T04:30:00.000Z'
);
