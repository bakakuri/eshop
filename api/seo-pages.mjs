import {createCloudPool} from '../backend/cloud/pool.mjs';
import {createSeoHandler} from '../backend/cloud/seo-pages.mjs';

let pool;
export default createSeoHandler({getPool:()=>pool||=(createCloudPool(process.env.DATABASE_URL))});
