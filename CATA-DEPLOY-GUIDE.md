# 🚀 CATA v2 — GUÍA DE DEPLOY EN GCP CLOUD RUN

## Estado actual

✅ Groq API Key: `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`
✅ Firestore: `cata-memory` en `nam5`
✅ GCP Project: activo con créditos
✅ Código: listo para deployar

---

## FASE 1: PREPARAR CREDENCIALES DE FIREBASE (10 min)

### Paso 1.1: Descargar credenciales de Firebase

1. Ve a https://console.cloud.google.com/iam-admin/serviceaccounts
2. Selecciona tu proyecto GCP
3. Busca cuenta de servicio llamada `cloud-run-deployer` (si no existe, créala)
4. Click en la cuenta → **Keys** → **Add Key** → **Create new key**
5. Selecciona **JSON** → **Create**
6. Se descarga automáticamente: `YOUR-PROJECT-KEY.json`
7. **NO commits esto a GitHub** — lo pasaremos como secret

### Paso 1.2: Preparar archivo `.env.local`

Crea un archivo llamado `.env.local` (NO lo subes a GitHub):

```
GROQ_API_KEY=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
GOOGLE_APPLICATION_CREDENTIALS=/app/firebase-credentials.json
FIRESTORE_PROJECT_ID=tu-project-id
FIRESTORE_DATABASE_ID=cata-memory
PORT=8080
NODE_ENV=production
```

---

## FASE 2: PREPARAR GITHUB (5 min)

### Paso 2.1: Crear repositorio

```bash
mkdir cata-app && cd cata-app
git init
git add .
git commit -m "Initial CATA v2 commit"
git branch -M main
git remote add origin https://github.com/lilicaicedozabala/cata-app.git
git push -u origin main
```

### Paso 2.2: Crear archivo `.gitignore`

```
node_modules/
.env
.env.local
firebase-credentials.json
*.json
.DS_Store
session
.wwebjs_auth
```

---

## FASE 3: DEPLOYAR EN GCP CLOUD RUN (15 min)

### Opción A: Desde Google Cloud Console (más fácil)

1. Ve a https://console.cloud.google.com/run
2. Click **"Create Service"**
3. Configura:
   - **Name:** `cata-assistant`
   - **Region:** `us-central1` (o cercana)
   - **Source:** `Cloud Build from GitHub`
   - **Repository:** selecciona `lilicaicedozabala/cata-app`
   - **Branch:** `main`
4. En **Build Configuration**:
   - Buildpack type: `Node.js`
5. En **Runtime settings**:
   - **Memory:** 2 GB
   - **CPU:** 1
   - **Timeout:** 3600 (máximo para WhatsApp)
   - **Concurrency:** 100
6. En **Environment variables**, agrega:
   ```
   GROQ_API_KEY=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
   ```
7. En **Secrets**, agrega Firebase credentials:
   - Click **"Reference a secret"**
   - Sube el JSON de Firebase como secret
   - Variable: `GOOGLE_APPLICATION_CREDENTIALS`
8. Click **Deploy**

### Opción B: Desde CLI (si prefieres línea de comandos)

```bash
# Login en GCP
gcloud auth login

# Set project
gcloud config set project YOUR-PROJECT-ID

# Deploy
gcloud run deploy cata-assistant \
  --source . \
  --region us-central1 \
  --memory 2Gi \
  --timeout 3600 \
  --set-env-vars GROQ_API_KEY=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 \
  --update-secrets GOOGLE_APPLICATION_CREDENTIALS=firebase-creds:latest \
  --allow-unauthenticated
```

---

## FASE 4: VERIFICAR DEPLOYMENT (5 min)

1. Ve a https://console.cloud.google.com/run
2. Busca `cata-assistant`
3. Verifica el status: ✅ Green
4. Click en el servicio → copia la URL (ej: `https://cata-assistant-xyz.run.app`)
5. Abre en navegador: `https://cata-assistant-xyz.run.app/health`
6. Deberías ver: `{"status":"CATA is running","timestamp":"..."}`

