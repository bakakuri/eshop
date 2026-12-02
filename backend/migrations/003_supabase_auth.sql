-- V40.2: Supabase owns password hashing, verification, JWTs and session lifecycle.
-- Requires Supabase auth.users, auth.uid(), anon and authenticated.
CREATE TABLE public.eshop_profiles (
 id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 display_name text NOT NULL DEFAULT '' CHECK(char_length(display_name)<=100),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.eshop_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.eshop_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.eshop_profiles TO authenticated;
GRANT UPDATE(display_name) ON public.eshop_profiles TO authenticated;
CREATE POLICY eshop_profile_read_self ON public.eshop_profiles FOR SELECT TO authenticated USING ((SELECT auth.uid())=id);
CREATE POLICY eshop_profile_update_self ON public.eshop_profiles FOR UPDATE TO authenticated USING ((SELECT auth.uid())=id) WITH CHECK ((SELECT auth.uid())=id);
-- Internal trigger only: no direct invocation by API roles; no user-supplied privileges.
CREATE FUNCTION shop.create_eshop_profile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.eshop_profiles(id) VALUES(NEW.id) ON CONFLICT(id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION shop.create_eshop_profile() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER eshop_create_profile AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION shop.create_eshop_profile();
INSERT INTO public.eshop_profiles(id) SELECT id FROM auth.users ON CONFLICT(id) DO NOTHING;
REVOKE ALL ON SCHEMA shop FROM anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA shop FROM anon, authenticated;
