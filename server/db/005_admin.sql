-- ============================================================
--  VERSATTE — 005: painel do administrador
--  • Situação da conta: ativa, suspensa (até uma data) ou banida,
--    com motivo, quando e qual administrador aplicou (auditoria).
--    Contas administradoras não podem ser suspensas nem banidas.
--  • Registro de eventos: cadastro, entradas, acessos e o que cada
--    conta fez (pacotes, trocas, resgates, compras, partidas, debug).
--    IP e um resumo do aparelho são guardados SÓ nos eventos de acesso
--    (registro de acesso a aplicação: Marco Civil da Internet, art. 15,
--    pede 6 meses). Eventos com mais de 190 dias são apagados.
--  • Contas suspensas ou banidas somem da lista de jogadores (convites).
--
--  Migração ADITIVA e idempotente (pode rodar mais de uma vez).
--  Rode depois de 001 a 004.
-- ============================================================

-- ---------------- situação da conta ----------------
alter table versatte_usuarios add column if not exists status        text not null default 'ativo';
alter table versatte_usuarios add column if not exists suspenso_ate  timestamptz;     -- fim da suspensão (null = sem data)
alter table versatte_usuarios add column if not exists status_motivo text;
alter table versatte_usuarios add column if not exists status_em     timestamptz;
alter table versatte_usuarios add column if not exists status_por    uuid;            -- administrador que aplicou
do $$ begin
  alter table versatte_usuarios add constraint versatte_usuarios_status_chk check (status in ('ativo', 'suspenso', 'banido'));
exception when duplicate_object then null; end $$;

-- ---------------- registro de eventos ----------------
create table if not exists versatte_eventos (
  id          bigint generated always as identity primary key,
  usuario_id  uuid references versatte_usuarios(id) on delete cascade,
  tipo        text not null,                              -- cadastro, login, acesso, pacote, troca_concluida, banida...
  detalhe     jsonb not null default '{}'::jsonb,         -- nunca CPF nem senha
  ip          text,                                       -- só em eventos de acesso
  aparelho    text,                                       -- resumo do navegador (ex.: "Celular · Android · Chrome")
  criado_em   timestamptz not null default now()
);
create index if not exists versatte_eventos_usuario on versatte_eventos (usuario_id, id desc);
create index if not exists versatte_eventos_tempo   on versatte_eventos (criado_em desc);
create index if not exists versatte_eventos_tipo    on versatte_eventos (tipo, id desc);
create index if not exists versatte_eventos_ip      on versatte_eventos (ip) where ip is not null;
alter table versatte_eventos enable row level security;

-- grava um evento; 'acesso' (app aberto com a sessão salva) entra no máximo 1 vez a cada 30 min por conta
create or replace function versatte_evento(p_usuario uuid, p_tipo text, p_detalhe jsonb default '{}'::jsonb, p_ip text default null, p_aparelho text default null)
returns void language plpgsql as $$
begin
  if p_tipo = 'acesso' and exists (
    select 1 from versatte_eventos
     where usuario_id = p_usuario and tipo in ('acesso', 'login', 'cadastro') and criado_em > now() - interval '30 minutes'
  ) then return; end if;
  insert into versatte_eventos (usuario_id, tipo, detalhe, ip, aparelho)
  values (p_usuario, left(p_tipo, 40), coalesce(p_detalhe, '{}'::jsonb), left(p_ip, 64), left(p_aparelho, 80));
end $$;

-- situação usada a cada requisição (o servidor guarda por 30 s); suspensão vencida volta a ativa
create or replace function versatte_usuario_situacao(p_id uuid)
returns jsonb language plpgsql as $$
declare u versatte_usuarios;
begin
  select * into u from versatte_usuarios where id = p_id;
  if u.id is null then return null; end if;
  if u.status = 'suspenso' and u.suspenso_ate is not null and u.suspenso_ate <= now() then
    update versatte_usuarios set status = 'ativo', suspenso_ate = null where id = p_id;
    insert into versatte_eventos (usuario_id, tipo, detalhe) values (p_id, 'suspensao_fim', jsonb_build_object('ate', u.suspenso_ate));
    u.status := 'ativo'; u.suspenso_ate := null;
  end if;
  return jsonb_build_object('status', u.status, 'ate', u.suspenso_ate, 'motivo', u.status_motivo, 'admin', u.admin, 'email', u.email, 'nome', u.nome);
