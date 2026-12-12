"""Owned local managed-role model; never accepts a target or supplied secret.

The unchanged stack bootstraps provider migrations as its fixture owner. This
adapter then stops that Auth process and uses a separately owned Auth process
under supabase_auth_admin. Only the fixture-control connection seeds/observes
state. Deployment and provider operations use their actual restricted roles.
"""
from contextlib import contextmanager
from pathlib import Path
import json
import re
import secrets
import time
import psycopg
from psycopg import sql
from fresh_baseline_stack import request


def require(value, code):
    if not value:
        raise RuntimeError(code)

def exact_missing_container(result,container_name):
    """An unknown daemon/inspection failure is never evidence of absence."""
    try:empty=json.loads(result.stdout)==[]
    except (ValueError,TypeError):return False
    pattern=r'(?:error:|error response from daemon:)\s*no such object:\s*'+re.escape(container_name)+r'\s*\Z'
    return result.returncode==1 and empty and re.fullmatch(pattern,result.stderr.strip(),re.IGNORECASE) is not None


class Profile:
    def __init__(self, database, control_uri, auth_uri, api_uri):
        self.original = database
        self.stack = database.stack
        self.control_uri, self.auth_uri, self.api_uri = control_uri, auth_uri, api_uri

    def connect(self):
        """Fixture setup/observation only, never passed to provider runtime."""
        return psycopg.connect(self.control_uri, autocommit=True)

    def deploy(self):
        return self.original.connect()

    def auth_connection(self):
        return psycopg.connect(self.auth_uri, autocommit=True)

    def api_connection(self):
        return psycopg.connect(self.api_uri, autocommit=True)


def role_matrix(profile):
    with profile.connect() as c:
        roles = c.execute("""SELECT rolname,rolsuper,rolcreaterole,rolreplication,
          rolbypassrls FROM pg_roles WHERE rolname IN
          ('postgres','supabase_auth_admin','authenticator','service_role') ORDER BY rolname""").fetchall()
        authority = c.execute("""SELECT c.relname,pg_get_userbyid(c.relowner),
          pg_has_role('postgres',c.relowner,'MEMBER'),
          pg_has_role('postgres',c.relowner,'USAGE'),
          pg_has_role('postgres',c.relowner,'SET'),
          has_table_privilege('postgres',c.oid,'TRIGGER')
          FROM pg_class c WHERE c.oid IN('auth.users'::regclass,'auth.sessions'::regclass)
          ORDER BY c.relname""").fetchall()
        rights = c.execute("""SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
          WHERE n.nspname IN('public','private') AND c.relkind IN('r','p','v','m')
          AND has_table_privilege('supabase_auth_admin',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')""").fetchone()[0]
        require(rights == 0, 'auth_role_has_application_table_rights')
        require(all(row[1:] == ('supabase_auth_admin',False,False,False,True) for row in authority), 'deployer_authority_model_wrong')
        require(all(not row[1] and not row[2] and not row[3] for row in roles), 'runtime_or_deployer_is_privileged')
        identities=c.execute("SELECT oid,rolname,rolsuper,rolcanlogin FROM pg_roles WHERE rolname IN('postgres','s18_fixture_control','s18_bootstrap_owner') ORDER BY rolname").fetchall()
        require(next(r for r in identities if r[1]=='postgres')[0]!=10 and next(r for r in identities if r[1]=='s18_bootstrap_owner')==(10,'s18_bootstrap_owner',True,False),'bootstrap_and_runtime_oid_model_wrong')
        paths=[]
        for source in ('postgres','supabase_auth_admin','authenticator'):
            for target in ('s18_fixture_control','s18_bootstrap_owner'):
                allowed=c.execute("SELECT pg_has_role(%s,%s,'MEMBER'),pg_has_role(%s,%s,'USAGE'),pg_has_role(%s,%s,'SET')",[source,target,source,target,source,target]).fetchone()
                require(allowed==(False,False,False),'runtime_can_escalate_to_fixture_control')
                paths.append({'source':source,'target':target,'member':False,'usage':False,'set':False})
        privileges={name:{right:c.execute('SELECT has_table_privilege(%s,%s,%s)', ['postgres',name,right]).fetchone()[0] for right in ('SELECT','INSERT','UPDATE','DELETE','REFERENCES','TRIGGER')} for name in ('auth.users','auth.sessions')}
        for name,value in privileges.items():
            value['updateIdColumn']=c.execute("SELECT has_column_privilege('postgres',%s,'id','UPDATE')",[name]).fetchone()[0]
            require(value['SELECT'] and value['REFERENCES'] and value['TRIGGER'] and value['updateIdColumn']
              and not value['INSERT'] and not value['UPDATE'] and value['DELETE']==(name=='auth.sessions'),'deployer_minimum_auth_privileges_wrong')
        return {'roles':[{'name':r[0],'superuser':r[1],'createRole':r[2],'replication':r[3],'bypassRls':r[4]} for r in roles],
          'authAuthority':[{'relation':r[0],'owner':r[1],'deployerMember':r[2],'deployerUsage':r[3],'deployerSet':r[4],'deployerTrigger':r[5]} for r in authority],
          'authRoleApplicationTablePrivileges':rights,
          'fixtureAndApplicationRoleOids':[{'oid':r[0],'name':r[1],'superuser':r[2],'login':r[3]} for r in identities],
          'fixtureControlMembershipPaths':paths,'modeledAuthPrivileges':privileges,
          'boundary':'Explicit local role model; only the fixture-control connection uses superuser. Dormant bootstrap OID10 remains NOLOGIN with no runtime membership. UPDATE(id) models the observed any-column UPDATE authority, not an exact hosted column ACL.'}


