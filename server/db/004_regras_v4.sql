-- ============================================================
--  VERSATTE — 004: regras da versão 4 do estudo de viabilidade
--  • Troca só de cartas repetidas: quem oferece fica sempre com pelo
--    menos 1 cópia. A regra vale também na conclusão da troca (dentro
--    da transação), não só quando a oferta é montada.
--  • Prêmio físico: 1 por CPF em cada coleção (e 1 Kit Lendário por CPF).
--    Guardamos SÓ um HMAC do CPF, calculado no Worker com um segredo do
--    servidor: o número do CPF nunca chega ao banco.
--
--  Migração ADITIVA e idempotente (pode rodar mais de uma vez).
--  Rode depois de 001, 002 e 003.
-- ============================================================

-- move n cópias de uma carta do perfil "de" para o perfil "para" (dentro da transação da troca)
-- regra v4: só repetidas; quem oferece não pode ficar sem a carta
create or replace function versatte_mover_carta(p_de uuid, p_para uuid, p_uid text, p_n int)
returns boolean language plpgsql as $$
declare tem int; agora bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  select coalesce((dados->'owned'->p_uid->>'n')::int, 0) into tem from versatte_perfis where usuario_id = p_de;
  if tem - p_n < 1 then return false; end if;
  update versatte_perfis set
    dados = jsonb_set(dados, array['owned', p_uid, 'n'], to_jsonb(tem - p_n)),
    versao = versao + 1, atualizado_em = now()
  where usuario_id = p_de;
  update versatte_perfis set
    dados = jsonb_set(
      case when dados ? 'owned' then dados else jsonb_set(dados, '{owned}', '{}'::jsonb) end,
      array['owned', p_uid],
      jsonb_build_object(
        'n', coalesce((dados->'owned'->p_uid->>'n')::int, 0) + p_n,
        'first', coalesce(dados->'owned'->p_uid->'first', to_jsonb(agora)),
        'last', to_jsonb(agora),
        'trade', true)),
    versao = versao + 1, atualizado_em = now()
  where usuario_id = p_para;
  return true;
end $$;

-- CPF (só o HMAC) já usado em prêmio físico, por coleção ('kit' = Kit Lendário)
create table if not exists versatte_premios_cpf (
  cpf_hash    text not null,                                                  -- HMAC-SHA256 do CPF (base64url)
  colecao     text not null,                                                  -- id da coleção ou 'kit'
  usuario_id  uuid not null references versatte_usuarios(id) on delete cascade,
  premio      text not null,                                                  -- id do prêmio (ex.: cl-100)
  criado_em   timestamptz not null default now(),
  primary key (cpf_hash, colecao)
);
create index if not exists versatte_premios_cpf_usuario on versatte_premios_cpf (usuario_id);
alter table versatte_premios_cpf enable row level security;

-- reserva o CPF para o prêmio físico da coleção; true se a reserva é desta conta
-- (repetir com a mesma conta e o mesmo prêmio é aceito, para o resgate poder ser refeito)
create or replace function versatte_premio_cpf(p_hash text, p_colecao text, p_usuario uuid, p_premio text)
returns boolean language plpgsql as $$
begin
  insert into versatte_premios_cpf (cpf_hash, colecao, usuario_id, premio)
  values (p_hash, p_colecao, p_usuario, p_premio)
  on conflict (cpf_hash, colecao) do nothing;
  return exists (select 1 from versatte_premios_cpf
                  where cpf_hash = p_hash and colecao = p_colecao and usuario_id = p_usuario and premio = p_premio);
end $$;

notify pgrst, 'reload schema';
