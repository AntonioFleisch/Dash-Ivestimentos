# Banco
- Mudança de schema = migration nova gerada com drizzle-kit. Nunca editar migration já commitada; nunca `drizzle-kit push` contra produção.
- Neon: branch main = produção; branch dev = desenvolvimento local e previews da Vercel.
- Migrations e seed sempre manuais (pnpm db:migrate, pnpm db:seed); nunca no build ou na inicialização. Seed recusa produção sem --allow-production.
- Testes nunca acessam rede nem banco remoto: integração roda em PGlite (Postgres em memória).
- Operações que tocam várias tabelas rodam em transação.