end $$;

-- liga/desliga o papel de administrador (o Worker liga para os e-mails da lista VERSATTE_ADMINS)
create or replace function versatte_usuario_admin(p_id uuid, p_admin boolean)
returns void language sql as $$
  update versatte_usuarios set admin = p_admin, status = case when p_admin then 'ativo' else status end where id = p_id;
$$;

-- ---------------- ações do administrador ----------------
-- suspende (até p_ate), bane ou reativa uma conta; nunca uma conta administradora
create or replace function versatte_admin_situacao(p_id uuid, p_status text, p_ate timestamptz, p_motivo text, p_por uuid)
returns jsonb language plpgsql as $$
declare u versatte_usuarios;
begin
  if p_status not in ('ativo', 'suspenso', 'banido') then return null; end if;
  update versatte_usuarios set
      status        = p_status,
      suspenso_ate  = case when p_status = 'suspenso' then p_ate end,
      status_motivo = case when p_status = 'ativo' then null else left(p_motivo, 300) end,
      status_em     = now(),
      status_por    = p_por
    where id = p_id and not admin
  returning * into u;
  if u.id is null then return null; end if;
  insert into versatte_eventos (usuario_id, tipo, detalhe)
  values (p_id,
          case p_status when 'ativo' then 'reativada' when 'suspenso' then 'suspensa' else 'banida' end,
          jsonb_strip_nulls(jsonb_build_object('por', p_por, 'por_nome', (select nome from versatte_usuarios where id = p_por),
                                               'motivo', left(p_motivo, 300), 'ate', u.suspenso_ate)));
  return jsonb_build_object('id', u.id, 'status', u.status, 'ate', u.suspenso_ate, 'motivo', u.status_motivo);
end $$;

-- números do painel (e limpeza dos eventos antigos)
create or replace function versatte_admin_resumo()
returns jsonb language plpgsql as $$
declare hoje timestamptz := ((date_trunc('day', (now() at time zone 'UTC') - interval '3 hours') + interval '3 hours') at time zone 'UTC');   -- 0 h em Brasília
begin
  delete from versatte_eventos where criado_em < now() - interval '190 days';
  return jsonb_build_object(
    'agora',      now(),
    'contas',     (select count(*) from versatte_usuarios),
    'online',     (select count(*) from versatte_usuarios where visto_em > now() - interval '45 seconds'),
    'ativos24h',  (select count(*) from versatte_usuarios where visto_em > now() - interval '24 hours'),
    'ativos7d',   (select count(*) from versatte_usuarios where visto_em > now() - interval '7 days'),
    'novas24h',   (select count(*) from versatte_usuarios where criado_em > now() - interval '24 hours'),
    'novas7d',    (select count(*) from versatte_usuarios where criado_em > now() - interval '7 days'),
    'suspensas',  (select count(*) from versatte_usuarios where status = 'suspenso'),
    'banidas',    (select count(*) from versatte_usuarios where status = 'banido'),
    'admins',     (select count(*) from versatte_usuarios where admin),
    'logins24h',  (select count(*) from versatte_eventos where tipo = 'login' and criado_em > now() - interval '24 hours'),
    'falhas24h',  (select count(*) from versatte_eventos where tipo in ('login_falhou', 'login_bloqueado') and criado_em > now() - interval '24 hours'),
    'pacotes24h', (select count(*) from versatte_eventos where tipo = 'pacote' and criado_em > now() - interval '24 hours'),
    'vendasHoje', (select coalesce(sum(valor), 0) from versatte_pedidos where status = 'creditado' and pago_em >= hoje),
    'vendas30d',  (select coalesce(sum(valor), 0) from versatte_pedidos where status = 'creditado' and pago_em > now() - interval '30 days'),
    'dias', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'dia', to_char(d - interval '3 hours', 'YYYY-MM-DD'),
               'contas', (select count(distinct e.usuario_id) from versatte_eventos e where e.criado_em >= d and e.criado_em < d + interval '1 day'),
               'cadastros', (select count(*) from versatte_usuarios u where u.criado_em >= d and u.criado_em < d + interval '1 day')
             ) order by d), '[]'::jsonb)
        from generate_series(hoje - interval '13 days', hoje, interval '1 day') d)
  );
