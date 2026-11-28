const fs = require('fs');
const mongoose = require('mongoose');

const env = fs.readFileSync('.env', 'utf8');
const match = env.match(/MONGODB_URI=(.*)/);
const atlasUri = match ? match[1].trim() : '';
const localUri = 'mongodb://127.0.0.1:27017/season_travels';

async function tryConnect(uri) {
  try {
    console.log('Trying', uri.startsWith('mongodb+srv') ? 'MongoDB Atlas...' : uri);
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
    return true;
  } catch (e) {
    console.warn('Failed to connect to', uri.substring(0, 25), e.message);
    return false;
  }
}

async function run() {
  let connected = false;
  if (localUri) {
    connected = await tryConnect(localUri);
  }
  if (!connected && atlasUri) {
    connected = await tryConnect(atlasUri);
  }
  if (!connected) {
    console.error('Could not connect to any Mongo instance');
    process.exit(1);
  }

  const db = mongoose.connection.db;
  const companies = await db.collection('companies').find({}).toArray();
  console.log(`Found ${companies.length} companies:`);

  for (const c of companies) {
    let targetPrefix = 'INV';
    const code = (c.code || '').toUpperCase();
    const country = (c.country || '').toLowerCase();

    if (code === 'SE' || country.includes('sweden')) {
      targetPrefix = 'SVE';
    } else if (code === 'DK' || country.includes('denmark')) {
      targetPrefix = 'DK';
    } else if (code === 'IT' || country.includes('italy')) {
      targetPrefix = 'IT';
    } else if (code === 'LK' || country.includes('sri lanka')) {
      targetPrefix = 'LK';
    }

    console.log(`- ${c.name} (${c.country}, ${c.code}): updating prefix from "${c.prefixes?.invoice}" to "${targetPrefix}"`);
    await db.collection('companies').updateOne(
      { _id: c._id },
      { $set: { 'prefixes.invoice': targetPrefix } }
    );
  }

  const updated = await db.collection('companies').find({}).toArray();
  console.log('Updated companies in DB:');
  updated.forEach(c => console.log(` * ${c.name} (${c.country}): prefixes.invoice = ${c.prefixes?.invoice}`));

  const invoices = await db.collection('invoices').find({}).project({ invoiceNumber: 1, companyId: 1 }).toArray();
  console.log('Existing invoices:', invoices);

  await mongoose.disconnect();
  process.exit(0);
}

run();
