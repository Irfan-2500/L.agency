# pptstore.in ko Cloudflare (free) par chalana

Website Cloudflare Workers par chalti hai: `cf/worker.js` + `wrangler.toml`.
Pages, sitemap, SEO pages, card payment, AI PPT, visitor count aur "Website Live / Off" sab chalte hain.
Images / CSS / JS seedha Cloudflare se jaate hain (free, unlimited). Server code: roz 1 lakh request free.

## 1. Account aur Worker
1. https://dash.cloudflare.com par free account banao (Sign up).
2. **Workers & Pages → Create → Import a repository → GitHub** → `Irfan-2500/L.agency` chuno.
3. Settings:
   - Project name: `pptstore`
   - Build command: *(khaali chhodo — wrangler.toml khud `node cf/build.js` chalata hai)*
   - Deploy command: `npx wrangler deploy`
   - Branch: `main`
4. **Save and Deploy**. Pehla deploy 1–2 minute leta hai. Phir `pptstore.<aapka-naam>.workers.dev` par site dikhegi.

## 2. Secrets (Vercel se copy)
Worker → **Settings → Variables and Secrets → Add** (type: Secret). Naam bilkul yahi rakho:

| Naam | Kis kaam ka |
|---|---|
| `RAZORPAY_KEY_ID` | Card / UPI payment |
| `RAZORPAY_KEY_SECRET` | Card / UPI payment |
| `PPT_LINKS` | Payment ke baad download link |
| `ANTHROPIC_API_KEY` | AI PPT maker |
| `GEMINI_API_KEY` | AI PPT maker (dusra option) |
| `PEXELS_API_KEY` | AI PPT ki photos |
| `AI_MODEL`, `AI_PER_HOUR`, `GEMINI_MODEL` | Sirf agar Vercel par set the |

Values Vercel → lakshay-frontend → Settings → Environment Variables mein milengi. Save ke baad Worker apne aap naya version leta hai.

## 3. Domain (pptstore.in)
1. Cloudflare dashboard → **Add a domain** → `pptstore.in` → **Free** plan.
2. Cloudflare 2 nameserver dega. Jahan domain kharida hai (Vercel / GoDaddy / Hostinger waghera) wahan
   domain ke **Nameservers** badal kar ye 2 daal do. 10 minute se kuch ghante lag sakte hain.
3. Domain "Active" ho jaye to: Worker → **Settings → Domains & Routes → Add → Custom domain** →
   `www.pptstore.in` aur `pptstore.in` dono jodo. `pptstore.in` apne aap `www` par chala jata hai.

## 4. Check karo
- https://www.pptstore.in khulti hai
- https://www.pptstore.in/sitemap.xml mein links aate hain
- https://www.pptstore.in/api/pay-config par `"payments":true`
- Admin panel login, ek test order track page par

Vercel par bhi code waise hi chalta rahega (Cloudflare wali files `.vercelignore` mein hain).
