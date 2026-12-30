# pptstore.in ko Hostinger (Node.js) par chalana

Website ab ek chhote Node.js server (`server.js`) se bhi chal sakti hai. Vercel wali saari cheezein isme hain:
pages, images, sitemap, SEO pages (/ppt, /topic, /board, /study-material), card payment (/api/pay-*), AI PPT,
visitor count, aur admin ka "Website Live / Off" switch. Koi extra package nahi chahiye.

## 1. Hostinger par Node.js app banao
hPanel → **Websites → Add website → Node.js app** (ya "Web app") → **Import from GitHub**
- Repository: `Irfan-2500/L.agency`, branch: `main`
- Framework: **Other / Express** (jo option ho)
- Node version: **20 ya usse naya**
- Entry file: `server.js`
- Build / install command: `npm install`
- Start command: `npm start`

## 2. Environment variables daalo (Vercel se copy karo)
Vercel → lakshay-frontend → Settings → Environment Variables se value copy karke Hostinger ke
app settings → **Environment variables** mein same naam se daalo:

| Naam | Kis kaam ka |
|---|---|
| `RAZORPAY_KEY_ID` | Card / UPI payment (Razorpay) |
| `RAZORPAY_KEY_SECRET` | Card / UPI payment (Razorpay) |
| `PPT_LINKS` | Payment ke baad download link |
| `ANTHROPIC_API_KEY` | AI PPT maker |
| `GEMINI_API_KEY` | AI PPT maker (dusra option) |
| `PEXELS_API_KEY` | AI PPT ki photos |
| `AI_MODEL`, `AI_PER_HOUR`, `GEMINI_MODEL` | Sirf agar Vercel par set the |

Jo Vercel par nahi hai, use chhod do. Variables daalne ke baad app ko **Restart / Redeploy** karo.

## 3. Domain jodo
App settings → **Domains** → `www.pptstore.in` aur `pptstore.in` dono jodo.
Hostinger jo DNS record (A / CNAME) ya nameserver batata hai, wahi domain wali company ki DNS settings mein lagao.
`pptstore.in` kholne par server apne aap `https://www.pptstore.in` par bhej deta hai.

## 4. Check karo
- https://www.pptstore.in khulti hai
- https://www.pptstore.in/sitemap.xml mein links aate hain
- https://www.pptstore.in/api/pay-config par `"payments":true` dikhta hai
- Admin panel login hota hai

Ek fark: Vercel visitor ka shehar / state batata tha. Hostinger par ye nahi milta, isliye admin ke Visits
mein shehar khaali aa sakta hai (domain Cloudflare ke peeche ho to desh dikhega).
