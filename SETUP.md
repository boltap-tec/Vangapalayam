# Vangapalayam Temple App — Setup

## 1. Create the Supabase project (free tier is enough)
1. Go to https://supabase.com → New project (region: **South Asia (Mumbai)**).
2. **SQL Editor → New query** → paste all of `supabase/schema.sql` → **Run**.
3. **Authentication → Sign In / Providers → Email**: turn **off** "Confirm email".
   (Logins are phone numbers; the app maps them to internal emails, no SMS needed.)
4. **Project Settings → API**: copy the Project URL, `anon` key and `service_role` key.

## 2. Configure the app
Copy `.env.example` to `.env.local` and fill in the three keys, plus
`SUPER_ADMIN_PHONES` (your number(s), comma separated).

## 3. Restore the Excel data
Download the Google Drive photo folder (right-click → Download), unzip it to
`D:\Vangapalayam\photos`, then:

```powershell
cd D:\Vangapalayam\web
npm run import -- "C:\Users\USER\Downloads\Entry (1).xlsx"
```

It creates kulams, members, receipts, donations, uploads photos and creates a
login for every member phone with password **1234**. It is safe to run again.

## 4. Run locally
```powershell
npm run dev
```
Open http://localhost:3000 and log in with a super-admin phone + 1234.
Then open **Users** to give collectors/viewers their roles.

## 5. Put it on Vercel
1. Push this `web` folder to a GitHub repository.
2. vercel.com → Add New Project → import the repo.
3. Add the same environment variables (all four, **except** SUPER_ADMIN_PHONES/PHOTOS_DIR which are only for the import).
4. Deploy. Every `git push` updates the site — and later the APK — automatically.

## Higher admin
The Super admin phone is set in `SUPER_ADMIN_PHONES` in `.env.local` (not committed).
The import gives that number the Super role; it logs in with 1234 the first time,
**must change the password immediately**, and can then assign every other person's
role from the **Users** screen.

If you ever need to make someone Super directly, run this in Supabase SQL Editor:

```sql
update profiles set role = 'super' where phone = '<10-digit phone>';
```

## Roles
| Role | Can do |
|---|---|
| Super (தலைமை நிர்வாகி) | Everything: edit/delete receipts, change tax, add members, manage users, view change log |
| Admin (முழு வசூலாளர்) | Collect for the whole village, add/edit members (not tax) |
| Collector (குல வசூலாளர்) | Collect & view only assigned kulams |
| Viewer (பார்வையாளர்) | View everything, no changes |
| Member (உறுப்பினர்) | See own tax & receipts, change own photo & password |

Every change to receipts, members and roles is recorded in the change log (Users → மாற்ற பதிவு).
