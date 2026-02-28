const express = require('express');
const axios = require('axios');
const { initializeApp } = require('firebase/app');
const { getDatabase, ref, set, get, child } = require('firebase/database');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ==========================================
const firebaseConfig = {
    apiKey: "AIzaSyAb7V8Xxg5rUYi8UKChEd3rR5dglJ6bLhU",
    authDomain: "t2-storage-4e5ca.firebaseapp.com",
    databaseURL: "https://t2-storage-4e5ca-default-rtdb.firebaseio.com",
    projectId: "t2-storage-4e5ca"
};
// 🔥 FIREBASE CONFIGURATION (Yahan apna config daalo)
// ==========================================


const appFirebase = initializeApp(firebaseConfig);
const db = getDatabase(appFirebase);

// ==========================================
// 🌐 1. WEB UI (Admin Dashboard)
// ==========================================
app.get('/', async (req, res) => {
    let currentConfig = {
        META_VERIFY_TOKEN: 'tinu_secret_123',
        PAGE_ACCESS_TOKEN: '',
        TARGET_REEL_ID: '',
        TRIGGER_WORD: '',
        DM_MESSAGE: ''
    };

    try {
        const snapshot = await get(child(ref(db), 'botConfig'));
        if (snapshot.exists()) {
            currentConfig = snapshot.val();
        }
    } catch (error) {
        console.error("Firebase fetch error:", error);
    }

    const html = `
        <!DOCTYPE html>
        <html>
        <head>
            <title>Insta Auto-DM Bot</title>
            <style>
                body { font-family: Arial; background: #f4f4f9; padding: 20px; }
                .container { max-width: 600px; margin: auto; background: white; padding: 20px; border-radius: 10px; box-shadow: 0 4px 8px rgba(0,0,0,0.1); }
                h2 { text-align: center; color: #333; }
                label { font-weight: bold; margin-top: 10px; display: block; }
                input, textarea { width: 100%; padding: 10px; margin-top: 5px; border: 1px solid #ccc; border-radius: 5px; box-sizing: border-box; }
                button { width: 100%; padding: 10px; background: #000; color: white; border: none; border-radius: 5px; margin-top: 15px; cursor: pointer; font-size: 16px; }
                button:hover { background: #333; }
                .success { background: #d4edda; color: #155724; padding: 10px; border-radius: 5px; text-align: center; margin-bottom: 15px; display: ${req.query.saved ? 'block' : 'none'}; }
            </style>
        </head>
        <body>
            <div class="container">
                <h2>🚀 Insta Auto-DM Settings</h2>
                <div class="success">Settings Saved to Firebase!</div>
                <form action="/update-config" method="POST">
                    <label>Meta Verify Token (Apna password banalo):</label>
                    <input type="text" name="META_VERIFY_TOKEN" value="${currentConfig.META_VERIFY_TOKEN}" required>

                    <label>Meta Page Access Token:</label>
                    <input type="text" name="PAGE_ACCESS_TOKEN" value="${currentConfig.PAGE_ACCESS_TOKEN}">
                    
                    <label>Target Reel ID:</label>
                    <input type="text" name="TARGET_REEL_ID" value="${currentConfig.TARGET_REEL_ID}">
                    
                    <label>Trigger Word:</label>
                    <input type="text" name="TRIGGER_WORD" value="${currentConfig.TRIGGER_WORD}">
                    
                    <label>DM Message (Text + URL):</label>
                    <textarea name="DM_MESSAGE" rows="4">${currentConfig.DM_MESSAGE}</textarea>
                    
                    <button type="submit">Save Settings</button>
                </form>
            </div>
        </body>
        </html>
    `;
    res.send(html);
});

app.post('/update-config', async (req, res) => {
    try {
        await set(ref(db, 'botConfig'), {
            META_VERIFY_TOKEN: req.body.META_VERIFY_TOKEN,
            PAGE_ACCESS_TOKEN: req.body.PAGE_ACCESS_TOKEN,
            TARGET_REEL_ID: req.body.TARGET_REEL_ID,
            TRIGGER_WORD: req.body.TRIGGER_WORD.toLowerCase(),
            DM_MESSAGE: req.body.DM_MESSAGE
        });
        res.redirect('/?saved=true');
    } catch (error) {
        res.status(500).send("Error saving data");
    }
});

// ==========================================
// 🔗 2. META WEBHOOK VERIFICATION
// ==========================================
app.get('/webhook', async (req, res) => {
    let mode = req.query['hub.mode'];
    let token = req.query['hub.verify_token'];
    let challenge = req.query['hub.challenge'];

    const snapshot = await get(child(ref(db), 'botConfig/META_VERIFY_TOKEN'));
    const savedToken = snapshot.exists() ? snapshot.val() : '';

    if (mode === 'subscribe' && token === savedToken) {
        res.status(200).send(challenge);
    } else {
        res.sendStatus(403);
    }
});

// ==========================================
// 📩 3. RECEIVE COMMENTS & AUTO-DM
// ==========================================
app.post('/webhook', async (req, res) => {
    let body = req.body;
    res.status(200).send('EVENT_RECEIVED'); // Vercel aur Meta ko turant 200 OK chahiye

    if (body.object === 'instagram') {
        try {
            const snapshot = await get(child(ref(db), 'botConfig'));
            if (!snapshot.exists()) return;
            const config = snapshot.val();

            for (let entry of body.entry) {
                if (entry.changes && entry.changes[0].value) {
                    let webhookEvent = entry.changes[0].value;
                    
                    if (webhookEvent.media && webhookEvent.text) {
                        console.log('🚨 Reel ID jisme comment aaya:', webhookEvent.media.id);

                        if (webhookEvent.media.id === config.TARGET_REEL_ID) {
                            let userComment = webhookEvent.text.toLowerCase();
                            let senderId = webhookEvent.from.id;

                            if (userComment.includes(config.TRIGGER_WORD)) {
                                await sendDM(senderId, config.DM_MESSAGE, config.PAGE_ACCESS_TOKEN);
                            }
                        }
                    }
                }
            }
        } catch (error) {
            console.error('Webhook error:', error);
        }
    }
});

async function sendDM(recipientId, messageText, accessToken) {
    if (!accessToken) return;
    try {
        await axios.post(
            `https://graph.facebook.com/v19.0/me/messages?access_token=${accessToken}`,
            { recipient: { id: recipientId }, message: { text: messageText } }
        );
        console.log('✅ DM Sent!');
    } catch (error) {
        console.error('❌ DM Failed:', error.response ? error.response.data : error.message);
    }
}

// ==========================================
// 🚀 VERCEL KE LIYE EXPORT (app.listen HAT GAYA)
// ==========================================
module.exports = app;

