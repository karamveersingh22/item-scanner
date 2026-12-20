import { MongoClient, type Collection, type Db } from 'mongodb';
import type { ParsedItem } from './excel-parser';

export type AppRole = 'OWNER' | 'CLIENT' | 'EMPLOYEE';
export interface AppUser {
  _id?: unknown;
  username: string;
  password_hash: string;
  role: AppRole;
  status: 'ACTIVE' | 'DISABLED';
  company_id: string;
  created_at: Date;
}
export interface AppCompany {
  _id: string;
  company_name: string;
  active_catalog_version: string | null;
  item_count: number;
  last_sync_at: Date | null;
  data_version: string | null;
}

let clientPromise: Promise<MongoClient> | undefined;
let initialized: Promise<void> | undefined;
function databaseName() { return process.env.MONGODB_DB_NAME?.trim() || 'itemscanner'; }
export async function mongoDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error('MONGODB_URI is not configured.');
  if (!clientPromise) {
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 12000, maxPoolSize: 10 });
    clientPromise = client.connect();
  }
  const db = (await clientPromise).db(databaseName());
  if (!initialized) initialized = initialize(db);
  await initialized;
  return db;
}
async function initialize(db: Db) {
  await Promise.all([
    db.collection('users').createIndex({ username: 1 }, { unique: true }),
    db.collection('catalog_items').createIndex({ version: 1, i_code: 1 }, { unique: true }),
    db.collection('catalog_items').createIndex({ version: 1 }),
    db.collection('catalog_items').createIndex({ stage_expires_at: 1 }, { expireAfterSeconds: 0 }),
    db.collection('catalog_stages').createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
  ]);
  const companies = db.collection<AppCompany>('companies');
  await companies.updateOne({ _id: 'company-primary' }, { $setOnInsert: {
    _id: 'company-primary', company_name: process.env.COMPANY_NAME?.trim() || 'ItemScanner Client',
    active_catalog_version: null, item_count: 0, last_sync_at: null, data_version: null,
  } }, { upsert: true });
}
export async function collection<T extends object>(name: string): Promise<Collection<T>> {
  return (await mongoDb()).collection<T>(name);
}
export async function getCompany(): Promise<AppCompany> {
  const company = await (await collection<AppCompany>('companies')).findOne({ _id: 'company-primary' });
  if (!company) throw new Error('Company record is missing.');
  return company;
}
export async function ensureOwner(username: string, passwordHash: string) {
  if (!username.trim() || !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(passwordHash)) {
    throw new Error('Set PLATFORM_ADMIN_USERNAME and a valid PLATFORM_ADMIN_PASSWORD_HASH in Render.');
  }
  const users = await collection<AppUser>('users');
  await users.updateOne({ username: username.trim() }, { $setOnInsert: {
    username: username.trim(), password_hash: passwordHash, role: 'OWNER', status: 'ACTIVE',
    company_id: 'company-primary', created_at: new Date(),
  } }, { upsert: true });
}
export async function stageCatalog(version: string, items: ParsedItem[], previewRows: number) {
  const db = await mongoDb();
  const stages = db.collection<{ _id: string; created_at: Date; expires_at: Date; item_count: number; preview_rows: number }>('catalog_stages');
  const expired = await stages.find({ expires_at: { $lte: new Date() } }, { projection: { _id: 1 } }).toArray();
  if (expired.length) {
    const expiredIds = expired.map(row => row._id);
    await db.collection('catalog_items').deleteMany({ version: { $in: expiredIds } });
    await stages.deleteMany({ _id: { $in: expiredIds } });
  }
  const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await stages.insertOne({ _id: version, created_at: new Date(), expires_at: expires, item_count: items.length, preview_rows: previewRows });
  const docs = db.collection('catalog_items');
  try {
    for (let start = 0; start < items.length; start += 500) {
      await docs.insertMany(items.slice(start, start + 500).map(item => ({ ...item, version, stage_expires_at: expires })), { ordered: true });
    }
  } catch (error) {
    await docs.deleteMany({ version });
    await stages.deleteOne({ _id: version });
    throw error;
  }
}
export async function publishCatalog(version: string) {
  const db = await mongoDb();
  const stage = await db.collection<{ _id: string; item_count: number; expires_at: Date }>('catalog_stages').findOne({ _id: version });
  if (!stage) throw new Error('This preview has expired. Upload the workbook again.');
  const count = await db.collection('catalog_items').countDocuments({ version });
  if (count !== stage.item_count || count < 1) throw new Error('Staged workbook is incomplete. Upload it again.');
  await db.collection('catalog_items').updateMany({ version }, { $unset: { stage_expires_at: '' } });
  const previous = await getCompany();
  try {
    await db.collection<AppCompany>('companies').updateOne({ _id: 'company-primary' }, { $set: {
      active_catalog_version: version, data_version: version, item_count: count, last_sync_at: new Date(),
    } });
  } catch (error) {
    await db.collection('catalog_items').updateMany({ version }, { $set: { stage_expires_at: stage.expires_at } }).catch(() => {});
    throw error;
  }
  await db.collection<{ _id: string }>('catalog_stages').deleteOne({ _id: version }).catch(error => {
    console.error('Published catalog, but could not remove its stage record:', error);
  });
  if (previous.active_catalog_version && previous.active_catalog_version !== version) {
    await db.collection('catalog_items').deleteMany({ version: previous.active_catalog_version }).catch(error => {
      console.error('Published catalog, but could not remove the old version:', error);
    });
  }
  return { item_count: count, previous_version: previous.active_catalog_version };
}
export async function findCatalogItem(code: string) {
  const company = await getCompany();
  if (!company.active_catalog_version) return null;
  return (await collection('catalog_items')).findOne({ version: company.active_catalog_version, i_code: code });
}
