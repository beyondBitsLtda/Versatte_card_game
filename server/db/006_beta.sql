-- ============================================================
--  VERSATTE — 006: modo beta tester
--  • Modo da aplicação ('normal' ou 'beta'), trocado pelo painel do
--    administrador. Guarda os períodos em que o beta esteve ligado:
--    as cartas conseguidas só nesses períodos não contam para prêmios.
--  • Marca de beta tester em cada conta (para benefícios futuros):
--    quem cria a conta com o beta ligado já nasce beta tester, e o
--    administrador marca ou desmarca qualquer conta.
--
--  Migração ADITIVA e idempotente (pode rodar mais de uma vez).
--  Rode depois de 001 a 005. O modo começa em 'normal'.
-- ============================================================

-- ---------------- configuração da aplicação ----------------
create table if not exists versatte_config (
  chave          text primary key,
  valor          jsonb not null,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references versatte_usuarios(id) on delete set null
);
alter table versatte_config enable row level security;
insert into versatte_config (chave, valor) values ('modo', '{"modo": "normal", "periodos": []}'::jsonb)
  on conflict (chave) do nothing;

-- modo atual: { modo, periodos: [{de, ate}] (ms desde 1970; ate null = ainda ligado), desde, por, por_nome }
create or replace function versatte_config_modo()
returns jsonb language sql stable as $$
  select coalesce(
    (select c.valor || jsonb_build_object('por_nome', (select u.nome from versatte_usuarios u where u.id = c.atualizado_por))
       from versatte_config c where c.chave = 'modo'),
    '{"modo": "normal", "periodos": []}'::jsonb);
$$;

-- troca o modo; ligar o beta abre um período, voltar ao normal fecha o período aberto
create or replace function versatte_admin_modo(p_modo text, p_por uuid)
returns jsonb language plpgsql as $$
declare
  atual jsonb;
  per   jsonb;
  agora bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  if p_modo not in ('normal', 'beta') then return null; end if;
  select valor into atual from versatte_config where chave = 'modo' for update;
  atual := coalesce(atual, '{"modo": "normal", "periodos": []}'::jsonb);
  if atual->>'modo' = p_modo then return versatte_config_modo(); end if;
  per := coalesce(atual->'periodos', '[]'::jsonb);
  if p_modo = 'beta' then
    per := per || jsonb_build_array(jsonb_build_object('de', agora, 'ate', null));
  else
    select coalesce(jsonb_agg(case when x->>'ate' is null then x || jsonb_build_object('ate', agora) else x end order by i), '[]'::jsonb)
      into per from jsonb_array_elements(per) with ordinality t(x, i);
  end if;
  insert into versatte_config (chave, valor, atualizado_em, atualizado_por)
  values ('modo', jsonb_build_object('modo', p_modo, 'periodos', per, 'desde', agora), now(), p_por)
  on conflict (chave) do update set valor = excluded.valor, atualizado_em = now(), atualizado_por = p_por;
  insert into versatte_eventos (usuario_id, tipo, detalhe)
  values (p_por, 'modo', jsonb_build_object('modo', p_modo, 'antes', coalesce(atual->>'modo', 'normal')));
  return versatte_config_modo();
end $$;

-- ---------------- beta tester ----------------
alter table versatte_usuarios add column if not exists beta    boolean not null default false;
alter table versatte_usuarios add column if not exists beta_em timestamptz;
create index if not exists versatte_usuarios_beta on versatte_usuarios (beta) where beta;

-- marca ou desmarca; p_por null = automático (conta criada com o beta ligado)
create or replace function versatte_usuario_beta(p_id uuid, p_beta boolean, p_por uuid default null)
returns jsonb language plpgsql as $$
declare u versatte_usuarios;
begin
  update versatte_usuarios set beta = p_beta, beta_em = case when p_beta then now() end
   where id = p_id and beta is distinct from p_beta
  returning * into u;
  if u.id is not null then
    insert into versatte_eventos (usuario_id, tipo, detalhe)
    values (p_id, case when p_beta then 'beta_marcada' else 'beta_desmarcada' end,
            jsonb_strip_nulls(jsonb_build_object('por', p_por, 'por_nome', (select nome from versatte_usuarios where id = p_por),
                                                 'automatico', p_por is null)));
  else
    select * into u from versatte_usuarios where id = p_id;
    if u.id is null then return null; end if;
  end if;
  return jsonb_build_object('id', u.id, 'beta', u.beta, 'beta_em', u.beta_em);
end $$;

-- situação (005) + a marca de beta tester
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
  return jsonb_build_object('status', u.status, 'ate', u.suspenso_ate, 'motivo', u.status_motivo, 'admin', u.admin,
                            'email', u.email, 'nome', u.nome, 'beta', u.beta);
end $$;

-- ---------------- painel: números, listas, ficha e eventos (005 + beta) ----------------
create or replace function versatte_admin_resumo()
returns jsonb language plpgsql as $$
declare hoje timestamptz := ((date_trunc('day', (now() at time zone 'UTC') - interval '3 hours') + interval '3 hours') at time zone 'UTC');   -- 0 h em Brasília
begin
  delete from versatte_eventos where criado_em < now() - interval '190 days';
  return jsonb_build_object(
    'agora',      now(),
    'modo',       versatte_config_modo(),
    'contas',     (select count(*) from versatte_usuarios),
    'betas',      (select count(*) from versatte_usuarios where beta),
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

create or replace function versatte_admin_usuarios(p_busca text, p_filtro text, p_ordem text, p_limite int, p_offset int)
returns jsonb language sql stable as $$
  with base as (
    select u.*, p.dados, p.clube
      from versatte_usuarios u left join versatte_perfis p on p.usuario_id = u.id
     where (coalesce(p_busca, '') = '' or u.nome ilike '%' || p_busca || '%' or u.email ilike '%' || p_busca || '%' or u.id::text = p_busca)
       and (coalesce(p_filtro, '') in ('', 'todas')
            or (p_filtro = 'online' and u.visto_em > now() - interval '45 seconds')
            or (p_filtro = 'admin' and u.admin)
            or (p_filtro = 'beta' and u.beta)
            or (p_filtro = 'suspenso' and u.status = 'suspenso')
            or (p_filtro = 'banido' and u.status = 'banido'))
  )
  select jsonb_build_object(
    'total', (select count(*) from base),
    'itens', coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object(
          'id', b.id, 'nome', b.nome, 'email', b.email, 'admin', b.admin, 'beta', b.beta,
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

create or replace function versatte_admin_usuario(p_id uuid)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'usuario', jsonb_build_object(
      'id', u.id, 'nome', u.nome, 'email', u.email, 'admin', u.admin,
      'beta', u.beta, 'beta_em', u.beta_em,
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
            or (p_grupo = 'moderacao' and e.tipo in ('suspensa', 'banida', 'reativada', 'suspensao_fim', 'login_bloqueado', 'modo', 'beta_marcada', 'beta_desmarcada'))
            or (p_grupo = 'debug'     and e.tipo in ('debug')))
     order by e.id desc
     limit least(greatest(coalesce(p_limite, 50), 1), 200)
  ) s;
$$;

notify pgrst, 'reload schema';
