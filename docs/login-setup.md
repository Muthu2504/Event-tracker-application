# Turning on real logins

Until this is done, Pinned runs in practice mode and any login works.

1. **Supabase:** create a project. Put its URL, publishable key and secret key in `.env.local` (names are in `.env.example`). Run the files in `supabase/migrations` in order.
2. **Google:** in Google Cloud, set up Google Auth Platform (name, logo, who may log in), then make an OAuth client of type *Web application*.
   - Scopes: `openid`, `userinfo.email`, `userinfo.profile`. Nothing more.
   - Authorised redirect URI: copy it from Supabase, Authentication, Providers, Google. It is Supabase's address, not Pinned's.
   - Paste the client ID and secret into that same Supabase page.
3. **Return addresses:** in Supabase, Authentication, URL Configuration: set the Site URL to Pinned's address, and add `<address>/auth/callback` and `http://localhost:3210/auth/callback` to Redirect URLs.
4. **Email codes:** Supabase's own mail service sends about 2 an hour, to your team only. Connect an SMTP service (Resend works) in Authentication, Emails. New free projects can only change the email text after that.
   - Put `{{ .Token }}` in **both** the *Magic link or OTP* and *Confirm sign up* templates, in place of the link. Keep the code at 6 digits.
5. **Who can log in:** `ALLOWED_EMAIL` takes one address, several with commas, or `*` for anyone. If it isn't `*`, others are refused.

Then try for real: a new Google account, cancelling Google, a code by email, a wrong code, and logging out.
