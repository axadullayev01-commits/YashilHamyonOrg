import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

import { GoogleGenerativeAI } from '@google/generative-ai';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5003;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/yashilHamyon';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (GEMINI_API_KEY) {
  console.log('✅ Gemini API kaliti yuklandi');
} else {
  console.warn('⚠️ Gemini API kaliti topilmadi (.env faylini tekshiring)');
}

// Initialize Gemini AI
const genAI = GEMINI_API_KEY ? new GoogleGenerativeAI(GEMINI_API_KEY) : null;
const model = genAI ? genAI.getGenerativeModel({ 
  model: "gemini-1.5-flash",
  systemInstruction: "Siz 'GreenPay' loyihasining 'Eco-Bot' ismli aqlli yordamchisiz. Vazifangiz foydalanuvchilarga ekologiya, daraxt ekish, GreenCoins ishlash va tabiatni asrash haqida maslahatlar berish. Javoblaringiz qisqa, samimiy va o'zbek tilida bo'lishi kerak. Agar foydalanuvchi loyiha haqida so'rasa, GreenPay bu ekologik to'lov tizimi ekanligini, foydalanuvchilar to'lovlar va daraxt ekish orqali GreenCoins ishlashini tushuntiring."
}) : null;

app.use(cors());
app.use(express.json());

// --- Database State ---
let isConnected = false;

// --- Mock / In-Memory Storage ---
const memoryStore = {
  stats: { totalTrees: 6, greenCoins: 450, co2Saved: '12.5 tonna', impactLevel: 7 },
  trees: [
    { _id: '1', lat: 41.3420, lng: 69.2945, type: 'Archa', status: 'Needs Water', date: '2024-06-01', district: 'Yunusobod' },
    { _id: '2', lat: 41.3111, lng: 69.2797, type: 'Chinor', status: 'Healthy', date: '2024-05-12', district: 'Mirzo Ulug\'bek' },
    { _id: '3', lat: 41.3275, lng: 69.2261, type: 'Eman', status: 'Healthy', date: '2024-04-20', district: 'Mirobod' },
    { _id: '4', lat: 41.2850, lng: 69.1980, type: 'Sanaubbar', status: 'Healthy', date: '2024-03-15', district: 'Olmazor' },
    { _id: '5', lat: 41.2750, lng: 69.2100, type: 'Chinor', status: 'Needs Water', date: '2024-02-10', district: 'Chilonzor' },
    { _id: '6', lat: 41.2995, lng: 69.2401, type: 'Archa', status: 'Healthy', date: '2024-01-25', district: 'Yakkasaray' },
  ],
  payments: [
    { _id: 'p1', title: 'Kommunal', icon: 'zap', bonus: 10 },
    { _id: 'p2', title: 'Internet', icon: 'globe', bonus: 5 },
    { _id: 'p3', title: 'Mobil aloqa', icon: 'phone', bonus: 5 },
    { _id: 'p4', title: 'Davlat xizmatlari', icon: 'landmark', bonus: 15 },
  ],
  activities: [
    { _id: 'a1', title: 'Archa ekildi', amount: '+15 GC', type: 'tree', time: new Date() },
    { _id: 'a2', title: 'Kommunal to\'lovi', amount: '+10 GC', type: 'payment', time: new Date() },
    { _id: 'a3', title: 'Bonus yutildi', amount: '+50 GC', type: 'bonus', time: new Date() }
  ],
  leaderboard: [
    { _id: 'u1', name: 'Azizbek', trees: 45, coins: 1250, level: 'Bog\'bon' },
    { _id: 'u2', name: 'Madina', trees: 38, coins: 980, level: 'Nihol' },
    { _id: 'u3', name: 'Sardor', trees: 32, coins: 850, level: 'Nihol' },
    { _id: 'u4', name: 'Sitora', trees: 28, coins: 720, level: 'Ko\'chat' },
    { _id: 'u5', name: 'Javohir', trees: 25, coins: 650, level: 'Ko\'chat' },
  ],
  achievements: [
    { _id: 'ac1', title: 'Ilk qadam', description: 'Birinchi daraxtingizni ekdingiz', icon: 'leaf', status: 'unlocked' },
    { _id: 'ac2', title: 'Suvchi', description: '5 ta daraxtni sug\'ordingiz', icon: 'droplets', status: 'locked' },
    { _id: 'ac3', title: 'Toshkent qahramoni', description: 'Barcha tumanlarda daraxt ekdingiz', icon: 'trophy', status: 'locked' },
    { _id: 'ac4', title: 'Eko-master', description: '1000 GreenCoin to\'pladingiz', icon: 'star', status: 'unlocked' },
  ],
  store: [
    { _id: 's1', title: 'Eko-sumka', price: 200, image: 'bag', category: 'Mahsulot' },
    { _id: 's2', title: 'Qayta ishlanadigan idish', price: 350, image: 'bottle', category: 'Mahsulot' },
    { _id: 's3', title: 'Velosiped ijarasi (1 soat)', price: 100, image: 'bike', category: 'Xizmat' },
    { _id: 's4', title: 'Qahvaxonada 20% chegirma', price: 150, image: 'coffee', category: 'Kupon' },
  ]
};

