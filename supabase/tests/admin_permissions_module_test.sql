begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, crm_private, auth, pg_catalog;
select plan(34);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('10000000-0000-0000-0000-000000000001', 'admin@test.local', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000002', 'management@test.local', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000003', 'crm@test.local', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000004', 'accounts@test.local', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000005', 'legal@test.local', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000006', 'construction@test.local', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000007', 'inactive@test.local', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000008', 'target@test.local', '{}'::jsonb, '{}'::jsonb, now(), now());

update public.app_profiles set role = 'admin', is_active = true where user_id = '10000000-0000-0000-0000-000000000001';
update public.app_profiles set role = 'management', is_active = true where user_id = '10000000-0000-0000-0000-000000000002';
update public.app_profiles set role = 'crm_staff', is_active = true where user_id = '10000000-0000-0000-0000-000000000003';
update public.app_profiles set role = 'accounts', is_active = true where user_id = '10000000-0000-0000-0000-000000000004';
update public.app_profiles set role = 'legal', is_active = true where user_id = '10000000-0000-0000-0000-000000000005';
update public.app_profiles set role = 'construction_head', is_active = true where user_id = '10000000-0000-0000-0000-000000000006';
update public.app_profiles set role = 'crm_staff', is_active = false where user_id = '10000000-0000-0000-0000-000000000007';
update public.app_profiles set role = 'crm_staff', is_active = false where user_id = '10000000-0000-0000-0000-000000000008';

select has_table('public', 'app_role_capabilities', 'capability matrix table exists');
select has_view('public', 'admin_user_directory', 'admin directory view exists');
select has_function('public', 'admin_update_user_access', array['jsonb'], 'guarded access RPC exists');

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select is(crm_private.current_app_role(), 'admin', 'active admin role resolves');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select is(crm_private.current_app_role(), 'management', 'active management role resolves');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
select is(crm_private.current_app_role(), 'crm_staff', 'active CRM staff role resolves');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', true);
select is(crm_private.current_app_role(), 'accounts', 'active accounts role resolves');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', true);
select is(crm_private.current_app_role(), 'legal', 'active legal role resolves');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000006', true);
select is(crm_private.current_app_role(), 'construction_head', 'active construction head role resolves');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000007', true);
select is(crm_private.current_app_role(), null, 'inactive user has no application role');

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select ok((select count(*) from public.admin_user_directory) = 8, 'admin can read the complete directory');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select is((select count(*) from public.admin_user_directory), 0::bigint, 'management cannot read admin directory');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
select is((select count(*) from public.admin_user_directory), 0::bigint, 'CRM staff cannot read admin directory');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', true);
select is((select count(*) from public.admin_user_directory), 0::bigint, 'accounts cannot read admin directory');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', true);
select is((select count(*) from public.admin_user_directory), 0::bigint, 'legal cannot read admin directory');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000006', true);
select is((select count(*) from public.admin_user_directory), 0::bigint, 'construction head cannot read admin directory');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000007', true);
select is((select count(*) from public.admin_user_directory), 0::bigint, 'inactive user cannot read admin directory');

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select throws_ok($$select public.admin_update_user_access('{"target_user_id":"10000000-0000-0000-0000-000000000008","display_name":"Target","reason":"management denied"}'::jsonb)$$, '42501', 'Admin access is required.', 'management cannot mutate users');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
select throws_ok($$select public.admin_update_user_access('{"target_user_id":"10000000-0000-0000-0000-000000000008","display_name":"Target","reason":"crm staff denied"}'::jsonb)$$, '42501', 'Admin access is required.', 'CRM staff cannot mutate users');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', true);
select throws_ok($$select public.admin_update_user_access('{"target_user_id":"10000000-0000-0000-0000-000000000008","display_name":"Target","reason":"accounts denied"}'::jsonb)$$, '42501', 'Admin access is required.', 'accounts cannot mutate users');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', true);
select throws_ok($$select public.admin_update_user_access('{"target_user_id":"10000000-0000-0000-0000-000000000008","display_name":"Target","reason":"legal role denied"}'::jsonb)$$, '42501', 'Admin access is required.', 'legal cannot mutate users');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000006', true);
select throws_ok($$select public.admin_update_user_access('{"target_user_id":"10000000-0000-0000-0000-000000000008","display_name":"Target","reason":"construction denied"}'::jsonb)$$, '42501', 'Admin access is required.', 'construction head cannot mutate users');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000007', true);
select throws_ok($$select public.admin_update_user_access('{"target_user_id":"10000000-0000-0000-0000-000000000008","display_name":"Target","reason":"inactive denied"}'::jsonb)$$, '42501', 'Admin access is required.', 'inactive user cannot mutate users');
select set_config('request.jwt.claim.sub', '', true);
select throws_ok($$select public.admin_update_user_access('{"target_user_id":"10000000-0000-0000-0000-000000000008","display_name":"Target","reason":"anonymous denied"}'::jsonb)$$, '42501', 'Admin access is required.', 'unauthenticated caller cannot mutate users');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select throws_ok($$update public.app_profiles set role = 'admin' where user_id = '10000000-0000-0000-0000-000000000008'$$, '42501', null, 'direct profile writes are denied to browser role');
reset role;

select lives_ok($$select public.admin_update_user_access('{"target_user_id":"10000000-0000-0000-0000-000000000008","display_name":"Audited Target","reason":"Correct the display name"}'::jsonb)$$, 'admin can update a profile through the guarded RPC');
select is((select count(*) from public.admin_access_change_log where target_user_id = '10000000-0000-0000-0000-000000000008'), 1::bigint, 'admin profile update is audited');
select throws_ok($$select public.admin_update_user_access('{"target_user_id":"10000000-0000-0000-0000-000000000008","role":"accounts","reason":"short","confirmation":"target@test.local"}'::jsonb)$$, '22023', 'A reason of at least 10 characters is required.', 'sensitive change requires a meaningful reason');
select throws_ok($$select public.admin_update_user_access('{"target_user_id":"10000000-0000-0000-0000-000000000008","role":"accounts","reason":"Move user to accounts team","confirmation":"wrong@test.local"}'::jsonb)$$, '22023', 'Confirmation must match the user email.', 'sensitive change requires exact email confirmation');
select throws_ok($$select public.admin_update_user_access('{"target_user_id":"10000000-0000-0000-0000-000000000001","is_active":false,"reason":"Attempt to remove last admin","confirmation":"admin@test.local"}'::jsonb)$$, '23514', 'The final active admin cannot be disabled or assigned another role.', 'final active admin cannot be disabled');
select is((select count(*) from public.admin_capability_matrix), 66::bigint, 'admin sees all six roles across eleven modules');

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000007', true);
select is((select count(*) from public.admin_capability_matrix), 0::bigint, 'inactive user sees no capability matrix');

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select lives_ok($$select public.admin_validate_user_invitation('{"email":"new@test.local","role":"legal","reason":"Legal team access required","confirmation":"new@test.local"}'::jsonb)$$, 'admin can validate an invitation');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select throws_ok($$select public.admin_validate_user_invitation('{"email":"new@test.local","role":"legal","reason":"Legal team access required","confirmation":"new@test.local"}'::jsonb)$$, '42501', 'Admin access is required.', 'non-admin cannot validate an invitation');

select * from finish();
rollback;
