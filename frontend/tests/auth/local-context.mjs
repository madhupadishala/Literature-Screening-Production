// Run from frontend with node --import tsx tests/auth/local-context.mjs
// Use Next's server-side marker resolution outside the bundler.
import { registerHooks, createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const socket = resolve('../.verify');
Object.assign(process.env, {
  DATABASE_URL: 'postgresql://localhost:55489/clinixai_cleanup_test?host=' + socket,
  DATABASE_SSL_MODE: 'disable', DATABASE_POOL_MAX: '1', SESSION_SECRET: randomUUID(),
  LOGIN_MAX_FAILED_ATTEMPTS: '3', LOGIN_LOCKOUT_MINUTES: '1',
});
registerHooks({ resolve(name, context, next) {
  if (name === 'server-only') return { shortCircuit: true,
    url: pathToFileURL(require.resolve('next/dist/compiled/server-only/empty.js')).href };
  return next(name, context);
}});
const { NextRequest } = require('next/server');
const pool = require('../../lib/database/postgres.ts').getPostgresPool();
const auth = require('../../app/api/auth/identity/route.ts');
const context = require('../../app/api/nexus/context/route.ts');
const current = require('../../app/api/context/current/route.ts');
const { requirePlatformPermission } = require('../../lib/rbac/guard.ts');
const query = (sql, args) => pool.query(sql, args);
async function run() {
  const check = await query("SELECT current_database() AS db, current_setting('data_directory') AS dir, inet_server_addr() AS ip");
  assert.deepEqual(check.rows[0], { db:'clinixai_cleanup_test', dir:socket+'/db', ip:null });
  await query('BEGIN');
  try {
    const user = randomUUID(), tenant = randomUUID(), workspace = randomUUID();
    const email = user+'@example.test', password = randomUUID();
    await query("INSERT INTO application_users(id,email,display_name,password_hash) VALUES($1,$2,'Test',$3)",
      [user,email,await require('bcryptjs').hash(password,10)]);
    await query("INSERT INTO tenants(id,tenant_key,display_name) VALUES($1,$2,'Test')",[tenant,'test-'+tenant]);
    await query("INSERT INTO tenant_memberships(tenant_id,user_id,role_key) VALUES($1,$2,'CLIENT_ADMIN')",[tenant,user]);
    await query("INSERT INTO nexus_client_workspaces(tenant_id,id,workspace_key,display_name) VALUES($1,$2,'test','Test')",[tenant,workspace]);
    await query("INSERT INTO nexus_workspace_memberships(tenant_id,workspace_id,user_id) VALUES($1,$2,$3)",[tenant,workspace,user]);
    await query("INSERT INTO tenant_module_entitlements(tenant_id,environment,module_key,status) VALUES($1,'UAT','LITERATURE','enabled')",[tenant]);
    await query("INSERT INTO nexus_workspace_module_entitlements(tenant_id,workspace_id,environment,module_key,status) VALUES($1,$2,'UAT','LITERATURE','enabled')",[tenant,workspace]);
    await query("INSERT INTO nexus_workspace_module_roles(tenant_id,workspace_id,user_id,environment,module_key,role_key) VALUES($1,$2,$3,'UAT','LITERATURE','MODULE_VIEWER')",[tenant,workspace,user]);
    let cookie = '';
    const request = (path, body) => new NextRequest('https://example.test/api/'+path, {
      headers:{cookie}, ...(body ? {method:'POST',body:JSON.stringify(body)} : {}),
    });
    const login = await auth.POST(request('auth/identity',{email,password}));
    assert.equal(login.status,201);
    cookie = 'nexus_identity_session='+login.cookies.get('nexus_identity_session').value;
    const discover = await context.GET(request('nexus/context?tenantId='+tenant));
    assert.deepEqual((await discover.json()).data.environments.map(x=>x.environment),['UAT']);
    const select = tenantId => context.POST(request('nexus/context',{tenantId,workspaceId:workspace,environment:'UAT',moduleKey:'LITERATURE'}));
    const selected = await select(tenant);
    assert.equal(selected.status,200);
    cookie += '; nexus_scoped_context='+selected.cookies.get('nexus_scoped_context').value;
    const req = request('context/current');
    assert.equal((await current.GET(req)).status,200);
    const manage = () => requirePlatformPermission(req,'platform.tenant.manage');
    await assert.rejects(manage,{statusCode:403});
    await query("INSERT INTO platform_role_assignments(user_id,role_key,status) VALUES($1,'PLATFORM_SECURITY_ADMIN','active')",[user]);
    assert.equal((await manage()).userId,user);
    await assert.rejects(()=>requirePlatformPermission(req,'platform.tenant.provision'),{statusCode:403});
    await query("UPDATE platform_role_assignments SET status='disabled' WHERE user_id=$1",[user]);
    await assert.rejects(manage,{statusCode:403});
    await query("UPDATE nexus_workspace_module_roles SET status='disabled' WHERE user_id=$1",[user]);
    assert.equal((await current.GET(req)).status,403);
    assert.equal((await select(tenant)).status,403);
    const foreign = randomUUID();
    assert.equal((await select(foreign)).status,403);
    assert.equal((await context.GET(request('nexus/context?tenantId='+foreign))).status,403);
    const denied = await query("SELECT details->>'method' AS method FROM audit_events WHERE actor_id=$1 AND tenant_id IS NULL AND details->>'requestedTenantId'=$2 ORDER BY method",[user,foreign]);
    assert.deepEqual(denied.rows.map(row=>row.method),['GET','POST']);
    assert.equal((await query("SELECT 1 FROM nexus_workspace_access_history WHERE tenant_id=$1 AND change_type='WORKSPACE_CONTEXT_SELECTED'",[tenant])).rowCount,1);
  } finally { await query('ROLLBACK'); }
}
run().then(()=>console.log('Context checks passed and rolled back')).catch(error=>{
  console.error(error.code, error.message, error.stack.split('\n').filter(line=>line.includes('local-context.mjs')));
  process.exitCode=1;
}).finally(()=>pool.end());
