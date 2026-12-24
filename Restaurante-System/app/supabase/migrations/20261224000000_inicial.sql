-- Pedidos do restaurante. Rules: ../../../regras-do-pedido.md
--
-- Only the Worker talks to this database, with the secret key (service_role).
-- RLS is on with no policies, so the public keys can read and change nothing.
-- Money is in centavos. Messages raised here are shown to the user as they are.

create function public.hoje() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create table public.config (
  id boolean primary key default true check (id),
  mesas integer not null check (mesas between 1 and 200)
);
insert into public.config (mesas) values (7);

create table public.cardapios (
  dia date primary key,
  carnes text[] not null check (cardinality(carnes) > 0),
  acompanhamentos text[] not null check (cardinality(acompanhamentos) > 0)
);

-- `chave` marks the fixed prices, which cannot be removed. The others are "Bebidas etc".
create table public.produtos (
  id bigint generated always as identity primary key,
  chave text unique,
  nome text not null check (nome <> ''),
  preco integer check (preco >= 0),
  ativo boolean not null default true
);
insert into public.produtos (chave, nome, preco) values
  ('prato_pequeno', 'Prato pequeno', 1800),
  ('prato_normal', 'Prato normal', 2800),
  ('marmita_p', 'Marmita P', null),
  ('marmita_g', 'Marmita G', null),
  ('ovo', 'Ovo', null),
  ('salada', 'Salada', null),
  ('carne_extra', 'Carne a mais', null);

-- A bill: what one cliente or mesa ordered.
create table public.contas (
  id bigint generated always as identity primary key,
  dia date not null default public.hoje(),
  area text not null check (area in ('balcao', 'externo')),
  cliente text check (cliente <> ''),
  mesa integer check (mesa > 0),
  localizacao text check (localizacao <> ''),
  pago_em timestamptz,
  criado_em timestamptz not null default now(),
  check (num_nonnulls(cliente, mesa) = 1),
  check (area = 'balcao' or (cliente is not null and localizacao is not null)),
  check (area = 'externo' or localizacao is null)
);
create index contas_dia_idx on public.contas (dia);
-- A mesa has one open bill at a time; paying it frees the mesa for a new one.
create unique index contas_mesa_aberta_idx on public.contas (dia, mesa)
  where mesa is not null and pago_em is null;

-- One "Enviar para cozinha". Waiting to print while impresso_em is null.
create table public.tickets (
  id bigint generated always as identity primary key,
  conta_id bigint not null references public.contas (id),
  localizacao text,
  criado_em timestamptz not null default now(),
  solicitado_em timestamptz not null default now(),
  impresso_em timestamptz
);
create index tickets_conta_id_idx on public.tickets (conta_id);
create index tickets_esperando_idx on public.tickets (solicitado_em) where impresso_em is null;

create table public.itens (
  id uuid primary key, -- made by the browser, so that a repeated request adds nothing
  conta_id bigint not null references public.contas (id),
  ticket_id bigint references public.tickets (id),
  tipo text not null, -- what is counted in the Relatório, such as "Prato pequeno"
  quantidade integer not null check (quantidade between 1 and 999),
  titulo text not null,
  linhas text[] not null,
  extras jsonb not null, -- [{nome, quantidade, valor}], per unit, for the Caderneta
  valor_unitario integer not null check (valor_unitario >= 0),
  total integer not null generated always as (quantidade * valor_unitario) stored,
  localizacao text check (localizacao <> ''), -- when it differs from the conta's
  cozinha boolean not null, -- goes on a ticket
  criado_em timestamptz not null default now(),
  cancelado_em timestamptz
);
create index itens_conta_id_idx on public.itens (conta_id);
create index itens_ticket_id_idx on public.itens (ticket_id);

alter table public.config enable row level security;
alter table public.cardapios enable row level security;
alter table public.produtos enable row level security;
alter table public.contas enable row level security;
alter table public.tickets enable row level security;
alter table public.itens enable row level security;

-- Reading ---------------------------------------------------------------------

create function public.preparo() returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'hoje', public.hoje(),
    'mesas', (select mesas from public.config),
    'cardapio', (select jsonb_build_object('carnes', carnes, 'acompanhamentos', acompanhamentos)
      from public.cardapios where dia = public.hoje()),
    'cardapio_anterior', (select jsonb_build_object('carnes', carnes, 'acompanhamentos', acompanhamentos)
      from public.cardapios where dia < public.hoje() order by dia desc limit 1),
    'produtos', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'chave', chave, 'nome', nome, 'preco', preco) order by id)
      from public.produtos where ativo), '[]')
  )
