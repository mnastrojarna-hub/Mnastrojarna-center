-- Vlákno: nový předmět bez Re:/Fwd: = nová zpráva = vlastní vlákno (majitel 3. 12.)
-- Zákazník poslal 4 nové poptávky (různé předměty) s hlavičkou References na starší e-mail → spojily se do
-- jednoho vlákna, a přiřazení k zakázce Z-2026-125 / odpojení se pak dělo všem naráz.
-- 1) mail_same_topic (= TS sameTopic v src/lib/email/threading.ts)
-- 2) emails_thread_assign / emails_thread_adopt: odkaz hlavičkou platí jen pro stejné téma
-- 3) jednorázová oprava: zprávy s novým předmětem se z vláken oddělí (i s odpověďmi na ně) a přiřazení
--    k zakázce, které jen zdědily z vlákna (zakázka nevznikla / nebyla přiřazena z nich), se zruší.

create or replace function mail_same_topic(p_subject text, p_other text) returns boolean
language sql immutable set search_path = public as $$
  select mail_subject_norm(p_subject) = '' or mail_subject_is_reply(p_subject) or mail_subject_norm(p_subject) = mail_subject_norm(p_other)
$$;

create or replace function emails_thread_assign()
returns trigger language plpgsql set search_path = public as $$
declare
  v_tid text;
  v_refs text[];
  v_norm text;
  v_reply boolean;
begin
  v_norm := mail_subject_norm(new.subject);
  new.subject_key := v_norm || '|' || coalesce(mail_first_address(case when new.direction = 'out' then new.to_email else new.from_email end), '');
  if new.thread_id is null then
    v_refs := array_remove(coalesce(new.message_refs, '{}'::text[]) || new.in_reply_to, null);
    if cardinality(v_refs) > 0 then
      v_refs := v_refs || array(select btrim(r, '<>') from unnest(v_refs) r) || array(select '<' || btrim(r, '<>') || '>' from unnest(v_refs) r);
      select e.thread_id into v_tid from emails e
       where e.message_id = any(v_refs) and e.thread_id is not null
         and ((new.mailbox_id is null and e.mailbox_id is null) or e.mailbox_id = new.mailbox_id)
       order by e.received_at desc limit 1;
      -- nový předmět bez Re: = nová zpráva (vlastní vlákno), i když odkazuje na starší e-mail
      if v_tid is not null and not exists (
        select 1 from emails e where e.message_id = any(v_refs) and e.thread_id = v_tid and mail_same_topic(new.subject, e.subject)
      ) then v_tid := null; end if;
    end if;
    if v_tid is null and nullif(new.message_id, '') is not null then
      select e.thread_id into v_tid from emails e
       where (e.in_reply_to = new.message_id or e.message_refs @> array[new.message_id]) and e.thread_id is not null
         and mail_same_topic(e.subject, new.subject)
         and ((new.mailbox_id is null and e.mailbox_id is null) or e.mailbox_id = new.mailbox_id)
       order by e.received_at asc limit 1;
    end if;
    -- původní zpráva stažená až po „Re:" bez hlaviček, která ji prokazatelně cituje → vlákno té odpovědi
    if v_tid is null and v_norm <> '' then
      select e.thread_id into v_tid from emails e
       where e.subject_key = new.subject_key and e.thread_id is not null
         and ((new.mailbox_id is null and e.mailbox_id is null) or e.mailbox_id = new.mailbox_id)
         and mail_subject_is_reply(e.subject) and e.in_reply_to is null and cardinality(coalesce(e.message_refs, '{}'::text[])) = 0
         and e.received_at >= coalesce(new.received_at, now())
         and mail_quotes(e.body_text, coalesce(new.snippet, left(new.body_text, 200)))
       order by e.received_at asc limit 1;
    end if;
    v_reply := mail_subject_is_reply(new.subject);
    if v_tid is null and cardinality(v_refs) = 0 and v_reply and nullif(new.conversation_id, '') is not null then
      select e.thread_id into v_tid from emails e
       where e.conversation_id = new.conversation_id and e.thread_id is not null
         and ((new.mailbox_id is null and e.mailbox_id is null) or e.mailbox_id = new.mailbox_id)
       order by e.received_at desc limit 1;
    end if;
    if v_tid is null and v_reply and v_norm <> '' then
      select e.thread_id into v_tid from emails e
       where e.subject_key = new.subject_key and e.thread_id is not null
         and ((new.mailbox_id is null and e.mailbox_id is null) or e.mailbox_id = new.mailbox_id)
         and e.received_at <= coalesce(new.received_at, now())
         and mail_quotes(new.body_text, coalesce(e.snippet, left(e.body_text, 200)))
       order by e.received_at desc limit 1;
    end if;
    new.thread_id := coalesce(v_tid, 'm:' || coalesce(new.mailbox_id::text, '-') || ':' || coalesce(nullif(new.message_id, ''), new.id::text));
  end if;
  if new.manual_priority is null and v_tid is not null then
    select e.manual_priority into new.manual_priority from emails e
     where e.thread_id = v_tid and e.manual_priority is not null
     order by e.priority_set_at desc nulls last limit 1;
  end if;
  return new;
