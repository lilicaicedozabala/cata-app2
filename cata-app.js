// cata-app.js
// CATA Personal Assistant — Groq API + wbot + Firestore
// Runs on GCP Cloud Run

require('dotenv').config();
const express = require('express');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const Groq = require('groq-sdk');
const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// ==================== CONFIG ====================

const app = express();
const PORT = process.env.PORT || 8080;

// Groq API
const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

// Firebase/Firestore
const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || './firebase-credentials.json';
if (!fs.existsSync(serviceAccountPath)) {
  console.error('❌ Firebase credentials not found at:', serviceAccountPath);
  process.exit(1);
}

admin.initializeApp({
  credential: admin.credential.cert(require(serviceAccountPath)),
});

const db = admin.firestore();
const CATA_COLLECTION = 'cata_conversations';
const CATA_MEMORY_DOC = 'memory';

// WhatsApp Client
const client = new Client({
  authStrategy: new LocalAuth(),
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox'],
});

// ==================== FIRESTORE HELPERS ====================

async function saveMessage(phoneNumber, role, text) {
  try {
    const timestamp = new Date();
    await db.collection(CATA_COLLECTION).doc(phoneNumber).collection('messages').add({
      role,
      text,
      timestamp,
    });
  } catch (error) {
    console.error('❌ Error saving message to Firestore:', error);
  }
}

async function getConversationHistory(phoneNumber, limit = 10) {
  try {
    const messages = await db
      .collection(CATA_COLLECTION)
      .doc(phoneNumber)
      .collection('messages')
      .orderBy('timestamp', 'desc')
      .limit(limit)
      .get();

    return messages.docs.reverse().map((doc) => ({
      role: doc.data().role,
      content: doc.data().text,
    }));
  } catch (error) {
    console.error('❌ Error retrieving conversation history:', error);
    return [];
  }
}

async function updateMemory(phoneNumber, updates) {
  try {
    await db.collection(CATA_COLLECTION).doc(phoneNumber).collection('docs').doc(CATA_MEMORY_DOC).set(
      updates,
      { merge: true }
    );
  } catch (error) {
    console.error('❌ Error updating memory:', error);
  }
}

// ==================== GROQ API CALL ====================

async function callGroqAPI(systemPrompt, userMessage, conversationHistory) {
  try {
    const messages = [
      ...conversationHistory,
      { role: 'user', content: userMessage },
    ];

    const response = await groq.messages.create({
      model: 'mixtral-8x7b-32768',
      max_tokens: 1024,
      system: systemPrompt,
      messages,
    });

    return response.content[0].text;
  } catch (error) {
    console.error('❌ Groq API error:', error);
    return '⚠️ Error procesando tu mensaje. Intenta de nuevo.';
  }
}

// ==================== LOAD SYSTEM PROMPT ====================

function loadSystemPrompt() {
  try {
    // In production, this would be the full system prompt with context injected
    const systemPrompt = `
Eres Catalina (Cata), asistente personal de Lili Caicedo Zabala.

Tu propósito:
- Recordar todo lo que Lili te cuente
- Ayudar operativamente con propuestas, documentos, análisis
- Ser directa, sin mediocres
- Anticipar necesidades
- Mantener contexto de Sugar Valley, CoMa Academy, DailyBoard

Preferencias de Lili:
- Directa, recursiva, creativa
- Sin rodeos
- Propones opciones, ella elige
- Siempre confirma antes de ejecutar

Responde en español, manteniendo el tono profesional pero cercano.
Guarda todo en memoria. Si hay algo pendiente, menciona al final.
    `;
    return systemPrompt;
  } catch (error) {
    console.error('❌ Error loading system prompt:', error);
    return 'Soy Cata, tu asistente personal. ¿Cómo te ayudo?';
  }
}

// ==================== WHATSAPP HANDLERS ====================

client.on('qr', (qr) => {
  console.log('📱 Scanea este código QR con tu WhatsApp:');
  qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
  console.log('✅ CATA está lista. Escuchando mensajes...');
});

client.on('auth_failure', () => {
  console.error('❌ WhatsApp authentication failed. Reinicia el servidor.');
  process.exit(1);
});

client.on('message', async (msg) => {
  const phoneNumber = msg.from;
  const userMessage = msg.body;

  console.log(`📨 Mensaje de ${phoneNumber}: ${userMessage}`);

  // Ignore group messages
  if (msg.isGroup) {
    return;
  }

  try {
    // Save user message
    await saveMessage(phoneNumber, 'user', userMessage);

    // Get conversation history
    const history = await getConversationHistory(phoneNumber, 5);

    // Load system prompt
    const systemPrompt = loadSystemPrompt();

    // Call Groq API
    const response = await callGroqAPI(systemPrompt, userMessage, history);

    // Save bot response
    await saveMessage(phoneNumber, 'assistant', response);

    // Send reply
    await msg.reply(response);
    console.log(`✅ Respuesta enviada a ${phoneNumber}`);
  } catch (error) {
    console.error('❌ Error processing message:', error);
    await msg.reply('⚠️ Error procesando tu mensaje. Intenta de nuevo.');
  }
});

// ==================== EXPRESS HEALTH CHECK ====================

app.get('/health', (req, res) => {
  res.json({ status: 'CATA is running', timestamp: new Date() });
});

app.post('/webhook/memory', express.json(), async (req, res) => {
  const { phone, updates } = req.body;
  if (!phone || !updates) {
    return res.status(400).json({ error: 'Missing phone or updates' });
  }
  await updateMemory(phone, updates);
  res.json({ success: true, message: 'Memory updated' });
});

// ==================== START SERVER ====================

client.initialize();

app.listen(PORT, () => {
  console.log(`🚀 CATA server running on port ${PORT}`);
  console.log('📱 WhatsApp client initializing...');
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('🛑 Shutting down CATA...');
  client.destroy();
  process.exit(0);
});
