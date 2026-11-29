# 牧草公共经卷 · 独立数据库部署与验收

## 2026-11-29 实际状态

- Neon Free 组织内新建的 Preview 身份项目：`budao-pasture-identity-preview`（项目 `curly-brook-79033770`，空白，未复制生产数据）。
- 新建的 Preview 公共内容项目：`budao-pasture-commons-preview`（项目 `wild-poetry-68334256`）。
- 公共内容数据库 `neondb` 已应用 `migrations/0001_preview_publishing.sql`：三张表、版本号 1、唯一约束及公开内容检查约束。
- 公共库应用角色：`pasture_commons_app_preview`；要求只具有所需表的读写权限，没有 public schema 建表权限。
- Vercel 项目 budao.org 三项配置已设置为**只在** `feat/my-grass-cuv-shen-bible-v1` Preview 分支生效：`DATABASE_URL`（专用空身份库）、`PASTURE_COMMONS_DATABASE_URL`（公共库限权角色）及 `PASTURE_COMMONS_ENABLED=false`。
- 生产环境通用 `DATABASE_URL` 不修改。其他开发分支不自动获得上述隔离项目凭证。

## 迁移与上线原则

1. 迁移必须由项目数据库 owner 使用直连 PostgreSQL 在新建空库中完成，应用运行时不持有 DDL 权限。
2. 新建数据库先迁移再设置限权应用角色，Preview 只运行 `SELECT version FROM pasture_commons_schema_version`。
3. 所有生产或非指定 Preview 分支均必须 fail closed，公开内容接口在开关关闭时不能执行发布。
4. 临时诊断不得返回连接字符串、身份邮箱、真实 IP、原始录音、文件内容或凭证。
5. 公开声音与匿名领受只能二选一。撤回后保留最少的不可再次发表标记，以防公开声音与匿名文本被事后关联。
6. 仅通过开发分支构建不代表真实浏览器、网络、翻译版权和真实居民的安全验收完成。

## 真实端到端启用前门槛（未通过则开关始终为 false）

- Preview 自己的空白身份库完成初始化，使用独立**测试**居民登录、办卡与持久化流程。
- 两个不同居民实际测试公开内容查询、发表和撤回；模拟 SQL 测试不能代替真实数据库事务测试。
- 公开文本需有举报、暂时隐藏、审核与滥用处理方案；不能自动将私人领受变成公开内容。
- 公开朗读必须核验译本授权、声音可识别风险、独立成品和 2 MiB 试验限制。
- 在 Vercel Preview 中测试真实录音、默录和长期音频时长，网络失败需明确报错，不得伪造成功。
- 明确备份和数据保留期限，检查跨境内容传输与适用的数据保护责任。

## 验证命令（开发者操作）

```sql
SELECT version FROM pasture_commons_schema_version WHERE singleton=true;
SELECT current_user, has_schema_privilege(current_user,'public','CREATE') AS may_create;
SELECT tablename FROM pg_tables WHERE schemaname='public';
SELECT indexname FROM pg_indexes WHERE schemaname='public';
```

DB 凭证只允许存在 Neon 与 Vercel 密钥管理，不得写入 GitHub、截图、产品前端或日志。
