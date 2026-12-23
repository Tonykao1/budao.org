'use strict';
// Read the active card ledger without running the legacy founder migrations.
async function grassCard(id,q){
 if(!id)return null;
 if(!q)q=require('@neondatabase/serverless').neon(require('../../db/client').getDatabaseUrl());
 const [columns]=await q`SELECT bool_or(column_name='activated_by_user_id') AS modern,bool_or(column_name='user_id') AS legacy
  FROM information_schema.columns WHERE table_schema='public' AND table_name='pasture_cards'`;
 if(columns?.modern){
  const rows=await q`SELECT status FROM public.pasture_cards WHERE activated_by_user_id=${id}::uuid
   AND status='ACTIVATED' AND revoked_at IS NULL AND activated_at IS NOT NULL LIMIT 1`;
  return rows[0]||null;
 }
 if(columns?.legacy){
  const rows=await q`SELECT status FROM public.pasture_cards WHERE user_id=${id}::uuid AND status='ACTIVATED' LIMIT 1`;
  return rows[0]||null;
 }
 throw Error('card_schema_unavailable');
}
module.exports=grassCard;
