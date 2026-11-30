# Entrega de agenda: e-mail, outbox e Web Push

## Comportamento implementado

- Publicação e cancelamento enfileiram entregas na mesma transação que grava a escala.
- O processador imediato é aguardado depois do commit; falhas permanecem na fila.
- O endpoint `/api/jobs/outbox` processa lotes autenticados e permite retentativas.
- Falhas de envio persistem categorias estáveis em `mesce_outbox.result_code` e emitem o evento estruturado `outbox_delivery_failed` com canal, método, tentativa e estado. SMTP usa códigos como `SMTP_AUTH_FAILED`, `SMTP_TIMEOUT_GREETING`, `SMTP_DNS_FAILED`, `SMTP_RECIPIENT_REJECTED` e `SMTP_SERVER_REJECTED_PERMANENT`; o texto/response bruto do provedor não é guardado nem registrado.
- Convites são individuais, com um evento por e-mail, UID estável e sequência crescente. O conteúdo evita identificar assistidos. RSVP não representa confirmação de presença no MESCE.
- Push só é inscrito após clique explícito e permissão do navegador; abre o destino interno permitido pelo payload.
- Preferências de e-mail e inscrições push ficam associadas ao ministro e à sessão autenticada. E-mail começa desativado.
- Os canais começam desligados e suas preferências são independentes. Habilitar e-mail e push simultaneamente pode produzir avisos redundantes; escolher um canal evita duplicidade.
- Assinaturas push inválidas podem ser revogadas; erros são repetidos com espera crescente, até cinco tentativas.

A assinatura iCalendar pessoal está descrita em `docs/AGENDA-PESSOAL.md`. A integração foi implementada, mas compatibilidade e ritmo de atualização ainda precisam ser homologados em iOS e Android.

Ao desativar e-mail, convites pendentes são descartados. Uma opção separada permite solicitar CANCEL para compromissos futuros cujo convite já foi aceito pelo SMTP; sem essa escolha, convites já enviados permanecem no calendário. CANCEL do opt-out mantém a validação do titular, do destino confirmado e do ministro ativo. Convites REQUEST revalidam a preferência imediatamente antes do envio.

## Configuração

Aplicar as migrações até `005_delivery_outbox.sql`. Manter inicialmente as seguintes variáveis desativadas:

```env
MESCE_DELIVERY_OUTBOX_ENABLED=false
MESCE_EMAIL_SEND_ENABLED=false
MESCE_PUSH_ENABLED=false
```

Para homologar e-mail, habilitar o outbox e o canal apenas em ambiente controlado, e configurar `MESCE_SMTP_HOST`, `MESCE_SMTP_PORT`, `MESCE_SMTP_USER`, `MESCE_SMTP_PASSWORD` e `MESCE_SMTP_FROM`. O remetente deve ser autorizado pelo provedor SMTP. Usar conta sandbox ou destinatários de teste; não configurar DNS nem habilitar produção como parte desta entrega.

Para Web Push, criar chaves VAPID fora do repositório e configurar `MESCE_VAPID_PUBLIC_KEY`, `MESCE_VAPID_PRIVATE_KEY` e `MESCE_VAPID_SUBJECT`. A chave pública será entregue à interface; a chave privada permanece exclusivamente no servidor.

Configurar `CRON_SECRET` na Vercel. O cron chama `/api/jobs/outbox` diariamente como rede de segurança para tarefas que não foram concluídas na tentativa imediata. Em planos com execução diária, isso não fornece retentativa frequente; a frequência depende do plano. Sem segredo configurado, a rota responde 401.

## Limites de homologação

- SMTP aceitar a mensagem não prova entrega na caixa postal nem que o convite foi adicionado ao calendário.
- Push aceito pelo serviço não prova exibição, leitura ou abertura.
- O envio usa o e-mail verificado vinculado à conta; não há cadastro/validação de endereço alternativo nesta etapa.
- A instalação da PWA e as notificações precisam de validação em dispositivos reais, incluindo Safari/iOS e Android. No iOS/iPadOS, a PWA deve estar instalada na Tela de Início.
- Preview e produção devem continuar com as flags desligadas até revisar logs e homologar os fluxos com destinatários sintéticos.
- A homologação real de inclusão, atualização, cancelamento e remoção em clientes iOS/Android continua pendente. Testes unitários não provam o comportamento dos aplicativos nem a entrega SMTP.
- Não registrar endereço de e-mail, conteúdo iCalendar, endpoints push, chaves, dados de assistidos nem motivos privados em logs.