end $$;

create or replace function emails_thread_adopt()
returns trigger language plpgsql set search_path = public as $$
declare
  v_ids text[];
  v_kids text[];
begin
  if new.thread_id is null then return null; end if;
  v_ids := case when nullif(new.message_id, '') is null then '{}'::text[]
                else array[new.message_id, btrim(new.message_id, '<>'), '<' || btrim(new.message_id, '<>') || '>'] end;
  select coalesce(array_agg(distinct e.thread_id), '{}') into v_kids from emails e
   where e.id <> new.id and e.thread_id is not null and e.thread_id <> new.thread_id
     and ((new.mailbox_id is null and e.mailbox_id is null) or e.mailbox_id = new.mailbox_id)
     and e.received_at >= coalesce(new.received_at, now())
     and ((cardinality(v_ids) > 0 and (e.in_reply_to = any(v_ids) or coalesce(e.message_refs, '{}'::text[]) && v_ids) and mail_same_topic(e.subject, new.subject))
       or (mail_subject_is_reply(e.subject) and nullif(e.in_reply_to, '') is null and cardinality(coalesce(e.message_refs, '{}'::text[])) = 0
           and e.subject_key = new.subject_key and mail_quotes(e.body_text, coalesce(new.snippet, left(new.body_text, 200)))))
     and not exists (select 1 from emails o where o.thread_id = e.thread_id and o.received_at < coalesce(new.received_at, now()));
  if cardinality(v_kids) = 0 then return null; end if;
  update emails set thread_id = new.thread_id where thread_id = any(v_kids);
  update email_job_suggestions s set thread_id = new.thread_id
   where s.thread_id = any(v_kids) and not exists (select 1 from email_job_suggestions x where x.thread_id = new.thread_id and x.job_id = s.job_id);
  update email_shares set thread_id = new.thread_id where thread_id = any(v_kids);
  return null;
end $$;

-- 3) Jednorázová oprava spojených vláken
create or replace function mail_rethread_topics() returns integer
language plpgsql set search_path = public as $$
declare
  v_moved integer := 0;
  v_unlinked integer := 0;
begin
  create temp table _tp on commit drop as
    select e.id, e.thread_id, e.mailbox_id, e.message_id, e.subject, e.received_at, e.order_id, e.category,
           mail_subject_norm(e.subject) as norm, mail_subject_is_reply(e.subject) as reply,
           first_value(mail_subject_norm(e.subject)) over (partition by e.thread_id order by e.received_at, e.id) as first_norm
      from emails e
     where e.thread_id in (select thread_id from emails where thread_id is not null group by thread_id having count(*) > 1);
  -- nové téma ve vlákně: nejstarší zpráva s novým předmětem bez Re: → kořen nového vlákna
  create temp table _roots on commit drop as
    select distinct on (thread_id, norm) thread_id, norm, id as root_id,
           'm:' || coalesce(mailbox_id::text, '-') || ':' || coalesce(nullif(message_id, ''), id::text) as new_tid
      from _tp where not reply and norm <> '' and norm <> first_norm
     order by thread_id, norm, received_at, id;
  if not exists (select 1 from _roots) then return 0; end if;
  create temp table _mv on commit drop as
    select t.id, t.thread_id as old_tid, r.new_tid from _tp t join _roots r on r.thread_id = t.thread_id and r.norm = t.norm;
  update emails e set thread_id = m.new_tid from _mv m where e.id = m.id;
  get diagnostics v_moved = row_count;
  -- přiřazení k zakázce zděděné z vlákna: skupina (nové / zbylé vlákno), ve které žádná zpráva zakázku nezaložila
  -- ani k ní nebyla přiřazena (událost zakázky s emailId), se od zakázky odpojí
  with grp as (
    select e.id, e.thread_id, e.order_id, e.category from emails e
     where e.order_id is not null and (e.thread_id in (select new_tid from _mv) or e.thread_id in (select old_tid from _mv))
  ), keep as (
    select distinct g.thread_id, g.order_id from grp g
     where exists (select 1 from job_events ev join emails x on x.id::text = ev.data->>'emailId'
                    where ev.job_id = g.order_id and x.thread_id = g.thread_id and x.order_id = g.order_id)
  ), drop_ as (
    select g.id, g.order_id, g.category from grp g where not exists (select 1 from keep k where k.thread_id = g.thread_id and k.order_id = g.order_id)
  ), upd as (
    update emails e set order_id = null, job_link_source = null, job_link_confidence = null, job_link_actor = null,
           job_linked_at = null, job_linked_by = null,
           category = case when e.category = 'k_zakazce' then 'ostatni' else e.category end
      from drop_ d where e.id = d.id
    returning e.id, d.order_id
  ), dismissed as (
    update job_mail_changes c set status = 'dismissed', undone_at = now()
      from upd u where c.email_id = u.id and c.job_id = u.order_id and c.status in ('suggested', 'info', 'superseded')
    returning c.id
  )
  select count(*) into v_unlinked from upd;
  raise notice 'mail_rethread_topics: přesunuto %, odpojeno %', v_moved, v_unlinked;
  return v_moved;
end $$;

select mail_rethread_topics();
