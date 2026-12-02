// Node entry point. Run bash start_termux.sh for database initialization.
(async()=>{process.loadEnvFile('backend/.env.local');const {startLocal}=await import('./backend/src/local-server.mjs');startLocal();})().catch(e=>{console.error(e.message);process.exitCode=1;});
