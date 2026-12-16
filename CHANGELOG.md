# Histórico de alterações

## 2026-12-15 (Brasília) — Reuniões e atas

- Agenda, presença, atas versionadas, PDF, push e calendário pessoal.
- Indicadores separados de presença em relatórios.
- Validação de CI e homologação pendentes; nenhuma migração de produção executada.


## 2026-12-15 22:32 (Brasília) — feat

- `src/lib/activity-report.ts`, `src/app/relatorios/` e `src/app/minhas-atividades/`: relatórios consolidados e individuais, filtros, histórico e variação mensal.
- `src/lib/pdf.ts` e `src/app/api/reports/activity/pdf/route.ts`: exportação institucional A4, autorização por sessão e papel, auditoria e resposta sem cache; nomes e contatos dos assistidos omitidos.
- `tests/reports.test.ts`: cobertura de agregação, isolamento de designações, visitas históricas e estrutura PDF.
- `README.md`, `docs/RELATORIOS.md` e `docs/openapi.yaml`: documentação da funcionalidade e contrato HTTP.
- Revisão estática de segurança: autorização revalidada na transação; escopo pessoal deriva da sessão; parâmetros limitados; ausência de interpolação SQL na rota. Riscos residuais: testes HTTP de autorização, limitação de frequência de exportação, revisão de cache PWA e dependências pendentes.
- Validação: build anterior informado como aprovado pelo responsável; CI dos commits atuais pendente. `cs scan` e skill `$security-audit` indisponíveis no ambiente; revisão manual parcial não equivale a auditoria automatizada. Homologação visual e integração pendentes.

## 2026-11-30 19:33 (Brasília) — fix

- `src/app/minhas-escalas/avisos/page.tsx` e `src/app/delivery-actions.ts`: opção explícita de cancelar compromissos futuros já enviados ao desativar e-mail; por padrão, convites existentes permanecem no calendário.
- `src/lib/agenda-delivery.ts`: valida titular/destino confirmado e revalida elegibilidade antes do envio; exceção após opt-out limitada a CANCEL explicitamente solicitado.
- `tests/agenda-delivery.test.ts`: testes de UUID alheio, destino não confirmado, opt-out e preferência alterada após enfileiramento.
- Validação: testes focados (5/5), `npx tsc --noEmit`, Prettier e `git diff --check` aprovados. `cs scan` não iniciou porque recusou os diretórios de saída no Windows (erro 5); revisão manual do fluxo feita. Build e homologação SMTP/clientes de agenda não executados.

## 2026-11-30 19:01 (Brasília) — fix

- `src/lib/agenda-delivery.ts`: erros do Nodemailer agora são classificados em códigos SMTP estáveis e persistidos em `mesce_outbox.result_code`. O evento de log `outbox_delivery_failed` registra somente canal, método, tentativa, estado e categoria; mensagens e respostas brutas do servidor não são expostas.
- `tests/agenda-delivery.test.ts` cobre autenticação, timeout, rejeição de destinatário, TLS, rejeição temporária e fallback seguro. `docs/ENTREGA-AGENDA.md` documenta os códigos.
- Validação: typecheck, testes focados e formatação pendentes.

## 2026-11-30 — test/docs

- `tests/personal-calendar.test.ts` e `tests/calendar-invite.test.ts`: cobertura de isolamento/minimização do feed, status publicado, folding UTF-8, RSVP sem aceite e visita como evento de dia inteiro. O caso de remarcação entre competências encontrou sequência não monotônica; `src/lib/personal-calendar.ts` agora compara a revisão mais alta entre competências.
- `docs/AGENDA-PESSOAL.md`, `docs/ENTREGA-AGENDA.md` e `docs/PLANO-TESTES.md`: documentação alinhada à implementação de ICS, e-mail e push, com canais independentes e homologação iOS/Android ainda pendente.
- `src/lib/personal-calendar.ts`: comparação de sequência entre competências corrigida após a regressão de remarcação.
- Verificação: typecheck e testes focados passaram (6/6); build não executado.

## 2026-11-30 11:39 (Brasília) — fix

- `src/lib/domain.ts`: o gerador prefere evitar dias consecutivos e duas missas no mesmo dia; avisos de revisão identificam ambas as condições. Preferência e avisos seguem sem pontuação ou bloqueio absoluto. A tela de escalas já apresenta avisos não bloqueantes. `tests/domain.test.ts` cobre distribuição, aviso e aprovação com a condição inevitável. Validações pendentes.

