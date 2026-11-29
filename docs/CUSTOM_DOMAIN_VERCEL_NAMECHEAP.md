# Connect your domain (Namecheap) to CounselOne on Vercel

**For:** Client / domain owner  
**Time:** ~15–30 minutes (DNS can take up to 24–48 hours to fully propagate; often works in under an hour)

You keep the domain at **Namecheap**. The website runs on **Vercel**. You only add DNS records Namecheap → Vercel.

---

## Before you start

- [ ] Namecheap login for the domain (e.g. `yourfirm.com` or `counselone.ph`)
- [ ] Vercel access (CounselOne team will add the domain in Vercel first, or give you the exact records to paste)

**Example names below** use `yourdomain.com` — replace with your real domain.

---

## Part A — CounselOne / developer (Vercel)

1. Open [Vercel Dashboard](https://vercel.com) → your **CounselOne** project.
2. **Settings** → **Domains** → **Add**.
3. Add:
   - `yourdomain.com` (root / apex)
   - `www.yourdomain.com` (recommended)
4. Vercel shows **DNS records** required. Keep that page open — the client will copy values from there.

Do **not** share Vercel passwords with the client; only share the **DNS record values** Vercel displays.

---

## Part B — Client (Namecheap)

### Step 1 — Open DNS settings

1. Go to [namecheap.com](https://www.namecheap.com) → **Sign In**.
2. **Domain List** → **Manage** next to your domain.
3. Open the **Advanced DNS** tab.

---

### Step 2 — Choose one method

#### **Method 1 (recommended): Keep Namecheap DNS — add records only**

Use the **exact** host, type, and value from Vercel’s Domains page. Typical setup:

| Type | Host | Value | TTL |
|------|------|--------|-----|
| **A** | `@` | `76.76.21.21` | Automatic |
| **CNAME** | `www` | `cname.vercel-dns.com` | Automatic |

> Vercel may show different values after you add the domain. **Always use what Vercel shows**, not only this table.

**In Namecheap:**

1. Remove old **A** / **CNAME** for `@` and `www` that point to parking or old hosting (if any).
2. **Add New Record** → set Type, Host, Value as Vercel specifies.
3. **Save** (green checkmarks).

**Root domain (`yourdomain.com`):**  
- Vercel usually uses **A record** `76.76.21.21` on Host `@`.  
- If Vercel asks for another method (e.g. `ALIAS`), follow their UI.

**www (`www.yourdomain.com`):**  
- **CNAME** Host `www` → Value `cname.vercel-dns.com` (or Vercel’s shown target).

---

#### **Method 2: Point the whole domain to Vercel nameservers (simpler DNS, less common)**

Only if CounselOne asks you to use Vercel nameservers:

1. Namecheap → domain → **Domain** tab (not Advanced DNS).
2. **Nameservers** → **Custom DNS**.
3. Enter the **two (or more) nameservers** Vercel gives you (e.g. `ns1.vercel-dns.com`, `ns2.vercel-dns.com`).
4. Save. Propagation can take longer.

After this, **do not** also edit A/CNAME in Advanced DNS unless Vercel support says so.

---

### Step 3 — Wait and verify

1. In Vercel → **Settings** → **Domains**, status should change from **Invalid Configuration** to **Valid** (may take minutes to hours).
2. Open `https://www.yourdomain.com` and `https://yourdomain.com` in a browser (use **https**).
3. Vercel provides **SSL (padlock)** automatically once DNS is valid.

**Check DNS (optional):**  
[https://dnschecker.org](https://dnschecker.org) — search `yourdomain.com` and `www.yourdomain.com` for the records you set.

---

## Part C — After DNS works (developer)

1. Vercel → **Settings** → **Environment Variables** → Production:
   - `VITE_SITE_URL` = `https://www.yourdomain.com` (or your chosen canonical URL)
2. **Redeploy** the project (Deployments → ⋮ → Redeploy).
3. **Supabase** → **Authentication** → **URL configuration**:
   - **Site URL:** `https://www.yourdomain.com`
   - **Redirect URLs:** add `https://www.yourdomain.com/**` and `https://yourdomain.com/**` if both are used.

4. When email is ready (Resend): verify the **same domain** for sending (separate from this Vercel step).

---

## Troubleshooting (client-friendly)

| Problem | What to try |
|---------|-------------|
| Vercel still says “Invalid Configuration” | Wait 1–2 hours; confirm Host is `@` not blank for root; no typo in CNAME |
| Site loads on `www` but not root (or reverse) | Add both records Vercel lists; in Vercel enable redirect www ↔ apex if offered |
| “Too many redirects” | Usually fixed by developer in Vercel domain settings — contact CounselOne |
| Old website still shows | Clear browser cache or try incognito; old DNS can linger up to 48h |

---

## One-page checklist for client

- [ ] CounselOne added domain in Vercel and sent DNS table  
- [ ] Namecheap → Advanced DNS → added A + CNAME (or changed nameservers)  
- [ ] Saved records  
- [ ] Vercel Domains page shows **Valid**  
- [ ] `https://www.yourdomain.com` opens CounselOne  
- [ ] Told CounselOne when done (for env + Supabase auth URLs)

---

*CounselOne internal reference: [INFRASTRUCTURE_OPS.md](INFRASTRUCTURE_OPS.md)*