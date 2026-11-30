'use strict';
// Shared database-backed limit, keyed by authenticated steward, not caller IP.
// No password, email, or IP is stored. All attempts consume a slot before verification.
const SQL="INSERT INTO pasture_steward_limits(operator_id,attempts,window_started_at) VALUES($1,1,now()) ON CONFLICT(operator_id) DO UPDATE SET attempts=CASE WHEN pasture_steward_limits.window_started_at <= now()-interval '15 minutes' THEN 1 ELSE pasture_steward_limits.attempts+1 END,window_started_at=CASE WHEN pasture_steward_limits.window_started_at <= now()-interval '15 minutes' THEN now() ELSE pasture_steward_limits.window_started_at END WHERE pasture_steward_limits.window_started_at <= now()-interval '15 minutes' OR pasture_steward_limits.attempts<5 RETURNING attempts";
async function reserve(q,operatorId){
 const rows=await q(SQL,[operatorId]);
 return rows.length===1;
}
module.exports={reserve,SQL};
