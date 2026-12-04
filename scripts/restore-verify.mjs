import {createHash} from 'node:crypto';
import {Client} from 'pg';

const tables = [
  'schema_migrations', 'categories', 'catalog_products', 'product_images',
  'local_users', 'seller_stores', 'local_orders', 'local_order_lines',
  'purchase_chat_threads', 'purchase_chat_messages', 'demo_commerce_orders', 'local_media',
];
function localTarget(name) {
  const url = new URL(process.env[name]);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)
      || !['127.0.0.1', '[::1]'].includes(url.hostname)
      || !url.port || !/^\/[a-zA-Z0-9_]+$/.test(url.pathname)
      || url.search || url.hash) throw new Error('expected two disposable loopback databases with explicit ports and database names');
  return {...(url.hostname === '[::1]' ? {host:'::1'} : {host:'127.0.0.1'}),
    port:Number(url.port), database:url.pathname.slice(1), user:decodeURIComponent(url.username),
    password:decodeURIComponent(url.password), ssl:false, connectionTimeoutMillis:5000};
}

async function manifest(config) {
  const client = new Client(config);
  try {
    await client.connect();
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query("SET LOCAL statement_timeout = '15s'");
    const counts = {};
    for (const table of tables) {
      counts[table] = (await client.query('SELECT count(*)::text AS count FROM shop.'+table)).rows[0].count;
    }
    const migrationIds = (await client.query('SELECT name FROM shop.schema_migrations ORDER BY name COLLATE "C"')).rows.map(row=>row.name);
    const media = (await client.query(`
      SELECT CASE WHEN content IS NOT NULL THEN 'inline' ELSE coalesce(object_provider,'unknown') END AS provider,
             count(*)::text AS entries,
             sum(coalesce(octet_length(content),object_size))::text AS original_bytes,
             count(object_thumb_size)::text AS thumbnails,
             coalesce(sum(object_thumb_size),0)::text AS thumbnail_bytes
        FROM shop.local_media GROUP BY 1 ORDER BY 1
    `)).rows;
    await client.query('COMMIT');
    return {counts,migrationDigest:createHash('sha256').update(JSON.stringify(migrationIds)).digest('hex'),media};
  } finally { await client.end(); }
}

try {
  if (process.env.ESHOP_RESTORE_DISPOSABLE !== 'yes') throw new Error('set ESHOP_RESTORE_DISPOSABLE=yes only for disposable databases');
  const source = localTarget('RESTORE_SOURCE_URL'), target = localTarget('RESTORE_TARGET_URL');
  if (source.host === target.host && source.port === target.port && source.database === target.database)
    throw new Error('source and target must be separate databases');
  const [sourceManifest,targetManifest] = await Promise.all([manifest(source),manifest(target)]);
  const match = JSON.stringify(sourceManifest) === JSON.stringify(targetManifest);
  console.log(JSON.stringify({match, source:sourceManifest, target:targetManifest},null,2));
  if (!match) process.exitCode = 1;
} catch {
  // Driver messages may include private identifiers or details; emit only a stable summary.
  console.error('Restore manifest check failed: verify disposable opt-in, two distinct loopback URLs, connectivity, and a complete EasyShop schema.');
  process.exitCode = 1;
}