@contextmanager
def managed_auth(database, private):
    stack, docker = database.stack, database.stack['docker']
    require(re.fullmatch(r'haiedu-bf16-maintenance-[a-f0-9]{12}',stack['container']), 'unowned_database')
    private = Path(private); private.mkdir(parents=True,exist_ok=True)
    original_name = stack['network']+'-bf20-auth'
    config = json.loads(docker('inspect',original_name))[0]
    require(config['Config']['Labels'].get('haiedu.fixture') == 'bf20-baseline', 'unowned_auth')
    env = dict(value.split('=',1) for value in config['Config']['Env'] if '=' in value)
    rest_config = json.loads(docker('inspect',stack['network']+'-bf20-rest'))[0]
    rest_env = dict(value.split('=',1) for value in rest_config['Config']['Env'] if '=' in value)
    connection = psycopg.conninfo.conninfo_to_dict(stack['uri'])
    control_password, auth_password = secrets.token_urlsafe(30), secrets.token_urlsafe(30)
    with database.connect() as c:
        c.execute(sql.SQL('CREATE ROLE s18_fixture_control LOGIN SUPERUSER PASSWORD {}').format(sql.Literal(control_password)))
    control_uri = psycopg.conninfo.make_conninfo(**{**connection,'user':'s18_fixture_control','password':control_password})
    auth_uri = psycopg.conninfo.make_conninfo(**{**connection,'user':'supabase_auth_admin','password':auth_password})
    api_password = psycopg.conninfo.conninfo_to_dict(rest_env['PGRST_DB_URI'])['password']
    api_uri = psycopg.conninfo.make_conninfo(**{**connection,'user':'authenticator','password':api_password})
    profile = Profile(database,control_uri,auth_uri,api_uri)
    container_name = stack['network']+'-managed-auth'
    expected_run = stack['diagnostics'].run_id
    require(re.fullmatch(r'haiedu-bf16-maintenance-[a-f0-9]{12}-managed-auth',container_name) and re.fullmatch(r'[a-f0-9]{24}',expected_run),'managed_auth_name_invalid')
    run_attempted = False
    def owned_record():
        inspection=docker('inspect',container_name,check=False,return_result=True)
        if inspection.returncode:
            require(exact_missing_container(inspection,container_name),'managed_auth_inspection_unknown');return None
        records=json.loads(inspection.stdout);require(len(records)==1,'managed_auth_inspection_ambiguous')
        record=records[0];labels=record['Config'].get('Labels') or {};networks=record['NetworkSettings']['Networks']
        require(record['Name']=='/'+container_name and labels.get('haiedu.fixture')=='managed-auth-profile'
          and labels.get('haiedu.fixture-run')==expected_run and set(networks)=={stack['network']},'managed_auth_ownership_mismatch')
        return record
    docker('stop',original_name)
    try:
        with profile.connect() as c:
            c.execute("ALTER SYSTEM SET log_connections='on'");require(c.execute('SELECT pg_reload_conf()').fetchone()==(True,),'connection_log_reload_failed')
        with profile.connect() as c,c.transaction():
            # Fixture-only ownership model; no hosted objects are involved.
            for relation,kind in c.execute("""SELECT c.oid::regclass::text,c.relkind FROM pg_class c
              JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='auth'
              AND c.relkind IN('r','p','v','m','S','f') ORDER BY CASE WHEN c.relkind='S' THEN 1 ELSE 0 END,c.oid""").fetchall():
                keyword={'S':'SEQUENCE','v':'VIEW','m':'MATERIALIZED VIEW','f':'FOREIGN TABLE'}.get(kind,'TABLE')
                c.execute(sql.SQL('ALTER '+keyword+' {} OWNER TO supabase_auth_admin').format(sql.SQL(relation)))
            c.execute(sql.SQL('ALTER ROLE supabase_auth_admin PASSWORD {}').format(sql.Literal(auth_password)))
            c.execute('ALTER ROLE supabase_auth_admin NOSUPERUSER NOCREATEROLE NOREPLICATION NOBYPASSRLS')
            # PostgreSQL's bootstrap OID cannot be demoted. Give the model's
            # actual application/deployment identity a fresh restricted OID;
            # never use bootstrap membership to impersonate that restriction.
            c.execute('ALTER ROLE postgres RENAME TO s18_bootstrap_owner')
            c.execute('ALTER ROLE s18_bootstrap_owner NOLOGIN')
            c.execute(sql.SQL('CREATE ROLE postgres LOGIN NOSUPERUSER NOCREATEROLE NOREPLICATION BYPASSRLS PASSWORD {}').format(sql.Literal(connection['password'])))
            # The bootstrap role also owns protected system objects, so never
            # use REASSIGN OWNED. Transfer application objects explicitly.
            for schema in ('public','private','haiedu_local_updates'):
                c.execute(sql.SQL('ALTER SCHEMA {} OWNER TO postgres').format(sql.Identifier(schema)))
            for relation,kind in c.execute("""SELECT c.oid::regclass::text,c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
              WHERE n.nspname IN('public','private','haiedu_local_updates') AND c.relkind IN('r','p','v','m','S','f')
              ORDER BY CASE WHEN c.relkind='S' THEN 1 ELSE 0 END,c.oid""").fetchall():
                keyword={'S':'SEQUENCE','v':'VIEW','m':'MATERIALIZED VIEW','f':'FOREIGN TABLE'}.get(kind,'TABLE')
                c.execute(sql.SQL('ALTER '+keyword+' {} OWNER TO postgres').format(sql.SQL(relation)))
            for name,kind in c.execute("""SELECT t.oid::regtype::text,t.typtype FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace
              WHERE n.nspname IN('public','private') AND t.typrelid=0 AND t.typelem=0 AND t.typtype IN('e','d','r')""").fetchall():
                c.execute(sql.SQL('ALTER '+('DOMAIN' if kind=='d' else 'TYPE')+' {} OWNER TO postgres').format(sql.SQL(name)))
            for identity,kind in c.execute("""SELECT p.oid::regprocedure::text,p.prokind FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
              WHERE n.nspname IN('public','private')""").fetchall():
                c.execute(sql.SQL('ALTER '+('PROCEDURE' if kind=='p' else 'FUNCTION')+' {} OWNER TO postgres').format(sql.SQL(identity)))
            c.execute('GRANT USAGE ON SCHEMA auth TO postgres')
            c.execute('GRANT SELECT,REFERENCES,TRIGGER ON auth.users,auth.sessions TO postgres')
            c.execute('GRANT UPDATE(id) ON auth.users,auth.sessions TO postgres')
            c.execute('GRANT DELETE ON auth.sessions TO postgres')
        role_matrix(profile)
        env['GOTRUE_DB_DATABASE_URL']='postgresql://supabase_auth_admin:'+auth_password+'@db:5432/postgres?sslmode=disable&search_path=auth,public'
        env['GOTRUE_DISABLE_SIGNUP']='false';env['GOTRUE_MAILER_AUTOCONFIRM']='true'
        args=['run','-d','--name',container_name,'--network',stack['network'],'--network-alias','auth',
          '--label','haiedu.fixture=managed-auth-profile','--label','haiedu.fixture-run='+expected_run,'-p','127.0.0.1::9999']
        for key,value in env.items():args.extend(['-e',key+'='+value])
        require(owned_record() is None,'managed_auth_name_collision')
        run_attempted=True;docker(*args,stack['images']['auth'])
        record=owned_record();require(record is not None,'managed_auth_creation_not_observed')
        profile.auth_peer=record['NetworkSettings']['Networks'][stack['network']]['IPAddress']
        profile.owned_auth={'containerName':container_name,'containerId':record['Id'],'runLabel':expected_run,'network':stack['network']}
        mapping=docker('port',container_name,'9999/tcp');require(re.fullmatch(r'127\.0\.0\.1:[0-9]+',mapping),'managed_auth_mapping_invalid')
        stack['auth']='http://'+mapping
        deadline=time.monotonic()+45
        while True:
            try:
                status,_=request(stack['auth'],'GET','/health')
                if status==200:break
            except Exception:pass
            if time.monotonic()>=deadline:raise RuntimeError('restricted_auth_not_ready')
            time.sleep(.2)
        yield profile
    finally:
        if run_attempted:
            record=owned_record() # Verify before reading logs or removing anything.
            if record is not None:
                log=docker('logs',container_name,check=False,return_result=True)
                (private/'managed-auth.private.log').write_text(log.stdout+log.stderr)
                docker('rm','-f',container_name)
            require(owned_record() is None,'managed_auth_container_survived')


