# English SRS 📚

App PWA para aprender inglés con repetición espaciada (SM-2).

## Estructura
```
api/
  extract.js      → proxy serverless para Gemini (evita bloqueos CORS)
public/
  index.html
  style.css
  app.js
  manifest.json
  sw.js
  icons/
vercel.json
```

## Deploy en Vercel
1. Sube este repo completo a GitHub (carpetas api/ y public/ y vercel.json)
2. vercel.com → Add New Project → importa el repo
3. **Root Directory**: dejar VACÍO (no escribir nada)
4. Deploy

## API Key de Gemini (gratis)
1. aistudio.google.com → Get API key → Create API key
2. En la app toca ⚙ → pega la clave → Guardar
