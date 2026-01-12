# 2FLY Internal Wholesale System (Clean Rebuild)

## 1) Supabase (NEW project)
1. Create a NEW Supabase project
2. Go to **SQL Editor** → paste and run: `SUPABASE_SQL_SETUP.sql`
3. Go to **Auth → Users** and create your users (email + password)
4. Go to **Table Editor → public.profiles** and set roles:
   - owner (or admin)
   - staff

## 2) Netlify
1. Upload all files in this folder to Netlify (drag & drop)
2. Open `config.js` and paste:
   - Project URL
   - Anon key
3. Re-deploy

## Notes
- The New Order page auto-saves your inputs in the browser (draft) so you won’t lose it when you alt-tab / refresh.
- If you change SQL, you can run: `notify pgrst, 'reload schema';` to refresh Supabase API schema cache.