$$;

create function public.contas_do_dia(p_dia date) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'dia', c.dia, 'area', c.area, 'cliente', c.cliente, 'mesa', c.mesa,
    'localizacao', c.localizacao, 'pago', c.pago_em is not null, 'criado_em', c.criado_em,
    'itens', coalesce((select jsonb_agg(jsonb_build_object(
        'id', i.id, 'ticket_id', i.ticket_id, 'tipo', i.tipo, 'quantidade', i.quantidade,
        'titulo', i.titulo, 'linhas', i.linhas, 'extras', i.extras, 'total', i.total,
        'localizacao', i.localizacao, 'cozinha', i.cozinha,
        'cancelado', i.cancelado_em is not null) order by i.criado_em, i.id)
      from public.itens i where i.conta_id = c.id), '[]'),
    'tickets', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'localizacao', t.localizacao, 'criado_em', t.criado_em,
        'impresso', t.impresso_em is not null) order by t.id)
      from public.tickets t where t.conta_id = c.id), '[]')
  ) order by c.id), '[]')
  from public.contas c where c.dia = p_dia
$$;

create function public.area_da_conta(p_conta_id bigint) returns text
language sql stable set search_path = ''
as $$ select area from public.contas where id = p_conta_id $$;

-- What the printer system receives: ../../../../_shared/pedido.md
create function public.tickets_para_imprimir() returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'solicitado_em', t.solicitado_em, 'criado_em', t.criado_em,
    'origem', c.area, 'cliente', c.cliente, 'mesa', c.mesa, 'localizacao', t.localizacao,
    'total', case when c.area = 'externo' then i.total end,
    'pago', case when c.area = 'externo' then c.pago_em is not null end,
    'itens', i.itens) order by t.solicitado_em, t.id), '[]')
  from public.tickets t
  join public.contas c on c.id = t.conta_id
  cross join lateral (
    select sum(total) as total,
      jsonb_agg(jsonb_build_object('titulo', titulo, 'linhas', linhas) order by criado_em, id) as itens
    from public.itens where ticket_id = t.id and cancelado_em is null
  ) i
  where t.impresso_em is null
    and i.itens is not null -- everything on it was cancelled
    -- left over from an earlier day: waits for someone to press the print button
    and (t.solicitado_em at time zone 'America/Sao_Paulo')::date = public.hoje()
$$;

-- Changing --------------------------------------------------------------------

create function public.salvar_cardapio(p_carnes text[], p_acompanhamentos text[]) returns void
language sql set search_path = ''
as $$
  insert into public.cardapios (dia, carnes, acompanhamentos)
  values (public.hoje(), p_carnes, p_acompanhamentos)
  on conflict (dia) do update
    set carnes = excluded.carnes, acompanhamentos = excluded.acompanhamentos
$$;

create function public.salvar_mesas(p_mesas integer) returns void
language sql set search_path = ''
as $$ update public.config set mesas = p_mesas where id $$;

create function public.salvar_preco(p_id bigint, p_preco integer) returns void
language sql set search_path = ''
as $$ update public.produtos set preco = p_preco where id = p_id $$;

create function public.criar_produto(p_nome text, p_preco integer) returns void
language sql set search_path = ''
as $$ insert into public.produtos (nome, preco) values (p_nome, p_preco) $$;

create function public.remover_produto(p_id bigint) returns void
language sql set search_path = ''
as $$ update public.produtos set ativo = false where id = p_id and chave is null $$;

-- For a mesa, returns the bill already open there, if any.
create function public.abrir_conta(p_area text, p_cliente text, p_mesa integer, p_localizacao text)
returns bigint
language plpgsql set search_path = ''
as $$
declare
  v_id bigint;
begin
  if p_mesa > (select mesas from public.config) then
    raise exception 'Essa mesa não existe.';
  end if;
  insert into public.contas (area, cliente, mesa, localizacao)
  values (p_area, p_cliente, p_mesa, p_localizacao)
  on conflict (dia, mesa) where mesa is not null and pago_em is null do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.contas
    where dia = public.hoje() and mesa = p_mesa and pago_em is null;
  end if;
  return v_id;
end
$$;

-- Locks the bill, so that paying, sending and adding never cross each other.
create function public.travar_conta(p_conta_id bigint) returns public.contas
language plpgsql set search_path = ''
as $$
declare
  v_conta public.contas;
