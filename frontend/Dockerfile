# Frontend obraz – pro lokalni vyvoj spousti Vite dev server (s HMR).
# Pro produkci by se misto toho použil `vite build` + nginx – to řeší až fáze K8s.
FROM node:24-alpine

WORKDIR /app

# Nejdřív jen metadata – cache vrstva pro install (aby se měnily jen pri zmone package.json)
COPY package.json package-lock.json* ./

RUN npm install

# Az pak vlastni zdrojaky (kvuli bind-mountu v Compose se toto prepisuje hostitelskou slozkou)
COPY . .

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
