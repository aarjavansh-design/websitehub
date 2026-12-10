================================================================
WEBSITE HUB — CLOUDFLARE PAGES & GITHUB DEPLOYMENT GUIDE
================================================================

INCLUDED FILES (7 TOTAL):
1. index.html              - Complete Website Hub storefront & AI chat UI
2. functions/api/gemini.js - Background backend proxy for your 2 Gemini API keys
3. icon-512.png            - High-res 512x512 Website HUB logo icon
4. icon-192.png            - 192x192 Website HUB logo icon
5. manifest.json           - Web app manifest
6. sw.js                   - Service worker for fast offline asset caching
7. README-DEPLOY.txt       - This setup guide

STEP 1: UPLOAD TO GITHUB
1. Extract all files from this ZIP archive.
2. Upload all files and the "functions" folder directly into the ROOT of your GitHub repository.

STEP 2: DEPLOY ON CLOUDFLARE PAGES & ADD YOUR 2 GEMINI API KEYS
1. Open Cloudflare Dashboard -> Workers & Pages -> Create -> Pages -> Connect to Git.
2. Select your GitHub repository:
   - Framework preset: None
   - Build command: (leave blank)
   - Build output directory: /
3. Click "Save and Deploy".
4. Open your Cloudflare Pages project -> Settings -> Variables and Secrets -> Add:
   - Variable name: GEMINI_API_KEY_1  | Value: Your Primary Gemini API Key (Encrypt/Secret)
   - Variable name: GEMINI_API_KEY_2  | Value: Your Backup Gemini API Key (Encrypt/Secret)
5. Go to Deployments -> click the 3 dots on your latest deployment -> Retry deployment.

Your AI chatbot will now use /api/gemini in the background without ever showing your API keys to visitors!