---

## FASE 5: VINCULAR WHATSAPP (⏰ 15-30 min, requiere verificación)

### Paso 5.1: Acceder al dashboard de CATA

1. CATA está corriendo en Cloud Run, pero necesita inicializar WhatsApp
2. La primera vez, genera un QR que debes escanear con tu teléfono

**⚠️ Problema:** WhatsApp Web QR necesita interacción manual. Cloud Run es headless.

**Solución:** Ejecutar CATA localmente primera vez para vincular WhatsApp, luego deployar a Cloud Run.

### Paso 5.2: Vinculación local (primera sola vez)

```bash
# En tu laptop, descarga el repo
git clone https://github.com/lilicaicedozabala/cata-app.git
cd cata-app

# Instala dependencias
npm install

# Crea .env.local con tus keys
echo "GROQ_API_KEY=gsk_..." > .env.local

# Corre localmente
npm run dev
```

3. Verás un QR en terminal
4. Abre WhatsApp → Dispositivos vinculados → Vincular dispositivo → Escanea QR
5. CATA se vincula a tu número
6. Se crea una carpeta `.wwebjs_auth` con sesión
7. **Sube esa carpeta a GitHub** (gitignore → permite .wwebjs_auth/)

### Paso 5.3: Redeploy en Cloud Run

Una vez vinculado, redeploy:

```bash
git push origin main  # Cloud Run redeploy automático
```

CATA reanuda la sesión de WhatsApp desde Cloud Run.

---

## FASE 6: VERIFICAR FUNCIONAMIENTO (5 min)

1. Escribe un mensaje a tu número en WhatsApp
2. CATA debe responder en <5 segundos
3. El mensaje se guarda en Firestore
4. El contexto se construye desde conversaciones anteriores

---

## TROUBLESHOOTING

### "Groq API error: 401"
- Verificar que `GROQ_API_KEY` esté correcto
- Copiar desde https://console.groq.com/keys

### "Firebase authentication failed"
- Verificar que el JSON de Firebase está cargado en Cloud Run
- Verificar permiso `Firestore Database User` en la service account

### "WhatsApp not authenticated"
- Es normal si no completaste Paso 5.2
- Necesitas escanear QR una sola vez localmente

### "Timeout en respuestas"
- Aumentar timeout en Cloud Run a 3600 segundos (paso 3)
- Groq puede tardar si está saturado (usar modelo más rápido)

---

## COSTOS ESTIMADOS

| Concepto | Costo |
|----------|-------|
| Cloud Run (2GB RAM, 1 vCPU) | ~$5-20/mes (dentro de tier free primero) |
| Firestore (reads/writes) | ~$1-5/mes para volumen bajo |
| Groq API | Gratis hasta 6K requests/día |
| **Total** | **~$0-25/mes** (tienes $1.1M COP créditos) |

---

## PRÓXIMOS PASOS

1. ✅ Crear repositorio GitHub
2. ✅ Descargar Firebase credentials
3. ✅ Deployar en Cloud Run
4. ✅ Vincular WhatsApp (local primero)
5. ✅ Testear en producción
6. ⏳ Optimizar system prompt con más contexto
7. ⏳ Agregar más modelos de Groq (mixtral, llama)
8. ⏳ Integración con DailyBoard (leer sprints, tareas)

---

## SOPORTE

Si algo falla:
1. Revisa logs en Cloud Run → Logs
2. Verifica que todas las variables de entorno están seteadas
3. Testea localmente con `npm run dev`
4. Contacta a Lili si necesitas debugging profundo

---

**¡CATA v2 está lista para volar! 🚀**

Últimas actualizaciones:
- 6 de abril de 2026
- Groq API: Libre de costo Claude
- Firestore: Base de datos privada en GCP
- Cloud Run: Hosting 24/7 sin servidor

