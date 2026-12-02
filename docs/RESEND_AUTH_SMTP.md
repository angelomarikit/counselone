# Supabase Auth email (password reset) via Resend

Invoice, invite, and reminder email use **Edge Functions + Resend API**. **Supabase Auth** magic links and password reset use **SMTP** unless you configure a custom hook.

## Resend SMTP (recommended)

1. Resend Dashboard → **SMTP** → create SMTP credentials.
2. Supabase Dashboard → **Authentication** → **SMTP Settings**:
   - Host: `smtp.resend.com`
   - Port: `465` (SSL) or `587` (STARTTLS)
   - Username: `resend`
   - Password: your Resend SMTP password (not the same as API key unless Resend docs say so)
   - Sender: `CounselOne <noreply@contact.counselone.online>`
3. **Authentication** → **Email Templates** — customize reset URL to use `https://www.counselone.online`.
4. **URL configuration** → Site URL: `https://www.counselone.online`  
   Redirect URLs: `https://www.counselone.online/**`, `http://localhost:5173/**` (dev).

## Verify

- Login → Forgot password → inbox from `contact.counselone.online`.
- Mark complete in [SECURITY_LAUNCH_CHECKLIST.md](SECURITY_LAUNCH_CHECKLIST.md).