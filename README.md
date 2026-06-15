# rw-restore 古籍/档案修复项目管理系统

`rw-restore` 是一个面向古籍、档案、手稿等纸本文献修复的小型全栈 Web 应用。当前版本按最小闭环实现：新增修复项目、登记损伤评估、确认立项预算、记录修复工序、复核通过、入库归档。

## 目录结构

```text
rw-restore/
  frontend/              前端页面
    index.html
    styles.css
    app.js
  backend/               Node.js 后端服务
    server.js
    package.json
    data/store.json      启动后自动生成的本地数据
  schema.sql             关系型数据库建表和初始化脚本
  README.md
```

## 启动方式

进入后端目录启动服务：

```bash
cd rw-restore/backend
npm start
```

启动后访问：

```text
http://localhost:4210
```

如需修改端口：

```powershell
$env:PORT=4218; npm start
```

## 主要功能

- 项目看板：查看全部项目、进行中、待评估、修复中、已入库、预算和工时。
- 修复建档：保存题名、载体类型、年代、数量、馆藏号、损伤等级、送修单位和存放位置。
- 损伤评估：记录损伤情况、修复方案、评估人和风险等级。
- 立项审批：确认预算、预计天数和审批人，立项后才能登记修复工序。
- 修复工序：记录除尘杀虫、拆除金属件、补纸接页、平整装订等处理过程和工时。
- 复核入库：复核通过后登记入库位置、经办人和移交备注。

## 数据说明

当前版本使用 `backend/data/store.json` 做本地持久化，适合原型验证和单机演示。`schema.sql` 提供项目、藏品、评估、立项、工序、复核和入库记录的关系型表结构，后续可以迁移到 SQLite、MySQL 或 PostgreSQL。

## 注意事项

- 权限已按要求放开，当前版本没有登录和角色限制。
- 本地 JSON 存储没有并发写保护，不建议直接用于多人生产环境。
- 前端由后端同源托管，不需要单独启动前端服务。
