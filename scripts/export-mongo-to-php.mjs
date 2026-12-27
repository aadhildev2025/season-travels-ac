import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';

const root = process.cwd();
const envPath = path.join(root, '.env.local');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
}

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('MONGODB_URI not found in .env.local');
  process.exit(1);
}

const outDir = path.join(root, 'public', 'api', 'data');
fs.mkdirSync(outDir, { recursive: true });

await mongoose.connect(uri);
const db = mongoose.connection.db;
const collections = await db.listCollections().toArray();

for (const col of collections) {
  const name = col.name;
  const docs = await db.collection(name).find({}).toArray();
  const serialized = docs.map((d) => ({
    ...d,
    _id: d._id ? String(d._id) : undefined,
  }));
  const target = path.join(outDir, `${name.toLowerCase()}.json`);
  fs.writeFileSync(target, JSON.stringify(serialized), 'utf8');
  console.log(`Exported ${serialized.length} docs -> public/api/data/${name.toLowerCase()}.json`);
}

await mongoose.disconnect();
console.log('MongoDB export to PHP JSON storage complete!');
