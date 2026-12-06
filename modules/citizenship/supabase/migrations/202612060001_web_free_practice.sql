begin;

alter table public.ai_sessions drop constraint if exists ai_sessions_source_check;
alter table public.ai_sessions add constraint ai_sessions_source_check check (source in ('free_allowance','pro_allowance','reward_credit','launch_promotion','admin','free_trial','web_free'));

-- No entitlement or subscription is changed by applying this migration.
-- Only the canonical application's service role can open a web-free session or reserve usage.
create or replace function public.start_web_free_ai_session(p_user_id uuid,p_feature text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare
 v_session public.ai_sessions%rowtype;
 v_access jsonb;
begin
 if p_user_id is null or coalesce(length(p_idempotency_key),0) not between 12 and 128 then raise exception 'invalid_session_request'; end if;
 if not exists(select 1 from auth.users where id=p_user_id and email_confirmed_at is not null and not coalesce(is_anonymous,false)) then
  return jsonb_build_object('allowed',false,'reason','verification_required','canUpgrade',false);
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
 if not exists(select 1 from public.ai_feature_config where feature=p_feature and enabled) then
  return jsonb_build_object('allowed',false,'reason','feature_unavailable','canUpgrade',false);
 end if;
 v_access:=public.get_practice_access(p_user_id);
 if v_access->>'status'='subscribed' then
  return public.start_ai_session(p_user_id,p_feature,p_idempotency_key);
 end if;
 v_access:=jsonb_build_object('policyVersion',v_access->>'policyVersion','allowed',true,'status','web_free','tier','free','unlimited',false,'requiresAccount',true,'trialEndsAt',null,'accessEndsAt',null);
 select * into v_session from public.ai_sessions where user_id=p_user_id and idempotency_key=p_idempotency_key;
 if found then
  if v_session.feature<>p_feature or v_session.source<>'web_free' or v_session.status not in ('reserved','started') or v_session.started_at<=now()-interval '1 day' then
   return jsonb_build_object('allowed',false,'reason','inactive_ai_session','canUpgrade',false);
  end if;
  return jsonb_build_object('allowed',true,'sessionId',v_session.id,'source',v_session.source,'access',v_access,'idempotent',true);
 end if;
 insert into public.ai_sessions(user_id,feature,idempotency_key,source,status) values(p_user_id,p_feature,p_idempotency_key,'web_free','started') returning * into v_session;
 insert into public.usage_events(user_id,session_id,event_name,feature,metadata)
  values(p_user_id,v_session.id,'ai_session_started',p_feature,jsonb_build_object('source','web_free'));
 return jsonb_build_object('allowed',true,'sessionId',v_session.id,'source',v_session.source,'access',v_access);
end;
$$;

create or replace function public.reserve_web_free_ai_action(p_user_id uuid,p_daily integer,p_global integer)
returns jsonb language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare
 v_now timestamptz:=clock_timestamp();
 v_day timestamptz:=date_trunc('day',v_now,'UTC');
 v_reset timestamptz:=v_day+interval '24 hours';
 v_count integer;
 v_glob integer;
 v_subject text:=encode(digest(p_user_id::text,'sha256'),'hex');
 v_global_subject text:=repeat('0',64);
 v_reason text;
begin
 if p_daily is null or p_global is null or p_daily not between 1 and 100 or p_global not between p_daily and 10000 then raise exception 'invalid_quota'; end if;
 -- One lock covers the check and both increments, including concurrent anonymous requests.
 perform pg_advisory_xact_lock(hashtextextended('immigra:web-free-global-quota-v1',0));
 v_day:=date_trunc('day',clock_timestamp(),'UTC');
 v_reset:=v_day+interval '24 hours';
 select request_count into v_glob from public.api_rate_limit_windows where bucket='web-free-global-day' and subject_hash=v_global_subject and window_started_at=v_day;
 if p_user_id is not null then
  select request_count into v_count from public.api_rate_limit_windows where bucket='web-free-account-day' and subject_hash=v_subject and window_started_at=v_day;
 end if;
 if coalesce(v_count,0)>=p_daily then v_reason:='account'; elsif coalesce(v_glob,0)>=p_global then v_reason:='service'; end if;
 if v_reason is not null then
  return jsonb_build_object('allowed',false,'reason',v_reason,'resetsAt',v_reset,'retryAfterSeconds',greatest(1,ceil(extract(epoch from (v_reset-clock_timestamp())))::integer));
 end if;
 insert into public.api_rate_limit_windows(bucket,subject_hash,window_started_at,request_count,updated_at)
 values ('web-free-global-day',v_global_subject,v_day,coalesce(v_glob,0)+1,clock_timestamp())
 on conflict(bucket,subject_hash) do update set window_started_at=excluded.window_started_at,request_count=excluded.request_count,updated_at=excluded.updated_at;
 if p_user_id is not null then
  insert into public.api_rate_limit_windows(bucket,subject_hash,window_started_at,request_count,updated_at)
  values ('web-free-account-day',v_subject,v_day,coalesce(v_count,0)+1,clock_timestamp())
  on conflict(bucket,subject_hash) do update set window_started_at=excluded.window_started_at,request_count=excluded.request_count,updated_at=excluded.updated_at;
 end if;
 return jsonb_build_object('allowed',true,'remaining',case when p_user_id is not null then p_daily-coalesce(v_count,0)-1 end,'resetsAt',v_reset);
end;
$$;

revoke all on function public.start_web_free_ai_session(uuid,text,text) from public,anon,authenticated;
revoke all on function public.reserve_web_free_ai_action(uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.start_web_free_ai_session(uuid,text,text) to service_role;
grant execute on function public.reserve_web_free_ai_action(uuid,integer,integer) to service_role;
commit;