end $$;

-- lista de contas com busca (nome, e-mail ou id), filtro e ordem
create or replace function versatte_admin_usuarios(p_busca text, p_filtro text, p_ordem text, p_limite int, p_offset int)
returns jsonb language sql stable as $$
  with base as (
    select u.*, p.dados, p.clube
      from versatte_usuarios u left join versatte_perfis p on p.usuario_id = u.id
     where (coalesce(p_busca, '') = '' or u.nome ilike '%' || p_busca || '%' or u.email ilike '%' || p_busca || '%' or u.id::text = p_busca)
       and (coalesce(p_filtro, '') in ('', 'todas')
            or (p_filtro = 'online' and u.visto_em > now() - interval '45 seconds')
            or (p_filtro = 'admin' and u.admin)
            or (p_filtro = 'suspenso' and u.status = 'suspenso')
            or (p_filtro = 'banido' and u.status = 'banido'))
  )
  select jsonb_build_object(
    'total', (select count(*) from base),
    'itens', coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object(
          'id', b.id, 'nome', b.nome, 'email', b.email, 'admin', b.admin,
          'status', b.status, 'ate', b.suspenso_ate, 'motivo', b.status_motivo,
          'criado_em', b.criado_em, 'ultimo_login', b.ultimo_login, 'visto_em', b.visto_em,
          'online', coalesce(b.visto_em > now() - interval '45 seconds', false),
          'cartas', (select count(*) from jsonb_object_keys(coalesce(b.dados->'owned', '{}'::jsonb))),
          'moedas', coalesce((b.dados->>'coins')::int, 0),
          'clube', b.clube->'club'->>'name'
        ) x
          from base b
         order by case when p_ordem = 'novas' then b.criado_em end desc nulls last,
                  case when p_ordem = 'nome' then lower(b.nome) end asc,
                  b.visto_em desc nulls last
         limit least(greatest(coalesce(p_limite, 50), 1), 100) offset greatest(coalesce(p_offset, 0), 0)
      ) s), '[]'::jsonb)
  );
$$;

-- ficha completa de uma conta: dados, situação, perfil, compras, IPs, contas no mesmo IP e eventos
create or replace function versatte_admin_usuario(p_id uuid)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'usuario', jsonb_build_object(
      'id', u.id, 'nome', u.nome, 'email', u.email, 'admin', u.admin,
      'status', u.status, 'ate', u.suspenso_ate, 'motivo', u.status_motivo, 'status_em', u.status_em,
      'status_por', (select nome from versatte_usuarios a where a.id = u.status_por),
      'criado_em', u.criado_em, 'ultimo_login', u.ultimo_login, 'visto_em', u.visto_em,
      'online', coalesce(u.visto_em > now() - interval '45 seconds', false),
      'maior', u.maior_idade_em is not null, 'aceite_termos', u.aceite_termos),
    'perfil', jsonb_build_object(
      'moedas', coalesce((p.dados->>'coins')::int, 0),
      'premium', coalesce((p.dados->>'premiumPacks')::int, 0),
      'basico', coalesce((p.dados->'inv'->>'basico')::int, 0),
      'lendario', coalesce((p.dados->'inv'->>'lendario')::int, 0),
      'cartas', (select count(*) from jsonb_object_keys(coalesce(p.dados->'owned', '{}'::jsonb))),
      'abertos', coalesce((p.dados->'stats'->>'opened')::int, 0),
      'resgates', (select count(*) from jsonb_object_keys(coalesce(p.dados->'claimed', '{}'::jsonb))),
      'trofeusOnline', coalesce((p.dados->>'onlineTrophies')::int, 0),
      'clube', p.clube->'club'->>'name'),
    'pedidos', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'status', o.status, 'descricao', o.descricao, 'valor', o.valor,
                                          'metodo', o.metodo, 'criado_em', o.criado_em, 'pago_em', o.pago_em) order by o.criado_em desc)
        from (select * from versatte_pedidos where usuario_id = u.id order by criado_em desc limit 20) o), '[]'::jsonb),
    'ips', coalesce((
      select jsonb_agg(jsonb_build_object('ip', i.ip, 'vezes', i.n, 'ultimo', i.ultimo) order by i.ultimo desc)
        from (select ip, count(*) n, max(criado_em) ultimo from versatte_eventos
               where usuario_id = u.id and ip is not null and criado_em > now() - interval '30 days'
               group by ip order by max(criado_em) desc limit 10) i), '[]'::jsonb),
    'mesmoIp', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'nome', o.nome, 'status', o.status) order by o.nome)
        from versatte_usuarios o
       where o.id <> u.id and o.id in (
         select e2.usuario_id from versatte_eventos e2
          where e2.ip is not null and e2.ip <> 'local' and e2.criado_em > now() - interval '30 days'
            and e2.ip in (select e1.ip from versatte_eventos e1
                           where e1.usuario_id = u.id and e1.ip is not null and e1.criado_em > now() - interval '30 days'))
       ), '[]'::jsonb),
    'eventos', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'tipo', e.tipo, 'detalhe', e.detalhe, 'ip', e.ip, 'aparelho', e.aparelho, 'em', e.criado_em) order by e.id desc)
        from (select * from versatte_eventos where usuario_id = u.id order by id desc limit 100) e), '[]'::jsonb)
  )
  from versatte_usuarios u left join versatte_perfis p on p.usuario_id = u.id
  where u.id = p_id;
