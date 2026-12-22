# 001c — Autenticação

## Objetivo
Proteger todo o app com senha única: tela /login, cookie de sessão assinado, proxy bloqueando rotas, `requireSession()` para uso em queries, Server Actions e Route Handlers, logout e validação da força dos segredos na inicialização.

## Contexto e decisões relevantes
- Spec-mãe: docs/tasks/001-esqueleto-dashboard.md, seção 3 e critérios "Segurança" da seção 13.
- docs/decisions.md: app protegido desde a primeira versão (URL pública na Vercel); autenticação em duas camadas (proxy + requireSession); senha ≥ 20 caracteres; rate limiting persistente adiado.
- Next.js ≥ 16 (instalado em 001a): a convenção oficial é `proxy.ts` (renomeado de `middleware` na v16.0.0), roda em Node.js por padrão e, com diretório src/, fica em `src/proxy.ts`. Confirme na documentação da versão instalada: https://nextjs.org/docs/app/api-reference/file-conventions/proxy
- Referências obrigatórias: https://nextjs.org/docs/app/guides/authentication e https://nextjs.org/docs/app/guides/data-security
- Roda em paralelo com 001b, que só toca src/lib/db/, src/lib/domain/, drizzle/, tests/helpers/, tests/domain/ e tests/db/.
- Usuário único; não há tabela de usuários nem de sessões (sessão sem estado, só cookie assinado).

## Guias a ler antes de começar
- docs/agents/seguranca.md
- docs/agents/convencoes.md

