// Only coarse rollout counts. Never output IDs, configuration, password hashes or aliases.
if(process.env.VERCEL_ENV==='production'){
 const auth=require('../api/_security/auth');
 const active=['leo','joseph','andre','hd@budao.org'].map(auth.resolveAccount).filter(Boolean);
 const inherited=active.filter(x=>x.actor.username!==x.source);
 const shared=auth.dependencies('tony').length;
 console.log('Tent identity rollout: separate bootstrap required='+inherited.length+'; steward dependencies='+shared);
}
