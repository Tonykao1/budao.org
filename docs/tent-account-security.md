# 帐篷账号与安全 · 首批开放

## 发布与验证

在正式库以事务执行 db/migrations/20261223_tent_accounts.sql，检查三个新表后发布。首次登录建立会话记录，旧版登录最长保留原有八小时期限。旧版登录须重新登录才能访问安全页。浏览器只显示系统类型、浏览器类别和时间，不存完整设备标识。

首批只开放给原有牧场管家。发布身份和权限继续来自既有配置。配置中直接登记的账号优先，旧别名仅在未直接登记时沿用初始验证值。首次改密后该账号只认新记录，数据库异常时禁止退回初始密码。其他尚未改密的带领人仍用原登录方式。Andre 兼容登录保留原有发布署名，登录记录使用独立名称。正式站的新密码不可用于预览部署。不得在预览站输入正式密码。

## 共享旧凭证时的第一次确认

如果页面提示首次确认，站点所有者在自己的设备输入当前密码后申请，保持该页打开。请求只绑定该次登录，15 分钟过期。仅在已独立确认是站点所有者本人操作、且本人从所用页面读出申请编号时，才可在受控的正式库控制台执行以下语句。将占位符换成本次 UUID。不得直接批准列表中最新一条，也不得通过索要密码核实。仅验证申请编号本身不足以证明所有权。

```sql
UPDATE tent_account_approvals p SET approved_at=now()
FROM tent_account_sessions s JOIN tent_account_security a USING(username)
WHERE p.id='申请编号'::uuid AND p.session_id=s.id AND p.username=s.username
AND p.username='tony' AND p.used_at IS NULL AND p.approved_at IS NULL
AND p.expires_at>now() AND s.expires_at>now() AND s.revoked_at IS NULL
AND a.generation=0 AND s.generation=a.generation
RETURNING p.expires_at;
```

须返回一行。本人点击「查看确认结果」，输入当前密码和新密码完成改密。确认本身不会改密、授权其他设备或变更角色。没有共享配置的账号不需要此环节。

## 恢复和维护

首次改密后禁止回滚到只校验旧环境变量的版本。需要暂停时关闭改密入口，保留会话校验和账号表。禁止删除密码覆盖记录或单独回退数据库。数据库故障时先恢复连接。遗忘密码的自助恢复暂未开放。上线后另行安排旧预览部署与共享初始凭证的退役，避免开放历史版本。