## Arquivos permitidos
- src/lib/auth/env.ts (criar)
- src/lib/auth/session.ts (criar)
- src/lib/auth/actions.ts (criar)
- src/app/login/page.tsx (criar)
- src/app/login/login-form.tsx (criar — Client Component do formulário)
- src/proxy.ts (criar)
- src/instrumentation.ts (criar)
- tests/auth/** (criar)

## Contrato

### src/lib/auth/env.ts (`import 'server-only'`)
```ts
export function validateAuthEnv(env: Record<string, string | undefined>): { appPassword: string; sessionSecret: string };
```
- Lança `Error` com mensagem em pt-BR que cita só o NOME da variável e o mínimo exigido (nunca o valor) se APP_PASSWORD estiver ausente ou tiver < 20 caracteres, ou SESSION_SECRET ausente ou < 32.
- Sem valores padrão.
- `getAuthEnv()` lê `process.env` e chama `validateAuthEnv`.

### src/instrumentation.ts
- `export async function register()` chama `getAuthEnv()` quando `process.env.NEXT_RUNTIME === 'nodejs'`. Segredo fraco ou ausente impede o servidor de iniciar.
- Não toca em banco.

### src/lib/auth/session.ts (`import 'server-only'`)
Formato do cookie (nome `session`): `v1.<expiraEmEpochSegundos>.<assinatura base64url>`, onde a assinatura é HMAC-SHA256 de `v1.<expiraEm>` com SESSION_SECRET, via Web Crypto (`crypto.subtle`), disponível tanto no proxy quanto em Server Actions.
```ts
export const SESSION_COOKIE = 'session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
export interface Session { expiresAt: Date }
export async function createSessionToken(now: Date, secret: string): Promise<string>;
export async function verifySessionToken(token: string | undefined, now: Date, secret: string): Promise<Session | null>; // null se ausente, malformado, assinatura inválida (comparação em tempo constante) ou expirado
export async function getSession(): Promise<Session | null>;   // lê cookies() de next/headers
export async function requireSession(): Promise<Session>;      // sem sessão válida → redirect('/login') de next/navigation
export async function setSessionCookie(): Promise<void>;
export async function clearSessionCookie(): Promise<void>;
```
Atributos do cookie: `httpOnly: true`, `sameSite: 'lax'`, `path: '/'`, `maxAge: SESSION_MAX_AGE_SECONDS`, `secure: process.env.NODE_ENV === 'production'`.

`requireSession()` é a função central que 001d, 001e, 001g, 001h e 001i chamam no início de TODA query protegida, Server Action e Route Handler. Em Route Handler, o redirect para /login devolve resposta de redirecionamento sem dados; isso é o comportamento esperado.

### src/lib/auth/actions.ts (`'use server'`)
```ts
export async function login(prevState: { erro: string | null }, formData: FormData): Promise<{ erro: string | null }>;
export async function logout(): Promise<void>; // limpa o cookie e redirect('/login')
```
- `login`: compara a senha com APP_PASSWORD em tempo constante (`timingSafeEqual` sobre os SHA-256 das duas strings, para igualar tamanhos). Se errada: espera ~1 s (atraso fixo, sem contador em memória) e devolve `{ erro: 'Senha incorreta.' }`. Se certa: grava o cookie e `redirect('/')`.
- Nunca registra a senha em log; erro genérico em qualquer falha.
- O botão "Sair" que chama `logout` é colocado no layout pela task 001e.

### src/app/login/
- Página com um campo de senha (`type="password"`, `autoComplete="current-password"`, label visível), botão "Entrar", mensagem de erro acessível (`role="alert"`). Usa `useActionState` com a action `login`.
- Se já houver sessão válida, `redirect('/')`.
- Visual simples, centralizado, tema neutro; componentes shadcn podem ser adicionados via CLI apenas em src/components/ui/ — NÃO nesta task: use HTML + Tailwind para não cruzar arquivos com outras tasks.

### src/proxy.ts
- Permite sem sessão: `/login` e assets estáticos (`/_next/static`, `/_next/image`, `/favicon.ico` e arquivos públicos com extensão), via `config.matcher`.
- Qualquer outra rota sem sessão válida (verificação de assinatura E expiração com `verifySessionToken`) → redirect para `/login`. Isso inclui requisições de Server Action e Route Handlers.
- Se os segredos forem inválidos, falha fechada (redireciona/nega), nunca deixa passar.
- Acrescenta `Cache-Control: private, no-store` às respostas das rotas protegidas.

### Cache
- Rotas protegidas são dinâmicas por usarem `cookies()`; o header `private, no-store` do proxy impede cache compartilhado. As tasks de telas não usam `export const dynamic = 'force-static'` nem cache de dados com dados pessoais.

## Fora de escopo
- Layout do app, navegação, botão "Sair" visual (001e).
- Rate limiting persistente, múltiplos usuários, recuperação de senha, 2FA (backlog).
- Qualquer acesso ao banco.
- Alterar package.json ou configs; usar dependências além das instaladas em 001a.

## Critérios de aceite
- [ ] Sem cookie, qualquer rota diferente de /login redireciona para /login (verificado com `pnpm build; pnpm start` e acesso manual, descrito no PR).
- [ ] Token adulterado (assinatura ou expiração alterada), malformado ou expirado → `verifySessionToken` retorna null.
- [ ] `requireSession()` sem cookie válido lança o redirect do Next para /login.
- [ ] Login com senha errada leva ≥ 900 ms e não grava cookie; com senha certa grava cookie com os atributos do contrato.
- [ ] `logout` remove o cookie e redireciona para /login.
- [ ] `validateAuthEnv` recusa APP_PASSWORD < 20 e SESSION_SECRET < 32 (e ausentes) sem incluir o valor na mensagem.
- [ ] Nenhum segredo em `NEXT_PUBLIC_*` nem em Client Component; módulos de src/lib/auth importam `server-only` (exceto actions.ts, que é `'use server'`).
- [ ] `pnpm lint; pnpm typecheck; pnpm test` passam sem segredos reais.

## Testes obrigatórios
tests/auth/ (segredos de teste gerados no próprio teste, nunca de .env):
- env: limites 19/20 e 31/32 caracteres; ausência; mensagem sem o valor.
- session: criar → verificar (válido); alterar 1 caractere da assinatura → null; alterar expiração mantendo assinatura → null; expirado (now após expiração) → null; segredo diferente → null; string vazia e formatos inválidos → null.
- requireSession: com `vi.mock('next/headers')` sem cookie → lança erro de redirect para /login; com cookie válido → devolve sessão.
- login: senha errada → `{ erro }`, sem `cookies().set`, duração ≥ 900 ms (use timers falsos ou meça); senha certa → `cookies().set` com httpOnly, sameSite lax, maxAge de 30 dias; secure true quando NODE_ENV=production.
- logout: chama delete do cookie e redirect('/login').
- proxy: função do proxy com `NextRequest` sem cookie para `/` e para `/movimentacoes/exportar` → redirect /login; com cookie válido → segue; `/login` sem cookie → segue.

## Paralelismo
Pode rodar em paralelo com: 001b / Sequencial após: 001a
