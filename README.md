# Dashboard de Investimentos

Aplicação pessoal de consulta. A etapa 001a exibe apenas “Em construção”.
Para ver essa página, siga os passos 1, 2 e 6. A instalação, os testes e o
build funcionam sem banco ou segredos.

## 1. Preparar o PowerShell

Instale a versão atualizada do Node.js 22 (22.13 ou posterior). Na raiz
do repositório, ative o Corepack. Ele seleciona o pnpm fixado em `package.json`.

```powershell
node --version
corepack enable
pnpm --version
```

Se o Windows negar acesso à pasta de instalação do Node, execute apenas
`corepack enable` em um PowerShell como administrador.

## 2. Instalar as dependências

```powershell
pnpm install
```

## 3. Preparar o Neon

Crie um projeto no Neon. Reserve a branch `main` para produção e crie a
branch `dev` para desenvolvimento local e previews. Em **Connect**, selecione
a branch, o banco e o usuário. Copie a URL com **Connection pooling** ligado
e depois desligado. Repita para a outra branch e guarde as URLs como segredos.

| Uso | Branch | Conexão |
| --- | --- | --- |
| Aplicação local e Preview | `dev` | Com pooler |
| Aplicação em Production | `main` | Com pooler |
| Migrations manuais | Branch de destino | Direta, sem pooler |

O [driver Neon do Drizzle](https://orm.drizzle.team/docs/connect-neon) permite
transações via WebSocket. O [Neon recomenda uma conexão direta para migrations](https://neon.com/docs/connect/connection-pooling).
O app e o Drizzle Kit leem a mesma variável `DATABASE_URL`.

## 4. Configurar o ambiente local

Se ainda não tiver um arquivo local, crie-o e gere um segredo de sessão.

```powershell
Copy-Item .env.example .env.local
$bytes = New-Object byte[] 48
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
[Convert]::ToBase64String($bytes)
```

Em `.env.local`, preencha `DATABASE_URL` com a URL **com pooler da dev**,
`APP_PASSWORD` com uma senha exclusiva de pelo menos 20 caracteres e
`SESSION_SECRET` com a saída do comando (mínimo de 32 caracteres).
Deixe `MB_API_KEY` e `MB_API_SECRET` vazias. O app funciona sem elas.
Defina `DATABASE_ENV=development` somente nesse arquivo e apenas com a branch
`dev`. Nunca versione o arquivo nem compartilhe a saída do gerador.

## 5. Aplicar migrations e carregar a demonstração

As migrations chegam na 001b e o script de seed na 001d. Execute cada
comando apenas quando o respectivo arquivo estiver disponível. Ambos são
manuais e ficam fora do build e da inicialização.

Em uma sessão nova do PowerShell, confira a branch e cole a URL **direta
da dev** quando solicitado. A variável do processo tem precedência sobre
`.env.local` e será removida ao final.

```powershell
$url = Read-Host "URL direta da dev" -AsSecureString
try {
    $env:DATABASE_URL = [System.Net.NetworkCredential]::new("", $url).Password
    pnpm db:migrate
    if ($LASTEXITCODE -ne 0) { throw "Falha na migration" }
} finally {
    Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
    $url.Dispose()
}
```

De volta à URL local da `dev`, execute o seed para recriar a carteira demo.

```powershell
pnpm db:seed
```

Por padrão, o seed exige `DATABASE_ENV=development`. A opção
`--allow-production` ignora essa proteção e fica reservada a uma execução
deliberada em produção.

## 6. Iniciar a aplicação

```powershell
pnpm dev
```

Abra [localhost:3000](http://localhost:3000).

## 7. Configurar a Vercel

Importe o repositório na Vercel. Em **Settings → Environment Variables**,
configure a URL com pooler da `main` em **Production** e a da `dev` em
**Preview**. Use uma senha e um segredo de sessão novos e distintos para
cada ambiente, incluindo o local. Mantenha os nomes `DATABASE_URL`,
`APP_PASSWORD` e `SESSION_SECRET`. Nunca use o prefixo `NEXT_PUBLIC_`
para essas variáveis. Não defina `DATABASE_ENV` na Vercel.

## 8. Migrar produção antes do merge

Antes de integrar uma alteração que dependa de migrations, confira o destino
no Neon. Em uma nova sessão, use a URL **direta da main** somente durante
a migration. Nunca execute `drizzle-kit push` em produção.

```powershell
$url = Read-Host "URL direta da main" -AsSecureString
try {
    $env:DATABASE_URL = [System.Net.NetworkCredential]::new("", $url).Password
    pnpm db:migrate
    if ($LASTEXITCODE -ne 0) { throw "Falha na migration. Não faça o merge." }
} finally {
    Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
    $url.Dispose()
}
```

## 9. Verificar o projeto

```powershell
pnpm lint; pnpm typecheck; pnpm test
pnpm build
```

Confira o resultado de cada comando. O PowerShell continua após uma falha
quando os comandos estão separados por `;`.
