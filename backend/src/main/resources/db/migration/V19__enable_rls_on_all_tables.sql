-- Enable Row Level Security (RLS) on all existing tables in the public schema
-- This prevents unauthorized direct access via the Supabase REST/PostgREST public APIs
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN (
        SELECT tablename 
        FROM pg_tables 
        WHERE schemaname = 'public'
          AND tablename NOT IN ('flyway_schema_history', 'spatial_ref_sys')
    ) LOOP
        EXECUTE 'ALTER TABLE public.' || quote_ident(r.tablename) || ' ENABLE ROW LEVEL SECURITY;';
    END LOOP;
END $$;