// --- MongoDB Connection Logic ---
if (process.env.NODE_ENV === 'production' || process.env.USE_DB === 'true') {
  mongoose.connect(MONGO_URI, {
    serverSelectionTimeoutMS: 2000,
  })
    .then(() => {
      isConnected = true;
      console.log('✅ Ma\'lumotlar bazasiga ulandi');
      seedData();
    })
    .catch(err => {
      isConnected = false;
      console.log('ℹ️ Ma\'lumotlar vaqtinchalik xotirada saqlanmoqda');
    });
} else {
  isConnected = false;
  console.log('🚀 Server muvaffaqiyatli ishga tushdi');
}

// --- Mongoose Schemas ---
const treeSchema = new mongoose.Schema({ lat: Number, lng: Number, type: String, status: String, date: String, district: String });
const Tree = mongoose.model('Tree', treeSchema);

const statsSchema = new mongoose.Schema({ totalTrees: Number, greenCoins: Number, co2Saved: String, impactLevel: Number });
const Stats = mongoose.model('Stats', statsSchema);

const paymentSchema = new mongoose.Schema({ title: String, icon: String, bonus: Number });
const Payment = mongoose.model('Payment', paymentSchema);

const activitySchema = new mongoose.Schema({ title: String, time: { type: Date, default: Date.now }, amount: String, type: String });
const Activity = mongoose.model('Activity', activitySchema);

const leaderboardSchema = new mongoose.Schema({ name: String, trees: Number, coins: Number, level: String });
const Leaderboard = mongoose.model('Leaderboard', leaderboardSchema);

const achievementSchema = new mongoose.Schema({ title: String, description: String, icon: String, status: String });
const Achievement = mongoose.model('Achievement', achievementSchema);

const storeSchema = new mongoose.Schema({ title: String, price: Number, image: String, category: String });
const Store = mongoose.model('Store', storeSchema);

// --- Initial Data Seeding ---
async function seedData() {
  try {
    const treeCount = await Tree.countDocuments();
    if (treeCount === 0) await Tree.insertMany(memoryStore.trees.map(t => ({ ...t, _id: undefined })));
    
    const statsCount = await Stats.countDocuments();
    if (statsCount === 0) {
      await Stats.create({
        ...memoryStore.stats,
        totalTrees: treeCount === 0 ? memoryStore.trees.length : treeCount
      });
    }
    
    const paymentCount = await Payment.countDocuments();
    if (paymentCount === 0) await Payment.insertMany(memoryStore.payments.map(p => ({ ...p, _id: undefined })));
    
    const activityCount = await Activity.countDocuments();
    if (activityCount === 0) await Activity.insertMany(memoryStore.activities.map(a => ({ ...a, _id: undefined })));

    const leaderboardCount = await Leaderboard.countDocuments();
    if (leaderboardCount === 0) await Leaderboard.insertMany(memoryStore.leaderboard.map(u => ({ ...u, _id: undefined })));

    const achievementCount = await Achievement.countDocuments();
    if (achievementCount === 0) await Achievement.insertMany(memoryStore.achievements.map(ac => ({ ...ac, _id: undefined })));

    const storeCount = await Store.countDocuments();
    if (storeCount === 0) await Store.insertMany(memoryStore.store.map(s => ({ ...s, _id: undefined })));

  } catch (e) {
    console.error('Seeding xatosi:', e.message);
  }
}

// --- API Routes ---

app.get('/api/stats', async (req, res) => {
  if (isConnected) {
    try {
      const stats = await Stats.findOne();
      const treeCount = await Tree.countDocuments();
      if (stats) {
        if (stats.totalTrees !== treeCount) {
          stats.totalTrees = treeCount;
          await stats.save();
        }
        return res.json(stats);
      }
    } catch (e) { isConnected = false; }
  }
  res.json({ ...memoryStore.stats, totalTrees: memoryStore.trees.length });
});

app.get('/api/trees', async (req, res) => {
  if (isConnected) {
    try {
      const trees = await Tree.find();
      return res.json(trees.length > 0 ? trees : memoryStore.trees);
    } catch (e) { isConnected = false; }
  }
  res.json(memoryStore.trees);
});

app.post('/api/trees', async (req, res) => {
  const newTree = { ...req.body, _id: Date.now().toString() };
  const TREE_COST = 50;
  
  if (isConnected) {
    try {
      const stats = await Stats.findOne();
      if (!stats || stats.greenCoins < TREE_COST) {
        return res.status(400).json({ error: "Mablag' yetarli emas! To'lovlar orqali GreenCoins yig'ing." });
      }

      const tree = new Tree(req.body);
      const savedTree = await tree.save();
      
      await Activity.create({ title: `${req.body.type} ekildi`, amount: `-${TREE_COST} GC`, type: 'tree' });
      
      stats.totalTrees += 1;
      stats.greenCoins -= TREE_COST;
      await stats.save();

      return res.status(201).json(savedTree);
    } catch (e) { isConnected = false; }
  }

  if (memoryStore.stats.greenCoins < TREE_COST) {
    return res.status(400).json({ error: "Mablag' yetarli emas! (Mock)" });
  }

  memoryStore.trees.push(newTree);
  memoryStore.stats.totalTrees = memoryStore.trees.length;
  memoryStore.stats.greenCoins -= TREE_COST;
  memoryStore.activities.unshift({
    _id: Date.now().toString(),
    title: `${req.body.type} ekildi`,
    amount: `-${TREE_COST} GC`,
    type: 'tree',
    time: new Date()
  });
  res.status(201).json(newTree);
});