begin
  select * into v_conta from public.contas where id = p_conta_id for update;
  if not found then
    raise exception 'Pedido não encontrado.';
  end if;
  return v_conta;
end
$$;

create function public.adicionar_item(p_conta_id bigint, p_item jsonb) returns void
language plpgsql set search_path = ''
as $$
declare
  v_conta public.contas := public.travar_conta(p_conta_id);
begin
  if exists (select 1 from public.itens where id = (p_item->>'id')::uuid) then
    return; -- the same request again
  end if;
  if v_conta.dia <> public.hoje() then
    raise exception 'Este pedido é de outro dia. Comece um novo.';
  end if;
  if v_conta.pago_em is not null then
    raise exception 'Esta conta já foi paga. Comece um novo pedido.';
  end if;
  insert into public.itens
    (id, conta_id, tipo, quantidade, titulo, linhas, extras, valor_unitario, localizacao, cozinha)
  values (
    (p_item->>'id')::uuid, p_conta_id, p_item->>'tipo', (p_item->>'quantidade')::integer,
    p_item->>'titulo', array(select jsonb_array_elements_text(p_item->'linhas')),
    p_item->'extras', (p_item->>'valor_unitario')::integer, p_item->>'localizacao',
    (p_item->>'cozinha')::boolean
  );
end
$$;

create function public.cancelar_item(p_item_id uuid) returns void
language plpgsql set search_path = ''
as $$
declare
  v_conta public.contas;
begin
  select (public.travar_conta(conta_id)).* into v_conta from public.itens where id = p_item_id;
  if v_conta.pago_em is not null then
    raise exception 'Esta conta já foi paga. Desmarque o pagamento antes de cancelar.';
  end if;
  -- Never reached the kitchen: just take it off the list.
  delete from public.itens where id = p_item_id and ticket_id is null;
  update public.itens set cancelado_em = now() where id = p_item_id and cancelado_em is null;
end
$$;

-- One ticket per delivery place. Returns how many tickets were made.
create function public.enviar_para_cozinha(p_conta_id bigint) returns integer
language plpgsql set search_path = ''
as $$
declare
  v_conta public.contas := public.travar_conta(p_conta_id);
  v_local text;
  v_ticket_id bigint;
  v_tickets integer := 0;
begin
  for v_local in
    select coalesce(localizacao, v_conta.localizacao) from public.itens
    where conta_id = p_conta_id and ticket_id is null and cozinha
    group by 1 order by min(criado_em)
  loop
    insert into public.tickets (conta_id, localizacao) values (p_conta_id, v_local)
    returning id into v_ticket_id;
    update public.itens set ticket_id = v_ticket_id
    where conta_id = p_conta_id and ticket_id is null and cozinha
      and coalesce(localizacao, v_conta.localizacao) is not distinct from v_local;
    v_tickets := v_tickets + 1;
  end loop;
  if v_tickets = 0 then
    raise exception 'Não há nada novo para enviar.';
  end if;
  return v_tickets;
end
$$;

create function public.marcar_pago(p_conta_id bigint, p_pago boolean) returns void
language plpgsql set search_path = ''
as $$
begin
  perform public.travar_conta(p_conta_id);
  update public.contas set pago_em = case when p_pago then coalesce(pago_em, now()) end
  where id = p_conta_id;
exception when unique_violation then
  raise exception 'Esta mesa já tem outro pedido aberto.';
end
$$;

-- Only a bill where nothing was ever ordered.
create function public.remover_conta(p_conta_id bigint) returns void
language plpgsql set search_path = ''
as $$
begin
  perform public.travar_conta(p_conta_id);
  if exists (select 1 from public.itens where conta_id = p_conta_id) then
    raise exception 'Este pedido já tem itens.';
  end if;
  delete from public.contas where id = p_conta_id;
end
$$;

create function public.imprimir_de_novo(p_ticket_id bigint) returns void
language sql set search_path = ''
as $$ update public.tickets set solicitado_em = now(), impresso_em = null where id = p_ticket_id $$;

-- p_solicitado_em: a print asked for while this one was printing still counts.
create function public.marcar_impresso(p_ticket_id bigint, p_solicitado_em timestamptz) returns void
language sql set search_path = ''
as $$
  update public.tickets set impresso_em = now()
  where id = p_ticket_id and solicitado_em = p_solicitado_em
$$;

-- Supabase lets the public roles run new functions and touch new tables by default.
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
