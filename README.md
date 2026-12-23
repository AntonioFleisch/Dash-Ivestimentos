# Dashboard de Investimentos

Este dashboard pessoal serve apenas para consultar seus investimentos.
O app não envia ordens, não movimenta dinheiro e não guarda senhas de
instituições.

O menu reúne **Visão geral**, **Carteira**, **Instituições**, **Movimentações**,
**Conexões** e **Lançamentos**. Ainda não há importação de extratos da B3,
sincronização com o Mercado Bitcoin, preços reais nem cálculo de rentabilidade.

Para abrir o app, siga os passos **1 a 6**, na ordem. A instalação, o lint,
a verificação de tipos, os testes e o build funcionam sem banco e sem segredos.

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
Se `APP_PASSWORD` ou `SESSION_SECRET` faltar ou tiver menos caracteres que o
mínimo, o app indica a variável no terminal e encerra durante a inicialização.

Deixe `MB_API_KEY` e `MB_API_SECRET` vazias. O app funciona sem elas.
Defina `DATABASE_ENV=development` somente nesse arquivo e apenas com a branch
`dev`. Nunca versione o arquivo nem compartilhe a saída do gerador.

## 5. Aplicar migrations e carregar a demonstração

As migrations criam as tabelas e o seed carrega a carteira Demo. Execute
ambos manualmente. O build e a inicialização do app não os executam.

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

De volta à URL local da `dev`, execute o seed para recriar a carteira Demo.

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

Abra [localhost:3000](http://localhost:3000). Na tela de login, digite a
senha definida em `APP_PASSWORD` e clique em **Entrar**.

Use o seletor para alternar entre **Demo** e **Pessoal**. Os dados das duas
carteiras nunca se misturam. No primeiro acesso, o app abre a **Pessoal**
se ela já tiver algum registro. Caso contrário, abre a **Demo**.

Só a carteira **Pessoal** aceita lançamentos manuais. Em
**Conexões**, a opção **Excluir dados demo** apaga apenas os dados da
**Demo**. Para recriar essa carteira, execute `pnpm db:seed`.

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