app.get('/api/payments', async (req, res) => {
  if (isConnected) {
    try {
      const payments = await Payment.find();
      return res.json(payments.length > 0 ? payments : memoryStore.payments);
    } catch (e) { isConnected = false; }
  }
  res.json(memoryStore.payments);
});

app.post('/api/payments/pay', async (req, res) => {
  const { title, bonus } = req.body;
  
  if (isConnected) {
    try {
      await Activity.create({ title: `${title} to'lovi`, amount: `+${bonus} GC`, type: 'payment' });
      const stats = await Stats.findOne();
      if (stats) {
        stats.greenCoins += bonus;
        await stats.save();
      }
      return res.json({ message: 'To\'lov muvaffaqiyatli', greenCoins: stats ? stats.greenCoins : memoryStore.stats.greenCoins + bonus });
    } catch (e) { isConnected = false; }
  }

  memoryStore.stats.greenCoins += bonus;
  memoryStore.activities.unshift({
    _id: Date.now().toString(),
    title: `${title} to'lovi`,
    amount: `+${bonus} GC`,
    type: 'payment',
    time: new Date()
  });
  res.json({ message: 'To\'lov muvaffaqiyatli (Mock)', greenCoins: memoryStore.stats.greenCoins });
});

app.get('/api/activities', async (req, res) => {
  if (isConnected) {
    try {
      const activities = await Activity.find().sort({ time: -1 }).limit(10);
      return res.json(activities.length > 0 ? activities : memoryStore.activities);
    } catch (e) { isConnected = false; }
  }
  res.json(memoryStore.activities.slice(0, 10));
});

app.get('/api/leaderboard', async (req, res) => {
  if (isConnected) {
    try {
      const users = await Leaderboard.find().sort({ trees: -1 });
      return res.json(users.length > 0 ? users : memoryStore.leaderboard);
    } catch (e) { isConnected = false; }
  }
  res.json(memoryStore.leaderboard);
});

app.get('/api/achievements', async (req, res) => {
  if (isConnected) {
    try {
      const achievements = await Achievement.find();
      return res.json(achievements.length > 0 ? achievements : memoryStore.achievements);
    } catch (e) { isConnected = false; }
  }
  res.json(memoryStore.achievements);
});

app.get('/api/store', async (req, res) => {
  if (isConnected) {
    try {
      const storeItems = await Store.find();
      return res.json(storeItems.length > 0 ? storeItems : memoryStore.store);
    } catch (e) { isConnected = false; }
  }
  res.json(memoryStore.store);
});

app.post('/api/store/buy', async (req, res) => {
  const { title, price } = req.body;
  
  if (isConnected) {
    try {
      const stats = await Stats.findOne();
      if (!stats || stats.greenCoins < price) {
        return res.status(400).json({ error: "Mablag' yetarli emas!" });
      }

      await Activity.create({ title: `${title} sotib olindi`, amount: `-${price} GC`, type: 'store' });
      stats.greenCoins -= price;
      await stats.save();

      return res.json({ message: 'Xarid muvaffaqiyatli', greenCoins: stats.greenCoins });
    } catch (e) { isConnected = false; }
  }

  if (memoryStore.stats.greenCoins < price) {
    return res.status(400).json({ error: "Mablag' yetarli emas! (Mock)" });
  }

  memoryStore.stats.greenCoins -= price;
  memoryStore.activities.unshift({
    _id: Date.now().toString(),
    title: `${title} sotib olindi`,
    amount: `-${price} GC`,
    type: 'store',
    time: new Date()
  });
  res.json({ message: 'Xarid muvaffaqiyatli (Mock)', greenCoins: memoryStore.stats.greenCoins });
});

app.get('/', (req, res) => {
  res.send('GreenPay API is running...');
});

app.post('/api/chat', async (req, res) => {
  const { message, history } = req.body;

  if (!genAI || !model) {
    return res.json({ 
      reply: "Hozircha AI tizimi ulanmagan. Iltimos, .env fayliga GEMINI_API_KEY qo'shing. Lekin men sizga maslahat bera olaman: Daraxt eking!" 
    });
  }

  try {
    const chat = model.startChat({
      history: history || [],
    });

    const result = await chat.sendMessage(message);
    const response = await result.response;
    res.json({ reply: response.text() });
  } catch (error) {
    console.error('AI Error:', error);
    res.status(500).json({ error: "AI bilan bog'lanishda xatolik yuz berdi." });
  }
});

const server = app.listen(PORT, () => {
  console.log(`🚀 Server ${PORT}-portda ishga tushdi`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`❌ Port ${PORT} allaqachon band.`);
  }
});
