-- Aislamiento multi-tenant con Row Level Security.
-- La API ejecuta cada request dentro de una transacción con:
--   SELECT set_config('app.tenant_id', '<uuid>', true);
-- La API debe conectarse con un rol SIN BYPASSRLS (no superusuario).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['shippers','drivers','routes','orders','order_events','rates','statements','cafs','dte_documents','integrations','notifications','products','stock_movements','order_items','channel_listings']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
      USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
      WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)$p$, t);
  END LOOP;
END $$;

-- Rol de la aplicación (sin BYPASSRLS). Crear con:
--   CREATE ROLE um_app LOGIN PASSWORD '...';
GRANT USAGE ON SCHEMA public TO um_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO um_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO um_app;