def auth_runtime_identity(profile,private):
    """Observe actual server-authorized connections from the owned GoTrue peer.

    Pool idle closure cannot erase the connection authorization record. This
    changes only fixture logging; no Auth observer trigger or role grant exists.
    """
    result=profile.stack['docker']('logs',profile.stack['container'],return_result=True)
    log=result.stdout+result.stderr
    Path(private,'postgres-connections.private.log').write_text(log)
    peers={};matches=[]
    for line in log.splitlines():
        received=re.search(r'\[(\d+)\].*connection received: host=(\S+)',line)
        if received:peers[received[1]]=received[2]
        authorized=re.search(r'\[(\d+)\].*connection authorized: user=(\S+) database=(\S+)',line)
        if authorized and peers.get(authorized[1])==profile.auth_peer:
            matches.append((authorized[2].strip('"'),authorized[3].strip('"')))
    require(matches and all(row==('supabase_auth_admin','postgres') for row in matches),'restricted_gotrue_authorized_identity_not_observed')
    return {'observedLoginRole':'supabase_auth_admin','database':'postgres','authorizedConnectionCount':len(matches),
      'serverAuthorizationLog':True,'matchedOwnedContainerNetworkPeer':True,'runtimeControlMembershipPathsAbsent':True,
      'noAuthObserverTriggerAdded':True,'idlePoolPresenceAssumed':False}


def denied_replica(profile):
    values=[]
    cases=[('auth',profile.auth_connection,None),('authenticator',profile.api_connection,None),
      *[(role,profile.api_connection,role) for role in ('anon','authenticated','service_role')]]
    for label,connect,role in cases:
        with connect() as c:
            if role:c.execute('SET ROLE '+role)
            identity=c.execute('SELECT current_user,session_user').fetchone()
            try:c.execute("SET session_replication_role='replica'")
            except psycopg.Error as failed:
                require(failed.sqlstate=='42501','replica_refusal_not_privilege_denial')
            else:raise RuntimeError('runtime_can_set_replica')
            value={'runtime':label,'currentRole':identity[0],'sessionRole':identity[1],'replicaDeniedSqlstate':'42501'}
            if label!='auth':
                try:c.execute('ALTER TABLE auth.sessions DISABLE TRIGGER "000000_ct_gate_before"')
                except psycopg.Error as failed:require(failed.sqlstate=='42501','api_trigger_refusal_wrong')
                else:raise RuntimeError('api_role_can_disable_auth_trigger')
                value['authTriggerDisableDeniedSqlstate']='42501'
            values.append(value)
    return values
