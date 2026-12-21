INSERT INTO portfolios (id, tipo) VALUES
  ('demo', 'demo'), ('pessoal', 'pessoal')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO institutions (id, nome, cor) VALUES
  ('rico', 'Rico', '#617C92'),
  ('tesouro_direto', 'Tesouro Direto', '#758D80'),
  ('nubank', 'Nubank', '#B39E7D'),
  ('mercado_bitcoin', 'Mercado Bitcoin', '#505866')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO connectors (id, tipo) VALUES
  ('demo', 'demo'), ('manual', 'manual'),
  ('b3_import', 'b3_import'), ('mercado_bitcoin', 'mercado_bitcoin')
ON CONFLICT DO NOTHING;
