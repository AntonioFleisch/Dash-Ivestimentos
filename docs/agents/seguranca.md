# Segurança
- Segredos só em variáveis de ambiente (.env.local local; Vercel por ambiente). .env.example só com nomes.
- Nunca em NEXT_PUBLIC_* nem em código de cliente; módulos que leem segredos importam `server-only`. Variáveis validadas na inicialização (APP_PASSWORD ≥ 20, SESSION_SECRET ≥ 32 caracteres).
- Autenticação em duas camadas: middleware/proxy + requireSession() em toda query protegida, Server Action e Route Handler.
- O proxy decide pelo caminho, e /login é público. Server Actions aceitam POST em qualquer rota, inclusive /login: o proxy não as protege, só o requireSession() dentro de cada action. Toda Server Action e todo Route Handler têm teste chamando-os sem sessão.
- Sessão sem estado (cookie assinado, 30 dias): o logout só apaga o cookie do navegador, e uma cópia do cookie vale até expirar. Para revogar todas as sessões, trocar SESSION_SECRET no ambiente (na Vercel, por ambiente) e refazer o deploy.
- Páginas com dados pessoais nunca em cache público.
- Logs e erros nunca exibem valores, saldos, CPF, tokens, strings de conexão ou conteúdo de extratos.
- Extratos enviados são lidos em memória e descartados; só hash e metadados são guardados. Nunca usar nome de arquivo em caminhos.
- Nunca commitar extratos reais; fixtures em tests/fixtures/ e dados demo são fictícios.