$$;

-- linha do tempo de eventos (todas as contas ou uma), com filtro por grupo e paginação por id
create or replace function versatte_admin_eventos(p_usuario uuid, p_grupo text, p_antes bigint, p_limite int)
returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]'::jsonb) from (
    select jsonb_build_object('id', e.id, 'tipo', e.tipo, 'detalhe', e.detalhe, 'ip', e.ip, 'aparelho', e.aparelho, 'em', e.criado_em,
                              'usuario', e.usuario_id, 'nome', u.nome, 'email', u.email, 'status', u.status) x
      from versatte_eventos e left join versatte_usuarios u on u.id = e.usuario_id
     where (p_usuario is null or e.usuario_id = p_usuario)
       and (p_antes is null or e.id < p_antes)
       and (coalesce(p_grupo, '') in ('', 'todos')
            or (p_grupo = 'acessos'   and e.tipo in ('cadastro', 'login', 'acesso', 'login_falhou', 'login_bloqueado'))
            or (p_grupo = 'pacotes'   and e.tipo in ('pacote', 'loja_troca', 'compra_simulada', 'recompensa'))
            or (p_grupo = 'compras'   and e.tipo in ('pagamento_criado', 'pagamento_creditado', 'estorno'))
            or (p_grupo = 'social'    and e.tipo in ('convite', 'convite_resposta', 'troca_concluida', 'desistencia', 'torneio_criado'))
            or (p_grupo = 'premios'   and e.tipo in ('premio'))
            or (p_grupo = 'moderacao' and e.tipo in ('suspensa', 'banida', 'reativada', 'suspensao_fim', 'login_bloqueado'))
            or (p_grupo = 'debug'     and e.tipo in ('debug')))
     order by e.id desc
     limit least(greatest(coalesce(p_limite, 50), 1), 200)
  ) s;
$$;

-- lista de jogadores (convites e torneios): contas suspensas ou banidas não aparecem
create or replace function versatte_jogadores(p_id uuid, p_busca text)
returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(x order by x->>'online' desc, x->>'visto' desc nulls last), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', u.id, 'nome', u.nome,
      'online', coalesce(u.visto_em > now() - interval '45 seconds', false),
      'visto', u.visto_em,
      'clube', p.clube->'club'->>'name',
      'escudo', p.clube->'club'->>'crest',
      'temClube', (p.clube->'club') is not null and jsonb_typeof(p.clube->'club') = 'object',
      'cartas', (select count(*) from jsonb_object_keys(coalesce(p.dados->'owned', '{}'::jsonb))),
      'trofeus', coalesce((select sum(value::int) from jsonb_each_text(coalesce(p.clube->'trophies', '{}'::jsonb))), 0)
    ) as x
    from versatte_usuarios u left join versatte_perfis p on p.usuario_id = u.id
    where u.id <> p_id and u.status = 'ativo'
      and (p_busca is null or p_busca = '' or u.nome ilike '%' || p_busca || '%')
    order by u.visto_em desc nulls last
    limit 50
  ) t;
$$;

notify pgrst, 'reload schema';
