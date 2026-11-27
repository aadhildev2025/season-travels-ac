import { MongoMemoryServer } from 'mongodb-memory-server';
import fs from 'fs';
import path from 'path';
import net from 'net';
import mongoose from 'mongoose';
import { loadEnvConfig } from '@next/env';
loadEnvConfig(process.cwd());

import { runSeed } from './seed';

const PORT = 27017;
const DB_NAME = 'season_travels';
const DB_PATH = path.resolve(process.cwd(), '.mongo-data');

function isPortInUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', (err: any) => {
      if (err.code === 'EADDRINUSE') {
        resolve(true);
      } else {
        resolve(false);
      }
    });
    server.once('listening', () => {
      server.close(() => resolve(false));
    });
    server.listen(port, '127.0.0.1');
  });
}

async function startLocalMongo() {
  const mongoUri = process.env.MONGODB_URI;
  const isRemote = mongoUri && (mongoUri.startsWith('mongodb+srv://') || (!mongoUri.includes('127.0.0.1') && !mongoUri.includes('localhost')));

  let remoteConnected = false;
  if (isRemote) {
    console.log('--------------------------------------------------');
    console.log(' Checking Remote MongoDB Atlas Cluster...');
    console.log(` Target : ${mongoUri.replace(/:([^:@]+)@/, ':****@')}`);
    console.log('--------------------------------------------------');
    try {
      await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 4000 });
      const collections = await mongoose.connection.db?.listCollections().toArray();
      const hasUsers = collections?.some((c) => c.name === 'users');

      let userCount = 0;
      if (hasUsers && mongoose.connection.db) {
        userCount = await mongoose.connection.db.collection('users').countDocuments();
      }

      await mongoose.disconnect();

      if (userCount === 0) {
        console.log('[MongoDB Atlas] Remote database is empty. Seeding initial accounts and master data...');
        await runSeed();
        console.log('[MongoDB Atlas] Initial seeding completed successfully.');
      } else {
        console.log(`[MongoDB Atlas] Verified database with ${userCount} existing user accounts.`);
      }
      remoteConnected = true;
    } catch (err: any) {
      console.warn('[MongoDB Atlas] Connection status note:', err.message);
      console.log('[Local MongoDB] Remote Atlas cluster is not reachable from your current IP.');
      console.log('[Local MongoDB] Automatically starting local MongoDB engine for seamless development...');
    }

    if (remoteConnected) {
      console.log('--------------------------------------------------');
      console.log(' Remote MongoDB Atlas is ready for Season Travels!');
      console.log(' Default Super Admin: admin@seasontravels.com');
      console.log(' Default Password   : Password123!');
      console.log('--------------------------------------------------');

      // Keep Node.js process alive for concurrently
      setInterval(() => {}, 1000 * 60 * 60);
      return new Promise(() => {});
    }
  }

  const inUse = await isPortInUse(PORT);
  if (inUse) {
    console.log(`[Local MongoDB] Port ${PORT} is already in use by an active MongoDB instance. Keeping connection active.`);
    // Keep alive so concurrent dev scripts don't exit
    setInterval(() => {}, 1000 * 60 * 60);
    return new Promise(() => {});
  }

  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(DB_PATH, { recursive: true });
  }

  console.log('--------------------------------------------------');
  console.log(' Starting local persistent MongoDB server...');
  console.log(` Storage Path : ${DB_PATH}`);
  console.log(` Port         : ${PORT}`);
  console.log('--------------------------------------------------');

  try {
    const mongod = await MongoMemoryServer.create({
      instance: {
        port: PORT,
        dbPath: DB_PATH,
        storageEngine: 'wiredTiger',
        dbName: DB_NAME,
      },
    });

    const uri = mongod.getUri();
    console.log(`[Local MongoDB] Successfully running at: ${uri}${DB_NAME}`);

    // Check if initial seed is needed
    try {
      await mongoose.connect(`${uri}${DB_NAME}`);
      const collections = await mongoose.connection.db?.listCollections().toArray();
      const hasUsers = collections?.some((c) => c.name === 'users');

      let userCount = 0;
      if (hasUsers && mongoose.connection.db) {
        userCount = await mongoose.connection.db.collection('users').countDocuments();
      }

      await mongoose.disconnect();

      if (userCount === 0) {
        console.log('[Local MongoDB] Database is empty. Seeding demo accounts and master data...');
        await runSeed();
        console.log('[Local MongoDB] Seeding completed.');
      } else {
        console.log(`[Local MongoDB] Database already initialized with ${userCount} user accounts.`);
      }
    } catch (seedErr) {
      console.warn('[Local MongoDB] Seeding check warning:', seedErr);
    }

    console.log('--------------------------------------------------');
    console.log(' Local MongoDB is ready for Season Travels!');
    console.log(' Default Super Admin: admin@seasontravels.com');
    console.log(' Default Password   : Password123!');
    console.log('--------------------------------------------------');

    // Keep Node.js event loop alive indefinitely
    const keepAlive = setInterval(() => {}, 1000 * 60 * 60);

    const handleExit = async () => {
      clearInterval(keepAlive);
      console.log('\n[Local MongoDB] Stopping server...');
      await mongod.stop();
      process.exit(0);
    };

    process.on('SIGINT', handleExit);
    process.on('SIGTERM', handleExit);

    return new Promise(() => {});
  } catch (error: any) {
    console.error('[Local MongoDB] Failed to start:', error);
    process.exit(1);
  }
}

startLocalMongo();