## 2026-11-27 17:40 (Brasília) — fix

- `src/components/calendar.tsx`: visão dos impedimentos em lista como a agenda do mês, com dia/horário à esquerda, evento/local, quantidade e nomes dos impedidos e atalho por evento. Sem alterar a visão das demais agendas. Testes de renderização da lista, estado vazio e navegação aprovados; validação visual continua pendente.
- `src/components/main-navigation.tsx` e `src/app/[section]/page.tsx`: atalho Impedimentos → Registrar ausência para ministros e coordenação, com botão antes do calendário. O destino existente `?new=1#cadastro` expande o formulário e permite acesso direto sem percorrer registros.
- `src/app/globals.css`: cabeçalho móvel com logo e botão Menu na primeira linha; navegação e saída em linhas de largura total. Links e expansores móveis com altura mínima de 48 px e textos sem corte horizontal.
- Validação: tipos, build, teste de navegação e formatação do CSS aprovados. Execução direta da suíte: 154/155 testes passaram; falha preexistente no convite de calendário (espera horário, implementação gera data). `npm test` bloqueado pelo arquivo ausente `scripts/windows-user-info.cjs`.
- Validação visual pendente: Chromium local sem executável; download do navegador bloqueado por HTTP 403. Node disponível 24.22.3, enquanto package.json exige 26.x. Ferramentas de auditoria não disponíveis; revisão manual do diff restrito a CSS, sem alterações de autenticação, dados ou dependências. PR de revisão solicitado explicitamente pelo usuário com as limitações acima; sem publicação em produção.

## 2026-11-27 21:01 (Brasília) — chore

- `.github/workflows/ci.yml`: atualiza `actions/checkout` e `actions/setup-node` de v4 para v5, cujo runtime é Node.js 24. Preserva Node 24 do projeto, cache npm, permissões somente leitura e credenciais não persistidas.
- Validação: manifests oficiais das duas actions confirmam `runs.using: node24`; YAML e formatação verificados. Execução remota pendente. Revisão manual sem novos segredos, permissões ou comandos; ferramentas de auditoria especializadas indisponíveis. A falha de formatação no job indicado é anterior e independente desta atualização.

## 2026-11-14 21:05 (Brasília) — chore

- Formatação global com `prettier --write .`, incluindo código, testes, documentação e configurações. `npm run format:check`, `npm run typecheck`, `npm test` (147 casos) e `npm run build` passaram após a formatação. A mudança amplia o diff para arquivos anteriores à revisão móvel.

## 2026-11-14 20:02 (Brasília) — fix

- Interface móvel: saída da conta visível, cartões em uma coluna nas telas estreitas, indicação de rolagem e regiões de tabela acessíveis por teclado, e seleção de datas com alvos de pelo menos 48 px. Arquivos principais: `src/app/layout.tsx`, `src/app/globals.css`, páginas com tabelas e `src/components/multi-date-picker.tsx`.
- Validação: 147 testes, checagem de tipos e build aprovados; checagem visual de CSS em Chromium nas larguras 320, 390, 768 e 1280 px. A verificação de formatação aponta desvios também em arquivos não modificados. A varredura `cs scan` não foi concluída: o diretório padrão falhou por proteção de credenciais e a execução em diretório isolado ficou sem resultado até ser interrompida.

## 2026-11-30 13:23 (Brasília) — fix

- src/app/actions.ts e src/lib/agenda-delivery.ts: invalida envios pendentes ao desativar ministro e revalida status ativo do cadastro antes de email/push; sequências de convites preservam o estado entre competências.
- src/lib/personal-calendar.ts e ests/agenda-delivery.test.ts: sequência ICS monotônica ao remarcar ocorrência entre meses, com regressão automatizada.
- src/app/delivery-actions.ts e src/components/push-notification-settings.tsx: revogação individual por endpoint HMAC, preservando inscrições dos outros dispositivos; estado da interface vem da inscrição local.
- public/sw.js: clique na notificação navega para o destino válido do payload. .github/workflows/ci.yml e README.md: Node.js 26 e descrição correta do service worker.
- Verificação: Prettier nos arquivos alterados, pnpm exec tsc --noEmit, teste focado da agenda e git diff --check aprovados. Auditoria de segurança automatizada, build e suíte completa não executados.
